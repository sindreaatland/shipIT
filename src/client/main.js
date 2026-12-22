// Klienten: tegner verdenen, sender styring til serveren og interpolerer øyeblikksbildene den får tilbake.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD, UPGRADES, UPGRADE_KEYS, SHIP, KEGS, OIL, SHIP_CLASSES, GRAVITY, shipStats, levelCap, cannonRange, windFactor, makeIslands } from '../shared.js';
import { createOcean, waveHeight } from './ocean.js';
import { createSky, createIslands, createLife } from './world.js';
import { buildShip } from './ship.js';
import { Particles, Debris } from './effects.js';
import { Wakes } from './wake.js';
import { initAudio, sfx, ambience, setListener, setMuted } from './audio.js';
import { initMusic, toggleMusic, muteMusic } from './music.js';
import { createPixelView, sceneColor, EXPOSURE } from './pixel.js';
import { createSolo, loadSave, clearSave } from './solo.js';

const KNOTS = 0.5; // knop per fartsenhet i simuleringen: en korvett gjør 10 knop i medvind, en rask galeon 17
const INTERP = 0.12; // sekunder vi ligger bak serveren for å ha to øyeblikksbilder å interpolere mellom
const $ = (id) => document.getElementById(id);
const view = $('view');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- scene ----------

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
const pixels = createPixelView(renderer);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = EXPOSURE;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0, 0.00045);
scene.fog.color.copy(sceneColor('#b4d0e8'));
const camera = new THREE.PerspectiveCamera(60, 1, 1, 8000);

const islands = makeIslands();
const sky = createSky(renderer, scene);
scene.add(createIslands(islands));
const life = createLife(islands);
scene.add(life.group);
const ocean = createOcean({ envMap: sky.envCube, sunDir: sky.sunDir, islands });
scene.add(ocean.mesh);
const fx = new Particles(renderer);
const debris = new Debris();
const wakes = new Wakes();
scene.add(fx.points, fx.foam.points, debris.mesh, wakes.mesh);

// På høykant er bildet smalt: kameraet får videre vinkel og trekkes lenger ut, så nedslagsfeltet for
// bredsidene på begge sider av skipet fortsatt er med.
let tall = 1;
function resize() {
  pixels.resize();
  camera.aspect = pixels.width / pixels.height;
  const k = Math.min(1, Math.max(0, (1.3 - camera.aspect) / 0.8));
  camera.fov = 60 + 25 * k;
  tall = 1 + 0.6 * k;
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
// Krutttønner er mørke med en rød glød, så de kan skilles fra vanlige tønner.
const mineMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x6a5a5a, roughness: 0.7, emissive: 0x5a0a00 });
const mineGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff3b1f, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
// Brennende olje: en mørk flekk på vannet med flammer over.
const oilGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
const oilMat = new THREE.MeshBasicMaterial({ color: 0x0c0705, transparent: true, opacity: 0.72, depthWrite: false, fog: false });
// Skinnet fra flammene på vannet rundt.
const fireGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1, 0.5, 0.06).multiplyScalar(0.35), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false });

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
  aground: 0,
  joined: false,
  myId: 0,
  ships: new Map(),
  coins: new Map(),
  barrels: new Map(),
  mines: new Map(),
  oil: [], // brennende flekker: { x, z, r, until (servertid), mesh }
  balls: new Map(),
  pending: [], // hendelser som venter på at visningstiden skal ta dem igjen
  timeOffset: null,
  reload: [0, 0, 0, 0, 0], // klart-tidspunkt for babord, styrbord, baug, akter og krutttønner
  reloadTime: [1, 1, 1, 1, 1], // og ladetiden
  deadUntil: 0,
  killedBy: '',
  wind: 0, // retningen vinden blåser mot, glattet
  windTarget: 0,
  streak: 0, // mynter plukket på rad
  streakAt: 0,
};
let ws = null; // WebSocket mot serveren, eller den lokale simuleringen når man spiller alene
let solo = null;
let sail = 0;
let mapPinned = false; // det store kartet holdes åpent etter et trykk på minikartet
// Berøringsskjerm: knapper på skjermen i stedet for tastatur.
let touch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', touch);
let lastInput = '';
const keys = new Set();
const cam = { heading: 0, yaw: 0, pitch: 0.42, dist: 78, shake: 0 };
let muted = false;

// ---------- skip ----------

// Navn og skrogstyrke over hvert skip er HTML-elementer, så teksten er skarp selv om bildet er i lav oppløsning.
function makeLabel() {
  const el = document.createElement('div');
  el.className = 'nametag';
  el.innerHTML = '<span></span><i><b></b></i>';
  el.hidden = true;
  $('labels').append(el);
  return { el, name: el.firstChild, bar: el.querySelector('b'), key: '' };
}

function drawLabel(s) {
  const frac = clamp(s.hp / s.stats.maxHp, 0, 1);
  const key = s.meta.n + s.meta.k + Math.round(frac * 40);
  if (key === s.label.key) return;
  s.label.key = key;
  s.label.name.textContent = s.meta.n;
  s.label.el.dataset.kind = s.meta.k;
  s.label.el.classList.toggle('own', s.id === state.myId); // eget skip: bare livsstolpen, uten navn
  s.label.bar.style.width = `${frac * 100}%`;
  s.label.bar.className = frac > 0.35 ? '' : 'low';
}

// Fra verden til skjermpiksler, eller null om punktet er bak kameraet.
const projected = new THREE.Vector3();
function toScreen(x, y, z) {
  projected.set(x, y, z).project(camera);
  if (projected.z > 1 || projected.z < -1) return null;
  return [(projected.x * 0.5 + 0.5) * view.clientWidth, (0.5 - projected.y * 0.5) * view.clientHeight];
}

// Tall som stiger opp fra et treff og viser skaden.
const hits = [];
function showDamage(x, y, z, dmg, cls) {
  const el = document.createElement('div');
  el.className = `dmg ${cls}`;
  el.textContent = `-${dmg}`;
  $('labels').append(el);
  hits.push({ el, x, y, z, age: 0 });
}

