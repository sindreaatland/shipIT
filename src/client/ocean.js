// Hav med Gerstner-bølger. Den samme bølgesummen brukes i shaderen og i waveHeight(),
// slik at skip, mynter og tønner flyter på bølgene som faktisk tegnes.
import * as THREE from 'three';
import { sceneColor } from './pixel.js';
import { coastTable } from '../shared.js';

const G = 9.8;
const STEEP = 0.55;
const MAX_ISLANDS = 28; // så mange øyer har grunne og brenning om gangen, de nærmeste først

// [retning x, retning z, bølgelengde, amplitude]
const RAW = [
  [1.0, 0.3, 95, 0.8],
  [0.8, -0.6, 60, 0.5],
  [0.3, 1.0, 38, 0.3],
  [-0.5, 0.85, 23, 0.18],
  [0.9, 0.45, 14, 0.1],
  [-0.2, 1.0, 8.5, 0.055],
];
const WAVES = RAW.map(([dx, dz, L, a]) => {
  const len = Math.hypot(dx, dz);
  const k = (2 * Math.PI) / L;
  return { dx: dx / len, dz: dz / len, k, a, w: Math.sqrt(G * k), qa: STEEP / (k * RAW.length) };
});

export function waveHeight(x, z, t) {
  // Gerstner-bølger flytter også punkter sideveis; én korreksjonsrunde er nøyaktig nok.
  let ox = 0;
  let oz = 0;
  for (const w of WAVES) {
    const c = Math.cos(w.k * (w.dx * x + w.dz * z) - w.w * t);
    ox += w.dx * w.qa * c;
    oz += w.dz * w.qa * c;
  }
  const px = x - ox;
  const pz = z - oz;
  let y = 0;
  for (const w of WAVES) y += w.a * Math.sin(w.k * (w.dx * px + w.dz * pz) - w.w * t);
  return y;
}

const COMMON = /* glsl */ `
#define NW ${RAW.length}
#define NI ${MAX_ISLANDS}
const float STEEP = ${STEEP.toFixed(2)};
uniform vec4 uWaves[NW]; // retning.xy, bølgetall k, amplitude
uniform float uTime;
varying vec3 vWorld;
varying vec2 vBase;

// Korte bølger tones ut med avstand så de ikke flimrer når nettet blir grovt.
float waveFade(float k, float dist) {
  float L = 6.2831853 / k;
  return 1.0 - smoothstep(L * 8.0, L * 25.0, dist);
}
`;

const VERT = /* glsl */ `
${COMMON}
void main() {
  vec3 base = (modelMatrix * vec4(position, 1.0)).xyz;
  vec2 p = base.xz;
  float dist = length(p - cameraPosition.xz);
  vec3 d = vec3(0.0);
  for (int i = 0; i < NW; i++) {
    vec4 w = uWaves[i];
    float fade = waveFade(w.z, dist);
    float ph = w.z * dot(w.xy, p) - sqrt(9.8 * w.z) * uTime;
    d.xz += w.xy * (STEEP / (w.z * float(NW))) * fade * cos(ph);
    d.y += w.w * fade * sin(ph);
  }
  vWorld = base + d;
  vBase = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

const FRAG = /* glsl */ `
${COMMON}
#define NT 6
uniform vec3 uFar; // havet ute ved horisonten
uniform vec3 uSunDir;
uniform vec4 uIslands[NI]; // x, z, radius
uniform sampler2D uCoast; // kystlinjen til hver øy (rad) i alle retninger, som andel av radien
uniform vec3 uTones[NT]; // dypt vann, mørk → lys
uniform vec3 uShallow[NT]; // grunt vann rundt øyene
uniform vec4 uZones[2]; // havnene i Battle: x, z, radius. Radius 0 når det ikke er noen
uniform vec3 uZoneTones[2];
uniform vec3 uFoam;
uniform vec3 uGlint;

const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// Støy der mønsteret vokser med lod, med myk overgang mellom størrelsene.
float farNoise(vec2 p, vec2 drift, float lod) {
  float l = floor(lod);
  return mix(vnoise(p * exp2(-l) + drift), vnoise(p * exp2(-l - 1.0) + drift), lod - l);
}

