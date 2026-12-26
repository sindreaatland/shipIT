// Autoritativ spillsimulering. Ren JS uten Cloudflare-avhengigheter, så den kan testes i Node.
import {
  WORLD,
  BATTLE,
  SEAS,
  seaOf,
  inSea,
  NARROWS,
  GRAVITY,
  BALL_VY,
  CANNON_Y,
  SHIP_HALF_LEN,
  UPGRADES,
  SHIP,
  SHIPS,
  TOP_CLASS,
  changeShip,
  savedPaid,
  sellPrice,
  shipWorth,
  savedFleet,
  CLASS_START,
  KEGS,
  OIL,
  OIL_TIME,
  PARTS,
  CREW,
  GEAR,
  rigged,
  hullGap,
  canBoard,
  STEEL,
  SILK,
  OAK,
  matNeed,
  onDuty,
  AMMO,
  MAX_AMMO,
  MAX_TORN,
  LOB_MIN,
  LOB_VY,
  LOB_TIME,
  LOB_BLAST,
  PLAYER_COLORS,
  MISSIONS,
  BOTTLES,
  levelCap,
  gunOffset,
  shipStats,
  windFactor,
  cannonRange,
  savedArms,
  makeIslands,
  islandBlockRadius,
  coast,
  shoreDist,
  yardAt,
} from '../shared.js';
import { STORY, savedStory, seaOpen, storyStep, trophies } from '../story.js';

// Det som flyter i hvert av de to havene.
const COIN_TARGET = [180, 120];
const BARREL_TARGET = [80, 50];
const RESPAWN_TIME = 5;
const NPC_RESPAWN_TIME = 20;
const SEASONED_SCORE = 150; // så mye må en pirat ha tjent før marinen ruster seg opp etter hen
const NPC_TYPES = {
  m: { name: 'Merchant ship', lv: [2, 0, 0, 0, 0, 0], reward: 120, count: 11 },
  // En korvett til å begynne med. Den ruster opp og bytter til større skute i takt med piratene.
  n: { name: 'Navy', lv: [3, 2, 0, 3, 1, 2], reward: 300, count: 5 },
  // Gulltransporten: én om gangen, tungt bevæpnet, og bare farlig for den som angriper den.
  g: { name: 'Gold transport', lv: [4, 0, 3, 3, 2, 3, 0, 0, 0, 2], reward: 1500, count: 0, respawn: 240 },
  // Navngitte fiender i historien. De venter på én bestemt spiller og bryr seg ikke om andre som er i fred.
  b: { name: '', lv: [], reward: 100, count: 0 },
};
// Skipene i The Other Half. Handelsskipene tåler over tre ganger så mye og er lastet deretter, så
// de flykter ikke i full fart (`flee`).
const FAR_TYPES = {
  m: { name: 'Heavy merchant', lv: [4, 1, 0, 0, 0, 0, 0, 0, 0, 2], reward: 500, count: 8, flee: 0.7 },
  n: { name: 'Royal Navy', lv: [3, 2, 1, 3, 2, 2, 0, 0, 0, 1], reward: 600, count: 5 },
  g: { name: 'Crown transport', lv: [12, 0, 4, 8, 4, 5, 0, 0, 0, 2], reward: 3500, count: 0, respawn: 240, chest: 100 },
};
const FAR_PAY = 2; // oppdragene der betaler så mange ganger mer
// Marinen følger utviklingen til den sterkeste erfarne piraten med tre firedeler av styrken hens.
// Hvert marineskip rustes opp ett nivå om gangen, så den aldri er helt i mål.
const NAVY_FOLLOW = 0.75;
const FAR_FOLLOW = 1; // i The Other Half er den like sterk som piraten
const NAVY_REFIT = 8; // sekunder mellom hver opprusting
// Marinen lar alle være i fred til de gjør ugagn. Skaden en spiller gjør, måles i hele skip, og gir fra én til fem
// stjerner. Jo flere stjerner, jo lengre unna kommer marineskipene fra.
const STARS = [0.01, 0.95, 1.9, 3.4, 5.4];
const NAVY_REACH = [0, 160, 260, 400, 600, 900];
const NAVY_HEAR = 120; // skudd så nær et marineskip gir en stjerne, uansett hva man skyter på
const NAVY_LOST = 130; // er alle marineskip lengre unna enn dette, leter de
const STAR_TIME = 12; // sekunder uten ugagn før en stjerne slukner mens marinen leter. Tar lengre tid når den ser deg
const GOLD_HARM = 3; // gulltransporten teller som så mange skip
const FOE_SIGHT = 220; // så langt unna oppdager fiendene i historien spilleren
const HELP_RANGE = 450; // så langt unna søker et handelsskip hjelp, og så langt forfølger et skip den som skjøt på det
const GRUDGE = 60; // sekunder et skip husker hvem som angrep
const COMBAT = 6; // de seks første oppgraderingene (skrog … krutt) er dem marinen ruster opp
// Grunnstøting: så stor andel av skroget ryker i full fart mot en strand og mot et skjær.
const GROUND_HARM = 0.1;
const ROCK_HARM = 0.18;
// Tollvokterne i kanalen. De skyter på spillere i nærheten, og kan skytes ut en stund.
const POST_RANGE = 62;
const POST_HP = 34;
const POST_RELOAD = 4.5;
const POST_DOWN = 90;
const POST_GOLD = 15;
const POST_ID = -100; // vokternes kuler eies av POST_ID - nummeret
const LOOT_GOLD = 120;
const MAT_TIME = 240; // sekunder et materiale flyter før det synker
const WRECK = { m: SILK, n: STEEL, b: STEEL }; // det som flyter opp når en spiller senker skipet
const TREASURE_OAK = 2;
const LOOT_TIME = 240; // sekunder før en ny kiste skylles inn i kanalen
const GOLD_FIRST = 75; // sekunder før den første gulltransporten legger ut
const GOLD_CHESTS = 30; // kister som flyter opp når den synker
const STORY_START = 5; // sekunder før historien begynner
const SECONDS = new Set(['capture', 'sink']); // steg der `n` er sekunder på rad
const STORY_PAUSE = 2.5; // sekunder mellom stegene
const GALLEON = SHIPS.findIndex((o) => o.key === 'galleon');
const CHASE_AFTER = 120; // så langt må man ha seilt før forfølgerne dukker opp
const CHASE_SIGHT = 700;
const CHASE_SOFT = 1.6; // forfølgerne tåler så mye mindre enn andre skip med samme utstyr
const CHASE_WAIT = 15; // sekunder før de dukker opp når steget ikke er en seiltur
// Skygging: så nær uten røyk blir man sett, og så langt unna mister man skipet av syne.
const TAIL_NEAR = 45;
const TAIL_FAR = 150;
const TAIL_SLIP = 3; // sekunder man taper for hvert sekund man er for nær
// Trygt følge: skipet venter på spilleren når hen er lengre unna enn dette, og er framme så nær øya.
const WARD_WAIT = 190;
const WARD_NEAR = 75;
const YIELD_AT = 0.3; // så mye skrog er igjen når et skip som skal tas, gir seg
const RACE_PACE = 0.88; // farten til den man seiler om kapp med, målt mot skuta til spilleren
const RACE_START = 90; // så nær må man være før kappløpet går
const HATCH_SPEED = 3; // så godt som i ro, så vannet kan slippes inn
const MATE_HARM = 0.2; // andelen av skaden vennlige skip gjør på fiendene i historien
const WARD_HARM = 0.45; // andelen av skaden angriperne gjør på skipet spilleren passer på
const BOTTLE_TARGET = [12, 8]; // flaskeposter i sjøen, hver med et oppdrag
const MAX_PALS = 50;
const MINE_ARM = 1.5; // sekunder før en krutttønne er skarp
const MINE_LIFE = 90;
const MINE_BLAST = 9;
const MINE_DAMAGE = 60;
const MINE_RELOAD = 1; // sekunder mellom hver tønne
// Én olje skal være verdt omtrent like mye som fem krutttønner. Et skip som følger rett bak gjennom
// hele sølet tar rundt 150, som to–tre tønnetreff, men oljen tar alle som seiler i den.
const OIL_DPS = 25; // skade per sekund for skip som ligger i flammene
const OIL_STEP = 3; // avstand mellom flekkene i sølet
// Harpunen: skytes rett fram, sitter fast i skipet den treffer, og vinsjes inn.
const HARPOON_SPEED = 90;
const HARPOON_RANGE = 60;
const HARPOON_AIM = 0.45; // så langt til siden for baugen mannskapet klarer å sikte
const HARPOON_DAMAGE = 8;
const HARPOON_HOLD = 7; // sekunder før tauet ryker
const HARPOON_RELOAD = 15;
// Entrehakene: ligger skipene sammen til tiden er ute, er gullet ditt.
const BOARD_TIME = 3;
const BOARD_RELOAD = 20;
const BOARD_CRIME = 0.3; // regnes som så mye av et skip når marinen deler ut stjerner
const ROBBED_TIME = 60; // sekunder en spiller som er bordet, får være i fred
const PLUNDER = { p: 0.25, m: 0.75, n: 0.75, b: 0.75, g: 0.3 }; // andelen av spillerens gull, ellers av skuddpremien
// Røykpottene: skuta legger skyer etter seg, og ingen ser gjennom dem.
const SMOKE_POUR = 3; // sekunder pottene ryker
const SMOKE_TIME = 9; // sekunder hver sky blir liggende
const SMOKE_R = 13;
const SMOKE_STEP = 7;
const SMOKE_RELOAD = 40;
const LOST_TIME = 8; // sekunder et skip leter der det sist så deg
const MEND_SAILS = 0.012; // så mye av seilene mannskapet lapper per sekund, og tre ganger så fort utenfor kamp
const MEND_CREW = 0.03; // så mye av mannskapet som er på beina igjen per sekund

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

// Skroget i kollisjoner: tre sirkler (akter, midt, baug) med denne avstanden og radiusen.
const HULL_STEP = 4.2;
const HULL_R = 2.9;
const OIL_WIDTH = HULL_R * 2 * 1.5; // halvannen skipsbredde
// Kanonsidene: 1 = babord (venstre), -1 = styrbord (høyre), 2 = baug, -2 = akter.
const RELOAD = { 1: 'reloadL', [-1]: 'reloadR', 2: 'reloadF', [-2]: 'reloadB' };
// Avstanden fra et punkt til midtlinjen i skroget.
const hullDist = (s, x, z) => {
  const fx = Math.sin(s.rot);
  const fz = Math.cos(s.rot);
  const along = clamp((x - s.x) * fx + (z - s.z) * fz, -SHIP_HALF_LEN * s.st.size, SHIP_HALF_LEN * s.st.size);
  return Math.hypot(x - s.x - fx * along, z - s.z - fz * along);
};

// En mynt, kiste eller et materiale slik klienten får det.
const coinData = (c) => [c.id, c.x, c.z, c.v, ...(c.m === undefined ? [] : [c.m])];

export class Game {
  // `pay` er hvor mange ganger så mye alt av gull er verdt. I Battle er runden kort, så der er det mer.
  constructor(islands = makeIslands(), pay = 1) {
    this.islands = islands;
    this.pay = pay;
    this.ships = new Map();
    this.balls = [];
    this.coins = new Map();
    this.barrels = new Map();
    this.bottles = new Map();
    this.mines = new Map();
    this.oil = []; // brennende flekker: { x, z, r, until, owner }
    this.smoke = []; // røykskyer: { x, z, r, until, owner }
    this.ropes = []; // tau mellom to skip, se tie()
    this.npcRespawns = [];
    this.events = [];
    this.nextId = 1;
    this.posts = this.islands.flatMap((o) => o.posts || []).map((p) => ({ ...p, hp: POST_HP, reload: rand(0, POST_RELOAD), downUntil: 0 }));
    this.loot = this.islands.flatMap((o) => o.loot || []).map((p) => ({ ...p, id: 0, at: 0 }));
    this.time = 0;
    this.spawnTimer = 0;
    this.refitTimer = 0;
    this.colorIdx = 0;
    this.wind = rand(-Math.PI, Math.PI);
    this.windTarget = this.wind;
    this.windHold = 0;
    this.updateLoot();
    this.seas = 0; // antallet hav det er liv i
    this.fillSea();
    this.events.length = 0; // startstatus sendes i init-meldingen
  }

  // ---------- spawning ----------

  // Fyller det neste havet. Det andre er tomt til noen som får seile dit, er på nett.
  fillSea() {
    const sea = this.seas++;
    for (let i = 0; i < COIN_TARGET[sea]; i++) this.spawnCoin(undefined, undefined, undefined, undefined, sea);
    for (let i = 0; i < BARREL_TARGET[sea]; i++) this.spawnBarrel(sea);
    for (let i = 0; i < BOTTLE_TARGET[sea]; i++) this.spawnBottle(sea);
    for (const [kind, { count }] of Object.entries(sea ? FAR_TYPES : NPC_TYPES)) {
      for (let i = 0; i < count; i++) this.spawnNpc(kind, sea);
    }
    this.npcRespawns.push({ at: this.time + GOLD_FIRST, kind: 'g', sea });
  }

  // Får spilleren seile inn i The Other Half?
  mayPass(s) {
    return s.kind === 'p' && seaOpen(trophies(s.story));
  }

  // Er det åpent hav med god plass til øyer og skjær?
  clear(x, z, margin) {
    return this.islands.every((o) => Math.hypot(o.x - x, o.z - z) > islandBlockRadius(o) + margin && o.rocks.every((k) => Math.hypot(k.x - x, k.z - z) > k.r + 6 + Math.min(margin, 12)));
  }

  // Kistene i kanalen: en ny skylles inn en stund etter at den forrige ble tatt.
  updateLoot() {
    for (const p of this.loot) {
      if (this.coins.has(p.id)) p.at = this.time + LOOT_TIME;
      else if (this.time >= p.at) {
        p.id = this.nextId;
        this.spawnCoin(p.x, p.z, LOOT_GOLD, OAK);
      }
    }
  }

