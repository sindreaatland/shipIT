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
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

// S er kartets bredde i piksler og m hvor store merkene er.
export function drawChart(islands, S, m) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S);
  const step = (WORLD * 2) / S; // meter per piksel
  const lands = islands.map((isl) => ({ isl, height: islandShape(isl), reach: isl.r + 48 }));
  const blot = (x, z) => Math.sin(x * 0.011 + 1.3 * Math.sin(z * 0.008)) * Math.sin(z * 0.013 + 1.7 * Math.sin(x * 0.006 + 2));

  for (let py = 0; py < S; py++) {
    const z = (py + 0.5) * step - WORLD;
    for (let px = 0; px < S; px++) {
      const x = (px + 0.5) * step - WORLD;
      const dith = BAYER[(py & 3) * 4 + (px & 3)];
      // Papiret er flekkete og mørkere ut mot kantene.
      const rim = Math.max(Math.abs(x), Math.abs(z)) / WORLD;
      const age = 0.9 + blot(x, z) * 0.7 + Math.max(0, rim - 0.86) * 12;
      let c = PAPER[Math.min(3, Math.max(0, Math.floor(age + dith)))];
      for (const { isl, height, reach } of lands) {
        const lx = x - isl.x;
        const lz = z - isl.z;
        const d = Math.hypot(lx, lz);
        if (d > reach) continue;
        const off = d - coast(isl, Math.atan2(lz, lx));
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
        break;
      }
      const i = (py * S + px) * 4;
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const p = (v) => (v / WORLD / 2 + 0.5) * S;
  const clear = (x, z, r) => islands.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r);
  ctx.strokeStyle = INK;

  // Små bølger i blekk der det er åpent hav.
  const rnd = mulberry32(77);
  ctx.lineWidth = Math.max(1, m * 0.3);
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 70; i++) {
    const x = (rnd() * 1.8 - 0.9) * WORLD;
    const z = (rnd() * 1.8 - 0.9) * WORLD;
    if (!clear(x, z, 60)) continue;
    const w = m * 1.6;
    ctx.beginPath();
    ctx.arc(p(x) - w, p(z), w, Math.PI * 1.1, Math.PI * 1.9);
    ctx.arc(p(x) + w, p(z), w, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  // Kompassrosen i hjørnet, der vindpila dreier, med kurslinjer ut over havet.
  const [cx, cy, R] = [S - 13 * m, 13 * m, 9.5 * m];
  ctx.globalAlpha = 0.13;
  ctx.lineWidth = Math.max(1, m * 0.25);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.lineTo(cx + Math.cos(a) * S * 1.5, cy + Math.sin(a) * S * 1.5);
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

  // Dobbel blekkramme
  ctx.strokeStyle = INK;
  ctx.lineWidth = m * 0.8;
  ctx.strokeRect(m * 0.4, m * 0.4, S - m * 0.8, S - m * 0.8);
  ctx.lineWidth = m * 0.3;
  ctx.strokeRect(m * 1.7, m * 1.7, S - m * 3.4, S - m * 3.4);
  return cv;
}
