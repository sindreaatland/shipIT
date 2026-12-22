// Prosedyrisk skipsmodell. Lokalt aksesystem: +Z er baugen, +X er babord, Y er opp, vannlinjen ligger på y = 0.
// Skroget er et lukket skall: ytterhud, rekke, innside av skansekledningen, tre dekk, skott og akterspeil.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cannonOffset, shipStats, mulberry32, MAX_GUNS_PER_DECK } from '../shared.js';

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
const zOf = (t) => -LEN / 2 + LEN * t;
const tOf = (z) => (z + LEN / 2) / LEN;

const beam = (t) =>
  Math.max(0.04, t < 0.4 ? lerp(2.15, 3.0, sstep(0, 0.4, t)) : 3.0 * Math.pow(1 - Math.pow((t - 0.4) / 0.6, 2.4), 0.85));
const keelY = (t) => -1.5 + 2.2 * Math.pow(Math.max(0, (t - 0.8) / 0.2), 2) + 0.9 * Math.pow(Math.max(0, (0.12 - t) / 0.12), 2);
const sheer = (t) => 2.0 + (t > 0.45 ? 0.9 * ((t - 0.45) / 0.55) ** 2 : 0.5 * ((0.45 - t) / 0.45) ** 2);
const railY = (t) => sheer(t) + 1.35 * (1 - sstep(0.3, 0.315, t)) + 0.75 * sstep(0.8, 0.815, t);
const DECK = {
  quarter: (t) => sheer(t) + 0.65,
  waist: (t) => sheer(t) - 0.85,
  fore: (t) => sheer(t) + 0.15,
};
const deckY = (t) => (t < Q_END ? DECK.quarter(t) : t > F_START ? DECK.fore(t) : DECK.waist(t));
// Tverrsnitt: rund bunn opp til største bredde, deretter heller sidene litt innover mot rekka.
const side = (h) => (h < 0.45 ? Math.pow(Math.sin((h / 0.45) * (Math.PI / 2)), 0.7) : 1 - 0.1 * Math.pow((h - 0.45) / 0.55, 1.5));
// Stevnen heller framover og akterspeilet bakover med høyden.
const rake = (t, h) => 1.3 * sstep(0.78, 1, t) * (h - 0.25) - 0.9 * (1 - sstep(0, 0.18, t)) * h;
const hOf = (t, y) => (y - keelY(t)) / (railY(t) - keelY(t));
// Skrogets halve bredde utvendig i høyden y.
const hullX = (t, y) => beam(t) * side(clamp(hOf(t, y), 0, 1));
const deckAt = (z) => deckY(tOf(z));

// Teksturen på skrogsiden er lagt etter høyde, så border og kanonporter ligger vannrett.
const TEX_Y0 = -1.6;
const TEX_Y1 = 4.2;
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
  for (let i = 0; i < pos.length; i += 3) uv.push((pos[i] + 2.4) / 4.8, (pos[i + 1] + 1.6) / 5.8);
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
  p: { hull: 0x30231a, upper: 0x4a3323, bottom: 0x5e2c22, rail: 0x1e1610, sail: 0xf1e6cc, wall: 0x6a482c },
  m: { hull: 0x70502f, upper: 0x86623a, bottom: 0x4c3324, rail: 0x3b2817, sail: 0xe9dcc0, wall: 0x8a6a44, trim: 0x2f6a9c },
  n: { hull: 0x141c2e, upper: 0x1d2a47, bottom: 0x3a2424, rail: 0x0d1220, sail: 0xfaf7ee, wall: 0x2a3a5c, trim: 0xe0bd4f },
};

