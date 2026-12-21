// Klienten: tegner verdenen, sender styring til serveren og interpolerer øyeblikksbildene den får tilbake.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD, UPGRADES, GRAVITY, shipStats, cannonRange, makeIslands } from '../shared.js';
import { createOcean, waveHeight } from './ocean.js';
import { createSky, createIslands } from './world.js';
import { buildShip } from './ship.js';
import { Particles, initAudio, sfx } from './effects.js';

const INTERP = 0.12; // sekunder vi ligger bak serveren for å ha to øyeblikksbilder å interpolere mellom
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// ---------- scene ----------

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // havshaderen er tung per piksel
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.5;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xb9cbd6, 0.0011);
const camera = new THREE.PerspectiveCamera(60, 1, 1, 8000);

const islands = makeIslands();
const sky = createSky(renderer, scene);
scene.add(createIslands(islands));
const ocean = createOcean({ envMap: sky.envCube, sunDir: sky.sunDir, sunColor: sky.sunColor, islands });
scene.add(ocean.mesh);
const fx = new Particles(renderer);
scene.add(fx.points, fx.foam.points);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- delte modeller ----------

const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc533, metalness: 1, roughness: 0.3, emissive: 0x7a4a00 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4526, roughness: 0.85 });
const coinGeo = new THREE.CylinderGeometry(1.1, 1.1, 0.28, 20).rotateX(Math.PI / 2);
const chestGeo = mergeGeometries([
  new THREE.BoxGeometry(2.8, 1.5, 1.9).translate(0, 0.75, 0),
  new THREE.CylinderGeometry(0.95, 0.95, 2.8, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 1.5, 0),
]);
const chestTrimGeo = mergeGeometries(
  [-1, 0, 1].map((i) => new THREE.BoxGeometry(0.28, 2.55, 2.0).translate(i * 1.1, 1.25, 0)),
);
const ballGeo = new THREE.SphereGeometry(0.42, 10, 8);
const ballMat = new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.5, metalness: 0.6 });

const glowTex = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,220,120,0.9)');
  g.addColorStop(0.4, 'rgba(255,190,60,0.25)');
  g.addColorStop(1, 'rgba(255,170,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
})();
const glowMat = new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

const barrelGeo = (() => {
  const g = new THREE.CylinderGeometry(1.05, 1.05, 2.4, 12, 6);
  const p = g.attributes.position;
  const col = [];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    // Tønna buler på midten og har mørke jernbånd.
    const bulge = 1 + 0.16 * Math.cos((y / 1.2) * (Math.PI / 2));
    p.setX(i, p.getX(i) * bulge);
    p.setZ(i, p.getZ(i) * bulge);
    const band = Math.abs(Math.abs(y) - 0.8) < 0.05;
    col.push(...(band ? [0.1, 0.1, 0.11] : [0.5, 0.31, 0.16]));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g.rotateZ(Math.PI / 2);
})();
const barrelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });

// Siktestriper på vannet der bredsidene lander.
const aimMat = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.3, depthTest: false, fog: false }));
const aim = aimMat.map((m) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 11).rotateX(-Math.PI / 2), m);
  mesh.renderOrder = 5;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
});

// ---------- tilstand ----------

const state = {
  joined: false,
  myId: 0,
  ships: new Map(),
  coins: new Map(),
  barrels: new Map(),
  balls: new Map(),
  pending: [], // hendelser som venter på at visningstiden skal ta dem igjen
  timeOffset: null,
  reload: [0, 0, 1, 1], // klart-tidspunkt og ladetid for babord og styrbord
  deadUntil: 0,
  killedBy: '',
};
let ws = null;
let sail = 0;
let lastInput = '';
const keys = new Set();
const cam = { heading: 0, yaw: 0, pitch: 0.42, dist: 78 };

// ---------- skip ----------

function makeLabel() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false, toneMapped: false }));
  sprite.scale.set(15, 3.75, 1);
  return { cv, tex, sprite, key: '' };
}

