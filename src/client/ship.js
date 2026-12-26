// Prosedyrisk skipsmodell. Lokalt aksesystem: +Z er baugen, +X er babord, Y er opp, vannlinjen ligger på y = 0.
// Skroget er et lukket skall: ytterhud, rekke, innside av skansekledningen, tre dekk, skott og akterspeil.
import * as THREE from 'three';
import { toon } from './toon.js';
import { waveHeight } from './ocean.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hasTrophy } from '../story.js';
import { cannonOffset, gunOffset, shipStats, MAX_GUNS_PER_DECK, SHIP, mulberry32, UPGRADES, CREW, onDuty, rigged } from '../shared.js';

const LEN = 16;
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ---------- skrogform ----------
// t går fra 0 (akter) til 1 (baug); h går fra 0 (kjøl) til 1 (rekke).

const Q_END = 0.3075; // akterdekket slutter her
const F_START = 0.8075; // bakken (dekket i baugen) starter her

// Hva som skiller skutene, i samme rekkefølge som SHIPS. `beam` er bredden, `castle` og `fore` hvor høyt akterkastellet
// og bakken rager over rekka, `rake` hvor mye stevnen heller, og `fine` hvor butt baugen er. Seilene er
// [underkant, overkant, bredde oppe, bredde nede] målt fra dekket ved masten.
const FULL_RIG = [
  { z: 4.4, h: 15.0, sails: [[2.4, 6.7, 7.6, 8.4], [7.1, 10.9, 5.6, 7.2], [11.3, 13.8, 4.0, 5.2]] },
  { z: -0.3, h: 17.5, sails: [[2.4, 7.5, 8.6, 9.6], [7.9, 12.4, 6.4, 8.2], [12.8, 15.9, 4.6, 6.0]], main: true },
  { z: -5.0, h: 12.5, sails: [[6.3, 9.7, 4.2, 5.6]], mizzen: true },
];
const SPANKER = { low: 1.7, boom: 4.5, high: 5.6, peak: 7.5, gaff: 3.5 }; // gaffelseilet bak den akterste masten
const FORM = { beam: 1, castle: 2.5, fore: 0.75, rake: 1.3, fine: 2.4, masts: FULL_RIG, spanker: SPANKER, blind: true };
const FORMS = [
  // Korvetten har lavere rigg, uten bramseil og blindseil.
  { ...FORM, masts: FULL_RIG.map((m) => ({ ...m, h: m.h * 0.8, sails: m.sails.slice(0, 2) })), blind: false },
  FORM,
  { ...FORM, beam: 1.1, castle: 2.9, fore: 1.1 },
  // Kutteren er smal og lav, med én høy mast og et svært gaffelseil.
  {
    ...FORM, beam: 0.8, castle: 1.05, fore: 0.62, rake: 1.7, fine: 1.9, blind: false,
    masts: [{ z: 1.1, h: 17.5, sails: [[11.6, 15.4, 4.4, 6.6]], main: true }],
    spanker: { low: 2.9, boom: 7.6, high: 9.6, peak: 12.6, gaff: 4.8 },
  },
  // Bombeketsjen er bred og har ingen fokkemast, så morterne får fritt skuddfelt forut.
  {
    ...FORM, beam: 1.12, castle: 1.7, fore: 0.62, blind: false,
    masts: [{ z: 0.6, h: 16.5, sails: [[2.4, 7.4, 9.4, 10.4], [7.8, 11.9, 6.8, 8.8], [12.3, 15.0, 4.6, 6.2]], main: true }, { ...FULL_RIG[2], h: 12 }],
  },
  // Klipperen er lang og smal med lavt dekk, skarp stevn og fire seil i høyden.
  {
    ...FORM, beam: 0.8, castle: 0.95, fore: 0.62, rake: 2.6, fine: 1.7, blind: false,
    masts: [
      { z: 4.4, h: 17.5, sails: [[2.4, 6.4, 7.4, 8.2], [6.8, 10.2, 6.2, 7.2], [10.6, 13.3, 5.0, 6.0], [13.7, 15.8, 3.8, 4.8]] },
      { z: -0.3, h: 20, sails: [[2.4, 7.2, 8.2, 9.0], [7.6, 11.4, 6.8, 8.0], [11.8, 15.0, 5.4, 6.6], [15.4, 18.0, 4.0, 5.2]], main: true },
      { z: -5.0, h: 16, sails: [[5.8, 9.0, 5.2, 6.2], [9.4, 12.0, 4.2, 5.0], [12.4, 14.4, 3.2, 4.0]], mizzen: true },
    ],
  },
];
let F = FORM; // formen til skipet som bygges nå

const zOf = (t) => -LEN / 2 + LEN * t;
const tOf = (z) => (z + LEN / 2) / LEN;

const beam = (t) =>
  Math.max(0.04, F.beam * (t < 0.4 ? lerp(2.15, 3.0, sstep(0, 0.4, t)) : 3.0 * Math.pow(1 - Math.pow((t - 0.4) / 0.6, F.fine), 0.85)));
const keelY = (t) => -1.5 + 2.2 * Math.pow(Math.max(0, (t - 0.8) / 0.2), 2) + 0.9 * Math.pow(Math.max(0, (0.12 - t) / 0.12), 2);
const sheer = (t) => 2.0 + (t > 0.45 ? 0.9 * ((t - 0.45) / 0.55) ** 2 : 0.5 * ((0.45 - t) / 0.45) ** 2);
const railY = (t) => sheer(t) + F.castle * (1 - sstep(0.3, 0.315, t)) + F.fore * sstep(0.8, 0.815, t);
const DECK = {
  quarter: (t) => sheer(t) + F.castle - 0.75,
  waist: (t) => sheer(t) - 0.85,
  fore: (t) => sheer(t) + F.fore - 0.6,
};
const deckY = (t) => (t < Q_END ? DECK.quarter(t) : t > F_START ? DECK.fore(t) : DECK.waist(t));
// Tverrsnitt: rund bunn opp til største bredde, deretter heller sidene litt innover mot rekka.
const side = (h) => (h < 0.45 ? Math.pow(Math.sin((h / 0.45) * (Math.PI / 2)), 0.7) : 1 - 0.1 * Math.pow((h - 0.45) / 0.55, 1.5));
// Stevnen heller framover og akterspeilet bakover med høyden.
const rake = (t, h) => F.rake * sstep(0.78, 1, t) * (h - 0.25) - 0.9 * (1 - sstep(0, 0.18, t)) * h;
const hOf = (t, y) => (y - keelY(t)) / (railY(t) - keelY(t));
// Skrogets halve bredde utvendig i høyden y.
const hullX = (t, y) => beam(t) * side(clamp(hOf(t, y), 0, 1));
const deckAt = (z) => deckY(tOf(z));

// Teksturen på skrogsiden er lagt etter høyde, så border og kanonporter ligger vannrett.
const TEX_Y0 = -1.6;
const TEX_Y1 = 5.3;
const vOf = (y) => (0.9 * (y - TEX_Y0)) / (TEX_Y1 - TEX_Y0);
const V_RAIL = 0.96; // ensfarget felt øverst i teksturen til rekke og innside

function stations() {
  const ts = [0.3, Q_END, 0.315, 0.8, F_START, 0.815];
  for (let i = 0; i <= 44; i++) ts.push(i / 44);
  return [...new Set(ts)].sort((a, b) => a - b);
}

