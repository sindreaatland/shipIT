// Folk på øyene: noen rusler langs stranda, noen fisker, noen danser rundt et bål, og de vinker når en spiller
// seiler forbi. I kanalen bemanner tollvokterne postene sine. Her er også skummet rundt skjærene.
import * as THREE from 'three';
import { toon } from './toon.js';
import { islandShape } from './world.js';
import { waveHeight } from './ocean.js';
import { coast, mulberry32 } from '../shared.js';

const NEAR = 240; // så langt unna kameraet beveger folk seg. Lenger unna er de for små til å synes
const WAVE = 85; // så nær må en spiller være før de vinker
const SIZE = 1.6;
const SKIN = [0x5b3a26, 0x7d5236, 0xa8734a, 0xd09a6c, 0xf0c49a];
const CLOTH = [0xe8604a, 0xffd34f, 0x3f9c98, 0xf4e6c0, 0x9b4fd6, 0x58a238, 0x4f8fd0, 0xe06aa5];
const PANTS = [0x4b3a2a, 0x2b3a5a, 0x8a6a45, 0x3a1f26];
const HATS = [0xe6c88e, 0xc23a3a, 0x3a1f26, 0xf4e6c0];

// Kroppsdelene: [ledd, midten av delen ut fra leddet, størrelse]. Armer og bein svinger om leddet.
const LIMBS = [
  { at: [-0.22, 0.9, 0], off: [0, -0.45, 0], size: [0.32, 0.9, 0.36] },
  { at: [0.22, 0.9, 0], off: [0, -0.45, 0], size: [0.32, 0.9, 0.36] },
  { at: [0, 0.9, 0], off: [0, 0.45, 0], size: [0.85, 0.95, 0.5] },
  { at: [-0.55, 1.72, 0], off: [0, -0.42, 0], size: [0.25, 0.95, 0.3] },
  { at: [0.55, 1.72, 0], off: [0, -0.42, 0], size: [0.25, 0.95, 0.3] },
  { at: [0, 1.85, 0], off: [0, 0.32, 0], size: [0.6, 0.6, 0.56] },
  { at: [0, 2.42, 0], off: [0, 0.06, 0], size: [1.05, 0.14, 1.05] },
  { at: [0, 2.42, 0], off: [0, 0.24, 0], size: [0.55, 0.3, 0.55] },
];
const PARTS = LIMBS.length;