function drawLabel(s) {
  const frac = clamp(s.hp / s.stats.maxHp, 0, 1);
  const key = s.meta.n + Math.round(frac * 40);
  if (key === s.label.key) return;
  s.label.key = key;
  const ctx = s.label.cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = '600 25px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.strokeText(s.meta.n, 128, 27);
  ctx.fillStyle = s.meta.k === 'p' ? '#ffffff' : s.meta.k === 'n' ? '#ffb4a8' : '#f3e6b8';
  ctx.fillText(s.meta.n, 128, 27);
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(58, 40, 140, 11);
  ctx.fillStyle = frac > 0.35 ? '#5fd35f' : '#f0523c';
  ctx.fillRect(60, 42, 136 * frac, 7);
  s.label.tex.needsUpdate = true;
}

function setMeta(m) {
  let s = state.ships.get(m.i);
  if (!s) {
    s = { id: m.i, buf: [], alive: false, sinking: -1, gone: false, x: 0, z: 0, rot: 0, speed: 0, hp: 1, wake: 0, lean: 0, label: makeLabel(), view: null, viewKey: '' };
    state.ships.set(m.i, s);
  }
  const bought = s.meta && m.l.join() !== s.meta.l.join();
  s.meta = m;
  s.stats = shipStats(m.l);
  const key = m.k + m.c + m.l.join();
  if (key !== s.viewKey) {
    // Nye oppgraderinger synes på skipet, så modellen bygges på nytt.
    const old = s.view;
    s.view = buildShip(m.k, m.c, m.l);
    s.viewKey = key;
    s.view.root.visible = false;
    s.view.root.add(s.label.sprite);
    s.label.sprite.position.y = s.view.labelY;
    s.label.sprite.visible = m.i !== state.myId;
    scene.add(s.view.root);
    if (old) {
      s.view.tilt.rotation.copy(old.tilt.rotation);
      scene.remove(old.root);
      old.dispose();
    }
  }
  if (m.i === state.myId) {
    if (bought) sfx.buy();
    // Hold nedslagsfeltet for bredsidene innenfor bildet når rekkevidden øker.
    cam.dist = Math.max(cam.dist, 40 + cannonRange(s.stats) * 0.75);
    updateShop();
  }
  boardDirty = true;
}

function removeShip(s) {
  scene.remove(s.view.root);
  s.view.dispose();
  s.label.tex.dispose();
  s.label.sprite.material.dispose();
  state.ships.delete(s.id);
  boardDirty = true;
}

// Finn skipets posisjon ved visningstiden rt ut fra bufrede øyeblikksbilder [t, x, z, rot, fart, hp].
function sampleShip(s, rt) {
  const buf = s.buf;
  while (buf.length > 1 && buf[1][0] <= rt) buf.shift();
  const a = buf[0];
  if (!a || a[0] > rt) return false;
  const b = buf[1];
  if (b && b[0] - a[0] <= 0.3) {
    const k = (rt - a[0]) / (b[0] - a[0]);
    s.x = lerp(a[1], b[1], k);
    s.z = lerp(a[2], b[2], k);
    s.rot = lerpAngle(a[3], b[3], k);
    s.speed = lerp(a[4], b[4], k);
    s.hp = b[5];
    return true;
  }
  // Ingen nyere bilder: skipet er senket, borte, eller pakkene er forsinket.
  const age = rt - a[0];
  if (age > 0.3) return false;
  s.x = a[1] + Math.sin(a[3]) * a[4] * age;
  s.z = a[2] + Math.cos(a[3]) * a[4] * age;
  s.rot = a[3];
  s.speed = a[4];
  s.hp = a[5];
  return true;
}