function hullGeometry() {
  const M = 12;
  const ts = stations();
  const pos = [];
  const uv = [];
  let ring = 0;
  for (const t of ts) {
    const ky = keelY(t);
    const ry = railY(t);
    const b = beam(t);
    const zc = zOf(t);
    const half = [];
    for (let j = 0; j <= M; j++) {
      const h = j / M;
      const y = ky + (ry - ky) * h;
      half.push([b * side(h), y, zc + rake(t, h), vOf(y)]);
    }
    // Rekke (list på toppen) og innsiden av skansekledningen ned til dekket.
    const xr = b * side(1);
    const zr = zc + rake(t, 1);
    const dy = deckY(t);
    const hd = clamp(hOf(t, dy), 0, 1);
    half.push(
      [xr + 0.07, ry + 0.06, zr, V_RAIL],
      [Math.max(0, xr - 0.24), ry + 0.06, zr, V_RAIL],
      [Math.max(0, xr - 0.2), ry - 0.02, zr, V_RAIL],
      [Math.max(0, b * side(hd) - 0.2), dy - 0.12, zc + rake(t, hd), V_RAIL],
    );
    for (let j = half.length - 1; j >= 1; j--) {
      pos.push(half[j][0], half[j][1], half[j][2]);
      uv.push(t, half[j][3]);
    }
    for (let j = 0; j < half.length; j++) {
      pos.push(-half[j][0], half[j][1], half[j][2]);
      uv.push(t, half[j][3]);
    }
    ring = half.length * 2 - 1;
  }
  const idx = [];
  for (let i = 0; i < ts.length - 1; i++) {
    for (let j = 0; j < ring - 1; j++) {
      const a = i * ring + j;
      idx.push(a, a + ring, a + 1, a + 1, a + ring, a + ring + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Akterspeilet: hele flaten fra kjøl til rekke. Vifta går ut fra øvre midtpunkt, så ingenting står åpent.
function transomGeometry() {
  const M = 14;
  const pts = [];
  for (let j = -M; j <= M; j++) {
    const h = Math.abs(j) / M;
    const y = keelY(0) + (railY(0) - keelY(0)) * h;
    pts.push([Math.sign(j) * beam(0) * side(h), y, zOf(0) + rake(0, h)]);
  }
  const pos = [0, railY(0), zOf(0) + rake(0, 1)];
  for (const p of pts) pos.push(...p);
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push((pos[i] + 2.4) / 4.8, (pos[i + 1] - TEX_Y0) / (TEX_Y1 - TEX_Y0));
  const idx = [];
  for (let j = 1; j < pts.length; j++) idx.push(0, j + 1, j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function deckGeometry(t0, t1, level) {
  const N = 16;
  const pos = [];
  const uv = [];
  for (let i = 0; i <= N; i++) {
    const t = lerp(t0, t1, i / N);
    const y = level(t);
    const h = clamp(hOf(t, y), 0, 1);
    const x = Math.max(0.02, beam(t) * side(h) - 0.1);
    const z = zOf(t) + rake(t, h);
    pos.push(-x, y, z, x, y, z);
    uv.push(-x * 0.9, z * 0.25, x * 0.9, z * 0.25);
  }
  const idx = [];
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); // normalene peker opp
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Loddrett skott mellom to dekksnivåer.
function bulkheadGeometry(t, yLow, yHigh) {
  const z = zOf(t);
  const xl = hullX(t, yLow) - 0.1;
  const xh = hullX(t, yHigh) - 0.1;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-xl, yLow, z, xl, yLow, z, -xh, yHigh, z, xh, yHigh, z], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  g.computeVertexNormals();
  return g;
}

// Rundholt mellom to punkter: r0 er radien i a, r1 i b.
function spar(a, b, r0, r1 = r0, seg = 8) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r1, r0, va.distanceTo(vb), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, vb.clone().sub(va).normalize()));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

// Råseil som buler framover, med fri underkant som buer opp mellom skjøtehjørnene.
function squareSail(wTop, wBot, h, belly) {
  const g = new THREE.PlaneGeometry(1, 1, 10, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5;
    const v = p.getY(i) + 0.5;
    const arch = Math.sin(Math.PI * u);
    const x = (u - 0.5) * lerp(wBot, wTop, v) * (1 - 0.05 * Math.sin(Math.PI * v));
    const y = (v - 0.5) * h + (1 - v) * (1 - v) * arch * 0.6;
    p.setXYZ(i, x, y, belly * Math.pow(arch, 0.8) * (1 - Math.pow(v, 2.2)) * (0.7 + 0.5 * v));
  }
  g.computeVertexNormals();
  return g;
}

// Trekantseil (klyver og stagseil) med lett buk til siden.
function triSail(A, B, C, belly) {
  const N = 6;
  const pos = [];
  const uv = [];
  const at = [];
  for (let i = 0; i <= N; i++) {
    at.push([]);
    for (let j = 0; j <= N - i; j++) {
      const b = i / N;
      const c = j / N;
      const a = 1 - b - c;
      at[i].push(pos.length / 3);
      pos.push(a * A[0] + b * B[0] + c * C[0] + belly * 27 * a * b * c, a * A[1] + b * B[1] + c * C[1], a * A[2] + b * B[2] + c * C[2]);
      uv.push(b * 0.5 + c, b);
    }
  }
  const idx = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N - i; j++) {
      idx.push(at[i][j], at[i + 1][j], at[i][j + 1]);
      if (j < N - i - 1) idx.push(at[i + 1][j], at[i + 1][j + 1], at[i][j + 1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Firkantet seil mellom fire hjørner (mesanen bak mesanmasten).
function quadSail(P00, P10, P01, P11, belly) {
  const N = 6;
  const pos = [];
  const uv = [];
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j <= N; j++) {
      const u = i / N;
      const v = j / N;
      const p = [0, 1, 2].map((k) => lerp(lerp(P00[k], P10[k], u), lerp(P01[k], P11[k], u), v));
      pos.push(p[0] + belly * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), p[1], p[2]);
      uv.push(u, v);
    }
  }
  const idx = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const a = i * (N + 1) + j;
      idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- teksturer ----------

const css = (hex) => `#${new THREE.Color(hex).getHexString()}`;
const cache = new Map();
function canvasTexture(key, w, h, draw) {
  if (cache.has(key)) return cache.get(key);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

const STYLE = {
  p: { hull: 0x6a3226, upper: 0x96502e, bottom: 0x3a1f26, rail: 0xcf7d3c, wall: 0xa85a32, belt: 0xb8683a },
  m: { hull: 0x7d5236, upper: 0xa8743f, bottom: 0x4a2c2a, rail: 0xeba352, sail: 0xf9e6a8, wall: 0xb8804c, trim: 0x2f7c80 },
  n: { hull: 0x14203f, upper: 0x1c3560, bottom: 0x3a1f26, rail: 0xd9a03a, sail: 0xfdf4d3, wall: 0x2a4570, trim: 0xe0a92e },
  g: { hull: 0x8c2636, upper: 0xe0a92e, bottom: 0x3a1f26, rail: 0xffd34f, sail: 0xffd75e, wall: 0xa8323a, trim: 0xffe27a },
  b: { hull: 0x1f1a26, upper: 0x3a2b3a, bottom: 0x3a1f26, rail: 0x8c2636, sail: 0x3a3346, wall: 0x2b2130, trim: 0xc23a3a }, // Admiralens menn i historien
};

// Spillernes skrogtyper, i samme rekkefølge som HULLS: eik, seder, kobberbunn og jernplater.
const WOODS = ['p', 'p1', 'p2', 'p3'];
STYLE.p1 = { hull: 0xa8622f, upper: 0xd98f4a, bottom: 0x6a3226, rail: 0xf7c977, wall: 0xcf7d3c, belt: 0xeba352 };
STYLE.p2 = { ...STYLE.p, bottom: 0x2f8f84, copper: 0x4ab8a4 };
STYLE.p3 = { hull: 0x5a6478, upper: 0x7a869b, bottom: 0x343b4c, rail: 0xb4bfcc, wall: 0x8590a4, belt: 0x8f9bb0, plates: true };

// Spillernes seiltyper, som SAILS: hvor brede og høye seilene er mot vanlige råseil, og fargen på duken.
const RIGS = [
  {},
  { wide: 1.2, tall: 1.1, cloth: (c) => c.lerp(new THREE.Color(0xfdf4d3), 0.6) },
  { lateen: true },
  { wide: 0.82, tall: 0.9, cloth: () => new THREE.Color(0xc9965a) },
  { cloth: () => new THREE.Color(0x2b2436) },
];

// `cannons` er portene i det fargede beltet, `lower` portene på dekket under (bare de største skipene).
// `paint` er lagfargen i Battle: den går foran treverkets eget belte, og males også på rekka og i vannlinja.
function hullTexture(kind, trim, cannons, lower, paint) {
  const st = STYLE[kind];
  return canvasTexture(`hull${kind}${trim}/${paint}/${cannons}/${lower}/${F.castle}/${F.fore}`, 512, 256, (ctx, W, H) => {
    const py = (y) => H * (1 - vOf(y));
    const band = (y0, y1, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, py(y1), W, py(y0) - py(y1));
    };
    ctx.fillStyle = css(st.rail);
    ctx.fillRect(0, 0, W, H);
    band(TEX_Y0, 0.14, css(st.bottom));
    band(0.14, 0.32, paint ? css(paint) : '#e6dfcb');
    band(0.32, 1.06, css(st.hull));
    band(1.06, 1.18, css(st.rail));
    band(1.18, 2.04, css(paint ?? st.belt ?? trim));
    band(2.04, 2.16, css(st.rail));
    band(2.16, TEX_Y1, css(st.upper));
    if (st.copper) band(0.14, 0.72, css(st.copper)); // kobberplatene går høyere enn vannlinja, så de synes
    // Bordganger og skjøter
    for (let y = 0.36; y < TEX_Y1; y += 0.2) {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(0, py(y), W, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (let k = 0; k < 9; k++) ctx.fillRect(((y * 977 + k * 61.7) % 1) * W, py(y), 1, py(y - 0.2) - py(y));
    }
    if (st.plates || st.copper) {
      // Plater med nagler: over hele skroget av jern, og bare nederst av kobber.
      const top = st.plates ? TEX_Y1 : 0.72;
      for (let x = 0; x < W; x += 32) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x, py(top), 2, py(0.14) - py(top));
        ctx.fillStyle = st.plates ? '#c3ccd8' : '#a6f0dc';
        for (let y = 0.24; y < top; y += 0.4) for (const dx of [6, 26]) ctx.fillRect(x + dx, py(y), 3, 3);
      }
    }
    // Kanonporter i det fargede beltet
    for (let i = 0; i < cannons; i++) {
      const x = tOf(cannonOffset(i, cannons)) * W;
      const w = (0.66 / LEN) * W;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - w / 2 - 2, py(1.9) - 2, w + 4, py(1.3) - py(1.9) + 4);
      ctx.fillStyle = '#0b0908';
      ctx.fillRect(x - w / 2, py(1.9), w, py(1.3) - py(1.9));
    }
    for (let i = 0; i < lower; i++) {
      const x = tOf(cannonOffset(i, lower)) * W;
      const w = (0.6 / LEN) * W;
      ctx.fillStyle = '#d9a72b';
      ctx.fillRect(x - w / 2 - 2, py(0.98) - 2, w + 4, py(0.5) - py(0.98) + 4);
      ctx.fillStyle = '#0b0908';
      ctx.fillRect(x - w / 2, py(0.98), w, py(0.5) - py(0.98));
    }
    if (lower) {
      // De største skipene har forgylte lister langs hele skroget.
      ctx.fillStyle = '#d9a72b';
      ctx.fillRect(0, py(1.16), W, 3);
      ctx.fillRect(0, py(2.14), W, 3);
    }
    // Vinduer i akterkastellet
    for (const [t, y] of [[0.07, 2.6], [0.15, 2.6], [0.23, 2.6], [0.05, 3.75], [0.12, 3.75], [0.19, 3.75], [0.26, 3.75]]) {
      const x = t * W;
      const h = py(y) - py(y + 0.6);
      ctx.fillStyle = '#eba352';
      ctx.fillRect(x - 9, py(y + 0.6) - 2, 18, h + 4);
      ctx.fillStyle = '#ffe9a6';
      ctx.fillRect(x - 7, py(y + 0.6), 14, h);
      ctx.fillStyle = '#5a3d17';
      ctx.fillRect(x - 0.5, py(y + 0.6), 1.5, h);
      ctx.fillRect(x - 7, py(y + 0.3), 14, 1.5);
    }
    // List mellom etasjene i akterkastellet
    ctx.fillStyle = css(st.rail);
    ctx.fillRect(0, py(3.55), W * 0.3, 3);
    // Forgylt list like under rekka, og ensfarget tre over den
    ctx.strokeStyle = '#d9a72b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 2) ctx.lineTo(x, py(railY(x / W) - 0.22));
    ctx.stroke();
    ctx.fillStyle = css(paint ?? st.rail);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let x = 0; x <= W; x += 2) ctx.lineTo(x, py(railY(x / W) - 0.08));
    ctx.lineTo(W, 0);
    ctx.fill();
  });
}

// Akterspeil med vindusrekke. `lit` gir bare vinduene, til bruk som lyskart.
function transomTexture(kind, trim, lit, paint) {
  const st = STYLE[kind];
  return canvasTexture(`transom${kind}${trim}/${paint}/${lit}`, 256, 256, (ctx, W, H) => {
    const px = (x) => ((x + 2.4) / 4.8) * W;
    const py = (y) => H * (1 - (y - TEX_Y0) / (TEX_Y1 - TEX_Y0));
    const rect = (x0, y0, x1, y1, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(px(x0), py(y1), px(x1) - px(x0), py(y0) - py(y1));
    };
    rect(-2.4, TEX_Y0, 2.4, TEX_Y1, lit ? '#000' : css(st.hull));
    if (!lit) {
      rect(-2.4, -1.6, 2.4, 0.14, css(st.bottom));
      rect(-2.4, 0.14, 2.4, 0.32, paint ? css(paint) : '#e6dfcb');
      for (let y = 0.5; y < 1.6; y += 0.2) rect(-2.4, y, 2.4, y + 0.02, 'rgba(0,0,0,0.3)');
      rect(-2.4, 1.6, 2.4, TEX_Y1, css(paint ?? st.belt ?? trim));
      rect(-2.4, 4.45, 2.4, TEX_Y1, css(trim));
      rect(-2.4, 1.52, 2.4, 1.68, '#d9a72b');
      rect(-2.4, 3.2, 2.4, 3.32, '#eba352');
      rect(-2.4, 4.33, 2.4, 4.47, '#eba352');
      rect(-1.72, 3.4, 1.72, 4.25, '#3a2712');
      rect(-1.72, 2.02, 1.72, 3.12, '#3a2712');
    }
    for (const [y0, y1] of [[2.1, 3.04], [3.46, 4.18]]) {
      for (let i = 0; i < 5; i++) {
        const x = -1.6 + i * 0.66;
        const ym = (y0 + y1) / 2;
        rect(x, y0, x + 0.56, y1, lit ? '#ffcf70' : '#ffe9a6');
        if (!lit) {
          rect(x + 0.26, y0, x + 0.3, y1, '#5a3d17');
          rect(x, ym - 0.02, x + 0.56, ym + 0.02, '#5a3d17');
        }
      }
    }
  });
}

function wallTexture(kind, lit) {
  const st = STYLE[kind];
  return canvasTexture(`wall${kind}${lit}`, 256, 64, (ctx, W, H) => {
    ctx.fillStyle = lit ? '#000' : css(st.wall);
    ctx.fillRect(0, 0, W, H);
    if (!lit) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      for (let x = 0; x < W; x += 12) ctx.fillRect(x, 0, 1, H);
      ctx.fillStyle = '#2a1b10';
      ctx.fillRect(112, 12, 32, 52);
      ctx.fillStyle = '#d9a72b';
      ctx.fillRect(138, 38, 3, 3);
    }
    for (const x of [48, 180]) {
      ctx.fillStyle = lit ? '#ffcf70' : '#ffe9a6';
      ctx.fillRect(x, 16, 28, 22);
      if (!lit) {
        ctx.fillStyle = '#5a3d17';
        ctx.fillRect(x + 13, 16, 2, 22);
        ctx.fillRect(x, 26, 28, 2);
      }
    }
  });
}