void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float hd = length(vBase - cameraPosition.xz);
  ivec2 px = ivec2(mod(gl_FragCoord.xy, 4.0));
  float dith = (BAYER[px.y * 4 + px.x] + 0.5) / 16.0;
  // Hvor mange meter vann én piksel dekker. Mønster som er finere enn det, blinker i fart, så mønstrene på
  // vannet blir dobbelt så store hver gang avstanden krever det.
  vec2 fw = fwidth(vBase);
  float lod = max(0.0, log2(max(fw.x, fw.y) / 0.4));

  // Analytisk normal fra bølgesummen, per piksel.
  vec3 n = vec3(0.0, 1.0, 0.0);
  float h = 0.0, crest = 0.0;
  for (int i = 0; i < NW; i++) {
    vec4 w = uWaves[i];
    float fade = waveFade(w.z, hd);
    float ph = w.z * dot(w.xy, vBase) - sqrt(9.8 * w.z) * uTime;
    float c = cos(ph), s = sin(ph);
    n.xz -= w.xy * (w.z * w.w * fade * c);
    float q = STEEP / float(NW) * fade * s;
    n.y -= q;
    crest += q;
    h += w.w * fade * s;
  }
  n = normalize(n);

  // Brenning rundt øyene.
  float area = vnoise(vBase * 0.02 + uTime * 0.012);
  float shore = 0.0, shallow = 0.0;
  for (int i = 0; i < NI; i++) {
    vec4 isl = uIslands[i];
    if (isl.z <= 0.0) continue;
    float d = length(vWorld.xz - isl.xy);
    if (d > isl.z * 2.0 + 14.0) continue;
    float ang = atan(vWorld.z - isl.y, vWorld.x - isl.x) / 6.2831853;
    float row = isl.w;
    float edge = textureLod(uCoast, vec2(ang, row), 0.0).r * isl.z;
    float slope = (textureLod(uCoast, vec2(ang + 0.005, row), 0.0).r * isl.z - edge) / (0.0314 * d);
    float off = (d - edge) / sqrt(1.0 + slope * slope);
    // Turkist grunne som strekker seg ujevnt utover fra stranda.
    float reach = isl.z * (0.3 + 0.6 * vnoise(vBase * 0.028 + isl.xy)) + 12.0;
    shallow = max(shallow, 1.0 - smoothstep(0.0, reach, off));
    // To skumlinjer som ruller inn mot stranda.
    float lap = off - 1.5 - sin(uTime * 0.9 + off * 0.35 + area * 12.0) * 1.6;
    shore = max(shore, step(0.0, lap) * step(lap, 1.6) + step(4.2, lap) * step(lap, 5.0) * step(0.5, vnoise(vBase * 0.3 + uTime * 0.2)));
  }

  // Lysheten velger tone: bølgetopper og sider som vender mot sola er lyse, daler og skyggesider mørke.
  // Små krusninger tegnes som korte streker på tvers av vinden.
  float near = 1.0 - smoothstep(120.0, 420.0, hd);
  float ripple = farNoise(vec2(vBase.x * 0.26 + vBase.y * 0.1, vBase.y * 1.15 - vBase.x * 0.3), uTime * vec2(0.5, 0.3), lod);
  float lit = dot(n.xz, normalize(uSunDir.xz));
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  float v = 0.34 + h * 0.13 + lit * 0.7 + (area - 0.5) * 0.3 + fres * 0.3
          + step(0.74, ripple) * 0.2 * near - step(ripple, 0.2) * 0.14 * near;
  // Mørke steiner og tang på bunnen der det er grunt, og lysere jo nærmere land.
  float reef = vnoise(vBase * 0.16) * 0.7 + vnoise(vBase * 0.5) * 0.3;
  float isShallow = step(0.16 + dith * 0.12, shallow);
  v += isShallow * (shallow * 0.36 - 0.1 - step(0.63, reef) * 0.3);
  v = clamp(v, 0.0, 0.999) * float(NT - 1);
  float base = floor(v);
  int tone = int(base) + (clamp((v - base - 0.5) * 5.0 + 0.5, 0.0, 1.0) > dith ? 1 : 0);
  vec3 col = isShallow > 0.5 ? uShallow[tone] : uTones[tone];

  // Havnene i Battle: vannet er farget som laget, med en lys ring ytterst som bølger litt.
  for (int i = 0; i < 2; i++) {
    vec4 zone = uZones[i];
    if (zone.z <= 0.0) continue;
    float off = length(vWorld.xz - zone.xy) - zone.z + (vnoise(vBase * 0.22 + uTime * 0.25) - 0.5) * 1.2;
    if (off < 0.0) col = mix(col, uZoneTones[i] * (0.4 + 0.16 * float(tone)), 0.85);
    if (abs(off) < 1.1) col = uZoneTones[i] * 1.9 + 0.12;
  }

  // Solglimt: enkeltpiksler som blinker i solgata.
  vec3 H = normalize(V + uSunDir);
  vec3 ng = normalize(n + vec3(ripple - 0.5, 0.0, area - 0.5) * 0.25);
  if (pow(max(dot(ng, H), 0.0), 220.0) > 0.55) col = uGlint;

  // Skum på bølgetoppene og langs strendene, med hard kant.
  float fn = vnoise(vBase * 0.45 + uTime * 0.07);
  // Skummet rives opp i tynne trevler, så det ikke blir hvite klatter.
  float lace = farNoise(vec2(vBase.x * 1.1 + vBase.y * 0.4, vBase.y * 2.6 - vBase.x * 0.9), vec2(uTime * 0.2), lod);
  float foam = crest + (fn - 0.5) * 0.42 - abs(lace - 0.5) * 0.5 - smoothstep(180.0, 520.0, hd) * 0.3;
  if (foam > 0.34 + dith * 0.07 || shore > 0.5) col = uFoam;

  // Langt ute blir havet én lys flate med hard kant mot himmelen.
  if (smoothstep(500.0, 2200.0, dist) > dith) col = uFar;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Polart nett: tett rundt kamera, grovt mot horisonten.