function updateShip(s, rt, t, dt) {
  const alive = sampleShip(s, rt);
  const view = s.view;
  if (alive && !s.alive) {
    // Nytt eller gjenoppstått skip
    s.sinking = -1;
    view.tilt.rotation.set(0, 0, 0);
    s.prevRot = s.rot;
    if (s.id === state.myId) {
      cam.heading = s.rot;
      $('dead').hidden = true;
    }
  }
  s.alive = alive;

  if (s.sinking >= 0) {
    s.sinking += dt;
    view.tilt.rotation.z += dt * 0.22;
    view.tilt.rotation.x -= dt * 0.08;
    view.root.position.y -= dt * (0.6 + s.sinking * 1.4);
    if (s.sinking < 3 && Math.random() < dt * 30) fx.bubbles(s.x, s.z);
    if (s.sinking > 5) {
      view.root.visible = false;
      s.sinking = -1;
      if (s.gone) removeShip(s);
    }
    return;
  }
  view.root.visible = alive;
  if (!alive) {
    if (s.gone) removeShip(s);
    return;
  }

  const f = { x: Math.sin(s.rot), z: Math.cos(s.rot) };
  const hb = waveHeight(s.x + f.x * 6, s.z + f.z * 6, t);
  const hs = waveHeight(s.x - f.x * 6, s.z - f.z * 6, t);
  const hl = waveHeight(s.x + f.z * 2.7, s.z - f.x * 2.7, t);
  const hr = waveHeight(s.x - f.z * 2.7, s.z + f.x * 2.7, t);
  const k = 1 - Math.exp(-dt * 5);
  const turn = Math.atan2(Math.sin(s.rot - s.prevRot), Math.cos(s.rot - s.prevRot)) / Math.max(dt, 0.001);
  s.prevRot = s.rot;
  s.lean = lerp(s.lean, clamp(turn, -1.2, 1.2) * 0.16 * (s.speed / s.stats.maxSpeed), k);
  view.root.position.set(s.x, lerp(view.root.position.y, ((hb + hs + hl + hr) / 4) * 0.85, k * 1.5), s.z);
  view.root.rotation.y = s.rot;
  view.tilt.rotation.x = lerp(view.tilt.rotation.x, Math.atan2(hs - hb, 12) * 0.8, k);
  view.tilt.rotation.z = lerp(view.tilt.rotation.z, Math.atan2(hl - hr, 5.4) * 0.6 + s.lean, k);

  const full = clamp(s.speed / s.stats.maxSpeed, 0, 1);
  for (const m of view.sails) m.scale.z = lerp(m.scale.z, 0.2 + 0.8 * full, k * 0.5);
  view.flags.forEach((flag, i) => {
    // Vinden kommer aktenfra og fyller seilene, så flaggene blåser framover og litt til siden.
    flag.rotation.y = -Math.PI / 2 + 0.45 + Math.sin(t * (3.1 + i * 0.6) + s.id + i * 2) * 0.28;
  });
  drawLabel(s);

  // Kjølvann: skum akter og ved baugen, tettere jo fortere det går.
  s.wake += Math.abs(s.speed) * dt * 0.9;
  while (s.wake > 1) {
    s.wake -= 1;
    fx.wake(s.x - f.x * 8.6, s.z - f.z * 8.6, 1.3);
    const side = Math.random() < 0.5 ? 1 : -1;
    fx.wake(s.x + f.x * 5.5 + f.z * side * 2.7, s.z + f.z * 5.5 - f.x * side * 2.7, 0.5);
  }
}

// ---------- mynter, tønner, kuler ----------

function addCoin(id, x, z, v) {
  if (state.coins.has(id)) return;
  const group = new THREE.Group();
  if (v >= 40) {
    const body = new THREE.Mesh(chestGeo, woodMat);
    const trim = new THREE.Mesh(chestTrimGeo, goldMat);
    body.castShadow = trim.castShadow = true;
    group.add(body, trim);
  } else {
    const coin = new THREE.Mesh(coinGeo, goldMat);
    coin.scale.setScalar(v >= 15 ? 1.45 : 1);
    coin.position.y = 1.5;
    coin.castShadow = true;
    group.add(coin);
  }
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(v >= 40 ? 11 : v >= 15 ? 8 : 6);
  glow.position.y = 1.5;
  group.add(glow);
  group.position.set(x, 0, z);
  scene.add(group);
  state.coins.set(id, { x, z, v, group, phase: (id * 1.7) % 6.28 });
}

