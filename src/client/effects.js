// Partikler (røyk, ild, sprut, skum) i ett enkelt draw call, pluss syntetisk lyd.
import * as THREE from 'three';
import { waveHeight } from './ocean.js';

const MAX = 6000;
const rand = (a, b) => a + Math.random() * (b - a);

export class Particles {
  constructor(renderer, surface = false) {
    // Skum som ligger på vannflaten tegnes i et eget lag rett etter havet og uten dybdetest,
    // ellers skjærer bølgene partiklene i to. Skip og øyer tegnes etterpå og dekker dem.
    this.foam = surface ? null : new Particles(renderer, true);
    this.count = 0;
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 4);
    this.aux = new Float32Array(MAX * 2); // størrelse, additiv-andel
    this.vel = new Float32Array(MAX * 3);
    // alder, levetid, startstørrelse, sluttstørrelse, tyngdekraft, luftmotstand, alfa, flyter-på-vannet
    this.sim = new Float32Array(MAX * 8);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aux', new THREE.BufferAttribute(this.aux, 2).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 800 } },
      vertexShader: /* glsl */ `
        attribute vec4 color;
        attribute vec2 aux;
        uniform float uScale;
        varying vec4 vColor;
        varying float vAdd;
        void main() {
          vColor = color;
          vAdd = aux.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aux.x * uScale / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vColor;
        varying float vAdd;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.25, d) * vColor.a;
          // Røyk og skum løftes til scenens lysnivå; ild (vAdd = 1) er allerede HDR.
          gl_FragColor = vec4(vColor.rgb * mix(2.4, 1.0, vAdd), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // Forhåndsmultiplisert alfa etter tonemapping: vAdd = 1 gir ren additiv blanding, 0 vanlig.
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vAdd));
        }`,
      transparent: !surface,
      depthTest: !surface,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = surface ? -1 : 0;
    this.renderer = renderer;
  }

  spawn(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, add = 0, grav = 0, drag = 0, surf = 0) {
    if (this.count >= MAX) return;
    const i = this.count++;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([r, g, b, a], i * 4);
    this.aux.set([s0, add], i * 2);
    this.sim.set([0, life, s0, s1, grav, drag, a, surf], i * 8);
  }

  update(dt, t, camera) {
    if (this.foam) this.foam.update(dt, t, camera);
    const { pos, vel, col, aux, sim } = this;
    for (let i = this.count - 1; i >= 0; i--) {
      const s = i * 8;
      const age = (sim[s] += dt);
      if (age >= sim[s + 1]) {
        // Fyll hullet med den siste partikkelen.
        const j = --this.count;
        if (i !== j) {
          pos.copyWithin(i * 3, j * 3, j * 3 + 3);
          vel.copyWithin(i * 3, j * 3, j * 3 + 3);
          col.copyWithin(i * 4, j * 4, j * 4 + 4);
          aux.copyWithin(i * 2, j * 2, j * 2 + 2);
          sim.copyWithin(s, j * 8, j * 8 + 8);
        }
        continue;
      }
      const k = age / sim[s + 1];
      const p = i * 3;
      const drag = Math.max(0, 1 - sim[s + 5] * dt);
      vel[p] *= drag;
      vel[p + 1] = vel[p + 1] * drag - sim[s + 4] * dt;
      vel[p + 2] *= drag;
      pos[p] += vel[p] * dt;
      pos[p + 1] += vel[p + 1] * dt;
      pos[p + 2] += vel[p + 2] * dt;
      if (sim[s + 7]) pos[p + 1] = waveHeight(pos[p], pos[p + 2], t) + 0.15;
      aux[i * 2] = sim[s + 2] + (sim[s + 3] - sim[s + 2]) * k;
      col[i * 4 + 3] = sim[s + 6] * (1 - k) * Math.min(1, age * 12);
    }
    const g = this.points.geometry;
    g.setDrawRange(0, this.count);
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.attributes.aux.needsUpdate = true;
    const h = this.renderer.domElement.height;
    this.material.uniforms.uScale.value = (h * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  }

  muzzle(x, y, z, dx, dz) {
    for (let i = 0; i < 4; i++) {
      this.spawn(x + dx * i * 0.5, y, z + dz * i * 0.5, dx * 8, 0, dz * 8, 0.14, 1.6, 3.4 - i * 0.5, 3.0, 1.5, 0.4, 1, 1);
    }
    for (let i = 0; i < 7; i++) {
      const sp = rand(4, 16);
      const g = rand(0.55, 0.85);
      this.spawn(x, y, z, dx * sp + rand(-2, 2), rand(0.5, 3), dz * sp + rand(-2, 2), rand(1.2, 2.4), 1.2, rand(4, 6.5), g, g, g, 0.5, 0, -0.6, 2.2);
    }
  }

  trail(x, y, z) {
    this.spawn(x, y, z, rand(-0.4, 0.4), rand(0, 0.6), rand(-0.4, 0.4), 0.55, 0.5, 1.3, 0.75, 0.75, 0.75, 0.3, 0, 0, 1);
  }

  splash(x, y, z) {
    for (let i = 0; i < 16; i++) {
      const a = rand(0, 6.28);
      const sp = rand(0.5, 4.5);
      this.spawn(x, y, z, Math.cos(a) * sp, rand(7, 17), Math.sin(a) * sp, rand(0.7, 1.2), 0.9, rand(1.4, 2.4), 0.85, 0.93, 0.97, 0.75, 0, 26, 0.4);
    }
    for (let i = 0; i < 10; i++) {
      const a = rand(0, 6.28);
      const sp = rand(2, 5);
      this.foam.spawn(x, y, z, Math.cos(a) * sp, 0, Math.sin(a) * sp, rand(1.2, 2.2), 1.2, 3.4, 0.9, 0.95, 0.97, 0.4, 0, 0, 1.5, 1);
    }
  }

  woodHit(x, y, z) {
    this.spawn(x, y, z, 0, 0, 0, 0.16, 2.5, 5.5, 3.0, 1.6, 0.5, 1, 1);
    for (let i = 0; i < 12; i++) {
      const a = rand(0, 6.28);
      const sp = rand(3, 11);
      this.spawn(x, y, z, Math.cos(a) * sp, rand(3, 12), Math.sin(a) * sp, rand(0.6, 1.1), 0.45, 0.3, 0.45, 0.3, 0.16, 1, 0, 26, 0.3);
    }
    for (let i = 0; i < 6; i++) {
      const g = rand(0.25, 0.5);
      this.spawn(x, y, z, rand(-2, 2), rand(1, 4), rand(-2, 2), rand(1, 2), 1.5, rand(4, 6), g, g, g, 0.55, 0, -0.5, 1.5);
    }
  }

  dust(x, y, z) {
    for (let i = 0; i < 12; i++) {
      this.spawn(x, y, z, rand(-4, 4), rand(2, 9), rand(-4, 4), rand(0.8, 1.5), 1, rand(3, 5), 0.8, 0.72, 0.52, 0.6, 0, 9, 1.2);
    }
  }

  explosion(x, y, z) {
    for (let i = 0; i < 10; i++) {
      this.spawn(x + rand(-3, 3), y + rand(0, 3), z + rand(-3, 3), rand(-3, 3), rand(2, 8), rand(-3, 3), rand(0.3, 0.6), 3, rand(7, 11), 3.2, 1.4, 0.3, 1, 1);
    }
    for (let i = 0; i < 26; i++) {
      const a = rand(0, 6.28);
      const sp = rand(4, 16);
      this.spawn(x, y + 1, z, Math.cos(a) * sp, rand(5, 20), Math.sin(a) * sp, rand(0.8, 1.6), 0.6, 0.35, 0.42, 0.28, 0.15, 1, 0, 26, 0.3);
    }
    for (let i = 0; i < 16; i++) {
      const g = rand(0.12, 0.32);
      this.spawn(x + rand(-4, 4), y + rand(0, 4), z + rand(-4, 4), rand(-2, 2), rand(2, 6), rand(-2, 2), rand(2, 4), 3, rand(8, 13), g, g, g, 0.7, 0, -0.8, 0.8);
    }
  }

  wake(x, z, spread) {
    this.foam.spawn(x + rand(-spread, spread), 0, z + rand(-spread, spread), rand(-0.6, 0.6), 0, rand(-0.6, 0.6), rand(2.5, 4.5), 0.9, rand(2.2, 3.4), 0.92, 0.96, 0.98, 0.28, 0, 0, 0, 1);
  }

  bubbles(x, z) {
    this.foam.spawn(x + rand(-4, 4), 0, z + rand(-5, 5), 0, 0, 0, rand(0.6, 1.4), 1, rand(2.5, 4), 0.92, 0.97, 1, 0.45, 0, 0, 0, 1);
  }

  sparkle(x, y, z) {
    for (let i = 0; i < 10; i++) {
      const a = rand(0, 6.28);
      this.spawn(x, y, z, Math.cos(a) * rand(2, 6), rand(3, 9), Math.sin(a) * rand(2, 6), rand(0.4, 0.8), 0.7, 0.2, 3.0, 2.2, 0.5, 1, 1, 14, 1);
    }
  }
}