function placeOverlays(dt) {
  for (const s of state.ships.values()) {
    const show = s.alive && s.sinking < 0 && camera.position.distanceTo(s.view.root.position) < 420;
    const at = show && toScreen(s.x, s.view.root.position.y + s.view.labelY, s.z);
    s.label.el.hidden = !at;
    if (at) s.label.el.style.transform = `translate(${Math.round(at[0])}px, ${Math.round(at[1])}px)`;
  }
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    h.age += dt;
    const at = h.age < 1.1 && toScreen(h.x, h.y + 2 + h.age * 7, h.z);
    if (!at) {
      h.el.remove();
      hits.splice(i, 1);
      continue;
    }
    h.el.style.transform = `translate(${Math.round(at[0])}px, ${Math.round(at[1])}px)`;
    h.el.style.opacity = Math.min(1, (1.1 - h.age) * 3);
  }
  placeGuide();
}

function setMeta(m) {
  let s = state.ships.get(m.i);
  if (!s) {
    s = {
      id: m.i, buf: [], alive: false, sinking: -1, gone: false, x: 0, z: 0, rot: 0, speed: 0, hp: 1, label: makeLabel(), view: null, viewKey: '',
      wake: 0, trail: [], head: null, lean: 0, roll: 0, pitch: 0, jolt: 0, joltV: 0, fill: 0.2, flash: 0, emit: 0, burning: 0,
    };
    state.ships.set(m.i, s);
  }
  const bought = s.meta && m.l.some((v, i) => v > s.meta.l[i]);
  s.meta = m;
  s.stats = shipStats(m.l);
  // Forrådet (tønner og olje) synes ikke på skipet, så modellen bygges ikke på nytt når det brukes.
  const key = m.k + m.c + m.l.filter((_, i) => !UPGRADES[i].stock).join();
  if (key !== s.viewKey) {
    // Nye oppgraderinger synes på skipet, så modellen bygges på nytt.
    const old = s.view;
    s.view = buildShip(m.k, m.c, m.l);
    s.viewKey = key;
    s.view.root.visible = false;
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
  s.label.el.remove();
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
    s.roll = s.pitch = s.jolt = s.joltV = 0;
    s.prevRot = s.rot;
    if (s.id === state.myId) {
      cam.heading = s.rot;
      if (!$('dead').hidden) sfx.bell();
      $('dead').hidden = true;
    }
  }
  s.alive = alive;
  s.head = null;
  const f = { x: Math.sin(s.rot), z: Math.cos(s.rot) };
  const wind = { x: Math.sin(state.wind) * 5, z: Math.cos(state.wind) * 5 }; // røyken driver med vinden
  // Et punkt på skipet (lx mot babord, lz mot baugen) i verdenskoordinater.
  const size = s.stats.size;
  const at = (lx, lz) => [s.x + (f.x * lz + f.z * lx) * size, s.z + (f.z * lz - f.x * lx) * size];
  const y = view.root.position.y;

  if (s.sinking >= 0) {
    // Skipet legger seg over, baugen reiser seg, og det glir ned med akterenden først.
    const k = (s.sinking += dt);
    view.tilt.rotation.z += dt * 0.2;
    view.tilt.rotation.x -= dt * (0.1 + k * 0.06);
    view.root.position.y -= dt * (0.5 + k * 1.3);
    if (k < 2.4 && Math.random() < dt * 16) {
      const [x, z] = at(rand(-2, 2), rand(-6, 6));
      fx.fire(x, y + 2.5, z);
      fx.smoke(x, y + 3, z, true, wind.x, wind.z);
    }
    if (k < 3.6) {
      if (Math.random() < dt * 30) fx.bubbles(s.x, s.z);
      if (Math.floor(k * 2) !== Math.floor((k - dt) * 2)) fx.ring(s.x, s.z, 3 + k * 2.5);
    }
    if (k > 5) {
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

  const hb = waveHeight(s.x + f.x * 6, s.z + f.z * 6, t);
  const hs = waveHeight(s.x - f.x * 6, s.z - f.z * 6, t);
  const hl = waveHeight(s.x + f.z * 2.7, s.z - f.x * 2.7, t);
  const hr = waveHeight(s.x - f.z * 2.7, s.z + f.x * 2.7, t);
  const k = 1 - Math.exp(-dt * 5);
  const turn = Math.atan2(Math.sin(s.rot - s.prevRot), Math.cos(s.rot - s.prevRot)) / Math.max(dt, 0.001);
  s.prevRot = s.rot;
  s.lean = lerp(s.lean, clamp(turn, -1.2, 1.2) * 0.16 * (s.speed / s.stats.maxSpeed), k);
  s.pitch = lerp(s.pitch, Math.atan2(hs - hb, 12) * 0.8, k);
  s.roll = lerp(s.roll, Math.atan2(hl - hr, 5.4) * 0.6 + s.lean, k);
  // Treff og rekyl gir skipet et rykk som dør ut som en dempet fjær.
  s.joltV += (-s.jolt * 60 - s.joltV * 7) * dt;
  s.jolt += s.joltV * dt;
  view.root.position.set(s.x, lerp(y, ((hb + hs + hl + hr) / 4) * 0.85, k * 1.5), s.z);
  view.root.rotation.y = s.rot;
  view.tilt.rotation.x = s.pitch;
  view.tilt.rotation.z = s.roll + s.jolt;

  // Seilene står fulle i fart. Mot vinden mister de trykket og blafrer.
  const rel = state.wind - s.rot;
  const against = clamp(-Math.cos(rel), 0, 1);
  const full = clamp(s.speed / (s.stats.maxSpeed * 1.25), 0, 1);
  s.fill = lerp(s.fill, 0.18 + 0.82 * full, k * 0.5);
  view.sails.forEach((m, i) => {
    m.scale.z = s.fill * (1 + against * 0.45 * Math.sin(t * 13 + i * 1.9 + s.id));
  });
  view.flags.forEach((flag, i) => {
    flag.rotation.y = rel - Math.PI / 2 + Math.sin(t * (3.1 + i * 0.6) + s.id + i * 2) * 0.28;
  });
  drawLabel(s);

  // Skader synes: hull i seilene, røyk fra dekket, og brann når det står om livet.
  const frac = s.hp / s.stats.maxHp;
  view.setDamage(frac < 0.3 ? 2 : frac < 0.6 ? 1 : 0);
  if (s.flash > 0) view.flash((s.flash = Math.max(0, s.flash - dt * 4)));
  if (frac < 0.6 && (s.emit += dt) > (frac < 0.3 ? 0.07 : 0.17)) {
    s.emit = 0;
    // Brannen står i skansekledningen midtskips og akter, der den synes fra alle kanter.
    const [x1, z1] = at(2.4, 1.5);
    const [x2, z2] = at(-2.2, -3.6);
    fx.smoke(x1, y + 4, z1, frac < 0.3, wind.x, wind.z);
    if (frac < 0.3) {
      fx.fire(x1, y + 3.4, z1);
      fx.fire(x2, y + 4.2, z2);
      fx.smoke(x2, y + 5, z2, true, wind.x, wind.z);
    }
  }

  // Skipet ligger i brennende olje: flammer langs dekket til det er ute av den.
  if (s.burning && Math.random() < dt * 26) {
    const [x, z] = at(rand(-2, 2), rand(-6.5, 6.5));
    fx.flame(x, y + 2.8 * size, z, wind.x, wind.z, 0.9);
    if (Math.random() < 0.3) fx.smoke(x, y + 5 * size, z, true, wind.x, wind.z);
  }

  // Kjølvann bak akterenden, og skum og sprut der baugen kløyver bølgene.
  const [sx, sz] = at(0, -7.6);
  wakes.track(s.trail, sx, sz, s.rot, s.speed, t);
  s.head = [sx, sz, f.z, -f.x, t, Math.abs(s.speed)];
  s.wake += Math.abs(s.speed) * dt * 0.9;
  while (s.wake > 1) {
    s.wake -= 1;
    const side = Math.random() < 0.5 ? 1 : -1;
    const [bx, bz] = at(side * 1.5, 6.4);
    fx.wake(bx, bz, 0.5);
    if (s.speed > s.stats.maxSpeed * 0.6) fx.spray(bx, y + 0.5, bz, f.z * side, -f.x * side);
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

function addMine(id, x, z) {
  if (state.mines.has(id)) return;
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(barrelGeo, mineMat);
  mesh.rotation.z = Math.PI / 2; // står oppreist i vannet
  mesh.castShadow = true;
  const glow = new THREE.Sprite(mineGlowMat);
  glow.scale.setScalar(5);
  glow.position.y = 1.6;
  group.add(mesh, glow);
  group.position.set(x, 0, z);
  scene.add(group);
  state.mines.set(id, { x, z, group, glow, phase: (id * 1.3) % 6.28 });
}

function addOil(x, z, r, until) {
  const mesh = new THREE.Mesh(oilGeo, oilMat);
  mesh.scale.setScalar(r);
  mesh.position.set(x, 0, z);
  mesh.renderOrder = 4;
  const glow = new THREE.Sprite(fireGlowMat);
  glow.position.y = 1.5 / r;
  glow.scale.setScalar(5);
  mesh.add(glow);
  scene.add(mesh);
  state.oil.push({ x, z, r, until, mesh, glow, phase: (x * 7.3 + z * 3.1) % 6.28 });
}

function removeBall(id) {
  const b = state.balls.get(id);
  if (!b) return;
  scene.remove(b.mesh);
  state.balls.delete(id);
}

const myShip = () => state.ships.get(state.myId);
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
        if (e[2] === state.myId) {
          const now = performance.now();
          state.streak = now - state.streakAt < 2500 ? state.streak + 1 : 0;
          state.streakAt = now;
          sfx.coin(c.v, state.streak);
        }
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
      if (fresh) {
        debris.burst(b.x, 1, b.z, 5, 7);
        fx.splash(b.x, 0.2, b.z);
      }
      scene.remove(b.mesh);
      state.barrels.delete(e[1]);
      break;
    }
    case 'b': {
      const [, owner, side, reload, balls] = e;
      if (owner === state.myId) {
        const i = [1, -1, 2, -2].indexOf(side);
        state.reload[i] = performance.now() + reload * 1000;
        state.reloadTime[i] = reload * 1000;
      }
      if (!fresh) break;
      for (const [id, x, y, z, vx, vy, vz] of balls) {
        const mesh = new THREE.Mesh(ballGeo, ballMat);
        mesh.castShadow = true;
        scene.add(mesh);
        state.balls.set(id, { t0: time, x, y, z, vx, vy, vz, mesh, owner });
        const sp = Math.hypot(vx, vz);
        fx.muzzle(x, y - 0.6, z, vx / sp, vz / sp);
      }
      // Kanonene fyrer én etter én bortover skutesiden, og rekylen krenger skipet.
      balls.slice(0, 6).forEach((b, i) => sfx.cannon(b[1], b[3], i * rand(0.05, 0.09)));
      const shooter = state.ships.get(owner);
      if (shooter && Math.abs(side) === 1) shooter.joltV += side * 0.7;
      if (owner === state.myId) cam.shake = Math.max(cam.shake, 0.5);
      break;
    }
    case 'h': {
      const [, id, kind, x, y, z, victimId, dmg, by] = e; // `by` er eieren når skaden kom fra en krutttønne
      const ball = state.balls.get(id);
      removeBall(id);
      if (!fresh) break;
      if (kind === 2) {
        fx.dust(x, y, z);
        sfx.thud(x, z);
        break;
      }
      fx.woodHit(x, y, z);
      debris.burst(x, y, z, 2, 7);
      const victim = state.ships.get(victimId);
      const mine = victimId === state.myId;
      sfx.hit(x, z, mine);
      if (!victim) break;
      // Skipet blinker, krenger bort fra treffet, og skaden vises som et tall.
      victim.flash = 1;
      const side = (x - victim.x) * Math.cos(victim.rot) - (z - victim.z) * Math.sin(victim.rot) > 0 ? 1 : -1;
      victim.joltV += side * (0.7 + dmg * 0.03);
      showDamage(x, y, z, dmg, mine ? 'me' : (ball ? ball.owner : by) === state.myId ? 'mine' : '');
      if (mine) hurtFlash(1.1);
      break;
    }
    case 'o':
      addOil(e[1], e[2], e[3], time + e[4]);
      break;
    case 'n+':
      addMine(e[1], e[2], e[3]);
      if (e[4] === state.myId) {
        state.reload[4] = performance.now() + e[5] * 1000;
        state.reloadTime[4] = e[5] * 1000;
        if (fresh) sfx.splash(e[2], e[3]);
      }
      break;
    case 'n-': {
      const m = state.mines.get(e[1]);
      if (!m) break;
      if (fresh && e[2]) {
        fx.explosion(m.x, 1.5, m.z);
        fx.splash(m.x, 0.2, m.z);
        fx.ring(m.x, m.z, 5);
        debris.burst(m.x, 1.5, m.z, 10, 12);
        sfx.cannon(m.x, m.z);
        sfx.hit(m.x, m.z, false);
        if (camera.position.distanceTo(m.group.position) < 160) cam.shake = Math.max(cam.shake, 0.8);
      }
      scene.remove(m.group);
      state.mines.delete(e[1]);
      break;
    }
    case 'k': {
      // To skip har støtt sammen: e[1] og e[2] er skipene, e[5] og e[6] skaden hvert av dem tok.
      const [, , , x, z] = e;
      if (!fresh) break;
      const mine = e[1] === state.myId || e[2] === state.myId;
      fx.woodHit(x, 2, z);
      debris.burst(x, 2, z, 6, 9);
      sfx.hit(x, z, mine);
      sfx.thud(x, z);
      for (const k of [1, 2]) {
        const s = state.ships.get(e[k]);
        if (!s) continue;
        s.flash = 1;
        s.joltV += ((x - s.x) * Math.cos(s.rot) - (z - s.z) * Math.sin(s.rot) > 0 ? 1 : -1) * 1.2;
        showDamage(s.x, 5, s.z, e[k + 4], e[k] === state.myId ? 'me' : mine ? 'mine' : '');
      }
      if (mine) hurtFlash(1.3);
      break;
    }
    case 'x': {
      const victim = state.ships.get(e[1]);
      const killer = state.ships.get(e[2]);
      if (!victim) break;
      victim.sinking = 0;
      if (fresh) {
        fx.explosion(victim.x, 3, victim.z);
        debris.burst(victim.x, 3, victim.z, 18, 13);
        sfx.sink(victim.x, victim.z);
        if (camera.position.distanceTo(victim.view.root.position) < 160) cam.shake = Math.max(cam.shake, 0.9);
      }
      const row = document.createElement('div');
      row.append(Object.assign(document.createElement('b'), { textContent: killer ? killer.meta.n : 'Havet' }), ' senket ', Object.assign(document.createElement('b'), { textContent: victim.meta.n }));
      $('feed').prepend(row);
      setTimeout(() => row.remove(), 6000);
      if (e[1] === state.myId) {
        state.deadUntil = performance.now() + 5000;
        state.killedBy = killer ? killer.meta.n : 'havet';
        $('dead').hidden = false;
        cam.shake = 1.8;
        sfx.lost();
        sail = 0;
        setAground(0);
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
    state.wind = state.windTarget = msg.wind;
    for (const m of msg.ships) setMeta(m);
    for (const c of msg.coins) addCoin(...c);
    for (const b of msg.barrels) addBarrel(...b);
    for (const m of msg.mines) addMine(...m);
    for (const [x, z, r, left] of msg.oil) addOil(x, z, r, msg.time + left);
    state.joined = true;
    cam.dist = 78;
    cam.pitch = 0.42;
    $('start').hidden = true;
    $('hud').hidden = false;
    updateShop();
  } else if (msg.t === 's') {
    // Den minst forsinkede pakken gir det beste anslaget på serverklokka.
    const off = msg.time - now;
    state.timeOffset = state.timeOffset === null || off > state.timeOffset ? off : state.timeOffset + (off - state.timeOffset) * 0.01;
    state.windTarget = msg.w;
    for (const [id, x, z, rot, speed, hp, aground, burning] of msg.s) {
      if (id === state.myId) setAground(aground);
      const s = state.ships.get(id);
      if (!s) continue;
      s.burning = burning;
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
      $('go').disabled = $('solo').disabled = false;
      if (!$('status').textContent) $('status').textContent = 'Fikk ikke kontakt med serveren.';
    }
  };
}

// Alene: verdenen simuleres her i nettleseren, og skipet lagres mellom øktene.
function playSolo(name) {
  document.body.classList.add('solo');
  ws = solo = createSolo(cleanName(name), onMessage, () => (state.timeOffset = null));
  solo.start();
}

const cleanName = (name) => String(name).replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || 'Pirat';

// ---------- styring ----------

// Skipet mitt står på grunn (1 = med baugen, -1 = med hekken): dunk, risting og et varsel om veien løs.
function setAground(dir = 0) {
  if (dir === state.aground) return;
  state.aground = dir;
  $('aground').hidden = !dir;
  if (!dir) return;
  if (touch) $('aground').textContent = dir > 0 ? 'På grunn! Rev seilene og rygg løs' : 'På grunn! Heis seil';
  else $('aground').innerHTML = dir > 0 ? 'På grunn! Rygg med <kbd>S</kbd>' : 'På grunn! Seil forover med <kbd>W</kbd>';
  const me = myShip();
  if (me) sfx.thud(me.x, me.z);
  cam.shake = Math.max(cam.shake, 0.9);
}

// Rødt blaff i kanten av skjermen og risting når mitt eget skip tar skade.
function hurtFlash(shake) {
  cam.shake = Math.max(cam.shake, shake);
  const hurt = $('hurt');
  hurt.classList.remove('on');
  void hurt.offsetWidth; // starter animasjonen på nytt
  hurt.classList.add('on');
}

function sendInput() {
  if (!state.joined || ws.readyState !== 1) return;
  const tu = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  const both = keys.has('Space');
  const msg = JSON.stringify({ t: 'in', th: sail < 0 ? -1 : sail / 2, tu, fl: both || keys.has('KeyQ'), fr: both || keys.has('KeyE'), ff: keys.has('KeyF'), fb: keys.has('KeyR'), fm: keys.has('KeyG'), fo: keys.has('KeyH') });
  if (msg !== lastInput) ws.send((lastInput = msg));
}

function buy(i) {
  if (state.joined && ws.readyState === 1) ws.send(JSON.stringify({ t: 'buy', k: i }));
}

addEventListener('keydown', (e) => {
  if (state.joined && e.code === 'Tab') e.preventDefault(); // Tab holder det store kartet åpent i stedet for å flytte fokus
  if (!state.joined || e.repeat || e.metaKey || e.ctrlKey) return;
  if (e.code === 'KeyW' || e.code === 'ArrowUp') changeSail(1);
  else if (e.code === 'KeyS' || e.code === 'ArrowDown') changeSail(-1);
  else if (e.code === 'KeyM') toggleSound();
  else if (e.code === 'KeyT') cycleFollow();
  else if (e.code === 'Escape') openShop(false);
  else if (UPGRADE_CODES.includes(e.code)) buy(UPGRADE_CODES.indexOf(e.code));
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

// Seilene: 0 = revet, 1 og 2 = halv og full fart, -1 = rygg.
function changeSail(step) {
  const before = sail;
  sail = clamp(sail + step, -1, 2);
  if (sail === before) return;
  sfx.sail(sail > before);
  sendInput();
}

// Knapper på skjermen virker som tastene de står for, så lenge de holdes nede. Hver knapp følger sin
// egen finger, så man kan styre og fyre samtidig.
function holdKey(id, code) {
  const el = $(id);
  const release = () => {
    el.classList.remove('down');
    if (keys.delete(code)) sendInput();
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId); // fingeren kan gli utenfor knappen uten å slippe den
    } catch {}
    el.classList.add('down');
    keys.add(code);
    sendInput();
  });
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
}
holdKey('left', 'KeyQ');
holdKey('right', 'KeyE');
holdKey('bow', 'KeyF');
holdKey('aft', 'KeyR');
holdKey('mine', 'KeyG');
holdKey('oil', 'KeyH');
holdKey('steerl', 'KeyA');
holdKey('steerr', 'KeyD');
$('sailup').addEventListener('pointerdown', () => changeSail(1));
$('saildn').addEventListener('pointerdown', () => changeSail(-1));
$('minimap').addEventListener('click', () => (mapPinned = !mapPinned));
$('bigmap').addEventListener('click', () => (mapPinned = false));
// Lang-trykk skal ikke åpne menyer eller markere tekst midt i spillet.
$('hud').addEventListener('contextmenu', (e) => e.preventDefault());
// Første berøring på en skjerm som også har mus slår på skjermknappene.
addEventListener('pointerdown', (e) => {
  if (touch || e.pointerType !== 'touch') return;
  touch = true;
  document.body.classList.add('touch');
  setCompact();
}, true);

function toggleSound() {
  setMuted((muted = !muted));
  muteMusic(muted);
  $('sound').classList.toggle('off', muted);
}
$('sound').addEventListener('click', toggleSound);

const showMusic = (on) => $('music').classList.toggle('off', !on);
$('music').addEventListener('click', () => showMusic(toggleMusic()));

// Én finger (eller musa) dreier kameraet, to fingre som knipes sammen zoomer.
const drags = new Map();
view.addEventListener('pointerdown', (e) => {
  drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
  view.setPointerCapture(e.pointerId);
});
view.addEventListener('pointermove', (e) => {
  const d = drags.get(e.pointerId);
  if (!d) return;
  if (drags.size === 1) {
    cam.yaw -= (e.clientX - d.x) * 0.005;
    cam.pitch = clamp(cam.pitch + (e.clientY - d.y) * 0.004, 0.1, 1.3);
  } else if (drags.size === 2) {
    const [o] = [...drags.values()].filter((v) => v !== d);
    const before = Math.hypot(d.x - o.x, d.y - o.y);
    const after = Math.hypot(e.clientX - o.x, e.clientY - o.y);
    if (before > 10 && after > 10) cam.dist = clamp((cam.dist * before) / after, 26, 160);
  }
  d.x = e.clientX;
  d.y = e.clientY;
});
const endDrag = (e) => drags.delete(e.pointerId);
view.addEventListener('pointerup', endDrag);
view.addEventListener('pointercancel', endDrag);
view.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.0012), 26, 160);
}, { passive: false });

