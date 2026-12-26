// Himmel, lys og øyer.
import * as THREE from 'three';
import { toon } from './toon.js';
import { sceneColor } from './pixel.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD, mulberry32, coast } from '../shared.js';

const SUN_ELEVATION = 24;
const SUN_AZIMUTH = 215;

const SKY_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSky[5]; // horisont → topp
uniform vec3 uFar[4]; // fjerne skyer, skygge → lys
uniform vec3 uNear[5]; // nære skyer, skygge → lys
uniform vec3 uGold[5]; // nære skyer mot sola
uniform vec3 uSea;
varying vec3 vDir;

const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
const float TAU = 6.2831853;

vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
// Støy rundt horisonten som går opp i seg selv etter n celler.
float ringNoise(float x, float n, float seed) {
  x *= n;
  float i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash3(vec3(mod(i, n), seed, 1.0)).x, hash3(vec3(mod(i + 1.0, n), seed, 1.0)).x, f);
}

// En skybanke bygd av runde dotter. x går 0–1 rundt horisonten, y er høyden i radianer.
// Gir lysheten 0–1 i skyen, eller -1 utenfor.
float bank(float x, float y, float n, float height, float seed, vec2 sun) {
  float shade = -1.0, front = -1.0;
  // Rufsete omriss i stedet for perfekte sirkler.
  float rag = ringNoise(x + y * 0.31, n * 14.0, seed + 11.0) - 0.5;
  y += rag * 0.012;
  x += (ringNoise(x - y * 0.27, n * 17.0, seed + 13.0) - 0.5) * 0.0022;
  for (int o = 0; o < 3; o++) {
    float cells = n * exp2(float(o));
    float size = TAU / cells;
    vec2 q = vec2(x * cells, y / size);
    vec2 id = floor(q);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 c = id + vec2(float(i), float(j));
        if (c.y < -1.0) continue;
        vec3 r = hash3(vec3(mod(c.x, cells), c.y + 7.0, seed + float(o) * 17.0));
        vec2 m = c + 0.2 + 0.6 * r.xy;
        // Omrisset: høye tårn der støyen er høy, åpen himmel der den er lav.
        float at = m.x / cells;
        float top = height * smoothstep(0.38, 0.95, ringNoise(at, 11.0, seed) * 0.72 + ringNoise(at, 31.0, seed + 3.0) * 0.38);
        if (m.y * size > top) continue;
        vec2 d = (q - m) / (0.62 + 0.3 * r.z);
        float z2 = 1.0 - dot(d, d);
        if (z2 <= 0.0) continue;
        float z = sqrt(z2);
        float f = z * size + r.z * size * 0.35 - m.y * size * 0.3;
        if (f < front) continue;
        front = f;
        shade = clamp(0.36 + 0.5 * dot(d, sun) + 0.42 * (y / max(top, 0.02) - 0.5), 0.0, 1.0);
      }
    }
  }
  return shade;
}

