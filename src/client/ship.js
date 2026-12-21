// Prosedyrisk skipsmodell. Lokalt aksesystem: +Z er baugen, +X er babord, Y er opp.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cannonOffset, shipStats } from '../shared.js';

const LEN = 14;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

// t går fra 0 (akter) til 1 (baug).
const halfWidth = (t) =>
  Math.max(0.03, t < 0.35 ? lerp(1.8, 2.6, smooth(t / 0.35)) : 2.6 * Math.pow(1 - Math.pow((t - 0.35) / 0.65, 2.3), 0.9));
const deckY = (t) =>
  1.55 + 1.2 * Math.pow(Math.max(0, (t - 0.62) / 0.38), 2) + 1.3 * Math.pow(Math.max(0, (0.3 - t) / 0.3), 1.6);
const keelY = (t) => -1.3 + 2.0 * Math.pow(Math.max(0, (t - 0.72) / 0.28), 2) + 0.5 * Math.pow(Math.max(0, (0.15 - t) / 0.15), 2);
const zToT = (z) => (z + LEN / 2) / LEN;

function hullGeometry(hullColor, trimColor) {
  const NS = 30;
  const M = 10;
  const RING = 2 * M + 1;
  const pos = [];
  const col = [];
  const tar = new THREE.Color(0x241c18);
  const stripe = new THREE.Color(0xe2d3a6);
  const c = new THREE.Color();
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    const w = halfWidth(t);
    const dk = deckY(t);
    const kl = keelY(t);
    for (let j = -M; j <= M; j++) {
      const s = Math.abs(j) / M;
      const x = Math.sign(j) * w * Math.pow(Math.sin((s * Math.PI) / 2), 0.75);
      const y = kl + (dk - kl) * (1 - Math.pow(Math.cos((s * Math.PI) / 2), 1.2));
      pos.push(x, y, -LEN / 2 + LEN * t);
      if (s >= 0.89) c.copy(trimColor);
      else if (s >= 0.79) c.copy(stripe);
      else if (y < 0.25) c.copy(tar);
      else c.copy(hullColor);
      col.push(c.r, c.g, c.b);
    }
  }
  const idx = [];
  for (let i = 0; i < NS; i++) {
    for (let j = 0; j < RING - 1; j++) {
      const a = i * RING + j;
      idx.push(a, a + RING, a + 1, a + 1, a + RING, a + RING + 1);
    }
  }
  // Akterspeil
  const center = pos.length / 3;
  pos.push(0, (deckY(0) + keelY(0)) / 2, -LEN / 2);
  col.push(hullColor.r, hullColor.g, hullColor.b);
  for (let j = 0; j < RING - 1; j++) idx.push(center, j + 1, j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function deckGeometry() {
  const NS = 30;
  const pos = [];
  const uv = [];
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    const w = halfWidth(t) * 0.95;
    const y = deckY(t) - 0.42;
    const z = -LEN / 2 + LEN * t;
    pos.push(-w, y, z, w, y, z);
    uv.push(-w * 0.9, z * 0.25, w * 0.9, z * 0.25);
  }
  const idx = [];
  for (let i = 0; i < NS; i++) {
    const a = i * 2;
    // Rekkefølgen gir normaler som peker opp, så dekket synes ovenfra.
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Et råseil som buler framover. Bredden kan være ulik oppe og nede.
function sailGeometry(wTop, wBot, h, bulge) {
  const g = new THREE.PlaneGeometry(1, 1, 8, 6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5;
    const v = p.getY(i) + 0.5;
    const belly = Math.sin(Math.PI * u) * (0.3 + 0.7 * Math.sin(Math.PI * (0.1 + 0.75 * v)));
    // Underliket buer litt opp på midten.
    const foot = (1 - v) * Math.sin(Math.PI * u) * 0.35;
    p.setXYZ(i, (u - 0.5) * lerp(wBot, wTop, v), (v - 0.5) * h + foot, bulge * belly);
  }
  g.computeVertexNormals();
  return g;
}

let plankTexture;
function planks() {
  if (plankTexture) return plankTexture;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#a57f52';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = `rgba(${90 + Math.random() * 60},${60 + Math.random() * 40},30,0.25)`;
    ctx.fillRect(i * 16, 0, 16, 128);
    ctx.fillStyle = 'rgba(40,25,12,0.7)';
    ctx.fillRect(i * 16, 0, 1.5, 128);
    ctx.fillRect(i * 16, (i * 53) % 128, 16, 1.5);
  }
  plankTexture = new THREE.CanvasTexture(cv);
  plankTexture.wrapS = plankTexture.wrapT = THREE.RepeatWrapping;
  plankTexture.colorSpace = THREE.SRGBColorSpace;
  plankTexture.anisotropy = 4;
  return plankTexture;
}

const flagTextures = new Map();
function flagTexture(kind) {
  if (flagTextures.has(kind)) return flagTextures.get(kind);
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 80;
  const ctx = cv.getContext('2d');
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
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  flagTextures.set(kind, tex);
  return tex;
}

const MAT = {
  mast: new THREE.MeshStandardMaterial({ color: 0x4a3423, roughness: 0.85 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x1c1c20, roughness: 0.45, metalness: 0.7 }),
  rope: new THREE.LineBasicMaterial({ color: 0x1f1710, transparent: true, opacity: 0.75 }),
  glow: new THREE.MeshBasicMaterial({ color: 0xffc860 }),
  hull: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }),
};
MAT.glow.color.multiplyScalar(2.2); // lyser opp gjennom tonemappingen

