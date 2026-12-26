// Klienten: tegner verdenen, sender styring til serveren og interpolerer øyeblikksbildene den får tilbake.
import * as THREE from 'three';
import { toon } from './toon.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { battleCode, HARBOURS, makeBattleIslands, WORLD, FAR, seaOf, NARROWS, UPGRADES, AMMO, LOB_MIN, LOB_TIME, LOB_BLAST, CANNON_Y, PLAYER_COLORS, SHIP, KEGS, OIL, SHIPS, MATERIALS, onDuty, rigged, canBoard, GRAVITY, MISSIONS, BOTTLES, shipStats, cannonRange, windFactor, makeIslands, savedArms, gunOffset, shoreDist, yardAt } from '../shared.js';
import { createOcean, waveHeight } from './ocean.js';
import { createSky, createIslands, createLife, createBorder, FAR_SEA } from './world.js';
import { buildShip } from './ship.js';
import { drawChart, drawRoll } from './chart.js';
import { Particles, Debris } from './effects.js';
import { Wakes } from './wake.js';
import { initAudio, sfx, ambience, setListener, setMuted } from './audio.js';
import { STORY, CAST, ENDINGS, SINKING, SINKING_LATE, SINKING_FREE, TROPHIES, trophies, hasTrophy, seaOpen, storyStep } from '../story.js';
import { drawPortrait } from './portraits.js';
import { initMusic, toggleMusic, muteMusic } from './music.js';
import { createPixelView, sceneColor, EXPOSURE } from './pixel.js';
import { createSolo, loadSave, clearSave } from './solo.js';
import { createTerminal } from './terminal.js';
import { drawLogo } from './logo.js';
import { createYard, canImprove, META } from './yard.js';
import { createFolk } from './folk.js';
import { createBattle, TEAM_COLORS } from './battle.js';
import { createRange, RANGE_AT, isLob } from './range.js';

const GLIDE = 1.5; // så mange sekunder seiler skipene videre på egen hånd når nettet står stille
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
renderer.toneMapping = THREE.LinearToneMapping;
renderer.toneMappingExposure = EXPOSURE;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0, 0.00045);
scene.fog.color.copy(sceneColor('#74c0a8'));
const camera = new THREE.PerspectiveCamera(60, 1, 1, 8000);

// I en Battle er havet et annet, så modusen står i adressen: /?battle=koden.
const room = battleCode(location.search);
const islands = room ? makeBattleIslands() : makeIslands();
const sky = createSky(scene);
const { group: land, chimneys, craters } = createIslands(islands);
scene.add(land);
const life = createLife(islands);
const folk = createFolk(islands);
const border = createBorder();
if (!room) scene.add(border.group);
scene.add(folk.group);
scene.add(life.group);
const ocean = createOcean({ far: FAR_SEA, sunDir: sky.sunDir, islands, zones: room ? HARBOURS.map((h, i) => ({ ...h, color: TEAM_COLORS[i] })) : [] });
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

const goldMat = toon({ color: 0xffd34f, emissive: 0xc98a10 });
const woodMat = toon({ color: 0x6b4526 });
const coinGeo = new THREE.CylinderGeometry(1.1, 1.1, 0.28, 20).rotateX(Math.PI / 2);
const chestGeo = mergeGeometries([
  new THREE.BoxGeometry(2.8, 1.5, 1.9).translate(0, 0.75, 0),
  new THREE.CylinderGeometry(0.95, 0.95, 2.8, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 1.5, 0),
]);
const chestTrimGeo = mergeGeometries(
  [-1, 0, 1].map((i) => new THREE.BoxGeometry(0.28, 2.55, 2.0).translate(i * 1.1, 1.25, 0)),
);
// Materialene, på en liten flåte: barrer av stål, ruller av silke og stokker av svart eik.
const raftGeo = mergeGeometries([-1, 0, 1].map((i) => new THREE.BoxGeometry(3.4, 0.35, 0.8).translate(0, 0.2, i * 0.9)));
const stacked = (make) => mergeGeometries([[-0.65, 0.75], [0.65, 0.75], [0, 1.6]].map(([z, y]) => make().translate(0, y, z)));
const matModels = [
  stacked(() => new THREE.CylinderGeometry(0.42, 0.68, 2.4, 4, 1).rotateY(Math.PI / 4).rotateZ(Math.PI / 2)),
  stacked(() => new THREE.CylinderGeometry(0.6, 0.6, 2.7, 10).rotateZ(Math.PI / 2)),
  stacked(() => new THREE.CylinderGeometry(0.55, 0.62, 3.6, 6).rotateZ(Math.PI / 2)),
].map((geo, k) => [geo, toon({ color: MATERIALS[k].color, emissive: new THREE.Color(MATERIALS[k].color).multiplyScalar(0.25) })]);
const ballGeo = new THREE.SphereGeometry(0.42, 10, 8);
const ballMat = toon({ color: 0x15151a });
// Hver kuletype ser ut som det den er: to kuler med kjetting, en glo, en sverm med hagl og en granat med lunte.
const sphere = (r, x = 0, y = 0, z = 0) => new THREE.SphereGeometry(r, 8, 6).translate(x, y, z);
const BALLS = [
  [ballGeo, ballMat],
  [mergeGeometries([sphere(0.42, -1), sphere(0.42, 1), new THREE.BoxGeometry(1.8, 0.16, 0.16).toNonIndexed()].map((g) => (g.index ? g.toNonIndexed() : g))), toon({ color: 0x59616c })],
  [new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff8a2a })],
  [mergeGeometries([[0, 0, 0], [0.6, 0.3, 0], [-0.5, 0.4, 0.3], [0.2, -0.5, -0.4], [-0.3, -0.3, 0.6]].map((o) => sphere(0.22, ...o))), toon({ color: 0x3a3a40 })],
  [new THREE.SphereGeometry(0.62, 10, 8), toon({ color: 0x3a1512, emissive: 0x4a0a00 })],
  [mergeGeometries([new THREE.CylinderGeometry(0.13, 0.13, 3.4, 5), new THREE.ConeGeometry(0.45, 1.3, 4).translate(0, 2, 0)]).rotateX(Math.PI / 2), toon({ color: 0xd5dee6, emissive: 0x20262e })],
];
const HARPOON_BALL = 5;
const ropeGeo = new THREE.BoxGeometry(0.24, 0.24, 1);
const ropeMat = toon({ color: 0xe0b878, emissive: 0x3a2a14 });