void main() {
  vec3 dir = normalize(vDir);
  ivec2 px = ivec2(mod(gl_FragCoord.xy, 4.0));
  float dith = (BAYER[px.y * 4 + px.x] + 0.5) / 16.0;
  float y = asin(dir.y);
  if (y < -0.0015) { gl_FragColor = vec4(uSea, 1.0); return; }
  float az = atan(dir.x, dir.z) / TAU + 0.5;
  float sunAz = atan(uSunDir.x, uSunDir.z) / TAU + 0.5;
  float side = fract(sunAz - az + 0.5) - 0.5;
  float warm = 1.0 - smoothstep(0.05, 0.24, abs(side));

  // Himmelen: flate bånd med hakkete kanter.
  float wob = (ringNoise(az, 60.0, 5.0) - 0.5) * 0.03 + (ringNoise(az, 210.0, 9.0) - 0.5) * 0.012;
  float band = clamp(pow(max(y + wob * smoothstep(0.02, 0.2, y), 0.0) / 1.1, 0.62) * 5.0, 0.0, 3.999);
  float bf = floor(band);
  vec3 col = uSky[int(bf) + (smoothstep(0.82, 1.0, band - bf) > dith ? 1 : 0)];

  // Tynne slør høyt oppe.
  float wisp = ringNoise(az + y * 0.12 + uTime * 0.0006, 19.0, 21.0) * ringNoise(az * 1.0 + uTime * 0.0006, 47.0, floor(y * 34.0) + 40.0);
  if (y > 0.42 && y < 0.95 && wisp > 0.5) col = uFar[2];

  vec2 sun = normalize(vec2(sign(side) * min(abs(side) * 9.0, 1.0), 0.75));
  float s = bank(fract(az + uTime * 0.0004), y, 58.0, 0.3, 61.0, sun);
  if (s >= 0.0) {
    float v = s * 3.999, f = floor(v);
    col = uFar[min(int(f) + (smoothstep(0.75, 1.0, v - f) > dith ? 1 : 0), 3)];
  }
  s = bank(fract(az + uTime * 0.0009), y, 64.0, 0.2, 23.0, sun);
  if (s >= 0.0) {
    float v = s * 4.999, f = floor(v);
    int k = min(int(f) + (smoothstep(0.75, 1.0, v - f) > dith ? 1 : 0), 4);
    col = warm > dith ? uGold[k] : uNear[k];
  }
  // Lys stripe helt nede ved havkanten.
  if (y < 0.006) col = uSky[0];

  // Sola: en rund skive.
  float disc = dot(dir, uSunDir);
  if (disc > 0.9988 && s < 0.0) col = uNear[4];
  gl_FragColor = vec4(col, 1.0);
}
`;

export const FAR_SEA = '#25528a'; // havet ute ved horisonten

export function createSky(scene) {
  const sunDir = new THREE.Vector3().setFromSphericalCoords(
    1,
    THREE.MathUtils.degToRad(90 - SUN_ELEVATION),
    THREE.MathUtils.degToRad(SUN_AZIMUTH),
  );
  const colors = (...hex) => ({ value: hex.map(sceneColor) });
  const material = new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir },
      uSky: colors('#f9e6a8', '#a6dbb8', '#74c0a8', '#4a9f98', '#2f7c80'),
      uFar: colors('#4a9f98', '#74c0a8', '#a6dbb8', '#d3efc8'),
      uNear: colors('#a08597', '#b8a98c', '#d8cfae', '#f9e6a8', '#fdf4d3'),
      uGold: colors('#a08597', '#f59a7a', '#f7c977', '#f9e6a8', '#fdf4d3'),
      uSea: { value: sceneColor(FAR_SEA) },
    },
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material);
  dome.frustumCulled = false;
  dome.renderOrder = 1; // etter alt det faste, så skyene bare regnes ut der himmelen synes
  scene.add(dome);

  // Varm sol, og lilla skygger fra himmelen og havet.
  const sun = new THREE.DirectionalLight(0xffdca0, 4.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -75;
  sc.right = sc.top = 75;
  sc.near = 1;
  sc.far = 500;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xa99ae0, 0x6a4a80, 1.9));

  return {
    sunDir,
    update(t, focus) {
      material.uniforms.uTime.value = t;
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 220);
    },
  };
}

const BEACH_Y = 2.5;

// Landskapene: hvor stor del av øya åsen dekker, hvor høy den er (andel av r) og fargene på marka.
const LANDS = {
  spruce: { hill: 0.62, high: 0.25, grass: 0x86b03c, forest: 0x3f7a38, rock: 0x747a8c },
  autumn: { hill: 0.62, high: 0.22, grass: 0xc9a83c, forest: 0xa8642c, rock: 0x7a5c7f },
  palm: { hill: 0.46, high: 0.16, grass: 0x9cc84a, forest: 0x54993f, rock: 0xa8794f },
  sand: { hill: 0.4, high: 0.03, grass: 0xc6c66a, forest: 0x9cb84a, rock: 0xb8a98c },
  mesa: { hill: 0.74, high: 0.24, grass: 0x8cb044, forest: 0x54993f, rock: 0xb0683a },
  volcano: { hill: 0.72, high: 0.5, grass: 0x6f9a3c, forest: 0x4a3a4c, rock: 0x4a3a4c },
};
const landOf = (isl) => LANDS[isl.land] || LANDS.spruce;
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

// Høydeprofil for en øy i lokale koordinater. Den følger kystlinjen serveren stopper skipene ved.
export function islandShape(isl) {
  if (isl.twin) {
    const west = islandShape(isl.twin);
    return (x, z) => west(-x, z);
  }
  const rnd = mulberry32(isl.seed);
  const p1 = rnd() * 6.28;
  const p2 = rnd() * 6.28;
  const p3 = rnd() * 6.28;
  const { hill: HILL, high } = landOf(isl); // innenfor HILL ligger åsen, utenfor en bred sandstrand
  const hill = isl.r * high * (0.85 + rnd() * 0.3);
  // Åsen har to–tre topper som ikke ligger midt på øya. Én spiss, lys kjegle ser ut som et isfjell.
  const tops = [];
  for (let i = 0, n = 2 + Math.floor(rnd() * 2); i < n; i++) {
    let a = rnd() * 6.28;
    // Toppene legger seg der øya er bred, ikke innerst i en bukt.
    for (let k = 0; k < 3; k++) {
      const b = rnd() * 6.28;
      if (coast(isl, b) > coast(isl, a)) a = b;
    }
    const d = coast(isl, a) * (i === 0 ? 0.12 : 0.2 + rnd() * 0.2);
    tops.push([Math.cos(a) * d, Math.sin(a) * d, isl.r * (0.13 + rnd() * 0.09), i === 0 ? 1 : 0.55 + rnd() * 0.4]);
  }
  const SHORE = 0.1; // strandkanten stiger bratt opp av sjøen
  return (x, z) => {
    const d = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const edge = coast(isl, ang);
    const t = d / edge;
    if (t >= 1) return Math.max(-5, (edge - d) * 0.45);
    // Sanden ligger over de høyeste bølgene (BEACH_Y), så stranda er tørr og synlig.
    if (t > 1 - SHORE) return ((1 - t) / SHORE) * BEACH_Y;
    const dunes = 0.35 * Math.sin(x * 0.31 + p2) * Math.cos(z * 0.27 + p3);
    if (t > HILL) return BEACH_Y + ((1 - SHORE - t) / (1 - SHORE - HILL)) * 0.9 + dunes * Math.min(1, (1 - SHORE - t) * 12);
    const bumps =
      1 + 0.2 * Math.sin(x * 0.19 + p3) * Math.cos(z * 0.16 + p1) + 0.1 * Math.sin(x * 0.47 + p2) * Math.sin(z * 0.41 + p3);
    const u = t / HILL;
    const base = BEACH_Y + 0.9;
    if (isl.land === 'volcano') {
      // Furede sider opp til et krater med glødende bunn.
      const RIM = 0.17;
      const cone = (v) => hill * (1 - v) ** 1.35;
      const h = u < RIM ? cone(RIM) - (1 - u / RIM) * hill * 0.2 : cone(u) * (1 + 0.16 * Math.sin(ang * 9 + p1) * Math.min(1, (1 - u) * 3) * Math.min(1, (u - RIM) * 5));
      return base + h;
    }
    if (isl.land === 'mesa') {
      // Platå med stupbratte sider, i to trinn.
      const wobble = u + 0.05 * Math.sin(ang * 6 + p2);
      return base + hill * (0.62 * ease((1 - wobble) * 7) + 0.38 * ease((0.55 - wobble) * 8)) * (0.94 + 0.06 * bumps);
    }
    const k = Math.min(1, (1 - u) * 2.2);
    let ridge = 0.3;
    for (const [tx, tz, w, amp] of tops) ridge = Math.max(ridge, amp * Math.exp(-((x - tx) ** 2 + (z - tz) ** 2) / (2 * w * w)));
    return base + dunes * (1 - k) + hill * ease(k) * ridge * bumps;
  };
}

// Fargen på marka ut fra høyde og helning. Kartet bruker den samme, og får den som [r, g, b] i sRGB.
const SAND = 0xf0cd8a;
const WET = 0xd0a468;
export function landHex(name, h, slope) {
  const land = LANDS[name] || LANDS.spruce;
  if (h < 0.8) return WET;
  if (h < 2.8) return SAND;
  if (slope > 1.05 && h > 3.8) return land.rock;
  if (h < 3.2) return mix(SAND, land.grass, (h - 2.8) / 0.4);
  return h < 5 ? land.grass : mix(land.grass, land.forest, Math.min(1, (h - 5) / 6));
}
export function landColor(name, h, slope) {
  const hex = landHex(name, h, slope);
  return [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function islandGeometry(isl, height, rnd) {
  const RINGS = isl.r > 90 ? 40 : 26;
  const SEGS = isl.r > 90 ? 240 : 96; // nok til at bukter og odder får skarpe omriss
  const pos = [];
  const col = [];
  const c = new THREE.Color();
  for (let i = 0; i <= RINGS; i++) {
    for (let j = 0; j < SEGS; j++) {
      const jitter = i === 0 ? 0 : 0.35;
      const a = ((j + (rnd() - 0.5) * jitter) / SEGS) * Math.PI * 2;
      const r = (coast(isl, a) * 1.06 + 5) * ((i + (rnd() - 0.5) * jitter) / RINGS);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = height(x, z);
      pos.push(x, h, z);
      const slope = Math.hypot(height(x + 0.8, z) - h, height(x, z + 0.8) - h) / 0.8;
      c.setHex(landHex(isl.land, h, slope));
      c.multiplyScalar(0.92 + rnd() * 0.16);
      col.push(c.r, c.g, c.b);
    }
  }
  const idx = [];
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SEGS; j++) {
      const a = i * SEGS + j;
      const b = i * SEGS + ((j + 1) % SEGS);
      idx.push(a, b, a + SEGS, b, b + SEGS, a + SEGS); // mot klokka sett ovenfra, så oversiden tegnes
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.translate(isl.x, 0, isl.z);
  return g;
}

// Ett palmeblad: en stripe som bøyer seg utover og ned, med V-formet tverrsnitt.
function frondGeometry(len) {
  const N = 6;
  const pos = [];
  let out = 0;
  let y = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const w = 0.85 * Math.sin(Math.PI * (0.12 + 0.88 * t));
    pos.push(-w, y, out, 0, y + 0.22, out, w, y, out);
    const phi = 0.55 - 1.7 * t;
    out += Math.cos(phi) * (len / N);
    y += Math.sin(phi) * (len / N);
  }
  const idx = [];
  for (let i = 0; i < N; i++) {
    const a = i * 3;
    idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  // Mørk innerst mot stammen, lys grønn ytterst.
  const col = [];
  const c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    c.set(0x1f5a38).lerp(new THREE.Color(0xa6d048), i / N);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function addPalm(x, y, z, rnd, trunks, leaves) {
  const h = 7 + rnd() * 5;
  const lean = rnd() * 6.28;
  const off = 1.2 + rnd() * 2.2;
  const top = new THREE.Vector3(x + Math.cos(lean) * off, y + h, z + Math.sin(lean) * off);
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(x, y - 0.5, z),
    new THREE.Vector3(x, y + h * 0.6, z),
    top,
  );
  trunks.push(new THREE.TubeGeometry(curve, 6, 0.32, 5));
  const count = 7 + Math.floor(rnd() * 3);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const g = frondGeometry(4.2 + rnd() * 1.8);
    m.makeRotationY((i / count) * 6.28 + rnd() * 0.5);
    m.setPosition(top);
    leaves.push(g.applyMatrix4(m));
  }
}

function addRock(x, y, z, size, rnd, rocks) {
  const g = new THREE.IcosahedronGeometry(size, 1);
  const p = g.attributes.position;
  // Samme forskyvning for sammenfallende hjørner, ellers sprekker flatene opp.
  for (let i = 0; i < p.count; i++) {
    const s = 0.8 + 0.4 * Math.abs(Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7));
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.7, p.getZ(i) * s);
  }
  g.rotateY(rnd() * 6.28);
  g.translate(x, y, z);
  rocks.push(g);
}

// Gir en geometri én farge, så mange småting kan slås sammen til ett nett med hjørnefarger.
function tinted(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const c = new THREE.Color(hex);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

// Løvtre eller busk: en kantete krone, og en kort stamme om den er høy nok til å synes.
function addTree(x, y, z, size, rnd, props, [dark, light] = [0x2c6a28, 0x58a238]) {
  const trunk = size > 1.8 ? 1.2 + rnd() * 2.2 : 0;
  if (trunk) props.push(tinted(new THREE.CylinderGeometry(0.28, 0.4, trunk + 1, 5), 0x5d4326).translate(x, y + trunk / 2, z));
  const crown = new THREE.IcosahedronGeometry(size, 0).scale(1, 0.78, 1).rotateY(rnd() * 6.28);
  props.push(tinted(crown, mix(dark, light, rnd())).translate(x, y + trunk + size * 0.55, z));
}

// Gran: kjegler i etasjer. De fleste er mørkegrønne, noen få har høstfarger.
function addSpruce(x, y, z, h, rnd, props) {
  const autumn = rnd();
  const [dark, light] = autumn < 0.1 ? [0x9a4a1c, 0xd9822e] : autumn < 0.18 ? [0xa87420, 0xe6b83a] : [0x1d4a3a, 0x4f8a42];
  props.push(tinted(new THREE.CylinderGeometry(0.25, 0.35, 1.8, 5), 0x5a3a26).translate(x, y + 0.6, z));
  const FLOORS = 5;
  const wide = h * (0.23 + rnd() * 0.06);
  for (let i = 0; i < FLOORS; i++) {
    const k = i / FLOORS;
    const cone = new THREE.ConeGeometry(wide * (1 - k * 0.8), h * 0.34, 7).rotateY(rnd() * 6.28);
    props.push(tinted(cone, mix(dark, light, k * 0.8 + rnd() * 0.2)).translate(x, y + 1 + h * (0.14 + k * 0.72), z));
  }
}

// Sekskantet basaltsøyle med lys topp.
function addColumn(x, y, z, r, h, rnd, props) {
  const turn = rnd() * 0.5;
  props.push(tinted(new THREE.CylinderGeometry(r, r * 1.04, h, 6).rotateY(turn), mix(0x4a4660, 0x77748a, rnd())).translate(x, y + h / 2 - 1.5, z));
  props.push(tinted(new THREE.CylinderGeometry(r * 0.94, r, 0.3, 6).rotateY(turn), mix(0xb0a898, 0xd8cfb0, rnd())).translate(x, y + h - 1.4, z));
}

// Saltak: trekantet prisme med mønet langs x. w er lengden, d dybden og h høyden.
function gable(w, d, h) {
  const [x, z] = [w / 2, d / 2];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    -x, 0, z, x, 0, z, x, h, 0, -x, 0, z, x, h, 0, -x, h, 0,
    x, 0, -z, -x, 0, -z, -x, h, 0, x, 0, -z, -x, h, 0, x, h, 0,
    x, 0, z, x, 0, -z, x, h, 0, -x, 0, -z, -x, 0, z, -x, h, 0,
    -x, 0, -z, x, 0, -z, x, 0, z, -x, 0, -z, x, 0, z, -x, 0, z,
  ], 3));
  return g;
}

const ROOFS = [[0xc8502e, 0x9a3626], [0xd9682f, 0xa8442a], [0xe09a3e, 0xb06a2c]];

// Hus i to etasjer med grunnmur av stein, bindingsverk, tegltak, ark og pipe. Døra vender ut mot sjøen.
function addHouse(x, y, z, rot, rnd, props, chimneys) {
  const w = 4.6 + rnd() * 1.8;
  const d = 3.8 + rnd() * 0.8;
  const wall = 2.6 + (rnd() < 0.45 ? 1.8 : 0);
  const [tile, edge] = ROOFS[Math.floor(rnd() * ROOFS.length)];
  const put = (g) => props.push(g.rotateY(rot).translate(x, y, z));
  const box = (sx, sy, sz, color, px, py, pz) => put(tinted(new THREE.BoxGeometry(sx, sy, sz), color).translate(px, py, pz));
  box(w + 0.5, 5, d + 0.5, 0x9a8f88, 0, -1.8, 0); // grunnmuren går ned i skråningen
  box(w, wall, d, 0xf0e2bc, 0, 0.7 + wall / 2, 0);
  const top = 0.7 + wall;
  for (const sx of [-1, 0, 1]) box(0.22, wall, 0.12, 0x5a3426, sx * (w / 2 - 0.12), 0.7 + wall / 2, d / 2 + 0.03);
  box(w, 0.22, 0.12, 0x5a3426, 0, top - 0.15, d / 2 + 0.03);
  // Taket ligger i trappetrinn av teglrader, så radene synes som mørke striper.
  const rise = d * 0.62;
  put(tinted(gable(w + 0.9, d + 1.2, rise), tile).translate(0, top - 0.25, 0));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const k = i / 4;
      box(w + 0.98, 0.16, 0.2, edge, 0, top - 0.17 + rise * k, side * (d / 2 + 0.6) * (1 - k));
    }
  }
  // Ark på framsiden
  if (w > 5.2) {
    put(tinted(new THREE.BoxGeometry(1.2, 1.2, 1.4), 0xf0e2bc).translate(-w * 0.2, top + rise * 0.36, d * 0.3));
    put(tinted(gable(1.7, 1.6, 0.8).rotateY(Math.PI / 2), tile).translate(-w * 0.2, top + rise * 0.36 + 0.6, d * 0.32));
    box(0.6, 0.6, 0.1, 0x2b3a58, -w * 0.2, top + rise * 0.4, d * 0.3 + 0.72);
  }
  box(1, 1.7, 0.16, 0x2f6a5c, w * 0.02 + 0.8, 1.45, d / 2 + 0.05);
  for (const wx of [-w * 0.27, w * 0.4]) {
    for (let wy = 1.9; wy < top - 0.4; wy += 1.9) {
      box(0.95, 1, 0.12, 0xb0683a, wx, wy, d / 2 + 0.04);
      box(0.68, 0.74, 0.14, 0x2b3a58, wx, wy, d / 2 + 0.07);
    }
  }
  box(0.8, rise + 1.4, 0.8, 0xa89a92, w * 0.32, top + rise * 0.6, -d * 0.16);
  box(1, 0.3, 1, 0x7a4a3a, w * 0.32, top + rise * 1.1 + 0.75, -d * 0.16);
  const [cx, cz] = [w * 0.32, -d * 0.16];
  chimneys.push([x + cx * Math.cos(rot) + cz * Math.sin(rot), y + top + rise * 1.1 + 1.2, z - cx * Math.sin(rot) + cz * Math.cos(rot)]);
}

// Markedsbod med stripete duk.
function addStall(x, y, z, rot, rnd, props) {
  const put = (g) => props.push(g.rotateY(rot).translate(x, y, z));
  for (let i = 0; i < 6; i++) {
    put(tinted(new THREE.BoxGeometry(0.5, 0.12, 2.4).rotateX(0.35), i % 2 ? 0xfdf4d3 : 0x1f979b).translate(-1.25 + i * 0.5, 2.5, 0));
  }
  for (const sx of [-1.4, 1.4]) for (const sz of [-0.9, 0.9]) put(tinted(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 4), 0x5a3426).translate(sx, 1.2, sz));
  put(tinted(new THREE.BoxGeometry(2.6, 0.9, 1), 0xa8683a).translate(0, 0.45, 0));
  for (let i = 0; i < 5; i++) put(tinted(new THREE.IcosahedronGeometry(0.24, 0), [0xe8604a, 0xffd34f, 0x8cc04a][i % 3]).translate(-1 + i * 0.5, 1.05, rnd() * 0.5 - 0.2));
}

// Robåt med toftene synlige.
function addRowboat(x, y, z, rot, props) {
  const put = (g) => props.push(g.rotateY(rot).translate(x, y, z));
  put(tinted(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.05, 0.85, 2.5), 0xf0e2bc).translate(0, 0.8, 0));
  put(tinted(new THREE.TorusGeometry(1, 0.11, 4, 12).rotateX(Math.PI / 2).scale(1.05, 1, 2.5), 0xa8442a).translate(0, 0.82, 0));
  put(tinted(new THREE.CircleGeometry(0.95, 10).rotateX(-Math.PI / 2).scale(1, 1, 2.45), 0x6a3f28).translate(0, 0.55, 0));
  for (const dz of [-1, 0.1, 1.1]) put(tinted(new THREE.BoxGeometry(1.7, 0.12, 0.4), 0xcf7d3c).translate(0, 0.75, dz));
}

// Brygge fra stranda og ut i vannet, med stolper og litt last ved landfestet.
function addPier(isl, a, from, to, rnd, props) {
  const len = to - from;
  const rot = Math.PI / 2 - a; // lokal +z peker ut fra øya
  const put = (g) => props.push(g.rotateY(rot).translate(isl.x + Math.cos(a) * from, 0, isl.z + Math.sin(a) * from));
  put(tinted(new THREE.BoxGeometry(2.6, 0.3, len), 0x8a6a45).translate(0, BEACH_Y + 0.35, len / 2));
  for (let d = len; d > 1; d -= 3.4) {
    for (const side of [-1.2, 1.2]) put(tinted(new THREE.CylinderGeometry(0.22, 0.22, 6.6, 5), 0x5d4326).translate(side, BEACH_Y - 2.3, d - 0.3));
  }
  for (let i = 0; i < 4; i++) {
    const size = 0.9 + rnd() * 0.6;
    const g = i % 2 ? new THREE.CylinderGeometry(size * 0.5, size * 0.5, size * 1.2, 7) : new THREE.BoxGeometry(size, size, size);
    put(tinted(g.rotateY(rnd() * 3), i % 2 ? 0x6b4526 : 0xa07a48).translate((i < 2 ? -1 : 1) * (2.4 + rnd() * 1.6), BEACH_Y + 0.9, -2 - rnd() * 4));
  }
}

// Murt fyrtårn på en steinsokkel, med galleri og kobberkuppel. Lykta er et eget nett som lyser.
function addLighthouse(x, y, z, rnd, props, lamps) {
  const put = (g, color) => props.push(tinted(g, color).translate(x, y, z));
  const H = 13;
  put(new THREE.CylinderGeometry(3.3, 3.6, 5, 10).translate(0, -0.4, 0), 0xa89a92);
  put(new THREE.CylinderGeometry(3.5, 3.5, 0.4, 10).translate(0, 2.2, 0), 0xd8cfae);
  put(new THREE.CylinderGeometry(1.9, 2.8, H - 2, 10).translate(0, 2 + (H - 2) / 2, 0), 0xf6ecd0);
  // Bar mur her og der, og små vinduer.
  for (let i = 0; i < 16; i++) {
    const a = rnd() * 6.28;
    const h = 3.2 + rnd() * (H - 5);
    const r = 2.8 - ((h - 2) / (H - 2)) * 0.9;
    put(new THREE.BoxGeometry(0.9, 0.4, 0.2).translate(0, h, r - 0.03).rotateY(a), 0xb8a08c);
  }
  for (const [a, h] of [[0.4, 5.4], [2.5, 8], [4.6, 6.6], [5.8, 10]]) {
    const r = 2.8 - ((h - 2) / (H - 2)) * 0.9;
    put(new THREE.BoxGeometry(0.95, 1.3, 0.3).translate(0, h, r - 0.05).rotateY(a), 0xb0683a);
    lamps.push(new THREE.BoxGeometry(0.6, 0.95, 0.34).translate(0, h, r - 0.03).rotateY(a).translate(x, y, z));
  }
  put(new THREE.CylinderGeometry(3, 2.2, 0.8, 10).translate(0, H + 0.2, 0), 0x6a4a4a);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.28;
    put(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 4).translate(Math.cos(a) * 2.8, H + 1.1, Math.sin(a) * 2.8), 0x3a1f26);
  }
  put(new THREE.TorusGeometry(2.8, 0.09, 4, 14).rotateX(Math.PI / 2).translate(0, H + 1.7, 0), 0x3a1f26);
  lamps.push(new THREE.CylinderGeometry(1.35, 1.35, 2.3, 8).translate(x, y + H + 1.7, z));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28;
    put(new THREE.CylinderGeometry(0.09, 0.09, 2.4, 4).translate(Math.cos(a) * 1.5, H + 1.7, Math.sin(a) * 1.5), 0x3a1f26);
  }
  put(new THREE.SphereGeometry(1.9, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, H + 2.9, 0), 0x9a3626);
  put(new THREE.IcosahedronGeometry(0.35, 0).translate(0, H + 5, 0), 0xffd34f);
}

// Skipsvrak i strandkanten: kjøl, spant som stikker opp, og en knekt mast.
function addWreck(x, y, z, rot, rnd, props) {
  const m = new THREE.Matrix4().makeRotationY(rot).multiply(new THREE.Matrix4().makeRotationZ(0.3)).setPosition(x, y, z);
  const put = (g) => props.push(tinted(g, 0x4b3a2a).applyMatrix4(m));
  put(new THREE.BoxGeometry(0.5, 0.5, 13));
  for (let i = -2; i <= 3; i++) {
    const r = 2.5 - Math.abs(i - 0.5) * 0.35;
    // Halvring som åpner seg oppover. Noen spant er brukket av.
    const arc = Math.PI * (rnd() < 0.35 ? 0.45 + rnd() * 0.25 : 1);
    put(new THREE.TorusGeometry(r, 0.2, 4, 7, arc).rotateZ(Math.PI).translate(0, r, i * 2));
  }
  put(new THREE.CylinderGeometry(0.28, 0.36, 7, 6).rotateX(0.5).translate(0, 3.4, 2.5));
}

// Øyene blekner bare svakt mot horisonten. Med full tåke blir de hvite som isfjell.
function hazy(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        float haze = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze * 0.3);
      #endif`,
    );
  };
  return material;
}