// Startskjermen: spill alene (og fortsett på det lagrede skipet) eller sammen med andre.
function showSave() {
  const save = loadSave();
  $('saved').hidden = !save;
  $('solo').textContent = save ? 'Fortsett alene' : 'Spill alene';
  $('newship').textContent = 'Nytt skip';
  delete $('newship').dataset.sure;
  if (!save) return;
  const ups = save.lv.reduce((a, b) => a + b, 0);
  $('savedtext').textContent = `Skuta di ligger klar: ${save.gold} gull og ${ups} ${ups === 1 ? 'oppgradering' : 'oppgraderinger'}.`;
}
showSave();
$('name').value = localStorage.getItem('shipit-name') || loadSave()?.name || '';
// Å starte på nytt sletter det lagrede skipet, så knappen må trykkes to ganger.
$('newship').addEventListener('click', () => {
  if (!$('newship').dataset.sure) {
    $('newship').dataset.sure = 1;
    $('newship').textContent = 'Slette skuta? Trykk igjen';
    return;
  }
  clearSave();
  showSave();
});

$('joinform').addEventListener('submit', (e) => {
  e.preventDefault();
  $('go').disabled = $('solo').disabled = true;
  $('status').textContent = '';
  try {
    localStorage.setItem('shipit-name', $('name').value);
  } catch {}
  initAudio();
  showMusic(initMusic());
  if (e.submitter === $('go')) connect($('name').value);
  else playSolo($('name').value);
});

