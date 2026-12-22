// Kjølvann: et bånd av skum bak hvert skip. Midt i ligger den hvite propellstripa som tynnes ut,
// og ytterst to bølgekammer som sprer seg i V-form, slik kjølvann gjør.
import * as THREE from 'three';
import { waveHeight } from './ocean.js';
import { sceneColor } from './pixel.js';

const LIFE = 6.5; // sekunder før kjølvannet er borte
const MAX_POINTS = 44; // per skip
const MAX_SHIPS = 36;
const STEP = 3; // avstand mellom punktene i sporet
const ROW = [-1, -0.34, 0.34, 1]; // hjørner på tvers av båndet, som andel av halv bredde

const halfWidth = (age, speed) => 2.1 + 0.3 * Math.min(speed, 22) * age;

const VERT = /* glsl */ `
attribute vec4 aWake; // avstand fra midtlinjen, halv bredde, alder, styrke
varying vec4 vWake;
varying vec2 vPos;
void main() {
  vWake = aWake;
  vPos = position.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uFoam;
uniform vec3 uCrest;
uniform float uTime;
varying vec4 vWake;
varying vec2 vPos;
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
void main() {
  float x = abs(vWake.x), w = vWake.y, age = vWake.z;
  float left = 1.0 - age / ${LIFE.toFixed(1)};
  float n = vnoise(vPos * 0.7 + uTime * 0.15);
  // Stripa i midten: tett og hvit rett bak akterenden, flekkete og smal lenger bak.
  float core = (1.0 - smoothstep(0.5, 1.0, x / (1.5 + age * 0.45))) * exp(-age * 0.5) * (0.45 + 0.9 * n);
  // V-armene: en skarp linje ytterst som blekner med alderen.
  float arm = smoothstep(w - 1.5, w - 0.9, x) * left * (0.5 + 0.5 * n) * smoothstep(0.0, 0.5, age);
  float a = max(core, arm * 0.85) * vWake.w;
  ivec2 p = ivec2(mod(gl_FragCoord.xy, 4.0));
  if (a < (BAYER[p.y * 4 + p.x] + 0.5) / 16.0) discard;
  gl_FragColor = vec4(core > arm * 0.85 ? uFoam : uCrest, 1.0);
}`;

export class Wakes {
  constructor() {
    const verts = MAX_SHIPS * MAX_POINTS * ROW.length;
    this.pos = new Float32Array(verts * 3);
    this.data = new Float32Array(verts * 4);
    this.index = new Uint16Array(MAX_SHIPS * (MAX_POINTS - 1) * (ROW.length - 1) * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aWake', new THREE.BufferAttribute(this.data, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uFoam: { value: sceneColor('#fdf4d3') }, uCrest: { value: sceneColor('#a6dbb8') }, uTime: { value: 0 } },
      side: THREE.DoubleSide,
      // Tegnes rett etter havet og uten dybdetest, ellers skjærer bølgene båndet i biter.
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1.5;
  }

  // Legger akterendens posisjon til skipets spor. trail er en liste av [x, z, nx, nz, tid, fart], eldst først.
  track(trail, x, z, rot, speed, t) {
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(x - last[0], z - last[1]) > STEP) {
      trail.push([x, z, Math.cos(rot), -Math.sin(rot), t, Math.abs(speed)]);
      if (trail.length > MAX_POINTS - 1) trail.shift();
    }
  }

  // Bygger nettet på nytt for alle spor. heads gir skipets akterende akkurat nå (eller null om skipet er borte).
  update(tracks, t) {
    const { pos, data, index } = this;
    let v = 0;
    let n = 0;
    let ships = 0;
    for (const { trail, head } of tracks) {
      while (trail.length && t - trail[0][4] > LIFE) trail.shift();
      if (!trail.length || ships++ >= MAX_SHIPS) continue;
      const points = head ? [...trail, head] : trail;
      const first = v;
      for (const [x, z, nx, nz, t0, speed] of points) {
        const age = t - t0;
        const w = halfWidth(age, speed);
        const strength = Math.min(1, speed / 7);
        for (const k of ROW) {
          const px = x + nx * w * k;
          const pz = z + nz * w * k;
          pos.set([px, waveHeight(px, pz, t) + 0.12, pz], v * 3);
          data.set([w * k, w, age, strength], v * 4);
          v++;
        }
      }
      for (let i = 0; i < points.length - 1; i++) {
        for (let k = 0; k < ROW.length - 1; k++) {
          const a = first + i * ROW.length + k;
          const b = a + ROW.length;
          index.set([a, b, a + 1, a + 1, b, b + 1], n);
          n += 6;
        }
      }
    }
    const g = this.mesh.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true;
    g.attributes.aWake.needsUpdate = true;
    g.index.needsUpdate = true;
    this.material.uniforms.uTime.value = t;
  }
}