const AUTUMN = [[0xa85a1c, 0xe08a2e], [0x9a3626, 0xe8604a], [0xc08a20, 0xf0c848]];

export function createIslands(islands) {
  const group = new THREE.Group();
  const chimneys = []; // pipene det kommer røyk fra
  const ground = [];
  const trunks = [];
  const leaves = [];
  const rocks = [];
  const reefs = [];
  const props = [];
  const lamps = [];
  const lava = [];
  const craters = []; // vulkanene, som det ryker av hele tiden
  for (const isl of islands) {
    const rnd = mulberry32(isl.seed + 7);
    const height = islandShape(isl);
    const land = landOf(isl);
    const raw = (a, d) => [Math.cos(a) * d, Math.sin(a) * d];
    // Avstander på land måles som på en rund øy med strand ved 0.9 r, og trekkes sammen der kysten går inn.
    const at = (a, d) => raw(a, (d * coast(isl, a)) / (isl.r * 0.9));
    const steep = (x, z) => Math.hypot(height(x + 1, z) - height(x, z), height(x, z + 1) - height(x, z)) > 1;
    let area = 0; // andel av en rund øy med samme radius
    for (let i = 0; i < 32; i++) area += coast(isl, (i / 32) * 6.283) ** 2 / isl.r ** 2 / 32;
    ground.push(islandGeometry(isl, height, rnd));
    const tropic = isl.land === 'palm' || isl.land === 'sand';
    const palms = tropic ? Math.floor(isl.r / 1.7) : isl.land === 'mesa' ? 6 : 0;
    for (let i = 0; i < palms; i++) {
      const [x, z] = at(rnd() * 6.28, isl.r * (0.4 + rnd() * 0.36));
      const y = height(x, z);
      // Palmene står bare på tørr sand, aldri i vannkanten eller ute i sjøen.
      if (y >= BEACH_Y && y < 6) addPalm(isl.x + x, y, isl.z + z, rnd, trunks, leaves);
    }
    const stones = 4 + Math.floor(rnd() * 5);
    for (let i = 0; i < stones; i++) {
      const [x, z] = at(rnd() * 6.28, isl.r * (0.45 + rnd() * 0.55));
      addRock(isl.x + x, height(x, z), isl.z + z, 1.2 + rnd() * 2.6, rnd, rocks);
    }

    // Skjærene: et par kantete tinder på en bred fot, blanke og mørke nederst.
    for (const k of isl.rocks) {
      addRock(k.x, -0.2, k.z, k.r * 1.15, rnd, reefs);
      for (let i = 0; i < 3; i++) {
        const tall = k.r * (i ? 1 + rnd() * 0.8 : 2.2 + rnd() * 0.6);
        const spire = new THREE.ConeGeometry(k.r * (i ? 0.45 : 0.62), tall, 5).rotateX((rnd() - 0.5) * 0.5).rotateZ((rnd() - 0.5) * 0.5).rotateY(rnd() * 6);
        const off = i ? k.r * 0.55 : k.r * 0.1;
        reefs.push(spire.toNonIndexed().translate(k.x + Math.cos(i * 2.6 + k.r) * off, tall * 0.42, k.z + Math.sin(i * 2.6 + k.r) * off));
      }
    }

    // Landsbyen ligger der stranda er smalest, så brygga når ut i vannet. Resten av øya bygges rundt den.
    let va = 0;
    for (let i = 0, best = Infinity; i < 40; i++) {
      const a = rnd() * 6.28;
      const d = coast(isl, a);
      if (d < best) [best, va] = [d, a];
    }
    const village = isl.r > 36 && isl.land !== 'volcano' && isl.land !== 'mesa';
    const fromVillage = (a) => Math.abs(Math.atan2(Math.sin(a - va), Math.cos(a - va)));
    const houses = [];
    if (village) {
      const shore = coast(isl, va);
      addPier(isl, va, shore * 0.85, shore + 1, rnd, props);
      // Husene klatrer oppover åsen i rader, tettest nede ved brygga.
      const want = Math.min(10, 3 + Math.floor(isl.r / 7));
      for (let i = 0; i < 140 && houses.length < want; i++) {
        const a = va + (rnd() - 0.5) * 2;
        const [x, z] = at(a, isl.r * (0.24 + rnd() * 0.42));
        const y = height(x, z);
        if (y < BEACH_Y + 0.2 || steep(x, z) || houses.some((h) => Math.hypot(h[0] - x, h[1] - z) < 7.4)) continue;
        houses.push([x, z]);
        addHouse(isl.x + x, y, isl.z + z, Math.PI / 2 - a + (rnd() - 0.5) * 0.7, rnd, props, chimneys);
      }
      const sa = va + 0.16;
      const [sx, sz] = at(sa, isl.r * 0.7);
      if (houses.every((h) => Math.hypot(h[0] - sx, h[1] - sz) > 4.5)) addStall(isl.x + sx, height(sx, sz), isl.z + sz, Math.PI / 2 - sa, rnd, props);
      // Én robåt dratt opp på stranda
      const [bx, bz] = at(va - 0.3, isl.r * 0.8);
      addRowboat(isl.x + bx, height(bx, bz) - 0.1, isl.z + bz, Math.PI / 2 - va + 0.4, props);
    }
    const free = (x, z, d) => houses.every((h) => Math.hypot(h[0] - x, h[1] - z) > d);

    // Basaltsøyler: en vegg rundt foten av åsen, og en klynge eller to ute i strandkanten.
    for (let k = 0, n = tropic ? 0 : 2 + Math.floor(rnd() * 2); k < n; k++) {
      const from = va + 0.9 + rnd() * 4;
      const span = 0.5 + rnd() * 0.9;
      const size = 1 + isl.r * 0.012;
      for (let a = from; a < from + span; a += (size * 1.55) / (isl.r * 0.5)) {
        if (village && fromVillage(a) < 0.8) continue;
        for (let row = 0; row < 3; row++) {
          const [x, z] = at(a + rnd() * 0.02, isl.r * land.hill * 0.96 - row * size * 1.5 + rnd() * 0.5);
          const y = Math.max(BEACH_Y, height(x, z));
          addColumn(isl.x + x, y, isl.z + z, size * (0.85 + rnd() * 0.25), 3.4 + row * 1.3 + rnd() * 2.6, rnd, props);
        }
      }
    }
    for (let k = 0, n = isl.land === 'sand' ? 0 : 1 + Math.floor(rnd() * 2.4); k < n; k++) {
      const a0 = va + 0.8 + rnd() * 4.6;
      const tall = 4 + rnd() * 5;
      for (let i = 0; i < 16; i++) {
        const [dx, dz] = [(rnd() - 0.5) * 11, (rnd() - 0.5) * 8];
        const [cx, cz] = at(a0, isl.r * 0.77);
        const [x, z] = [cx + dx, cz + dz];
        const near = 1 - Math.hypot(dx / 7, dz / 5.5);
        addColumn(isl.x + x, Math.max(0, height(x, z)), isl.z + z, 0.9 + rnd() * 0.4, 2.4 + tall * Math.max(0, near) + rnd() * 1.5, rnd, props);
      }
      for (let i = 0; i < 7; i++) {
        const [x, z] = at(a0 + (rnd() - 0.5) * 0.7, isl.r * (0.84 + rnd() * 0.14));
        addRock(isl.x + x, Math.max(-0.4, height(x, z)), isl.z + z, 0.7 + rnd() * 1.1, rnd, rocks);
      }
    }

    // Skog på åsen, og busker og blomster der gresset møter sanden.
    let peak = [0, 0, 0];
    for (let i = 0, n = Math.floor(isl.r * area * (tropic ? 2.2 : 3.6)); i < n; i++) {
      const [x, z] = at(rnd() * 6.28, isl.r * land.hill * 0.88 * Math.sqrt(rnd()));
      const y = height(x, z);
      if (y > peak[2] && free(x, z, 8)) peak = [x, z, y];
      if (y < 4.6 || !free(x, z, 5) || steep(x, z)) continue;
      if (isl.land === 'volcano' && y > 11) continue; // bare stein opp mot krateret
      if (isl.land === 'autumn' && rnd() < 0.75) addTree(isl.x + x, y, isl.z + z, 2.2 + rnd() * 1.8, rnd, props, AUTUMN[Math.floor(rnd() * 3)]);
      else if (tropic || (isl.land === 'mesa' && rnd() < 0.5)) addTree(isl.x + x, y, isl.z + z, 2.2 + rnd() * 2.2, rnd, props);
      else addSpruce(isl.x + x, y, isl.z + z, 7 + rnd() * 6, rnd, props);
    }
    for (let i = 0, n = 12 + Math.floor(isl.r / 3); i < n; i++) {
      const [x, z] = at(rnd() * 6.28, isl.r * (0.4 + rnd() * 0.3));
      const y = height(x, z);
      if (y < BEACH_Y + 0.4 || y > 7 || !free(x, z, 4.4)) continue;
      addTree(isl.x + x, y, isl.z + z, 0.8 + rnd() * 0.8, rnd, props);
      const bloom = [0xe06aa5, 0xffd34f, 0xfdf4d3, 0xe8604a][Math.floor(rnd() * 4)];
      for (let j = 0; j < 4; j++) {
        const [fx, fz] = [x + (rnd() - 0.5) * 4, z + (rnd() - 0.5) * 4];
        props.push(tinted(new THREE.IcosahedronGeometry(0.3, 0), bloom).translate(isl.x + fx, height(fx, fz) + 0.3, isl.z + fz));
      }
    }
    // Strandgress, drivved og småstein, så sanden ikke ligger bar.
    for (let i = 0, n = 16 + Math.floor(isl.r * 0.9); i < n; i++) {
      const [x, z] = at(rnd() * 6.28, isl.r * (0.48 + rnd() * 0.31));
      const y = height(x, z);
      if (y < BEACH_Y || !free(x, z, 4)) continue;
      const kind = rnd();
      if (kind < 0.6) {
        for (let j = 0; j < 5; j++) {
          const blade = new THREE.ConeGeometry(0.16, 1 + rnd() * 0.8, 3).rotateX(0.5 * rnd()).rotateY(j * 1.26);
          props.push(tinted(blade, mix(0x54993f, 0xc6de6a, rnd())).translate(isl.x + x + rnd() * 0.9, y + 0.45, isl.z + z + rnd() * 0.9));
        }
      } else if (kind < 0.8) {
        const log = new THREE.CylinderGeometry(0.16, 0.24, 2.4 + rnd() * 1.6, 5).rotateZ(Math.PI / 2).rotateY(rnd() * 6.28);
        props.push(tinted(log, 0xb8a98c).translate(isl.x + x, y + 0.2, isl.z + z));
      } else addRock(isl.x + x, y, isl.z + z, 0.4 + rnd() * 0.6, rnd, rocks);
    }
    // Fyrtårn på den største øya og noen til, vrak på en av tre.
    if (isl.land === 'volcano') {
      const y = height(0, 0);
      const pool = 0.12 * land.hill;
      const rim = [];
      for (let i = 0; i <= 24; i++) rim.push(new THREE.Vector2(...raw((i / 24) * 6.2832, coast(isl, (i / 24) * 6.2832) * pool)));
      lava.push(new THREE.ShapeGeometry(new THREE.Shape(rim)).rotateX(Math.PI / 2).translate(isl.x, y + isl.r * 0.055, isl.z));
      craters.push([isl.x, y + 4, isl.z]);
    } else if (isl.name === 'Pillar Bay' || isl.name === 'Lighthouse Isle' || rnd() < 0.15) addLighthouse(isl.x + peak[0], peak[2] - 0.5, isl.z + peak[1], rnd, props, lamps);
    if (rnd() < 0.34) {
      const a = va + Math.PI * (0.6 + rnd() * 0.8);
      const [x, z] = raw(a, coast(isl, a) - 3.5);
      addWreck(isl.x + x, height(x, z) - 0.2, isl.z + z, -a + (rnd() - 0.5) * 0.8, rnd, props);
    }
  }
  const add = (geos, material, cast) => {
    const g = mergeGeometries(geos);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, hazy(material));
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(ground, toon({ vertexColors: true, flatShading: true }), false);
  add(trunks, toon({ color: 0x8a5a3c }), true);
  add(leaves, toon({ vertexColors: true, side: THREE.DoubleSide }), true);
  add(rocks, toon({ color: 0x6d6878, flatShading: true }), true);
  add(reefs, toon({ color: 0x5a5468, flatShading: true }), true);
  add(props, toon({ vertexColors: true, flatShading: true }), true);
  add(lamps, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.3, 0.9), fog: false }), false);
  add(lava, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.75, 0.16), side: THREE.DoubleSide, fog: false }), false);
  return { group, chimneys, craters };
}