function plankTexture() {
  const tex = canvasTexture('planks', 128, 128, (ctx) => {
    ctx.fillStyle = '#cf9358';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = `rgba(${90 + ((i * 37) % 60)},${60 + ((i * 23) % 40)},30,0.22)`;
      ctx.fillRect(i * 16, 0, 16, 128);
      ctx.fillStyle = 'rgba(40,25,12,0.7)';
      ctx.fillRect(i * 16, 0, 1.5, 128);
      ctx.fillRect(i * 16, (i * 53) % 128, 16, 1.5);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Hodeskalle over korslagte knokler, tegnet piksel for piksel.
const SKULL = `
........######........
......##########......
.....############.....
....##############....
....##############....
....##############....
....###..####..###....
....##....##....##....
....##....##....##....
....###..####..###....
.....#####..#####.....
......####..####......
.......########.......
.......#.##.#.#.......
.......########.......
......................
.##................##.
####..............####
..####..........####..
....####......####....
......####..####......
........######........
......####..####......
....####......####....
..####..........####..
####..............####
.##................##.`.trim().split('\n');

// Seilduk malt i flate toner: lys øverst der duken er stram, mørke folder nedover og en mørk, hakkete kant nederst.
// `emblem` er merket midt på seilet: 'p' er hodeskalle med korslagte knokler, 'n' er marinens kors og 'g' kongens mynt.
// `split` er seilet fra slutten på historien: marinens duk på den ene halvdelen, sydd fast med gulltråd.
function sailTexture(base, emblem = null, split = false) {
  return canvasTexture(`sail${base}${emblem}${split}`, 128, 128, (ctx) => {
    const tone = (hex, k) => css(new THREE.Color(base).lerp(new THREE.Color(hex), k).getHex());
    ctx.fillStyle = css(base);
    ctx.fillRect(0, 0, 128, 128);
    const rnd = mulberry32(base + 5);
    ctx.fillStyle = tone(0xfdf4d3, 0.13);
    for (let x = 0; x < 128; x += 4) ctx.fillRect(x, 6, 4, 10 + Math.floor(rnd() * 14));
    ctx.fillStyle = tone(0x1a1423, 0.3);
    for (let x = 0; x < 128; x += 4) {
      const h = 14 + 16 * Math.abs(Math.sin((x / 128) * Math.PI * 4)) + Math.floor(rnd() * 8);
      ctx.fillRect(x, 128 - h, 4, h);
    }
    for (let x = 14; x < 128; x += 25) {
      const h = 44 + Math.floor(rnd() * 40);
      for (let y = 0; y < h; y += 4) ctx.fillRect(x + Math.round(Math.sin(y * 0.06) * 2), y, y < h * 0.5 ? 4 : 2, 4);
    }
    ctx.fillStyle = tone(0x1a1423, 0.55);
    for (let x = 0; x < 128; x += 4) ctx.fillRect(x, 121 - Math.floor(rnd() * 5), 4, 12);
    ctx.fillRect(0, 0, 128, 3);
    if (split) {
      ctx.drawImage(sailTexture(STYLE.n.sail).image, 64, 0, 64, 128, 64, 0, 64, 128);
      ctx.fillStyle = tone(0x1a1423, 0.55);
      ctx.fillRect(62, 0, 4, 128);
      ctx.fillStyle = '#ffc23a';
      for (let y = 4; y < 122; y += 10) {
        ctx.fillRect(56, y, 9, 4);
        ctx.fillRect(63, y + 3, 9, 4);
      }
    }
    if (emblem === 'p' && !split) {
      const [w, h] = [2.7, 3.4];
      const x0 = 64 - (SKULL[0].length * w) / 2;
      ctx.fillStyle = '#fdf4d3';
      SKULL.forEach((row, j) => [...row].forEach((c, i) => c === '#' && ctx.fillRect(x0 + i * w, 16 + j * h, w + 0.4, h + 0.4)));
    } else if (emblem === 'n') {
      ctx.fillStyle = '#1c3560';
      ctx.fillRect(52, 0, 24, 128);
      ctx.fillRect(0, 46, 128, 24);
      ctx.fillStyle = '#e0a92e';
      ctx.fillRect(59, 0, 10, 128);
      ctx.fillRect(0, 53, 128, 10);
    } else if (emblem === 'g') {
      for (const [r, c] of [[34, '#8c2636'], [28, '#ffd34f'], [21, '#8c2636']]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(64, 60, r, 0, 7);
        ctx.fill();
      }
      // Krone i midten
      ctx.fillStyle = '#ffd34f';
      ctx.fillRect(50, 64, 28, 8);
      for (const x of [50, 61, 72]) ctx.fillRect(x, 50, 6, 16);
    }
  });
}

// Hull i seilene etter kuler: hvitt er duk, svart er borte. Nivå 2 er fillete også i underkant.
function tornTexture(level) {
  const tex = canvasTexture(`torn${level}`, 64, 64, (ctx) => {
    const rnd = mulberry32(level * 77);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#000';
    for (let i = 0; i < (level === 1 ? 5 : 11); i++) {
      const x = 6 + rnd() * 52;
      const y = 6 + rnd() * 52;
      const r = 2.5 + rnd() * (level === 1 ? 2.5 : 5);
      ctx.beginPath();
      for (let k = 0; k < 7; k++) ctx.lineTo(x + Math.cos(k * 0.9) * r * (0.5 + rnd()), y + Math.sin(k * 0.9) * r * (0.5 + rnd()));
      ctx.fill();
    }
    if (level === 2) {
      for (let x = 0; x < 64; x += 7) {
        ctx.beginPath();
        ctx.moveTo(x, 64);
        ctx.lineTo(x + 3.5, 64 - 5 - rnd() * 12);
        ctx.lineTo(x + 7, 64);
        ctx.fill();
      }
    }
  });
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

// Flaggduk: bølger løper fra stanga (x = 0) og ut mot spissen, og slår mer ut jo lenger ut de kommer.
const CLOTH_FUNC = /* glsl */ `#include <common>
uniform float uFlap, uWind, uLen;
varying float vFold; // helningen i duken, til lys og skygge i foldene
float clothBend(vec2 p) {
  float k = p.x / uLen;
  float ph = p.x * mix(2.3, 1.3, step(4.0, uLen)) - uFlap + p.y * 0.4;
  return uLen * mix(0.15, 0.11, step(4.0, uLen)) * uWind * k * (1.6 - 0.6 * k) * (sin(ph) + 0.3 * sin(ph * 2.1 + 1.0));
}`;
const CLOTH_NORMAL = /* glsl */ `
float bend = clothBend(position.xy);
vec3 objectNormal = normalize(vec3((bend - clothBend(position.xy + vec2(0.05, 0.0))) / 0.05, (bend - clothBend(position.xy + vec2(0.0, 0.05))) / 0.05, 1.0));
vFold = objectNormal.x;`;
const CLOTH_VERTEX = /* glsl */ `
float along = position.x / uLen;
vec3 transformed = position + vec3(
  -along * 0.1 * uLen * uWind, // duken trekker seg sammen når den bølger
  uLen * along * (mix(0.085, 0.05, step(4.0, uLen)) * uWind * sin(position.x * mix(2.3, 1.7, step(4.0, uLen)) - uFlap * 0.8) - along * 0.22 * max(0.0, 1.2 - uWind)), // og henger når vinden slipper
  bend);`;
const CLOTH_SHADE = /* glsl */ `#include <map_fragment>
diffuseColor.rgb = diffuseColor.rgb * (1.0 + 0.45 * vFold) + vec3(0.05, 0.032, 0.085) * smoothstep(0.15, 0.6, vFold);`;

function flagTexture(kind, ground = '#0c0c0e') {
  return canvasTexture(`flag${kind}${ground}`, 128, 80, (ctx) => {
    if (kind === 'p') {
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, 128, 80);
      ctx.strokeStyle = '#f2efe6';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(38, 60);
      ctx.lineTo(90, 26);
      ctx.moveTo(38, 26);
      ctx.lineTo(90, 60);
      ctx.stroke();
      ctx.fillStyle = '#f2efe6';
      ctx.beginPath();
      ctx.arc(64, 34, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(54, 44, 20, 12);
      ctx.fillStyle = '#0c0c0e';
      ctx.beginPath();
      ctx.arc(57, 34, 4.5, 0, Math.PI * 2);
      ctx.arc(71, 34, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'n') {
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(0, 0, 128, 80);
      ctx.fillStyle = '#b3202a';
      ctx.fillRect(0, 32, 128, 16);
      ctx.fillRect(48, 0, 16, 80);
    } else {
      ctx.fillStyle = '#e8c15a';
      ctx.fillRect(0, 0, 128, 80);
      ctx.fillStyle = '#2b5c8a';
      ctx.fillRect(0, 0, 128, 27);
      ctx.fillRect(0, 54, 128, 26);
    }
  });
}

// Flagget fra kapittel 1: stemplet DECEASED, med dødsdatoen strøket over.
const deceasedTexture = () =>
  canvasTexture('deceased', 160, 100, (ctx) => {
    ctx.fillStyle = '#fdf4d3';
    ctx.fillRect(0, 0, 160, 100);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c4283a';
    ctx.fillRect(6, 14, 148, 44);
    ctx.fillStyle = '#fdf4d3';
    ctx.fillRect(10, 18, 140, 36);
    ctx.fillStyle = '#c4283a';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('DECEASED', 80, 45, 132);
    ctx.fillStyle = '#2b1f38';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('7 YEARS AGO', 80, 82, 120);
    ctx.fillStyle = '#c4283a';
    ctx.fillRect(14, 73, 132, 5);
  });

const freeTexture = () =>
  canvasTexture('free', 128, 48, (ctx) => {
    ctx.fillStyle = '#8a5a14';
    ctx.fillRect(0, 0, 128, 48);
    ctx.fillStyle = '#ffd34f';
    ctx.fillRect(4, 4, 120, 40);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8a1f3a';
    ctx.font = 'bold 38px monospace';
    ctx.fillText('FREE', 64, 37, 108);
  });
const receiptTexture = () =>
  canvasTexture('receipt', 48, 112, (ctx) => {
    ctx.fillStyle = '#fdf4d3';
    ctx.fillRect(0, 0, 48, 112);
    ctx.fillStyle = '#5a4a6a';
    for (let y = 10; y < 84; y += 9) {
      ctx.fillRect(5, y, 16 + ((y * 7) % 11), 3);
      ctx.fillRect(34, y, 9, 3);
    }
    ctx.fillStyle = '#c4283a';
    ctx.fillRect(5, 92, 38, 4);
    ctx.fillRect(21, 99, 22, 6);
  });
const clockTexture = () =>
  canvasTexture('clock', 96, 96, (ctx) => {
    ctx.fillStyle = '#fdf4d3';
    ctx.fillRect(0, 0, 96, 96);
    ctx.fillStyle = '#4aa8b8';
    ctx.fillRect(0, 48, 96, 48); // fjære over og flo under
    ctx.fillStyle = '#2b1f38';
    for (let i = 0; i < 12; i++) ctx.fillRect(45 + Math.sin(i * 0.5236) * 38, 45 + Math.cos(i * 0.5236) * 38, 6, 6);
  });
const moonTexture = () =>
  canvasTexture('moon', 160, 100, (ctx) => {
    ctx.fillStyle = '#1c2540';
    ctx.fillRect(0, 0, 80, 100);
    ctx.fillStyle = '#4aa8b8';
    ctx.fillRect(80, 0, 80, 100);
    for (const [color, x] of [['#ffe9a8', 80], ['#1c2540', 98]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, 50, 34, 0, Math.PI * 2);
      ctx.fill();
    }
  });
const paidTexture = () =>
  canvasTexture('paid', 160, 100, (ctx) => {
    ctx.fillStyle = '#1f5a63';
    ctx.fillRect(0, 0, 160, 100);
    ctx.fillStyle = '#ffd34f';
    ctx.fillRect(6, 6, 148, 88);
    ctx.fillStyle = '#1f5a63';
    ctx.fillRect(11, 11, 138, 78);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34f';
    ctx.font = 'bold 38px monospace';
    ctx.fillText('PAID', 80, 48, 130);
    ctx.font = 'bold 28px monospace';
    ctx.fillText('IN FULL', 80, 79, 130);
  });

// ---------- delte materialer ----------

const MAT = {
  spar: toon({ color: 0x8a4a2c }),
  dark: toon({ color: 0x6a3428 }),
  crate: toon({ color: 0xc87a3e }),
  iron: toon({ color: 0x33293f }),
  gold: toon({ color: 0xffc23a, emissive: 0x3a1c00 }),
  nest: toon({ color: 0xc87a3e, side: THREE.DoubleSide }),
  rope: new THREE.LineBasicMaterial({ color: 0x2b1f38 }),
  coil: toon({ color: 0xe0b878 }),
  glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc860).multiplyScalar(2.4) }),
  crew: toon({ color: 0xffffff, vertexColors: true }),
  silver: toon({ color: 0xd5dee6, emissive: 0x20262e, side: THREE.DoubleSide }),
  sea: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x35e0c0).multiplyScalar(1.7) }),
};

