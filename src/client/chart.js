// Sjøkartet: en håndtegnet bakgrunn til minikartet og det store kartet. Kystlinjene og terrenget er de
// samme som i 3D-verdenen, malt på pergament med akvarellblått grunnvann og blekk rundt land.
import { WORLD, coast, mulberry32 } from '../shared.js';
import { islandShape, landColor } from './world.js';

const INK = '#3d2c4d';
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const PAPER = ['#f7e3b4', '#f0d7a2', '#e6c88e', '#d2ae76'].map(rgb);
const WASH = ['#3f9c98', '#6fbda8', '#a9d3b0'].map(rgb);
const FOAM = rgb('#fdf4d3');
const INK_RGB = rgb(INK);
const EDGE = rgb('#94683f');
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

// S er kartets høyde i piksler, som er hele havet fra nord til sør, og m hvor store merkene er. Arket er W piksler
// bredt og begynner ved x0 i vest.
export function drawChart(islands, S, m, x0 = -WORLD, W = S) {
  const cv = document.createElement('canvas');
  [cv.width, cv.height] = [W, S];
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, S);
  const step = (WORLD * 2) / S; // meter per piksel
  const x1 = x0 + W * step;
  const lands = islands.map((isl) => ({ isl, height: islandShape(isl), reach: isl.r + 48 }));
  const blot = (x, z) => Math.sin(x * 0.011 + 1.3 * Math.sin(z * 0.008)) * Math.sin(z * 0.013 + 1.7 * Math.sin(x * 0.006 + 2));

  // Sidene av arket er slitt og ujevne. Oppe og nede går det inn i rullene.
  const worn = (t, k) => 1 + 0.45 * Math.sin(t * 0.5 + k) + 0.35 * Math.sin(t * 1.7 + k * 3) + (Math.sin(t * 0.23 + k * 5) > 0.93 ? 1.1 : 0);

  for (let py = 0; py < S; py++) {
    const z = (py + 0.5) * step - WORLD;
    const row = lands.filter(({ isl, reach }) => Math.abs(z - isl.z) < reach);
    for (let px = 0; px < W; px++) {
      const x = (px + 0.5) * step + x0;
      const dith = BAYER[(py & 3) * 4 + (px & 3)];
      // Papiret er flekkete og mørkere ut mot kantene.
      const rim = 1 - Math.min(x - x0, x1 - x, WORLD - Math.abs(z)) / WORLD;
      const age = 0.9 + blot(x, z) * 0.7 + Math.max(0, rim - 0.86) * 12;
      let c = PAPER[Math.min(3, Math.max(0, Math.floor(age + dith)))];
      // Den nærmeste kysten bestemmer. Kanaløya er to øyer tett i tett.
      let shore = null;
      for (const { isl, height, reach } of row) {
        const lx = x - isl.x;
        if (lx > reach || lx < -reach) continue;
        const lz = z - isl.z;
        const d = Math.hypot(lx, lz);
        if (d > reach) continue;
        const off = d - coast(isl, Math.atan2(lz, lx));
        if (!shore || off < shore.off) shore = { isl, height, lx, lz, off };
      }
      if (shore) {
        const { isl, height, lx, lz, off } = shore;
        if (off < 0) {
          const h = height(lx, lz);
          const gx = (height(lx + step, lz) - h) / step;
          const gz = (height(lx, lz + step) - h) / step;
          // Lys fra nordvest i tre toner, så åser og stup trer fram.
          const lit = 1 + Math.max(-0.42, Math.min(0.26, (gx + gz) * 0.45));
          const tone = Math.round(lit * 6 + (dith - 0.5)) / 6;
          c = off > -step * 1.1 ? INK_RGB : landColor(isl.land, h, Math.hypot(gx, gz)).map((v) => v * 255 * tone);
        } else if (off < step * 1.6) c = INK_RGB;
        else if (off < step * 2.6) c = FOAM;
        else {
          const band = (off / 15) * (1 + 0.25 * blot(x * 6, z * 6)) + dith * 0.8 - 0.4;
          if (band < 3) c = WASH[Math.max(0, Math.floor(band))];
        }
      }
      const i = (py * W + px) * 4;
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = 255;
      const left = px < W / 2;
      const edge = (left ? px : W - 1 - px) / m - worn(py / m, left ? 1 : 4);
      if (edge < 0) img.data[i + 3] = 0;
      else if (edge < 0.6) for (let j = 0; j < 3; j++) img.data[i + j] = EDGE[j];
    }
  }
  ctx.putImageData(img, 0, 0);

  const X = (v) => (v - x0) / step;
  const Z = (v) => (v + WORLD) / step;
  const clear = (x, z, r) => islands.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r);
  ctx.strokeStyle = INK;

  // Skjærene er små kryss i blekk, som på ekte sjøkart.
  ctx.lineWidth = Math.max(1, m * 0.35);
  ctx.globalAlpha = 0.8;
  for (const k of islands.flatMap((o) => o.rocks)) {
    const w = Math.max(1.5, m * 0.6);
    ctx.beginPath();
    ctx.moveTo(X(k.x) - w, Z(k.z));
    ctx.lineTo(X(k.x) + w, Z(k.z));
    ctx.moveTo(X(k.x), Z(k.z) - w);
    ctx.lineTo(X(k.x), Z(k.z) + w);
    ctx.stroke();
  }

  // Små bølger i blekk der det er åpent hav.
  const rnd = mulberry32(77);
  ctx.lineWidth = Math.max(1, m * 0.3);
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < (70 * W) / S; i++) {
    const x = x0 + (0.05 + 0.9 * rnd()) * (x1 - x0);
    const z = (rnd() * 1.8 - 0.9) * WORLD;
    if (!clear(x, z, 60)) continue;
    const w = m * 1.6;
    ctx.beginPath();
    ctx.arc(X(x) - w, Z(z), w, Math.PI * 1.1, Math.PI * 1.9);
    ctx.arc(X(x) + w, Z(z), w, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  // Grensen mellom havene er en stiplet strek i rødt blekk.
  if (x0 < WORLD && x1 > WORLD + 1) {
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = '#a8392f';
    ctx.lineWidth = Math.max(1, m * 0.5);
    ctx.setLineDash([m * 2.4, m * 1.8]);
    ctx.beginPath();
    ctx.moveTo(X(WORLD), 4 * m);
    ctx.lineTo(X(WORLD), S - 4 * m);
    ctx.stroke();
    ctx.restore();
  }

  // Kompassrosen i hjørnet, der vindpila dreier, med kurslinjer ut over havet.
  const [cx, cy, R] = [W - 13 * m, 13 * m, 9.5 * m];
  ctx.globalAlpha = 0.13;
  ctx.lineWidth = Math.max(1, m * 0.25);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.lineTo(cx + Math.cos(a) * W * 1.5, cy + Math.sin(a) * W * 1.5);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#f7e3b4';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, 7);
  ctx.fill();
  ctx.lineWidth = m * 0.5;
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i * Math.PI) / 4);
    const len = R * (i % 2 ? 0.55 : 0.95);
    for (const s of [-1, 1]) {
      ctx.fillStyle = s < 0 ? '#c9965a' : '#e6c88e';
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(s * R * 0.17, -R * 0.17);
      ctx.lineTo(0, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  // Blekkramme
  ctx.strokeStyle = INK;
  ctx.lineWidth = m * 0.5;
  ctx.strokeRect(m * 3, m * 3, W - m * 6, S - m * 6);

  // Skygge i trinn der arket buer seg inn i rullene, bare der det er papir
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(74, 42, 24, 0.17)';
  for (const h of [1.2, 2.6, 4.4, 7]) {
    ctx.fillRect(0, 0, W, h * m);
    ctx.fillRect(0, S - h * m * 0.6, W, h * m * 0.6);
  }
  return cv;
}

// En av rullene kartet er rullet opp på: papir rundt en trestokk med dreide knotter i endene. `data-knob` er
// hvor mange piksler knottene stikker ut på hver side.
export function drawRoll(cv) {
  const ctx = cv.getContext('2d');
  const [W, H, K] = [cv.width, cv.height, +cv.dataset.knob];
  const put = (c, x, y, w = 1, h = 1) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  // Knottene: en stokk, en messingring og en kule
  const mid = (H - 1) / 2;
  const R = Math.min(mid - 0.5, K * 0.42);
  for (const flip of [false, true]) {
    for (let x = 0; x < K; x++) {
      const ring = x >= K - Math.max(2, Math.round(K * 0.25));
      const half = ring ? R * 0.95 : x <= R * 2 ? Math.sqrt(Math.max(0, R * R - (x - R) ** 2)) : R * 0.5;
      for (let y = 0; y < H; y++) {
        const v = (y - mid) / (half + 0.01);
        if (Math.abs(y - mid) > half + 0.5) continue;
        const rim = Math.abs(y - mid) > half - 0.5 || x === 0;
        const c = rim ? INK : ring ? (v < -0.2 ? '#ffe08a' : '#d99a2b') : v < -0.3 ? '#d08a50' : v < 0.35 ? '#a3623a' : '#74402a';
        put(c, flip ? W - 1 - x : x, y);
      }
    }
  }
  // Papirrullen, lys øverst og mørk under
  const tones = ['#e6c88e', '#fdf0c8', '#f7e3b4', '#f0d7a2', '#e6c88e', '#d2ae76', '#b08a58'];
  for (let y = 0; y < H; y++) {
    for (let x = K; x < W - K; x++) {
      if (y === 0 || y === H - 1 || x === K || x === W - K - 1) {
        put(INK, x, y);
        continue;
      }
      const v = ((y - 1) / (H - 3)) * (tones.length - 1);
      const spot = 0.5 * Math.sin(x * 0.21 + Math.sin(x * 0.07) * 3);
      const t = Math.floor(v + BAYER[(y & 3) * 4 + (x & 3)] * 0.9 + spot * 0.5);
      put(tones[Math.max(0, Math.min(tones.length - 1, t))], x, y);
    }
  }
  // Kanten på arket ligger som en strek langs rullen, og endene er mørke innover i rullen.
  const seam = Math.round(H * 0.68);
  for (let x = K + 1; x < W - K - 1; x++) if (Math.sin(x * 0.4) + Math.sin(x * 0.13) > -0.9) put('#94683f', x, seam);
  for (const x of [K + 1, W - K - 2]) put('#94683f', x, 1, 1, H - 2);
}