function addBarrel(id, x, z) {
  if (state.barrels.has(id)) return;
  const mesh = new THREE.Mesh(barrelGeo, barrelMat);
  mesh.castShadow = true;
  mesh.position.set(x, 0, z);
  mesh.rotation.y = id * 2.4;
  scene.add(mesh);
  state.barrels.set(id, { x, z, mesh, phase: (id * 0.9) % 6.28 });
}

function removeBall(id) {
  const b = state.balls.get(id);
  if (!b) return;
  scene.remove(b.mesh);
  state.balls.delete(id);
}

const myShip = () => state.ships.get(state.myId);
function distToMe(x, z) {
  const me = myShip();
  return me ? Math.hypot(me.x - x, me.z - z) : 1e9;
}

// ---------- hendelser fra serveren ----------

function handleEvent(e, time, fresh) {
  switch (e[0]) {
    case 'c+':
      addCoin(e[1], e[2], e[3], e[4]);
      break;
    case 'c-': {
      const c = state.coins.get(e[1]);
      if (!c) break;
      if (fresh) {
        fx.sparkle(c.x, 2, c.z);
        if (e[2] === state.myId) sfx.coin();
      }
      scene.remove(c.group);
      state.coins.delete(e[1]);
      break;
    }
    case 'r+':
      addBarrel(e[1], e[2], e[3]);
      break;
    case 'r-': {
      const b = state.barrels.get(e[1]);
      if (!b) break;
      scene.remove(b.mesh);
      state.barrels.delete(e[1]);
      break;
    }
    case 'b': {
      const [, owner, side, reload, balls] = e;
      if (owner === state.myId) {
        const i = side === 1 ? 0 : 1;
        state.reload[i] = performance.now() + reload * 1000;
        state.reload[i + 2] = reload * 1000;
      }
      if (!fresh) break;
      for (const [id, x, y, z, vx, vy, vz] of balls) {
        const mesh = new THREE.Mesh(ballGeo, ballMat);
        mesh.castShadow = true;
        scene.add(mesh);
        state.balls.set(id, { t0: time, x, y, z, vx, vy, vz, mesh });
        const sp = Math.hypot(vx, vz);
        fx.muzzle(x, y - 0.6, z, vx / sp, vz / sp);
      }
      sfx.cannon(distToMe(balls[0][1], balls[0][3]));
      break;
    }
    case 'h': {
      const [, id, kind, x, y, z] = e;
      removeBall(id);
      if (!fresh) break;
      if (kind === 2) fx.dust(x, y, z);
      else fx.woodHit(x, y, z);
      sfx.hit(distToMe(x, z));
      break;
    }
    case 'x': {
      const victim = state.ships.get(e[1]);
      const killer = state.ships.get(e[2]);
      if (!victim) break;
      victim.sinking = 0;
      victim.label.sprite.visible = false;
      if (fresh) {
        fx.explosion(victim.x, 3, victim.z);
        sfx.sink(distToMe(victim.x, victim.z));
      }
      const row = document.createElement('div');
      row.append(Object.assign(document.createElement('b'), { textContent: killer ? killer.meta.n : 'Havet' }), ' senket ', Object.assign(document.createElement('b'), { textContent: victim.meta.n }));
      $('feed').prepend(row);
      setTimeout(() => row.remove(), 6000);
      if (e[1] === state.myId) {
        state.deadUntil = performance.now() + 5000;
        state.killedBy = killer ? killer.meta.n : 'havet';
        $('dead').hidden = false;
        sail = 0;
        sendInput();
      }
      break;
    }
    case 'g': {
      const s = state.ships.get(e[1]);
      if (s) s.gone = true;
      break;
    }
    case '$':
      if (e[1] === state.myId && fresh) {
        const el = document.createElement('div');
        el.textContent = `+${e[2]}`;
        el.style.left = `${50 + (Math.random() * 10 - 5)}%`;
        el.style.top = '42%';
        $('floaters').append(el);
        setTimeout(() => el.remove(), 1300);
      }
      break;
  }
}

