// Battle: to lag i et speilvendt hav. Hvert lag har fem skattekister i havna si, og det gjelder å stjele kistene til
// de andre. Havet virker som ellers (se game.js), men alle begynner likt, og ingenting tas med ut av runden.
import { BATTLE, HARBOURS, PLAYER_COLORS, WORLD, makeBattleIslands, saveOf, savedLevels } from '../shared.js';
import { Game } from './game.js';

const PAY = 3; // så mange ganger mer er alt gull verdt, så det rekker til noe på et kvarter
const START_GOLD = 300;
const STILL = 3; // så sakte må skuta gå for å få kista om bord
const REACH = 12; // så nær må man være en kiste som flyter
const PATROL = 0.5; // gulltransporten tåler halvparten av det den ellers gjør
const r1 = (v) => Math.round(v * 10) / 10;
const rand = (a, b) => a + Math.random() * (b - a);

export class Battle extends Game {
  // `roster` er hvem som var på hvilket lag i forrige runde: [nøkkel, lag]. Den første i lista bestemmer.
  constructor(roster = []) {
    super(makeBattleIslands(), PAY);
    this.roster = new Map(roster);
    this.gone = new Map(); // skutene til dem som har falt ut, så de får dem igjen når de kommer tilbake
    this.phase = 'lobby'; // så 'play' og 'over'
    this.until = 0;
    this.extra = false; // det står likt, og neste kiste avgjør
    this.score = [0, 0];
    this.winner = -1; // 2 er uavgjort
    // Kistene: `team` er eieren, og `at` er 'home', 'ship', 'sea' eller 'won'.
    this.chests = HARBOURS.flatMap((_, team) => Array.from({ length: BATTLE.chests }, () => ({ team, at: 'home' })));
    this.npcRespawns = []; // gulltransporten legger ut midtveis
    this.crossing = Math.random() < 0.5 ? 1 : -1; // veien den tar langs midten
    this.windSide = this.crossing;
    this.windBase = Math.random() < 0.5 ? 0 : Math.PI;
    this.wind = this.windTarget = this.windBase;
    this.news = true;
  }

  // ---------- rommet ----------

  join(name, key) {
    const uid = key || `#${this.nextId}`;
    const old = this.gone.get(uid);
    this.gone.delete(uid);
    const s = this.addPlayer(name, old?.save, uid);
    s.missionAt = Infinity; // ingen historie her
    if (old) {
      Object.assign(s, old.stats);
      s.hp = s.st.maxHp;
    } else {
      s.gold = START_GOLD;
      s.score = 0;
      s.delivered = s.sunk = 0;
    }
    const size = (team) => [...this.ships.values()].filter((o) => o !== s && o.team === team).length;
    this.enlist(s, this.roster.get(uid) ?? (size(0) > size(1) ? 1 : 0));
    return s;
  }

  enlist(s, team) {
    s.team = team;
    s.color = PLAYER_COLORS[team];
    this.roster.set(s.uid, team);
    this.berth(s);
    for (const o of this.players()) o.dirty = true; // hvem som er på lag med hvem
    this.news = true;
  }

  removePlayer(id) {
    const s = this.ships.get(id);
    if (s) {
      const save = saveOf(s);
      this.dropChest(s);
      this.gone.set(s.uid, { save: { ...save, lv: savedLevels(save.keys, save.lv) }, stats: { delivered: s.delivered, sunk: s.sunk } });
    }
    super.removePlayer(id);
    this.news = true;
  }

  players() {
    return [...this.ships.values()].filter((s) => s.kind === 'p');
  }

  // Den som har vært lengst i rommet, starter runden.
  host() {
    const here = new Map(this.players().map((s) => [s.uid, s.id]));
    for (const uid of this.roster.keys()) if (here.has(uid)) return here.get(uid);
    return 0;
  }

  swap(id) {
    const s = this.ships.get(id);
    if (s && this.phase === 'lobby') this.enlist(s, 1 - s.team);
  }

  start(id) {
    if (this.phase !== 'lobby' || id !== this.host()) return;
    this.phase = 'play';
    this.until = this.time + BATTLE.time;
    this.npcRespawns.push({ at: this.time + BATTLE.gold, kind: 'g', sea: 0 });
    for (const s of this.players()) s.latchL = s.latchR = s.latchF = s.latchB = s.latchM = s.latchO = s.latchX = s.latchS = false;
    this.news = true;
  }

  // ---------- det som er annerledes på havet ----------

  mayPass() {
    return false;
  }

  allied(id, otherId) {
    const [a, b] = [this.ships.get(id), this.ships.get(otherId)];
    return !!a && !!b && a !== b && a.team !== undefined && a.team === b.team;
  }

  setAlly() {} // laget er alliansen

  nextMission() {}

  // Marinen bryr seg ikke om at lagene skyter på hverandre.
  wrong(s, attackerId, harm) {
    if (s.kind !== 'p') super.wrong(s, attackerId, harm);
  }

  meta(s) {
    const m = super.meta(s);
    if (s.kind === 'p') Object.assign(m, { tm: s.team, a: this.players().filter((o) => o !== s && o.team === s.team).map((o) => o.id) });
    return m;
  }

  // Vinden står aldri rett mot noen av havnene. Den heller mot det ene laget, og så like mye og like lenge mot det andre.
  shiftWind() {
    if (this.windPair) {
      this.windPair = false;
      this.windSide *= -1;
    } else {
      this.windPair = true;
      this.windLean = rand(0.35, 1.15);
    }
    this.windHold = 25;
    const at = this.windBase + this.windSide * this.windLean;
    this.windTarget = Math.atan2(Math.sin(at), Math.cos(at));
  }