// Liv rundt om på havet: måker som kretser over øyene, og delfiner som hopper i nærheten av skipet.
// Grensen mellom havene: en rekke bøyer med lykt, røde til The Other Half er åpent for spilleren og så gule.
export function createBorder() {
  const buoys = mergeGeometries([
    tinted(new THREE.CylinderGeometry(1.5, 1.1, 1.6, 8), 0xa8392f),
    tinted(new THREE.CylinderGeometry(0.75, 1.5, 1.8, 8), 0xf2e3c0).translate(0, 1.7, 0),
    tinted(new THREE.CylinderGeometry(0.4, 0.75, 1.5, 8), 0xa8392f).translate(0, 3.35, 0),
    tinted(new THREE.ConeGeometry(0.85, 0.6, 6), 0x3d2c4d).translate(0, 5.6, 0),
  ]);
  buoys.computeVertexNormals();
  const N = Math.floor((WORLD * 2) / 45);
  const glow = new THREE.MeshBasicMaterial();
  const meshes = [new THREE.InstancedMesh(buoys, toon({ vertexColors: true, flatShading: true }), N), new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 6).translate(0, 4.7, 0), glow, N)];
  const group = new THREE.Group();
  for (const mesh of meshes) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const at = new THREE.Object3D();
  return {
    group,
    update(t, wave, open) {
      glow.color.copy(sceneColor(open ? '#ffd34f' : '#ff5a3c'));
      for (let i = 0; i < N; i++) {
        const z = (i + 0.5) * 45 - WORLD;
        at.position.set(WORLD, wave(WORLD, z, t), z);
        at.rotation.set(Math.sin(t * 1.1 + i * 1.7) * 0.14, i, Math.cos(t * 0.9 + i * 2.3) * 0.14);
        at.updateMatrix();
        for (const mesh of meshes) mesh.setMatrixAt(i, at.matrix);
      }
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createLife(islands) {
  const group = new THREE.Group();
  const rnd = mulberry32(4242);
  const wing = (s) => [
    tinted(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.45, 0, 0, -0.45, s * 0.9, 0.35, 0.05], 3)), 0xf4f4ee),
    tinted(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([s * 0.9, 0.35, 0.05, 0, 0, -0.45, s * 1.8, 0.5, -0.25], 3)), 0x8f97a3),
  ];
  const gullGeo = mergeGeometries([tinted(new THREE.BoxGeometry(0.4, 0.35, 1.3), 0xf4f4ee), ...wing(1), ...wing(-1)]);
  gullGeo.computeVertexNormals();
  const flat = toon({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  const gulls = [];
  for (const isl of islands) {
    for (let i = 0, n = 2 + (isl.r > 45 ? 1 : 0); i < n; i++) {
      const mesh = new THREE.Mesh(gullGeo, flat);
      mesh.rotation.order = 'YXZ';
      group.add(mesh);
      gulls.push({ mesh, isl, rad: isl.r * (0.5 + rnd() * 0.7), y: 24 + rnd() * 16, a: rnd() * 6.28, dir: rnd() < 0.5 ? 1 : -1, ph: rnd() * 6.28 });
    }
  }

  const body = new THREE.IcosahedronGeometry(1, 1).scale(0.55, 0.6, 2.1);
  const dolphinGeo = mergeGeometries([
    tinted(body, 0x5b7c98),
    tinted(new THREE.ConeGeometry(0.32, 0.9, 4), 0x466580).rotateX(-0.5).translate(0, 0.75, -0.1),
    tinted(new THREE.BoxGeometry(1.5, 0.12, 0.6), 0x466580).translate(0, 0, -2.2),
  ]);
  dolphinGeo.computeVertexNormals();
  const dolphins = [0, 1, 2].map(() => {
    const mesh = new THREE.Mesh(dolphinGeo, flat);
    mesh.rotation.order = 'YXZ';
    mesh.visible = false;
    group.add(mesh);
    return { mesh, t0: 0, x: 0, z: 0 };
  });
  let nextPod = 4;
  let heading = 0;
  const JUMP = 1.3;

  return {
    group,
    // `splash(x, z)` kalles når en delfin bryter og treffer vannflata.
    update(t, focus, splash) {
      for (const g of gulls) {
        const a = g.a + (g.dir * t * 8) / g.rad;
        g.mesh.position.set(g.isl.x + Math.cos(a) * g.rad, g.y + Math.sin(t * 0.6 + g.ph) * 2, g.isl.z + Math.sin(a) * g.rad);
        g.mesh.rotation.y = Math.atan2(-Math.sin(a) * g.dir, Math.cos(a) * g.dir);
        g.mesh.rotation.z = g.dir * 0.3;
        g.mesh.scale.y = Math.sin(t * 9 + g.ph); // vingene slår opp og ned
      }
      if (t > nextPod) {
        nextPod = t + 7 + Math.random() * 9;
        const a = Math.random() * 6.28;
        const d = 30 + Math.random() * 55;
        const x = focus.x + Math.cos(a) * d;
        const z = focus.z + Math.sin(a) * d;
        if (islands.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 25)) {
          heading = Math.random() * 6.28;
          dolphins.forEach((dol, i) => {
            dol.t0 = t + i * 0.28 + Math.random() * 0.1;
            dol.x = x + Math.cos(heading) * (i - 1) * 3.2 - Math.sin(heading) * i * 2;
            dol.z = z - Math.sin(heading) * (i - 1) * 3.2 - Math.cos(heading) * i * 2;
          });
        }
      }
      for (const dol of dolphins) {
        const k = (t - dol.t0) / JUMP;
        const up = k > 0 && k < 1;
        if (up && !dol.mesh.visible) splash(dol.x, dol.z);
        if (!up && dol.mesh.visible) splash(dol.mesh.position.x, dol.mesh.position.z);
        dol.mesh.visible = up;
        if (!up) continue;
        dol.mesh.position.set(dol.x + Math.sin(heading) * k * 12, Math.sin(Math.PI * k) * 3.6 - 1, dol.z + Math.cos(heading) * k * 12);
        dol.mesh.rotation.y = heading;
        dol.mesh.rotation.x = -Math.cos(Math.PI * k) * 0.95;
      }
    },
  };
}