function onMessage(msg) {
  const now = performance.now() / 1000;
  if (msg.t === 'full') {
    $('status').textContent = 'Havet er fullt akkurat nå – prøv igjen om litt.';
  } else if (msg.t === 'init') {
    state.myId = msg.id;
    state.timeOffset = msg.time - now;
    for (const m of msg.ships) setMeta(m);
    for (const c of msg.coins) addCoin(...c);
    for (const b of msg.barrels) addBarrel(...b);
    state.joined = true;
    cam.dist = 78;
    cam.pitch = 0.42;
    $('start').hidden = true;
    $('hud').hidden = false;
    updateShop();
  } else if (msg.t === 's') {
    // Den minst forsinkede pakken gir det beste anslaget på serverklokka.
    const off = msg.time - now;
    state.timeOffset = off > state.timeOffset ? off : state.timeOffset + (off - state.timeOffset) * 0.01;
    for (const [id, x, z, rot, speed, hp] of msg.s) {
      const s = state.ships.get(id);
      if (!s) continue;
      s.buf.push([msg.time, x, z, rot, speed, hp]);
      if (s.buf.length > 60) s.buf.shift();
    }
    for (const e of msg.e) {
      if (e[0] === 'm') setMeta(e[1]);
      else state.pending.push([msg.time, e]);
    }
  }
}

function connect(name) {
  const room = new URLSearchParams(location.search).get('room');
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws${room ? `?room=${encodeURIComponent(room)}` : ''}`;
  ws = new WebSocket(url);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name }));
  ws.onmessage = (ev) => onMessage(JSON.parse(ev.data));
  ws.onclose = () => {
    // Enklest og tryggest: last siden på nytt for å starte med blanke ark.
    if (state.joined) location.reload();
    else {
      $('go').disabled = false;
      if (!$('status').textContent) $('status').textContent = 'Fikk ikke kontakt med serveren.';
    }
  };
}

// ---------- styring ----------

function sendInput() {
  if (!state.joined || ws.readyState !== 1) return;
  const tu = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  const both = keys.has('Space');
  const msg = JSON.stringify({ t: 'in', th: sail / 2, tu, fl: both || keys.has('KeyQ'), fr: both || keys.has('KeyE') });
  if (msg !== lastInput) ws.send((lastInput = msg));
}

function buy(i) {
  if (state.joined && ws.readyState === 1) ws.send(JSON.stringify({ t: 'buy', k: i }));
}

addEventListener('keydown', (e) => {
  if (!state.joined || e.repeat || e.metaKey || e.ctrlKey) return;
  if (e.code === 'KeyW' || e.code === 'ArrowUp') sail = Math.min(2, sail + 1);
  else if (e.code === 'KeyS' || e.code === 'ArrowDown') sail = Math.max(0, sail - 1);
  else if (/^Digit[1-6]$/.test(e.code)) buy(Number(e.code[5]) - 1);
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
  sendInput();
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  sendInput();
});
addEventListener('blur', () => {
  keys.clear();
  sendInput();
});

let drag = null;
const view = $('view');
view.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY };
  view.setPointerCapture(e.pointerId);
});
view.addEventListener('pointermove', (e) => {
  if (!drag) return;
  cam.yaw -= (e.clientX - drag.x) * 0.005;
  cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.004, 0.1, 1.3);
  drag = { x: e.clientX, y: e.clientY };
});
view.addEventListener('pointerup', () => (drag = null));
view.addEventListener('pointercancel', () => (drag = null));
view.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.0012), 26, 160);
}, { passive: false });

$('joinform').addEventListener('submit', (e) => {
  e.preventDefault();
  $('go').disabled = true;
  $('status').textContent = '';
  initAudio();
  connect($('name').value);
});

// ---------- HUD ----------

let boardDirty = false;
const shopRows = UPGRADES.map((up, i) => {
  const row = document.createElement('button');
  row.className = 'up';
  row.innerHTML = `<kbd>${i + 1}</kbd><span>${up.name}<small>${up.desc}</small><span class="pips">${'<i></i>'.repeat(up.costs.length)}</span></span><span class="cost"></span>`;
  row.addEventListener('click', () => buy(i));
  $('uplist').append(row);
  return row;
});

function updateShop() {
  const me = myShip();
  if (!me) return;
  $('goldv').textContent = me.meta.g;
  UPGRADES.forEach((up, i) => {
    const lv = me.meta.l[i];
    const cost = up.costs[lv];
    const row = shopRows[i];
    row.classList.toggle('max', cost === undefined);
    row.classList.toggle('can', cost !== undefined && me.meta.g >= cost);
    row.querySelector('.cost').textContent = cost === undefined ? 'MAKS' : cost;
    row.querySelectorAll('.pips i').forEach((p, j) => p.classList.toggle('on', j < lv));
  });
}

function updateBoard() {
  boardDirty = false;
  const list = [...state.ships.values()].filter((s) => s.meta.k === 'p').sort((a, b) => b.meta.s - a.meta.s).slice(0, 8);
  $('boardlist').replaceChildren(
    ...list.map((s) => {
      const li = document.createElement('li');
      li.className = s.id === state.myId ? 'me' : '';
      const name = document.createElement('span');
      const dot = document.createElement('i');
      dot.style.background = `#${s.meta.c.toString(16).padStart(6, '0')}`;
      name.append(dot, s.meta.n);
      li.append(name, Object.assign(document.createElement('b'), { textContent: s.meta.s }));
      return li;
    }),
  );
}

