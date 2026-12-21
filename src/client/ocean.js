// Hav med Gerstner-bølger. Den samme bølgesummen brukes i shaderen og i waveHeight(),
// slik at skip, mynter og tønner flyter på bølgene som faktisk tegnes.
import * as THREE from 'three';

const G = 9.8;
const STEEP = 0.55;
const MAX_ISLANDS = 16;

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
uniform samplerCube uEnv;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uIslands[NI]; // x, z, radius
uniform vec3 uDeep;
uniform vec3 uScatter;
uniform vec3 uShallow;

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
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return s;
}

void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float hd = length(vBase - cameraPosition.xz);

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

  // Små krusninger: to lag støy som driver i hver sin retning.
  float df = 1.0 / (1.0 + dist * 0.012);
  vec2 q1 = vBase * 0.4 + uTime * vec2(0.32, 0.2);
  vec2 q2 = vBase * 1.3 + uTime * vec2(-0.45, 0.55);
  const float e = 0.12;
  float a0 = fbm(q1), b0 = fbm(q2);
  vec2 g = vec2(fbm(q1 + vec2(e, 0.0)) - a0, fbm(q1 + vec2(0.0, e)) - a0)
         + vec2(fbm(q2 + vec2(e, 0.0)) - b0, fbm(q2 + vec2(0.0, e)) - b0) * 0.45;
  n.xz -= g / e * 0.32 * df;
  n = normalize(n);

  // Grunt vann og brenning rundt øyene.
  float shallow = 0.0, shore = 0.0;
  for (int i = 0; i < NI; i++) {
    vec3 isl = uIslands[i];
    if (isl.z <= 0.0) continue;
    float d = length(vWorld.xz - isl.xy);
    shallow = max(shallow, 1.0 - smoothstep(isl.z * 0.8, isl.z * 1.75, d));
    float lap = d - isl.z * 0.9 - 2.0 - sin(uTime * 0.9 + d * 0.35 + a0 * 6.0) * 1.6;
    shore = max(shore, (1.0 - smoothstep(0.0, 5.0, lap)) * step(-6.0, lap));
  }

  vec3 skyUp = textureCube(uEnv, vec3(0.0, 1.0, 0.0)).rgb;
  float sunUp = max(uSunDir.y, 0.05);
  vec3 light = skyUp + uSunColor * sunUp * 0.35;

  // Vannets egenfarge: mørkt i dypet, lysere der sola skinner gjennom bølgetoppene.
  float toSun = max(dot(-V.xz, normalize(uSunDir.xz)), 0.0);
  float lift = clamp(h * 0.4 + 0.3, 0.0, 1.0) * (0.45 + 0.9 * toSun * toSun);
  vec3 body = (uDeep + uScatter * lift) * light;
  body = mix(body, uShallow * light, shallow * 0.85);

  float ndv = max(dot(n, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  fres *= 1.0 - shallow * 0.35;
  vec3 R = reflect(-V, n);
  R.y = abs(R.y) + 0.03 + min(dist * 0.00012, 0.2);
  vec3 refl = textureCube(uEnv, normalize(R)).rgb;
  vec3 col = mix(body, refl, fres);

  vec3 H = normalize(V + uSunDir);
  float nh = max(dot(n, H), 0.0);
  col += uSunColor * (pow(nh, 500.0) * 1.6 + pow(nh, 60.0) * 0.012);

  // Skum på bølgetopper og langs strendene.
  float fn = fbm(vBase * 0.55 + uTime * 0.06);
  float foam = smoothstep(0.2, 0.42, crest + (fn - 0.5) * 0.4) * (0.55 + 0.45 * vnoise(vBase * 2.6 + uTime * 0.3));
  foam *= 1.0 - smoothstep(150.0, 500.0, hd);
  foam = max(foam, shore * (0.5 + 0.5 * fn));
  col = mix(col, light * 0.95, clamp(foam, 0.0, 1.0) * 0.9);

  // Gli over i himmelen ved horisonten så havkanten ikke synes.
  vec3 hz = textureCube(uEnv, normalize(vec3(-V.x, 0.035, -V.z))).rgb;
  col = mix(col, hz, smoothstep(500.0, 3000.0, dist));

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

export function createOcean({ envMap, sunDir, sunColor, islands }) {
  const isl = [];
  for (let i = 0; i < MAX_ISLANDS; i++) {
    const o = islands[i];
    isl.push(o ? new THREE.Vector3(o.x, o.z, o.r) : new THREE.Vector3());
  }
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWaves: { value: WAVES.map((w) => new THREE.Vector4(w.dx, w.dz, w.k, w.a)) },
      uEnv: { value: envMap },
      uSunDir: { value: sunDir },
      uSunColor: { value: sunColor },
      uIslands: { value: isl },
      uDeep: { value: new THREE.Color(0.012, 0.075, 0.13) },
      uScatter: { value: new THREE.Color(0.02, 0.3, 0.3) },
      uShallow: { value: new THREE.Color(0.08, 0.62, 0.55) },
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
    },
  };
}