  freeSpot(margin = 14, sea = 0) {
    const [west, east] = SEAS[sea];
    for (let i = 0; i < 200; i++) {
      const x = rand(west + 40, east - 40);
      const z = rand(-WORLD + 40, WORLD - 40);
      if (this.clear(x, z, margin)) return { x, z };
    }
    return { x: (west + east) / 2, z: 0 };
  }

  // Plass langt unna andre spillere og marinen, så man ikke spawner rett i en bredside.
  safeSpot(sea) {
    let best = null;
    let bestD = -1;
    for (let i = 0; i < 14; i++) {
      const p = this.freeSpot(30, sea);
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

  // `mat` er materialet som ligger i kista, eller som flyter alene når `value` er 0.
  spawnCoin(x, z, value, mat, sea) {
    if (x === undefined) {
      const p = this.freeSpot(8, sea);
      x = p.x;
      z = p.z;
      const r = Math.random();
      value = (r < 0.68 ? 5 : r < 0.93 ? 15 : 50) * this.pay;
    }
    const c = { id: this.nextId++, x: r1(x), z: r1(z), v: value, m: mat, until: value ? Infinity : this.time + MAT_TIME };
    this.coins.set(c.id, c);
    this.events.push(['c+', ...coinData(c)]);
    return c;
  }

  spawnBottle(sea) {
    const p = this.freeSpot(6, sea);
    const r = Math.random();
    const tier = r < BOTTLES[2].odds ? 2 : r < BOTTLES[2].odds + BOTTLES[1].odds ? 1 : 0;
    const b = { id: this.nextId++, x: r1(p.x), z: r1(p.z), tier };
    this.bottles.set(b.id, b);
    this.events.push(['f+', b.id, b.x, b.z, tier]);
  }

  spawnBarrel(sea) {
    const p = this.freeSpot(10, sea);
    const b = { id: this.nextId++, x: r1(p.x), z: r1(p.z) };
    this.barrels.set(b.id, b);
    this.events.push(['r+', b.id, b.x, b.z]);
  }

  makeShip(kind, name, levels, color, pos) {
    const lv = UPGRADES.map((_, i) => levels[i] || 0);
    const st = shipStats(lv, kind);
    const s = {
      id: this.nextId++,
      kind,
      name,
      color,
      lv,
      st,
      x: pos.x,
      z: pos.z,
      sea: seaOf(pos.x), // havet det hører til. Spillerne kan seile i begge
      rot: rand(-Math.PI, Math.PI),
      speed: 0,
      slip: 0, // fart sidelengs, mot babord
      yaw: 0, // hvor fort skipet dreier
      hp: st.maxHp,
      gold: 0,
      score: 0,
      input: { th: 0, tu: 0, fl: false, fr: false, ff: false, fb: false, fm: false, fo: false, fx: false, fs: false },
      reloadL: 0,
      reloadR: 0,
      reloadF: 0,
      reloadB: 0,
      reloadM: 0,
      reloadP: 0, // harpunen
      reloadH: 0, // entrehakene
      reloadS: 0, // røykpottene
      latchX: false,
      latchS: false,
      smokeUntil: 0, // pottene ryker til da
      smokeAt: null, // der forrige sky ble sluppet
      robbed: 0, // andelen av gullet som er tatt av noen som har bordet skipet
      robbedUntil: 0,
      latchM: false,
      latchO: false,
      oilUntil: 0, // heller brennende olje i kjølvannet til da
      oilAt: null, // der forrige flekk ble sluppet
      burnUntil: 0, // står i brann etter å ha ligget i brennende olje
      burnBy: 0,
      ramAt: -100,
      groundAt: -100, // sist gang det gikk på grunn
      aground: 0, // 1 = står på grunn med baugen (må rygge), -1 = med hekken (må forover)
      lastHit: -100,
      dead: false,
      respawnAt: 0,
      ai: null,
      mission: null, // steget i historien
      missionAt: this.time + STORY_START, // da kommer neste steg
      task: null, // et vanlig oppdrag, fisket opp som flaskepost
      lastTask: '',
      story: savedStory(), // hvor langt spilleren er kommet i historien, og valgene underveis
      uid: '', // nøkkelen til spilleren. Hemmelig, så den sendes aldri ut
      pals: new Set(), // `uid` til dem skipet vil være alliert med. Vil begge, er de allierte
      foes: [], // fiendene i historien som er ute etter spilleren
      leg: 0, // avstanden til målet da seilturen begynte
      waves: 0, // bølger av angripere som har kommet mot skipet spilleren passer på
      tailAt: 0, // da telles neste sekund med skygging
      met: '', // turen forfølgerne sist dukket opp på
      hunted: 0, // så mange stjerner gir historien spilleren uansett
      heat: 0, // ugagnen som gir stjerner
      cool: 0, // hvor lenge spilleren har holdt seg i skinnet
      hidden: false, // marinen har mistet spilleren av syne
      latchL: false,
      latchR: false,
      latchF: false,
      latchB: false,
      aim: 0, // avstanden morterne er siktet inn på
      torn: 0, // så mye av seilene som er revet i stykker av kjettinger
      stun: 0, // så mye av mannskapet som er slått ut av hagl
      fire: 0, // skade som gjenstår av brannen etter flammekuler
      fireBy: 0,
      ...savedArms(),
      dirty: true,
    };
    this.ships.set(s.id, s);
    return s;
  }

  spawnNpc(kind, sea = 0) {
    const def = (sea ? FAR_TYPES : NPC_TYPES)[kind];
    // Nye marineskip kommer ferdig rustet opp til det piratene har nå.
    const s = this.makeShip(kind, def.name, kind === 'n' ? this.navyLevels(undefined, sea) : def.lv, 0, this.freeSpot(30, sea));
    s.def = def;
    s.ai = { wx: 0, wz: 0, until: 0, aggro: 0, aggroUntil: 0, back: 0, escort: 0, flee: false };
    this.newWaypoint(s);
    // Gulltransporten får følge av det nærmeste marineskipet.
    if (kind === 'g') {
      const navy = [...this.ships.values()].filter((o) => o.kind === 'n' && !o.dead && o.sea === sea);
      navy.sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z));
      if (navy[0]) navy[0].ai.escort = s.id;
    }
    return s;
  }

  // Den sterkeste erfarne piraten på havet, som hele marinen ruster seg opp mot.
  strongestPirate() {
    let top = null;
    let best = -1;
    for (const o of this.ships.values()) {
      if (o.kind !== 'p') continue;
      const power = o.lv.slice(0, COMBAT).reduce((a, b) => a + b, 0) + COMBAT * CLASS_START[o.st.cls];
      if (o.score >= SEASONED_SCORE && power > best) [best, top] = [power, o];
    }
    return top;
  }

  // Nivåene et marineskip skal ha for å være en passe motstander for `top`.
  navyLevels(top = this.strongestPirate(), sea = 0) {
    const base = (sea ? FAR_TYPES : NPC_TYPES).n.lv;
    const follow = sea ? FAR_FOLLOW : NAVY_FOLLOW;
    const lv = UPGRADES.map((_, i) => base[i] || 0);
    if (top && top.score >= SEASONED_SCORE) {
      // Styrken regnes medregnet det skuta er verdt i seg selv. Marinen tar den største skuta som ikke
      // alene gjør den sterkere enn den skal være, og kjøper resten som vanlige oppgraderinger.
      const want = lv.map((v, i) => Math.max(v + CLASS_START[SHIPS[base[SHIP] || 0].cls], Math.floor((top.lv[i] + CLASS_START[top.st.cls]) * follow)));
      const least = Math.min(...want.slice(0, COMBAT).filter((_, i) => i !== 2));
      const cls = CLASS_START.findLastIndex((v) => v <= least);
      lv[SHIP] = cls;
      for (let i = 0; i < COMBAT; i++) {
        const need = i === 2 ? Math.floor(top.st.cannons * follow) - SHIPS[cls].guns : want[i] - CLASS_START[cls];
        lv[i] = Math.max(0, Math.min(levelCap(lv, i), need));
      }
    }
    return lv;
  }

  // Ruster opp hvert marineskip ett nivå mot målet. Trengs det en større skute, bytter det til den først.
  refitNavy() {
    const goals = SEAS.map((_, sea) => this.navyLevels(undefined, sea));
    for (const s of this.ships.values()) {
      if (s.kind !== 'n' || s.dead) continue;
      const goal = goals[s.sea];
      if (s.lv[SHIP] < goal[SHIP]) {
        s.lv = changeShip(s.lv, s.lv[SHIP] + 1);
      } else {
        const behind = goal.map((v, i) => (s.lv[i] < v ? i : -1)).filter((i) => i >= 0);
        if (!behind.length) continue;
        s.lv[behind[Math.floor(Math.random() * behind.length)]]++;
      }
      const oldMax = s.st.maxHp;
      s.st = shipStats(s.lv);
      s.hp += s.st.maxHp - oldMax;
      s.dirty = true;
    }
  }

  // Skipene er rustet for den sterkeste piraten, men slåss med hver spiller som om de var rustet for hen.
  // Ellers ville én godt oppgradert spiller gjort havet umulig for de nye.
  fitFor(pirate, { sea }) {
    const key = `${pirate.lv}/${pirate.score >= SEASONED_SCORE}/${sea}`;
    if (pirate.fit?.key !== key) pirate.fit = { key, st: shipStats(this.navyLevels(pirate, sea)) };
    return pirate.fit.st;
  }

  // Skaden når marinen og en spiller slåss, tilpasset spilleren. Mellom andre skip er den som den er.
  fitDamage(s, dmg, attackerId) {
    const from = this.ships.get(attackerId);
    if (from?.kind === 'n' && s.kind === 'p') {
      const punch = (st) => (st.cannons * st.damage) / st.reload;
      return dmg * Math.min(1, punch(this.fitFor(s, from)) / punch(from.st));
    }
    if (s.ai?.friend) return from?.ai?.mark === s.id ? dmg * WARD_HARM : 0;
    if (from?.ai?.mate) return dmg * MATE_HARM;
    if (from?.kind === 'p' && s.ai?.soft) return dmg * s.ai.soft;
    if (from?.kind === 'p' && s.kind === 'n') return dmg * Math.max(1, s.st.maxHp / this.fitFor(from, s).maxHp);
    return dmg;
  }

  // Skuddpremien vokser med hvor godt rustet skipet er, målt mot den som senket det.
  bounty(s, killer) {
    const base = s.def || NPC_TYPES[s.kind];
    const strength = (lv) => {
      const st = shipStats(lv);
      let sum = st.cannons;
      for (let i = 0; i < COMBAT; i++) if (i !== 2) sum += (lv[i] || 0) + CLASS_START[st.cls];
      return sum;
    };
    const worth = killer && s.kind === 'n' ? Math.min(strength(s.lv), strength(this.navyLevels(killer, s.sea))) : strength(s.lv);
    return Math.round((base.reward + 15 * Math.max(0, worth - strength(base.lv))) * (1 - s.robbed) * this.pay);
  }

  newWaypoint(s) {
    const home = s.ai.home; // fiendene i historien patruljerer der de skal vente
    const p = home ? { x: home.x + rand(-70, 70), z: home.z + rand(-70, 70) } : this.freeSpot(40, s.sea);
    s.ai.wx = p.x;
    s.ai.wz = p.z;
    s.ai.until = this.time + 90;
  }

  // ---------- spillere ----------

  // `saved` er et skip lagret fra en tidligere økt alene ({ lv, gold, score }): oppgraderingene og
  // skatten følger med videre. Verdiene kommer fra lagringen i nettleseren, så de vaskes først.
  // `uid` er nøkkelen spilleren kjennes igjen på, så alliansene holder når noen kobler fra og til.
  addPlayer(name, saved, uid) {
    const color = PLAYER_COLORS[this.colorIdx++ % PLAYER_COLORS.length];
    const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
    const lv = UPGRADES.map((up, i) => Math.min(i === SHIP ? SHIPS.length - 1 : up.costs.length, whole(saved?.lv?.[i])));
    // Skip lagret før skipsklassene fantes kan ha høyere nivåer enn en korvett tåler. De får klassen
    // som skal til, så ingen mister noe de har kjøpt.
    UPGRADES.forEach((up, i) => {
      const cls = lv[i] - (up.costs.length - TOP_CLASS);
      if (i !== SHIP && !up.stock && cls > SHIPS[lv[SHIP]].cls) lv[SHIP] = cls;
    });
    const s = this.makeShip('p', name, lv, color, this.safeSpot());
    Object.assign(s, savedArms(saved), { fleet: savedFleet(saved, lv[SHIP]) });
    s.fleet[lv[SHIP]] = s.lv;
    s.paid = savedPaid(saved, s.fleet);
    this.refit(s);
    s.hp = s.st.maxHp;
    s.gold = whole(saved?.gold);
    s.score = whole(saved?.score ?? s.gold);
    s.uid = uid || `#${s.id}`;
    if (Array.isArray(saved?.pals)) s.pals = new Set(saved.pals.filter((v) => typeof v === 'string').slice(-MAX_PALS));
    for (const o of this.ships.values()) if (o.pals.has(s.uid)) o.dirty = true;
    s.story = savedStory(saved?.story);
    return s;
  }

  removePlayer(id) {
    const s = this.ships.get(id);
    if (s) for (const foe of s.foes) this.leave(foe);
    if (this.ships.delete(id)) this.events.push(['g', id]);
  }

