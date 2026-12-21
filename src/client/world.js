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
  const hill = isl.r * (0.15 + rnd() * 0.13);
  // Åsen er lav og bred med to–tre topper som ikke ligger midt på øya. Én spiss kjegle ser ut som et isfjell.
  const tops = [];
  for (let i = 0, n = 2 + Math.floor(rnd() * 2); i < n; i++) {
    const a = rnd() * 6.28;
    const d = isl.r * (i === 0 ? 0.08 : 0.14 + rnd() * 0.14);
    tops.push([Math.cos(a) * d, Math.sin(a) * d, isl.r * (0.16 + rnd() * 0.1), i === 0 ? 1 : 0.55 + rnd() * 0.4]);
  }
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
    const k = Math.min(1, (1 - t / HILL) * 2.2);
    let ridge = 0.3;
    for (const [tx, tz, w, amp] of tops) ridge = Math.max(ridge, amp * Math.exp(-((x - tx) ** 2 + (z - tz) ** 2) / (2 * w * w)));
    const bumps =
      1 + 0.2 * Math.sin(x * 0.19 + p3) * Math.cos(z * 0.16 + p1) + 0.1 * Math.sin(x * 0.47 + p2) * Math.sin(z * 0.41 + p3);
    return BEACH_Y + 0.9 + dunes * (1 - k) + hill * k * k * (3 - 2 * k) * ridge * bumps;
  };
}

const SAND = new THREE.Color(0xf0c768);
const WET = new THREE.Color(0xc79a4e);
const GRASS = new THREE.Color(0x6aa83a);
const JUNGLE = new THREE.Color(0x2f6b2a);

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
      else if (h < 3.9) c.copy(SAND);
      else if (h < 5) c.copy(SAND).lerp(GRASS, (h - 3.9) / 1.1);
      else c.copy(GRASS).lerp(JUNGLE, Math.min(1, (h - 5) / 6));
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
function addTree(x, y, z, size, rnd, props) {
  const trunk = size > 1.8 ? 1.2 + rnd() * 2.2 : 0;
  if (trunk) props.push(tinted(new THREE.CylinderGeometry(0.28, 0.4, trunk + 1, 5), 0x5d4326).translate(x, y + trunk / 2, z));
  const crown = new THREE.IcosahedronGeometry(size, 0).scale(1, 0.78, 1).rotateY(rnd() * 6.28);
  props.push(tinted(crown, mix(0x2c6a28, 0x58a238, rnd())).translate(x, y + trunk + size * 0.55, z));
}