// `cannons` er portene i det fargede beltet, `lower` portene på dekket under (bare de største skipene).
function hullTexture(kind, trim, cannons, lower) {
  const st = STYLE[kind];
  return canvasTexture(`hull${kind}${trim}${cannons}/${lower}`, 512, 256, (ctx, W, H) => {
    const py = (y) => H * (1 - vOf(y));
    const band = (y0, y1, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, py(y1), W, py(y0) - py(y1));
    };
    ctx.fillStyle = css(st.rail);
    ctx.fillRect(0, 0, W, H);
    band(TEX_Y0, 0.14, css(st.bottom));
    band(0.14, 0.32, '#e6dfcb');
    band(0.32, 1.06, css(st.hull));
    band(1.06, 1.18, css(st.rail));
    band(1.18, 2.04, css(trim));
    band(2.04, 2.16, css(st.rail));
    band(2.16, TEX_Y1, css(st.upper));
    // Bordganger og skjøter
    for (let y = 0.36; y < TEX_Y1; y += 0.2) {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(0, py(y), W, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (let k = 0; k < 9; k++) ctx.fillRect(((y * 977 + k * 61.7) % 1) * W, py(y), 1, py(y - 0.2) - py(y));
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
    for (const t of [0.07, 0.15, 0.23]) {
      const x = t * W;
      ctx.fillStyle = '#d9a72b';
      ctx.fillRect(x - 9, py(3.42) - 2, 18, py(2.86) - py(3.42) + 4);
      ctx.fillStyle = '#ffe9a6';
      ctx.fillRect(x - 7, py(3.42), 14, py(2.86) - py(3.42));
      ctx.fillStyle = '#5a3d17';
      ctx.fillRect(x - 0.5, py(3.42), 1.5, py(2.86) - py(3.42));
      ctx.fillRect(x - 7, py(3.14), 14, 1.5);
    }
    // Forgylt list like under rekka, og ensfarget tre over den
    ctx.strokeStyle = '#d9a72b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 2) ctx.lineTo(x, py(railY(x / W) - 0.22));
    ctx.stroke();
    ctx.fillStyle = css(st.rail);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let x = 0; x <= W; x += 2) ctx.lineTo(x, py(railY(x / W) - 0.08));
    ctx.lineTo(W, 0);
    ctx.fill();
  });
}