const canvasTex = (paint) => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  paint(cv.getContext('2d'));
  return new THREE.CanvasTexture(cv);
};
const glowTex = canvasTex((ctx) => {
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,220,120,0.9)');
  g.addColorStop(0.4, 'rgba(255,190,60,0.25)');
  g.addColorStop(1, 'rgba(255,170,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
});
// Glimt i gull: en stjerne med fire stråler
const glintTex = canvasTex((ctx) => {
  ctx.fillStyle = '#fdf4d3';
  for (const [x, y] of [[32, 2], [62, 32], [32, 62], [2, 32]]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(32 + (y - 32) * 0.14, 32 + (x - 32) * 0.14);
    ctx.lineTo(32 - (y - 32) * 0.14, 32 - (x - 32) * 0.14);
    ctx.fill();
  }
});
const glintMat = new THREE.SpriteMaterial({ map: glintTex, color: new THREE.Color().setScalar(1 / EXPOSURE), alphaTest: 0.5, depthWrite: false, fog: false });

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
const barrelMat = toon({ vertexColors: true });
const bottleGeos = BOTTLES.map(({ color: glass }) => {
  const part = (g, color) => {
    const c = new THREE.Color(color);
    g = g.index ? g.toNonIndexed() : g;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  };
  return mergeGeometries([
    part(new THREE.CylinderGeometry(0.8, 0.8, 1.9, 9), glass),
    part(new THREE.CylinderGeometry(0.84, 0.84, 0.4, 9), 0xfdf0c8), // brevet
    part(new THREE.CylinderGeometry(0.3, 0.8, 0.6, 9).translate(0, 1.25, 0), glass),
    part(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 9).translate(0, 1.85, 0), new THREE.Color(glass).multiplyScalar(0.7)),
    part(new THREE.CylinderGeometry(0.24, 0.24, 0.45, 7).translate(0, 2.35, 0), 0x7a4a2c),
  ]);
});
const bottleMat = toon({ vertexColors: true, emissive: 0x2a2620 });
// Krutttønner er mørke med en rød glød, så de kan skilles fra vanlige tønner.
const mineMat = toon({ vertexColors: true, color: 0x6a5a5a, emissive: 0x5a0a00 });
const mineGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff3b1f, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const bottleGlowMats = BOTTLES.map(({ glow }) => new THREE.SpriteMaterial({ map: glowTex, color: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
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

// Ringen morterne siktes med, én på hver side.
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd34f, transparent: true, opacity: 0.8, depthTest: false, fog: false });
const rings = [0, 1].map(() => {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(LOB_BLAST - 1, LOB_BLAST, 28).rotateX(-Math.PI / 2), ringMat);
  mesh.add(new THREE.Mesh(new THREE.CircleGeometry(0.9, 8).rotateX(-Math.PI / 2), ringMat));
  mesh.renderOrder = mesh.children[0].renderOrder = 5;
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
  bottles: new Map(),
  mines: new Map(),
  oil: [], // brennende flekker: { x, z, r, until (servertid), mesh }
  smoke: [], // røykskyer: { x, z, r, until, owner }
  ropes: new Map(), // tau mellom skip: `fra/slag` til { from, to, board, start, until, lines }
  balls: new Map(),
  pending: [], // hendelser som venter på at visningstiden skal ta dem igjen
  timeOffset: null,
  reload: [0, 0, 0, 0, 0, 0, 0, 0], // klart-tidspunkt for babord, styrbord, baug, akter, krutttønner, harpun, haker og røyk
  reloadTime: [1, 1, 1, 1, 1, 1, 1, 1], // og ladetiden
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
let clock = 0; // det timeOffset skal gli mot
const offsets = []; // anslag på serverklokka fra de siste pakkene
let drop = ''; // det som slippes bak skipet akkurat nå: 'keg' eller 'oil'
let dropTimer = 0;
const keys = new Set();
// Tastene som skyter bredsider, og hvilke sider (babord, styrbord) de gjelder.
const BROADSIDE = { KeyQ: [1, 0], KeyE: [0, 1], Space: [1, 1] };
let aimStart = 0; // da skyteknappen ble trykket inn for å sikte med morterne
let watchShot = 0; // siden kameraet følger en mortersalve til: 1 er babord, -1 styrbord
let watchUntil = 0;
const cam = { heading: 0, yaw: 0, turn: 0, pitch: 0.42, dist: 78, shake: 0 };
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
  const ally = bonds.get(s.id) === 'ally' || !!s.meta.fr;
  const key = s.meta.n + s.meta.k + Math.round(frac * 40) + ally;
  if (key === s.label.key) return;
  s.label.key = key;
  s.label.name.textContent = s.meta.n;
  s.label.el.dataset.kind = ally ? 'ally' : s.meta.k;
  if (s.meta.tm !== undefined) s.label.el.dataset.team = s.meta.tm; // i Battle: navnet på en bunn i lagfargen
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
    const at = show && !concealed(s) && toScreen(s.x, s.view.root.position.y + s.view.labelY, s.z);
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
  placeSpots();
}

// Så langt unna må kameraet stå for at bredsidene skal lande i bildet.
const viewDist = (s) => Math.min(115, 40 + cannonRange(s.stats) * 0.75);

// Bygger modellen av skipet slik `m` sier det er utrustet, om den ikke ser slik ut fra før. I verftet er det det
// man ser på, ikke det man har.
function dress(s, m) {
  // Forrådet (tønner og olje) synes ikke på skipet, så modellen bygges ikke på nytt når det brukes.
  const key = `${m.k}${m.c}${m.l.filter((_, i) => !UPGRADES[i].stock).join()}/${m.t}/${m.u}/${m.r}/${m.w}/${m.cr && onDuty(m.cr, m.l[SHIP])}/${m.gr && onDuty(m.gr, m.l[SHIP])}`;
  if (key === s.viewKey) return;
  const old = s.view;
  s.view = buildShip(m.lk || (m.k === 'b' && m.c ? 'p' : m.k), m.c, m.l, m.t, m.u, m.r, m.w, m.cr, m.gr, m.tm !== undefined); // «Better Half» ligner spillerens egen
  s.viewKey = key;
  s.view.root.visible = false;
  scene.add(s.view.root);
  if (old) {
    s.view.root.position.copy(old.root.position);
    s.view.tilt.rotation.copy(old.tilt.rotation);
    scene.remove(old.root);
    old.dispose();
  }
}

function setMeta(m) {
  let s = state.ships.get(m.i);
  if (!s) {
    s = {
      id: m.i, buf: [], alive: false, sinking: -1, gone: false, x: 0, z: 0, rot: 0, speed: 0, hp: 1, label: makeLabel(), view: null, viewKey: '',
      wake: 0, flap: Math.random() * 6, sail: 0, leanV: 0, steer: 0, slip: 0, accel: 0, prevX: 0, prevZ: 0, prevSpeed: 0, trail: [], head: null, lean: 0, roll: 0, pitch: 0, jolt: 0, joltV: 0, fill: 0.2, flash: 0, emit: 0, burning: 0, torn: 0, stun: 0,
    };
    state.ships.set(m.i, s);
  }
  const bought = s.meta && (m.l[SHIP] !== s.meta.l[SHIP] || m.l.some((v, i) => v > s.meta.l[i]) || Object.values(META).some(([now]) => m[now] !== s.meta[now]) || m.cr?.join() !== s.meta.cr?.join() || m.gr?.join() !== s.meta.gr?.join() || m.am?.some((v, i) => v > s.meta.am[i]));
  const isNew = !s.meta;
  s.meta = m;
  const reach = s.stats ? cannonRange(s.stats) : 0;
  s.stats = shipStats(m.l, m.k, m.u, m.r, m.w, m.cr);
  if (isNew && m.k === 'g' && state.joined) {
    feed('The gold transport has been sighted!');
    sfx.bell();
  }
  if (!yardOpen || m.i !== state.myId) dress(s, m);
  if (m.i === state.myId) {
    if (bought) {
      sfx.buy();
      if (yardOpen) fx.sparkle(s.x, 5, s.z);
    }
    // Hold nedslagsfeltet for bredsidene innenfor bildet når rekkevidden øker.
    if (cannonRange(s.stats) > reach) cam.dist = Math.max(cam.dist, viewDist(s));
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
function sampleShip(s, rt, dt) {
  const buf = s.buf;
  while (buf.length > 1 && buf[1][0] <= rt) buf.shift();
  const a = buf[0];
  if (!a || a[0] > rt || a.length === 1) return false; // bare et tidspunkt: skipet var senket eller borte
  const b = buf[1];
  const [shownX, shownZ, shownRot] = [s.x, s.z, s.rot];
  const next = b && b.length > 1;
  if (next) {
    const span = b[0] - a[0];
    const k = (rt - a[0]) / span;
    s.drift = [(b[1] - a[1]) / span, (b[2] - a[2]) / span, lerpAngle(0, b[3] - a[3], 1) / span];
    s.x = lerp(a[1], b[1], k);
    s.z = lerp(a[2], b[2], k);
    s.rot = lerpAngle(a[3], b[3], k);
    s.speed = lerp(a[4], b[4], k);
    s.hp = b[5];
  } else {
    // Ingen nyere bilder: pakkene er forsinket. Skipet seiler videre i samme bue til de kommer.
    const age = Math.min(GLIDE, rt - a[0]);
    const [vx, vz, turn] = s.drift || [Math.sin(a[3]) * a[4], Math.cos(a[3]) * a[4], 0];
    const [c, d] = [Math.cos((turn * age) / 2), Math.sin((turn * age) / 2)];
    s.x = a[1] + (vx * c + vz * d) * age;
    s.z = a[2] + (vz * c - vx * d) * age;
    s.rot = a[3] + turn * age;
    s.speed = a[4];
    s.hp = a[5];
  }
  // Når nye bilder erstatter gjetningen, glir skipet på plass i stedet for å hoppe. Er det langt unna, er det flyttet.
  if (s.guess && (next || a[0] !== s.guess)) {
    const [vx, vz, turn] = s.drift || [0, 0, 0]; // det vises et nytt bilde nå, så skipet skal også ha seilt litt videre
    s.off = [shownX + vx * dt - s.x, shownZ + vz * dt - s.z, lerpAngle(0, shownRot + turn * dt - s.rot, 1)];
    if (Math.hypot(s.off[0], s.off[1]) > 30) s.off = null;
  }
  s.guess = next ? 0 : a[0];
  if (s.off) {
    s.off = s.off.map((v) => v * Math.exp(-dt * 3));
    s.x += s.off[0];
    s.z += s.off[1];
    s.rot += s.off[2];
    if (Math.abs(s.off[0]) + Math.abs(s.off[1]) + Math.abs(s.off[2]) < 0.01) s.off = null;
  }
  return true;
}

function updateShip(s, rt, t, dt) {
  const alive = sampleShip(s, rt, dt);
  if (!alive) s.guess = s.off = s.drift = null;
  const view = s.view;
  if (alive && !s.alive) {
    // Nytt eller gjenoppstått skip
    s.sinking = -1;
    view.tilt.rotation.set(0, 0, 0);
    s.roll = s.pitch = s.jolt = s.joltV = s.lean = s.leanV = s.steer = s.slip = s.accel = 0;
    s.prevX = s.x;
    s.prevZ = s.z;
    s.prevSpeed = s.speed;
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
  s.steer = lerp(s.steer, clamp(turn / s.stats.turn, -1, 1), k);
  // Fart sidelengs (mot babord) når skipet skrenser, og hvor fort farten endrer seg.
  const moved = Math.hypot(s.x - s.prevX, s.z - s.prevZ);
  const slip = moved < 5 ? ((s.x - s.prevX) * f.z - (s.z - s.prevZ) * f.x) / Math.max(dt, 0.001) : 0;
  s.slip = lerp(s.slip, clamp(slip, -14, 14), k);
  s.accel = lerp(s.accel, clamp((s.speed - s.prevSpeed) / Math.max(dt, 0.001), -8, 8), k * 0.5);
  s.prevX = s.x;
  s.prevZ = s.z;
  s.prevSpeed = s.speed;
  // Skipet krenger ut av svingen og bort fra vinden, mest når det går bidevind. Skroget er en treg fjær: det
  // legger seg over, svinger litt for langt og retter seg opp igjen.
  const rel = Math.atan2(Math.sin(state.wind - s.rot), Math.cos(state.wind - s.rot));
  const pace = clamp(s.speed / s.stats.maxSpeed, 0, 1.3);
  const heel = clamp(turn, -1.2, 1.2) * 0.17 * pace - s.slip * 0.01 - Math.sin(rel) * pace * (0.05 + 0.07 * clamp(-Math.cos(rel), 0, 1));
  s.leanV += ((heel - s.lean) * 24 - s.leanV * 5) * dt;
  s.lean += s.leanV * dt;
  s.pitch = lerp(s.pitch, Math.atan2(hs - hb, 12) * 0.8, k);
  s.roll = lerp(s.roll, Math.atan2(hl - hr, 5.4) * 0.6 + s.lean, k);
  // Treff og rekyl gir skipet et rykk som dør ut som en dempet fjær.
  s.joltV += (-s.jolt * 60 - s.joltV * 7) * dt;
  s.jolt += s.joltV * dt;
  view.root.position.set(s.x, lerp(y, ((hb + hs + hl + hr) / 4) * 0.85, k * 1.5), s.z);
  view.root.rotation.y = s.rot;
  view.tilt.rotation.x = s.pitch - s.accel * 0.009; // baugen løfter seg når seilene tar
  view.tilt.rotation.z = s.roll + s.jolt;

  // Seilene står fulle i fart. Mot vinden mister de trykket og blafrer.
  const against = clamp(-Math.cos(rel), 0, 1);
  const full = clamp(s.speed / (s.stats.maxSpeed * 1.25), 0, 1);
  s.fill = lerp(s.fill, 0.2 + 0.8 * Math.max(full, 0.55 * windFactor(s.rot, state.wind)), k * 0.5); // vinden fyller duken før farten kommer
  // Bidevind står seilene fulle. Først når baugen peker nesten rett i vinden, begynner de å blafre.
  view.trim({ dt, t: t + s.id, sea: t, level: yardOpen && s.id === state.myId ? 1 : s.sail < 0 ? 0.4 : s.sail, rel, fill: s.fill, luff: clamp(against * 4 - 3.1, 0, 0.6), steer: s.steer });
  view.flags.forEach((flag, i) => {
    flag.rotation.y = rel - Math.PI / 2 + Math.sin(t * (1.3 + i * 0.3) + s.id + i * 2) * 0.1;
  });
  // Vindkast, og fartsvinden: i motvind smeller flaggene, i medvind seiler skipet fra noe av vinden.
  const gust = 0.85 + 0.2 * Math.sin(t * 0.7 + s.id) + 0.12 * Math.sin(t * 1.9 + s.id * 2);
  const breeze = clamp(gust - 0.45 * full * Math.cos(rel), 0.4, 1.5);
  s.flap += dt * (3.5 + 5 * breeze);
  view.wave(s.flap, breeze);
  drawLabel(s);

  // Skader synes: hull i seilene, røyk fra dekket, og brann når det står om livet.
  const frac = s.hp / s.stats.maxHp;
  view.setDamage(Math.max(frac < 0.3 ? 2 : frac < 0.6 ? 1 : 0, s.torn > 0.4 ? 2 : s.torn > 0.1 ? 1 : 0));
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
  // Skrens: vannet bygger seg opp og spruter langs siden skipet glir mot.
  if (Math.abs(s.slip) > 2 && Math.random() < Math.abs(s.slip) * dt * 5) {
    const side = Math.sign(s.slip);
    const [bx, bz] = at(side * 2.7, rand(-6, 5));
    fx.wake(bx, bz, 0.8);
    if (Math.abs(s.slip) > 3.2) fx.spray(bx, y + 0.4, bz, f.z * side, -f.x * side);
  }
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

function addCoin(id, x, z, v, m) {
  if (state.coins.has(id)) return;
  const group = new THREE.Group();
  if (!v) {
    const pile = new THREE.Mesh(...matModels[m]);
    pile.castShadow = true;
    group.add(new THREE.Mesh(raftGeo, woodMat), pile);
  } else if (v >= 40) {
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
  const glow = new THREE.Sprite(glintMat);
  // Glimtet blinker over mynten, i utakt med de andre (se hovedløkka).
  glow.scale.setScalar(!v || v >= 40 ? 7 : v >= 15 ? 5.5 : 4.5);
  glow.position.y = !v || v >= 40 ? 2.8 : 2.1;
  group.add(glow);
  group.position.set(x, 0, z);
  scene.add(group);
  state.coins.set(id, { x, z, v, m, group, glow, size: glow.scale.x, phase: (id * 1.7) % 6.28 });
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

// Flaskepost: et vanlig oppdrag for den som seiler over den. Jo bedre det betaler, jo mer lyser flaska.
function addBottle(id, x, z, tier) {
  if (state.bottles.has(id)) return;
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(bottleGeos[tier], bottleMat);
  mesh.castShadow = true;
  const glow = new THREE.Sprite(bottleGlowMats[tier]);
  glow.scale.setScalar(6 + tier * 2);
  glow.position.y = 1.6;
  group.add(mesh, glow);
  group.position.set(x, 0, z);
  scene.add(group);
  state.bottles.set(id, { x, z, tier, group, phase: (id * 1.1) % 6.28 });
}
let bottleTip = false;
function updateBottles(me, t) {
  for (const b of state.bottles.values()) {
    b.group.position.y = waveHeight(b.x, b.z, t) + 0.5;
    b.group.rotation.set(Math.sin(t * 1.2 + b.phase) * 0.3, b.phase + t * 0.2, 0.5 + Math.cos(t * 0.9 + b.phase) * 0.25);
    if (bottleTip || !me?.alive || Math.hypot(b.x - me.x, b.z - me.z) > 150) continue;
    bottleTip = true;
    feed('A message in a bottle! Sail over it for a quest');
  }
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

// ---------- røykpotter, harpun og entrehaker ----------

const inSmoke = (s) => state.smoke.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < o.r);
// Andre skip som ligger i røyk, mister navneskiltet og merket på kartet. Allierte ser hverandre likevel.
const concealed = (s) => s.id !== state.myId && !battle?.carrying(s.id) && bonds.get(s.id) !== 'ally' && inSmoke(s);

// Røyken er dekkende for andre, men man må kunne se sin egen skute gjennom den.
function updateSmoke(rt, dt) {
  const me = myShip();
  state.smoke = state.smoke.filter((o) => o.until > rt);
  for (const o of state.smoke) {
    if (o.until - rt < 1.2) continue; // de siste dottene løser seg opp av seg selv
    const thin = o.owner === state.myId || bonds.get(o.owner) === 'ally' || (me && Math.hypot(o.x - me.x, o.z - me.z) < o.r + 8);
    for (let n = dt * (thin ? 6 : 14) + Math.random(); n >= 1; n--) {
      const a = rand(0, 6.28);
      const d = Math.sqrt(Math.random()) * o.r * 0.75;
      fx.veil(o.x + Math.cos(a) * d, rand(1, 13) * (1 - (0.4 * d) / o.r), o.z + Math.sin(a) * d, Math.sin(state.wind) * 5, Math.cos(state.wind) * 5, thin);
    }
  }
}

const ropeLine = () => {
  const mesh = new THREE.Mesh(ropeGeo, ropeMat);
  scene.add(mesh);
  return mesh;
};
function stretch(mesh, a, b) {
  mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  mesh.lookAt(...b);
  mesh.scale.z = Math.max(0.1, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
}
// Et punkt på midtlinjen av skipet, `lz` mot baugen og `y` over vannlinjen.
const onShip = (s, lz, y) => [s.x + Math.sin(s.rot) * lz * s.stats.size, s.view.root.position.y + y * s.stats.size, s.z + Math.cos(s.rot) * lz * s.stats.size];

function addRope(from, to, board, start, until) {
  cutRope(from, board);
  state.ropes.set(`${from}/${board}`, { from, to, board, start, until, lines: Array.from({ length: board ? 4 : 1 }, ropeLine) });
}
function cutRope(from, board) {
  const key = `${from}/${board}`;
  for (const line of state.ropes.get(key)?.lines || []) scene.remove(line);
  state.ropes.delete(key);
}
function updateRopes() {
  for (const r of state.ropes.values()) {
    const [a, b] = [state.ships.get(r.from), state.ships.get(r.to)];
    const on = !!(a?.alive && b?.alive);
    // Entrehakene går over på rekke. Ligger skipene mot hverandre, går de likevel ikke i kryss.
    const turn = on && Math.cos(a.rot - b.rot) < 0 ? -1 : 1;
    r.lines.forEach((line, i) => {
      line.visible = on;
      if (!on) return;
      const lz = (i - 1.5) * 2.6;
      stretch(line, r.board ? onShip(a, lz, 4) : onShip(a, 7.6, 3.6), r.board ? onShip(b, lz * turn, 3) : onShip(b, 0, 2.6));
    });
  }
}

// Skipet entrehakene når over til nå, med samme regel som serveren.
function boardPrey(me) {
  for (const s of state.ships.values()) {
    if (s === me || !s.alive || s.sinking >= 0 || s.meta.rb || s.meta.fr || bonds.get(s.id) === 'ally') continue;
    if (canBoard(me, me.stats, s, s.stats, state.ropes.get(`${me.id}/0`)?.to === s.id)) return s;
  }
  return null;
}
const setReload = (i, secs) => {
  state.reload[i] = performance.now() + secs * 1000;
  state.reloadTime[i] = secs * 1000;
};
const hasGear = (me, key) => rigged(me.meta.gr, me.meta.l[SHIP], key);

function removeBall(id) {
  const b = state.balls.get(id);
  if (!b) return;
  scene.remove(b.mesh);
  if (b.line) scene.remove(b.line);
  state.balls.delete(id);
}

function updateBalls(rt, t) {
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
    if (b.kind === 1) b.mesh.rotation.set(tau * 5, tau * 17, 0); // kjettingen spinner
    if (b.line) {
      // Harpunen flyr med spissen først og drar tauet etter seg.
      b.mesh.lookAt(x + b.vx, y + b.vy - GRAVITY * tau, z + b.vz);
      const s = state.ships.get(b.owner);
      if (s) stretch(b.line, onShip(s, 7.6, 3.6), [x, y, z]);
    }
    if (b.kind === 2) fx.fire(x, y, z);
    else fx.trail(x, y, z);
  }
}

// ---------- gull som fyker om bord ----------

const flying = [];
// `n` mynter hopper opp fra vannet og fyker i bue om bord i skipet. Er det ditt eget, spretter de videre
// til gullbeholdningen øverst i hjørnet.
function flyCoins(x, y, z, n, shipId) {
  for (let i = 0; i < n && flying.length < 60; i++) {
    const mesh = new THREE.Mesh(coinGeo, goldMat);
    mesh.scale.setScalar(0.9);
    mesh.visible = false;
    scene.add(mesh);
    flying.push({ mesh, x: x + (i ? rand(-1.6, 1.6) : 0), y, z: z + (i ? rand(-1.6, 1.6) : 0), age: -i * 0.07, dur: rand(0.55, 0.7), top: rand(6, 9), shipId });
  }
}

function updateFlying(dt) {
  for (let i = flying.length - 1; i >= 0; i--) {
    const c = flying[i];
    const s = state.ships.get(c.shipId);
    c.age += dt;
    if (c.age < 0) continue;
    const k = Math.min(1, c.age / c.dur);
    if (k >= 1 || !s) {
      scene.remove(c.mesh);
      flying.splice(i, 1);
      if (!s) continue;
      fx.sparkle(s.x, 5, s.z);
      if (c.shipId === state.myId) coinToPurse(s);
      continue;
    }
    // Farten øker mot slutten, som om skipet suger mynten til seg.
    const e = k * k;
    c.mesh.visible = true;
    c.mesh.position.set(lerp(c.x, s.x, e), lerp(c.y, 5, e) + Math.sin(Math.PI * k) * c.top, lerp(c.z, s.z, e));
    c.mesh.rotation.y = c.age * 22;
    c.mesh.scale.setScalar(0.9 * (1 + 0.5 * Math.sin(Math.PI * k)) * (1 - 0.35 * e));
  }
}

function coinToPurse(s) {
  const at = toScreen(s.x, 6, s.z);
  const purse = $('gold').firstElementChild;
  const to = purse.getBoundingClientRect();
  if (!at) return;
  const el = document.body.appendChild(Object.assign(document.createElement('i'), { className: 'flycoin' }));
  const mid = [lerp(at[0], to.left, 0.45) + rand(-60, 60), Math.min(at[1], to.top + 160) - rand(10, 70)];
  const step = (x, y, scale) => ({ transform: `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${scale})` });
  el.animate([step(at[0], at[1], 0.6), step(mid[0], mid[1], 1.5), step(to.left, to.top, 1)], { duration: 520, easing: 'ease-in' }).onfinish = () => {
    el.remove();
    purse.parentElement.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 180 });
  };
}

function feed(...parts) {
  const row = document.createElement('div');
  row.append(...parts);
  $('feed').prepend(row);
  setTimeout(() => row.remove(), 6000);
}

// ---------- oppdrag ----------

// Merket ved målet: en lysende bøye med en søyle av lys som synes på lang avstand. Historien er gul, og det
// vanlige oppdraget lilla, også på pila og på kartet.
const TASK_COLOR = '#c79bff';
function makeBeacon(color) {
  const beacon = new THREE.Group();
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 2.6, 70, 10, 1, true).translate(0, 35, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, fog: false }),
  );
  const cross = [-1, 1].map((d) => new THREE.BoxGeometry(9, 0.5, 1.6).rotateY((d * Math.PI) / 4));
  beacon.add(pillar, new THREE.Mesh(mergeGeometries(cross).translate(0, 0.4, 0), toon({ color: 0xe8402a, emissive: 0x5a0a00 })));
  beacon.visible = false;
  beacon.renderOrder = 3;
  scene.add(beacon);
  return beacon;
}
// Battle: lyssøylene over kistene er de samme som ved oppdragene, uten korset i vannet.
const battle = room && createBattle({
  scene, islands, ships: state.ships, chest: [chestGeo, chestTrimGeo, woodMat], myShip: () => myShip(), feed, sfx,
  makePillar(color) {
    const beacon = makeBeacon(color);
    beacon.children[1].visible = false;
    return beacon;
  },
  clock: () => performance.now() / 1000 + state.timeOffset,
  send: (msg) => order(msg),
});
document.body.classList.toggle('battle', !!room);
if (room) $('crewhead').textContent = 'Your team';
const beacons = { mission: makeBeacon(0xffd34f), task: makeBeacon(new THREE.Color(TASK_COLOR)) };

// Tåka i historien: flere halvgjennomsiktige skall rundt skipet, så alt blekner jo lenger unna det er.
const mist = new THREE.Group();
const mistMat = new THREE.MeshBasicMaterial({ color: sceneColor('#b9d3c6'), transparent: true, opacity: 0, side: THREE.BackSide, depthWrite: false, fog: false });
for (let i = 0; i < 9; i++) {
  const shell = new THREE.Mesh(new THREE.SphereGeometry(75 + i * 17, 32, 16), mistMat);
  shell.renderOrder = 20 - i; // det ytterste tegnes først
  mist.add(shell);
}
scene.add(mist);

let mission = null; // steget i historien
let drowning = false; // historien ba spilleren synke
let task = null; // det vanlige oppdraget ved siden av
const heard = new Set(); // stegene karakterene alt har fortalt om
function setMission(m, done, fresh) {
  const story = m.st !== undefined;
  const was = story ? mission : task;
  const isNew = !was || was.k !== m.k || was.pay !== m.pay || was.st !== m.st;
  const id = story ? 'mission' : 'task';
  if (story) mission = done ? null : m;
  else task = done ? null : m;
  const step = story ? storyStep(m) : null;
  const el = $(id);
  const part = (name) => el.querySelector(`.${name}`);
  el.hidden = false;
  el.classList.toggle('done', done);
  part('title').textContent = step ? `Book ${step.book}, chapter ${step.chapter}` : `${BOTTLES[m.tier].name} quest`;
  // Den som skygger et skip, får vite det når avstanden er feil. Andre oppdrag har et nytt mål underveis.
  const next = !done && (m.k === 'race' && m.r ? `Go! Beat the “${step.ship.name}” to ${step.to}` : m.near === 2 && `The “${step.ship.name}” has surrendered. Lie alongside it`);
  const off = next || (!done && (m.near > 0 ? 'Too close! Drop back before you are seen' : m.near < 0 && m.have && 'Too far away! Catch up'));
  el.classList.toggle('warn', m.near === 1 && !done);
  part('text').textContent = off || (step ? step.text : MISSIONS[m.k].text.replace('{n}', m.n).replace('{name}', m.name));
  if (step && isNew && !done) {
    // Kobler man fra og til, holder det å høre beskjeden én gang.
    const line = `${m.st}${m.pk}`;
    if (step.say) talk(step, `Chapter ${step.chapter}: ${step.title}`, step.options || !heard.has(line));
    if (!step.options) heard.add(line);
  }
  // Et valg blir borte sammen med oppdraget det hører til.
  if (step && !step.options && spoken?.options) {
    spoken = null;
    $('talk').hidden = true;
  }
  const last = m.st === STORY.length - 1;
  if (done && step?.prize !== undefined && !m.lost) {
    const prize = TROPHIES[step.prize];
    part('text').textContent = `New on your ship: ${prize}`;
    feed('New on your ship: ', Object.assign(document.createElement('b'), { textContent: prize }));
    if (step.hook) talk({ say: step.hook, hold: true }, `Chapter ${step.chapter} complete`, true);
  }
  if (done && step?.ends && !m.lost) {
    // En slutt, midtveis eller sist i boka. Etter den siste boka er det ikke mer.
    const end = ENDINGS[step.ends.find((flag) => m.pk.includes(flag)) || step.ends[0]];
    talk({ ...end, hold: true }, `${step.lastWords ? `The end of book ${step.book}` : 'The first half'}: ${end.title}`, true);
    if (step.lastWords) talk(step.lastWords, `The end of book ${step.book}`, true);
    if (last) setTimeout(() => (el.hidden = !mission), 6000); // boksen har gjort sitt
  }
  part('pay').textContent = done ? (m.pay ? `Done! +${m.pay}` : 'Done!') : m.pay ? `${m.pay} gold` : m.k === 'choice' ? 'Make a choice' : '';
  const counted = m.n > 1 && (m.k !== 'capture' || m.near === 2);
  part('bar').hidden = !counted;
  part('bar').firstElementChild.style.width = `${(m.have / m.n) * 100}%`;
  part('have').textContent = counted ? `${m.have} / ${m.n}` : '';
  const beacon = beacons[id];
  beacon.visible = !done && !!m.r;
  // Øyas midte ligger på land, så lyset står der oppe og korset bare ute på havet.
  beacon.children[1].visible = m.k === 'treasure' || m.k === 'sink';
  if (m.k === 'sink') drowning = done; // da er det siste som skjer, at skuta synker med vilje
  if (isNew) el.animate([{ transform: 'translateX(-110%)' }, { transform: 'none' }], { duration: 260, easing: 'steps(6)' });
  // Boksen til oppdraget står bare framme så lenge man har et.
  if (done && !story) setTimeout(() => (el.hidden = !task), 5000);
  if (!done || !fresh) return;
  sfx.quest();
  const me = myShip();
  if (me && m.pay) flyCoins(m.k === 'treasure' ? m.x : me.x, m.k === 'treasure' ? 1 : 12, m.k === 'treasure' ? m.z : me.z, 14, state.myId);
}

// Karakterene i historien snakker i et panel med portrett. Teksten skrives ut bokstav for bokstav, og panelet
// lukker seg selv når den er lest. J viser siste beskjed igjen. En linje uten `who` er et kapittelkort. Etter en
// linje med `hold` må den neste vente til den er lest.
let spoken = null; // { text, shown, left, options, hold }
const waiting = [];
function talk(line, heading, open) {
  if (spoken?.hold && !$('talk').hidden) {
    waiting.push([line, heading, open]);
    return;
  }
  const who = CAST[line.who];
  $('talkface').hidden = !who;
  if (who) drawPortrait($('talkface'), who.look);
  $('talkchapter').textContent = heading;
  $('talkname').textContent = who?.name ?? '';
  $('talkrole').textContent = who?.role ?? '';
  spoken = { text: named(line.say), shown: 0, left: 0, options: line.options, hold: line.hold };
  $('talkpick').replaceChildren(...(line.options || []).map(pickButton));
  if (open) openTalk();
  else $('talk').hidden = true;
}
const named = (text) => text.replaceAll('{navn}', myShip()?.meta.n || 'pirate');
function closeTalk() {
  $('talk').hidden = true;
  if (waiting.length) talk(...waiting.shift());
}
function openTalk() {
  if (!spoken) return;
  spoken.shown = 0;
  spoken.left = 5 + spoken.text.length * 0.045;
  $('talk').hidden = false;
}
// Et valg i historien: en knapp for hvert svar, som også kan velges med K og L.
const PICK_KEYS = ['KeyK', 'KeyL'];
function pickButton(o, i) {
  const el = Object.assign(document.createElement('button'), { type: 'button' });
  const price = o.gold ? `${o.gold > 0 ? '+' : '−'}${Math.abs(o.gold)} gold` : '';
  el.append(Object.assign(document.createElement('kbd'), { textContent: PICK_KEYS[i].slice(3) }), o.label, Object.assign(document.createElement('small'), { textContent: price }));
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    el.blur(); // ellers trykker mellomrom på knappen igjen i stedet for å skyte
    pick(i);
  });
  return el;
}
const canPick = (o) => (myShip()?.meta.g || 0) + (o.gold || 0) >= 0;
function pick(i) {
  const o = spoken?.options?.[i];
  if (!o || !canPick(o) || $('talk').hidden || ws.readyState !== 1) return;
  ws.send(JSON.stringify({ t: 'pick', o: i }));
}
// Første trykk skriver ut resten av teksten, neste lukker panelet.
function skipTalk() {
  if (spoken.shown < spoken.text.length) spoken.shown = spoken.text.length;
  else closeTalk();
}
function updateTalk(dt) {
  if (!spoken || $('talk').hidden) return;
  spoken.options?.forEach((o, i) => ($('talkpick').children[i].disabled = !canPick(o)));
  if (spoken.shown < spoken.text.length) spoken.shown += dt * 55;
  else if (!spoken.options && (spoken.left -= dt) < 0) return closeTalk();
  const n = Math.min(spoken.text.length, Math.floor(spoken.shown));
  if (n === spoken.drawn) return;
  spoken.drawn = n;
  // Resten av teksten ligger usynlig på plass, så linjene ikke hopper mens den skrives.
  $('talktext').replaceChildren(spoken.text.slice(0, n), Object.assign(document.createElement('i'), { textContent: spoken.text.slice(n) }));
}
$('talk').addEventListener('click', skipTalk);