// ---------- lyd ----------

let ctx = null;
let noise = null;

export function initAudio() {
  if (ctx) return;
  try {
    ctx = new AudioContext();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
  }
}

function burst(vol, dur, f0, f1) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = rand(0.7, 1.2);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(f0, ctx.currentTime);
  lp.frequency.exponentialRampToValueAtTime(f1, ctx.currentTime + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  src.connect(lp).connect(g).connect(ctx.destination);
  src.start();
  src.stop(ctx.currentTime + dur);
}

function tone(freq, vol, dur, delay = 0) {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = freq;
  const g = ctx.createGain();
  const t = ctx.currentTime + delay;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

// dist er avstanden fra lytteren; lyder langt unna blir svakere.
const falloff = (dist) => 1 / (1 + (dist / 70) ** 2);

export const sfx = {
  cannon(dist) {
    if (!ctx) return;
    const v = falloff(dist);
    if (v < 0.02) return;
    burst(0.7 * v, 0.7, 900, 60);
    tone(rand(55, 70), 0.5 * v, 0.35);
  },
  hit(dist) {
    if (!ctx) return;
    const v = falloff(dist);
    if (v > 0.02) burst(0.5 * v, 0.25, 2600, 300);
  },
  splash(dist) {
    if (!ctx) return;
    const v = falloff(dist);
    if (v > 0.05) burst(0.12 * v, 0.4, 3000, 600);
  },
  sink(dist) {
    if (!ctx) return;
    const v = falloff(dist);
    if (v > 0.02) burst(0.9 * v, 1.6, 700, 40);
  },
  coin() {
    if (!ctx) return;
    tone(1318, 0.12, 0.12);
    tone(1760, 0.12, 0.25, 0.07);
  },
  buy() {
    if (!ctx) return;
    tone(523, 0.12, 0.15);
    tone(659, 0.12, 0.15, 0.09);
    tone(784, 0.14, 0.3, 0.18);
  },
};
