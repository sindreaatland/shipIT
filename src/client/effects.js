// Partikler (røyk, ild, sprut, skum) i ett enkelt draw call, og vrakrester som flyter på vannet.
import * as THREE from 'three';
import { toon } from './toon.js';
import { waveHeight } from './ocean.js';

const MAX = 9000;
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
        const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          if (vAdd > 1.5) {
            // Flammer dekker det som ligger bak, så de er like oransje mot lys himmel som mot mørkt vann.
            float a = min(vColor.a, 1.0);
            gl_FragColor = vec4(vColor.rgb * a, a);
          } else if (vAdd > 0.5) {
            // Ild og glimt legges oppå bildet (additivt) med hard kant.
            gl_FragColor = vec4(vColor.rgb * vColor.a, 0.0);
          } else {
            // Røyk, skum og sprut er dekkende piksler i rutemønster i stedet for gjennomsiktige skyer.
            ivec2 p = ivec2(mod(gl_FragCoord.xy, 4.0));
            if (vColor.a * (1.25 - d * d * 0.6) < (BAYER[p.y * 4 + p.x] + 0.5) / 16.0) discard;
            gl_FragColor = vec4(vColor.rgb * 2.4, 1.0);
          }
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
    for (let i = 0; i < 10; i++) {
      const sp = rand(4, 18);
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

  // Røyk fra et skadet skip: lys ved små skader, svart og tett når det brenner. Den stiger over mastene
  // og driver av med vinden (wx, wz).
  smoke(x, y, z, dark, wx, wz) {
    const g = dark ? rand(0.012, 0.045) : rand(0.1, 0.17);
    this.spawn(x + rand(-1, 1), y, z + rand(-1, 1), wx + rand(-1, 1), rand(5, 9), wz + rand(-1, 1), rand(2.6, 4.2), 1.6, rand(6, 10), g, g, g, dark ? 1 : 0.85, 0, -0.5, 0.35);
  }

  // Én dott av teppet fra røykpottene: mørk nede ved vannet og lys på toppen. `thin` er røyk man skal se gjennom.
  veil(x, y, z, wx, wz, thin) {
    const g = 0.15 + 0.017 * y + rand(-0.03, 0.03);
    this.spawn(x, y, z, wx * 0.25 + rand(-0.8, 0.8), rand(0.3, 1.6), wz * 0.25 + rand(-0.8, 0.8), rand(1.8, 3), rand(4, 7), rand(10, 14), g, g, g * 1.12, thin ? 0.32 : 2.2, 0, -0.1, 0.2);
  }

  fire(x, y, z) {
    this.spawn(x + rand(-0.7, 0.7), y, z + rand(-0.7, 0.7), rand(-0.6, 0.6), rand(4, 9), rand(-0.6, 0.6), rand(0.3, 0.6), rand(2.0, 3.0), 0.5, 3.2, rand(1.0, 1.9), 0.25, 1, 1);
  }

  // Et bål: hvitglødende kjerne, oransje tunger som slikker oppover og bøyer av med vinden (wx, wz),
  // røde tupper og gnister som virvler til værs. Brukes av brennende olje og skip som står i brann.
  // Partiklene krymper bort i stedet for å blekne, så flammene holder seg klare helt til de er borte.
  flame(x, y, z, wx, wz, size = 1) {
    this.spawn(x, y, z, rand(-0.5, 0.5), rand(1.5, 4), rand(-0.5, 0.5), rand(0.25, 0.45), rand(1.5, 2.2) * size, 0.6 * size, 7.0, 3.6, 0.5, 1.5, 2);
    for (let i = 0; i < 3; i++) {
      this.spawn(x + rand(-1, 1), y + rand(0, 1.5), z + rand(-1, 1), wx * 0.35 + rand(-1.2, 1.2), rand(8, 17), wz * 0.35 + rand(-1.2, 1.2),
        rand(0.45, 0.9), rand(1.2, 2.0) * size, 0.2, 5.2, rand(0.9, 1.9), 0.1, 1.6, 2, -6, 0.5);
    }
    if (Math.random() < 0.7) {
      this.spawn(x + rand(-0.6, 0.6), y + 2.5, z + rand(-0.6, 0.6), wx * 0.6 + rand(-1, 1), rand(15, 23), wz * 0.6 + rand(-1, 1),
        rand(0.5, 0.9), rand(0.8, 1.3) * size, 0.12, 3.6, 0.35, 0.05, 1.6, 2, -4, 0.4);
    }
    if (Math.random() < 0.35) {
      this.spawn(x, y + 1, z, wx + rand(-4, 4), rand(12, 28), wz + rand(-4, 4), rand(0.8, 1.8), 0.4, 0.2, 8, 4, 0.8, 2, 1, 7, 0.5);
    }
  }

  // Sjøsprøyt som slår opp fra baugen.
  spray(x, y, z, dx, dz) {
    for (let i = 0; i < 3; i++) {
      this.spawn(x, y, z, dx * rand(2, 7) + rand(-1.5, 1.5), rand(3, 8), dz * rand(2, 7) + rand(-1.5, 1.5), rand(0.4, 0.8), 0.6, rand(1.0, 1.7), 0.88, 0.95, 1, 0.8, 0, 24, 0.4);
    }
  }

  // Vindkast: korte skumstriper som driver med vinden over vannflaten.
  gust(x, z, vx, vz) {
    this.foam.spawn(x, 0, z, vx, 0, vz, rand(0.9, 1.6), 0.5, 0.9, 0.86, 0.94, 1, 0.5, 0, 0, 0, 1);
  }

  // Skumring som brer seg der et skip går ned.
  ring(x, z, r) {
    for (let i = 0; i < 14; i++) {
      const a = rand(0, 6.28);
      this.foam.spawn(x + Math.cos(a) * r, 0, z + Math.sin(a) * r, Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5, rand(1, 1.8), 1.4, 3, 0.9, 0.96, 1, 0.6, 0, 0, 0.5, 1);
    }
  }

  sparkle(x, y, z) {
    for (let i = 0; i < 10; i++) {
      const a = rand(0, 6.28);
      this.spawn(x, y, z, Math.cos(a) * rand(2, 6), rand(3, 9), Math.sin(a) * rand(2, 6), rand(0.4, 0.8), 0.7, 0.2, 3.0, 2.2, 0.5, 1, 1, 14, 1);
    }
  }
}

