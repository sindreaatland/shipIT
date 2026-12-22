// Delt mellom server (Durable Object) og klient: konstanter, oppgraderinger og verdensgenerering.

export const WORLD = 600; // halv bredde på kartet
export const GRAVITY = 30;
export const BALL_VY = 10; // startfart oppover for kanonkuler
export const CANNON_Y = 2.3; // høyde kanonene skyter fra
export const SHIP_HALF_LEN = 6.5;
export const MAX_PLAYERS = 24;

// Rekkefølgen her er også rekkefølgen i nivå-arrayet (lv) og hurtigtastene i verftet. Nye oppgraderinger
// legges til sist, så lagrede skip fra før fortsatt stemmer.
export const UPGRADES = [
  { key: 'hull', name: 'Skrog', desc: 'Tåler mer, større rambukk', costs: [60, 140, 280, 500, 850] },
  { key: 'sails', name: 'Seil', desc: 'Raskere og kvikkere', costs: [50, 120, 240, 420, 700] },
  { key: 'cannons', name: 'Kanoner', desc: 'Flere kanoner per side', costs: [100, 250, 500, 900] },
  { key: 'power', name: 'Kaliber', desc: 'Mer skade per kule', costs: [70, 160, 320, 560, 900] },
  { key: 'reload', name: 'Mannskap', desc: 'Raskere lading', costs: [60, 140, 280, 480, 800] },
  { key: 'range', name: 'Krutt', desc: 'Lengre rekkevidde', costs: [40, 100, 200, 360, 600] },
  { key: 'repair', name: 'Tømmermann', desc: 'Reparerer skroget raskere', costs: [50, 120, 240, 420, 700] },
  // Forråd (`stock`): nivået er hvor mange man har om bord. De kjøpes én og én og brukes opp.
  { key: 'kegs', name: 'Krutttønne', desc: 'Mine du slipper bak skipet', costs: [40, 40, 40, 40, 40], stock: true },
  { key: 'oil', name: 'Brennende olje', desc: 'Flammer i kjølvannet ditt', costs: [200], stock: true },
  { key: 'ship', name: 'Større skute', desc: 'Bedre, men starter på null', costs: [1000, 2500] },
];
export const UPGRADE_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'B'];
export const KEGS = UPGRADES.findIndex((up) => up.key === 'kegs');
export const OIL = UPGRADES.findIndex((up) => up.key === 'oil');

// Skipsklassen er den siste «oppgraderingen». En ny skute begynner med alle oppgraderinger på null, men
// er fra første stund litt bedre enn den forrige var fullt oppgradert, og kan oppgraderes ett nivå høyere.
export const SHIP = UPGRADES.length - 1;
export const SHIP_CLASSES = ['Korvett', 'Fregatt', 'Galeon'];
export const OIL_TIME = 5; // sekunder oljen renner ut, og sekunder hver flekk brenner
export const MAX_GUNS_PER_DECK = 6;
// Så mange nivåer er klassen verdt i seg selv: ett mer enn den forrige klassen kunne kjøpe.
export const CLASS_START = [0, 4, 9];
export const CLASS_GUNS = [2, 5, 8]; // kanoner per side før noen er kjøpt

// Høyeste nivå skipet kan ha av oppgradering i med den klassen det har nå.
export function levelCap(lv, i) {
  const max = UPGRADES[i].costs.length;
  return i === SHIP || UPGRADES[i].stock ? max : Math.max(0, max - (SHIP_CLASSES.length - 1) + (lv[SHIP] || 0));
}

// Nivåene etter kjøpet av en større skute: alt nullstilles, bare forrådet om bord blir med over.
export function nextShip(lv) {
  return UPGRADES.map((up, i) => (i === SHIP ? (lv[i] || 0) + 1 : up.stock ? lv[i] || 0 : 0));
}

export function shipStats(levels) {
  const lv = UPGRADES.map((_, i) => levels[i] || 0);
  const cls = Math.min(lv[SHIP], SHIP_CLASSES.length - 1);
  const e = (i) => lv[i] + CLASS_START[cls]; // nivået medregnet det skuta er verdt i seg selv
  const cannons = CLASS_GUNS[cls] + lv[2];
  // Det aller siste skrognivået gir en lang, forgylt rambukk som rammer mye hardere.
  const gilded = lv[0] >= UPGRADES[0].costs.length;
  return {
    cls,
    size: 1 + 0.15 * cls, // modellen og skroget i kollisjoner skaleres med klassen
    maxHp: 100 + 25 * e(0),
    maxSpeed: 16 + 0.9 * e(1),
    turn: (0.85 + 0.028 * e(1)) * (1 - 0.05 * cls),
    cannons,
    bow: cannons >= 7 ? 2 : cannons >= 4 ? 1 : 0, // jaktkanoner forover
    stern: cannons >= 7 ? 1 : 0, // og akterut
    ram: 1 + 0.12 * e(0) + (gilded ? 0.8 : 0), // hvor hardt baugen rammer, og hvor godt den tåler støtet
    ramLv: e(0), // hvor stor rambukken er
    gilded,
    damage: Math.round(10 + 1.3 * e(3)),
    reload: 2.6 * Math.pow(0.945, e(4)),
    ballSpeed: 60 + 2.9 * e(5),
    regenDelay: 6 - 0.28 * e(6), // sekunder uten treff før skroget begynner å repareres
    regen: 5 + 1.07 * e(6), // skrog per sekund
  };
}

// Hvor langt en kule flyr før den treffer vannet.
export function cannonRange(st) {
  const t = (BALL_VY + Math.sqrt(BALL_VY * BALL_VY + 2 * GRAVITY * CANNON_Y)) / GRAVITY;
  return st.ballSpeed * t;
}

// Vinden blåser mot retningen `wind` (samme vinkelmål som skipets kurs). Medvind gir 125 % fart,
// motvind 55 %, og sidevind omtrent normal fart.
export function windFactor(rot, wind) {
  return 0.9 + 0.35 * Math.cos(rot - wind);
}

// Kanonenes plassering langs skroget (lokal z), likt på server og klient.
export function cannonOffset(i, n) {
  return (i - (n - 1) / 2) * 1.9 - 0.2;
}

// De første kanonene på hver side står på øverste dekk. Er det flere, står resten på dekket under.
export function gunOffset(i, n) {
  const upper = Math.min(n, MAX_GUNS_PER_DECK);
  return i < upper ? cannonOffset(i, upper) : cannonOffset(i - upper, n - upper);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Øyene er deterministiske, så server og klient er alltid enige uten å sende dem over nettet.
export function makeIslands() {
  const rnd = mulberry32(1337);
  const islands = [];
  let guard = 0;
  while (islands.length < 13 && guard++ < 2000) {
    const r = 26 + rnd() * 40;
    const x = (rnd() * 2 - 1) * (WORLD - 110);
    const z = (rnd() * 2 - 1) * (WORLD - 110);
    if (islands.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r + 90)) {
      islands.push({ x, z, r, seed: Math.floor(rnd() * 1e9) });
    }
  }
  return islands;
}

// Radius der skip stopper mot en øy (strandlinjen ligger litt innenfor r).
export const islandBlockRadius = (isl) => isl.r * 0.9;

export const PLAYER_COLORS = [
  0xd8362f, 0x2f7fd8, 0xe8a81c, 0x35a85a, 0x9b4fd6, 0xe8672a, 0x24b5b5, 0xd64f9b,
];