// Der oppdragspila skal peke: målet på kartet, eller nærmeste skip av den typen som skal senkes.
function missionTarget(me, m) {
  if (!m || m.k === 'choice' || m.k === 'galleon') return null;
  if (m.r) return m;
  if (m.ship) return state.ships.get(m.ship);
  const kind = { merchant: 'm', navy: 'n' }[m.k];
  if (m.k === 'posts') return nearest(me, folk.posts.filter((p) => p.alive));
  const list = kind ? [...state.ships.values()].filter((s) => s.meta.k === kind && s.alive && s.sinking < 0) : m.k === 'barrels' ? [...state.barrels.values()] : [...state.coins.values()].filter((c) => c.v);
  return nearest(me, list);
}
function nearest(me, list) {
  let best = null;
  let bestD = Infinity;
  for (const o of list) {
    if (seaOf(o.x) !== seaOf(me.x)) continue;
    const d = Math.hypot(o.x - me.x, o.z - me.z);
    if (d < bestD) [best, bestD] = [o, d];
  }
  return best;
}

function updateMission(me, t, dt) {
  // Tåka siger inn og letter igjen, tettest ytterst.
  const thick = mission && storyStep(mission).fog ? 0.3 : 0;
  mistMat.opacity += clamp(thick - mistMat.opacity, -dt * 0.08, dt * 0.08);
  mist.visible = mistMat.opacity > 0.002;
  mist.position.set(focus.x, 0, focus.z);
  const goal = battle?.goal(me);
  $('goal').hidden = !goal;
  if (goal) {
    const part = (name) => $('goal').querySelector(`.${name}`);
    part('text').textContent = goal.text;
    $('goal').classList.toggle('warn', !!goal.warn);
    part('bar').hidden = goal.done === undefined;
    part('bar').firstElementChild.style.width = `${(goal.done || 0) * 100}%`;
    part('arrow').style.transform = `rotate(${bearing(goal.x - me.x, goal.z - me.z).toFixed(2)}rad)`;
    part('dist').textContent = `${Math.round(Math.hypot(goal.x - me.x, goal.z - me.z))} m`;
  }
  if (mission?.until) {
    const left = Math.ceil(mission.until - (performance.now() / 1000 + state.timeOffset));
    $('mission').querySelector('.have').textContent = left > 0 ? `${left} s` : '';
    $('mission').querySelector('.pay').textContent = `${mission.pay}${left > 0 ? ` + ${mission.bonus}` : ''} gold`;
  }
  for (const [id, m] of [['mission', mission], ['task', task]]) {
    const beacon = beacons[id];
    if (beacon.visible) beacon.position.set(m.x, m.k === 'treasure' || m.k === 'sink' ? waveHeight(m.x, m.z, t) : 0, m.z);
    beacon.rotation.y = t * 0.5;
    const target = me && me.alive ? missionTarget(me, m) : null;
    const arrow = $(id).querySelector('.arrow');
    arrow.style.visibility = target ? 'visible' : 'hidden';
    if (target) arrow.style.transform = `rotate(${bearing(target.x - me.x, target.z - me.z).toFixed(2)}rad)`;
    $(id).querySelector('.dist').textContent = target ? `${Math.round(Math.hypot(target.x - me.x, target.z - me.z))} m` : '';
  }
}

