// Delt mellom server (Durable Object) og klient: konstanter, oppgraderinger og verdensgenerering.

export const WORLD = 600; // halv bredde på kartet
export const GRAVITY = 30;
export const BALL_VY = 10; // startfart oppover for kanonkuler
export const CANNON_Y = 2.3; // høyde kanonene skyter fra
export const SHIP_HALF_LEN = 6.5;
export const MAX_PLAYERS = 24;

// Rekkefølgen her er også rekkefølgen i nivå-arrayet (lv) og hurtigtastene 1–6.
export const UPGRADES = [
  { key: 'hull', name: 'Skrog', desc: 'Tåler mer, rammer hardere', costs: [60, 140, 280, 500, 850] },
  { key: 'sails', name: 'Seil', desc: 'Raskere og kvikkere', costs: [50, 120, 240, 420, 700] },
  { key: 'cannons', name: 'Kanoner', desc: 'Flere, pluss jaktkanoner', costs: [100, 250, 500, 900] },
  { key: 'power', name: 'Kaliber', desc: 'Mer skade per kule', costs: [70, 160, 320, 560, 900] },
  { key: 'reload', name: 'Mannskap', desc: 'Raskere lading', costs: [60, 140, 280, 480, 800] },
  { key: 'range', name: 'Krutt', desc: 'Lengre rekkevidde', costs: [40, 100, 200, 360, 600] },
];

export function shipStats(lv) {
  return {
    maxHp: 100 + 40 * lv[0],
    maxSpeed: 16 + 2.4 * lv[1],
    turn: 0.85 + 0.07 * lv[1],
    cannons: 2 + lv[2],
    bow: lv[2] >= 4 ? 2 : lv[2] >= 2 ? 1 : 0, // jaktkanoner forover
    stern: lv[2] >= 4 ? 1 : 0, // og akterut
    ram: 1 + 0.3 * lv[0], // hvor hardt baugen rammer, og hvor godt den tåler støtet
    damage: 10 + 4 * lv[3],
    reload: 2.6 * Math.pow(0.85, lv[4]),
    ballSpeed: 60 + 8 * lv[5],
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