function updateHud(now) {
  const me = myShip();
  if (!me) return;
  const frac = clamp(me.hp / me.stats.maxHp, 0, 1);
  $('hp').firstElementChild.style.width = `${frac * 100}%`;
  $('hp').classList.toggle('low', frac < 0.35);
  $('hptext').textContent = `Skrog ${Math.max(0, me.hp)} / ${me.stats.maxHp}`;
  ['left', 'right'].forEach((id, i) => {
    const k = clamp(1 - (state.reload[i] - now) / state.reload[i + 2], 0, 1);
    $(id).classList.toggle('ready', k >= 1);
    $(id).querySelector('.bar > div').style.width = `${k * 100}%`;
    aimMat[i].opacity = k >= 1 ? 0.45 : 0.12;
  });
  $('sails').querySelectorAll('.lv i').forEach((el, i) => el.classList.toggle('on', i < sail));
  if (!$('dead').hidden) {
    const left = Math.max(0, Math.ceil((state.deadUntil - now) / 1000));
    $('deadtext').textContent = `Senket av ${state.killedBy}. Halve skatten gikk tapt. Nytt skip om ${left} …`;
  }
}

const map = $('map').getContext('2d');
function drawMap() {
  const S = 380;
  const p = (v) => (v / WORLD / 2 + 0.5) * S;
  map.clearRect(0, 0, S, S);
  map.fillStyle = 'rgba(20,70,100,0.75)';
  map.fillRect(0, 0, S, S);
  for (const o of islands) {
    map.fillStyle = '#e2d39c';
    map.beginPath();
    map.arc(p(o.x), p(o.z), (o.r * 0.9 * S) / WORLD / 2, 0, 6.3);
    map.fill();
    map.fillStyle = '#5c9a45';
    map.beginPath();
    map.arc(p(o.x), p(o.z), (o.r * 0.6 * S) / WORLD / 2, 0, 6.3);
    map.fill();
  }
  map.fillStyle = '#8a5a30';
  for (const b of state.barrels.values()) map.fillRect(p(b.x) - 2, p(b.z) - 2, 4, 4);
  map.fillStyle = '#ffd24a';
  for (const c of state.coins.values()) {
    const r = c.v >= 40 ? 4 : 2;
    map.fillRect(p(c.x) - r, p(c.z) - r, r * 2, r * 2);
  }
  for (const s of state.ships.values()) {
    if (!s.alive) continue;
    const me = s.id === state.myId;
    const size = me ? 11 : 8;
    map.save();
    map.translate(p(s.x), p(s.z));
    map.rotate(-s.rot);
    map.beginPath();
    map.moveTo(0, size);
    map.lineTo(size * 0.6, -size * 0.7);
    map.lineTo(-size * 0.6, -size * 0.7);
    map.closePath();
    map.fillStyle = me ? '#ffffff' : s.meta.k === 'p' ? `#${s.meta.c.toString(16).padStart(6, '0')}` : s.meta.k === 'n' ? '#16233f' : '#f1e3b5';
    map.fill();
    map.lineWidth = 2;
    map.strokeStyle = me ? '#101820' : 'rgba(0,0,0,0.6)';
    map.stroke();
    map.restore();
  }
}