// Akterspeil med vindusrekke. `lit` gir bare vinduene, til bruk som lyskart.
function transomTexture(kind, trim, lit) {
  const st = STYLE[kind];
  return canvasTexture(`transom${kind}${trim}${lit}`, 256, 256, (ctx, W, H) => {
    const px = (x) => ((x + 2.4) / 4.8) * W;
    const py = (y) => H * (1 - (y + 1.6) / 5.8);
    const rect = (x0, y0, x1, y1, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(px(x0), py(y1), px(x1) - px(x0), py(y0) - py(y1));
    };
    rect(-2.4, -1.6, 2.4, 4.2, lit ? '#000' : css(st.hull));
    if (!lit) {
      rect(-2.4, -1.6, 2.4, 0.14, css(st.bottom));
      rect(-2.4, 0.14, 2.4, 0.32, '#e6dfcb');
      for (let y = 0.5; y < 1.6; y += 0.2) rect(-2.4, y, 2.4, y + 0.02, 'rgba(0,0,0,0.3)');
      rect(-2.4, 1.6, 2.4, 4.2, css(trim));
      rect(-2.4, 1.52, 2.4, 1.68, '#d9a72b');
      rect(-2.4, 3.42, 2.4, 3.54, '#d9a72b');
      rect(-1.72, 2.02, 1.72, 3.12, '#3a2712');
    }
    for (let i = 0; i < 5; i++) {
      const x = -1.6 + i * 0.66;
      rect(x, 2.1, x + 0.56, 3.04, lit ? '#ffcf70' : '#ffe9a6');
      if (!lit) {
        rect(x + 0.26, 2.1, x + 0.3, 3.04, '#5a3d17');
        rect(x, 2.55, x + 0.56, 2.59, '#5a3d17');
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
    ctx.fillStyle = '#a9855a';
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

// Seilduk med sømmer og revbånd. Med `stripe` får duken brede striper i spillerens farge.
// `emblem` er merket midt på storseilet: 'p' er hodeskalle med korslagte knokler, 'n' er marinens kors.
function sailTexture(base, stripe, emblem = null) {
  return canvasTexture(`sail${base}${stripe}${emblem}`, 128, 128, (ctx) => {
    ctx.fillStyle = css(base);
    ctx.fillRect(0, 0, 128, 128);
    if (stripe !== null) {
      ctx.fillStyle = css(stripe);
      ctx.fillRect(16, 0, 32, 128);
      ctx.fillRect(80, 0, 32, 128);
    }
    if (emblem === 'p') {
      ctx.strokeStyle = ctx.fillStyle = '#1b1612';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      for (const d of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(64 - 36 * d, 34);
        ctx.lineTo(64 + 36 * d, 98);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(64, 56, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(49, 70, 30, 20);
      ctx.fillStyle = css(base);
      ctx.fillRect(49, 48, 11, 12);
      ctx.fillRect(68, 48, 11, 12);
      ctx.fillRect(61, 64, 6, 7);
      for (const x of [55, 63, 71]) ctx.fillRect(x, 80, 2, 10);
    } else if (emblem === 'n') {
      ctx.fillStyle = '#1d2f66';
      ctx.fillRect(52, 0, 24, 128);
      ctx.fillRect(0, 46, 128, 24);
      ctx.fillStyle = '#e0bd4f';
      ctx.fillRect(59, 0, 10, 128);
      ctx.fillRect(0, 53, 128, 10);
    }
    ctx.fillStyle = 'rgba(90,70,40,0.2)';
    for (let x = 0; x < 128; x += 16) ctx.fillRect(x, 0, 1, 128);
    ctx.fillStyle = 'rgba(90,70,40,0.16)';
    ctx.fillRect(0, 40, 128, 1.5);
    ctx.fillRect(0, 72, 128, 1.5);
    const shade = ctx.createLinearGradient(0, 0, 0, 128);
    shade.addColorStop(0, 'rgba(60,40,20,0.14)');
    shade.addColorStop(0.25, 'rgba(60,40,20,0)');
    shade.addColorStop(1, 'rgba(60,40,20,0.1)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 128, 128);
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

function flagTexture(kind) {
  return canvasTexture(`flag${kind}`, 128, 80, (ctx) => {
    if (kind === 'p') {
      ctx.fillStyle = '#0c0c0e';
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

// ---------- delte materialer ----------

const MAT = {
  spar: new THREE.MeshStandardMaterial({ color: 0x5a3f28, roughness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2c1f15, roughness: 0.85 }),
  crate: new THREE.MeshStandardMaterial({ color: 0x9a7448, roughness: 0.9 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.45, metalness: 0.7 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xdcaa2e, roughness: 0.35, metalness: 0.85 }),
  rope: new THREE.LineBasicMaterial({ color: 0x1c140d, transparent: true, opacity: 0.8 }),
  glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc860).multiplyScalar(2.4) }),
};

// [underkant, overkant, bredde oppe, bredde nede] målt fra dekket ved masten
const MASTS = [
  { z: 4.4, h: 15.0, sails: [[2.4, 6.7, 7.6, 8.4], [7.1, 10.9, 5.6, 7.2], [11.3, 13.8, 4.0, 5.2]] },
  { z: -0.3, h: 17.5, sails: [[2.4, 7.5, 8.6, 9.6], [7.9, 12.4, 6.4, 8.2], [12.8, 15.9, 4.6, 6.0]] },
  { z: -5.0, h: 12.5, sails: [[6.3, 9.7, 4.2, 5.6]] },
];

export function buildShip(kind, color, lv) {
  const style = STYLE[kind] || STYLE.p;
  const trim = kind === 'p' ? color : style.trim;
  const st = shipStats(lv);
  const upper = Math.min(st.cannons, MAX_GUNS_PER_DECK);
  const lower = st.cannons - upper;
  // Hvert seilnivå gir høyere master og tydelig bredere rær og seil.
  const sailLv = lv[1] || 0;
  const wide = 0.88 + 0.1 * sailLv;
  const tall = 0.94 + 0.055 * sailLv;
  // Korvetten har lavere rigg uten bramseil. Fregatten og galeonen har full rigg.
  const masts = MASTS.map((m) => ({
    z: m.z,
    h: m.h * tall * (st.cls ? 1 : 0.8),
    sails: m.sails.slice(0, st.cls ? 3 : 2).map(([y0, y1, wTop, wBot]) => [y0 * tall, y1 * tall, wTop * wide, wBot * wide]),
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
  const hullMat = own(new THREE.MeshStandardMaterial({ map: hullTexture(kind, trim, upper, lower), roughness: 0.78, side: THREE.DoubleSide }));
  add(hullGeometry(), hullMat);
  add(
    transomGeometry(),
    own(
      new THREE.MeshStandardMaterial({
        map: transomTexture(kind, trim, false),
        emissiveMap: transomTexture(kind, trim, true),
        emissive: 0xffffff,
        emissiveIntensity: 1.6,
        roughness: 0.8,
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
    own(new THREE.MeshStandardMaterial({ map: plankTexture(), roughness: 0.9 })),
    false,
  );
  add(
    mergeGeometries([
      bulkheadGeometry(Q_END, DECK.waist(Q_END) - 0.05, DECK.quarter(Q_END)),
      bulkheadGeometry(F_START, DECK.waist(F_START) - 0.05, DECK.fore(F_START)),
    ]),
    own(
      new THREE.MeshStandardMaterial({
        map: wallTexture(kind, false),
        emissiveMap: wallTexture(kind, true),
        emissive: 0xffffff,
        emissiveIntensity: 1.4,
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
    ),
  );

  // ----- mørkt treverk: ror, hakkebrett, rekkverk, trapper, lukekarm, ratt -----
  const dark = [];
  const sternTop = railY(0);
  const sternZ = zOf(0) + rake(0, 1);
  dark.push(new THREE.BoxGeometry(beam(0) * side(1) * 2 + 0.3, 0.2, 0.32).translate(0, sternTop + 0.08, sternZ));
  dark.push(new THREE.BoxGeometry(0.2, 2.6, 1.0).translate(0, 0.1, zOf(0) - 0.35));
  for (const [t, level, dir] of [[Q_END, DECK.quarter, 1], [F_START, DECK.fore, -1]]) {
    // Rekkverk langs kanten av det hevede dekket, med åpning der trappene kommer opp.
    const y = level(t);
    const half = hullX(t, y) - 0.3;
    const z = zOf(t) - dir * 0.08;
    for (let x = -half; x <= half + 0.01; x += half / 5) {
      if (dir === 1 && Math.abs(Math.abs(x) - 1.75) < 0.42) continue;
      dark.push(new THREE.BoxGeometry(0.09, 0.7, 0.09).translate(x, y + 0.35, z));
    }
    if (dir === 1) {
      dark.push(new THREE.BoxGeometry(2.6, 0.09, 0.14).translate(0, y + 0.72, z));
      for (const sx of [-1, 1]) dark.push(new THREE.BoxGeometry(half - 2.15, 0.09, 0.14).translate(sx * (2.17 + (half - 2.15) / 2), y + 0.72, z));
    } else {
      dark.push(new THREE.BoxGeometry(half * 2, 0.09, 0.14).translate(0, y + 0.72, z));
    }
  }
  const waist = DECK.waist(Q_END);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      dark.push(new THREE.BoxGeometry(0.8, 0.1, 0.3).translate(sx * 1.75, waist + 0.28 * (i + 1), zOf(Q_END) + 1.35 - i * 0.3));
    }
    for (const dx of [-0.42, 0.42]) {
      dark.push(spar([sx * 1.75 + dx, waist + 0.1, zOf(Q_END) + 1.5], [sx * 1.75 + dx, waist + 1.5, zOf(Q_END) + 0.05], 0.05));
    }
  }
  const hatchZ = 2.0;
  dark.push(new THREE.BoxGeometry(1.9, 0.22, 2.1).translate(0, deckAt(hatchZ) + 0.11, hatchZ));
  dark.push(new THREE.CylinderGeometry(0.34, 0.42, 0.75, 10).translate(0, deckAt(-2.0) + 0.37, -1.9));
  dark.push(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 10).translate(0, deckAt(-2.0) + 0.8, -1.9));
  const wheelZ = -6.5;
  const wheelY = deckAt(wheelZ) + 1.0;
  dark.push(new THREE.BoxGeometry(0.3, 1.0, 0.3).translate(0, deckAt(wheelZ) + 0.5, wheelZ - 0.25));
  dark.push(new THREE.TorusGeometry(0.55, 0.05, 6, 18).translate(0, wheelY, wheelZ));
  for (let i = 0; i < 4; i++) {
    dark.push(new THREE.BoxGeometry(1.4, 0.06, 0.06).rotateZ((i * Math.PI) / 4).translate(0, wheelY, wheelZ));
  }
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
    grid.push(new THREE.CylinderGeometry(0.36, 0.36, 0.85, 10).translate(x, deckAt(z) + 0.43, z));
  }
  add(mergeGeometries(grid), MAT.crate);

  // ----- master, rær og rigg -----
  const spars = [];
  const ropes = [];
  const rope = (a, b) => ropes.push(...a, ...b);
  const sails = [];
  const plain = own(sailMaterial(sailTexture(style.sail, null)));
  const striped = kind === 'p' ? own(sailMaterial(sailTexture(style.sail, trim))) : plain;
  const marked = kind === 'm' ? plain : own(sailMaterial(sailTexture(style.sail, null, kind)));
  const heads = []; // mastetopper, til stag og flagg
  masts.forEach((m, mi) => {
    const base = deckAt(m.z);
    const top = base + m.h;
    const fighting = base + m.h * 0.5;
    spars.push(spar([0, base - 0.2, m.z], [0, base + m.h * 0.56, m.z], 0.27, 0.2, 10));
    spars.push(spar([0, base + m.h * 0.46, m.z + 0.2], [0, top, m.z + 0.2], 0.17, 0.07, 8));
    spars.push(new THREE.CylinderGeometry(0.78, 0.62, 0.14, 12).translate(0, fighting, m.z + 0.1)); // mers
    spars.push(new THREE.TorusGeometry(0.78, 0.05, 5, 14).rotateX(Math.PI / 2).translate(0, fighting + 0.42, m.z + 0.1));
    heads.push([0, top, m.z + 0.2]);
    m.sails.forEach(([y0, y1, wTop, wBot], i) => {
      const zs = m.z + 0.42;
      spars.push(spar([-wTop / 2 - 0.45, base + y1, zs - 0.08], [wTop / 2 + 0.45, base + y1, zs - 0.08], 0.085, 0.085, 6));
      const mesh = add(squareSail(wTop, wBot, y1 - y0 - 0.15, (1.7 - i * 0.25) * wide), mi === 1 && i === 0 ? marked : i === 1 ? striped : plain);
      mesh.position.set(0, base + (y0 + y1) / 2 - 0.08, zs);
      sails.push(mesh);
      // Braser fra rånokkene ned mot rekka
      for (const sx of [-1, 1]) {
        const zr = m.z - 2.4;
        rope([sx * (wTop / 2 + 0.4), base + y1, zs], [sx * hullX(tOf(zr), railY(tOf(zr))), railY(tOf(zr)), zr]);
      }
    });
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
  const sprit1 = [0, 4.75, 13.6];
  spars.push(spar(sprit0, sprit1, 0.2, 0.08, 8));
  const [foreHead, mainHead, mizzenHead] = heads;
  const foreTopY = deckAt(masts[0].z) + masts[0].h * 0.5;
  rope(foreHead, sprit1);
  rope([0, foreTopY, 4.5], [0, 4.2, 10.8]);
  rope(mainHead, [0, foreTopY, 4.5]);
  rope(mizzenHead, [0, deckAt(masts[1].z) + masts[1].h * 0.5, -0.2]);
  rope(sprit1, [0, 0.9, zOf(0.97)]); // vaterstag

  // Mesan: gaffelseil bak mesanmasten
  const mz = masts[2].z;
  const mBase = deckAt(mz);
  const boom0 = [0, mBase + 1.7, mz - 0.3];
  const boom1 = [0, mBase + 2.0, mz - 4.5 * wide];
  const gaff0 = [0, mBase + 5.6 * tall, mz - 0.3];
  const gaff1 = [0, mBase + 7.5 * tall, mz - 3.5 * wide];
  spars.push(spar(boom0, boom1, 0.1, 0.07, 6), spar(gaff0, gaff1, 0.09, 0.06, 6));
  rope(gaff1, mizzenHead);
  rope(boom1, [0, sternTop + 0.2, sternZ]);
  // Fregatten og galeonen fører blindseil på en rå under baugsprydet.
  if (st.cls) {
    const w = 4.6 * wide;
    spars.push(spar([-w / 2 - 0.3, 3.75, 10.2], [w / 2 + 0.3, 3.75, 10.2], 0.08, 0.08, 6));
    const blind = add(squareSail(w, w * 0.9, 2.3, 0.9), plain);
    blind.position.set(0, 2.55, 10.3);
    sails.push(blind);
    for (const sx of [-1, 1]) rope([sx * (w / 2 + 0.3), 3.75, 10.2], [0, DECK.fore(0.9) + 0.6, zOf(0.9)]);
  }
  add(mergeGeometries(spars.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.spar);

  add(
    mergeGeometries([
      quadSail(boom0, boom1, gaff0, gaff1, 0.5),
      triSail([0, 4.6, 13.2], [0, foreHead[1] - 1.2, foreHead[2] + 0.15], [0.3, 4.3, 7.4], 0.7),
      triSail([0, 4.15, 10.6], [0, foreTopY + 0.6, 4.75], [0.3, 4.0, 5.9], 0.6),
    ]),
    plain,
  );

  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ropes, 3));
  tilt.add(new THREE.LineSegments(ropeGeo, MAT.rope));
  owned.push(ropeGeo);

  // ----- forgylling og lys: gallionsfigur, akterlanterner -----
  const gold = [new THREE.SphereGeometry(0.2, 8, 6).scale(0.8, 1.5, 1.1).translate(0, railY(1) - 0.75, zOf(1) + rake(1, 0.8) + 0.12)];
  const glow = [];
  for (const x of [-1.25, 0, 1.25]) {
    gold.push(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 5).translate(x, sternTop + 0.42, sternZ - 0.1));
    gold.push(new THREE.ConeGeometry(0.22, 0.2, 6).translate(x, sternTop + 1.06, sternZ - 0.1));
    glow.push(new THREE.CylinderGeometry(0.16, 0.12, 0.32, 6).translate(x, sternTop + 0.82, sternZ - 0.1));
  }
  for (const h of heads) gold.push(new THREE.SphereGeometry(0.17, 8, 6).translate(h[0], h[1] + 0.1, h[2])); // masteknapper
  if (st.cls) {
    // Større skuter har forgylt list rundt hekken og en skikkelig gallionsfigur under baugsprydet.
    gold.push(new THREE.BoxGeometry(beam(0) * side(1) * 2 + 0.36, 0.14, 0.4).translate(0, sternTop - 0.32, sternZ + 0.02));
    gold.push(spar([0, railY(1) - 1.1, zOf(1) + rake(1, 0.7)], [0, railY(1) - 0.35, zOf(1) + rake(1, 0.8) + 1.0], 0.26, 0.12, 8));
    gold.push(new THREE.SphereGeometry(0.24, 8, 6).translate(0, railY(1) - 0.2, zOf(1) + rake(1, 0.8) + 1.15));
  }
  if (st.cls > 1) {
    for (const sx of [-1, 1]) {
      const t = 0.06;
      gold.push(new THREE.BoxGeometry(0.1, 0.14, 2.6).translate(sx * (hullX(t, railY(t)) + 0.04), railY(t) - 0.3, zOf(t) + 0.9));
    }
  }
  add(mergeGeometries(gold.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.gold);
  add(mergeGeometries(glow), MAT.glow, false);

  // ----- kanoner: løp ut gjennom portene, lavett på dekk -----
  const guns = [];
  for (const sx of [1, -1]) {
    for (let i = 0; i < upper; i++) {
      const z = cannonOffset(i, upper);
      const x = hullX(tOf(z), 1.6);
      guns.push(spar([sx * (x - 0.85), 1.6, z], [sx * (x + 0.6), 1.6, z], 0.24, 0.16, 8));
      guns.push(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 8).rotateZ(Math.PI / 2).translate(sx * (x + 0.58), 1.6, z));
      guns.push(new THREE.BoxGeometry(0.9, 0.36, 0.62).translate(sx * (x - 0.95), 1.36, z));
    }
    for (let i = 0; i < lower; i++) {
      const z = cannonOffset(i, lower);
      const x = hullX(tOf(z), 0.74);
      guns.push(spar([sx * (x - 0.6), 0.74, z], [sx * (x + 0.55), 0.74, z], 0.22, 0.15, 8));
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
  add(mergeGeometries(guns.map((g) => (g.index ? g.toNonIndexed() : g))), MAT.iron);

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
  const flagMat = own(new THREE.MeshStandardMaterial({ map: flagTexture(kind), roughness: 0.9, side: THREE.DoubleSide }));
  const flag = add(new THREE.PlaneGeometry(2.8, 1.75, 6, 1).translate(1.4, 0, 0), flagMat, false);
  flag.position.set(0, mainHead[1] - 0.95, mainHead[2]);
  const staffTop = [0, sternTop + 3.6, sternZ - 0.9];
  add(spar([0, sternTop, sternZ - 0.05], staffTop, 0.06, 0.04, 6), MAT.spar);
  const ensign = add(new THREE.PlaneGeometry(2.6, 1.6, 6, 1).translate(1.3, 0, 0), flagMat, false);
  ensign.position.set(0, staffTop[1] - 0.9, staffTop[2] + 0.2);
  const pennantGeo = new THREE.BufferGeometry();
  pennantGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.32, 0, 0, -0.32, 0, 3.6, 0, 0], 3));
  pennantGeo.computeVertexNormals();
  const pennant = add(pennantGeo, own(new THREE.MeshStandardMaterial({ color: trim, roughness: 0.9, side: THREE.DoubleSide })), false);
  pennant.position.set(0, foreHead[1] - 0.4, foreHead[2]);
  const pennant2 = add(pennantGeo, pennant.material, false);
  pennant2.position.set(0, mizzenHead[1] - 0.4, mizzenHead[2]);

  return {
    root,
    tilt,
    sails,
    flags: [flag, ensign, pennant, pennant2],
    labelY: (mainHead[1] + 2.2) * st.size,
    deckY: deckAt(0),
    // Lyser opp skrog og seil et øyeblikk når skipet blir truffet (k fra 0 til 1).
    flash(k) {
      hullMat.emissive.setRGB(k, k * 0.8, k * 0.65);
      plain.emissiveIntensity = striped.emissiveIntensity = marked.emissiveIntensity = 0.14 + k * 0.7;
    },
    // 0 er helt, 1 har kulehull i seilene, 2 har seilene i filler.
    setDamage(level) {
      if (level === damage) return;
      damage = level;
      for (const m of new Set([plain, striped, marked])) {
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
function sailMaterial(map) {
  return new THREE.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 1,
    side: THREE.DoubleSide,
  });
}