  // `aim` er avstanden morterne skal treffe på, `moored` er satt når skuta ligger for anker i verftet, `fx` bruker
  // harpunen eller entrehakene, og `fs` røykpottene.
  setInput(id, th, tu, fl, fr, ff, fb, fm, fo, aim, moored, fx, fs) {
    const s = this.ships.get(id);
    if (!s || s.kind !== 'p') return;
    s.input.th = clamp(Number(th) || 0, -1, 1);
    s.input.tu = clamp(Number(tu) || 0, -1, 1);
    s.input.fl = !!fl;
    s.input.fr = !!fr;
    // Et kjapt tastetrykk kan være over før neste tick, så avfyring huskes til den er behandlet.
    s.input.ff = !!ff;
    s.input.fb = !!fb;
    s.input.fm = !!fm;
    s.input.fo = !!fo;
    s.input.moored = !!moored;
    if (fl || fr) s.aim = Number(aim) || 0;
    s.input.fx = !!fx;
    s.input.fs = !!fs;
    if (fx) s.latchX = true;
    if (fs) s.latchS = true;
    if (fm) s.latchM = true;
    if (fo) s.latchO = true;
    if (fl) s.latchL = true;
    if (fr) s.latchR = true;
    if (ff) s.latchF = true;
    if (fb) s.latchB = true;
  }

  // ---------- verftet ----------

  inYard(s) {
    return !!yardAt(this.islands, s.x, s.z, 20);
  }

  refit(s) {
    s.st = shipStats(s.lv, 'p', s.gun, s.rig, s.wood, s.crew);
  }

  buy(id, idx) {
    const s = this.ships.get(id);
    const up = UPGRADES[idx];
    if (!s || s.kind !== 'p' || s.dead || !up || !this.inYard(s)) return;
    const cost = up.costs[s.lv[idx]];
    const need = matNeed(s.lv, idx);
    if (cost === undefined || s.gold < cost || s.lv[idx] >= levelCap(s.lv, idx) || (need && s.mats[up.mat] < need)) return;
    s.gold -= cost;
    if (need) s.mats[up.mat] -= need;
    s.lv[idx]++;
    const oldMax = s.st.maxHp;
    this.refit(s);
    s.hp += s.st.maxHp - oldMax;
    s.dirty = true;
  }

  // Tar type `k` av en del (kanoner, seil eller skrog) i bruk, og kjøper den først om den ikke er kjøpt.
  equip(id, part, k) {
    const s = this.ships.get(id);
    if (!s || s.kind !== 'p' || s.dead || !Object.hasOwn(PARTS, part) || !this.inYard(s)) return;
    const { list, now, own } = PARTS[part];
    const type = list[k];
    if (!type || k === s[now]) return;
    if (!s[own][k]) {
      if (s.gold < type.cost) return;
      s.gold -= type.cost;
      s[own][k] = true;
    }
    s[now] = k;
    this.rebuild(s, part === 'gun');
  }

  // Setter spesialist `k` i arbeid, eller rigger utstyr `k` når `what` er 'gear', og betaler først om det trengs. Er det
  // fullt, må den eller det som har vært lengst i bruk, vike.
  muster(id, k, what = 'crew') {
    const s = this.ships.get(id);
    const type = (what === 'gear' ? GEAR : CREW)[k];
    if (!s || s.kind !== 'p' || s.dead || !type || !this.inYard(s) || onDuty(s[what], s.lv[SHIP]).includes(k)) return;
    if (!s[what].includes(k)) {
      if (s.gold < type.cost) return;
      s.gold -= type.cost;
    }
    s[what] = [...s[what].filter((o) => o !== k), k];
    this.rebuild(s, false);
  }

  // Går om bord i skute `k`, og kjøper den først om den ikke er kjøpt.
  sail(id, k) {
    const s = this.ships.get(id);
    if (!s || s.kind !== 'p' || s.dead || !SHIPS[k] || k === s.lv[SHIP] || !this.inYard(s)) return;
    if (!s.fleet[k]) {
      if (s.gold < SHIPS[k].cost) return;
      s.gold -= SHIPS[k].cost;
      s.paid[k] = SHIPS[k].cost;
    }
    s.fleet[s.lv[SHIP]] = s.lv;
    s.lv = s.fleet[k] = changeShip(s.lv, k, s.fleet[k]);
    this.rebuild(s, true);
  }

  // Selger noe som er kjøpt: skute `k`, en type kanoner, seil eller skrog, en fra mannskapet, utstyr, eller det øverste
  // nivået av oppgradering `k`. Skuta man seiler, kan ikke selges, og selges en del som er i bruk, tar den vanlige over.
  sell(id, what, k) {
    const s = this.ships.get(id);
    if (!s || s.kind !== 'p' || s.dead || !this.inYard(s)) return;
    let sum;
    if (what === 'ship') {
      if (!SHIPS[k]?.cost || !s.fleet[k] || k === s.lv[SHIP]) return;
      sum = shipWorth(s.fleet[k], s.paid[k]);
      s.fleet[k] = null;
      s.paid[k] = 0;
    } else if (what === 'up') {
      if (!s.lv[k] || k === SHIP || UPGRADES[k].stock) return;
      sum = UPGRADES[k].costs[--s.lv[k]];
      const oldMax = s.st.maxHp;
      this.refit(s);
      s.hp = Math.max(1, s.hp + s.st.maxHp - oldMax);
    } else if (what === 'crew' || what === 'gear') {
      if (!s[what].includes(k)) return;
      sum = (what === 'gear' ? GEAR : CREW)[k].cost;
      s[what] = s[what].filter((o) => o !== k);
      this.rebuild(s, false);
    } else {
      if (!Object.hasOwn(PARTS, what)) return;
      const { list, now, own } = PARTS[what];
      if (!list[k]?.cost || !s[own][k]) return;
      sum = list[k].cost;
      s[own][k] = false;
      if (s[now] === k) {
        s[now] = 0;
        this.rebuild(s, what === 'gun');
      }
    }
    s.gold += sellPrice(sum);
    s.dirty = true;
  }

  // Skuta er like skadet som før, så verken skrog eller skute kan byttes for å reparere.
  rebuild(s, guns) {
    const oldMax = s.st.maxHp;
    this.refit(s);
    s.hp *= s.st.maxHp / oldMax;
    s.dirty = true;
    if (!guns) return;
    s.reloadL = s.reloadR = s.st.reload; // nye kanoner må lades
    this.events.push(['rl', s.id, r2(s.st.reload)]);
  }

  buyAmmo(id, k) {
    const s = this.ships.get(id);
    const a = AMMO[k];
    if (!s || s.kind !== 'p' || s.dead || !a?.pack || !this.inYard(s) || s.gold < a.cost || s.ammo[k] + a.pack > MAX_AMMO) return;
    s.gold -= a.cost;
    s.ammo[k] += a.pack;
    s.dirty = true;
  }

  loadAmmo(id, k) {
    const s = this.ships.get(id);
    if (!s || s.kind !== 'p' || !AMMO[k] || k === s.load || (k && !s.ammo[k])) return;
    s.load = k;
    s.dirty = true;
  }

  // ---------- allianser ----------

  // Den ene spør, og når den andre også vil, er de allierte. Et nei, eller et brudd, gjelder begge veier.
  setAlly(id, otherId, on) {
    const a = this.ships.get(id);
    const b = this.ships.get(otherId);
    if (a?.kind !== 'p' || b?.kind !== 'p' || a === b) return;
    if (on) {
      a.pals.add(b.uid);
      if (a.pals.size > MAX_PALS) a.pals.delete(a.pals.values().next().value);
    } else {
      a.pals.delete(b.uid);
      b.pals.delete(a.uid);
    }
    a.dirty = b.dirty = true;
  }

  // Allierte kan ikke skade hverandre.
  allied(id, otherId) {
    const a = this.ships.get(id);
    const b = this.ships.get(otherId);
    return !!a && !!b && a !== b && a.pals.has(b.uid) && b.pals.has(a.uid);
  }

  // Gull fra en alliert teller ikke som plyndret, så det gjør ingen ettersøkt og gir ingen plass på topplista.
  giveGold(id, otherId, amount) {
    const a = this.ships.get(id);
    const b = this.ships.get(otherId);
    const sum = Math.floor(Number(amount));
    if (!this.allied(id, otherId) || !(sum > 0) || sum > a.gold) return;
    a.gold -= sum;
    b.gold += sum;
    a.dirty = b.dirty = true;
    this.events.push(['gv', a.id, b.id, sum]);
  }

  // `plain` er gull kvartermesteren ikke får mer ut av, så ingen kan tjene på å miste sitt eget.
  addGold(s, amount, plain) {
    if (!plain) amount = Math.round(amount * s.st.gold);
    s.gold += amount;
    s.score += amount;
    s.dirty = true;
    this.events.push(['$', s.id, amount]);
  }

  addMat(s, k, n) {
    s.mats[k] += n;
    s.dirty = true;
    this.events.push(['mt', s.id, k, n]);
  }

  // ---------- oppdrag ----------

  // Et sted på sjøen like ved en øy.
  spotNear(name) {
    const isl = this.islands.find((o) => o.name === name);
    if (!isl) return this.freeSpot(30);
    for (let i = 0; i < 100; i++) {
      const a = rand(0, Math.PI * 2);
      const d = islandBlockRadius(isl) + rand(35, 80);
      const p = { x: isl.x + Math.cos(a) * d, z: isl.z + Math.sin(a) * d };
      if (!inSea(p.x, p.z, seaOf(isl.x), 30)) continue;
      if (this.clear(p.x, p.z, 25)) return p;
    }
    return this.freeSpot(30);
  }

  // En fiende i historien som bare er ute etter spilleren `s`.
  makeFoe(s, name, lv, pos, ai, color = 0) {
    const foe = this.makeShip('b', name, lv, color, pos);
    foe.ai = { wx: pos.x, wz: pos.z, until: 0, aggro: 0, aggroUntil: 0, back: 0, escort: 0, flee: false, prey: s.id, ...ai };
    s.foes.push(foe.id);
    return foe;
  }

  leave(id) {
    if (this.ships.delete(id)) this.events.push(['g', id]);
  }

  // Fiendene gir opp. De som ligger og venter, blir borte, mens forfølgerne seiler sin vei først.
  callOff(s) {
    for (const id of s.foes) {
      const foe = this.ships.get(id);
      if (foe?.ai.chase || foe?.ai.friend) Object.assign(foe.ai, { prey: 0, mark: 0, leaveAt: this.time + 20 });
      else this.leave(id);
    }
    s.foes = [];
  }

  // Forfølgerne ligger på lur foran spilleren, litt til hver sin side. De følger utviklingen til skuta.
  ambush(s, step) {
    const m = s.mission;
    this.pounce(s, step.chase.ships, s, m.r ? Math.atan2(m.x - s.x, m.z - s.z) : s.rot);
  }

  // Skipene `names` dukker opp foran `at`, som er spilleren selv eller skipet hen passer på (`mark`).
  pounce(s, names, at, ahead, mark = 0) {
    const lv = UPGRADES.map((_, i) => (i < COMBAT ? Math.floor(s.lv[i] / 2) : i === SHIP ? s.lv[i] : 0));
    names.forEach((name, n) => {
      let p = null;
      for (let i = 0; i < 80 && !p; i++) {
        // Ved kanten av verden er det kanskje ikke plass foran. Da duger alle retninger.
        const a = i < 30 ? ahead + (n % 2 ? -1 : 1) * rand(0.2, 0.7 + i * 0.05) : rand(-Math.PI, Math.PI);
        const d = rand(150, 190);
        const q = { x: at.x + Math.sin(a) * d, z: at.z + Math.cos(a) * d };
        if (!inSea(q.x, q.z, seaOf(at.x), 30)) continue;
        if (this.clear(q.x, q.z, 20)) p = q;
      }
      if (p) this.makeFoe(s, name, lv, p, { chase: CHASE_SIGHT, soft: CHASE_SOFT, mark });
    });
    this.events.push(['t', s.id, s.mission]);
  }

  // Skuta over korvetten som historien krever i kapittel fem. Det holder å eie en.
  hasBigShip(s) {
    return s.st.cls > 0 || s.fleet.some((lv, k) => lv && SHIPS[k].cls > 0);
  }

  // Historien fortsetter der den var til den er ferdig.
  nextMission(s) {
    this.callOff(s);
    s.hunted = 0;
    if (STORY[s.story.i]?.k === 'galleon' && this.hasBigShip(s)) s.story.i++;
    const ended = s.story.i >= STORY.length;
    if (ended) Object.assign(s, { mission: null, missionAt: Infinity });
    else this.storyMission(s);
  }