const STYLE = {
  p: { hull: 0x5a3a22, cabin: 0x6b452a, sail: 0xf3ead2 },
  m: { hull: 0x7a5a36, cabin: 0x8a6a44, sail: 0xf5f1e6, trim: 0x2b5c8a },
  n: { hull: 0x1f2c44, cabin: 0x28395a, sail: 0xfbfaf5, trim: 0xd9b44a },
};

export function buildShip(kind, color, lv) {
  const style = STYLE[kind] || STYLE.p;
  const trim = new THREE.Color(kind === 'p' ? color : style.trim);
  const st = shipStats(lv);
  const root = new THREE.Group(); // posisjon og kurs
  const tilt = new THREE.Group(); // stamp og rull fra bølgene
  root.add(tilt);
  const owned = []; // geometri og materialer som må frigjøres med skipet
  const add = (geometry, material, cast = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    tilt.add(mesh);
    owned.push(geometry);
    return mesh;
  };

  // Skrog og dekk
  add(hullGeometry(new THREE.Color(style.hull), trim), MAT.hull);
  const deckMat = new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.9 });
  owned.push(deckMat);
  add(deckGeometry(), deckMat, false);

  // Kahytt akter med lysende vinduer
  const cabinMat = new THREE.MeshStandardMaterial({ color: style.cabin, roughness: 0.8 });
  owned.push(cabinMat);
  const cabinY = deckY(0.12) - 0.42;
  const cabin = new THREE.BoxGeometry(3.3, 1.5, 3.1).translate(0, cabinY + 0.75, -5.2);
  const roof = new THREE.BoxGeometry(3.7, 0.16, 3.5).translate(0, cabinY + 1.58, -5.2);
  const rails = [-1, 1].map((sx) => new THREE.BoxGeometry(0.12, 0.6, 3.5).translate(sx * 1.79, cabinY + 1.9, -5.2));
  rails.push(new THREE.BoxGeometry(3.7, 0.6, 0.12).translate(0, cabinY + 1.9, -6.9));
  add(mergeGeometries([cabin, roof, ...rails]), cabinMat);
  const glow = [-1, 0, 1].map((i) => new THREE.PlaneGeometry(0.6, 0.6).rotateY(Math.PI).translate(i * 0.95, cabinY + 0.85, -6.77));
  glow.push(new THREE.PlaneGeometry(0.5, 0.5).rotateY(Math.PI / 2).translate(1.66, cabinY + 0.9, -5.2));
  glow.push(new THREE.PlaneGeometry(0.5, 0.5).rotateY(-Math.PI / 2).translate(-1.66, cabinY + 0.9, -5.2));
  glow.push(new THREE.SphereGeometry(0.2, 8, 6).translate(1.7, cabinY + 2.6, -6.85));
  glow.push(new THREE.SphereGeometry(0.2, 8, 6).translate(-1.7, cabinY + 2.6, -6.85));
  add(mergeGeometries(glow), MAT.glow, false);

  // Master, rær og baugspryd
  const masts = [
    { z: 0.2, h: 15.5, sails: [{ y: 4.6, w: [6.6, 7.8], h: 5.0 }, { y: 9.9, w: [4.6, 6.2], h: 4.3 }] },
    { z: 4.3, h: 12.5, sails: [{ y: 4.2, w: [5.4, 6.6], h: 4.3 }, { y: 8.6, w: [3.8, 5.0], h: 3.5 }] },
  ];
  const spars = [];
  const sails = [];
  const ropes = [];
  const sailMat = new THREE.MeshStandardMaterial({ color: style.sail, roughness: 0.95, side: THREE.DoubleSide });
  const topMat = new THREE.MeshStandardMaterial({
    color: kind === 'p' ? trim.clone().lerp(new THREE.Color(0xffffff), 0.12) : style.sail,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  owned.push(sailMat, topMat);
  for (const m of masts) {
    const base = deckY(zToT(m.z)) - 0.42;
    spars.push(new THREE.CylinderGeometry(0.1, 0.24, m.h, 8).translate(0, base + m.h / 2, m.z));
    spars.push(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 10).translate(0, base + m.h * 0.66, m.z)); // mers
    m.sails.forEach((s, i) => {
      const cy = base + s.y;
      for (const [yy, ww] of [[cy + s.h / 2, s.w[0]], [cy - s.h / 2, s.w[1]]]) {
        spars.push(new THREE.CylinderGeometry(0.07, 0.07, ww + 0.6, 6).rotateZ(Math.PI / 2).translate(0, yy, m.z + 0.25));
      }
      const mesh = add(sailGeometry(s.w[0], s.w[1], s.h - 0.25, 1.5), i === 1 ? topMat : sailMat);
      mesh.position.set(0, cy, m.z + 0.32);
      sails.push(mesh);
    });
    // Vant ned til rekka og stag forover
    const top = base + m.h * 0.66;
    for (const sx of [-1, 1]) {
      for (const dz of [-1.3, -0.5]) {
        const t = zToT(m.z + dz);
        ropes.push(0, top, m.z, sx * halfWidth(t), deckY(t), m.z + dz);
      }
    }
  }
  const tip = new THREE.Vector3(0, 3.7, 10.6);
  spars.push(new THREE.CylinderGeometry(0.08, 0.16, 5.2, 6).rotateX(1.25).translate(0, 2.95, 8.25));
  const foreTop = deckY(zToT(4.3)) - 0.42 + 12.5;
  const mainTop = deckY(zToT(0.2)) - 0.42 + 15.5;
  ropes.push(0, foreTop, 4.3, tip.x, tip.y, tip.z, 0, mainTop, 0.2, 0, foreTop, 4.3, 0, mainTop, 0.2, 0, deckY(0.06) + 1.6, -6.8);
  add(mergeGeometries(spars), MAT.mast);
  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ropes, 3));
  tilt.add(new THREE.LineSegments(ropeGeo, MAT.rope));
  owned.push(ropeGeo);

  // Klyver: trekantseil fra baugsprydet til formasten
  const jib = new THREE.BufferGeometry();
  jib.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 3.9, 10.2, 0, foreTop - 2.2, 4.75, 0.5, 5.2, 7.2, 0.5, 5.2, 7.2, 0, foreTop - 2.2, 4.75, 0, 3.3, 5.0, 0, 3.9, 10.2, 0.5, 5.2, 7.2, 0, 3.3, 5.0], 3),
  );
  jib.computeVertexNormals();
  add(jib, sailMat);

  // Flagg i mastetoppen og vimpel på formasten
  const flagMat = new THREE.MeshStandardMaterial({ map: flagTexture(kind), roughness: 0.9, side: THREE.DoubleSide });
  owned.push(flagMat);
  const flag = add(new THREE.PlaneGeometry(2.6, 1.6, 6, 1).translate(1.3, 0, 0), flagMat, false);
  flag.position.set(0, mainTop - 0.9, 0.2);
  const pennant = new THREE.BufferGeometry();
  pennant.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.35, 0, 0, -0.35, 0, 3.2, 0, 0], 3));
  pennant.computeVertexNormals();
  const pennantMat = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.9, side: THREE.DoubleSide });
  owned.push(pennantMat);
  const pennantMesh = add(pennant, pennantMat, false);
  pennantMesh.position.set(0, foreTop - 0.4, 4.3);

  // Kanoner: løp over rekka, antall følger oppgraderingen
  const guns = [];
  for (const sx of [1, -1]) {
    for (let i = 0; i < st.cannons; i++) {
      const z = cannonOffset(i, st.cannons);
      const t = zToT(z);
      const x = sx * (halfWidth(t) - 0.25);
      const y = deckY(t) + 0.22;
      guns.push(new THREE.CylinderGeometry(0.17, 0.25, 1.7, 8).rotateZ((-sx * Math.PI) / 2).translate(x, y, z));
      guns.push(new THREE.BoxGeometry(0.9, 0.5, 0.7).translate(x - sx * 0.5, y - 0.4, z));
    }
  }
  add(mergeGeometries(guns), MAT.iron);

  return {
    root,
    tilt,
    sails,
    flag,
    pennant: pennantMesh,
    labelY: mainTop + 3.5,
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