// ---------- HUD ----------

let boardDirty = false;
const UPGRADE_CODES = UPGRADE_KEYS.map((k) => (k >= '0' && k <= '9' ? `Digit${k}` : `Key${k}`));
const shopRows = UPGRADES.map((up, i) => {
  const row = document.createElement('button');
  row.className = i === SHIP ? 'up ship' : 'up';
  row.innerHTML = `<kbd>${UPGRADE_KEYS[i]}</kbd><span><span class="name">${up.name}</span><small>${up.desc}</small><span class="pips">${'<i></i>'.repeat(up.costs.length)}</span></span><span class="cost"></span>`;
  row.addEventListener('click', () => buy(i));
  $('uplist').append(row);
  return row;
});

function updateShop() {
  const me = myShip();
  if (!me) return;
  const lvs = me.meta.l;
  $('goldv').textContent = me.meta.g;
  $('shopgold').textContent = `${me.meta.g} gull`;
  let any = false;
  UPGRADES.forEach((up, i) => {
    const lv = lvs[i];
    const cost = up.costs[lv];
    const row = shopRows[i];
    // Nivåer over taket for skipsklassen er låst til man har kjøpt større skute.
    const locked = cost !== undefined && lv >= levelCap(lvs, i);
    const can = cost !== undefined && !locked && me.meta.g >= cost;
    any ||= can;
    row.classList.toggle('max', cost === undefined);
    row.classList.toggle('locked', locked);
    row.classList.toggle('can', can);
    row.querySelector('.cost').textContent = cost === undefined ? (up.stock ? 'FULLT' : 'MAKS') : locked ? 'Større skute' : cost;
    row.querySelectorAll('.pips i').forEach((p, j) => {
      p.classList.toggle('on', j < lv);
      p.classList.toggle('off', j >= levelCap(lvs, i));
    });
    if (i === SHIP) row.querySelector('.name').textContent = cost === undefined ? SHIP_CLASSES[lv] : `Kjøp ${SHIP_CLASSES[lv + 1].toLowerCase()}`;
  });
  $('shopbtn').classList.toggle('can', any);
}