  storyMission(s) {
    const { i, have, picks, lost } = s.story;
    const m = { st: i, pk: picks };
    if (lost) m.lost = 1;
    const step = storyStep(m);
    Object.assign(m, { k: step.k, n: step.n || 1, have, pay: step.pay });
    if (step.k === 'go') {
      const o = this.islands.find((isl) => isl.name === step.to);
      Object.assign(m, { x: r1(o.x), z: r1(o.z), r: islandBlockRadius(o) + 26 });
    } else if (step.k === 'treasure') {
      // Lasten kan ha sunket før øyene fikk sin plass på kartet. Ligger den inne på land, driver den ut igjen.
      const p = lost ? (this.islands.some((o) => shoreDist(o, lost.x, lost.z).d < 0) ? this.freeSpot(30) : lost) : step.canal ? this.loot[1] : this.spotNear(step.at);
      Object.assign(m, { x: r1(p.x), z: r1(p.z), r: 14 });
    } else if (step.k === 'hunt' || step.k === 'capture') {
      const p = this.spotNear(step.at);
      m.ship = this.makeBoss(s, step.ship, p, step.k === 'hunt' ? have : 0).id;
      if (step.k === 'capture') this.ships.get(m.ship).ai.take = true;
      step.friends?.forEach((o, i) => this.makeMate(s, o, i));
    } else if (step.k === 'sink') {
      const p = this.spotNear(step.at);
      Object.assign(m, { x: r1(p.x), z: r1(p.z), r: 22 });
    } else if (step.k === 'race') {
      // Den andre venter ved start til spilleren er framme, og så seiler begge mot målet.
      const goal = this.islands.find((o) => o.name === step.to);
      m.ship = this.makeFoe(s, step.ship.name, step.ship.lv, this.spotNear(step.at), { friend: true, look: step.ship.look, goal, race: 0 }).id;
    } else if (step.k === 'defend') {
      m.n = step.waves.flat().length;
      m.ship = this.makeFoe(s, step.ship.name, step.ship.lv, this.spotNear(step.at), { friend: true, look: step.ship.look, moored: true }).id;
    } else if (step.k === 'posts') {
      Object.assign(m, { x: NARROWS.x, z: NARROWS.z });
    } else if (step.k === 'shadow' || step.k === 'escort') {
      const p = this.spotNear(step.at);
      const goal = this.islands.find((o) => o.name === step.to);
      const ship = this.makeFoe(s, step.ship.name, step.ship.lv, p, { friend: true, look: step.ship.look, goal, until: this.time });
      m.ship = ship.id;
      s.waves = 0;
      s.leg = goal ? Math.hypot(goal.x - p.x, goal.z - p.z) : 0;
      if (goal) Object.assign(m, { x: r1(goal.x), z: r1(goal.z) });
    }
    if (m.r) s.leg = Math.hypot(m.x - s.x, m.z - s.z);
    s.stepAt = this.time;
    s.hunted = step.hunted || 0;
    // Den som seiler jevnt godt rett mot målet, rekker det med litt å gå på.
    if (SECONDS.has(step.k)) m.have = 0; // sekundene må tas i ett
    if (step.haste) Object.assign(m, { bonus: step.haste, until: r1(this.time + 12 + s.leg / (s.st.maxSpeed * 0.8)) });
    s.mission = m;
    this.events.push(['q', s.id, { ...m }]);
  }

  // Fienden et steg venter med. `mirror` er lik skuta i spillerens farge, og `like` følger utviklingen til den uten
  // å ligne. Begge er minst en galeon. `forms` er skutetypene den dukker opp som, én etter én når den senkes.
  makeBoss(s, { name, lv, soft, mirror, like = mirror && 0.7, forms }, p, have) {
    const cls = forms ? forms[have] : s.st.cls ? s.lv[SHIP] : GALLEON;
    const grown = UPGRADES.map((_, n) => (n < COMBAT ? Math.floor(s.lv[n] * like) : n === SHIP ? cls : 0));
    return this.makeFoe(s, name, like ? grown : lv, p, { home: p, soft }, mirror ? s.color : 0);
  }

  // Et vennlig skip som slår følge med spilleren `s` og skyter på fiendene i steget.
  makeMate(s, { name, look }, i) {
    const a = s.rot + Math.PI + (i - 1) * 0.7;
    let p = { x: s.x + Math.sin(a) * 60, z: s.z + Math.cos(a) * 60 };
    if (!inSea(p.x, p.z, seaOf(s.x), 30) || !this.clear(p.x, p.z, 15)) p = this.safeSpot(seaOf(s.x));
    const lv = UPGRADES.map((_, n) => (n < COMBAT ? Math.ceil(s.lv[n] * 0.7) : n === SHIP ? s.lv[n] : 0));
    this.makeFoe(s, name, lv, p, { friend: true, look, mate: i + 1 });
  }

  // Et skip som har gitt seg, tas ved å ligge inntil det noen sekunder.
  updateCapture(s, m) {
    const ship = this.ships.get(m.ship);
    if (!ship) return this.redo(s);
    if (!ship.ai.yielded || this.time < s.tailAt) return;
    s.tailAt = this.time + 1;
    if (canBoard(s, s.st, ship, ship.st, true)) this.advance(s, m);
  }

  // Kappløpet går når spilleren er framme ved start. Er den andre først i mål, begynner steget på nytt.
  updateRace(s, m) {
    const ship = this.ships.get(m.ship);
    if (!ship) return this.redo(s);
    const { goal, race } = ship.ai;
    const r = islandBlockRadius(goal) + 26;
    if (!race) {
      if (Math.hypot(ship.x - s.x, ship.z - s.z) > RACE_START) return;
      ship.ai.race = 1;
      Object.assign(m, { x: r1(goal.x), z: r1(goal.z), r });
      this.events.push(['q', s.id, { ...m }]);
    } else if (Math.hypot(goal.x - ship.x, goal.z - ship.z) < r && Math.hypot(goal.x - s.x, goal.z - s.z) >= r) {
      this.events.push(['lr', s.id, ship.name]);
      this.redo(s);
    }
  }

  // Forsvar: bølgene kommer én etter én mot skipet som ligger ved øya. `have` er hvor mange angripere som er senket.
  updateDefend(s, m) {
    const ship = this.ships.get(m.ship);
    if (!ship) return this.redo(s);
    if (s.foes.some((id) => this.ships.get(id)?.ai.mark) || Math.hypot(ship.x - s.x, ship.z - s.z) > WARD_WAIT) return;
    let left = m.have;
    const wave = storyStep(m).waves.find((o) => (left -= o.length) < 0);
    this.pounce(s, wave.slice(left), ship, rand(-Math.PI, Math.PI), ship.id);
  }

  // Å synke med vilje: ligg i ro ved korset mens vannet slippes inn. Det koster ingenting.
  updateHatch(s, m) {
    if (this.time < s.tailAt) return;
    s.tailAt = this.time + 1;
    if (Math.hypot(m.x - s.x, m.z - s.z) < m.r && Math.abs(s.speed) < HATCH_SPEED) {
      this.advance(s, m);
      if (m.done) this.sink(s, 0, true);
    } else if (m.have) {
      m.have = s.story.have = 0;
      this.events.push(['q', s.id, { ...m }]);
    }
  }

  // Skipet spilleren skygget eller passet på, er borte. Steget begynner på nytt.
  redo(s) {
    s.mission.done = true;
    s.missionAt = this.time + STORY_PAUSE;
    this.callOff(s);
  }

  // Skygging: hvert sekund på riktig avstand teller. Kommer man for nær uten å ligge i røyk, taper man tid.
  updateShadow(s, m) {
    const ship = this.ships.get(m.ship);
    if (!ship) return this.redo(s);
    if (this.time < s.tailAt) return;
    s.tailAt = this.time + 1;
    const d = Math.hypot(ship.x - s.x, ship.z - s.z);
    const near = d > TAIL_FAR ? -1 : d < TAIL_NEAR && !this.veiled(ship, s) ? 1 : 0;
    const have = near === 1 ? Math.max(0, m.have - TAIL_SLIP) : m.have;
    const news = near !== (m.near || 0) || have !== m.have;
    Object.assign(m, { near, have });
    if (!near) this.advance(s, m);
    else if (news) this.events.push(['q', s.id, { ...m }]);
    s.story.have = m.done ? 0 : m.have;
  }

  // Trygt følge: angriperne kommer i bølger underveis, og steget er gjort når skipet er framme.
  updateEscort(s, m) {
    const ship = this.ships.get(m.ship);
    if (!ship) return this.redo(s);
    const { waves } = storyStep(m);
    const { goal } = ship.ai;
    const near = islandBlockRadius(goal) + WARD_NEAR;
    const left = Math.hypot(goal.x - ship.x, goal.z - ship.z) - near;
    if (left <= 0) return this.advance(s, m);
    if (s.waves < waves.length && 1 - left / (s.leg - near) > (s.waves + 0.6) / (waves.length + 0.6)) {
      this.pounce(s, waves[s.waves++], ship, Math.atan2(goal.x - ship.x, goal.z - ship.z), ship.id);
    }
  }

  // De vanlige oppdragene ligger i flaskepost og går ved siden av historien. De er alltid av en annen type enn
  // steget i den. `tier` er flaska det lå i: bronse, sølv eller gull.
  newTask(s, tier = 0) {
    const last = s.lastTask;
    const sea = seaOf(s.x);
    const far = this.islands.filter((o) => !o.side && seaOf(o.x) === sea && Math.hypot(o.x - s.x, o.z - s.z) > o.r + 200);
    const kinds = Object.keys(MISSIONS).filter((k) => k !== last && k !== s.mission?.k && (k !== 'navy' || s.score >= 4 * SEASONED_SCORE) && (k !== 'post' || far.length));
    const k = kinds[Math.floor(Math.random() * kinds.length)];
    const m = { k, n: MISSIONS[k].n, have: 0, pay: MISSIONS[k].pay, tier };
    if (k === 'post') {
      const o = far[Math.floor(Math.random() * far.length)];
      Object.assign(m, { x: r1(o.x), z: r1(o.z), r: islandBlockRadius(o) + 26, name: o.name });
    } else if (k === 'treasure') {
      let p = this.freeSpot(30, sea);
      for (let i = 0; i < 20 && Math.hypot(p.x - s.x, p.z - s.z) < 250; i++) p = this.freeSpot(30, sea);
      Object.assign(m, { x: r1(p.x), z: r1(p.z), r: 14 });
    }
    // Lange turer betaler bedre, og større skuter får større oppdrag.
    if (m.r) m.pay += Math.hypot(m.x - s.x, m.z - s.z) * 0.12;
    m.pay = Math.round((m.pay * (1 + 0.75 * s.st.cls) * (sea ? FAR_PAY : 1) * BOTTLES[tier].pay * this.pay) / 10) * 10;
    s.task = m;
    s.lastTask = k;
    this.events.push(['q', s.id, { ...m }]);
  }

  // Det samme kan telle både i historien og i oppdraget ved siden av.
  progress(s, k) {
    for (const m of [s.mission, s.task]) if (m?.k === k) this.advance(s, m);
  }

  advance(s, m) {
    if (m.done) return;
    const story = m.st !== undefined;
    if (++m.have < m.n) {
      if (story) s.story.have = m.have;
      this.events.push(['q', s.id, { ...m }]);
      return;
    }
    if (this.time <= m.until) m.pay += m.bonus;
    this.events.push(['q', s.id, { ...m }, 1]);
    m.done = true;
    if (story) {
      s.missionAt = this.time + STORY_PAUSE;
      if (m.lost) s.story.lost = null;
      else s.story.i++;
      s.story.have = 0;
      this.callOff(s);
    }
    if (m.pay) this.addGold(s, m.pay);
    if (m.k === 'treasure' && !m.lost) this.addMat(s, OAK, TREASURE_OAK);
    s.dirty = true;
  }

  // Svaret på et valg i historien.
  choose(id, n) {
    const s = this.ships.get(id);
    const m = s?.mission;
    if (!m || s.dead || m.done || m.k !== 'choice') return;
    const o = storyStep(m).options[n];
    if (!o || s.gold + (o.gold || 0) < 0) return;
    if (o.gold > 0) this.addGold(s, o.gold, true);
    else s.gold += o.gold || 0;
    s.story.picks = [...s.story.picks, o.flag];
    if (o.repair) Object.assign(s, { hp: s.st.maxHp, torn: 0, stun: 0, fire: 0 });
    s.dirty = true;
    this.nextMission(s);
  }

  updateMissions() {
    for (const s of this.ships.values()) {
      if (s.kind !== 'p' || s.dead) continue;
      if ((!s.mission || s.mission.done) && this.time >= s.missionAt) this.nextMission(s);
      if (this.hasBigShip(s)) this.progress(s, 'galleon');
      this.updateChase(s);
      if (s.mission && !s.mission.done) {
        if (s.mission.k === 'shadow') this.updateShadow(s, s.mission);
        else if (s.mission.k === 'escort') this.updateEscort(s, s.mission);
        else if (s.mission.k === 'capture') this.updateCapture(s, s.mission);
        else if (s.mission.k === 'race') this.updateRace(s, s.mission);
        else if (s.mission.k === 'defend') this.updateDefend(s, s.mission);
        else if (s.mission.k === 'sink') this.updateHatch(s, s.mission);
      }
      for (const m of [s.mission, s.task]) {
        if (m?.r && !m.done && m.k !== 'sink' && Math.hypot(m.x - s.x, m.z - s.z) < m.r) this.advance(s, m);
      }
      if (s.task && !s.task.done) continue;
      for (const b of this.bottles.values()) {
        if ((b.x - s.x) ** 2 + (b.z - s.z) ** 2 > (s.st.reach + 1) ** 2) continue;
        this.bottles.delete(b.id);
        this.events.push(['f-', b.id, s.id]);
        this.newTask(s, b.tier);
        break;
      }
    }
  }

  // Forfølgerne dukker opp et stykke ut i seilturen, eller etter en stund når steget er noe annet.
  updateChase(s) {
    const m = s.mission;
    if (!m || m.done || m.lost || s.met === `${m.st}`) return;
    const step = storyStep(m);
    if (!step.chase) return;
    const d = Math.hypot(m.x - s.x, m.z - s.z);
    if (m.r ? s.leg - d < CHASE_AFTER || d < m.r + 150 : m.k === 'choice' || this.time < s.stepAt + CHASE_WAIT) return;
    s.met = `${m.st}`;
    this.ambush(s, step);
  }

  // Liker man ikke oppdraget, kan man kaste det og fiske opp et annet. Historien kan ikke kastes.
  dropTask(id) {
    const s = this.ships.get(id);
    if (!s?.task || s.task.done) return;
    this.events.push(['q', s.id, { ...s.task }, 2]);
    s.task = null;
  }