// Planker og vrakgods: kastes ut ved treff og senkninger, flyter en stund og synker så.
export class Debris {
  constructor(max = 80) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.7, 0.2, 0.45),
      toon({ color: 0x7c5632 }),
      max,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.items = Array.from({ length: max }, () => ({ life: 0 }));
    this.next = 0;
    this.dummy = new THREE.Object3D();
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, this.dummy.matrix);
  }

  burst(x, y, z, count, power) {
    for (let n = 0; n < count; n++) {
      const a = rand(0, 6.28);
      const sp = rand(0.3, 1) * power;
      Object.assign(this.items[this.next++ % this.items.length], {
        life: rand(6, 11), floating: false, size: rand(0.5, 1.2),
        x, y, z, vx: Math.cos(a) * sp, vy: rand(0.5, 1.2) * power, vz: Math.sin(a) * sp,
        rx: rand(0, 6.28), ry: rand(0, 6.28), rz: rand(0, 6.28), spin: rand(-7, 7),
      });
    }
  }

  update(dt, t) {
    const d = this.dummy;
    this.items.forEach((it, i) => {
      if (it.life <= 0) return;
      it.life -= dt;
      const sea = waveHeight(it.x, it.z, t);
      if (!it.floating) {
        it.vy -= 26 * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.rx += it.spin * dt;
        it.rz += it.spin * 0.6 * dt;
        if (it.y < sea && it.vy < 0) it.floating = true;
      } else {
        // Flyter flatt, vugger litt, og glir under de siste sekundene.
        it.x += it.vx * 0.1 * dt;
        it.z += it.vz * 0.1 * dt;
        it.y = sea + 0.08 - Math.max(0, 1.5 - it.life) * 1.2;
        it.rx = Math.sin(t * 1.7 + i) * 0.2;
        it.rz = Math.cos(t * 1.3 + i) * 0.2;
      }
      d.position.set(it.x, it.y, it.z);
      d.rotation.set(it.rx, it.ry, it.rz);
      d.scale.setScalar(it.life > 0 ? it.size : 0);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