// Hytte med stråtak. Døra vender ut mot sjøen.
function addHut(x, y, z, rot, rnd, props) {
  const w = 3 + rnd() * 1.2;
  const put = (g) => props.push(g.rotateY(rot).translate(x, y - 0.3, z));
  put(tinted(new THREE.BoxGeometry(w, 2.5, w), 0xb5895a).translate(0, 1.25, 0));
  put(tinted(new THREE.ConeGeometry(w * 0.95, 2.6, 4).rotateY(Math.PI / 4), 0x8a6a30).translate(0, 3.8, 0));
  put(tinted(new THREE.BoxGeometry(0.95, 1.6, 0.2), 0x3b2a1a).translate(0, 0.8, w / 2));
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

// Fyrtårn med røde og hvite belter. Lykta er et eget nett som lyser.
function addLighthouse(x, y, z, props, lamps) {
  const BAND = 2.7;
  for (let i = 0; i < 4; i++) {
    const r0 = 2.1 - i * 0.2;
    props.push(tinted(new THREE.CylinderGeometry(r0 - 0.2, r0, BAND, 8), i % 2 ? 0xc8442f : 0xf2efe6).translate(x, y + BAND * (i + 0.5), z));
  }
  const top = y + BAND * 4;
  props.push(tinted(new THREE.CylinderGeometry(2, 2, 0.4, 8), 0x33343c).translate(x, top + 0.2, z));
  props.push(tinted(new THREE.ConeGeometry(1.5, 1.4, 8), 0xc8442f).translate(x, top + 2.7, z));
  lamps.push(new THREE.CylinderGeometry(1, 1, 1.6, 8).translate(x, top + 1.2, z));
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

// Avstanden fra øyas midte til vannkanten i retning a.
function shoreAt(height, isl, a) {
  let d = isl.r * 0.6;
  while (d < isl.r * 1.2 && height(Math.cos(a) * d, Math.sin(a) * d) > 0.2) d += 0.5;
  return d;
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

export function createIslands(islands) {
  const group = new THREE.Group();
  const ground = [];
  const trunks = [];
  const leaves = [];
  const rocks = [];
  const props = [];
  const lamps = [];
  const biggest = islands.reduce((a, b) => (b.r > a.r ? b : a));
  for (const isl of islands) {
    const rnd = mulberry32(isl.seed + 7);
    const height = islandShape(isl);
    const at = (a, d) => [Math.cos(a) * d, Math.sin(a) * d];
    ground.push(islandGeometry(isl, height, rnd));
    const palms = Math.floor(isl.r / 2.2);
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

    // Tett løvskog på åsen, og busker der gresset møter sanden.
    let peak = [0, 0, 0];
    for (let i = 0, n = Math.floor(isl.r * 1.5); i < n; i++) {
      const [x, z] = at(rnd() * 6.28, isl.r * 0.47 * Math.sqrt(rnd()));
      const y = height(x, z);
      if (y > peak[2]) peak = [x, z, y];
      if (y > 4.6) addTree(isl.x + x, y, isl.z + z, 2.2 + rnd() * 2.2, rnd, props);
    }
    for (let i = 0, n = 6 + Math.floor(isl.r / 5); i < n; i++) {
      const [x, z] = at(rnd() * 6.28, isl.r * (0.44 + rnd() * 0.28));
      const y = height(x, z);
      if (y >= BEACH_Y + 0.4 && y < 6) addTree(isl.x + x, y, isl.z + z, 0.8 + rnd() * 0.8, rnd, props);
    }

    // Landsby med brygge på de fleste øyene. Den legges der stranda er smalest, så brygga når ut i vannet.
    let va = 0;
    for (let i = 0, best = Infinity; i < 12; i++) {
      const a = rnd() * 6.28;
      const d = shoreAt(height, isl, a);
      if (d < best) [best, va] = [d, a];
    }
    if (rnd() < 0.7) {
      const shore = shoreAt(height, isl, va);
      addPier(isl, va, shore - isl.r * 0.13, Math.min(shore + 6, isl.r * 0.9 + 1), rnd, props);
      const dh = shore - isl.r * 0.24;
      for (const k of [-2.1, -1, 1, 2.1].slice(rnd() < 0.5 ? 1 : 0, rnd() < 0.5 ? 3 : 4)) {
        const a = va + (k * 6.5) / dh;
        const [x, z] = at(a, dh + (rnd() - 0.5) * 3);
        const y = height(x, z);
        if (y >= BEACH_Y && y < 5) addHut(isl.x + x, y, isl.z + z, Math.PI / 2 - a + (rnd() - 0.5) * 0.5, rnd, props);
      }
    }
    // Fyrtårn på den største øya og noen til, vrak på en av tre.
    if (isl === biggest || rnd() < 0.22) addLighthouse(isl.x + peak[0], peak[2] - 0.5, isl.z + peak[1], props, lamps);
    if (rnd() < 0.34) {
      const a = va + Math.PI * (0.6 + rnd() * 0.8);
      const [x, z] = at(a, shoreAt(height, isl, a) - 3.5);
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
  add(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), false);
  add(trunks, new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 }), true);
  add(leaves, new THREE.MeshStandardMaterial({ color: 0x3f8f35, roughness: 0.8, side: THREE.DoubleSide }), true);
  add(rocks, new THREE.MeshStandardMaterial({ color: 0x8d8778, roughness: 1, flatShading: true }), true);
  add(props, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), true);
  add(lamps, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.3, 0.9), fog: false }), false);
  return group;
}

// Liv rundt om på havet: måker som kretser over øyene, og delfiner som hopper i nærheten av skipet.
export function createLife(islands) {
  const group = new THREE.Group();
  const rnd = mulberry32(4242);
  const wing = (s) => [
    tinted(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.45, 0, 0, -0.45, s * 0.9, 0.35, 0.05], 3)), 0xf4f4ee),
    tinted(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([s * 0.9, 0.35, 0.05, 0, 0, -0.45, s * 1.8, 0.5, -0.25], 3)), 0x8f97a3),
  ];
  const gullGeo = mergeGeometries([tinted(new THREE.BoxGeometry(0.4, 0.35, 1.3), 0xf4f4ee), ...wing(1), ...wing(-1)]);
  gullGeo.computeVertexNormals();
  const flat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide });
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