  meta(s) {
    const m = { i: s.id, k: s.kind, n: s.name, c: s.color, l: s.lv, g: s.gold, s: s.score };
    if (s.kind === 'p') {
      Object.assign(m, { u: s.gun, us: s.guns.map(Number), r: s.rig, rs: s.rigs.map(Number), w: s.wood, ws: s.woods.map(Number), am: s.ammo, ld: s.load });
      m.f = s.fleet;
      m.pd = s.paid;
      m.cr = s.crew;
      m.gr = s.gear;
      m.mt = s.mats;
      m.t = trophies(s.story);
      m.h = this.stars(s);
      m.hd = Number(s.hidden);
      // Hvem av dem som er på havet nå, skipet vil være alliert med.
      m.a = [...this.ships.values()].filter((o) => s.pals.has(o.uid)).map((o) => o.id);
    }
    if (s.robbed) m.rb = 1;
    if (s.ai?.friend) Object.assign(m, { fr: 1, lk: s.ai.look });
    return m;
  }

  initMessage(id) {
    return {
      t: 'init',
      id,
      time: this.time,
      wind: this.wind,
      ships: [...this.ships.values()].map((s) => this.meta(s)),
      coins: [...this.coins.values()].map(coinData),
      barrels: [...this.barrels.values()].map((b) => [b.id, b.x, b.z]),
      bottles: [...this.bottles.values()].map((b) => [b.id, b.x, b.z, b.tier]),
      mines: [...this.mines.values()].map((m) => [m.id, m.x, m.z, m.owner]),
      oil: this.oil.map((o) => [o.x, o.z, o.r, r2(o.until - this.time)]),
      smoke: this.smoke.map((o) => [o.x, o.z, o.r, r2(o.until - this.time), o.owner]),
      ropes: this.ropes.map((r) => [r.from, r.to, r.board, r2(r.until - this.time)]),
      down: this.posts.flatMap((p, i) => (p.downUntil ? [i] : [])),
    };
  }

  // ---------- simulering ----------

  tick(dt) {
    this.time += dt;
    // Vinden dreier sakte mot et nytt mål med ujevne mellomrom.
    const turn = wrap(this.windTarget - this.wind);
    this.wind = wrap(this.wind + clamp(turn, -0.05 * dt, 0.05 * dt));
    if (Math.abs(turn) < 0.02 && (this.windHold -= dt) <= 0) this.shiftWind();
    for (const s of this.ships.values()) {
      if (s.dead) {
        if (this.time >= s.respawnAt) this.respawn(s);
        continue;
      }
      if (s.ai) this.think(s);
      if (s.kind === 'p') this.updateWanted(s, dt);
      this.moveShip(s, dt);
      if (s.dead) continue;
      s.reloadL -= dt;
      s.reloadR -= dt;
      s.reloadF -= dt;
      s.reloadB -= dt;
      if ((s.input.fl || s.latchL) && s.reloadL <= 0) this.fire(s, 1);
      if ((s.input.fr || s.latchR) && s.reloadR <= 0) this.fire(s, -1);
      if ((s.input.ff || s.latchF) && s.reloadF <= 0 && s.st.bow) this.fire(s, 2);
      if ((s.input.fb || s.latchB) && s.reloadB <= 0 && s.st.stern) this.fire(s, -2);
      s.reloadM -= dt;
      if ((s.input.fm || s.latchM) && s.reloadM <= 0 && s.lv[KEGS]) this.dropMine(s);
      if ((s.input.fo || s.latchO) && s.lv[OIL] && this.time >= s.oilUntil) {
        s.lv[OIL]--;
        s.oilUntil = this.time + OIL_TIME;
        s.oilAt = null;
        s.dirty = true;
      }
      if (this.time < s.oilUntil) this.pourOil(s);
      s.reloadP -= dt;
      s.reloadH -= dt;
      s.reloadS -= dt;
      if (!s.input.moored) {
        if (s.input.fx || s.latchX) this.useRope(s);
        if ((s.input.fs || s.latchS) && s.reloadS <= 0 && this.has(s, 'smoke')) this.lightSmoke(s);
      }
      if (this.time < s.smokeUntil) this.pourSmoke(s);
      if (s.robbed && this.time > s.robbedUntil) Object.assign(s, { robbed: 0, dirty: true });
      s.latchL = s.latchR = s.latchF = s.latchB = s.latchM = s.latchO = s.latchX = s.latchS = false;
      if (this.time < s.burnUntil) {
        this.damage(s, this.fitDamage(s, OIL_DPS * s.st.burn * dt, s.burnBy), s.burnBy);
        if (s.dead) continue;
      }
      if (s.fire > 0) {
        // Brannen fra flammekuler er verst med en gang og dør ut av seg selv.
        const burn = Math.min(s.fire, (s.fire / 2.5 + 2) * dt);
        s.fire -= burn;
        this.damage(s, burn, s.fireBy);
        if (s.dead) continue;
      }
      const calm = this.time - s.lastHit > s.st.regenDelay;
      s.torn = Math.max(0, s.torn - MEND_SAILS * (calm ? 3 : 1) * dt);
      s.stun = Math.max(0, s.stun - MEND_CREW * dt);
      if (s.hp < s.st.maxHp && this.time - s.lastHit > s.st.regenDelay) {
        s.hp = Math.min(s.st.maxHp, s.hp + s.st.regen * dt);
      }
    }
    this.updateRopes(dt);
    this.collideShips();
    this.updateBalls(dt);
    this.smoke = this.smoke.filter((o) => o.until > this.time);
    this.updateMines();
    this.updateOil();
    this.updatePosts(dt);
    this.collectCoins();
    this.updateLoot();
    this.updateMissions();
    this.replenish(dt);
    this.tellShips();
  }

  shiftWind() {
    this.windTarget = wrap(this.wind + rand(-1.6, 1.6));
    this.windHold = rand(25, 60);
  }