// Boksen til historien viser siste beskjed igjen.
$('mission').addEventListener('click', openTalk);
function dropTask() {
  if (state.joined && task && ws.readyState === 1) ws.send(JSON.stringify({ t: 'skip' }));
}
$('taskswap').addEventListener('click', (e) => {
  e.currentTarget.blur(); // ellers trykker mellomrom på knappen igjen i stedet for å skyte
  dropTask();
});

const myShip = () => state.ships.get(state.myId);
// ---------- hendelser fra serveren ----------

function handleEvent(e, time, fresh) {
  switch (e[0]) {
    case 'bt':
      battle?.set(e[1]);
      break;
    case 'bc':
      if (fresh) battle?.event(...e.slice(1));
      break;
    case 'c+':
      addCoin(...e.slice(1));
      break;
    case 'c-': {
      const c = state.coins.get(e[1]);
      if (!c) break;
      if (fresh) {
        fx.sparkle(c.x, 2, c.z);
        if (c.v) flyCoins(c.x, 1.5, c.z, c.v >= 40 ? 7 : c.v >= 15 ? 3 : 1, e[2]);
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
    case 'f+':
      addBottle(e[1], e[2], e[3], e[4]);
      break;
    case 'f-': {
      const b = state.bottles.get(e[1]);
      if (!b) break;
      if (fresh) {
        fx.sparkle(b.x, 2, b.z);
        if (e[2] === state.myId) sfx.bell();
      }
      scene.remove(b.group);
      state.bottles.delete(e[1]);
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
      for (const [id, x, y, z, vx, vy, vz, kind] of balls) {
        const mesh = new THREE.Mesh(...BALLS[kind]);
        mesh.castShadow = true;
        const lob = vy > 20;
        if (lob) mesh.scale.setScalar(1.7);
        scene.add(mesh);
        state.balls.set(id, { t0: time, x, y, z, vx, vy, vz, mesh, owner, kind, lob });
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
    case 'hp': {
      // Harpunen er skutt ut, med et tau etter seg.
      const [, owner, reload, [id, x, y, z, vx, vy, vz]] = e;
      if (owner === state.myId) setReload(5, reload);
      if (!fresh) break;
      const mesh = new THREE.Mesh(...BALLS[HARPOON_BALL]);
      scene.add(mesh);
      state.balls.set(id, { t0: time, x, y, z, vx, vy, vz, mesh, owner, kind: HARPOON_BALL, line: ropeLine() });
      sfx.rope(x, z);
      break;
    }
    case 'ro': {
      // Et tau er festet mellom to skip: fra harpunen (0) eller med entrehaker (1).
      const [, from, to, board, left] = e;
      const [a, b] = [state.ships.get(from), state.ships.get(to)];
      addRope(from, to, board, time, time + left);
      if (!a || !b) break;
      if (from === state.myId && board) setReload(6, 20);
      if (fresh) sfx.rope(b.x, b.z);
      if (from === state.myId && board) feed('Boarding ', other(b), '! Stay close');
      if (to !== state.myId) break;
      feed(other(a), board ? ' is boarding you! Get away before they take your gold' : ' has you on a harpoon!');
      if (fresh) sfx.bell();
      leaveYard('The shipwrights ran for cover');
      break;
    }
    case 'ro-':
      cutRope(e[1], e[2]);
      if (e[1] === state.myId && e[2] && !e[3]) feed('The hooks lost their grip');
      break;
    case 'lo': {
      // Skipet e[2] er bordet, og gullet bæres over.
      const [a, b] = [state.ships.get(e[1]), state.ships.get(e[2])];
      if (!a || !b) break;
      if (fresh && e[3]) flyCoins(b.x, 4, b.z, 12, e[1]);
      if (e[1] === state.myId) feed(e[3] ? `You took ${e[3]} gold from ` : 'There was no gold on ', other(b));
      else if (e[2] === state.myId) feed(other(a), ` took ${e[3]} gold from you`);
      break;
    }
    case 'sp': {
      const s = state.ships.get(e[1]);
      if (e[1] === state.myId) setReload(7, e[2]);
      if (s && fresh) sfx.pots(s.x, s.z);
      break;
    }
    case 'sm':
      state.smoke.push({ x: e[1], z: e[2], r: e[3], until: time + e[4], owner: e[5] });
      break;
    case 'rl':
      // Nye kanoner i bredsiden må lades.
      if (e[1] !== state.myId) break;
      for (const i of [0, 1]) {
        state.reload[i] = performance.now() + e[2] * 1000;
        state.reloadTime[i] = e[2] * 1000;
      }
      break;
    case 'h': {
      const [, id, kind, x, y, z, victimId, dmg, by, ammo] = e; // `by` er den som skjøt eller eier krutttønna
      const ball = state.balls.get(id);
      removeBall(id);
      if (!fresh) break;
      if (kind === 4) {
        // En granat går av, i sjøen eller i et skip.
        fx.explosion(x, y + 1, z);
        fx.splash(x, 0.2, z);
        fx.ring(x, z, victimId * 0.6); // her er feltet hvor stort området er
        sfx.thud(x, z);
        break;
      }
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
      if (ammo === 2) fx.fire(x, y + 1, z);
      showDamage(x, y, z, `${dmg}${{ 1: ' sails', 3: ' crew' }[ammo] || ''}`, mine ? 'me' : (ball ? ball.owner : by) === state.myId ? 'mine' : '');
      if (mine) {
        hurtFlash(1.1);
        leaveYard('Under fire! The shipwrights ran for cover');
      }
      break;
    }
    case 'w': {
      // Et skip har gått på et skjær eller en strand, og skroget tok skade.
      const [, id, x, z, dmg] = e;
      if (!fresh) break;
      const s = state.ships.get(id);
      const mine = id === state.myId;
      fx.woodHit(x, 1.5, z);
      debris.burst(x, 1.5, z, 5, 7);
      sfx.hit(x, z, mine);
      if (!s) break;
      s.flash = 1;
      showDamage(x, 4, z, dmg, mine ? 'me' : '');
      if (mine) hurtFlash(1.2);
      break;
    }
    case 'p': {
      // En vaktpost i kanalen er skutt ut, eller bemannet igjen.
      const p = folk.setPost(e[1], !!e[2]);
      if (!fresh || e[2]) break;
      fx.explosion(p.x, p.y + 3, p.z);
      debris.burst(p.x, p.y + 3, p.z, 10, 10);
      sfx.thud(p.x, p.z);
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
      if (mine) {
        hurtFlash(1.3);
        leaveYard('The ship was rammed! The shipwrights ran for cover');
      }
      break;
    }
    case 'x': {
      const victim = state.ships.get(e[1]);
      const killer = state.ships.get(e[2]);
      if (!victim) break;
      victim.sinking = 0;
      // Har fanen vært skjult, kan skipet alt være erstattet av et nytt. Det skal vises som et nytt skip.
      victim.alive = false;
      if (fresh) {
        fx.explosion(victim.x, 3, victim.z);
        debris.burst(victim.x, 3, victim.z, 18, 13);
        sfx.sink(victim.x, victim.z);
        if (camera.position.distanceTo(victim.view.root.position) < 160) cam.shake = Math.max(cam.shake, 0.9);
      }
      const name = (s) => Object.assign(document.createElement('b'), { textContent: s });
      const toll = e[2] <= -100 && e[2] > -200; // tollvokterne har ikke noe skip
      feed(name(killer ? killer.meta.n : toll ? 'The toll keepers' : 'The Sea'), ' sank ', name(victim.meta.n));
      if (e[1] === state.myId) {
        leaveYard();
        state.deadUntil = (time + 5 + INTERP - state.timeOffset) * 1000;
        state.killedBy = killer ? killer.meta.n : toll ? 'the toll keepers' : 'the Sea';
        $('dead').hidden = false;
        // Etter kapittel 4 vet man hva Havet tok første gang.
        state.toll = drowning ? 'The Sea took nothing.' : 'The Sea took half your gold.';
        const lines = drowning ? [SINKING_FREE] : hasTrophy(myShip().meta.t, 3) ? [...SINKING, SINKING_LATE] : SINKING;
        drowning = false;
        $('deadsay').textContent = named(lines[Math.floor(Math.random() * lines.length)]);
        cam.shake = 1.8;
        if (fresh) sfx.lost();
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
    case 'mt':
      // Materialer kom om bord.
      if (e[1] !== state.myId || !fresh) break;
      feed(`+${e[3]} ${MATERIALS[e[2]].name}, for the finest upgrades`);
      sfx.buy();
      break;
    case 'q':
      if (e[1] !== state.myId) break;
      if (e[3] !== 2) setMission(e[2], !!e[3], fresh);
      else {
        // Oppdraget ble kastet.
        task = null;
        $('task').hidden = true;
        beacons.task.visible = false;
      }
      break;
    case 'gv': {
      const [from, to] = [state.ships.get(e[1]), state.ships.get(e[2])];
      if (!from || !to || (e[1] !== state.myId && e[2] !== state.myId)) break;
      if (e[1] === state.myId) feed(`You sent ${e[3]} gold to `, other(to));
      else {
        feed(other(from), ` sent you ${e[3]} gold`);
        if (fresh) flyCoins(to.x, 12, to.z, 14, state.myId);
      }
      if (fresh) sfx.buy();
      break;
    }
    case 't': {
      // Forfølgerne i historien dukker opp.
      const step = storyStep(e[2]);
      if (e[1] !== state.myId || !(step.chase || step.waves)) break;
      if (step.chase?.say) talk(step.chase, 'Ships in sight!', true);
      else feed(`Ships in sight! They are after ${step.waves ? `the “${step.ship.name}”` : 'you'}`);
      if (fresh) sfx.bell();
      break;
    }
    case 'lr':
      if (e[1] === state.myId) feed(`The “${e[2]}” got there first. It is waiting at the start again`);
      break;
    case 'wd':
      // Skipet man skygget eller passet på, gikk ned.
      if (e[1] === state.myId) feed(`The “${e[2]}” went down, and came straight back up. Try again`);
      break;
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

function playEvents(rt) {
  let n = 0;
  while (n < state.pending.length && state.pending[n][0] <= rt) {
    const [time, e] = state.pending[n++];
    handleEvent(e, time, !document.hidden && rt - time < 1);
  }
  if (n) state.pending.splice(0, n);
}

function onMessage(msg) {
  const now = performance.now() / 1000;
  if (msg.t === 'init') clearTitle();
  if (msg.t === 'full') {
    $('status').textContent = 'The sea is full right now. Try again in a moment.';
  } else if (msg.t === 'init') {
    state.myId = msg.id;
    state.timeOffset = clock = msg.time - now;
    state.wind = state.windTarget = msg.wind;
    for (const m of msg.ships) setMeta(m);
    for (const c of msg.coins) addCoin(...c);
    for (const b of msg.barrels) addBarrel(...b);
    for (const b of msg.bottles) addBottle(...b);
    for (const m of msg.mines) addMine(...m);
    for (const i of msg.down) folk.setPost(i, false);
    for (const [x, z, r, left] of msg.oil) addOil(x, z, r, msg.time + left);
    for (const [x, z, r, left, owner] of msg.smoke) state.smoke.push({ x, z, r, until: msg.time + left, owner });
    for (const [from, to, board, left] of msg.ropes) addRope(from, to, board, msg.time, msg.time + left);
    state.joined = true;
    battle?.set(msg.battle);
    const mine = msg.ships.find((m) => m.i === msg.id);
    if (!solo && !battle && (mine.g || mine.l.some((v) => v))) feed('Welcome back! Your ship is just as you left it.');
    cam.dist = Math.max(78, viewDist(myShip()));
    cam.pitch = 0.42;
    $('start').hidden = true;
    $('hud').hidden = false;
    updateShop();
  } else if (__CHEATS__ && msg.t === 'cheat') {
    terminal.hear(msg.text);
  } else if (msg.t === 's') {
    // Den minst forsinkede pakken de siste to sekundene gir det beste anslaget på serverklokka. Klokka stilles
    // litt i hvert bilde (se tegneløkken), så skipene ikke rykker når anslaget endrer seg.
    offsets.push(msg.time - now);
    if (offsets.length > 40) offsets.shift();
    clock = Math.max(...offsets);
    if (state.timeOffset === null || Math.abs(clock - state.timeOffset) > 0.25) state.timeOffset = clock;
    state.windTarget = msg.w;
    const seen = new Set();
    for (const [id, x, z, rot, speed, hp, aground, burning, th, torn, stun] of msg.s) {
      if (id === state.myId) setAground(aground);
      const s = state.ships.get(id);
      if (!s) continue;
      seen.add(s);
      s.burning = burning;
      s.torn = torn;
      s.stun = stun;
      s.sail = th;
      s.buf.push([msg.time, x, z, rot, speed, hp]);
      if (s.buf.length > 60) s.buf.shift();
    }
    // Skip som mangler i bildet, er senket eller borte. Det merkes av, så det ikke forveksles med hakk i nettet.
    for (const s of state.ships.values()) if (s.id > 0 && !seen.has(s) && s.buf.at(-1)?.length !== 1) s.buf.push([msg.time]);
    for (const e of msg.e) {
      if (e[0] === 'm') setMeta(e[1]);
      else state.pending.push([msg.time, e]);
    }
    if (document.hidden) playEvents(now + state.timeOffset); // ingenting tegnes, så hendelsene må tas unna her
  }
}

function connect(name) {
  const sea = new URLSearchParams(location.search).get('room');
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws${room ? `?battle=${room}` : sea ? `?room=${encodeURIComponent(sea)}` : ''}`;
  ws = new WebSocket(url);
  let quiet = 0;
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, key: playerKey() }));
  ws.onmessage = (ev) => {
    quiet = 0;
    onMessage(JSON.parse(ev.data));
  };
  // Etter dvale kan forbindelsen være død uten at nettleseren sier fra. Da er det bare stille.
  const watch = setInterval(() => {
    if (state.joined && ++quiet > 6) lost();
  }, 1000);
  const lost = (code) => {
    clearInterval(watch);
    ws.onclose = ws.onmessage = null;
    ws.close();
    reconnect(code);
  };
  ws.onclose = (ev) => {
    if (state.joined) lost(ev.code);
    else {
      clearInterval(watch);
      $('go').disabled = $('solo').disabled = false;
      if (!$('status').textContent) $('status').textContent = 'Could not reach the server.';
    }
  };
}

// Serveren husker skipet mitt under en hemmelig nøkkel som bare ligger i denne nettleseren.
function playerKey() {
  try {
    let key = localStorage.getItem('shipit-player');
    if (!key) {
      key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('shipit-player', key);
    }
    return key;
  } catch {
    return ''; // uten lagring kan man fortsatt spille, men skipet huskes ikke
  }
}

// Mistet kontakten: vent til serveren svarer, last siden på nytt for å starte med blanke ark, og seil videre.
async function reconnect(code) {
  const taken = code === 4001; // spillet er åpnet et annet sted med samme skip, så det skal ikke tas tilbake
  $('aground').hidden = false;
  $('aground').textContent = code === 4002 ? 'A new round begins …' : 'Connection lost. Reconnecting …';
  while (!taken && !(await fetch('/', { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok, () => false))) {
    await new Promise((r) => setTimeout(r, 2000));
  }
  try {
    sessionStorage.setItem('shipit-back', taken ? 'taken' : 'rejoin');
  } catch {}
  location.reload();
}

// Alene: verdenen simuleres her i nettleseren, og skipet lagres mellom øktene.
function playSolo(name) {
  document.body.classList.add('solo');
  ws = solo = createSolo(cleanName(name), onMessage, () => {
    offsets.length = 0;
    state.timeOffset = null;
  });
  solo.start();
}

const cleanName = (name) => String(name).replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || 'Pirate';

// ---------- styring ----------

// Skipet mitt står på grunn (1 = med baugen, -1 = med hekken): dunk, risting og et varsel om veien løs.
function setAground(dir = 0) {
  if (dir === state.aground) return;
  state.aground = dir;
  $('aground').hidden = !dir;
  if (!dir) return;
  if (touch) $('aground').textContent = dir > 0 ? 'Aground! Lower the sails and back off' : 'Aground! Raise the sails';
  else $('aground').innerHTML = dir > 0 ? 'Aground! Back off with <kbd>S</kbd>' : 'Aground! Sail forward with <kbd>W</kbd>';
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

// Morterne siktes ved å holde skyteknappen: ringen glir utover og tilbake igjen, og de skyter når den slippes.
const AIM_SWEEP = 2.2; // sekunder fra nærmest til lengst unna
function aimDistance(me) {
  const far = Math.max(LOB_MIN, cannonRange(me.stats, me.meta.ld));
  const k = ((performance.now() - aimStart) / 1000 / AIM_SWEEP) % 2;
  return LOB_MIN + (far - LOB_MIN) * (k > 1 ? 2 - k : k);
}
const aimSides = () => {
  const held = myShip()?.stats.lob && aimStart ? Object.keys(BROADSIDE).filter((c) => keys.has(c)) : [];
  return [0, 1].map((i) => held.some((c) => BROADSIDE[c][i]));
};

// `shot` er en ferdig siktet mortersalve: [babord, styrbord, avstand].
function sendInput(shot) {
  if (!state.joined || ws.readyState !== 1) return;
  const tu = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  const both = keys.has('Space');
  const [fl, fr, d] = shot || (myShip()?.stats.lob ? [false, false] : [both || keys.has('KeyQ'), both || keys.has('KeyE')]);
  const msg = JSON.stringify({ t: 'in', th: sail < 0 ? -1 : sail / 2, tu, fl, fr, d, ff: keys.has('KeyR'), fb: keys.has('KeyF'), fm: drop === 'keg', fo: drop === 'oil', y: yardOpen, fx: keys.has('KeyX'), fs: keys.has('KeyC') });
  if (msg !== lastInput) ws.send((lastInput = msg));
}

// G slipper det du har om bord: et kort trykk gir en krutttønne, og holdes den inne, renner oljen. Har
// skipet bare det ene, brukes det med en gang.
function startDrop() {
  clearTimeout(dropTimer);
  dropTimer = 0;
  const l = myShip()?.meta.l;
  if (!l) return;
  if (!l[KEGS] || !l[OIL]) drop = l[OIL] ? 'oil' : 'keg';
  else {
    dropTimer = setTimeout(() => {
      dropTimer = 0;
      drop = 'oil';
      sendInput();
    }, 300);
  }
}
function endDrop(tap) {
  if (dropTimer && tap) {
    drop = 'keg';
    sendInput();
  }
  clearTimeout(dropTimer);
  dropTimer = 0;
  drop = '';
}

// Har skuta bare entrehakene, og det ikke er noen å borde, sies det hva som skal til.
function ropeHint() {
  const me = myShip();
  if (me?.alive && hasGear(me, 'hooks') && !hasGear(me, 'harpoon') && !boardPrey(me)) feed('Nobody to board. Lie close beside a ship that is slow or has torn sails');
}

function pressKey(code) {
  if (BROADSIDE[code] && !Object.keys(BROADSIDE).some((c) => keys.has(c))) aimStart = performance.now();
  keys.add(code);
  if (code === 'KeyG') startDrop();
  if (code === 'KeyX') ropeHint();
  sendInput();
}
function releaseKey(code) {
  if (!keys.delete(code)) return;
  if (code === 'KeyG') endDrop(true);
  const me = myShip();
  if (BROADSIDE[code] && me?.stats.lob && aimStart) sendInput([...BROADSIDE[code].map(Boolean), Math.round(aimDistance(me))]);
  sendInput();
}

// Kjøp i verftet ('buy', 'equip', 'sail', 'crew', 'gear' og 'pack') og valg av kuler ('load').
function order(msg) {
  if (state.joined && ws.readyState === 1) ws.send(JSON.stringify(msg));
}
function loadAmmo(k) {
  const m = myShip()?.meta;
  if (!m || k === m.ld) return;
  if (k && !m.am[k]) feed(`No ${AMMO[k].name.toLowerCase()} on board. Buy it in the shipyard`);
  else order({ t: 'load', k });
}

// Juksekodene virker bare i bygget fra `npm run dev` (se `__CHEATS__`). Ellers er det bare piraten som svarer.
const terminal = createTerminal({
  ready: () => state.joined && $('menu').hidden,
  who: () => {
    const m = myShip()?.meta;
    return { name: m?.n || 'captain', ship: SHIPS[m?.l[SHIP] || 0].name };
  },
  send(line) {
    if (__CHEATS__) order({ t: 'cheat', c: line });
    return __CHEATS__;
  },
});

// Menyen på Esc. Alene står spillet stille så lenge den er åpen. I flerspiller går havet videre.
let pausedAt = 0; // når spillet ble satt på pause, 0 når det går
function openMenu(open) {
  if (open !== $('menu').hidden) return;
  $('menu').hidden = !open;
  const now = performance.now();
  if (open) {
    $('menutitle').textContent = solo ? 'Paused' : 'Menu';
    $('menunote').hidden = !!solo;
    if (solo) pausedAt = now;
    $('resume').focus();
  } else {
    document.activeElement.blur();
    // Kanonene lades ikke mens spillet står.
    if (pausedAt) for (const i in state.reload) state.reload[i] += now - pausedAt;
    if (pausedAt) state.deadUntil += now - pausedAt;
    pausedAt = 0;
  }
}
$('resume').addEventListener('click', () => openMenu(false));
$('menuhelp').addEventListener('click', () => openHelp(true));
// Skipet er alt lagret, og startsiden kommer opp på nytt. Fra en Battle går det til den vanlige startsiden.
for (const id of ['quit', 'battlequit', 'back']) $(id).addEventListener('click', () => (room ? location.assign('/') : location.reload()));
$('menuterm').addEventListener('click', () => {
  openMenu(false);
  terminal.open(true);
});

addEventListener('keydown', (e) => {
  if (state.joined && !yardOpen && e.code === 'Tab') e.preventDefault(); // Tab holder det store kartet åpent i stedet for å flytte fokus
  if (!state.joined || e.repeat || e.metaKey || e.ctrlKey) return;
  if (!$('menu').hidden) {
    // Hjelpen kan ligge oppå menyen, og da lukkes den først.
    if (e.code === 'Escape' && $('help').hidden) openMenu(false);
    return;
  }
  if (yardOpen) {
    // Knappene i verftet brukes med tastaturet som vanlig, så her gjelder bare noen få taster.
    if (e.code === 'KeyB' || (e.code === 'Escape' && $('help').hidden)) range ? stopTest() : closeYard();
    else if (e.code === 'KeyM') toggleSound();
    else if (e.code === 'KeyH') openHelp();
    else if (range && (e.code === 'KeyQ' || e.code === 'KeyE')) fireTest();
    else if (range && /^Digit[1-5]$/.test(e.code)) pickShot(e.code[5] - 1);
    return;
  }
  if (battle && !battle.on) {
    // Før og etter runden ligger skutene stille.
    if (e.code === 'Escape' && $('help').hidden) openMenu(true);
    else if (e.code === 'KeyM') toggleSound();
    else if (e.code === 'KeyH') openHelp();
    return;
  }
  if (e.code === 'KeyW' || e.code === 'ArrowUp') changeSail(1);
  else if (e.code === 'KeyS' || e.code === 'ArrowDown') changeSail(-1);
  else if (e.code === 'KeyM') toggleSound();
  else if (e.code === 'KeyT') cycleFollow();
  else if (e.code === 'KeyN') dropTask();
  else if (e.code === 'KeyP') openCrew();
  else if (e.code === 'KeyH') openHelp();
  else if (e.code === 'KeyJ') $('talk').hidden ? openTalk() : skipTalk();
  else if (PICK_KEYS.includes(e.code)) pick(PICK_KEYS.indexOf(e.code));
  else if (e.code === 'Escape') {
    // Det som ligger åpent, lukkes først.
    if (!$('crew').hidden) openCrew(false);
    else if ($('help').hidden) openMenu(true);
  }
  else if (e.code === 'KeyB') openYard();
  else if (/^Digit[1-5]$/.test(e.code)) loadAmmo(e.code[5] - 1);
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  pressKey(e.code);
});
addEventListener('keyup', (e) => releaseKey(e.code));
addEventListener('blur', () => {
  keys.clear(); // slippes uten å skyte
  endDrop(false);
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
    releaseKey(code);
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId); // fingeren kan gli utenfor knappen uten å slippe den
    } catch {}
    el.classList.add('down');
    pressKey(code);
  });
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
}
holdKey('left', 'KeyQ');
holdKey('right', 'KeyE');
holdKey('bow', 'KeyR');
holdKey('aft', 'KeyF');
holdKey('mine', 'KeyG');
holdKey('rope', 'KeyX');
holdKey('smoke', 'KeyC');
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

// Hjelpen kan leses både på startsiden og midt i spillet.
function openHelp(open = $('help').hidden) {
  $('help').hidden = !open;
}
for (const id of ['howto', 'helpbtn', 'helpclose']) {
  $(id).addEventListener('click', () => {
    $(id).blur();
    openHelp();
  });
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') openHelp(false);
});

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
  $('solo').textContent = save ? 'Continue solo' : 'Play solo';
  $('newship').textContent = 'New ship';
  delete $('newship').dataset.sure;
  if (!save) return;
  const ups = save.lv.reduce((a, b, i) => a + (i === SHIP ? 0 : b), 0);
  $('savedtext').textContent = `Your ship is ready: ${save.gold} gold and ${ups} ${ups === 1 ? 'upgrade' : 'upgrades'}.`;
}
showSave();
$('name').value = localStorage.getItem('shipit-name') || loadSave()?.name || '';
// Å starte på nytt sletter det lagrede skipet, så knappen må trykkes to ganger.
$('newship').addEventListener('click', () => {
  if (!$('newship').dataset.sure) {
    $('newship').dataset.sure = 1;
    $('newship').textContent = 'Delete your ship? Press again';
    return;
  }
  clearSave();
  clearTitle(); // skuta bak knappene skal også bli ny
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
  if (e.submitter === $('go') || room) connect($('name').value);
  else playSolo($('name').value);
});
// Battle: et nytt rom med en egen lenke. Siden lastes på nytt med det andre havet, og går rett inn i rommet.
$('newbattle').addEventListener('click', () => {
  try {
    localStorage.setItem('shipit-name', $('name').value);
    sessionStorage.setItem('shipit-back', 'battle');
  } catch {}
  location.assign(`/?battle=${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('')}`);
});
if (room) $('go').textContent = 'Join the battle';
$('back').hidden = !room;
$('solo').hidden = $('newbattle').hidden = !!room;
if (room) $('saved').hidden = true;

// Siden ble lastet på nytt etter et brudd: gå rett inn i spillet igjen.
{
  const back = sessionStorage.getItem('shipit-back');
  sessionStorage.removeItem('shipit-back');
  if (back === 'taken') $('status').textContent = 'Your ship is now sailing in another window.';
  else if (back) {
    $('go').disabled = $('solo').disabled = true;
    $('status').textContent = back === 'battle' ? 'Opening the room …' : 'Reconnecting …';
    connect($('name').value);
    // Nettleseren slipper først til lyden når man gjør noe.
    const sound = () => {
      removeEventListener('pointerdown', sound);
      removeEventListener('keydown', sound);
      initAudio();
      showMusic(initMusic());
    };
    addEventListener('pointerdown', sound);
    addEventListener('keydown', sound);
  }
}

// ---------- HUD ----------

let boardDirty = false;
// Kulene om bord. Raden vises først når skuta har noe annet enn vanlige kuler.
const ammoSlots = AMMO.map((a, k) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.title = `${a.name}: ${a.desc}`;
  el.innerHTML = `<kbd>${k + 1}</kbd><i class="shot s${k}"></i><span>${a.short}</span><b></b>`;
  el.addEventListener('click', () => {
    el.blur();
    loadAmmo(k);
  });
  $('ammo').append(el);
  return el;
});

function updateArms(m) {
  AMMO.forEach((a, k) => {
    ammoSlots[k].hidden = k > 0 && !m.am[k];
    ammoSlots[k].classList.toggle('on', m.ld === k);
    ammoSlots[k].querySelector('b').textContent = k ? m.am[k] : '';
  });
  const any = m.am.some(Boolean);
  $('ammo').hidden = !any;
  document.body.classList.toggle('loads', any);
}

function updateShop() {
  const me = myShip();
  if (!me) return;
  $('goldv').textContent = me.meta.g;
  showStars(me);
  const can = canImprove(me.meta);
  // Verftet ligger ikke framme på sjøen, så det sies fra når det er noe å hente der.
  if (can && !canAfford && !berth) feed('You can afford something new. Sail close to any island');
  canAfford = can;
  $('shopbtn').classList.toggle('can', can);
  updateArms(me.meta);
  if (yardOpen) yard.update(me.meta);
}
let canAfford = false;

// Hvor ettersøkt du er, fra null til fem stjerner. De blinker når marinen har mistet deg av syne.
let starsNow = 0;
for (let i = 0; i < 5; i++) $('stars').append(document.createElement('i'));
function showStars(me) {
  const n = me.meta.h;
  $('stars').classList.toggle('hidden', !!me.meta.hd);
  if (n === starsNow) return;
  if (n > starsNow) {
    sfx.wanted(n);
    if (!starsNow) feed('Wanted! The navy is after you');
  } else if (!n && me.alive) feed('The navy has lost interest in you');
  starsNow = n;
  document.body.classList.toggle('wanted', n > 0);
  $('stars').setAttribute('aria-label', `Wanted: ${n} of 5 stars`);
  [...$('stars').children].forEach((el, i) => el.classList.toggle('on', i < n));
}

// Små skjermer og berøringsskjermer får et tettere oppsett.
const smallScreen = matchMedia('(max-width: 1000px), (max-height: 720px)');
const setCompact = () => document.body.classList.toggle('compact', touch || smallScreen.matches);
smallScreen.addEventListener('change', setCompact);
setCompact();

// ---------- verftet ----------

// Når skuta ligger nær en øy, kan hun legges for anker i verftet der. Kameraet går da inn på henne, og skuta viser
// det man ser på. Prøveskytingen foregår langt utenfor kartet, med et eget skip og et mål.
let berth = null; // øya skuta ligger ved nå
let inNarrows = false;
let inFar = false;
let atBorder = false;
let mooring = null; // { heading, shown, glide, was } mens verftet er åpent: kameraet, og hvordan det sto før
let range = null;
let shot = 0; // kula i prøveskytingen
let shotAim = 45;
const testMeta = () => ({ ...myShip().meta, ...mooring.shown });

const yard = createYard({
  send: order,
  show(look) {
    mooring.shown = { l: look.l, u: look.u, r: look.r, w: look.w, cr: look.cr, gr: look.gr };
    dress(myShip(), testMeta());
    if (range) {
      range.use(testMeta());
      updateTest();
    }
  },
  turn: () => (mooring.glide = 1.2),
});

// Hva kameraet viser i hver fane: [bredde og høyde som skal få plass, høyden det ser mot, hvor bratt ovenfra]
const YARD_VIEWS = {
  ship: [34, 31, 9, 0.12],
  gun: [23, 13, 4, 0.16],
  rig: [30, 28, 11, 0.05],
  wood: [27, 15, 3.5, 0.08],
  crew: [24, 15, 5, 0.6],
  hold: [24, 15, 5, 0.42],
};

function openYard() {
  const me = myShip();
  if (yardOpen || !me?.alive || (battle && !battle.on)) return;
  if (!berth) {
    feed('Sail close to an island to use its shipyard');
    return;
  }
  // Kameraet står på skrå foran eller bak skuta: helst på den siden der sjøen er, så øya blir bakgrunnen, og
  // helst med sola i ryggen, så hun ikke ligger i skygge.
  const { nx, nz } = shoreDist(berth, me.x, me.z);
  let best = -Infinity;
  let angle = 0;
  for (const off of [0.95, -0.95, 2.2, -2.2]) {
    const a = me.rot + off;
    const open = Math.sin(a) * (nx + sky.sunDir.x * 0.6) + Math.cos(a) * (nz + sky.sunDir.z * 0.6) + (Math.abs(off) < 1 ? 0.25 : 0);
    if (open > best) [best, angle] = [open, a];
  }
  mooring = { heading: angle - Math.PI, shown: {}, glide: 1.2, was: { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist } };
  cam.yaw = 0;
  yardOpen = true;
  sail = 0;
  keys.clear();
  endDrop(false);
  sendInput();
  openCrew(false);
  mapPinned = false;
  for (const row of $('feed').querySelectorAll('div')) row.remove(); // varselet om allianse ligger også her
  $('yardplace').textContent = berth.name;
  document.body.classList.add('yard');
  $('yard').hidden = false;
  yard.open(me.meta);
}

function closeYard() {
  if (!yardOpen) return;
  stopTest();
  const me = myShip();
  yardOpen = false;
  Object.assign(cam, mooring.was);
  if (me) {
    cam.heading = me.rot;
    dress(me, me.meta);
  }
  mooring = null;
  document.body.classList.remove('yard');
  $('yard').hidden = true;
  camera.clearViewOffset();
  document.activeElement?.blur();
  sendInput();
}
function leaveYard(why) {
  if (yardOpen && why) feed(why);
  closeYard();
}
$('shopbtn').addEventListener('click', openYard);
$('yardclose').addEventListener('click', closeYard);

// Delene man kan trykke på: [fane, punkt på skuta (mot babord, opp, mot baugen)]
const spots = [['rig', 0, 14, -0.3], ['gun', 0, 2.2, 0.5], ['wood', 0, 1.2, 7.5], ['crew', 0, 5.5, -6]].map(([key, ...at]) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = { rig: 'Sails', gun: 'Cannons', wood: 'Hull', crew: 'Crew' }[key];
  el.addEventListener('click', () => yard.open(myShip().meta, key));
  $('spots').append(el);
  return { key, at, el };
});
function placeSpots() {
  const me = myShip();
  const on = yardOpen && !range && me?.alive;
  $('spots').hidden = !on;
  if (!on) return;
  const size = me.view.root.scale.x;
  const near = Math.sin(mooring.heading + Math.PI + cam.yaw - me.rot) > 0 ? 2.8 : -2.8; // siden som vender mot kameraet
  for (const { key, at: [, y, z], el } of spots) {
    const x = key === 'gun' ? near : 0;
    const p = toScreen(me.x + (Math.sin(me.rot) * z + Math.cos(me.rot) * x) * size, me.view.root.position.y + y * size, me.z + (Math.cos(me.rot) * z - Math.sin(me.rot) * x) * size);
    el.hidden = !p || p[1] < 16; // delen er utenfor bildet
    el.classList.toggle('on', yard.tab() === key);
    if (p) el.style.transform = `translate(${Math.round(p[0])}px, ${Math.round(p[1])}px) translate(-50%, -50%)`;
  }
}

// Kameraet holder seg i den delen av bildet panelene ikke dekker, og langt nok unna til at hele motivet får plass.
function yardCamera(me, dt) {
  const [W, H] = [view.clientWidth, view.clientHeight];
  let [right, bottom] = [W, H];
  if (!$('yardpanel').hidden) {
    const box = $('yardpanel').getBoundingClientRect();
    if (box.width && box.left > W * 0.3) right = box.left;
    else if (box.width) bottom = $('testbtn').getBoundingClientRect().top;
  }
  if (range) bottom = Math.min(bottom, $('range').getBoundingClientRect().top);
  camera.setViewOffset(W, H, (W - right) / 2, (H - bottom) / 2, W, H);
  const lens = 2 * Math.tan((camera.fov * Math.PI) / 360);
  const fit = (w, h) => Math.max(h / (lens * (bottom / H)), w / (lens * (W / H) * (right / W))) / tall;
  if (range) {
    // Bak skuta og litt til siden, så både hun og målet synes.
    focus.set(RANGE_AT[0] + range.dist * 0.42, 5, RANGE_AT[1]);
    cam.heading = Math.PI / 2 - 0.42;
    cam.pitch = 0.3;
    cam.dist = fit(34 + range.dist * 0.45, 26 + range.dist * 0.2) + range.dist * 0.42;
    return;
  }
  const size = me.view.root.scale.x;
  const [w, h, y, pitch] = YARD_VIEWS[yard.tab()];
  focus.set(me.x, lerp(focus.y, y * size, 1 - Math.exp(-dt * 6)), me.z);
  cam.heading = mooring.heading;
  if ((mooring.glide -= dt) < 0) return; // nå bestemmer den som drar i bildet
  const k = 1 - Math.exp(-dt * 6);
  cam.pitch = lerp(cam.pitch, pitch, k);
  cam.dist = lerp(cam.dist, fit(w * 1.2, h * 1.2), k); // likt for alle, så en større skute også ser større ut
}

function startTest() {
  if (!yardOpen || range) return;
  range = createRange({ setMeta, event: handleEvent, ships: state.ships, say: (text) => ($('rangesay').textContent = text) });
  document.body.classList.add('testing');
  $('range').hidden = false;
  $('rangesay').textContent = 'Try before you buy. It costs nothing here';
  range.move(+$('rangedist').value);
  range.use(testMeta());
  pickShot(myShip().meta.ld);
}
function stopTest() {
  if (!range) return;
  range = null;
  rings[0].visible = false;
  for (const id of [...state.balls.keys()]) if (id < 0) removeBall(id);
  for (const s of [...state.ships.values()]) if (s.id < 0) removeShip(s);
  for (const h of hits) if (h.z > WORLD) h.age = Infinity; // tallene fra treffene på banen
  document.body.classList.remove('testing');
  $('range').hidden = true;
  mooring.glide = 1.2;
}
function pickShot(k) {
  shot = k;
  updateTest();
}
function fireTest() {
  range?.fire(shot, shotAim);
}
function updateTest() {
  shotButtons.forEach((b, k) => b.setAttribute('aria-pressed', k === shot));
  const lob = isLob(mooring.shown.u);
  $('rangeaim').parentElement.hidden = !lob;
  [$('rangeaim').min, $('rangeaim').max] = range.reach(shot);
  shotAim = +$('rangeaim').value;
  $('aimv').textContent = `${shotAim} m`;
  $('distv').textContent = `${range.dist} m`;
}
const shotButtons = AMMO.map((a, k) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.title = `${a.name}: ${a.desc}`;
  b.innerHTML = `<i class="shot s${k}"></i>${a.short}`;
  b.addEventListener('click', () => pickShot(k));
  $('rangeshots').append(b);
  return b;
});
$('rangedist').addEventListener('input', (e) => {
  range.move(+e.target.value);
  updateTest();
});
$('rangeaim').addEventListener('input', updateTest);
$('rangefire').addEventListener('click', fireTest);
$('testbtn').addEventListener('click', startTest);
$('rangeclose').addEventListener('click', stopTest);

// ---------- allianser ----------

// Forholdet til de andre spillerne: 'ally', 'asks' (de har spurt), 'asked' (vi har spurt) eller ''.
const bonds = new Map();
const other = (s) => Object.assign(document.createElement('b'), { textContent: s.meta.n });
function updateBonds() {
  const me = myShip();
  for (const id of bonds.keys()) if (!state.ships.has(id)) bonds.delete(id);
  for (const s of state.ships.values()) {
    if (!me || s === me || s.meta.k !== 'p') continue;
    const [ours, theirs] = [me.meta.a.includes(s.id), s.meta.a.includes(me.id)];
    const now = ours && theirs ? 'ally' : theirs ? 'asks' : ours ? 'asked' : '';
    const was = bonds.get(s.id) || '';
    if (now === was) continue;
    bonds.set(s.id, now);
    if (battle) continue; // laget er alliansen
    if (now === 'ally') feed('You are now allied with ', other(s));
    else if (was === 'ally') feed('The alliance with ', other(s), ' is over');
    else if (was === 'asked') feed(other(s), ' declined the alliance');
    if (now === 'ally' || now === 'asks') sfx.bell();
  }
}

function bondButton(text, msg, off) {
  const el = Object.assign(document.createElement('button'), { type: 'button', textContent: text, disabled: !!off });
  el.addEventListener('click', () => {
    el.blur(); // ellers trykker mellomrom på knappen igjen i stedet for å skyte
    if (bonds.get(msg.o) === 'asked') bonds.set(msg.o, ''); // vi ombestemte oss selv, så det er ikke et nei
    if (ws.readyState === 1) ws.send(JSON.stringify(msg));
  });
  return el;
}

// Varselet når noen vil inngå allianse. Det står til man svarer eller den andre trekker seg. Spør flere, vises én om gangen.
let askKey = '';
function updateAsk() {
  const s = $('crew').hidden && [...state.ships.values()].find((o) => bonds.get(o.id) === 'asks');
  const key = s ? `${s.id} ${s.meta.n}` : '';
  if (key === askKey) return;
  askKey = key;
  $('ask').hidden = !s;
  if (!s) return;
  const text = document.createElement('p');
  text.append(other(s), ' wants an alliance');
  $('ask').replaceChildren(text, bondButton('Accept', { t: 'ally', o: s.id, on: 1 }), bondButton('Decline', { t: 'ally', o: s.id, on: 0 }));
}

const GIFTS = [50, 250, 1000];
let crewKey = '';
function updateCrew() {
  if ($('crew').hidden) return;
  const gold = myShip()?.meta.g || 0;
  const list = [...state.ships.values()].filter((s) => s.meta.k === 'p' && s.id !== state.myId && (!battle || bonds.get(s.id) === 'ally')).sort((a, b) => a.id - b.id);
  // Lista bygges bare når noe i den er endret, så en knapp ikke byttes ut midt i et trykk.
  const key = list.map((s) => [s.id, s.meta.n, bonds.get(s.id)]).join('|') + GIFTS.map((g) => gold >= g);
  if (key === crewKey) return;
  crewKey = key;
  if (battle) $('crewhint').textContent = list.length ? 'You cannot hurt each other, and can send each other gold.' : 'You are alone on your team.';
  else $('crewhint').textContent = list.length ? 'Allies cannot hurt each other, and can send each other gold.' : 'You are alone at sea right now.';
  $('crewlist').replaceChildren(
    ...list.map((s) => {
      const bond = bonds.get(s.id);
      const row = document.createElement('div');
      row.className = bond || '';
      const ally = (text, on) => bondButton(text, { t: 'ally', o: s.id, on });
      const buttons = {
        ally: () => [...GIFTS.map((g) => bondButton(`Give ${g}`, { t: 'give', o: s.id, g }, gold < g)), ...(battle ? [] : [ally('End', 0)])],
        asks: () => [ally('Accept', 1), ally('Decline', 0)],
        asked: () => ['Waiting for a reply', ally('Cancel', 0)],
      }[bond] || (() => [ally('Ask for an alliance', 1)]);
      row.append(other(s), ...buttons());
      return row;
    }),
  );
}
function openCrew(open = $('crew').hidden) {
  if (solo) return;
  $('crew').hidden = !open;
  crewKey = '';
  updateCrew();
  updateAsk();
}
$('boardhead').addEventListener('click', () => openCrew());
$('crewclose').addEventListener('click', () => openCrew(false));

function updateBoard() {
  boardDirty = false;
  updateBonds();
  updateCrew();
  updateAsk();
  battle?.redraw();
  const list = [...state.ships.values()].filter((s) => s.meta.k === 'p' && s.id > 0).sort((a, b) => b.meta.s - a.meta.s).slice(0, 8);
  $('boardlist').replaceChildren(
    ...list.map((s) => {
      const li = document.createElement('li');
      const bond = bonds.get(s.id) || '';
      li.className = s.id === state.myId ? 'me' : `${s.id === follow ? 'follow' : ''} ${bond}`;
      if (s.id !== state.myId) li.addEventListener('click', () => (bond === 'asks' ? openCrew(true) : setFollow(s.id)));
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
  $('hptext').textContent = `${me.burning ? 'Fire!' : me.torn >= 0.1 ? 'Torn sails' : me.stun >= 0.1 ? 'Crew hurt' : SHIPS[me.meta.l[SHIP]].name} ${Math.max(0, me.hp)} / ${me.stats.maxHp}`;
  const loaded = (i) => clamp(1 - (state.reload[i] - now) / state.reloadTime[i], 0, 1);
  ['left', 'right', 'bow', 'aft', 'mine'].forEach((id, i) => {
    const k = loaded(i);
    if (k >= 1 && !$(id).classList.contains('ready') && state.reload[i]) sfx.loaded(i === 0 ? 1 : i === 1 ? -1 : 0);
    $(id).classList.toggle('ready', k >= 1);
    $(id).querySelector('.bar > div').style.width = `${k * 100}%`;
    if (i < 2) aimMat[i].opacity = k >= 1 ? 0.45 : 0.12;
  });
  // Jaktkanonene vises først når skipet har dem.
  $('bow').hidden = !me.stats.bow;
  $('aft').hidden = !me.stats.stern;
  // Tønner og olje vises bare når det er noe om bord.
  const kegs = me.meta.l[KEGS];
  const oil = me.meta.l[OIL];
  $('mine').hidden = !kegs && !oil;
  $('mine').classList.toggle('both', !!(kegs && oil));
  $('minename').hidden = $('minecount').hidden = !kegs;
  $('minecount').textContent = kegs;
  $('oilname').hidden = !oil;
  // Harpunen og entrehakene deler knapp, og den sier hva et trykk gjør nå.
  const [harpoon, hooks, pots] = ['harpoon', 'hooks', 'smoke'].map((key) => hasGear(me, key));
  document.body.classList.toggle('geared', harpoon || hooks || pots);
  $('rope').hidden = !harpoon && !hooks;
  $('smoke').hidden = !pots;
  const boarding = state.ropes.get(`${me.id}/1`);
  const prey = hooks && !boarding && loaded(6) >= 1 && me.alive ? boardPrey(me) : null;
  const pull = boarding ? clamp((now / 1000 + state.timeOffset - INTERP - boarding.start) / (boarding.until - boarding.start), 0, 1) : prey ? 1 : loaded(harpoon ? 5 : 6);
  $('ropename').textContent = $('ropeverb').textContent = boarding ? 'Boarding' : prey ? 'Board' : harpoon ? 'Harpoon' : 'Hooks';
  $('rope').classList.toggle('ready', !!boarding || !!prey || (harpoon && pull >= 1));
  $('rope').classList.toggle('prey', !!prey);
  $('rope').querySelector('.bar > div').style.width = `${pull * 100}%`;
  $('smoke').classList.toggle('ready', loaded(7) >= 1);
  $('smoke').querySelector('.bar > div').style.width = `${loaded(7) * 100}%`;
  $('sails').querySelectorAll('.lv i').forEach((el, i) => el.classList.toggle('on', i < sail));
  $('sails').classList.toggle('back', sail < 0);

  // Vindpila viser hvor vinden blåser i bildet, og skipet i ringen hvor du peker. Røde streker er rett i
  // vinden, grønne er bidevind på hver side. Teksten sier farten og hva vinden gjør med den.
  const along = Math.cos(state.wind - me.rot);
  const factor = windFactor(me.rot, state.wind, me.stats.upwind);
  $('windarrow').style.transform = `rotate(${(cam.heading + cam.yaw + cam.turn - state.wind).toFixed(2)}rad)`;
  $('windship').style.transform = `rotate(${(cam.heading + cam.yaw + cam.turn - me.rot).toFixed(2)}rad)`;
  $('windname').textContent = along > 0.92 ? 'Running' : along > 0.38 ? 'Broad reach' : along > -0.38 ? 'Beam reach' : along > -0.88 ? 'Close-hauled' : 'In irons';
  $('knots').textContent = `${Math.round(Math.abs(me.speed))} knots`;
  $('windpct').textContent = `${Math.round(factor * 100)}%`;
  $('wind').dataset.w = factor > 1.2 ? 'good' : factor < 0.8 ? 'bad' : '';
  if (!$('dead').hidden) {
    const left = Math.max(0, Math.ceil((state.deadUntil - now) / 1000));
    $('deadtext').textContent = `Sunk by ${state.killedBy}. ${state.toll} New ship in ${left} …`;
  }
}

// ---------- Finn andre spillere ----------

// Pila og ringen på kartet peker ut nærmeste spiller, eller den du har valgt med T eller et klikk i topplista.
let follow = 0;
function guideTarget(me) {
  let best = null;
  let bestD = Infinity;
  for (const s of state.ships.values()) {
    if (s.meta.k !== 'p' || s.id === state.myId || !s.alive || s.sinking >= 0 || concealed(s)) continue;
    if (s.id === follow) return s;
    if (battle && bonds.get(s.id) === 'ally') continue; // pila går til motstanderne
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

// Retningen regnes i kartplanet sett fra kameraet: rett fram er opp på skjermen.
function bearing(dx, dz) {
  const fx = focus.x - camera.position.x;
  const fz = focus.z - camera.position.z;
  return Math.atan2(dz * fx - dx * fz, dx * fx + dz * fz);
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
  const a = bearing(t.x - me.x, t.z - me.z);
  const x = view.clientWidth * (0.5 + Math.sin(a) * 0.21);
  const y = view.clientHeight * (0.5 - Math.cos(a) * 0.31);
  guide.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  guide.arrow.style.transform = `rotate(${a.toFixed(2)}rad)`;
}

// ---------- Kart ----------

// Minikartet og det store kartet (åpent så lenge Tab holdes) tegnes av samme funksjon i hver sin størrelse.
// `m` er størrelsen på merkene i kartpiksler.
function makeMap(canvasId, namesId, m) {
  const cv = $(canvasId);
  for (const roll of cv.closest('.scroll').querySelectorAll('.roll')) drawRoll(roll);
  return { ctx: cv.getContext('2d'), S: cv.height, m, names: $(namesId), tags: [], sheets: new Map() };
}
// Er The Other Half åpent for spilleren?
const farOpen = () => seaOpen(myShip()?.meta.t || 0);
// Legger fram arket som begynner ved `x0` i vest og er `span` meter bredt. Hvert ark tegnes én gang.
function layOut(map, x0, span) {
  const key = `${x0}/${span}`;
  if (map.key === key) return false;
  const W = Math.round((span / (2 * WORLD)) * map.S);
  if (!map.sheets.has(key)) map.sheets.set(key, drawChart(islands, map.S, map.m, x0, W));
  map.ctx.canvas.width = W;
  Object.assign(map, { key, x0, span, W, chart: map.sheets.get(key) });
  return true;
}
// Det første havet, eller den østligste delen av verden når spilleren er i det andre.
const homeSheet = () => (farOpen() && seaOf(myShip().x) ? FAR - 2 * WORLD : -WORLD);
const miniMap = makeMap('map', 'mapnames', 2.7);
let bigMap = null; // tegnes først når startskjermen er oppe, se under
setTimeout(() => {
  bigMap = makeMap('bigmapcv', 'bigmapnames', 4.4);
  // Kanaløya er to halvdeler med ett navn.
  for (const o of [...islands.filter((o) => !o.side), ...(room ? [] : [{ ...NARROWS, name: 'The Narrows' }])]) {
    const el = bigMap.names.appendChild(Object.assign(document.createElement('em'), { textContent: o.name }));
    el.style.top = `${((o.z + o.r) / WORLD / 2 + 0.5) * 100}%`;
    el.at = o.x;
  }
  layOutBig();
}, 600);
// Det store kartet viser begge havene når det andre er åpent og skjermen er bred nok, ellers det spilleren er i.
function layOutBig() {
  const wide = farOpen() && innerWidth >= 900;
  if (!layOut(bigMap, wide ? -WORLD : homeSheet(), wide ? WORLD + FAR : 2 * WORLD)) return;
  $('bigmap').classList.toggle('wide', wide);
  for (const el of bigMap.names.querySelectorAll('em')) {
    const k = (el.at - bigMap.x0) / bigMap.span;
    el.hidden = k < 0 || k > 1;
    el.style.left = `${k * 100}%`;
  }
  // Rullene er like brede som arket.
  for (const roll of document.querySelectorAll('#bigmap .roll')) {
    roll.width = Math.round((220 * bigMap.W) / bigMap.S) + 2 * roll.dataset.knob;
    drawRoll(roll);
  }
}

// Kartet rulles sammen før det blir borte. Åpnes det igjen imens, rulles det bare ut på nytt.
function showBigMap(open) {
  const el = $('bigmap');
  if (open) el.hidden = false;
  el.classList.toggle('closing', !open && !el.hidden);
}
$('bigmap').addEventListener('animationend', (e) => {
  if (e.animationName === 'rollup') $('bigmap').hidden = true;
});

function drawMap({ ctx: map, S, W, x0, m, names, tags, chart }) {
  const X = (v) => ((v - x0) / WORLD / 2) * S;
  const Z = (v) => (v / WORLD / 2 + 0.5) * S;
  const me = myShip();
  const target = me && me.alive ? guideTarget(me) : null;
  map.clearRect(0, 0, W, S); // kantene er revet og gjennomsiktige
  map.drawImage(chart, 0, 0);
  const dot = Math.max(1, Math.round(m * 0.8));
  map.fillStyle = '#8a5a3c';
  for (const b of state.barrels.values()) map.fillRect(Math.round(X(b.x)), Math.round(Z(b.z)), dot, dot);
  for (const b of state.bottles.values()) {
    const [x, y, r] = [Math.round(X(b.x)), Math.round(Z(b.z)), Math.round(m * (1.3 + b.tier * 0.4))];
    map.fillStyle = '#3d2c4d';
    map.fillRect(x - r, y - r, r * 2, r * 2);
    map.fillStyle = BOTTLES[b.tier].color;
    map.fillRect(x - r + dot, y - r + dot, (r - dot) * 2, (r - dot) * 2);
  }
  map.fillStyle = '#c23a3a';
  for (const b of state.mines.values()) map.fillRect(Math.round(X(b.x)), Math.round(Z(b.z)), dot * 2, dot * 2);
  map.fillStyle = '#e8604a';
  for (const o of state.oil) map.fillRect(Math.round(X(o.x)), Math.round(Z(o.z)), dot, dot);
  for (const c of state.coins.values()) {
    const r = (!c.v ? 3 : c.v >= 40 ? 2 : 1) * dot;
    map.fillStyle = c.v ? '#b8761a' : `#${MATERIALS[c.m].color.toString(16).padStart(6, '0')}`;
    map.fillRect(Math.round(X(c.x)), Math.round(Z(c.z)), r, r);
  }
  for (const h of battle?.marks() || []) {
    // Havnene er en ring i lagets farge, og kista som flyter, en firkant.
    map.beginPath();
    map.arc(X(h.x), Z(h.z), 6 * m, 0, 6.3);
    for (const [c, w] of [['#05101c', 4 * m], [h.color, 2.4 * m]]) {
      map.strokeStyle = c;
      map.lineWidth = w;
      map.stroke();
    }
    if (h.loose?.[1] !== 'sea') continue;
    for (const [c, r] of [['#05101c', 4 * m], [h.color, 3 * m], ['#ffd34f', 1.6 * m]]) {
      map.fillStyle = c;
      map.fillRect(X(h.loose[2]) - r, Z(h.loose[3]) - r, 2 * r, 2 * r);
    }
  }
  for (const [goal, color] of [[task, TASK_COLOR], [mission, '#ff5a3c']]) {
    if (!goal?.r && goal?.k !== 'escort') continue;
    // Kryss der oppdraget skal utføres
    const [x, y, r] = [X(goal.x), Z(goal.z), 4 * m];
    for (const [c, w] of [['#05101c', 4 * m], [color, 2 * m]]) {
      map.strokeStyle = c;
      map.lineWidth = w;
      map.beginPath();
      map.moveTo(x - r, y - r);
      map.lineTo(x + r, y + r);
      map.moveTo(x + r, y - r);
      map.lineTo(x - r, y + r);
      map.stroke();
    }
  }
  let used = 0;
  for (const s of state.ships.values()) {
    if (!s.alive || concealed(s) || X(s.x) < 0 || X(s.x) > W) continue;
    const mine = s.id === state.myId;
    const player = s.meta.k === 'p';
    // Spillere er store med mørk kant; marinen og handelsskipene er små.
    const boss = s.id === mission?.ship;
    const size = (mine ? 5 : player || boss ? 4.2 : s.meta.k === 'g' ? 4.6 : 2.6) * m;
    map.save();
    map.translate(X(s.x), Z(s.z));
    if (s === target) {
      map.strokeStyle = '#c23a3a';
      map.lineWidth = m;
      map.beginPath();
      map.arc(0, 0, size + 3 * m, 0, 6.3);
      map.stroke();
    }
    if (battle?.carrying(s.id)) {
      // Kista om bord blinker, så ingen kan gjemme seg med den.
      map.strokeStyle = '#ffd34f';
      map.lineWidth = 2 * m;
      if (performance.now() % 800 < 500) map.strokeRect(-size * 1.7, -size * 1.7, size * 3.4, size * 3.4);
    }
    map.rotate(-s.rot);
    map.beginPath();
    // Et lite skrog sett ovenfra, med spiss baug og rett hekk
    map.moveTo(0, size * 1.25);
    map.quadraticCurveTo(size * 0.75, size * 0.2, size * 0.45, -size * 0.9);
    map.lineTo(-size * 0.45, -size * 0.9);
    map.quadraticCurveTo(-size * 0.75, size * 0.2, 0, size * 1.25);
    map.closePath();
    map.strokeStyle = '#1a1423';
    map.lineWidth = (player || s.meta.k === 'g' ? 1.8 : 1) * m;
    map.stroke();
    map.fillStyle = mine ? '#ffffff' : player ? `#${s.meta.c.toString(16).padStart(6, '0')}` : s.meta.k === 'n' ? '#2f5fa8' : s.meta.fr ? '#5fae3c' : s.meta.k === 'b' ? '#c23a3a' : s.meta.k === 'g' ? '#ffd34f' : '#cf7d3c';
    map.fill();
    map.restore();
    if (player && (!mine || names === bigMap?.names)) {
      // Navnet er HTML over kartet, så det er skarpt og lesbart. På det store kartet står «Du» ved ditt eget skip.
      const el = tags[used] || (tags[used] = names.appendChild(document.createElement('span')));
      used++;
      const text = mine ? 'You' : s.meta.n;
      if (el.textContent !== text) el.textContent = text;
      const y = Z(s.z) / S;
      el.hidden = false;
      const half = el.offsetWidth / 2 / names.clientWidth; // hold hele navnet innenfor kartet
      el.style.left = `${clamp(X(s.x) / W, half, 1 - half) * 100}%`;
      el.style.top = `${y * 100}%`;
      el.classList.toggle('above', y > 0.86);
      el.classList.toggle('target', s === target);
    }
  }
  for (; used < tags.length; used++) tags[used].hidden = true;
  // Vindpil oppe i hjørnet
  map.save();
  map.translate(W - 13 * m, 13 * m);
  map.scale(m, m);
  map.rotate(-state.wind);
  map.fillStyle = '#8c2636';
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
let yardOpen = false; // ligger for anker i verftet
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- startsiden ----------

// Skuta di (eller en rustet galeon, om du ikke har noen) seiler rundt vulkanen på Skeleton Island og skyter seg
// ut av klørne på marinen. Begge er ekte skip med ekte kuler, men de følger en fast bane.
const [HERO, NAVY] = [-1, -2];
const titleIsland = islands.find((o) => o.name === 'Skeleton Island');
const TITLE_R = 132;
const TITLE_SPEED = 9;
let titleShots = []; // kuler som skal treffe: { id, at, target }
let titleNext = null; // når neste bredside går av
let titleTurn = HERO;
let titleBall = -1;
const paintLogo = { draw: null, at: 0 };
drawLogo($('logo')).then((draw) => (paintLogo.draw = draw));

function clearTitle() {
  for (const id of [...state.balls.keys()]) removeBall(id);
  for (const id of [HERO, NAVY]) if (state.ships.has(id)) removeShip(state.ships.get(id));
  titleShots = [];
  titleNext = null;
}

function titleFire(s, foe, t) {
  const side = s.id === HERO ? 1 : -1; // marinen ligger på babord side av skuta di
  const n = Math.min(s.stats.shots, 8);
  const balls = [];
  for (let i = 0; i < n; i++) {
    const lz = gunOffset(i, n) * s.stats.size;
    const x = s.x + Math.sin(s.rot) * lz + Math.cos(s.rot) * side * 3;
    const z = s.z + Math.cos(s.rot) * lz - Math.sin(s.rot) * side * 3;
    // Kula sikter dit fienden er når den kommer fram. Noen bommer: dine går for kort, og marinens går over
    // skuta og slår ned i sjøen foran kameraet.
    const hit = Math.random() < 0.6;
    const over = !hit && side < 0;
    const fly = over ? 1.4 : 0.75;
    const reach = hit ? 0.95 : over ? rand(1.4, 1.8) : rand(0.6, 0.8);
    const vx = ((foe.x + Math.sin(foe.rot) * (foe.speed * fly + lz) - x) * reach) / fly;
    const vz = ((foe.z + Math.cos(foe.rot) * (foe.speed * fly + lz) - z) * reach) / fly;
    const id = titleBall--;
    balls.push([id, x, CANNON_Y, z, vx, (GRAVITY * fly) / 2 + (hit ? 1.5 : -1), vz, 0]);
    if (hit) titleShots.push({ id, at: t + fly, target: foe.id });
  }
  handleEvent(['b', s.id, side, 0, balls], t, !document.hidden);
}

function updateTitle(t, dt, nowMs) {
  if (paintLogo.draw && nowMs > paintLogo.at) {
    paintLogo.at = calm.matches ? Infinity : nowMs + 66;
    paintLogo.draw(t);
  }
  if (!state.ships.has(HERO)) {
    const save = loadSave();
    const arms = savedArms(save);
    const show = { n: '', g: 0, s: 0 };
    setMeta({ ...show, i: HERO, k: 'p', c: PLAYER_COLORS[0], l: save ? save.lv : [5, 5, 4, 5, 5, 5, 5, 0, 0, 2], t: save?.story ? trophies(save.story) : 0, u: arms.gun, r: arms.rig, w: arms.wood });
    setMeta({ ...show, i: NAVY, k: 'n', c: 0, l: [2, 2, 2, 2, 2, 2, 0, 0, 0, 1], t: 0, u: 0 });
  }
  const hero = state.ships.get(HERO);
  const navy = state.ships.get(NAVY);
  const a = (t * TITLE_SPEED) / TITLE_R;
  const sail = (s, at, radius, hp) => {
    s.sail = 1;
    s.buf = [[t, titleIsland.x + Math.sin(at) * radius, titleIsland.z + Math.cos(at) * radius, at + Math.PI / 2, (TITLE_SPEED * radius) / TITLE_R, hp * s.stats.maxHp]];
    updateShip(s, t, t, dt);
  };
  sail(hero, a, TITLE_R + Math.sin(t * 0.23) * 3, 1);
  sail(navy, a - 0.13 + Math.sin(t * 0.17) * 0.06, TITLE_R - 38 + Math.sin(t * 0.31) * 3, 0.5);
  if (titleNext === null) titleNext = t + 1.5;
  if (t > titleNext) {
    titleFire(titleTurn === HERO ? hero : navy, titleTurn === HERO ? navy : hero, t);
    titleTurn = titleTurn === HERO ? NAVY : HERO;
    titleNext = t + (titleTurn === NAVY ? 2 : 3.2);
  }
  titleShots = titleShots.filter((shot) => {
    if (t < shot.at) return true;
    const b = state.balls.get(shot.id);
    if (b) handleEvent(['h', shot.id, 1, b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, shot.target, 8, 0, 0], t, !document.hidden);
    return false;
  });
  updateBalls(t, t);

  // Kameraet ligger lavt på utsiden, skrått foran baugen, og ser inn over skuta mot marinen og vulkanen.
  focus.set(hero.x, 9, hero.z);
  cam.yaw = 0;
  cam.heading = a + 0.62 + Math.sin(t * 0.09) * 0.3 - Math.PI;
  cam.dist = 50 * (1 + 0.5 * (tall - 1));
  cam.pitch = 0.17;
}
let last = performance.now();
let shownTime = 0; // tidspunktet på serverklokka som vises nå
let mapTimer = 0;

// Tidspunktet nettleseren gir for bildet, er jevnere enn klokka i det koden kjører.
renderer.setAnimationLoop((nowMs) => {
  const dt = clamp((nowMs - last) / 1000, 0, 0.1);
  last = nowMs;
  const t = nowMs / 1000;

  if (solo && !pausedAt) solo.update(t);
  if (state.joined) {
    if (pausedAt) state.timeOffset = shownTime + INTERP - t; // tiden på havet står
    else {
      state.timeOffset += (clock - state.timeOffset) * (1 - Math.exp(-dt * 2));
      shownTime = t + state.timeOffset - INTERP;
    }
    const rt = shownTime;

    // Hendelser spilles av når visningstiden når dem, så røyk og treff stemmer med skipene.
    playEvents(rt);

    state.wind = lerpAngle(state.wind, state.windTarget, 1 - Math.exp(-dt * 2));
    range?.update(t, rt);
    for (const s of state.ships.values()) updateShip(s, rt, t, dt);

    updateBalls(rt, t);
    updateSmoke(rt, dt);
    updateRopes();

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
      if (!yardOpen) focus.set(me.x, 4, me.z);
      cam.heading = lerpAngle(cam.heading, me.rot, 1 - Math.exp(-dt * 2.2));
      if (yardOpen) yardCamera(me, dt);
      const range = cannonRange(me.stats, me.meta.ld);
      const aiming = aimSides();
      rings.forEach((mesh, i) => {
        mesh.visible = me.alive && aiming[i];
        if (!mesh.visible) return;
        const d = aimDistance(me) * (i === 0 ? 1 : -1);
        const x = me.x + Math.cos(me.rot) * d;
        const z = me.z - Math.sin(me.rot) * d;
        mesh.position.set(x, waveHeight(x, z, t) + 0.6, z);
        ringMat.opacity = state.reload[i] > nowMs ? 0.3 : 0.9;
      });
      aim.forEach((mesh, i) => {
        const side = i === 0 ? 1 : -1;
        const x = me.x + Math.cos(me.rot) * side * range;
        const z = me.z - Math.sin(me.rot) * side * range;
        mesh.visible = me.alive && !yardOpen;
        mesh.position.set(x, waveHeight(x, z, t) + 0.4, z);
        mesh.rotation.y = me.rot;
      });
    }
    if (range) {
      const lob = isLob(mooring.shown.u);
      rings[0].visible = lob;
      ringMat.opacity = 1;
      if (lob) rings[0].position.set(RANGE_AT[0] + shotAim, waveHeight(RANGE_AT[0] + shotAim, RANGE_AT[1], t) + 0.6, RANGE_AT[1]);
      $('rangefire').style.setProperty('--load', 1 - range.reload);
    }
    // Vindkast: korte skumstriper som driver over vannet og viser hvor vinden blåser.
    if (Math.random() < dt * 9) {
      const a = rand(0, 6.28);
      const r = rand(15, 170);
      const wx = Math.sin(state.wind);
      const wz = Math.cos(state.wind);
      for (let i = 0; i < 4; i++) fx.gust(focus.x + Math.cos(a) * r - wx * i * 1.3, focus.z + Math.sin(a) * r - wz * i * 1.3, wx * 24, wz * 24);
    }
    ambience(dt, me && me.alive ? clamp(me.speed / me.stats.maxSpeed, 0, 1.25) / 1.25 : 0, me && me.alive ? 0.35 + 0.5 * clamp(me.speed / me.stats.maxSpeed, 0, 1.25) : 0.3, me ? Math.abs(me.steer) : 0);
    if (battle?.over && yardOpen) closeYard();
    updateHud(nowMs);
    updateFlying(dt);
    updateMission(me, t, dt);
    if (!yardOpen) updateTalk(dt);
    if (boardDirty) updateBoard();
    if ((mapTimer += dt) > 0.15) {
      mapTimer = 0;
      berth = me?.alive ? yardAt(islands, me.x, me.z) : null;
      const narrow = !room && !!me?.alive && Math.abs(me.x - NARROWS.x) < 45 && Math.abs(me.z - NARROWS.z) < NARROWS.r + 25;
      if (narrow && !inNarrows) feed('The Narrows: treasure, rocks and toll keepers. Mind your hull!');
      inNarrows = narrow;
      const far = !!me?.alive && seaOf(me.x) === 1;
      if (far && !inFar) feed('The Other Half: bigger ships, richer cargo and a stronger navy');
      inFar = far;
      const shut = !room && !!me?.alive && me.x > WORLD - 15 && !farOpen();
      if (shut && !atBorder) feed('The sea to the east opens when you finish book 1');
      atBorder = shut;
      $('shopbtn').hidden = !berth || yardOpen || (!!battle && !battle.on);
      if (yardOpen && me && !yardAt(islands, me.x, me.z, 20)) leaveYard('The ship drifted away from the shipyard');
      layOut(miniMap, homeSheet(), 2 * WORLD);
      drawMap(miniMap);
      if (bigMap) layOutBig(); // arket tegnes når havet åpner, så kartet kommer fram med en gang
    }
    const big = keys.has('Tab') || mapPinned;
    showBigMap(big);
    if (big && bigMap) drawMap(bigMap);
  } else {
    updateTitle(t, dt, nowMs);
  }

  for (const c of state.coins.values()) {
    c.group.position.y = waveHeight(c.x, c.z, t) + 0.2 + Math.sin(t * 2 + c.phase) * 0.25;
    c.group.rotation.y = t * 1.8 + c.phase;
    c.glow.scale.setScalar(c.size * Math.max(0.01, Math.sin(t * 2.2 + c.phase * 3)));
  }
  for (const b of state.barrels.values()) {
    b.mesh.position.y = waveHeight(b.x, b.z, t) + 0.15;
    b.mesh.rotation.x = Math.sin(t * 1.1 + b.phase) * 0.25;
    b.mesh.rotation.z = Math.cos(t * 0.9 + b.phase) * 0.15;
  }

  updateBottles(state.joined ? myShip() : null, t);
  for (const m of state.mines.values()) {
    m.group.position.y = waveHeight(m.x, m.z, t) + 0.5;
    m.group.rotation.x = Math.sin(t * 1.3 + m.phase) * 0.18;
    m.glow.material.opacity = 0.6 + 0.4 * Math.sin(t * 5);
  }

  // Morterne når lenger ut til siden enn skjermen viser. Kameraet snur seg dit man sikter, og blir der til
  // salven har landet.
  const sides = aimSides();
  if (sides[0] !== sides[1]) {
    watchShot = sides[0] ? 1 : -1;
    watchUntil = nowMs + LOB_TIME * 1000 + 300;
  }
  const captain = myShip();
  const turn = captain && nowMs < watchUntil ? captain.rot + watchShot * 1.1 - cam.heading - cam.yaw : 0;
  cam.turn = lerpAngle(cam.turn, turn, 1 - Math.exp(-dt * 5));
  const yaw = cam.heading + Math.PI + cam.yaw + cam.turn;
  const dist = cam.dist * (state.joined ? tall : 1);
  const flat = Math.cos(cam.pitch) * dist;
  camera.position.set(focus.x + Math.sin(yaw) * flat, focus.y + Math.sin(cam.pitch) * dist, focus.z + Math.cos(yaw) * flat);
  camera.position.y = Math.max(camera.position.y, waveHeight(camera.position.x, camera.position.z, t) + 2.5);
  camera.lookAt(focus);
  // På startsiden står skuta til høyre for logoen og knappene, eller midt mellom dem på høykant.
  if (!state.joined && camera.aspect > 1) camera.rotateY(0.25 * Math.min(1.3, camera.aspect / 1.6));
  // Rystelser etter treff og egne bredsider.
  cam.shake = Math.max(0, cam.shake - dt * 3.5);
  camera.position.x += rand(-1, 1) * cam.shake;
  camera.position.y += rand(-1, 1) * cam.shake * 0.6;
  camera.position.z += rand(-1, 1) * cam.shake;
  camera.updateMatrixWorld();
  const ahead = cam.heading + cam.yaw + cam.turn;
  setListener(camera.position.x, camera.position.z, -Math.cos(ahead), Math.sin(ahead));
  placeOverlays(dt);

  // Røyk fra pipene i landsbyene i nærheten.
  if (Math.random() < dt * 14) {
    const [x, y, z] = chimneys[Math.floor(Math.random() * chimneys.length)] || [Infinity, 0, 0];
    if (Math.hypot(x - focus.x, z - focus.z) < 320) fx.smoke(x, y, z, false, Math.sin(state.wind) * 3, Math.cos(state.wind) * 3);
  }

  // Vulkanen ryker tykt og mørkt og synes langt av gårde.
  if (Math.random() < dt * 9) {
    const [x, y, z] = craters[Math.floor(Math.random() * craters.length)] || [Infinity, 0, 0];
    if (Math.hypot(x - focus.x, z - focus.z) < 600) {
      fx.smoke(x + rand(-3, 3), y, z + rand(-3, 3), true, Math.sin(state.wind) * 3, Math.cos(state.wind) * 3);
      if (Math.random() < 0.4) fx.flame(x + rand(-3, 3), y - 1, z + rand(-3, 3), 0, 0, 1.6);
    }
  }

  debris.update(dt, t);
  folk.update(t, focus, myShip()?.alive ? myShip() : null);
  life.update(t, focus, (x, z) => {
    fx.splash(x, 0.2, z);
    fx.ring(x, z, 1.5);
  });
  wakes.update([...state.ships.values()].filter((s) => Math.hypot(s.x - focus.x, s.z - focus.z) < 650), t);
  fx.update(dt, t, camera);
  ocean.update(t, camera.position.x, camera.position.z);
  if (!room) border.update(t, waveHeight, farOpen());
  battle?.update(t, state.wind);
  sky.update(t, focus);
  pixels.render(scene, camera);
});