// På små skjermer og berøringsskjermer er verftet et panel som åpnes med en knapp.
const smallScreen = matchMedia('(max-width: 1000px), (max-height: 720px)');
const setCompact = () => document.body.classList.toggle('compact', touch || smallScreen.matches);
smallScreen.addEventListener('change', setCompact);
setCompact();
function openShop(open = !document.body.classList.contains('shop')) {
  document.body.classList.toggle('shop', open);
}
$('shopbtn').addEventListener('click', () => openShop());
$('shopclose').addEventListener('click', () => openShop(false));

function updateBoard() {
  boardDirty = false;
  const list = [...state.ships.values()].filter((s) => s.meta.k === 'p').sort((a, b) => b.meta.s - a.meta.s).slice(0, 8);
  $('boardlist').replaceChildren(
    ...list.map((s) => {
      const li = document.createElement('li');
      li.className = s.id === state.myId ? 'me' : s.id === follow ? 'follow' : '';
      if (s.id !== state.myId) li.addEventListener('click', () => setFollow(s.id));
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
  $('hp').classList.toggle('burn', !!me.burning);
  $('hptext').textContent = `${me.burning ? 'Brann!' : SHIP_CLASSES[me.stats.cls]} ${Math.max(0, me.hp)} / ${me.stats.maxHp}`;
  ['left', 'right', 'bow', 'aft', 'mine'].forEach((id, i) => {
    const k = clamp(1 - (state.reload[i] - now) / state.reloadTime[i], 0, 1);
    if (k >= 1 && !$(id).classList.contains('ready') && state.reload[i]) sfx.loaded(i === 0 ? 1 : i === 1 ? -1 : 0);
    $(id).classList.toggle('ready', k >= 1);
    $(id).querySelector('.bar > div').style.width = `${k * 100}%`;
    if (i < 2) aimMat[i].opacity = k >= 1 ? 0.45 : 0.12;
  });
  // Jaktkanonene vises først når skipet har dem.
  $('bow').hidden = !me.stats.bow;
  $('aft').hidden = !me.stats.stern;
  // Tønner og olje vises bare når det er noe om bord.
  $('mine').hidden = !me.meta.l[KEGS];
  $('minecount').textContent = me.meta.l[KEGS];
  $('oil').hidden = !me.meta.l[OIL];
  $('sails').querySelectorAll('.lv i').forEach((el, i) => el.classList.toggle('on', i < sail));
  $('sails').classList.toggle('back', sail < 0);

  // Vindpila viser hvor vinden blåser i bildet; teksten sier hva den gjør med farten din.
  const along = Math.cos(state.wind - me.rot);
  $('windarrow').style.transform = `rotate(${(cam.heading + cam.yaw - state.wind).toFixed(2)}rad)`;
  $('windname').textContent = along > 0.5 ? 'Medvind' : along < -0.5 ? 'Motvind' : 'Sidevind';
  $('windpct').textContent = `${Math.round(windFactor(me.rot, state.wind) * 100)} % fart`;
  $('wind').dataset.w = along > 0.5 ? 'good' : along < -0.5 ? 'bad' : '';
  const knots = (Math.abs(me.alive ? me.speed : 0) * KNOTS).toFixed(1).replace('.', ',');
  if ($('knotv').textContent !== knots) $('knotv').textContent = knots;
  if (!$('dead').hidden) {
    const left = Math.max(0, Math.ceil((state.deadUntil - now) / 1000));
    $('deadtext').textContent = `Senket av ${state.killedBy}. Halve skatten gikk tapt. Nytt skip om ${left} …`;
  }
}

// ---------- Finn andre spillere ----------

// Pila og ringen på kartet peker ut nærmeste spiller, eller den du har valgt med T eller et klikk i topplista.
let follow = 0;
function guideTarget(me) {
  let best = null;
  let bestD = Infinity;
  for (const s of state.ships.values()) {
    if (s.meta.k !== 'p' || s.id === state.myId || !s.alive || s.sinking >= 0) continue;
    if (s.id === follow) return s;
    const d = Math.hypot(s.x - me.x, s.z - me.z);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function setFollow(id) {
  follow = id === follow ? 0 : id;
  boardDirty = true;
}

// T blar gjennom spillerne i alfabetisk rekkefølge, og til slutt tilbake til «nærmeste».
function cycleFollow() {
  const list = [...state.ships.values()].filter((s) => s.meta.k === 'p' && s.id !== state.myId).sort((a, b) => a.meta.n.localeCompare(b.meta.n) || a.id - b.id);
  const next = list[list.findIndex((s) => s.id === follow) + 1];
  follow = next ? next.id : 0;
  boardDirty = true;
}

const guide = { el: $('guide'), arrow: $('guide').firstElementChild, name: $('guide').lastElementChild, key: '' };
function placeGuide() {
  const me = myShip();
  const t = me && me.alive ? guideTarget(me) : null;
  let hide = !t || keys.has('Tab') || mapPinned; // det store kartet viser det samme
  if (!hide && !t.label.el.hidden) {
    // Står skipet i bildet med navneskilt over seg, trengs ikke pila.
    const at = toScreen(t.x, 4, t.z);
    hide = !!at && at[0] > 0 && at[0] < view.clientWidth && at[1] > 0 && at[1] < view.clientHeight;
  }
  guide.el.hidden = hide;
  if (hide) return;
  const key = `${t.meta.n}|${t.meta.c}|${t.id === follow}`;
  if (key !== guide.key) {
    guide.key = key;
    guide.name.textContent = t.meta.n;
    guide.el.style.setProperty('--c', `#${t.meta.c.toString(16).padStart(6, '0')}`);
    guide.el.classList.toggle('pinned', t.id === follow);
  }
  // Retningen regnes i kartplanet sett fra kameraet: rett fram er opp på skjermen.
  const fx = focus.x - camera.position.x;
  const fz = focus.z - camera.position.z;
  const dx = t.x - me.x;
  const dz = t.z - me.z;
  const a = Math.atan2(dz * fx - dx * fz, dx * fx + dz * fz);
  const x = view.clientWidth * (0.5 + Math.sin(a) * 0.21);
  const y = view.clientHeight * (0.5 - Math.cos(a) * 0.31);
  guide.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  guide.arrow.style.transform = `rotate(${a.toFixed(2)}rad)`;
}

// ---------- Kart ----------

// Minikartet og det store kartet (åpent så lenge Tab holdes) tegnes av samme funksjon i hver sin størrelse.
function makeMap(canvasId, namesId) {
  const cv = $(canvasId);
  return { ctx: cv.getContext('2d'), S: cv.width, names: $(namesId), tags: [] };
}
const miniMap = makeMap('map', 'mapnames');
const bigMap = makeMap('bigmapcv', 'bigmapnames');

function drawMap({ ctx: map, S, names, tags }) {
  const m = Math.sqrt(S / 128); // merkene vokser saktere enn kartet, så det store kartet blir ryddig
  const p = (v) => (v / WORLD / 2 + 0.5) * S;
  const me = myShip();
  const target = me && me.alive ? guideTarget(me) : null;
  map.fillStyle = '#143f63';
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
  const dot = Math.round(m);
  map.fillStyle = '#9a6a3c';
  for (const b of state.barrels.values()) map.fillRect(Math.round(p(b.x)), Math.round(p(b.z)), dot, dot);
  map.fillStyle = '#ff4a2a';
  for (const b of state.mines.values()) map.fillRect(Math.round(p(b.x)), Math.round(p(b.z)), dot * 2, dot * 2);
  map.fillStyle = '#ff9a2a';
  for (const o of state.oil) map.fillRect(Math.round(p(o.x)), Math.round(p(o.z)), dot, dot);
  map.fillStyle = '#ffd24a';
  for (const c of state.coins.values()) {
    const r = (c.v >= 40 ? 2 : 1) * dot;
    map.fillRect(Math.round(p(c.x)), Math.round(p(c.z)), r, r);
  }
  let used = 0;
  for (const s of state.ships.values()) {
    if (!s.alive) continue;
    const mine = s.id === state.myId;
    const player = s.meta.k === 'p';
    // Spillere er store med mørk kant; marinen og handelsskipene er små.
    const size = (mine ? 5 : player ? 4.2 : 2.6) * m;
    map.save();
    map.translate(p(s.x), p(s.z));
    if (s === target) {
      map.strokeStyle = '#ffd24a';
      map.lineWidth = m;
      map.beginPath();
      map.arc(0, 0, size + 3 * m, 0, 6.3);
      map.stroke();
    }
    map.rotate(-s.rot);
    map.beginPath();
    map.moveTo(0, size);
    map.lineTo(size * 0.65, -size * 0.7);
    map.lineTo(-size * 0.65, -size * 0.7);
    map.closePath();
    if (player) {
      map.strokeStyle = '#05101c';
      map.lineWidth = 2 * m;
      map.stroke();
    }
    map.fillStyle = mine ? '#ffffff' : player ? `#${s.meta.c.toString(16).padStart(6, '0')}` : s.meta.k === 'n' ? '#0d1830' : '#f1e3b5';
    map.fill();
    map.restore();
    if (player && (!mine || S > 128)) {
      // Navnet er HTML over kartet, så det er skarpt og lesbart. På det store kartet står «Du» ved ditt eget skip.
      const el = tags[used] || (tags[used] = names.appendChild(document.createElement('span')));
      used++;
      const text = mine ? 'Du' : s.meta.n;
      if (el.textContent !== text) el.textContent = text;
      const y = p(s.z) / S;
      el.hidden = false;
      const half = el.offsetWidth / 2 / names.clientWidth; // hold hele navnet innenfor kartet
      el.style.left = `${clamp(p(s.x) / S, half, 1 - half) * 100}%`;
      el.style.top = `${y * 100}%`;
      el.classList.toggle('above', y > 0.86);
      el.classList.toggle('target', s === target);
    }
  }
  for (; used < tags.length; used++) tags[used].hidden = true;
  // Vindpil oppe i hjørnet
  map.save();
  map.translate(S - 12 * m, 12 * m);
  map.scale(m, m);
  map.rotate(-state.wind);
  map.fillStyle = '#eaf6ff';
  map.fillRect(-1, -6, 2, 9);
  map.beginPath();
  map.moveTo(0, 8);
  map.lineTo(4, 2);
  map.lineTo(-4, 2);
  map.fill();
  map.restore();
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

  if (solo) solo.update(t);
  if (state.joined) {
    const rt = t + state.timeOffset - INTERP;

    // Hendelser spilles av når visningstiden når dem, så røyk og treff stemmer med skipene.
    let n = 0;
    while (n < state.pending.length && state.pending[n][0] <= rt) {
      const [time, e] = state.pending[n++];
      handleEvent(e, time, rt - time < 1);
    }
    if (n) state.pending.splice(0, n);

    state.wind = lerpAngle(state.wind, state.windTarget, 1 - Math.exp(-dt * 2));
    for (const s of state.ships.values()) updateShip(s, rt, t, dt);

    for (const [id, b] of state.balls) {
      const tau = rt - b.t0;
      const x = b.x + b.vx * tau;
      const y = b.y + b.vy * tau - 0.5 * GRAVITY * tau * tau;
      const z = b.z + b.vz * tau;
      if (y < waveHeight(x, z, t) - 0.3 || tau > 6) {
        fx.splash(x, 0.2, z);
        sfx.splash(x, z);
        removeBall(id);
        continue;
      }
      b.mesh.position.set(x, y, z);
      fx.trail(x, y, z);
    }

    // Oljeflekkene brenner til tiden er ute, med flammer og svart røyk som driver med vinden.
    for (let i = state.oil.length - 1; i >= 0; i--) {
      const o = state.oil[i];
      if (rt > o.until) {
        scene.remove(o.mesh);
        state.oil.splice(i, 1);
        continue;
      }
      o.mesh.position.y = waveHeight(o.x, o.z, t) + 0.25;
      // Flammene står høyest midt i sølet, blafrer, og synker sammen det siste sekundet.
      const left = Math.min(1, o.until - rt);
      const wx = Math.sin(state.wind) * 5;
      const wz = Math.cos(state.wind) * 5;
      o.glow.scale.setScalar((3.6 + Math.sin(t * 17 + o.phase) * 0.9 + Math.sin(t * 7.3 + o.phase * 2) * 0.6) * left);
      for (let n = dt * 24 * left + Math.random(); n >= 1; n--) {
        const a = rand(0, 6.28);
        const d = Math.random() * o.r;
        fx.flame(o.x + Math.cos(a) * d, o.mesh.position.y + 0.3, o.z + Math.sin(a) * d, wx, wz, 1.15 - (d / o.r) * 0.5);
        if (Math.random() < 0.1) fx.smoke(o.x + rand(-2, 2), o.mesh.position.y + 7, o.z + rand(-2, 2), true, wx, wz);
      }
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
    // Vindkast: korte skumstriper som driver over vannet og viser hvor vinden blåser.
    if (Math.random() < dt * 9) {
      const a = rand(0, 6.28);
      const r = rand(15, 170);
      const wx = Math.sin(state.wind);
      const wz = Math.cos(state.wind);
      for (let i = 0; i < 4; i++) fx.gust(focus.x + Math.cos(a) * r - wx * i * 1.3, focus.z + Math.sin(a) * r - wz * i * 1.3, wx * 24, wz * 24);
    }
    ambience(dt, me && me.alive ? clamp(me.speed / me.stats.maxSpeed, 0, 1.25) / 1.25 : 0, me && me.alive ? 0.35 + 0.5 * clamp(me.speed / me.stats.maxSpeed, 0, 1.25) : 0.3, me ? Math.abs(me.lean) * 5 : 0);
    updateHud(nowMs);
    if (boardDirty) updateBoard();
    if ((mapTimer += dt) > 0.15) {
      mapTimer = 0;
      drawMap(miniMap);
    }
    const big = keys.has('Tab') || mapPinned;
    $('bigmap').hidden = !big;
    if (big) drawMap(bigMap);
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

  for (const m of state.mines.values()) {
    m.group.position.y = waveHeight(m.x, m.z, t) + 0.5;
    m.group.rotation.x = Math.sin(t * 1.3 + m.phase) * 0.18;
    m.glow.material.opacity = 0.6 + 0.4 * Math.sin(t * 5);
  }

  const yaw = cam.heading + Math.PI + cam.yaw;
  const dist = cam.dist * (state.joined ? tall : 1);
  const flat = Math.cos(cam.pitch) * dist;
  camera.position.set(focus.x + Math.sin(yaw) * flat, focus.y + Math.sin(cam.pitch) * dist, focus.z + Math.cos(yaw) * flat);
  camera.position.y = Math.max(camera.position.y, waveHeight(camera.position.x, camera.position.z, t) + 2.5);
  camera.lookAt(focus);
  // Rystelser etter treff og egne bredsider.
  cam.shake = Math.max(0, cam.shake - dt * 3.5);
  camera.position.x += rand(-1, 1) * cam.shake;
  camera.position.y += rand(-1, 1) * cam.shake * 0.6;
  camera.position.z += rand(-1, 1) * cam.shake;
  camera.updateMatrixWorld();
  const ahead = cam.heading + cam.yaw;
  setListener(camera.position.x, camera.position.z, -Math.cos(ahead), Math.sin(ahead));
  placeOverlays(dt);

  debris.update(dt, t);
  life.update(t, focus, (x, z) => {
    fx.splash(x, 0.2, z);
    fx.ring(x, z, 1.5);
  });
  wakes.update([...state.ships.values()].filter((s) => Math.hypot(s.x - focus.x, s.z - focus.z) < 650), t);
  fx.update(dt, t, camera);
  ocean.update(t, camera.position.x, camera.position.z);
  sky.update(t, focus);
  pixels.render(scene, camera);
});