  // Sender ut det som er nytt om skipene.
  tellShips() {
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
      // Kameraet følger skipet, så grovere tall enn dette synes som rykk i hele bildet.
      if (!o.dead) s.push([o.id, r2(o.x), r2(o.z), r3(o.rot), r1(o.speed), Math.ceil(o.hp), o.aground, this.time < o.burnUntil || o.fire > 0 ? 1 : 0, r2(o.input.th), r1(o.torn), r1(o.stun)]);
    }
    const msg = { t: 's', time: Math.round(this.time * 1000) / 1000, w: r2(this.wind), s, e: this.events };
    this.events = [];
    return msg;
  }

  moveShip(s, dt) {
    const st = s.st;
    // Forover driver vinden skipet. Bakover går det sakte, med seilene bakket.
    const th = s.input.th;
    const rig = 1 - 0.65 * s.torn; // revne seil gir mindre fart og biter dårligere i svingene
    let target = th >= 0 ? st.maxSpeed * rig * th * windFactor(s.rot, this.wind, st.upwind) : st.maxSpeed * 0.35 * th;
    if (s.chest) target *= BATTLE.drag;
    // På grunn står skipet fast og kommer bare løs samme vei som det kom.
    if (s.aground) target = s.aground > 0 ? Math.min(target, 0) : Math.max(target, 0);
    // Skipet er tungt: det glir lenge når seilene reves, men bremser hardere når seilene bakkes.
    const acc = s.input.moored ? 14 : target > s.speed ? 5 : th < 0 ? 4 : 2.6;
    s.speed += clamp(target - s.speed, -acc * dt, acc * dt);
    // Roret biter dårligere uten fart, men skipet kan alltid snu litt, unntatt når det står på grunn.
    const bite = s.aground ? 0 : 0.35 + 0.65 * Math.min(1, Math.abs(s.speed) / (st.maxSpeed * 0.5));
    // Dreiningen bygger seg opp og dør ut igjen, og i svingen vil skipet fortsette dit det var på vei: det
    // skrenser sidelengs til kjølen får tak. Store skuter skrenser lengst.
    s.yaw = s.aground ? 0 : s.yaw + (s.input.tu * st.turn * (0.4 + 0.6 * rig) * bite - s.yaw) * (1 - Math.exp(-dt * 5));
    const turn = s.yaw * dt;
    s.rot = wrap(s.rot + turn);
    const slip = s.slip * Math.cos(turn) - s.speed * Math.sin(turn);
    s.speed += s.slip * Math.sin(turn) * 0.5;
    s.slip = slip * Math.exp((-dt * 2.1) / st.size);
    const fx = Math.sin(s.rot);
    const fz = Math.cos(s.rot);
    s.x += (fx * s.speed + fz * s.slip) * dt;
    s.z += (fz * s.speed - fx * s.slip) * dt;

    // Øyer: test baug, midt og akter som tre sirkler. Skipet som renner inn i stranda setter seg fast.
    let hit = null; // stedet skroget tok i
    let harm = GROUND_HARM;
    let near = false;
    for (const o of this.islands) {
      const reach = islandBlockRadius(o) + 60;
      if (Math.abs(o.x - s.x) > reach || Math.abs(o.z - s.z) > reach) continue;
      for (let k = -1; k <= 1; k++) {
        const x = s.x + fx * k * SHIP_HALF_LEN * st.size;
        const z = s.z + fz * k * SHIP_HALF_LEN * st.size;
        const { d, nx, nz } = shoreDist(o, x, z);
        // Skroget stopper to meter fra vannkanten og skyves rett ut fra den.
        if (d < 1.99) {
          s.x += nx * (2 - d);
          s.z += nz * (2 - d);
          hit = { x, z };
        }
        if (d < 3.5) near = true;
        for (const rock of o.rocks) {
          const [dx, dz] = [x - rock.x, z - rock.z];
          const gap = Math.hypot(dx, dz) - rock.r;
          if (gap < 3.5) near = true;
          if (gap >= 1.99) continue;
          s.x += (dx / (gap + rock.r || 1)) * (2 - gap);
          s.z += (dz / (gap + rock.r || 1)) * (2 - gap);
          hit = { x, z };
          harm = ROCK_HARM;
        }
      }
    }
    if (hit) {
      s.slip = 0;
      const pace = Math.abs(s.speed);
      const struck = !s.aground && pace > 0.5;
      if (struck) s.aground = Math.sign(s.speed);
      if (s.speed * s.aground >= 0) s.speed = 0;
      // Smellen river opp skroget, mer jo fortere det gikk. NPC-ene har kjentfolk om bord.
      if (struck && s.kind === 'p' && !s.input.moored && this.time - s.groundAt > 2) {
        s.groundAt = this.time;
        const dmg = Math.max(1, Math.round(st.maxHp * harm * clamp(pace / 16, 0.2, 1.3)));
        this.events.push(['w', s.id, r1(hit.x), r1(hit.z), dmg]);
        this.damage(s, dmg, 0, false);
        if (s.dead) return;
      }
    } else if (!near) {
      s.aground = 0;
    }
    // Marinen og handelsskipene holder seg i sitt eget hav.
    const [west, east] = s.kind === 'p' ? [0, this.mayPass(s) ? 1 : 0] : [s.sea, s.sea];
    s.x = clamp(s.x, SEAS[west][0], SEAS[east][1]);
    s.z = clamp(s.z, -WORLD, WORLD);
  }

  // Skip som støter sammen skyves fra hverandre og tar skade etter hvor hardt de møtes. Den som
  // treffer med baugen er rambukken: den gir mer og tar mindre skade for hvert skrognivå.
  collideShips() {
    const list = [...this.ships.values()].filter((s) => !s.dead);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.dead || b.dead || Math.abs(b.x - a.x) > 20 || Math.abs(b.z - a.z) > 20) continue;
        const fa = { x: Math.sin(a.rot), z: Math.cos(a.rot) };
        const fb = { x: Math.sin(b.rot), z: Math.cos(b.rot) };
        // Finn de to sirklene som overlapper mest.
        let deep = 0;
        let nx = 0;
        let nz = 0;
        let ka = 0;
        let kb = 0;
        // Større skipsklasser har større skrog.
        const sa = HULL_STEP * a.st.size;
        const sb = HULL_STEP * b.st.size;
        const reach = HULL_R * (a.st.size + b.st.size);
        for (let p = -1; p <= 1; p++) {
          for (let q = -1; q <= 1; q++) {
            const dx = b.x + fb.x * q * sb - (a.x + fa.x * p * sa);
            const dz = b.z + fb.z * q * sb - (a.z + fa.z * p * sa);
            const d = Math.hypot(dx, dz) || 1;
            if (reach - d > deep) {
              deep = reach - d;
              nx = dx / d;
              nz = dz / d;
              ka = p;
              kb = q;
            }
          }
        }
        if (!deep) continue;
        a.x -= nx * deep * 0.5;
        a.z -= nz * deep * 0.5;
        b.x += nx * deep * 0.5;
        b.z += nz * deep * 0.5;

        // Farten skipene møtes med langs støtretningen. Lette dytt og skip som ligger og gnisser
        // mot hverandre gir ingen skade, og NPC-er skader ikke hverandre.
        const va = (fa.x * nx + fa.z * nz) * a.speed + (fa.z * nx - fa.x * nz) * a.slip;
        const vb = -(fb.x * nx + fb.z * nz) * b.speed - (fb.z * nx - fb.x * nz) * b.slip;
        a.slip *= 0.8;
        b.slip *= 0.8;
        const closing = va + vb;
        // Den som presser på mister farten, så et nytt støt krever ny fart: man kan ikke ligge og
        // skyve på et skip og skade det hvert sekund.
        if (va > 0) a.speed *= 1 - 0.12 * Math.min(1, va / (Math.abs(a.speed) || 1));
        if (vb > 0) b.speed *= 1 - 0.12 * Math.min(1, vb / (Math.abs(b.speed) || 1));
        if (closing < 4 || this.time - Math.max(a.ramAt, b.ramAt) < 1) continue;
        if ((a.kind !== 'p' && b.kind !== 'p') || this.allied(a.id, b.id)) continue;
        a.ramAt = b.ramAt = this.time;
        const impact = 4 + (closing - 4) * 1.5;
        // Rambukk er den som selv kjører baugen inn i den andre, ikke den som blir truffet i baugen.
        const aBow = ka === 1 && va > 2 && fa.x * nx + fa.z * nz > 0.6;
        const bBow = kb === 1 && vb > 2 && fb.x * nx + fb.z * nz < -0.6;
        const toA = Math.max(1, Math.round(this.fitDamage(a, impact * (bBow ? b.st.ram : 0.5) * (aBow ? 0.5 / a.st.ram : 1), b.id)));
        const toB = Math.max(1, Math.round(this.fitDamage(b, impact * (aBow ? a.st.ram : 0.5) * (bBow ? 0.5 / b.st.ram : 1), a.id)));
        const cx = (a.x + fa.x * ka * sa + b.x + fb.x * kb * sb) / 2;
        const cz = (a.z + fa.z * ka * sa + b.z + fb.z * kb * sb) / 2;
        this.events.push(['k', a.id, b.id, r1(cx), r1(cz), toA, toB]);
        a.speed *= 0.5;
        b.speed *= 0.5;
        // En NPC blir bare fiendtlig av å bli rent ned med baugen, ikke av at den selv dulter borti noen.
        this.damage(a, toA, b.id, bBow);
        this.damage(b, toB, a.id, aBow);
      }
    }
  }

  fire(s, side) {
    const st = s.st;
    const chase = Math.abs(side) === 2;
    const gun = chase ? st.chase : st;
    const reload = gun.reload * (1 + s.stun); // et skadet mannskap lader saktere
    s[RELOAD[side]] = reload;
    const n = side === 2 ? st.bow : side === -2 ? st.stern : st.shots;
    const lob = !chase && st.lob;
    const dir = chase ? (side === 2 ? 0 : Math.PI) : side * (Math.PI / 2);
    const fx = Math.sin(s.rot);
    const fz = Math.cos(s.rot);
    // Er det for få spesialkuler igjen til hele salven, lades resten av kanonene med vanlige kuler.
    const kind = s.load;
    const special = kind ? Math.min(n, s.ammo[kind]) : 0;
    if (special) {
      s.ammo[kind] -= special;
      if (!s.ammo[kind]) s.load = 0;
      s.dirty = true;
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      // Bredsidene står på rekke langs skroget, jaktkanonene side om side i baugen eller akter.
      const off = (chase ? Math.sign(side) * (SHIP_HALF_LEN + 0.5) : gunOffset(i, n)) * st.size;
      const lat = chase ? (i - (n - 1) / 2) * 1.4 : 0;
      const a = s.rot + dir + rand(-0.045, 0.045);
      const type = i < special ? kind : 0;
      let v = gun.ballSpeed * (AMMO[type].range || 1) * rand(0.95, 1.05);
      if (lob) v = ((clamp(s.aim, LOB_MIN, Math.max(LOB_MIN, cannonRange(st, type))) - 3) / LOB_TIME) * rand(0.97, 1.03);
      const b = {
        id: this.nextId++,
        owner: s.id,
        dmg: gun.damage,
        kind: type,
        lob,
        blast: Math.max(lob ? LOB_BLAST : 0, AMMO[type].blast || 0),
        age: 0,
        x: s.x + fx * off + fz * lat + Math.sin(a) * 3,
        y: CANNON_Y,
        z: s.z + fz * off - fx * lat + Math.cos(a) * 3,
        vx: Math.sin(a) * v,
        vy: lob ? LOB_VY : BALL_VY,
        vz: Math.cos(a) * v,
      };
      this.balls.push(b);
      out.push([b.id, r1(b.x), b.y, r1(b.z), r1(b.vx), b.vy, r1(b.vz), type]);
    }
    this.events.push(['b', s.id, side, r2(reload), out]);
    if (s.kind === 'p' && this.navyDist(s) < NAVY_HEAR) this.crime(s, 0);
  }

  // ---------- harpun og entrehaker ----------

  has(s, key) {
    return s.kind === 'p' && rigged(s.gear, s.lv[SHIP], key);
  }

  // Ett trykk gjør det som er mulig: ligger et tregt skip tett ved, kastes hakene, ellers skytes harpunen.
  useRope(s) {
    if (this.ropes.some((r) => r.from === s.id && r.board)) return;
    const prey = this.has(s, 'hooks') && s.reloadH <= 0 && this.boardTarget(s);
    if (prey) this.board(s, prey);
    else if (this.has(s, 'harpoon') && s.reloadP <= 0) this.shootHarpoon(s);
  }

  boardTarget(s) {
    let best = null;
    for (const o of this.ships.values()) {
      if (o.robbed || !this.harms({ owner: s.id }, o)) continue;
      const held = this.ropes.some((r) => !r.board && r.from === s.id && r.to === o.id);
      if (canBoard(s, s.st, o, o.st, held) && (!best || hullGap(s, s.st, o, o.st) < hullGap(s, s.st, best, best.st))) best = o;
    }
    return best;
  }

  shootHarpoon(s) {
    s.reloadP = HARPOON_RELOAD;
    // Sikt på det nærmeste skipet foran baugen, der det er når harpunen kommer fram. Ellers rett fram.
    let a = s.rot;
    let near = HARPOON_RANGE + 10;
    for (const o of this.ships.values()) {
      const d = Math.hypot(o.x - s.x, o.z - s.z);
      if (d >= near || !this.harms({ owner: s.id }, o)) continue;
      const lead = d / HARPOON_SPEED;
      const at = Math.atan2(o.x + Math.sin(o.rot) * o.speed * lead - s.x, o.z + Math.cos(o.rot) * o.speed * lead - s.z);
      if (Math.abs(wrap(at - s.rot)) < HARPOON_AIM) [near, a] = [d, at];
    }
    const bow = (SHIP_HALF_LEN + 0.5) * s.st.size;
    const b = {
      id: this.nextId++, owner: s.id, hook: true, dmg: HARPOON_DAMAGE, kind: 0, lob: false, blast: 0, age: 0,
      x: s.x + Math.sin(s.rot) * bow, y: CANNON_Y, z: s.z + Math.cos(s.rot) * bow, vx: Math.sin(a) * HARPOON_SPEED, vy: 6, vz: Math.cos(a) * HARPOON_SPEED,
    };
    this.balls.push(b);
    this.events.push(['hp', s.id, HARPOON_RELOAD, [b.id, r1(b.x), b.y, r1(b.z), r1(b.vx), b.vy, r1(b.vz)]]);
    if (this.navyDist(s) < NAVY_HEAR) this.crime(s, 0);
  }

  // Harpunen `b` sitter i skipet `s`. Er skipene lette nok, dras de mot hverandre til tauet ryker.
  harpooned(s, b) {
    this.events.push(['h', b.id, 1, r1(b.x), r1(b.y), r1(b.z), s.id, b.dmg, b.owner, 0]);
    this.damage(s, b.dmg, b.owner);
    const from = this.ships.get(b.owner);
    if (s.dead || !from || from.dead) return;
    const near = from.st.size + s.st.size;
    this.tie(from, s, { board: 0, until: this.time + HARPOON_HOLD, len: Math.hypot(s.x - from.x, s.z - from.z), min: 7.5 * near, haul: 11, pull: 16 });
  }

  board(s, prey) {
    s.reloadH = BOARD_RELOAD;
    const d = Math.hypot(prey.x - s.x, prey.z - s.z);
    this.tie(s, prey, { board: 1, until: this.time + BOARD_TIME, len: d, min: d, haul: 0, pull: 6 });
    this.provoke(prey, s.id);
  }

  // Et tau fra `a` til `b`. `len` er lengden, som vinsjes inn med `haul` meter i sekundet til `min`, og `pull` hvor fort
  // det kan flytte skipene.
  tie(a, b, rope) {
    this.ropes = this.ropes.filter((r) => r.from !== a.id || r.board !== rope.board);
    this.ropes.push({ from: a.id, to: b.id, ...rope });
    this.events.push(['ro', a.id, b.id, rope.board, r2(rope.until - this.time)]);
  }

  updateRopes(dt) {
    this.ropes = this.ropes.filter((r) => {
      const [a, b] = [this.ships.get(r.from), this.ships.get(r.to)];
      const d = a && b ? Math.hypot(b.x - a.x, b.z - a.z) || 1 : 0;
      const far = r.board ? () => hullGap(a, a.st, b, b.st) > 8.5 * (a.st.size + b.st.size) : () => d > HARPOON_RANGE + 25;
      const holds = d && !a.dead && !b.dead && !this.allied(a.id, b.id) && !far();
      if (!holds || this.time >= r.until) {
        this.events.push(['ro-', r.from, r.board, Number(holds)]);
        if (holds && r.board) this.plunder(a, b);
        return false;
      }
      r.len = Math.max(r.min, Math.min(r.len, d) - r.haul * dt);
      // Det tyngste skipet flytter seg minst.
      const [ma, mb] = [a.st.size ** 3, b.st.size ** 3];
      const move = Math.min(Math.max(0, d - r.len), r.pull * dt) / (d * (ma + mb));
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      a.x += dx * move * mb;
      a.z += dz * move * mb;
      b.x -= dx * move * ma;
      b.z -= dz * move * ma;
      b.speed *= 1 - 0.8 * dt;
      return true;
    });
  }

  // Gullet bæres over. En spiller mister en del av sitt, og andre skip en del av skuddpremien, så de er verdt mindre om
  // de senkes etterpå.
  plunder(s, prey) {
    const share = PLUNDER[prey.kind];
    const player = prey.kind === 'p';
    const sum = player ? Math.floor(prey.gold * share) : Math.round(this.bounty(prey, s) * share);
    if (player) prey.gold -= sum;
    Object.assign(prey, { robbed: share, robbedUntil: player ? this.time + ROBBED_TIME : Infinity, dirty: true });
    this.events.push(['lo', s.id, prey.id, sum]);
    if (sum) this.addGold(s, sum, player);
    if (prey.kind !== 'b') this.wrong(prey, s.id, BOARD_CRIME);
  }

  // ---------- røykpotter ----------

  lightSmoke(s) {
    s.reloadS = SMOKE_RELOAD;
    s.smokeUntil = this.time + SMOKE_POUR;
    s.smokeAt = null;
    this.events.push(['sp', s.id, SMOKE_RELOAD]);
  }

  pourSmoke(s) {
    if (s.smokeAt && Math.hypot(s.x - s.smokeAt.x, s.z - s.smokeAt.z) < SMOKE_STEP) return;
    const o = { x: r1(s.x), z: r1(s.z), r: SMOKE_R, until: this.time + SMOKE_TIME, owner: s.id };
    s.smokeAt = o;
    this.smoke.push(o);
    this.events.push(['sm', o.x, o.z, o.r, SMOKE_TIME, o.owner]);
  }

  // Ligger det røyk mellom `a` og `b`, eller rundt en av dem?
  veiled(a, b) {
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const len = dx * dx + dz * dz || 1;
    return this.smoke.some((o) => {
      const k = clamp(((o.x - a.x) * dx + (o.z - a.z) * dz) / len, 0, 1);
      return Math.hypot(a.x + dx * k - o.x, a.z + dz * k - o.z) < o.r;
    });
  }

  // Har NPC-en `s` mistet spilleren `o` av syne? Skipet den jaktet på, leter den etter en stund der det sist ble sett.
  blind(s, o) {
    const ai = s.ai;
    if (this.veiled(s, o)) {
      if (ai.target === o.id) ai.lost = { id: o.id, x: o.x, z: o.z };
      if (ai.lost?.id === o.id) ai.lost.until = this.time + LOST_TIME;
      return true;
    }
    return ai.lost?.id === o.id && this.time < ai.lost.until;
  }

  // ---------- krutttønner ----------

  // Slippes bak hekken og blir skarp litt etter. Eieren selv kan seile over sine egne.
  dropMine(s) {
    s.reloadM = MINE_RELOAD;
    s.lv[KEGS]--;
    s.dirty = true;
    const back = SHIP_HALF_LEN * s.st.size + 3;
    const m = {
      id: this.nextId++,
      owner: s.id,
      x: r1(s.x - Math.sin(s.rot) * back),
      z: r1(s.z - Math.cos(s.rot) * back),
      dmg: MINE_DAMAGE,
      armAt: this.time + MINE_ARM,
      until: this.time + MINE_LIFE,
    };
    this.mines.set(m.id, m);
    this.events.push(['n+', m.id, m.x, m.z, m.owner, MINE_RELOAD]);
  }

  // ---------- tollvokterne ----------

  updatePosts(dt) {
    this.posts.forEach((p, i) => {
      if (p.downUntil) {
        if (this.time < p.downUntil) return;
        Object.assign(p, { downUntil: 0, hp: POST_HP, reload: POST_RELOAD });
        this.events.push(['p', i, 1]);
      }
      if ((p.reload -= dt) > 0) return;
      let target = null;
      let best = POST_RANGE;
      for (const s of this.ships.values()) {
        const d = Math.hypot(s.x - p.x, s.z - p.z);
        if (s.kind === 'p' && !s.dead && d < best && !this.veiled(p, s)) [best, target] = [d, s];
      }
      if (!target) return;
      p.reload = POST_RELOAD * rand(0.8, 1.2);
      // Sikt der skipet er når kula kommer fram, men ikke helt presist.
      const v = 38;
      const lead = best / v;
      const dx = target.x + Math.sin(target.rot) * target.speed * lead - p.x + rand(-5, 5);
      const dz = target.z + Math.cos(target.rot) * target.speed * lead - p.z + rand(-5, 5);
      const d = Math.hypot(dx, dz) || 1;
      const time = d / v;
      const b = {
        id: this.nextId++, owner: POST_ID - i, post: true, dmg: 4 + target.st.maxHp * 0.02, kind: 0, lob: false, blast: 0, age: 0,
        x: p.x, y: 7, z: p.z, vx: (dx / d) * v, vy: (GRAVITY * time) / 2 - 5 / time, vz: (dz / d) * v,
      };
      this.balls.push(b);
      this.events.push(['b', b.owner, 0, 0, [[b.id, r1(b.x), b.y, r1(b.z), r1(b.vx), r1(b.vy), r1(b.vz), 0]]]);
    });
  }

  // Kula `b` treffer en vaktpost. Etter nok treff stikker vokterne av en stund.
  hitPost(p, b) {
    this.events.push(['h', b.id, 2, r1(b.x), r1(Math.max(1, b.y)), r1(b.z)]);
    p.hp -= b.dmg * AMMO[b.kind].hull;
    if (p.hp > 0) return;
    p.downUntil = this.time + POST_DOWN;
    this.events.push(['p', this.posts.indexOf(p), 0]);
    const owner = this.ships.get(b.owner);
    if (owner?.kind !== 'p') return;
    this.addGold(owner, POST_GOLD);
    this.progress(owner, 'posts');
  }

  // ---------- brennende olje ----------

  // Så lenge oljen renner, legger skipet en ny brennende flekk bak hekken for hver bit det seiler.
  pourOil(s) {
    const back = SHIP_HALF_LEN * s.st.size + 2;
    const x = r1(s.x - Math.sin(s.rot) * back);
    const z = r1(s.z - Math.cos(s.rot) * back);
    if (s.oilAt && Math.hypot(x - s.oilAt.x, z - s.oilAt.z) < OIL_STEP) return;
    s.oilAt = { x, z };
    const o = { x, z, r: r1((OIL_WIDTH * s.st.size) / 2), until: this.time + OIL_TIME, owner: s.id };
    this.oil.push(o);
    this.events.push(['o', o.x, o.z, o.r, OIL_TIME]);
  }

  // Skip som ligger i flammene tar fyr og mister skrog så lenge de blir der. Den som helte ut oljen
  // er alt på vei bort fra den og går fri.
  updateOil() {
    this.oil = this.oil.filter((o) => o.until > this.time);
    for (const s of this.ships.values()) {
      if (s.dead) continue;
      const o = this.oil.find((o) => o.owner !== s.id && !this.allied(o.owner, s.id) && hullDist(s, o.x, o.z) < o.r + HULL_R * s.st.size);
      if (!o) continue;
      s.burnUntil = this.time + 0.6; // brannen slukner like etter at skipet er ute av flammene
      s.burnBy = o.owner;
    }
  }

  removeMine(m, boom) {
    if (!this.mines.delete(m.id)) return;
    this.events.push(['n-', m.id, boom ? 1 : 0]);
    if (!boom) return;
    for (const s of [...this.ships.values()]) {
      if (s.dead || s.id === m.owner || this.allied(m.owner, s.id) || hullDist(s, m.x, m.z) > MINE_BLAST) continue;
      const dmg = Math.round(this.fitDamage(s, m.dmg, m.owner));
      this.events.push(['h', 0, 1, r1(s.x), 3, r1(s.z), s.id, dmg, m.owner]);
      this.damage(s, dmg, m.owner);
    }
  }

  updateMines() {
    for (const m of [...this.mines.values()]) {
      if (this.time > m.until) {
        this.removeMine(m, false);
        continue;
      }
      if (this.time < m.armAt) continue;
      for (const s of this.ships.values()) {
        if (s.dead || s.id === m.owner || this.allied(m.owner, s.id) || hullDist(s, m.x, m.z) > 3.2 * s.st.size + 1.2) continue;
        this.removeMine(m, true);
        break;
      }
    }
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
      if (!gone) continue;
      this.balls.splice(i, 1);
      if (b.blast) this.explode(b);
    }
  }

  // Kan kula `b` skade skipet `s`?
  harms(b, s) {
    const owner = this.ships.get(b.owner);
    if (s.dead || s.id === b.owner || this.allied(b.owner, s.id)) return false;
    if (s.ai?.yielded) return false;
    if (owner?.ai?.mate) return !!s.ai?.prey && !s.ai.friend && s.ai.prey === owner.ai.prey; // venner skyter bare på fiendene
    if (s.ai?.friend) return owner?.ai?.mark === s.id; // bare de som er ute etter det, kan treffe et skip i historien
    return !owner || owner.kind === 'p' || s.kind === 'p'; // NPC-er skader ikke hverandre
  }

  // En kule treffer skipet `s`. `k` er hvor full treffen er, og `ball` er id-en til kula som forsvinner.
  strike(s, b, k, ball) {
    const a = AMMO[b.kind];
    const full = this.fitDamage(s, b.dmg * k, b.owner);
    const share = full / s.st.maxHp;
    if (a.sails) s.torn = Math.min(MAX_TORN, s.torn + share * a.sails * s.st.tear);
    if (a.crew) s.stun = Math.min(1, s.stun + share * a.crew);
    if (a.burn) {
      s.fire += full * a.burn * s.st.burn;
      s.fireBy = b.owner;
    }
    const dmg = Math.max(1, Math.round(full * a.hull));
    const [x, y, z] = ball ? [b.x, b.y, b.z] : [s.x, 3, s.z];
    this.events.push(['h', ball, 1, r1(x), r1(y), r1(z), s.id, dmg, b.owner, b.kind]);
    this.damage(s, dmg, b.owner);
  }

  // Granater og alt mortere skyter, treffer et område. Skaden avtar utover mot kanten.
  explode(b) {
    this.events.push(['h', b.id, 4, r1(b.x), r1(Math.max(0, b.y)), r1(b.z), b.blast]);
    for (const s of [...this.ships.values()]) {
      if (!this.harms(b, s)) continue;
      const d = hullDist(s, b.x, b.z) - HULL_R * s.st.size;
      if (d < b.blast) this.strike(s, b, 1 - (0.6 * Math.max(0, d)) / b.blast, 0);
    }
    for (const m of [...this.mines.values()]) if (Math.hypot(m.x - b.x, m.z - b.z) < b.blast) this.removeMine(m, true);
    for (const o of [...this.barrels.values()]) if (Math.hypot(o.x - b.x, o.z - b.z) < b.blast) this.breakBarrel(o, b);
  }

  breakBarrel(o, b) {
    this.barrels.delete(o.id);
    this.events.push(['h', b.id, 3, o.x, 0.8, o.z], ['r-', o.id]);
    const owner = this.ships.get(b.owner);
    if (owner?.kind !== 'p') return;
    this.addGold(owner, 20 + Math.floor(Math.random() * 16));
    this.progress(owner, 'barrels');
  }

  ballHit(b) {
    if (b.lob && b.vy > 0) return false; // på vei opp går den klar av alt
    if (b.y < 8) {
      for (const s of this.ships.values()) {
        if (!this.harms(b, s)) continue;
        const fx = Math.sin(s.rot);
        const fz = Math.cos(s.rot);
        const dx = b.x - s.x;
        const dz = b.z - s.z;
        const size = s.st.size;
        const along = clamp(dx * fx + dz * fz, (-SHIP_HALF_LEN - 1) * size, (SHIP_HALF_LEN + 1) * size);
        const px = dx - fx * along;
        const pz = dz - fz * along;
        if (px * px + pz * pz < 3.5 * 3.5 * size * size) {
          if (b.hook) this.harpooned(s, b);
          else if (!b.blast) this.strike(s, b, 1, b.id);
          return true;
        }
      }
    }
    if (b.y < 3.5) {
      for (const m of this.mines.values()) {
        if (Math.abs(m.x - b.x) < 2.8 && Math.abs(m.z - b.z) < 2.8) {
          this.events.push(['h', b.id, 3, m.x, 0.8, m.z]);
          this.removeMine(m, true);
          return true;
        }
      }
      for (const r of this.barrels.values()) {
        if (Math.abs(r.x - b.x) < 2.8 && Math.abs(r.z - b.z) < 2.8) {
          this.breakBarrel(r, b);
          return true;
        }
      }
    }
    if (b.post) return false; // skutt ut fra land
    for (const p of this.posts) {
      const d = p.downUntil ? Infinity : Math.hypot(p.x - b.x, p.z - b.z);
      if (d < 6 && b.y < 12) {
        this.hitPost(p, b);
        return true;
      }
      if (d < 20 && b.y > 1.2) return false; // åpent skuddfelt mellom posten og vannet
    }
    for (const o of this.islands) {
      const d = Math.hypot(o.x - b.x, o.z - b.z);
      if (d < o.r + 60 && o.rocks.some((k) => b.y < k.r * 1.6 && Math.hypot(k.x - b.x, k.z - b.z) < k.r)) {
        this.events.push(['h', b.id, 2, r1(b.x), r1(Math.max(0.5, b.y)), r1(b.z)]);
        return true;
      }
      if (d > o.r) continue;
      const edge = coast(o, Math.atan2(b.z - o.z, b.x - o.x));
      // Grov høydeprofil: strand ytterst, ås mot midten.
      if (d < edge && b.y < 1 + (1 - d / edge) * o.r * 0.4) {
        this.events.push(['h', b.id, 2, r1(b.x), r1(b.y), r1(b.z)]);
        return true;
      }
    }
    return false;
  }

  // ---------- ettersøkt ----------

  // Stjernene til en spiller, fra null til fem.
  stars(s) {
    return Math.max(s.hunted, STARS.filter((v) => s.heat >= v).length);
  }

  // Spilleren `s` har gjort ugagn. `harm` er skaden, målt i hele skip.
  crime(s, harm) {
    if (s?.kind !== 'p' || s.dead) return;
    s.heat = Math.min(STARS.at(-1) + 0.5, Math.max(STARS[0], s.heat + harm));
    s.cool = 0;
  }

  // Det er `s` det går ut over.
  wrong(s, attackerId, harm) {
    this.crime(this.ships.get(attackerId), harm);
  }

  // Avstanden til det nærmeste marineskipet.
  navyDist(s) {
    let best = Infinity;
    for (const o of this.ships.values()) if (o.kind === 'n' && !o.dead) best = Math.min(best, Math.hypot(o.x - s.x, o.z - s.z));
    return best;
  }

  // Stjernene slukner én etter én når spilleren holder seg i skinnet, fortest når marinen har mistet hen av syne.
  updateWanted(s, dt) {
    const earned = STARS.filter((v) => s.heat >= v).length;
    const seen = earned > 0 && [...this.ships.values()].some((o) => o.kind === 'n' && !o.dead && Math.hypot(o.x - s.x, o.z - s.z) < NAVY_LOST * s.st.sight && !this.blind(o, s));
    if (earned && (s.cool += seen ? dt * 0.3 : dt) >= STAR_TIME) {
      s.cool = 0;
      s.heat = earned > 1 ? STARS[earned - 2] : 0;
    }
    s.hidden = !seen && s.heat > 0 && this.stars(s) > s.hunted;
    const badge = this.stars(s) + (s.hidden ? 0.5 : 0);
    if (badge !== s.badge) s.dirty = true;
    s.badge = badge;
  }

  // Den som er senket, begynner med blanke ark: ingen jakter på det nye skipet.
  // Skipet som skal tas, stryker flagget. Det kan ikke senkes, så ingen skyter i stykker det de skal ha tak i.
  surrender(s) {
    s.hp = s.st.maxHp * YIELD_AT;
    s.ai.yielded = true;
    const prey = this.ships.get(s.ai.prey);
    if (prey?.mission?.ship !== s.id) return;
    prey.mission.near = 2;
    this.events.push(['q', prey.id, { ...prey.mission }]);
  }

  forget(s) {
    s.heat = s.cool = s.hunted = 0;
    s.hidden = false;
    for (const o of this.ships.values()) if (o.ai?.aggro === s.id) o.ai.aggroUntil = 0;
  }

  damage(s, dmg, attackerId, provokes = true) {
    if (s.ai?.yielded) return;
    s.hp -= dmg;
    if (s.ai?.take && s.hp <= s.st.maxHp * YIELD_AT) this.surrender(s);
    s.lastHit = this.time;
    if (!provokes) {
      if (s.hp <= 0) this.sink(s, attackerId);
      return;
    }
    if (s.kind !== 'b') this.wrong(s, attackerId, (Math.min(dmg, s.hp + dmg) / s.st.maxHp) * (s.kind === 'g' ? GOLD_HARM : 1));
    this.provoke(s, attackerId);
    if (s.hp <= 0) this.sink(s, attackerId);
  }

  provoke(s, attackerId) {
    if (!s.ai) return;
    s.ai.aggro = attackerId;
    s.ai.aggroUntil = this.time + GRUDGE;
  }

  // `free` er når historien ber spilleren synke. Da tar Havet ingenting.
  sink(s, killerId, free) {
    const killer = this.ships.get(killerId);
    this.events.push(['x', s.id, killerId]);
    if (s.kind === 'p') {
      // Halve skatten flyter igjen der skipet gikk ned.
      const lost = free ? 0 : Math.floor(s.gold / 2);
      s.gold -= lost;
      const parts = Math.min(8, Math.ceil(lost / 25));
      for (let i = 0; i < parts; i++) {
        const a = (i / parts) * Math.PI * 2;
        this.spawnCoin(s.x + Math.sin(a) * 9, s.z + Math.cos(a) * 9, Math.round(lost / parts)).plain = true;
      }
      // Lasta i historien blir liggende der skipet sank, og må hentes med det nye skipet.
      const m = s.mission;
      if (m?.k === 'go' && !m.done && storyStep(m).cargo) {
        s.story.lost = { x: r1(s.x), z: r1(s.z) };
        m.done = true;
        s.missionAt = this.time;
        this.callOff(s);
      }
      // Skipet spilleren passet på, venter på det nye skipet hens i fred.
      if (m?.k === 'escort' || m?.k === 'defend') for (const id of s.foes) if (this.ships.get(id)?.ai.mark) this.leave(id);
      this.forget(s);
      s.dead = true;
      s.respawnAt = this.time + RESPAWN_TIME;
      s.dirty = true;
      if (killer && killer.kind === 'p') {
        this.addGold(killer, (50 + 15 * s.lv.reduce((a, b) => a + b, 0)) * this.pay);
      }
    } else {
      this.ships.delete(s.id);
      s.dead = true;
      this.events.push(['g', s.id]);
      if (s.kind === 'b') {
        // Uansett hvem som senker fienden, er steget i historien gjort.
        const prey = this.ships.get(s.ai.prey);
        const m = prey?.mission;
        if (m?.ship === s.id && !m.done) {
          this.progress(prey, 'hunt');
          if (m.k !== 'hunt') {
            this.redo(prey);
            this.events.push(['wd', prey.id, s.name]);
          } else if (!m.done) {
            // Den dukker opp igjen som en annen skute, midt i røyken.
            m.ship = this.makeBoss(prey, storyStep(m).ship, s, m.have).id;
            const cloud = { x: r1(s.x), z: r1(s.z), r: SMOKE_R, until: this.time + SMOKE_TIME, owner: 0 };
            this.smoke.push(cloud);
            this.events.push(['sm', cloud.x, cloud.z, cloud.r, SMOKE_TIME, 0], ['q', prey.id, { ...m }]);
          }
        }
        if (m?.k === 'defend' && s.ai.mark === m.ship) this.progress(prey, 'defend');
      } else this.npcRespawns.push({ at: this.time + ((s.def || NPC_TYPES[s.kind]).respawn ?? NPC_RESPAWN_TIME), kind: s.kind, sea: s.sea });
      if (s.kind === 'g') {
        // Lasten flyter opp i en ring rundt vraket, fritt fram for alle.
        for (let i = 0; i < GOLD_CHESTS; i++) {
          const a = i * 2.4;
          const d = 9 + 4.2 * Math.sqrt(i);
          this.spawnCoin(s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, (s.def?.chest || 50) * this.pay);
        }
      }
      if (killer && killer.kind === 'p') {
        this.addGold(killer, this.bounty(s, killer));
        if (WRECK[s.kind] !== undefined) this.spawnCoin(s.x, s.z, 0, WRECK[s.kind]);
        this.progress(killer, s.kind === 'm' ? 'merchant' : s.kind === 'n' ? 'navy' : '');
      }
    }
  }

  respawn(s) {
    const p = this.safeSpot(seaOf(s.x));
    s.x = p.x;
    s.z = p.z;
    s.rot = rand(-Math.PI, Math.PI);
    s.speed = s.slip = s.yaw = 0;
    s.hp = s.st.maxHp;
    s.reloadL = s.reloadR = s.reloadF = s.reloadB = s.reloadM = 0;
    s.burnUntil = s.oilUntil = s.smokeUntil = 0;
    s.torn = s.stun = s.fire = 0;
    s.aground = 0;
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
        if (dx * dx + dz * dz < s.st.reach ** 2) {
          this.coins.delete(c.id);
          this.events.push(['c-', c.id, s.id]);
          if (c.m !== undefined) this.addMat(s, c.m, 1);
          if (!c.v) continue;
          this.addGold(s, c.v, c.plain);
          this.progress(s, 'coins');
        }
      }
    }
  }

  replenish(dt) {
    this.spawnTimer += dt;
    if (this.spawnTimer >= 1) {
      this.spawnTimer = 0;
      for (const c of this.coins.values()) {
        if (this.time < c.until) continue;
        this.coins.delete(c.id);
        this.events.push(['c-', c.id, 0]);
      }
      if (this.seas === 1 && [...this.ships.values()].some((s) => this.mayPass(s))) this.fillSea();
      const short = (list, target, sea) => [...list.values()].filter((o) => seaOf(o.x) === sea).length < target[sea];
      for (let sea = 0; sea < this.seas; sea++) {
        if (short(this.coins, COIN_TARGET, sea)) this.spawnCoin(undefined, undefined, undefined, undefined, sea);
        if (short(this.barrels, BARREL_TARGET, sea)) this.spawnBarrel(sea);
        if (short(this.bottles, BOTTLE_TARGET, sea)) this.spawnBottle(sea);
      }
    }
    if ((this.refitTimer += dt) >= NAVY_REFIT) {
      this.refitTimer = 0;
      this.refitNavy();
    }
    for (let i = this.npcRespawns.length - 1; i >= 0; i--) {
      if (this.time >= this.npcRespawns[i].at) {
        this.spawnNpc(this.npcRespawns[i].kind, this.npcRespawns[i].sea);
        this.npcRespawns.splice(i, 1);
      }
    }
  }

  // ---------- NPC-styring ----------

  think(s) {
    const ai = s.ai;
    if (this.time > ai.leaveAt) {
      this.leave(s.id);
      return;
    }
    const inp = s.input;
    inp.fl = inp.fr = inp.ff = inp.fb = false;
    // Står skipet på grunn, rygger det seg løs og svinger unna før det seiler videre.
    if (s.aground) ai.back = this.time + 3;
    if (this.time < ai.back) {
      inp.th = s.aground < 0 ? 1 : -1;
      inp.tu = 1;
      return;
    }
    let th = 0.55;
    let desired;
    const angry = this.time < ai.aggroUntil;

    if (ai.moored || ai.yielded) {
      inp.th = inp.tu = 0;
      return;
    }

    let target = null;
    if (ai.mate) {
      let best = FOE_SIGHT;
      for (const id of this.ships.get(ai.prey)?.foes || []) {
        const o = this.ships.get(id);
        const d = o && !o.ai.friend ? Math.hypot(o.x - s.x, o.z - s.z) : Infinity;
        if (d < best) [best, target] = [d, o];
      }
    } else if (s.kind === 'n' || s.kind === 'g' || (s.kind === 'b' && !ai.friend)) {
      let best = Infinity;
      for (const o of this.ships.values()) {
        if (o.kind !== 'p' || o.dead) continue;
        const d = Math.hypot(o.x - s.x, o.z - s.z);
        // Marinen jakter bare dem som har stjerner, og flere stjerner når lengre. De andre går etter den som
        // skjøt på dem, og fiendene i historien etter spilleren sin.
        const hostile = s.kind !== 'n' && angry && o.id === ai.aggro;
        let sight = 0;
        if (s.kind === 'n') sight = NAVY_REACH[this.stars(o)] * o.st.sight;
        else if (o.id === ai.prey) sight = ai.chase || FOE_SIGHT;
        if (d >= (hostile ? Math.max(HELP_RANGE, sight) : sight) || this.blind(s, o)) continue;
        if (d * (hostile ? 0.5 : 1) < best) {
          best = d * (hostile ? 0.5 : 1);
          target = o;
        }
      }
      // Angriperne går etter det nærmeste av spilleren og skipet hen passer på.
      const mark = this.ships.get(ai.mark);
      if (mark && Math.hypot(mark.x - s.x, mark.z - s.z) < best) target = mark;
    }

    ai.target = target?.id || 0;

    if (target) {
      // Marinen holder også fart og rekkevidde på nivå med den den slåss mot.
      const fit = s.kind === 'n' ? this.fitFor(target, s) : s.st;
      const range = Math.min(cannonRange(s.st), cannonRange(fit));
      // Sikt der målet er når kulene kommer fram, ikke der det er nå.
      const d0 = Math.hypot(target.x - s.x, target.z - s.z);
      const lead = Math.min(d0, range) / s.st.ballSpeed;
      const dx = target.x + Math.sin(target.rot) * target.speed * lead - s.x;
      const dz = target.z + Math.cos(target.rot) * target.speed * lead - s.z;
      const d = Math.hypot(dx, dz);
      const bearing = Math.atan2(dx, dz);
      const rel = wrap(bearing - s.rot); // positiv = målet ligger til babord
      // Hardt skadd trekker skipet seg ut av kampen for å reparere, og kommer tilbake etterpå.
      // Gulltransporten er for treg til å rømme og slåss til den synker.
      if (s.kind === 'n' && s.hp < s.st.maxHp * 0.3) ai.flee = true;
      else if (s.hp > s.st.maxHp * 0.65) ai.flee = false;
      th = 1;
      if (ai.flee) {
        desired = bearing + Math.PI;
      } else if (d > range * 0.9) {
        desired = bearing;
      } else {
        // Legg bredsiden til og hold avstand. Rekker marinens kanoner lenger enn piratens, blir den
        // liggende utenfor piratens rekkevidde. Ellers går den tett innpå, der den treffer best.
        const reach = cannonRange(target.st);
        const keep = range > reach + 12 ? (reach + range) / 2 : range * 0.55;
        // Positiv = for nær, sving unna. Gulltransporten er for treg til slikt: den legger siden rett til
        // og svinger akkurat så mye at målet blir liggende midt i bredsiden.
        const out = s.kind === 'g' ? -s.speed / d / s.st.turn / 2.5 : clamp((keep - d) / keep, -0.5, 0.7) * 1.2;
        desired = bearing - (rel >= 0 ? 1 : -1) * (Math.PI / 2 + out);
        th = 0.7;
      }
      if (d < range * 1.02) {
        const aim = clamp(5 / d, 0.06, 0.25); // smalere skuddfelt jo lenger unna målet er
        if (Math.abs(rel - Math.PI / 2) < aim) inp.fl = true;
        if (Math.abs(rel + Math.PI / 2) < aim) inp.fr = true;
        if (Math.abs(rel) < aim) inp.ff = true;
        if (Math.abs(rel) > Math.PI - aim) inp.fb = true;
      }
      // Mot en tung og treg skute holder marinen igjen like mye, så den kan seiles fra.
      const heavy = s.kind === 'n' ? Math.min(1, SHIPS[target.lv[SHIP]].speed || 1) : 1;
      th *= Math.min(1, (fit.maxSpeed * heavy) / s.st.maxSpeed);
    } else if (this.time < ai.lost?.until) {
      desired = Math.atan2(ai.lost.x - s.x, ai.lost.z - s.z);
      th = 0.7;
    } else if (s.kind === 'n') {
      ai.flee = false;
      // Uten noen å jakte på eskorterer marinen et handelsskip som ingen andre passer på.
      let ward = this.ships.get(ai.escort);
      if (!ward || ward.dead) {
        const taken = new Set();
        for (const o of this.ships.values()) if (o.kind === 'n' && o !== s) taken.add(o.ai.escort);
        ward = null;
        let best = Infinity;
        for (const o of this.ships.values()) {
          const d = Math.hypot(o.x - s.x, o.z - s.z);
          if (o.kind === 'm' && o.sea === s.sea && !taken.has(o.id) && d < best) [best, ward] = [d, o];
        }
        ai.escort = ward ? ward.id : 0;
      }
      if (ward) {
        const d = Math.hypot(ward.x - s.x, ward.z - s.z);
        // Seil ved siden av: ta igjen når avstanden er stor, følg kursen når den er liten.
        desired = d > 40 ? Math.atan2(ward.x - s.x, ward.z - s.z) : ward.rot;
        th = d > 90 ? 1 : d > 40 ? 0.7 : 0.45;
      } else {
        if (Math.hypot(ai.wx - s.x, ai.wz - s.z) < 35 || this.time > ai.until) this.newWaypoint(s);
        desired = Math.atan2(ai.wx - s.x, ai.wz - s.z);
      }
    } else if (ai.mate) {
      // Uten noen å skyte på følger venner spilleren, hver på sin plass bak skuta.
      const lead = this.ships.get(ai.prey);
      const a = lead ? lead.rot + Math.PI + (ai.mate - 2) * 0.7 : 0;
      const d = lead ? Math.hypot(lead.x + Math.sin(a) * 45 - s.x, lead.z + Math.cos(a) * 45 - s.z) : 0;
      desired = d > 25 ? Math.atan2(lead.x + Math.sin(a) * 45 - s.x, lead.z + Math.cos(a) * 45 - s.z) : lead ? lead.rot : s.rot;
      th = d > 80 ? 1 : d > 25 ? 0.7 : lead ? clamp(lead.speed / s.st.maxSpeed, 0, 1) : 0.5;
    } else if (ai.race !== undefined) {
      desired = Math.atan2(ai.goal.x - s.x, ai.goal.z - s.z);
      const boss = this.ships.get(ai.prey);
      th = ai.race && boss ? Math.min(1, (RACE_PACE * boss.st.maxSpeed) / s.st.maxSpeed) : 0;
    } else if (ai.goal) {
      const boss = this.ships.get(ai.prey);
      desired = Math.atan2(ai.goal.x - s.x, ai.goal.z - s.z);
      th = boss && !boss.dead && Math.hypot(boss.x - s.x, boss.z - s.z) < WARD_WAIT ? 0.5 : 0;
    } else {
      if (Math.hypot(ai.wx - s.x, ai.wz - s.z) < 35 || this.time > ai.until) this.newWaypoint(s);
      desired = Math.atan2(ai.wx - s.x, ai.wz - s.z);
      if (this.time - s.lastHit < 12) {
        // Handelsskip under angrep flykter mot nærmeste marineskip, eller rett vekk fra angriperen.
        th = s.def?.flee || 1;
        let guard = null;
        let best = HELP_RANGE;
        for (const o of this.ships.values()) {
          const d = Math.hypot(o.x - s.x, o.z - s.z);
          if (o.kind === 'n' && !o.dead && d < best) [best, guard] = [d, o];
        }
        const foe = this.ships.get(ai.aggro);
        if (guard) desired = Math.atan2(guard.x - s.x, guard.z - s.z);
        else if (foe) desired = Math.atan2(s.x - foe.x, s.z - foe.z);
      }
    }

    // Styr unna øyer og skjær som ligger i kursen.
    const ahead = [];
    for (const o of this.islands) {
      if (Math.hypot(o.x - s.x, o.z - s.z) > islandBlockRadius(o) + 140) continue;
      ahead.push([o, islandBlockRadius(o) + 16, 60], ...o.rocks.map((k) => [k, k.r + 9, 35]));
    }
    for (const [o, clear, look] of ahead) {
      const dx = o.x - s.x;
      const dz = o.z - s.z;
      const d = Math.hypot(dx, dz);
      if (d > clear + look) continue;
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