function oceanGeometry(rings = 256, segs = 256, radius = 3600) {
  const pos = new Float32Array((rings + 1) * segs * 3);
  let n = 0;
  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    const r = radius * (0.03 * u + 0.97 * u ** 4);
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      pos[n++] = Math.cos(a) * r;
      pos[n++] = 0;
      pos[n++] = Math.sin(a) * r;
    }
  }
  const idx = [];
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * segs + j;
      const b = i * segs + ((j + 1) % segs);
      const c = a + segs;
      const d = b + segs;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// `zones` er havnene i Battle: { x, z, r, color }.
export function createOcean({ far, sunDir, islands, zones = [] }) {
  const isl = Array.from({ length: MAX_ISLANDS }, () => new THREE.Vector4());
  // `w` er raden øya har i kystteksturen.
  const all = islands.map((o, i) => ({ o, at: new THREE.Vector4(o.x, o.z, o.r, (i + 0.5) / islands.length), d: 0 }));
  let [nearX, nearZ] = [Infinity, Infinity];
  function pick(x, z) {
    if (Math.hypot(x - nearX, z - nearZ) < 50) return;
    [nearX, nearZ] = [x, z];
    for (const k of all) k.d = Math.hypot(k.o.x - x, k.o.z - z) - k.o.r;
    all.sort((a, b) => a.d - b.d);
    isl.forEach((v, i) => all[i] && v.copy(all[i].at));
  }
  const N = coastTable(islands[0]).length;
  const table = new Uint16Array(N * islands.length);
  islands.forEach((o, i) => coastTable(o).forEach((v, j) => (table[i * N + j] = THREE.DataUtils.toHalfFloat(v))));
  const coastTex = new THREE.DataTexture(table, N, islands.length, THREE.RedFormat, THREE.HalfFloatType);
  coastTex.magFilter = coastTex.minFilter = THREE.LinearFilter;
  coastTex.wrapS = THREE.RepeatWrapping;
  coastTex.needsUpdate = true;
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWaves: { value: WAVES.map((w) => new THREE.Vector4(w.dx, w.dz, w.k, w.a)) },
      uFar: { value: sceneColor(far) },
      uSunDir: { value: sunDir },
      uIslands: { value: isl },
      uCoast: { value: coastTex },
      uTones: { value: ['#14203f', '#1c3560', '#17406a', '#25528a', '#25528a', '#2f78b5'].map(sceneColor) },
      uShallow: { value: ['#17406a', '#15707c', '#15707c', '#1f979b', '#3dbbb0', '#86dccb'].map(sceneColor) },
      uZones: { value: [0, 1].map((i) => new THREE.Vector4(zones[i]?.x || 0, zones[i]?.z || 0, zones[i]?.r || 0, 0)) },
      uZoneTones: { value: [0, 1].map((i) => sceneColor(zones[i]?.color || '#000000')) },
      uFoam: { value: sceneColor('#fdf4d3') },
      uGlint: { value: sceneColor('#f9e6a8') },
    },
  });
  const mesh = new THREE.Mesh(oceanGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return {
    mesh,
    update(t, cx, cz) {
      material.uniforms.uTime.value = t;
      mesh.position.set(cx, 0, cz);
      pick(cx, cz);
    },
  };
}
