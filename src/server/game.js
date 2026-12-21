// Autoritativ spillsimulering. Ren JS uten Cloudflare-avhengigheter, så den kan testes i Node.
import {
  WORLD,
  GRAVITY,
  BALL_VY,
  CANNON_Y,
  SHIP_HALF_LEN,
  UPGRADES,
  PLAYER_COLORS,
  shipStats,
  cannonRange,
  cannonOffset,
  makeIslands,
  islandBlockRadius,
} from '../shared.js';

const COIN_TARGET = 90;
const BARREL_TARGET = 40;
const RESPAWN_TIME = 5;
const NPC_RESPAWN_TIME = 20;
const WANTED_SCORE = 150;
const NPC_TYPES = {
  m: { name: 'Handelsskip', lv: [1, 0, 0, 0, 0, 0], reward: 120, count: 6 },
  n: { name: 'Marinen', lv: [3, 1, 1, 1, 0, 1], reward: 300, count: 3 },
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

export class Game {
  constructor() {
    this.islands = makeIslands();
    this.ships = new Map();
    this.balls = [];
    this.coins = new Map();
    this.barrels = new Map();
    this.npcRespawns = [];
    this.events = [];
    this.nextId = 1;
    this.time = 0;
    this.spawnTimer = 0;
    this.colorIdx = 0;
    for (let i = 0; i < COIN_TARGET; i++) this.spawnCoin();
    for (let i = 0; i < BARREL_TARGET; i++) this.spawnBarrel();
    for (const kind of Object.keys(NPC_TYPES)) {
      for (let i = 0; i < NPC_TYPES[kind].count; i++) this.spawnNpc(kind);
    }
    this.events.length = 0; // startstatus sendes i init-meldingen
  }

  // ---------- spawning ----------

  freeSpot(margin = 14) {
    for (let i = 0; i < 200; i++) {
      const x = rand(-WORLD + 40, WORLD - 40);
      const z = rand(-WORLD + 40, WORLD - 40);
      if (this.islands.every((o) => Math.hypot(o.x - x, o.z - z) > islandBlockRadius(o) + margin)) {
        return { x, z };
      }
    }
    return { x: 0, z: 0 };
  }

  // Plass langt unna andre spillere og marinen, så man ikke spawner rett i en bredside.
  safeSpot() {
    let best = null;
    let bestD = -1;
    for (let i = 0; i < 14; i++) {
      const p = this.freeSpot(30);
      let d = Infinity;
      for (const o of this.ships.values()) {
        if (o.dead || o.kind === 'm') continue;
        d = Math.min(d, Math.hypot(o.x - p.x, o.z - p.z));
      }
      d = Math.min(d, 250); // langt nok unna er godt nok, ellers havner alle i hjørnene
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  spawnCoin(x, z, value) {
    if (x === undefined) {
      const p = this.freeSpot(8);
      x = p.x;
      z = p.z;
      const r = Math.random();
      value = r < 0.68 ? 5 : r < 0.93 ? 15 : 50;
    }
    const c = { id: this.nextId++, x: r1(x), z: r1(z), v: value };
    this.coins.set(c.id, c);
    this.events.push(['c+', c.id, c.x, c.z, c.v]);
  }

  spawnBarrel() {
    const p = this.freeSpot(10);
    const b = { id: this.nextId++, x: r1(p.x), z: r1(p.z) };
    this.barrels.set(b.id, b);
    this.events.push(['r+', b.id, b.x, b.z]);
  }

  makeShip(kind, name, lv, color, pos) {
    const st = shipStats(lv);
    const s = {
      id: this.nextId++,
      kind,
      name,
      color,
      lv: lv.slice(),
      st,
      x: pos.x,
      z: pos.z,
      rot: rand(-Math.PI, Math.PI),
      speed: 0,
      hp: st.maxHp,
      gold: 0,
      score: 0,
      input: { th: 0, tu: 0, fl: false, fr: false },
      reloadL: 0,
      reloadR: 0,
      lastHit: -100,
      dead: false,
      respawnAt: 0,
      ai: null,
      latchL: false,
      latchR: false,
      dirty: true,
    };
    this.ships.set(s.id, s);
    return s;
  }

  spawnNpc(kind) {
    const def = NPC_TYPES[kind];
    const s = this.makeShip(kind, def.name, def.lv, 0, this.freeSpot(30));
    s.ai = { wx: 0, wz: 0, until: 0, aggro: 0 };
    this.newWaypoint(s);
    return s;
  }

  newWaypoint(s) {
    const p = this.freeSpot(40);
    s.ai.wx = p.x;
    s.ai.wz = p.z;
    s.ai.until = this.time + 90;
  }

  // ---------- spillere ----------

  addPlayer(name) {
    const color = PLAYER_COLORS[this.colorIdx++ % PLAYER_COLORS.length];
    return this.makeShip('p', name, [0, 0, 0, 0, 0, 0], color, this.safeSpot());
  }

  removePlayer(id) {
    if (this.ships.delete(id)) this.events.push(['g', id]);
  }

  setInput(id, th, tu, fl, fr) {
    const s = this.ships.get(id);
    if (!s || s.kind !== 'p') return;
    s.input.th = clamp(Number(th) || 0, 0, 1);
    s.input.tu = clamp(Number(tu) || 0, -1, 1);
    s.input.fl = !!fl;
    s.input.fr = !!fr;
    // Et kjapt tastetrykk kan være over før neste tick, så avfyring huskes til den er behandlet.
    if (fl) s.latchL = true;
    if (fr) s.latchR = true;
  }

  buy(id, idx) {
    const s = this.ships.get(id);
    const up = UPGRADES[idx];
    if (!s || s.kind !== 'p' || s.dead || !up) return;
    const cost = up.costs[s.lv[idx]];
    if (cost === undefined || s.gold < cost) return;
    s.gold -= cost;
    s.lv[idx]++;
    const oldMax = s.st.maxHp;
    s.st = shipStats(s.lv);
    s.hp += s.st.maxHp - oldMax;
    s.dirty = true;
  }

  addGold(s, amount) {
    s.gold += amount;
    s.score += amount;
    s.dirty = true;
    this.events.push(['$', s.id, amount]);
  }

  meta(s) {
    return { i: s.id, k: s.kind, n: s.name, c: s.color, l: s.lv, g: s.gold, s: s.score };
  }

  initMessage(id) {
    return {
      t: 'init',
      id,
      time: this.time,
      ships: [...this.ships.values()].map((s) => this.meta(s)),
      coins: [...this.coins.values()].map((c) => [c.id, c.x, c.z, c.v]),
      barrels: [...this.barrels.values()].map((b) => [b.id, b.x, b.z]),
    };
  }

  // ---------- simulering ----------

  tick(dt) {
    this.time += dt;
    for (const s of this.ships.values()) {
      if (s.dead) {
        if (this.time >= s.respawnAt) this.respawn(s);
        continue;
      }
      if (s.ai) this.think(s);
      this.moveShip(s, dt);
      s.reloadL -= dt;
      s.reloadR -= dt;
      if ((s.input.fl || s.latchL) && s.reloadL <= 0) this.fire(s, 1);
      if ((s.input.fr || s.latchR) && s.reloadR <= 0) this.fire(s, -1);
      s.latchL = s.latchR = false;
      if (s.hp < s.st.maxHp && this.time - s.lastHit > 6) {
        s.hp = Math.min(s.st.maxHp, s.hp + 5 * dt);
      }
    }
    this.separateShips();
    this.updateBalls(dt);
    this.collectCoins();
    this.replenish(dt);
    for (const s of this.ships.values()) {
      if (s.dirty) {
        s.dirty = false;
        this.events.push(['m', this.meta(s)]);
      }
    }
  }

  snapshot() {
    const s = [];
    for (const o of this.ships.values()) {
      if (!o.dead) s.push([o.id, r1(o.x), r1(o.z), r2(o.rot), r1(o.speed), Math.ceil(o.hp)]);
    }
    const msg = { t: 's', time: Math.round(this.time * 1000) / 1000, s, e: this.events };
    this.events = [];
    return msg;
  }

  moveShip(s, dt) {
    const st = s.st;
    const target = st.maxSpeed * s.input.th;
    const acc = target > s.speed ? 5 : 4;
    s.speed += clamp(target - s.speed, -acc * dt, acc * dt);
    // Roret biter dårligere uten fart, men skipet kan alltid snu litt.
    const bite = 0.35 + 0.65 * Math.min(1, Math.abs(s.speed) / (st.maxSpeed * 0.5));
    s.rot = wrap(s.rot + s.input.tu * st.turn * bite * dt);
    const fx = Math.sin(s.rot);
    const fz = Math.cos(s.rot);
    s.x += fx * s.speed * dt;
    s.z += fz * s.speed * dt;

    // Øyer: test baug, midt og akter som tre sirkler.
    for (const o of this.islands) {
      const block = islandBlockRadius(o) + 3;
      if (Math.abs(o.x - s.x) > block + 8 || Math.abs(o.z - s.z) > block + 8) continue;
      for (let k = -1; k <= 1; k++) {
        const px = s.x + fx * k * SHIP_HALF_LEN;
        const pz = s.z + fz * k * SHIP_HALF_LEN;
        const dx = px - o.x;
        const dz = pz - o.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d < block) {
          s.x += (dx / d) * (block - d);
          s.z += (dz / d) * (block - d);
          s.speed *= 0.9;
        }
      }
    }
    s.x = clamp(s.x, -WORLD, WORLD);
    s.z = clamp(s.z, -WORLD, WORLD);
  }

  separateShips() {
    const list = [...this.ships.values()].filter((s) => !s.dead);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d < 10.5) {
          const push = (10.5 - d) / 2;
          a.x -= (dx / d) * push;
          a.z -= (dz / d) * push;
          b.x += (dx / d) * push;
          b.z += (dz / d) * push;
        }
      }
    }
  }

  // side: 1 = babord (venstre), -1 = styrbord (høyre)
  fire(s, side) {
    const st = s.st;
    if (side === 1) s.reloadL = st.reload;
    else s.reloadR = st.reload;
    const fx = Math.sin(s.rot);
    const fz = Math.cos(s.rot);
    const out = [];
    for (let i = 0; i < st.cannons; i++) {
      const off = cannonOffset(i, st.cannons);
      const a = s.rot + side * (Math.PI / 2) + rand(-0.045, 0.045);
      const v = st.ballSpeed * rand(0.95, 1.05);
      const b = {
        id: this.nextId++,
        owner: s.id,
        dmg: st.damage,
        age: 0,
        x: s.x + fx * off + Math.sin(a) * 3,
        y: CANNON_Y,
        z: s.z + fz * off + Math.cos(a) * 3,
        vx: Math.sin(a) * v,
        vy: BALL_VY,
        vz: Math.cos(a) * v,
      };
      this.balls.push(b);
      out.push([b.id, r1(b.x), b.y, r1(b.z), r1(b.vx), b.vy, r1(b.vz)]);
    }
    this.events.push(['b', s.id, side, r2(st.reload), out]);
  }

  updateBalls(dt) {
    const h = dt / 2;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      let gone = false;
      for (let step = 0; step < 2 && !gone; step++) {
        b.vy -= GRAVITY * h;
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.z += b.vz * h;
        b.age += h;
        gone = b.y < -0.5 || b.age > 5 || this.ballHit(b);
      }
      if (gone) this.balls.splice(i, 1);
    }
  }

  ballHit(b) {
    const owner = this.ships.get(b.owner);
    if (b.y < 8) {
      for (const s of this.ships.values()) {
        if (s.dead || s.id === b.owner) continue;
        if (owner && owner.kind !== 'p' && s.kind !== 'p') continue; // NPC-er skader ikke hverandre
        const fx = Math.sin(s.rot);
        const fz = Math.cos(s.rot);
        const dx = b.x - s.x;
        const dz = b.z - s.z;
        const along = clamp(dx * fx + dz * fz, -SHIP_HALF_LEN - 1, SHIP_HALF_LEN + 1);
        const px = dx - fx * along;
        const pz = dz - fz * along;
        if (px * px + pz * pz < 3.5 * 3.5) {
          this.events.push(['h', b.id, 1, r1(b.x), r1(b.y), r1(b.z)]);
          this.damage(s, b.dmg, b.owner);
          return true;
        }
      }
    }
    if (b.y < 3.5) {
      for (const r of this.barrels.values()) {
        if (Math.abs(r.x - b.x) < 2.8 && Math.abs(r.z - b.z) < 2.8) {
          this.barrels.delete(r.id);
          this.events.push(['h', b.id, 3, r.x, 0.8, r.z], ['r-', r.id]);
          if (owner && owner.kind === 'p') this.addGold(owner, 20 + Math.floor(Math.random() * 16));
          return true;
        }
      }
    }
    for (const o of this.islands) {
      const d = Math.hypot(o.x - b.x, o.z - b.z);
      const edge = islandBlockRadius(o);
      // Grov høydeprofil: strand ytterst, ås mot midten.
      if (d < edge && b.y < 1 + (1 - d / edge) * o.r * 0.4) {
        this.events.push(['h', b.id, 2, r1(b.x), r1(b.y), r1(b.z)]);
        return true;
      }
    }
    return false;
  }

  damage(s, dmg, attackerId) {
    s.hp -= dmg;
    s.lastHit = this.time;
    if (s.ai) s.ai.aggro = attackerId;
    if (s.hp <= 0) this.sink(s, attackerId);
  }

  sink(s, killerId) {
    const killer = this.ships.get(killerId);
    this.events.push(['x', s.id, killerId]);
    if (s.kind === 'p') {
      // Halve skatten flyter igjen der skipet gikk ned.
      const lost = Math.floor(s.gold / 2);
      s.gold -= lost;
      const parts = Math.min(8, Math.ceil(lost / 25));
      for (let i = 0; i < parts; i++) {
        const a = (i / parts) * Math.PI * 2;
        this.spawnCoin(s.x + Math.sin(a) * 9, s.z + Math.cos(a) * 9, Math.round(lost / parts));
      }
      s.dead = true;
      s.respawnAt = this.time + RESPAWN_TIME;
      s.dirty = true;
      if (killer && killer.kind === 'p') {
        this.addGold(killer, 50 + 15 * s.lv.reduce((a, b) => a + b, 0));
      }
    } else {
      this.ships.delete(s.id);
      this.events.push(['g', s.id]);
      this.npcRespawns.push({ at: this.time + NPC_RESPAWN_TIME, kind: s.kind });
      if (killer && killer.kind === 'p') this.addGold(killer, NPC_TYPES[s.kind].reward);
    }
  }

  respawn(s) {
    const p = this.safeSpot();
    s.x = p.x;
    s.z = p.z;
    s.rot = rand(-Math.PI, Math.PI);
    s.speed = 0;
    s.hp = s.st.maxHp;
    s.reloadL = s.reloadR = 0;
    s.lastHit = -100;
    s.dead = false;
    s.dirty = true;
  }

  collectCoins() {
    for (const s of this.ships.values()) {
      if (s.kind !== 'p' || s.dead) continue;
      for (const c of this.coins.values()) {
        const dx = c.x - s.x;
        const dz = c.z - s.z;
        if (dx * dx + dz * dz < 64) {
          this.coins.delete(c.id);
          this.events.push(['c-', c.id, s.id]);
          this.addGold(s, c.v);
        }
      }
    }
  }

  replenish(dt) {
    this.spawnTimer += dt;
    if (this.spawnTimer >= 1) {
      this.spawnTimer = 0;
      if (this.coins.size < COIN_TARGET) this.spawnCoin();
      if (this.barrels.size < BARREL_TARGET) this.spawnBarrel();
    }
    for (let i = this.npcRespawns.length - 1; i >= 0; i--) {
      if (this.time >= this.npcRespawns[i].at) {
        this.spawnNpc(this.npcRespawns[i].kind);
        this.npcRespawns.splice(i, 1);
      }
    }
  }

  // ---------- NPC-styring ----------

  think(s) {
    const ai = s.ai;
    const inp = s.input;
    inp.fl = inp.fr = false;
    let th = 0.55;
    let desired;

    let target = null;
    if (s.kind === 'n') {
      let best = 200;
      for (const o of this.ships.values()) {
        if (o.kind !== 'p' || o.dead) continue;
        // Marinen jakter bare ettersøkte pirater (nok tjent gull) og dem som skyter på den,
        // så nye spillere får seile i fred til de selv yppar til strid.
        const hostile = o.id === ai.aggro;
        if (!hostile && o.score < WANTED_SCORE) continue;
        const d = Math.hypot(o.x - s.x, o.z - s.z) * (hostile ? 0.6 : 1);
        if (d < best) {
          best = d;
          target = o;
        }
      }
    }

    if (target) {
      const dx = target.x - s.x;
      const dz = target.z - s.z;
      const d = Math.hypot(dx, dz);
      const range = cannonRange(s.st);
      const bearing = Math.atan2(dx, dz);
      const rel = wrap(bearing - s.rot); // positiv = målet ligger til babord
      th = 1;
      if (d > range * 0.75) {
        desired = bearing;
      } else {
        // Legg bredsiden til: målet skal ligge rett ut fra siden.
        desired = bearing - (rel >= 0 ? 1 : -1) * (Math.PI / 2);
        th = 0.6;
      }
      if (d < range * 1.05) {
        if (Math.abs(rel - Math.PI / 2) < 0.22) inp.fl = true;
        if (Math.abs(rel + Math.PI / 2) < 0.22) inp.fr = true;
      }
    } else {
      if (Math.hypot(ai.wx - s.x, ai.wz - s.z) < 35 || this.time > ai.until) this.newWaypoint(s);
      desired = Math.atan2(ai.wx - s.x, ai.wz - s.z);
      if (s.kind === 'm' && this.time - s.lastHit < 10) th = 1; // flykter
    }

    // Styr unna øyer som ligger i kursen.
    for (const o of this.islands) {
      const dx = o.x - s.x;
      const dz = o.z - s.z;
      const d = Math.hypot(dx, dz);
      const clear = islandBlockRadius(o) + 16;
      if (d > clear + 60) continue;
      const rel = wrap(Math.atan2(dx, dz) - s.rot);
      const half = Math.asin(Math.min(1, clear / d));
      if (Math.abs(rel) < half + 0.15) {
        desired = s.rot + (rel > 0 ? -1.2 : 1.2);
        break;
      }
    }

    inp.tu = clamp(wrap(desired - s.rot) * 2.5, -1, 1);
    inp.th = th;
  }
}