// ---------- hovedløkke ----------

const focus = new THREE.Vector3();
const titleIsland = islands.reduce((a, b) => (b.r > a.r ? b : a));
let last = performance.now();
let mapTimer = 0;

renderer.setAnimationLoop(() => {
  const nowMs = performance.now();
  const dt = Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  const t = nowMs / 1000;

  if (state.joined) {
    const rt = t + state.timeOffset - INTERP;

    // Hendelser spilles av når visningstiden når dem, så røyk og treff stemmer med skipene.
    let n = 0;
    while (n < state.pending.length && state.pending[n][0] <= rt) {
      const [time, e] = state.pending[n++];
      handleEvent(e, time, rt - time < 1);
    }
    if (n) state.pending.splice(0, n);

    for (const s of state.ships.values()) updateShip(s, rt, t, dt);

    for (const [id, b] of state.balls) {
      const tau = rt - b.t0;
      const x = b.x + b.vx * tau;
      const y = b.y + b.vy * tau - 0.5 * GRAVITY * tau * tau;
      const z = b.z + b.vz * tau;
      if (y < waveHeight(x, z, t) - 0.3 || tau > 6) {
        fx.splash(x, 0.2, z);
        sfx.splash(distToMe(x, z));
        removeBall(id);
        continue;
      }
      b.mesh.position.set(x, y, z);
      fx.trail(x, y, z);
    }

    const me = myShip();
    if (me) {
      focus.set(me.x, 4, me.z);
      cam.heading = lerpAngle(cam.heading, me.rot, 1 - Math.exp(-dt * 2.2));
      const range = cannonRange(me.stats);
      aim.forEach((mesh, i) => {
        const side = i === 0 ? 1 : -1;
        const x = me.x + Math.cos(me.rot) * side * range;
        const z = me.z - Math.sin(me.rot) * side * range;
        mesh.visible = me.alive;
        mesh.position.set(x, waveHeight(x, z, t) + 0.4, z);
        mesh.rotation.y = me.rot;
      });
    }
    updateHud(nowMs);
    if (boardDirty) updateBoard();
    if ((mapTimer += dt) > 0.15) {
      mapTimer = 0;
      drawMap();
    }
  } else {
    // Startskjerm: kameraet sirkler rolig rundt den største øya.
    focus.set(titleIsland.x, 6, titleIsland.z);
    cam.heading = t * 0.05;
    cam.dist = titleIsland.r * 2.6;
    cam.pitch = 0.2;
  }

  for (const c of state.coins.values()) {
    c.group.position.y = waveHeight(c.x, c.z, t) + 0.2 + Math.sin(t * 2 + c.phase) * 0.25;
    c.group.rotation.y = t * 1.8 + c.phase;
  }
  for (const b of state.barrels.values()) {
    b.mesh.position.y = waveHeight(b.x, b.z, t) + 0.15;
    b.mesh.rotation.x = Math.sin(t * 1.1 + b.phase) * 0.25;
    b.mesh.rotation.z = Math.cos(t * 0.9 + b.phase) * 0.15;
  }

  const yaw = cam.heading + Math.PI + cam.yaw;
  const flat = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(focus.x + Math.sin(yaw) * flat, focus.y + Math.sin(cam.pitch) * cam.dist, focus.z + Math.cos(yaw) * flat);
  camera.position.y = Math.max(camera.position.y, waveHeight(camera.position.x, camera.position.z, t) + 2.5);
  camera.lookAt(focus);

  fx.update(dt, t, camera);
  ocean.update(t, camera.position.x, camera.position.z);
  sky.update(t, focus);
  renderer.render(scene, camera);
});