  // Alle begynner utenfor sin egen havn, med baugen mot midten.
  berth(s) {
    const { x, z, side } = HARBOURS[s.team];
    let best = -1;
    for (let i = 0; i < 12; i++) {
      const p = { x: x - side * rand(15, 60), z: z + rand(-60, 60) };
      if (!this.clear(p.x, p.z, 8)) continue;
      let d = 60;
      for (const o of this.ships.values()) if (o !== s && !o.dead) d = Math.min(d, Math.hypot(o.x - p.x, o.z - p.z));
      if (d > best) [best, s.x, s.z] = [d, p.x, p.z];
    }
    s.rot = (-side * Math.PI) / 2;
  }

  respawn(s) {
    super.respawn(s);
    if (s.kind === 'p') this.berth(s);
  }

  // Gulltransporten seiler fram og tilbake langs midten, like langt fra begge lag.
  spawnNpc(kind, sea) {
    const s = super.spawnNpc(kind, sea);
    if (kind === 'g') {
      Object.assign(s, { x: 0, z: -this.crossing * (WORLD - 60), rot: this.crossing > 0 ? 0 : Math.PI });
      s.ai.soft = 1 / PATROL;
      this.newWaypoint(s);
    }
    return s;
  }

  newWaypoint(s) {
    if (s.kind !== 'g') return super.newWaypoint(s);
    Object.assign(s.ai, { wx: 0, wz: this.crossing * (WORLD - 90), until: this.time + 600 });
    this.crossing *= -1;
  }

  sink(s, killerId, free) {
    super.sink(s, killerId, free);
    this.dropChest(s);
    const killer = this.ships.get(killerId);
    if (s.kind === 'p' && killer?.kind === 'p') {
      killer.sunk++;
      this.news = true;
    }
  }

  // ---------- kistene ----------

  dropChest(s) {
    const c = s.chest;
    if (!c) return;
    s.chest = null;
    Object.assign(c, { at: 'sea', ship: 0, x: r1(s.x), z: r1(s.z), until: this.time + BATTLE.adrift });
    this.tell('lost', s, c);
  }

  // Det som skjer med en kiste, så alle får det med seg.
  tell(what, s, c) {
    this.events.push(['bc', what, s?.id || 0, c.team]);
    this.news = true;
  }

  takeChest(s, c) {
    Object.assign(c, { at: 'ship', ship: s.id });
    s.chest = c;
    this.tell('took', s, c);
  }

  updateChests() {
    for (const s of this.players()) {
      const foe = 1 - s.team;
      const inside = ({ x, z, r }) => !s.dead && Math.hypot(s.x - x, s.z - z) < r;
      if (s.chest && inside(HARBOURS[s.team])) {
        s.chest.at = 'won';
        this.tell('won', s, s.chest);
        s.chest = null;
        s.delivered++;
        this.score[s.team]++;
      }
      // Bare én kiste fra hver havn er ute om gangen, ellers tømmer et stort lag havna i én omgang.
      const next = !s.chest && inside(HARBOURS[foe]) && Math.abs(s.speed) < STILL && !this.chests.some((c) => c.team === foe && (c.at === 'ship' || c.at === 'sea')) && this.chests.find((c) => c.team === foe && c.at === 'home');
      if (!next === !!s.loadAt) {
        s.loadAt = next ? this.time + BATTLE.load : 0;
        this.news = true;
      }
      if (next && this.time >= s.loadAt) {
        s.loadAt = 0;
        this.takeChest(s, next);
      }
    }
    for (const c of this.chests) {
      if (c.at !== 'sea') continue;
      const near = this.players().filter((s) => !s.dead && !(s.team !== c.team && s.chest) && Math.hypot(s.x - c.x, s.z - c.z) < Math.max(REACH, s.st.reach));
      const s = near.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
      if (s && s.team !== c.team) this.takeChest(s, c);
      else if (s || this.time >= c.until) {
        c.at = 'home';
        this.tell('back', s, c);
      }
    }
  }

  // Først til fem, ellers flest når tiden er ute. Står det likt, avgjør den neste kista.
  updateScore() {
    const [red, blue] = this.score;
    const late = this.time >= this.until;
    if (Math.max(red, blue) >= BATTLE.chests || ((late || this.extra) && red !== blue)) this.finish(red > blue ? 0 : 1);
    else if (late && this.extra) this.finish(2);
    else if (late) {
      this.extra = true;
      this.until += BATTLE.extra;
      this.news = true;
    }
  }

  finish(winner) {
    this.phase = 'over';
    this.winner = winner;
    this.news = true;
  }

  // ---------- simulering ----------

  tick(dt) {
    if (this.phase === 'play') {
      super.tick(dt);
      this.updateChests();
      this.updateScore();
    } else {
      // Før start og etter slutt ligger havet stille.
      this.time += dt;
      this.tellShips();
    }
    if (this.news) {
      this.news = false;
      this.events.push(['bt', this.state()]);
    }
  }

  state() {
    return {
      ph: this.phase,
      until: r1(this.until),
      x: this.extra ? 1 : 0,
      host: this.host(),
      sc: this.score,
      w: this.winner,
      ch: this.chests.map((c) => (c.at === 'ship' ? [c.team, c.at, c.ship] : c.at === 'sea' ? [c.team, c.at, c.x, c.z] : [c.team, c.at])),
      ld: this.players().filter((s) => s.loadAt).map((s) => [s.id, r1(s.loadAt)]),
      pl: this.players().map((s) => [s.id, s.delivered, s.sunk]),
    };
  }

  initMessage(id) {
    return { ...super.initMessage(id), battle: this.state() };
  }
}
