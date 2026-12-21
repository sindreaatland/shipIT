// Himmel, lys og øyer.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../shared.js';

const SUN_ELEVATION = 24;
const SUN_AZIMUTH = 215;

export function createSky(renderer, scene) {
  const sunDir = new THREE.Vector3().setFromSphericalCoords(
    1,
    THREE.MathUtils.degToRad(90 - SUN_ELEVATION),
    THREE.MathUtils.degToRad(SUN_AZIMUTH),
  );

  const sky = new Sky();
  sky.scale.setScalar(10000);
  const u = sky.material.uniforms;
  u.sunPosition.value.copy(sunDir);
  u.rayleigh.value = 1.6;
  u.mieCoefficient.value = 0.0035;
  u.mieDirectionalG.value = 0.82;
  u.cloudCoverage.value = 0.32;
  u.cloudDensity.value = 0.45;
  u.cloudElevation.value = 0.55;

  // Himmelen rendres én gang til et kubekart (HDR) som havet speiler, og til et PMREM-kart
  // som gir skip og øyer omgivelseslys. Solskiva utelates så den ikke gir gnistrende piksler.
  const envScene = new THREE.Scene();
  envScene.add(sky);
  u.showSunDisc.value = 0;
  const cubeRT = new THREE.WebGLCubeRenderTarget(512, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  new THREE.CubeCamera(1, 20000, cubeRT).update(renderer, envScene);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0, 1, 20000).texture;
  pmrem.dispose();
  u.showSunDisc.value = 1;
  scene.add(sky);

  const sunColor = new THREE.Color(1.0, 0.86, 0.66);
  const sun = new THREE.DirectionalLight(sunColor, 3.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -75;
  sc.right = sc.top = 75;
  sc.near = 1;
  sc.far = 500;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);

  return {
    sunDir,
    sunColor: sunColor.clone().multiplyScalar(sun.intensity),
    envCube: cubeRT.texture,
    update(t, focus) {
      u.time.value = t;
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 220);
    },
  };
}

const BEACH_Y = 2.5;

// Høydeprofil for en øy i lokale koordinater. Strandlinjen ligger rundt 0.9 r, som på serveren.
function islandShape(isl) {
  const rnd = mulberry32(isl.seed);
  const p1 = rnd() * 6.28;
  const p2 = rnd() * 6.28;
  const p3 = rnd() * 6.28;
  const hill = isl.r * (0.26 + rnd() * 0.2);
  const SHORE = 0.1; // strandkanten stiger bratt opp av sjøen
  const HILL = 0.52; // innenfor ligger åsen, utenfor en bred sandstrand
  return (x, z) => {
    const d = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const edge = isl.r * 0.9 * (1 + 0.045 * Math.sin(ang * 3 + p1) + 0.03 * Math.sin(ang * 5 + p2));
    const t = d / edge;
    if (t >= 1) return Math.max(-5, -(t - 1) * isl.r * 0.4);
    // Sanden ligger over de høyeste bølgene (BEACH_Y), så stranda er tørr og synlig.
    if (t > 1 - SHORE) return ((1 - t) / SHORE) * BEACH_Y;
    const dunes = 0.35 * Math.sin(x * 0.31 + p2) * Math.cos(z * 0.27 + p3);
    if (t > HILL) return BEACH_Y + ((1 - SHORE - t) / (1 - SHORE - HILL)) * 0.9 + dunes * Math.min(1, (1 - SHORE - t) * 12);
    const k = 1 - t / HILL;
    const bumps =
      1 + 0.28 * Math.sin(x * 0.19 + p3) * Math.cos(z * 0.16 + p1) + 0.12 * Math.sin(x * 0.47 + p2) * Math.sin(z * 0.41 + p3);
    return BEACH_Y + 0.9 + dunes * (1 - k) + hill * k * k * (3 - 2 * k) * bumps;
  };
}

const SAND = new THREE.Color(0xf0c768);
const WET = new THREE.Color(0xc79a4e);
const GRASS = new THREE.Color(0x5f9c3e);
const JUNGLE = new THREE.Color(0x356f31);
const ROCK = new THREE.Color(0x8b8475);

function islandGeometry(isl, height, rnd) {
  const RINGS = 26;
  const SEGS = 60;
  const pos = [];
  const col = [];
  const c = new THREE.Color();
  for (let i = 0; i <= RINGS; i++) {
    for (let j = 0; j < SEGS; j++) {
      const jitter = i === 0 ? 0 : 0.35;
      const r = isl.r * 1.12 * ((i + (rnd() - 0.5) * jitter) / RINGS);
      const a = ((j + (rnd() - 0.5) * jitter) / SEGS) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = height(x, z);
      pos.push(x, h, z);
      if (h < 0.8) c.copy(WET);
      else if (h < 4.2) c.copy(SAND);
      else if (h < 6) c.copy(SAND).lerp(GRASS, (h - 4.2) / 1.8);
      else c.copy(GRASS).lerp(JUNGLE, Math.min(1, (h - 6) / 8));
      if (h > 15) c.lerp(ROCK, Math.min(1, (h - 15) / 5));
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

export function createIslands(islands) {
  const group = new THREE.Group();
  const ground = [];
  const trunks = [];
  const leaves = [];
  const rocks = [];
  for (const isl of islands) {
    const rnd = mulberry32(isl.seed + 7);
    const height = islandShape(isl);
    ground.push(islandGeometry(isl, height, rnd));
    const palms = Math.floor(isl.r / 3.2);
    for (let i = 0; i < palms; i++) {
      const a = rnd() * 6.28;
      const d = isl.r * (0.4 + rnd() * 0.36);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const y = height(x, z);
      // Palmene står bare på tørr sand, aldri i vannkanten eller ute i sjøen.
      if (y >= BEACH_Y && y < 6) addPalm(isl.x + x, y, isl.z + z, rnd, trunks, leaves);
    }
    const stones = 4 + Math.floor(rnd() * 5);
    for (let i = 0; i < stones; i++) {
      const a = rnd() * 6.28;
      const d = isl.r * (0.45 + rnd() * 0.55);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      addRock(isl.x + x, height(x, z), isl.z + z, 1.2 + rnd() * 2.6, rnd, rocks);
    }
  }
  const add = (geos, material, cast) => {
    const g = mergeGeometries(geos);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), false);
  add(trunks, new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 }), true);
  add(leaves, new THREE.MeshStandardMaterial({ color: 0x3f8f35, roughness: 0.8, side: THREE.DoubleSide }), true);
  add(rocks, new THREE.MeshStandardMaterial({ color: 0x8d8778, roughness: 1, flatShading: true }), true);
  return group;
}