// En sjømann i kasser, med skjorte i fargen til yrket sitt. Gullhatt når kanonøvelsene er på toppnivå.
function sailor(shirt, golden) {
  const parts = [
    [0x2b3a5a, 0.34, 0.75, 0.4, -0.22, 0.38, 0], [0x2b3a5a, 0.34, 0.75, 0.4, 0.22, 0.38, 0],
    [shirt, 0.92, 0.85, 0.55, 0, 1.17, 0], [shirt, 0.26, 0.8, 0.32, -0.6, 1.18, 0.06], [shirt, 0.26, 0.8, 0.32, 0.6, 1.18, 0.06],
    [0xe0ac84, 0.6, 0.56, 0.56, 0, 1.88, 0], [golden ? 0xffc23a : 0x2b1f38, 1.05, 0.15, 1.05, 0, 2.2, 0], [golden ? 0xffc23a : 0x2b1f38, 0.58, 0.3, 0.58, 0, 2.4, 0],
  ];
  return mergeGeometries(parts.map(([hex, w, h, d, x, y, z]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const c = new THREE.Color(hex);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  }));
}

// `won` er pynten fra historien, se trophies() i src/story.js.
// `gun`, `rig` og `wood` er typen kanoner i bredsiden, seil og skrog.
export function buildShip(kind, color, lv, won = 0, gun = 0, rig = 0, wood = 0, crew = [], gear = [], team = false) {
  const skin = kind === 'p' ? WOODS[wood] : kind; // utseendet på skroget
  const style = STYLE[skin] || STYLE.p;
  const cut = RIGS[rig];
  // I Battle går lagfargen foran treverket og seiltypen. Den er lysere enn ellers, så blått ikke går i ett med havet.
  const paint = team ? new THREE.Color(color).offsetHSL(0, 0.1, 0.13).getHex() : undefined;
  const trim = paint ?? (kind === 'p' ? color : style.trim);
  const st = shipStats(lv, kind);
  F = FORMS[lv[SHIP] || 0];
  // Oppgraderinger på toppnivået gir beslag av gull, hver på sitt sted.
  const best = (key) => UPGRADES.some((up, i) => up.key === key && lv[i] >= up.costs.length);
  const gold = [];
  const upper = Math.min(st.cannons, MAX_GUNS_PER_DECK);
  const lower = st.cannons - upper;
  // Hvert seilnivå gir høyere master og tydelig bredere rær og seil.
  const sailLv = lv[1] || 0;
  const wide = (0.88 + 0.1 * sailLv) * (cut.wide || 1);
  const tall = (0.94 + 0.055 * sailLv) * (cut.tall || 1);
  const masts = F.masts.map((m) => ({
    ...m,
    h: m.h * tall,
    sails: m.sails.map(([y0, y1, wTop, wBot]) => [y0 * tall, y1 * tall, wTop * wide, wBot * wide]),
  }));
  const root = new THREE.Group(); // posisjon og kurs
  root.scale.setScalar(st.size);
  const tilt = new THREE.Group(); // stamp og rull fra bølgene
  root.add(tilt);
  let damage = 0;
  const owned = []; // geometri og materialer som må frigjøres med skipet
  const own = (material) => (owned.push(material), material);
  const add = (geometry, material, cast = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    tilt.add(mesh);
    owned.push(geometry);
    return mesh;
  };

  // ----- skrog, akterspeil, dekk og skott -----
  const hullMat = own(toon({ map: hullTexture(skin, trim, upper, lower, paint), side: THREE.DoubleSide }));
  add(hullGeometry(), hullMat);
  add(
    transomGeometry(),
    own(
      toon({
        map: transomTexture(skin, trim, false, paint),
        emissiveMap: transomTexture(skin, trim, true, paint),
        emissive: 0xffffff,
        emissiveIntensity: 1.6,
        side: THREE.DoubleSide,
      }),
    ),
  );
  const EPS = 1e-4;
  add(
    mergeGeometries([
      deckGeometry(0, Q_END - EPS, DECK.quarter),
      deckGeometry(Q_END + EPS, F_START - EPS, DECK.waist),
      deckGeometry(F_START + EPS, 1, DECK.fore),
    ]),
    own(toon({ map: plankTexture() })),
    false,
  );
  add(
    mergeGeometries([
      bulkheadGeometry(Q_END, DECK.waist(Q_END) - 0.05, DECK.quarter(Q_END)),
      bulkheadGeometry(F_START, DECK.waist(F_START) - 0.05, DECK.fore(F_START)),
    ]),
    own(
      toon({
        map: wallTexture(skin, false),
        emissiveMap: wallTexture(skin, true),
        emissive: 0xffffff,
        emissiveIntensity: 1.4,
        side: THREE.DoubleSide,
      }),
    ),
  );

  // ----- mørkt treverk: ror, hakkebrett, rekkverk, trapper, lukekarm, ratt -----
  const dark = [];
  const sternTop = railY(0);
  const sternZ = zOf(0) + rake(0, 1);
  dark.push(new THREE.BoxGeometry(beam(0) * side(1) * 2 + 0.3, 0.2, 0.32).translate(0, sternTop + 0.08, sternZ));
  // Roret henger i akterstevnen og dreier med svingen.
  const rudder = add(new THREE.BoxGeometry(0.2, 2.6, 1.1).translate(0, 0, -0.5), MAT.dark);
  rudder.position.set(0, 0.1, zOf(0) + 0.12);
  const stairs = 1.75 * Math.min(1, F.beam); // så langt ut fra midten står trappene
  for (const [t, level, dir] of [[Q_END, DECK.quarter, 1], [F_START, DECK.fore, -1]]) {
    // Rekkverk langs kanten av det hevede dekket, med åpning der trappene kommer opp.
    const y = level(t);
    const half = hullX(t, y) - 0.3;
    const z = zOf(t) - dir * 0.08;
    for (let x = -half; x <= half + 0.01; x += half / 5) {
      if (dir === 1 && Math.abs(Math.abs(x) - stairs) < 0.42) continue;
      dark.push(new THREE.BoxGeometry(0.09, 0.7, 0.09).translate(x, y + 0.35, z));
    }
    if (dir === 1) {
      dark.push(new THREE.BoxGeometry((stairs - 0.45) * 2, 0.09, 0.14).translate(0, y + 0.72, z));
      const end = Math.max(0.05, half - stairs - 0.4);
      for (const sx of [-1, 1]) dark.push(new THREE.BoxGeometry(end, 0.09, 0.14).translate(sx * (stairs + 0.42 + end / 2), y + 0.72, z));
    } else {
      dark.push(new THREE.BoxGeometry(half * 2, 0.09, 0.14).translate(0, y + 0.72, z));
    }
  }
  const waist = DECK.waist(Q_END);
  const climb = DECK.quarter(Q_END) - waist;
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      dark.push(new THREE.BoxGeometry(0.8, 0.1, 0.3).translate(sx * stairs, waist + (climb / 7) * (i + 0.9), zOf(Q_END) + 1.6 - i * 0.24));
    }
    for (const dx of [-0.42, 0.42]) {
      dark.push(spar([sx * stairs + dx, waist + 0.1, zOf(Q_END) + 1.75], [sx * stairs + dx, waist + climb, zOf(Q_END) + 0.05], 0.05));
    }
  }
  const hatchZ = 2.0;
  dark.push(new THREE.BoxGeometry(1.9, 0.22, 2.1).translate(0, deckAt(hatchZ) + 0.11, hatchZ));
  dark.push(new THREE.CylinderGeometry(0.34, 0.42, 0.75, 10).translate(0, deckAt(-2.0) + 0.37, -1.9));
  (best('reload') ? gold : dark).push(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 10).translate(0, deckAt(-2.0) + 0.8, -1.9));
  const wheelZ = -6.5;
  const wheelY = deckAt(wheelZ) + 1.0;
  dark.push(new THREE.BoxGeometry(0.3, 1.0, 0.3).translate(0, deckAt(wheelZ) + 0.5, wheelZ - 0.25));
  const spokes = [new THREE.TorusGeometry(0.55, 0.05, 6, 18)];
  for (let i = 0; i < 4; i++) spokes.push(new THREE.BoxGeometry(1.4, 0.06, 0.06).rotateZ((i * Math.PI) / 4));
  const wheel = add(mergeGeometries(spokes), best('repair') ? MAT.gold : MAT.dark);
  wheel.position.set(0, wheelY, wheelZ);
  add(mergeGeometries(dark.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.dark);

  // Rist i luka, tønner og kasser på dekk
  const grid = [];
  for (let i = -3; i <= 3; i++) {
    grid.push(new THREE.BoxGeometry(0.1, 0.05, 1.8).translate(i * 0.24, deckAt(hatchZ) + 0.24, hatchZ));
    grid.push(new THREE.BoxGeometry(1.6, 0.05, 0.1).translate(0, deckAt(hatchZ) + 0.24, hatchZ + i * 0.27));
  }
  grid.push(new THREE.BoxGeometry(0.9, 0.8, 0.9).translate(-1.6, deckAt(0.9) + 0.4, 0.9));
  grid.push(new THREE.BoxGeometry(0.7, 0.6, 0.7).rotateY(0.4).translate(-1.75, deckAt(-0.2) + 0.3, -0.25));
  grid.push(new THREE.BoxGeometry(0.6, 0.5, 0.6).translate(-1.6, deckAt(0.9) + 1.05, 0.95));
  for (const [x, z] of [[1.7, 3.1], [1.15, 3.55], [1.8, 3.95]]) {
    grid.push(new THREE.CylinderGeometry(0.36, 0.36, 0.85, 10).translate(x * Math.min(1, F.beam), deckAt(z) + 0.43, z));
  }
  add(mergeGeometries(grid), MAT.crate);

  // ----- master, rær og rigg -----
  const spars = [];
  const ropes = [];
  const rope = (a, b) => ropes.push(...a, ...b);
  // Hvert seil heises for seg: `set` er hvor langt det er oppe, og `step` hvilket seiltrinn det hører til.
  const sails = [];
  const hoist = (mesh, step, place) => sails.push({ mesh, step, place, set: 0, wait: 0, up: null, order: sails.filter((o) => o.step === step).length });
  const hoistSquare = (mesh, step, h) => {
    const top = mesh.position.y + h / 2;
    // Seilet slippes ned fra råa, og ligger rullet sammen under den når det er beslått.
    hoist(mesh, step, (k, fill) => {
      mesh.scale.set(1, Math.max(0.09, k), fill * (0.35 + 0.65 * k));
      mesh.position.y = top - (h * mesh.scale.y) / 2;
    });
  };
  // Alt som sitter på en mast og dreier med vinden: rær, seil og brasene ned til rekka.
  const turning = [];
  const braces = [];
  // Piratenes seil har spillerens farge, mørknet mot lilla.
  const dye = team ? new THREE.Color(paint) : new THREE.Color(color).lerp(new THREE.Color(0x2b1f48), 0.38);
  const cloth = style.sail ?? (cut.cloth && !team ? cut.cloth(dye) : dye).getHex();
  const plain = own(sailMaterial(sailTexture(cloth)));
  const marked = kind === 'm' ? plain : own(sailMaterial(sailTexture(cloth, kind)));
  const main = hasTrophy(won, 4) ? own(sailMaterial(sailTexture(cloth, kind, true))) : marked; // storseilet
  const heads = []; // mastetopper, til stag og flagg
  const nests = []; // utkikkstønner
  masts.forEach((m) => {
    const base = deckAt(m.z);
    const top = base + m.h;
    const fighting = base + m.h * 0.5;
    spars.push(spar([0, base - 0.2, m.z], [0, base + m.h * 0.56, m.z], 0.27, 0.2, 10));
    spars.push(spar([0, base + m.h * 0.46, m.z + 0.2], [0, top, m.z + 0.2], 0.17, 0.07, 8));
    spars.push(new THREE.CylinderGeometry(0.78, 0.62, 0.14, 12).translate(0, fighting, m.z + 0.1)); // mers
    nests.push(new THREE.CylinderGeometry(1.08, 0.74, 0.85, 9, 1, true).translate(0, fighting + 0.42, m.z + 0.1));
    nests.push(new THREE.TorusGeometry(1.08, 0.09, 4, 9).rotateX(Math.PI / 2).translate(0, fighting + 0.86, m.z + 0.1));
    heads.push([0, top, m.z + 0.2]);
    const pivot = new THREE.Group();
    pivot.position.z = m.z + 0.2;
    tilt.add(pivot);
    turning.push(pivot);
    const yards = [];
    if (cut.lateen && !m.mizzen) {
      // Latinerseil: én stor trekant på en skrå rå langs skipet, som svinger ut til le som mesanen.
      const foot = [0, base + 2.2, 3.1 * wide];
      const peak = [0, top - 0.2, -2.6 * wide];
      const long = Math.hypot(peak[1] - foot[1], peak[2] - foot[2]);
      const slant = new THREE.Group();
      slant.position.set(...foot);
      slant.rotation.x = Math.atan2(peak[2] - foot[2], peak[1] - foot[1]);
      // Skjøtehjørnet ligger rett bak masten, regnet om til råas eget koordinatsystem.
      const clew = new THREE.Vector3(0, 0.3, -3.4 * wide - foot[2]).applyAxisAngle(new THREE.Vector3(1, 0, 0), -slant.rotation.x);
      const mesh = add(triSail([0, 0.2, 0], [0, long, 0], [0, clew.y, clew.z], 0.9 * wide), m.main ? main : plain);
      slant.add(add(spar([0, -0.7, 0], [0, long + 0.5, 0], 0.13, 0.07, 6), MAT.spar), mesh);
      pivot.add(slant);
      hoist(mesh, m.main && masts.length > 1 ? 2 : 1, (k, fill) => mesh.scale.set(fill * k, 1, Math.max(0.06, k)));
    }
    m.sails.forEach(([y0, y1, wTop, wBot], i) => {
      if (cut.lateen) return;
      const zs = m.z + 0.42;
      yards.push(spar([-wTop / 2 - 0.45, base + y1, 0.14], [wTop / 2 + 0.45, base + y1, 0.14], 0.085, 0.085, 6));
      const mesh = add(squareSail(wTop, wBot, y1 - y0 - 0.15, (1.7 - i * 0.25) * wide), m.main && i === 0 ? main : (m.main && i < 2) || m.mizzen ? marked : plain);
      mesh.position.set(0, base + (y0 + y1) / 2 - 0.08, zs - m.z - 0.2);
      pivot.add(mesh);
      hoistSquare(mesh, i === 1 || m.mizzen ? 1 : 2, y1 - y0 - 0.15);
      // Braser fra rånokkene ned mot rekka
      for (const sx of [-1, 1]) {
        const zr = m.z - 2.4;
        braces.push({ pivot, x: sx * (wTop / 2 + 0.4), y: base + y1, to: [sx * hullX(tOf(zr), railY(tOf(zr))), railY(tOf(zr)), zr] });
      }
    });
    if (yards.length) pivot.add(add(mergeGeometries(yards), MAT.spar));
    if (best('sails')) {
      // Knopper på rånokkene, og en ring under merset.
      gold.push(new THREE.CylinderGeometry(0.66, 0.5, 0.3, 12).translate(0, fighting - 0.2, m.z + 0.1));
      if (yards.length) {
        const knobs = m.sails.flatMap(([, y1, wTop]) => [-1, 1].map((sx) => new THREE.SphereGeometry(0.24, 8, 6).translate(sx * (wTop / 2 + 0.5), base + y1, 0.14)));
        pivot.add(add(mergeGeometries(knobs), MAT.gold));
      }
    }
    // Vant med vevlinger opp til merset, og bardun fra toppen
    for (const sx of [-1, 1]) {
      const foot = [-1.7, -1.15, -0.6, -0.05].map((dz) => {
        const t = tOf(m.z + dz);
        return [sx * (hullX(t, railY(t)) + 0.05), railY(t) + 0.05, m.z + dz];
      });
      const head = [sx * 0.55, fighting, m.z + 0.1];
      for (const f of foot) rope(f, head);
      for (let k = 1; k <= 6; k++) {
        const a = foot[0].map((v, n) => lerp(v, head[n], k / 7.5));
        const b = foot[3].map((v, n) => lerp(v, head[n], k / 7.5));
        rope(a, b);
      }
      const tb = tOf(m.z - 2.9);
      rope([0, top - 0.6, m.z + 0.2], [sx * hullX(tb, railY(tb)), railY(tb), m.z - 2.9]);
      rope([sx * 0.7, fighting, m.z + 0.1], [0, top - 1.2, m.z + 0.2]);
    }
  });

  // Baugspryd med klyverbom
  const sprit0 = [0, DECK.fore(0.9) + 0.25, zOf(0.9)];
  const sprit1 = [0, 6.4, 13.2];
  const onSprit = (z) => lerp(sprit0[1], sprit1[1], (z - sprit0[2]) / (sprit1[2] - sprit0[2]));
  spars.push(spar(sprit0, sprit1, 0.2, 0.08, 8));
  // Kutteren har bare én mast, som da er både den fremste, den største og den akterste.
  const mainAt = masts.findIndex((m) => m.main);
  const [foreHead, mainHead, mizzenHead] = [heads[0], heads[mainAt], heads.at(-1)];
  const foreZ = masts[0].z;
  const foreTopY = deckAt(foreZ) + masts[0].h * 0.5;
  rope(foreHead, sprit1);
  rope([0, foreTopY, foreZ + 0.1], [0, onSprit(10.8), 10.8]);
  masts.slice(1).forEach((m, i) => rope(heads[i + 1], [0, deckAt(masts[i].z) + masts[i].h * 0.5, masts[i].z + 0.1]));
  rope(sprit1, [0, 0.9, zOf(0.97)]); // vaterstag

  // Mesan: gaffelseil bak den akterste masten
  const gaffed = !(cut.lateen && masts.length === 1); // et latinerseil tar plassen på kutteren
  const mz = masts.at(-1).z;
  const mBase = deckAt(mz);
  const boom0 = [0, mBase + F.spanker.low, mz - 0.3];
  const boom1 = [0, mBase + F.spanker.low + 0.3, mz - F.spanker.boom * wide];
  const gaff0 = [0, mBase + F.spanker.high * tall, mz - 0.3];
  const gaff1 = [0, mBase + F.spanker.peak * tall, mz - F.spanker.gaff * wide];
  // Bommen svinger ut til le side og slår over når vinden kommer fra den andre kanten.
  const aft = new THREE.Group();
  aft.position.set(...boom0);
  tilt.add(aft);
  const fromBoom = (p) => p.map((v, i) => v - boom0[i]);
  if (gaffed) aft.add(add(mergeGeometries([spar([0, 0, 0], fromBoom(boom1), 0.1, 0.07, 6), spar(fromBoom(gaff0), fromBoom(gaff1), 0.09, 0.06, 6)]), MAT.spar));
  if (gaffed) {
    const spanker = add(quadSail(boom0, boom1, gaff0, gaff1, 0.5).translate(-boom0[0], -boom0[1], -boom0[2]), masts.length === 1 ? marked : plain);
    aft.add(spanker);
    hoist(spanker, 1, (k) => spanker.scale.set(k, 1, Math.max(0.05, k))); // trekkes ut fra masten
  }
  // Blindseil på en rå under baugsprydet
  if (F.blind) {
    const w = 4.6 * wide;
    const blindY = onSprit(10.2) - 0.15;
    spars.push(spar([-w / 2 - 0.3, blindY, 10.2], [w / 2 + 0.3, blindY, 10.2], 0.08, 0.08, 6));
    const blind = add(squareSail(w, w * 0.9, 2.3, 0.9), plain);
    blind.position.set(0, blindY - 1.2, 10.3);
    hoistSquare(blind, 2, 2.3);
    for (const sx of [-1, 1]) rope([sx * (w / 2 + 0.3), blindY, 10.2], [0, DECK.fore(0.9) + 0.6, zOf(0.9)]);
  }
  add(mergeGeometries(spars.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.spar);
  add(mergeGeometries(nests.map((g) => g.toNonIndexed())), MAT.nest);

  // Forseilene heises oppover staget fra baugsprydet.
  const jib = (foot, head, clew, belly, step) => {
    const mesh = add(triSail(foot, head, clew, belly).translate(-foot[0], -foot[1], -foot[2]), plain);
    mesh.position.set(...foot);
    hoist(mesh, step, (k) => mesh.scale.setScalar(Math.max(0.04, k)));
  };
  jib([0, onSprit(12.9), 12.9], [0, foreHead[1] - 1.2, foreHead[2] + 0.15], [0.3, 4.3, lerp(foreZ, 12.9, 0.35)], 0.7, 1);
  jib([0, onSprit(10.6), 10.6], [0, foreTopY + 0.6, foreZ + 0.35], [0.3, 4.0, lerp(foreZ, 10.6, 0.24)], 0.6, 2);

  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ropes, 3));
  tilt.add(new THREE.LineSegments(ropeGeo, MAT.rope));
  owned.push(ropeGeo);
  // Tauene som følger rærne og bommen, regnes ut på nytt når de dreier.
  const loose = new THREE.BufferGeometry();
  const loosePos = new THREE.Float32BufferAttribute(new Float32Array((braces.length + 2) * 6), 3);
  loose.setAttribute('position', loosePos);
  const looseLines = new THREE.LineSegments(loose, MAT.rope);
  looseLines.frustumCulled = false;
  tilt.add(looseLines);
  owned.push(loose);
  const placeLoose = () => {
    let n = 0;
    const line = (a, b) => {
      loosePos.setXYZ(n++, ...a);
      loosePos.setXYZ(n++, ...b);
    };
    for (const b of braces) {
      const r = b.pivot.rotation.y;
      line([b.x * Math.cos(r), b.y, b.pivot.position.z - b.x * Math.sin(r)], b.to);
    }
    const swung = (p) => {
      const [, y, z] = fromBoom(p);
      const r = aft.rotation.y;
      return [z * Math.sin(r), boom0[1] + y, boom0[2] + z * Math.cos(r)];
    };
    if (gaffed) {
      line(swung(gaff1), mizzenHead);
      line(swung(boom1), [0, sternTop + 0.2, sternZ]);
    }
    loosePos.needsUpdate = true;
  };

  // ----- forgylling og lys: gallionsfigur, akterlanterner -----
  gold.push(new THREE.SphereGeometry(0.2, 8, 6).scale(0.8, 1.5, 1.1).translate(0, railY(1) - 0.75, zOf(1) + rake(1, 0.8) + 0.12));
  const glow = [];
  for (const [x, k] of [[-1.35, 1.1], [0, 1.9], [1.35, 1.1]]) {
    const put = (g, y) => g.scale(k, k, k).translate(x * F.beam, sternTop + y * k, sternZ - 0.1);
    gold.push(put(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 5), 0.36));
    gold.push(put(new THREE.ConeGeometry(0.27, 0.26, 6), 1.13));
    glow.push(put(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 6), 0.82));
  }
  // Karnapper med vinduer på hver side av akterkastellet, der det er høyt nok
  const bays = [];
  for (const sx of F.castle > 2 ? [-1, 1] : []) {
    const z = -6.3;
    const x = sx * (hullX(tOf(z), 3) + 0.12);
    bays.push(new THREE.BoxGeometry(0.75, 1.1, 1.9).translate(x, 3, z));
    bays.push(new THREE.CylinderGeometry(0.1, 0.55, 0.6, 4).rotateY(Math.PI / 4).scale(1, 1, 2.1).translate(x, 3.85, z));
    bays.push(new THREE.CylinderGeometry(0.5, 0.1, 0.6, 4).rotateY(Math.PI / 4).scale(0.9, 1, 2.2).translate(x, 2.15, z));
    for (const dz of [-0.6, 0, 0.6]) glow.push(new THREE.BoxGeometry(0.06, 0.62, 0.38).translate(x + sx * 0.38, 3.05, z + dz));
  }
  if (bays.length) add(mergeGeometries(bays.map((g) => g.toNonIndexed())), MAT.crate);
  for (const h of heads) gold.push(new THREE.SphereGeometry(0.17, 8, 6).translate(h[0], h[1] + 0.1, h[2])); // masteknapper
  if (st.cls) {
    // Større skuter har forgylt list rundt hekken og en skikkelig gallionsfigur under baugsprydet.
    gold.push(new THREE.BoxGeometry(beam(0) * side(1) * 2 + 0.36, 0.14, 0.4).translate(0, sternTop - 0.32, sternZ + 0.02));
    gold.push(spar([0, railY(1) - 1.1, zOf(1) + rake(1, 0.7)], [0, railY(1) - 0.35, zOf(1) + rake(1, 0.8) + 1.0], 0.26, 0.12, 8));
    gold.push(new THREE.SphereGeometry(0.24, 8, 6).translate(0, railY(1) - 0.2, zOf(1) + rake(1, 0.8) + 1.15));
  }
  if (F.castle > 2 && st.cls > 1) {
    for (const sx of [-1, 1]) {
      const t = 0.06;
      gold.push(new THREE.BoxGeometry(0.1, 0.14, 2.6).translate(sx * (hullX(t, railY(t)) + 0.04), railY(t) - 0.3, zOf(t) + 0.9));
    }
  }
  add(mergeGeometries(glow.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.glow, false);

  // Lasten på gulltransporten: hauger av gull midtskips og på akterdekket.
  if (kind === 'g') {
    const pile = [];
    for (const [x, z, r] of [[1.1, 1.2, 1], [-1.2, 2.2, 1.1], [0.9, -1.9, 0.9], [-1, -1.4, 0.8], [1, -6.6, 0.8], [-1, -7, 0.7], [0, 3.1, 0.9]]) {
      pile.push(new THREE.ConeGeometry(r, r * 1.1, 7).translate(x, deckAt(z) + r * 0.5, z));
      pile.push(new THREE.IcosahedronGeometry(r * 0.3, 0).translate(x + r * 0.7, deckAt(z) + r * 0.25, z + 0.3));
    }
    add(mergeGeometries(pile.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.gold);
  }

  // ----- kanoner: løp ut gjennom portene, lavett på dekk -----
  const guns = [];
  // Lengde og tykkelse på løpene: feltslangen er lang og slank, karronaden kort og tykk, svingkanonen liten.
  const [long, thick] = [[1, 1], [1.7, 0.85], [0.75, 1.7], [0.7, 0.55], [1, 1]][gun];
  for (const sx of [1, -1]) {
    if (st.lob) {
      // Mortere: korte, vide løp som peker mot himmelen fra dekket.
      for (let i = 0; i < st.shots; i++) {
        const z = gunOffset(i, st.shots) * (st.shots > 1 ? 1.15 : 1);
        const y = deckAt(z);
        const x = 1.25 * Math.min(1.1, F.beam);
        guns.push(new THREE.BoxGeometry(1.3, 0.35, 1.2).translate(sx * x, y + 0.18, z));
        guns.push(spar([sx * (x - 0.1), y + 0.3, z], [sx * (x + 0.45), y + 1.45, z], 0.42, 0.52, 9));
        if (best('power')) gold.push(spar([sx * (x + 0.34), y + 1.22, z], [sx * (x + 0.44), y + 1.43, z], 0.57, 0.59, 9));
        if (best('range')) gold.push(spar([sx * (x + 0.1), y + 0.72, z], [sx * (x + 0.18), y + 0.88, z], 0.52, 0.53, 9));
      }
      continue;
    }
    for (let i = 0; i < upper; i++) {
      const z = cannonOffset(i, upper);
      const x = hullX(tOf(z), 1.6);
      const end = x + 0.6 * long;
      guns.push(spar([sx * (x - 0.85), 1.6, z], [sx * end, 1.6, z], 0.24 * thick, 0.16 * thick, 8));
      const ring = (list, r, w, at, y) => list.push(new THREE.CylinderGeometry(r * thick, r * thick, w, 8).rotateZ(Math.PI / 2).translate(sx * at, y, z));
      ring(best('power') ? gold : guns, best('power') ? 0.27 : 0.2, best('power') ? 0.2 : 0.1, end - 0.02, 1.6);
      if (best('range')) ring(gold, 0.28, 0.14, x + 0.12, 1.6);
      if (best('cannons')) gold.push(new THREE.BoxGeometry(0.1, 0.12, 1.1).translate(sx * (x + 0.05), 2.06, z));
      guns.push(new THREE.BoxGeometry(0.9, 0.36, 0.62).translate(sx * (x - 0.95), 1.36, z));
    }
    for (let i = 0; i < lower; i++) {
      const z = cannonOffset(i, lower);
      const x = hullX(tOf(z), 0.74);
      guns.push(spar([sx * (x - 0.6), 0.74, z], [sx * (x + 0.55 * long), 0.74, z], 0.22 * thick, 0.15 * thick, 8));
    }
  }
  // Jaktkanoner: side om side på bakken forut, og én over hekken.
  for (let i = 0; i < st.bow; i++) {
    const x = (i - (st.bow - 1) / 2) * 1.4;
    guns.push(spar([x, deckAt(5.4) + 0.55, 5.2], [x, deckAt(5.4) + 0.7, 7.3], 0.26, 0.18, 8));
    guns.push(new THREE.BoxGeometry(0.62, 0.36, 0.9).translate(x, deckAt(5.4) + 0.3, 5.3));
  }
  for (let i = 0; i < st.stern; i++) {
    guns.push(spar([0, deckAt(-6.2) + 0.55, -6.0], [0, deckAt(-6.2) + 0.7, -8.3], 0.26, 0.18, 8));
    guns.push(new THREE.BoxGeometry(0.62, 0.36, 0.9).translate(0, deckAt(-6.2) + 0.3, -6.1));
  }
  // Utstyret som er rigget: harpunen i baugen, røykpottene akterut, og entrehakene på kveil langs rekka.
  const has = (key) => rigged(gear, lv[SHIP] || 0, key);
  if (has('harpoon')) {
    const [x, y] = [st.bow === 1 ? 1.15 : 0, deckAt(5.4) + (st.bow === 2 ? 1.35 : 1)];
    guns.push(spar([x, deckAt(5.4), 5.4], [x, y, 5.4], 0.2, 0.16, 6), spar([x - 1.1, y + 0.1, 5.9], [x + 1.1, y + 0.1, 5.9], 0.12, 0.12, 5));
    guns.push(spar([x, y, 4.6], [x, y + 0.35, 8], 0.13, 0.1, 6));
    add(new THREE.ConeGeometry(0.34, 1.1, 4).rotateX(Math.PI / 2).translate(x, y + 0.4, 8.4), MAT.silver);
  }
  if (has('smoke')) {
    for (const x of [-1, 0, 1]) guns.push(new THREE.CylinderGeometry(0.42, 0.3, 0.7, 8).translate(x * 1.05 * F.beam, deckAt(-6.4) + 0.45, -6.5));
  }
  if (has('hooks')) {
    const coils = [];
    for (const side of [-1, 1]) {
      for (const z of [-0.9, 1.9]) {
        coils.push(new THREE.TorusGeometry(0.42, 0.14, 5, 10).rotateY(Math.PI / 2).translate(side * 1.75 * F.beam, deckAt(z) + 0.85, z));
        guns.push(spar([side * 1.75 * F.beam, deckAt(z) + 0.4, z + 0.5], [side * 1.75 * F.beam, deckAt(z) + 1.7, z + 0.5], 0.07, 0.07, 5));
        guns.push(new THREE.TorusGeometry(0.28, 0.08, 4, 8, Math.PI).rotateZ(Math.PI).translate(side * 1.75 * F.beam, deckAt(z) + 1.75, z + 0.5));
      }
    }
    add(mergeGeometries(coils), MAT.coil);
  }
  add(mergeGeometries(guns.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.iron);

  add(mergeGeometries(gold.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.gold);

  // ----- mannskapet på vakt: hver har sin plass på dekk, og utkikken står i storemasta -----
  const lookout = masts.find((m) => m.main);
  const POSTS = {
    gunner: [-1.25 * F.beam, 3.4], carpenter: [1.25 * F.beam, 0.9], navigator: [0, wheelZ - 0.75], master: [1.2 * F.beam, -5.7],
    lookout: [0, lookout.z + 0.1, deckAt(lookout.z) + lookout.h * 0.5 + 0.07],
  };
  const hands = onDuty(crew, lv[SHIP] || 0).map((k) => {
    const { key, color: shirt } = CREW[k];
    const [x, z, y = deckAt(z)] = POSTS[key];
    const mesh = add(sailor(shirt, best('reload')), MAT.crew);
    mesh.position.set(x, y, z);
    mesh.userData.y = y;
    return mesh;
  });

  // ----- rambukk fra stevnen: vokser med skroget og får mer beslag for hvert skrognivå -----
  if (st.ramLv > 0) {
    const hullLv = lv[0] || 0;
    const ram = [];
    const stem = (h) => [0, lerp(keelY(1), railY(1), h), zOf(1) + rake(1, h)];
    const len = 1.2 + 0.2 * st.ramLv + (st.gilded ? 1.6 : 0);
    const r0 = 0.5 + 0.02 * st.ramLv;
    const root = [0, 1.55, zOf(1) - 0.5];
    const tip = [0, 1.15, zOf(1) + len];
    const along = (k) => root.map((v, i) => lerp(v, tip[i], k));
    ram.push(spar(root, tip, r0, 0.05, 8));
    // Ringer rundt roten: én til for hvert nivå.
    const rings = Math.max(1, Math.min(hullLv, 4));
    for (let i = 0; i < rings; i++) {
      const k = (0.75 + i * 0.55) / (len + 0.5);
      if (k > 0.75) break;
      const [, y, z] = along(k);
      ram.push(new THREE.TorusGeometry(lerp(r0, 0.05, k) + 0.05, 0.08, 5, 10).translate(0, y, z));
    }
    // Nivå 2: beslag oppover stevnen.
    if (hullLv >= 2) ram.push(spar(stem(0.02), stem(0.85), 0.16, 0.11, 6));
    // Nivå 3: spydblad ytterst. Nivå 4: bladet står i kors, og to horn stikker ut fra baugen.
    const blade = (wx, wy) => {
      const l = 1.2 + len * 0.4;
      return new THREE.ConeGeometry(1, l, 4).rotateX(Math.PI / 2).scale(wx, wy, 1).translate(0, tip[1] + 0.03, tip[2] + 0.35 - l / 2);
    };
    if (hullLv >= 3) ram.push(blade(0.55 + 0.1 * hullLv, 0.1));
    if (hullLv >= 4) {
      ram.push(blade(0.1, 0.4 + 0.05 * hullLv));
      for (const sx of [-1, 1]) ram.push(spar([sx * 0.3, 1.7, zOf(1) - 0.4], [sx * (1.2 + 0.12 * hullLv), 1.9, zOf(1) + 1.5], 0.15, 0.03, 6));
    }
    // Siste nivå: alt er forgylt, med knopper langs stevnbeslaget.
    if (st.gilded) {
      for (const h of [0.3, 0.5, 0.7]) ram.push(new THREE.SphereGeometry(0.22, 8, 6).translate(...stem(h)).translate(0, 0, 0.08));
    }
    add(mergeGeometries(ram.map((g) => (g.index ? g.toNonIndexed() : g))), st.gilded ? MAT.gold : MAT.iron);
  }

  // ----- flagg: i stortoppen og på flaggstang akter, vimpel på fortoppen -----
  // Duken bølger i skyggeprogrammet: `cloths` er verdiene det trenger, og `wave` under setter dem.
  const cloths = [];
  const waving = (params, len) => {
    const m = own(toon({ ...params, side: THREE.DoubleSide }));
    const u = { uFlap: { value: 0 }, uWind: { value: 1 }, uLen: { value: len } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', CLOTH_FUNC)
        .replace('#include <beginnormal_vertex>', CLOTH_NORMAL)
        .replace('#include <begin_vertex>', CLOTH_VERTEX);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFold;')
        .replace('#include <map_fragment>', CLOTH_SHADE);
    };
    cloths.push(u);
    return m;
  };
  const flagGeo = (w, h, segs) => new THREE.PlaneGeometry(w, h, segs, 3).translate(w / 2, 0, 0);
  const flagMap = flagTexture(kind, paint && css(paint));
  const flag = add(flagGeo(2.8, 1.75, 16), waving({ map: flagMap }, 2.8), false);
  flag.position.set(0, mainHead[1] - 0.95, mainHead[2]);
  const staffTop = [0, sternTop + 3.6, sternZ - 0.9];
  add(spar([0, sternTop, sternZ - 0.05], staffTop, 0.06, 0.04, 6), MAT.spar);
  const ensign = add(flagGeo(2.6, 1.6, 16), waving({ map: flagMap }, 2.6), false);
  ensign.position.set(0, staffTop[1] - 0.9, staffTop[2] + 0.2);
  // Lange bånd som smalner av mot spissen.
  const pennantGeo = flagGeo(6.4, 0.8, 28);
  const pp = pennantGeo.attributes.position;
  for (let i = 0; i < pp.count; i++) pp.setY(i, pp.getY(i) * (1 - (pp.getX(i) / 6.4) * 0.8));
  const pennant = add(pennantGeo, waving({ color: trim }, 6.4), false);
  pennant.position.set(0, foreHead[1] - 0.4, foreHead[2]);
  const pennant2 = add(pennantGeo, waving({ color: trim }, 6.4), false);
  pennant2.position.set(0, mizzenHead[1] - 0.4, mizzenHead[2]);

  // ----- pynt fra historien -----
  const flags = [flag, ensign, pennant, pennant2];
  if (hasTrophy(won, 0)) {
    // Flagget med dødsstempelet, under gaffelen.
    const stamped = add(flagGeo(4, 2.5, 16), waving({ map: deceasedTexture() }, 4), false);
    if (gaffed) stamped.position.set(0, gaff1[1] + 0.9, gaff1[2] - 0.1);
    else stamped.position.set(0, staffTop[1] + 1.2, staffTop[2]);
    flags.push(stamped);
  }
  if (hasTrophy(won, 1)) {
    // Bettys hammer, spikret utenpå baugen på styrbord side, med hodet over rekka.
    const t = 0.88;
    const g = [new THREE.CylinderGeometry(0.15, 0.19, 3.4, 7), new THREE.BoxGeometry(0.9, 0.9, 1.9).translate(0, 1.7, 0), new THREE.CylinderGeometry(0.58, 0.58, 0.25, 8).rotateX(Math.PI / 2).translate(0, 1.7, 1.05)];
    add(mergeGeometries(g.map((o) => o.toNonIndexed().rotateX(-0.25).translate(-hullX(t, railY(t)) - 0.1, railY(t) + 0.1, zOf(t) + 0.5))), MAT.gold);
  }
  if (hasTrophy(won, 2)) {
    // Gallionsfiguren får et ansikt under baugsprydet, foran blindeseilet, med halv maske og hull til øyet.
    const z = 11.9;
    const y = onSprit(z) - 1.35;
    add(new THREE.SphereGeometry(0.8, 10, 10).scale(0.85, 1.3, 0.75).translate(0, y, z), MAT.gold);
    add(new THREE.SphereGeometry(0.95, 10, 10, Math.PI / 2, Math.PI / 2).scale(0.85, 1.3, 0.75).translate(0, y, z), MAT.silver);
    add(mergeGeometries([-1, 1].map((sx) => new THREE.SphereGeometry(0.2, 7, 5).scale(1.3, 0.8, 0.6).translate(sx * 0.34, y + 0.25, z + 0.58 + (sx > 0 ? 0.06 : 0)))), MAT.iron);
  }
  const drips = [];
  if (hasTrophy(won, 3)) {
    // Akterlanterna med Havets segl. Den drypper oppover.
    const y = sternTop + 2.1;
    const z = sternZ - 1.1;
    const brass = [
      spar([0, sternTop - 0.3, sternZ], [0, y - 0.75, z], 0.12, 0.1, 6),
      new THREE.CylinderGeometry(0.95, 0.7, 0.25, 8).translate(0, y - 0.7, z),
      new THREE.ConeGeometry(1.05, 0.7, 8).translate(0, y + 1.05, z),
      new THREE.TorusGeometry(0.42, 0.09, 5, 12).translate(0, y, z - 0.85), // seglet
      new THREE.BoxGeometry(0.12, 0.95, 0.12).translate(0, y, z - 0.85),
    ];
    add(mergeGeometries(brass.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.gold);
    add(new THREE.CylinderGeometry(0.8, 0.62, 1.35, 8).translate(0, y, z), MAT.sea, false);
    for (let i = 0; i < 6; i++) {
      const d = add(new THREE.SphereGeometry(0.24, 6, 5).scale(1, 1.5, 1), MAT.sea, false);
      d.position.set(Math.cos(i * 2.4) * 0.8, 0, z + Math.sin(i * 2.4) * 0.8);
      d.userData.y = y + 0.6;
      drips.push(d);
    }
  }

  if (hasTrophy(won, 5)) {
    // Fyrlykta på toppen av stormasten.
    const [, y, z] = mainHead;
    const frame = [new THREE.CylinderGeometry(0.62, 0.5, 0.2, 8).translate(0, y + 0.1, z), new THREE.ConeGeometry(0.72, 0.6, 8).translate(0, y + 1.4, z)];
    for (let i = 0; i < 4; i++) frame.push(new THREE.BoxGeometry(0.1, 0.95, 0.1).translate(Math.cos((i * Math.PI) / 2) * 0.52, y + 0.65, z + Math.sin((i * Math.PI) / 2) * 0.52));
    add(mergeGeometries(frame.map((g) => g.toNonIndexed())), MAT.gold);
    add(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 8).translate(0, y + 0.65, z), MAT.glow, false);
  }
  if (hasTrophy(won, 6)) {
    // Hush sin hammer, på babord side av baugen, rett overfor Bettys.
    const t = 0.88;
    const g = [new THREE.CylinderGeometry(0.15, 0.19, 3.4, 7), new THREE.BoxGeometry(0.9, 0.9, 1.9).translate(0, 1.7, 0), new THREE.CylinderGeometry(0.58, 0.58, 0.25, 8).rotateX(Math.PI / 2).translate(0, 1.7, 1.05)];
    add(mergeGeometries(g.map((o) => o.toNonIndexed().rotateX(-0.25).translate(hullX(t, railY(t)) + 0.1, railY(t) + 0.1, zOf(t) + 0.5))), MAT.silver);
  }
  if (hasTrophy(won, 7)) {
    // Flaskene med halve sjømenn, på rad utenpå rekka midtskips.
    const glass = [];
    const corks = [];
    for (let i = 0; i < 7; i++) {
      const t = 0.36 + i * 0.065;
      for (const sx of [-1, 1]) {
        const [x, y, z] = [sx * (hullX(t, railY(t)) + 0.16), railY(t) + 0.12, zOf(t)];
        glass.push(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 6).translate(x, y, z), new THREE.CylinderGeometry(0.07, 0.15, 0.22, 6).translate(x, y + 0.36, z));
        corks.push(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 5).translate(x, y + 0.53, z));
      }
    }
    add(mergeGeometries(glass), MAT.sea, false);
    add(mergeGeometries(corks), MAT.crate, false);
  }
  if (hasTrophy(won, 8)) {
    // Flagget som sier at regningen er betalt, øverst på formasten.
    const paid = add(flagGeo(3.6, 2.25, 16), waving({ map: paidTexture() }, 3.6), false);
    paid.position.set(0, foreHead[1] - 1.9, foreHead[2]);
    flags.push(paid);
  }

  // Pynten fra bok to.
  const merged = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
  let dinghy = null;
  let towline = null;
  if (hasTrophy(won, 9)) {
    // Den veldig lille båten på slep. Den følger bølgene der den ligger, ikke rullingen til skuta.
    dinghy = new THREE.Group();
    const bowl = new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.05, 0.95, 2);
    const parts = [
      [bowl, MAT.nest],
      [merged([new THREE.TorusGeometry(1, 0.1, 5, 16).rotateX(Math.PI / 2).scale(1.05, 1, 2), new THREE.BoxGeometry(1.8, 0.12, 0.5).translate(0, -0.2, -0.3)]), MAT.dark],
      [new THREE.CircleGeometry(0.93, 14).rotateX(-Math.PI / 2).scale(1.05, 1, 2).translate(0, -0.3, 0), MAT.nest], // dørken holder bølgene ute
      [merged([new THREE.ConeGeometry(1.15, 0.55, 8).translate(0, 2.1, -0.5)]), MAT.silver],
      [merged([new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5).translate(0, 0.95, -0.5)]), MAT.iron],
    ];
    for (const [g, m] of parts) dinghy.add(add(g, m));
    dinghy.position.set(0, 0.9, sternZ - 8.5);
    root.add(dinghy);
    towline = add(spar([0, 0, 0], [0, 2.55 - sternTop, -6.6], 0.05, 0.05, 4), MAT.coil, false);
    towline.position.set(0, sternTop - 1.6, sternZ);
  }
  if (hasTrophy(won, 10)) {
    // Gullskiltet, på begge sider av akterdekket.
    const t = 0.2;
    const y = railY(t) - 0.75;
    const face = own(toon({ map: freeTexture() }));
    const x = Math.max(...[-0.05, 0, 0.05].flatMap((d) => [hullX(t + d, y - 0.65), hullX(t + d, y + 0.65)])) + 0.12;
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.14, 1.25, 3.3).translate(sx * x, y, zOf(t)), face);
  }
  if (hasTrophy(won, 11)) {
    // Kvitteringen, spikret foran på stormasten.
    const [, , z] = mainHead;
    const y = DECK.waist(0.5) + 2.5;
    add(new THREE.PlaneGeometry(1.15, 2.7).translate(0, y, z + 0.62), own(toon({ map: receiptTexture(), side: THREE.DoubleSide })), false);
    add(new THREE.SphereGeometry(0.11, 6, 5).translate(0, y + 1.2, z + 0.66), MAT.iron, false);
  }
  let needle = null;
  if (hasTrophy(won, 12)) {
    // Kompasset på bakken. Nåla peker alltid feil vei.
    const t = 0.83;
    const [y, z] = [DECK.fore(t), zOf(t)];
    add(merged([new THREE.CylinderGeometry(0.28, 0.4, 1, 8).translate(0, y + 0.5, z), new THREE.CylinderGeometry(0.95, 0.7, 0.35, 12).translate(0, y + 1.15, z)]), MAT.gold);
    add(new THREE.CylinderGeometry(0.78, 0.78, 0.06, 12).translate(0, y + 1.34, z), MAT.silver, false);
    needle = add(merged([new THREE.ConeGeometry(0.2, 0.75, 4).rotateX(Math.PI / 2).translate(0, 0, 0.35), new THREE.ConeGeometry(0.2, 0.4, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.2)]), own(toon({ color: 0xc4283a })), false);
    needle.position.set(0, y + 1.5, z);
  }
  const clock = [];
  if (hasTrophy(won, 13)) {
    // Klokka som viser flo og fjære, midt på akterspeilet.
    const y = sternTop - 0.5;
    const z = sternZ - 0.35;
    add(new THREE.TorusGeometry(1.05, 0.16, 6, 16).translate(0, y, z), MAT.gold);
    add(new THREE.CircleGeometry(1, 16).rotateY(Math.PI).translate(0, y, z), own(toon({ map: clockTexture(), emissive: 0x302a20 })), false);
    for (const len of [0.8, 0.55]) {
      const hand = add(new THREE.BoxGeometry(0.14, len, 0.06).translate(0, len / 2, 0), MAT.iron, false);
      hand.position.set(0, y, z - 0.08);
      clock.push(hand);
    }
  }
  if (hasTrophy(won, 14)) {
    // Lyktene fra Saltgrave, på snor mellom mastetoppene.
    const lamps = [[], [], []];
    const [a, b] = [foreHead, mainHead];
    for (let i = 1; i < 10; i++) {
      const k = i / 10;
      lamps[i % 3].push(new THREE.SphereGeometry(0.27, 7, 6).scale(1, 1.25, 1).translate(0, lerp(a[1], b[1], k) - 0.6 - Math.sin(k * Math.PI) * 2.2, lerp(a[2], b[2], k)));
    }
    [0xffc860, 0xff7a5a, 0x7ae0c8].forEach((hex, i) => add(merged(lamps[i]), own(new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1.7) })), false));
  }
  if (hasTrophy(won, 15)) {
    // Bolten Betty utelot, tvers gjennom baugsprydet.
    const z = sprit1[2] - 1.6;
    const y = onSprit(z);
    add(merged([new THREE.CylinderGeometry(0.62, 0.62, 0.42, 6).translate(0, y + 0.55, z), new THREE.CylinderGeometry(0.26, 0.26, 2.1, 8).translate(0, y - 0.4, z), new THREE.CylinderGeometry(0.46, 0.46, 0.3, 6).translate(0, y - 1.1, z)]), MAT.gold);
  }
  if (hasTrophy(won, 16)) {
    // Skjell og tang langs vannlinja, fra turen til bunnen.
    const [weed, pale, coral] = [[], [], []];
    for (let i = 0; i < 26; i++) {
      const t = 0.1 + (i / 26) * 0.76;
      const sx = i % 2 ? 1 : -1;
      const y = 1.1 + ((i * 7) % 5) * 0.22;
      const p = [sx * (hullX(t, y) + 0.06), y, zOf(t)];
      if (i % 3 === 0) weed.push(new THREE.ConeGeometry(0.24, 1.7, 5).rotateX(Math.PI).translate(p[0], p[1] - 0.2, p[2]), new THREE.ConeGeometry(0.18, 1.2, 5).rotateX(Math.PI).translate(p[0], p[1] + 0.1, p[2] + 0.45));
      else (i % 3 === 1 ? pale : coral).push(new THREE.SphereGeometry(0.34, 7, 5).scale(0.5, 1, 1).translate(...p), new THREE.SphereGeometry(0.2, 6, 5).scale(0.5, 1, 1).translate(p[0], p[1] - 0.35, p[2] + 0.4));
    }
    add(merged(weed), own(toon({ color: 0x3f8a4a })), false);
    add(merged(pale), own(toon({ color: 0xf0d8c0 })), false);
    add(merged(coral), own(toon({ color: 0xe8788a })), false);
  }
  if (hasTrophy(won, 17)) {
    // Flagget med månen, øverst på mesanmasten.
    const moon = add(flagGeo(3.6, 2.25, 16), waving({ map: moonTexture() }, 3.6), false);
    moon.position.set(0, mizzenHead[1] - 1.9, mizzenHead[2]);
    flags.push(moon);
  }

  return {
    root,
    tilt,
    // Seil og ror, hvert bilde. `level` er seilføringen (0 til 1), `rel` vindens retning sett fra skipet, `fill`
    // hvor fulle seilene står, `luff` hvor mye de blafrer, `sea` klokka til bølgene, og `steer` hvor hardt det svinges (−1 til 1).
    trim({ dt, t, sea, level, rel, fill, luff, steer }) {
      // Rærne brases mot vinden, og bommen svinger ut til le.
      const ease = 1 - Math.exp(-dt * 2.2);
      const brace = clamp(rel * 0.45, -0.6, 0.6);
      const swing = -Math.sin(rel) * 0.55;
      for (const g of turning) g.rotation.y += ((cut.lateen ? swing : brace) - g.rotation.y) * ease;
      aft.rotation.y += (swing - aft.rotation.y) * ease * 1.5;
      placeLoose();
      drips.forEach((d, i) => {
        // Dråpene renner oppover og krymper til de er borte.
        const k = (t * 0.45 + i / drips.length) % 1;
        d.position.y = d.userData.y + k * 3.2;
        d.scale.setScalar(Math.max(0.01, Math.min(1, k * 6) * (1 - k)));
      });
      if (dinghy) {
        const at = root.localToWorld(new THREE.Vector3(0, 0, dinghy.position.z));
        dinghy.position.y = 0.75 + waveHeight(at.x, at.z, sea) - at.y;
        towline.rotation.x = (dinghy.position.y - 0.9) / 6.6;
        dinghy.rotation.set(Math.sin(t * 1.7 + 1) * 0.09, steer * 0.25, Math.sin(t * 1.3) * 0.12);
      }
      if (needle) needle.rotation.y = Math.PI + Math.sin(t * 0.7) * 1.3;
      clock.forEach((o, i) => (o.rotation.z = t * (i ? 0.05 : 0.6)));
      rudder.rotation.y = -steer * 0.6;
      wheel.rotation.z = -steer * 5;
      // Mannskapet vipper litt på føttene og ser seg om.
      hands.forEach((o, i) => {
        o.position.y = o.userData.y + Math.abs(Math.sin(t * 2.6 + i * 1.7)) * 0.09;
        o.rotation.y = Math.sin(t * 0.5 + i * 2.1) * 1.1;
      });
      sails.forEach((o, i) => {
        // Trinn 1 bærer toppseil, klyver og mesan. Resten kommer på når det settes full føring.
        const up = level > (o.step === 1 ? 0.2 : 0.52);
        if (o.up === null) o.set = up ? 1 : 0; // skipet kommer til syne med seilene slik de står
        else if (up !== o.up) o.wait = o.order * 0.16; // mannskapet tar ett seil om gangen
        o.up = up;
        if ((o.wait -= dt) <= 0) o.set = clamp(o.set + (up ? dt : -dt) * 1.3, 0, 1);
        // Under heising slår duken, og den smeller på plass med et lite rykk.
        const moving = o.set > 0 && o.set < 1;
        const k = o.set * o.set * (3 - 2 * o.set);
        const flap = 1 + (moving ? 0.5 : luff) * Math.sin(t * (moving ? 21 : 13) + i * 1.9);
        o.place(k, fill * flap);
      });
    },
    flags,
    // Lar flaggene bølge: `flap` er hvor langt bølgen har løpt, `wind` hvor hardt det tar i duken (rundt 1).
    wave(flap, wind) {
      cloths.forEach((u, i) => {
        u.uFlap.value = flap * (1 + i * 0.07) + i * 1.9;
        u.uWind.value = wind;
      });
    },
    labelY: (mainHead[1] + 2.2) * st.size,
    deckY: deckAt(0),
    // Lyser opp skrog og seil et øyeblikk når skipet blir truffet (k fra 0 til 1).
    flash(k) {
      hullMat.emissive.setRGB(k, k * 0.8, k * 0.65);
      plain.emissiveIntensity = marked.emissiveIntensity = main.emissiveIntensity = SAIL_GLOW + k * 0.7;
    },
    // 0 er helt, 1 har kulehull i seilene, 2 har seilene i filler.
    setDamage(level) {
      if (level === damage) return;
      damage = level;
      for (const m of new Set([plain, marked, main])) {
        m.alphaMap = level ? tornTexture(level) : null;
        m.alphaTest = level ? 0.5 : 0;
        m.needsUpdate = true;
      }
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}

// Litt eget lys i duken etterligner sollys som skinner gjennom seilet.
const SAIL_GLOW = 0.55;
function sailMaterial(map) {
  return toon({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: SAIL_GLOW,
    side: THREE.DoubleSide,
  });
}