export function createFolk(islands) {
  const group = new THREE.Group();
  const people = [];
  const fires = [];
  const posts = [];
  const still = []; // stenger og kubber som ikke rører seg: [matrise, farge]
  const rnd = mulberry32(909);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const dummy = new THREE.Object3D();
  const box = (x, y, z, sx, sy, sz, color, rot = 0, tip = 0) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(tip, rot, 0, 'YXZ');
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    still.push([dummy.matrix.clone(), color]);
  };

  const add = (person) => people.push({
    phase: rnd() * 6.28, colors: [pick(PANTS), null, pick(CLOTH), null, null, pick(SKIN), pick(HATS), null], hat: rnd() < 0.7, near: true, ...person,
  });

  for (const isl of islands) {
    const height = islandShape(isl);
    // Et sted på stranda i retning a. `k` er andelen av veien ut til vannkanten.
    const beach = (a, k = 0.87) => {
      const d = coast(isl, a) * k;
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      return [isl.x + x, height(x, z), isl.z + z];
    };
    const count = isl.r < 30 ? 1 : 2 + Math.floor(isl.r / 18);
    for (let i = 0; i < count; i++) {
      const a = rnd() * 6.28;
      if (rnd() < 0.6) {
        // Rusler fram og tilbake mellom to steder på stranda.
        add({ kind: 'walk', beach, a, span: (7 + rnd() * 10) / coast(isl, a), pace: 0.12 + rnd() * 0.08 });
      } else {
        const [x, y, z] = beach(a, 0.93);
        const rot = Math.atan2(Math.cos(a), Math.sin(a));
        add({ kind: 'fish', x, y, z, rot });
      }
    }
    // Bål med folk som danser rundt
    if (isl.r > 42 && isl.land !== 'volcano' && rnd() < 0.75) {
      const [x, y, z] = beach(rnd() * 6.28, 0.8);
      fires.push({ x, y, z, phase: rnd() * 6 });
      for (let i = 0; i < 3; i++) box(x, y + 0.25, z, 0.35, 0.35, 2, 0x4b3a2a, i * 1.05);
      const n = 4 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) add({ kind: 'dance', cx: x, cz: z, y, turn: (i / n) * 6.28, isl, height });
    }
    // Vaktpostene i kanalen: en plattform med flagg, en liten kanon og to voktere.
    for (const p of isl.posts || []) {
      const y = height(p.x - isl.x, p.z - isl.z);
      const root = new THREE.Group();
      root.position.set(p.x, y, p.z);
      const mesh = (geo, color, x, py, z) => {
        const m = new THREE.Mesh(geo, toon({ color, flatShading: true }));
        m.position.set(x, py, z);
        m.castShadow = true;
        return m;
      };
      root.add(mesh(new THREE.BoxGeometry(6, 0.4, 6), 0x8a6a45, 0, 1.6, 0));
      for (const [x, z] of [[-2.7, -2.7], [2.7, -2.7], [-2.7, 2.7], [2.7, 2.7]]) root.add(mesh(new THREE.BoxGeometry(0.4, 5, 0.4), 0x5d4326, x, 0, z));
      const up = new THREE.Group();
      up.add(mesh(new THREE.BoxGeometry(0.2, 7, 0.2), 0x5d4326, -2.6, 5, 2.6));
      const flag = mesh(new THREE.BoxGeometry(0.1, 1.5, 2.4), 0xffd34f, -2.6, 7.6, 1.3);
      const gun = new THREE.Group();
      gun.position.y = 2.5;
      gun.add(mesh(new THREE.CylinderGeometry(0.38, 0.5, 3, 8).rotateX(Math.PI / 2), 0x2a2a33, 0, 0.3, 0.8), mesh(new THREE.BoxGeometry(1.2, 0.8, 1.6), 0x6b4526, 0, -0.3, 0));
      up.add(flag, gun);
      root.add(up);
      group.add(root);
      const post = { up, gun, flag, alive: true, x: p.x, y, z: p.z, rot: isl.side < 0 ? Math.PI / 2 : -Math.PI / 2 };
      posts.push(post);
      for (const s of [-1.7, 1.7]) add({ kind: 'guard', post, side: s, hat: true });
    }
  }

  const unit = new THREE.BoxGeometry(1, 1, 1);
  const color = new THREE.Color();
  const bodies = new THREE.InstancedMesh(unit, toon({ color: 0xffffff }), people.length * PARTS);
  people.forEach((p, i) => {
    const [pants, , shirt, , , skin, hat] = p.colors;
    [pants, pants, shirt, skin, skin, skin, hat, hat].forEach((hex, k) => bodies.setColorAt(i * PARTS + k, color.set(hex)));
    // Fiskeren har en stang som står stille.
    if (p.kind === 'fish') {
      const [fx, fz] = [Math.sin(p.rot), Math.cos(p.rot)];
      box(p.x + fx * 2.6, p.y + 2.9, p.z + fz * 2.6, 0.1, 0.1, 4.6, 0x6b4526, p.rot, -0.5);
    }
  });
  const props = new THREE.InstancedMesh(unit, toon({ color: 0xffffff }), still.length);
  still.forEach(([m, hex], i) => {
    props.setMatrixAt(i, m);
    props.setColorAt(i, color.set(hex));
  });
  const flames = new THREE.InstancedMesh(new THREE.ConeGeometry(1.1, 3.6, 5).translate(0, 1.8, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), fires.length * 2);
  fires.forEach((_, i) => [0xe8401a, 0xffe45a].forEach((hex, k) => flames.setColorAt(i * 2 + k, color.set(hex))));
  // Skummet rundt skjærene løfter seg med bølgene.
  const rocks = islands.flatMap((o) => o.rocks);
  const surf = new THREE.InstancedMesh(new THREE.RingGeometry(1.05, 1.4, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfdf4d3 }), rocks.length);
  for (const mesh of [bodies, props, flames, surf]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  bodies.castShadow = props.castShadow = true;

  const base = new THREE.Matrix4();
  const limb = new THREE.Matrix4();
  const part = new THREE.Matrix4();
  const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

  // Setter kroppsdelene til person `i`. `swing` er vinklene til beina og armene.
  function pose(i, p, x, y, z, rot, [legL, legR, armL, armR], tip = 0) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(tip, rot, 0, 'YXZ');
    dummy.scale.setScalar(SIZE);
    dummy.updateMatrix();
    base.copy(dummy.matrix);
    const angles = [legL, legR, 0, armL, armR, 0, 0, 0];
    LIMBS.forEach(({ at, off, size }, k) => {
      if (k > 5 && !p.hat) return bodies.setMatrixAt(i * PARTS + k, GONE);
      limb.makeRotationX(angles[k]).setPosition(...at);
      part.makeScale(...size).setPosition(...off);
      bodies.setMatrixAt(i * PARTS + k, part.premultiply(limb).premultiply(base));
    });
  }

  function hide(i) {
    for (let k = 0; k < PARTS; k++) bodies.setMatrixAt(i * PARTS + k, GONE);
  }

  return {
    group,
    posts, // { x, z, alive, … }
    // Vaktpost `i` er bemannet, eller skutt ut.
    setPost(i, alive) {
      const p = posts[i];
      p.alive = p.up.visible = alive;
      return p;
    },
    // `ship` er spillerens eget skip, eller null.
    update(t, focus, ship) {
      for (const p of posts) {
        const d = ship ? Math.hypot(ship.x - p.x, ship.z - p.z) : Infinity;
        p.watch = d < 90;
        if (p.watch) p.rot = Math.atan2(ship.x - p.x, ship.z - p.z);
        p.gun.rotation.y = p.rot;
        p.flag.rotation.y = Math.sin(t * 2.2 + p.x) * 0.25;
      }
      people.forEach((p, i) => {
        const [px, pz] = p.beach ? p.beach(p.a).filter((_, k) => k !== 1) : p.post ? [p.post.x, p.post.z] : [p.cx ?? p.x, p.cz ?? p.z];
        const near = Math.hypot(px - focus.x, pz - focus.z) < NEAR && p.post?.alive !== false;
        if (!near) {
          if (p.near) hide(i);
          p.near = false;
          return;
        }
        p.near = true;
        const s = t + p.phase;
        const greet = ship && Math.hypot(ship.x - px, ship.z - pz) < WAVE;
        const wave = -2.7 + Math.sin(s * 9) * 0.35;
        const facing = (x, z) => Math.atan2(ship.x - x, ship.z - z);
        if (p.kind === 'walk') {
          // Går, står litt, og snur. Er det skip i nærheten, stopper de og vinker.
          if (greet) p.pause = Math.min(1, (p.pause || 0) + 0.03);
          else p.pause = Math.max(0, (p.pause || 0) - 0.02);
          p.way = (p.way ?? p.phase) + p.pace * (t - (p.last ?? t)) * (1 - p.pause);
          p.last = t;
          const k = Math.max(-1, Math.min(1, Math.sin(p.way * 2) * 1.4));
          const moving = Math.abs(k) < 1 && p.pause < 0.6;
          const [x, y, z] = p.beach(p.a + p.span * k);
          const [x2, , z2] = p.beach(p.a + p.span * k + 0.01 * Math.sign(Math.cos(p.way * 2)));
          const step = moving ? Math.sin(s * 7) * 0.6 : 0;
          if (moving) p.rot = Math.atan2(x2 - x, z2 - z);
          pose(i, p, x, y + Math.abs(step) * 0.12, z, p.pause > 0.6 && ship ? facing(x, z) : p.rot || 0, [step, -step, -step, p.pause > 0.6 ? wave : step]);
        } else if (p.kind === 'fish') {
          const tug = Math.sin(s * 0.7) > 0.9 ? Math.sin(s * 14) * 0.2 : 0;
          pose(i, p, p.x, p.y, p.z, p.rot, [0, 0, greet ? wave : -1.15 + tug, -1.25 + tug]);
        } else if (p.kind === 'dance') {
          const a = p.turn + t * 0.5;
          const [x, z] = [p.cx + Math.cos(a) * 5.5, p.cz + Math.sin(a) * 5.5];
          const y = p.height(x - p.isl.x, z - p.isl.z);
          const hop = Math.abs(Math.sin(s * 4));
          const kick = Math.sin(s * 4) * 0.7;
          pose(i, p, x, y + hop * 0.6, z, -a + Math.sin(t * 2) * 0.5, [kick, -kick, -2.5 + kick * 0.6, -2.5 - kick * 0.6]);
        } else {
          // Vokterne lader og retter kanonen når noen er i kanalen, og speider ellers.
          const { post } = p;
          const rot = post.rot + (post.watch ? 0 : Math.sin(s * 0.5) * 0.7);
          const x = post.x + Math.cos(post.rot) * p.side;
          const z = post.z - Math.sin(post.rot) * p.side;
          const work = Math.sin(s * 6) * 0.5;
          const arms = !post.watch ? [0.1, p.side > 0 ? -2.2 : 0.1] : p.side > 0 ? [-1.3 + work, -1.3 + work] : [0.1, wave];
          pose(i, p, x, post.y + 1.8, z, rot, [0, 0, ...arms]);
        }
      });
      bodies.instanceMatrix.needsUpdate = true;

      fires.forEach((f, i) => {
        for (const k of [0, 1]) {
          const flick = 1 + Math.sin(t * (11 + k * 5) + f.phase) * 0.2;
          dummy.position.set(f.x + (k ? 0.6 : -0.3), f.y + 0.2, f.z + (k ? -0.6 : 0.3));
          dummy.rotation.set(0, t * 2 + k, 0);
          dummy.scale.set(k ? 0.7 : 1, flick * (k ? 0.7 : 1), k ? 0.7 : 1);
          dummy.updateMatrix();
          flames.setMatrixAt(i * 2 + k, dummy.matrix);
        }
      });
      flames.instanceMatrix.needsUpdate = true;
      rocks.forEach((k, i) => {
        if (Math.hypot(k.x - focus.x, k.z - focus.z) > 500) return;
        dummy.position.set(k.x, waveHeight(k.x, k.z, t) + 0.12, k.z);
        dummy.rotation.set(0, i, 0);
        dummy.scale.setScalar(k.r * (1.08 + 0.1 * Math.sin(t * 1.6 + i)));
        dummy.updateMatrix();
        surf.setMatrixAt(i, dummy.matrix);
      });
      surf.instanceMatrix.needsUpdate = true;
    },
  };
}
