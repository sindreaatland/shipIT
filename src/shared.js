// Delt mellom server (Durable Object) og klient: konstanter, oppgraderinger og verdensgenerering.

export const WORLD = 900; // halv bredde på det første havet, og hele høyden på begge
// Det andre havet, The Other Half, ligger øst for det første. Det åpner for hver spiller når hen er ferdig med bok én.
export const FAR = 2100; // østkanten av det
export const seaOf = (x) => (x > WORLD ? 1 : 0);
export const SEAS = [[-WORLD, WORLD], [WORLD, FAR]]; // vest- og østkanten av hvert hav
export const inSea = (x, z, sea, margin) => x > SEAS[sea][0] + margin && x < SEAS[sea][1] - margin && Math.abs(z) < WORLD - margin;
export const GRAVITY = 30;
export const BALL_VY = 10; // startfart oppover for kanonkuler
export const CANNON_Y = 2.3; // høyde kanonene skyter fra
export const SHIP_HALF_LEN = 6.5;
export const MAX_PLAYERS = 24;
// Sesongen framgangen lagres under. Økes tallet, begynner alle på nytt, både på serveren og alene i nettleseren.
// Lagringene fra tidligere sesonger blir liggende urørt, så de kan hentes fram igjen.
export const SEASON = 2;

// Materialene de to øverste nivåene krever, i tillegg til gull. De flyter opp etter skip man senker, og ligger ved
// skattene. `from` er hvor man finner dem.
export const MATERIALS = [
  { key: 'steel', name: 'navy steel', from: 'Sink navy ships for steel', color: 0xa9bacb },
  { key: 'silk', name: 'silk', from: 'Sink merchant ships for silk', color: 0xe06aa5 },
  { key: 'oak', name: 'black oak', from: 'Black oak lies with the treasures and in The Narrows', color: 0x4a3550 },
];
export const [STEEL, SILK, OAK] = [0, 1, 2];

// Rekkefølgen her er også rekkefølgen i nivå-arrayet (lv) og hurtigtastene i verftet. Nye oppgraderinger
// legges til sist, så lagrede skip fra før fortsatt stemmer.
export const UPGRADES = [
  { key: 'hull', name: 'Hull', desc: 'Tougher, with a bigger ram', costs: [60, 140, 280, 500, 850], mat: OAK },
  { key: 'sails', name: 'Sails', desc: 'Faster and nimbler', costs: [50, 120, 240, 420, 700], mat: SILK },
  { key: 'cannons', name: 'Cannons', desc: 'More cannons per side', costs: [100, 250, 500, 900], mat: STEEL },
  { key: 'power', name: 'Calibre', desc: 'More damage per ball', costs: [70, 160, 320, 560, 900], mat: STEEL },
  { key: 'reload', name: 'Gun drill', desc: 'Faster reloading', costs: [60, 140, 280, 480, 800], mat: SILK },
  { key: 'range', name: 'Powder', desc: 'Longer range', costs: [40, 100, 200, 360, 600], mat: STEEL },
  { key: 'repair', name: 'Repairs', desc: 'Mends the hull faster', costs: [50, 120, 240, 420, 700], mat: OAK },
  // Forråd (`stock`): nivået er hvor mange man har om bord. De kjøpes én og én og brukes opp.
  { key: 'kegs', name: 'Powder keg', desc: 'A mine dropped astern', costs: [40, 40, 40, 40, 40], stock: true },
  { key: 'oil', name: 'Burning oil', desc: 'Flames in your wake', costs: [200], stock: true },
  { key: 'ship', costs: [] }, // ikke et nivå, men nummeret i SHIPS på skuta man seiler
];
export const KEGS = UPGRADES.findIndex((up) => up.key === 'kegs');
export const OIL = UPGRADES.findIndex((up) => up.key === 'oil');

// Kanontypene. `dmg`, `reload` og `range` er ganget med det skuta ellers har, så oppgraderingene gjelder alle typer.
// Bredsiden har én type om gangen, mens jaktkanonene alltid er vanlige. Kjøpte kanoner kan byttes fritt.
export const GUNS = [
  { key: 'sea', name: 'Sea cannon', desc: 'Honest and dependable', cost: 0, dmg: 1, reload: 1, range: 1 },
  { key: 'culverin', name: 'Culverin', desc: 'Long range, lighter hits', cost: 900, dmg: 0.7, reload: 1.15, range: 1.5 },
  { key: 'carronade', name: 'Carronade', desc: 'Brutal, but only up close', cost: 900, dmg: 1.6, reload: 1.2, range: 0.6 },
  { key: 'swivel', name: 'Swivel guns', desc: 'Small, and never quiet', cost: 600, dmg: 0.36, reload: 0.4, range: 0.7 },
  // Mortere skyter i høy bue over øyer og skip, og treffer et område. Hver tar plassen til to kanoner.
  { key: 'mortar', name: 'Mortars', desc: 'Hold fire to aim the ring', cost: 2200, dmg: 2.4, reload: 2, range: 1.7, lob: true },
];
// Seiltypene. `speed` og `turn` er ganget med det skuta ellers har. `upwind` er hvor mye av tapet mot vinden
// seilene tar igjen, `tear` hvor lett kjettinger river dem, og `sight` hvor langt unna marinen ser dem.
export const SAILS = [
  { key: 'square', name: 'Square sails', desc: 'Good in most winds', cost: 0 },
  { key: 'racing', name: 'Racing sails', desc: 'Enormous. Top speed, lazy turns', cost: 800, speed: 1.14, turn: 0.82 },
  { key: 'lateen', name: 'Lateen sails', desc: 'Sharp turns, and strong against the wind', cost: 800, speed: 0.96, turn: 1.25, upwind: 0.5 },
  { key: 'storm', name: 'Storm sails', desc: 'Small and tough. Chain shot barely bites', cost: 700, speed: 0.95, turn: 1.05, tear: 0.3 },
  { key: 'black', name: 'Black sails', desc: 'The navy spots you at half the distance', cost: 1400, sight: 0.5 },
];

// Skrogtypene, på samme måte. `burn` er hvor mye skade ild gjør.
export const HULLS = [
  { key: 'oak', name: 'Oak planks', desc: 'What ships are made of', cost: 0 },
  { key: 'cedar', name: 'Light cedar', desc: 'Faster and nimbler, but fragile', cost: 700, hp: 0.8, speed: 1.08, turn: 1.1 },
  { key: 'copper', name: 'Copper bottom', desc: 'Slides better, and fire does half the damage', cost: 1000, hp: 1.05, speed: 1.04, burn: 0.5 },
  { key: 'iron', name: 'Iron plating', desc: 'Shrugs off cannonballs, but heavy', cost: 1400, hp: 1.3, speed: 0.93, turn: 0.93 },
];

// Delene man velger én type av. Skipet har den som er i bruk under `now` og de kjøpte under `own`.
export const PARTS = {
  gun: { list: GUNS, now: 'gun', own: 'guns' },
  rig: { list: SAILS, now: 'rig', own: 'rigs' },
  wood: { list: HULLS, now: 'wood', own: 'woods' },
};
// Mannskapet: spesialister man hyrer én gang. Skuta har `crew` køyer (se SHIPS), og de som sist ble satt i arbeid, er
// på vakt. Tallene er ganget med det skuta ellers har. `reach` er hvor langt unna man får tak i det som flyter, og
// `gold` hvor mye mer gull man får.
export const CREW = [
  { key: 'gunner', name: 'Gunner', desc: 'Every cannon reloads faster', cost: 500, reload: 0.88, color: 0xc23a3a },
  { key: 'carpenter', name: 'Carpenter', desc: 'Repairs start sooner and go faster', cost: 600, regen: 1.35, delay: 0.7, color: 0xeba352 },
  { key: 'navigator', name: 'Navigator', desc: 'Finds the wind. Always a little faster', cost: 700, speed: 1.07, color: 0x4aa3d4 },
  { key: 'lookout', name: 'Lookout', desc: 'Longer range, and gathers what floats further off', cost: 700, range: 1.1, reach: 1.75, color: 0x54993f },
  { key: 'master', name: 'Quartermaster', desc: 'A fifth more gold from everything', cost: 1500, gold: 1.2, color: 0xb06fd6 },
];
export const onDuty = (crew, ship) => crew.slice(-(SHIPS[ship] || SHIPS[0]).crew);

// Utstyret: kjøpes én gang, og skuta har like mange plasser til det som køyer til mannskapet. Det som sist ble rigget,
// er i bruk, akkurat som med mannskapet.
export const GEAR = [
  { key: 'harpoon', name: 'Harpoon', desc: 'Hooks a ship ahead and hauls her in', cost: 1200 },
  { key: 'smoke', name: 'Smoke pots', desc: 'Vanish. Enemies lose sight of you', cost: 600 },
  { key: 'hooks', name: 'Boarding hooks', desc: 'Steal gold from a slow ship beside you', cost: 1100 },
];
export const rigged = (gear, ship, key) => onDuty(gear, ship).some((k) => GEAR[k].key === key);

// Omtrentlig avstand mellom skrogene, målt fra midten av `a` til siden av `b`. `sa` og `sb` er tallene fra shipStats.
export function hullGap(a, sa, b, sb) {
  const [fx, fz, half] = [Math.sin(b.rot), Math.cos(b.rot), SHIP_HALF_LEN * sb.size];
  const along = Math.max(-half, Math.min(half, (a.x - b.x) * fx + (a.z - b.z) * fz));
  return Math.hypot(a.x - b.x - fx * along, a.z - b.z - fz * along) - 2.9 * (sa.size + sb.size);
}
// Når entrehakene over fra `a` til `b`? Målet må ligge tett ved og gå sakte, eller sitte fast i harpunen (`held`).
export const canBoard = (a, sa, b, sb, held) => hullGap(a, sa, b, sb) < 5 * (sa.size + sb.size) && (held || Math.abs(b.speed) < sb.maxSpeed * 0.5);

export const LOB_MIN = 30; // nærmere enn dette kan morterne ikke skyte
export const LOB_VY = 36;
export const LOB_TIME = (LOB_VY + Math.sqrt(LOB_VY * LOB_VY + 2 * GRAVITY * CANNON_Y)) / GRAVITY; // sekunder i lufta
export const LOB_BLAST = 8;

// Kuletypene. Vanlige kuler tar aldri slutt, resten kjøpes i pakker og brukes opp én per kanon. `hull` er
// skaden på skroget målt mot en vanlig kule. Resten er hva kula gjør i tillegg, målt mot hvor mye målet tåler.
export const AMMO = [
  { key: 'round', name: 'Round shot', short: 'Round', desc: 'Never runs out', hull: 1 },
  { key: 'chain', name: 'Chain shot', short: 'Chain', desc: 'Tears sails, slows them', cost: 100, pack: 50, hull: 0.35, sails: 1.6 },
  { key: 'fire', name: 'Fire shot', short: 'Fire', desc: 'Sets the ship on fire', cost: 150, pack: 50, hull: 0.5, burn: 0.9 },
  { key: 'grape', name: 'Grapeshot', short: 'Grape', desc: 'Slows reloading, short range', cost: 100, pack: 50, hull: 0.4, crew: 1.6, range: 0.6 },
  { key: 'shell', name: 'Explosive shell', short: 'Shell', desc: 'Hurts everything nearby', cost: 200, pack: 40, hull: 1.3, blast: 7 },
];
export const MAX_AMMO = 300; // av hver type
export const MAX_TORN = 0.85; // så ødelagte kan seilene bli

// Kanoner, seil, skrog, mannskap, utstyr, materialer og kuler fra en lagring. Verdiene vaskes, og skip lagret før typene fantes får de vanlige.
export function savedArms(saved) {
  const parts = {};
  for (const { list, now, own } of Object.values(PARTS)) {
    parts[own] = list.map((o, i) => i === 0 || !!(Array.isArray(saved?.[own]) && saved[own].includes(o.key)));
    const k = Math.max(0, list.findIndex((o) => o.key === saved?.[now]));
    parts[now] = parts[own][k] ? k : 0;
  }
  const known = (list, had) => [...new Set((Array.isArray(had) ? had : []).map((key) => list.findIndex((o) => o.key === key)))].filter((k) => k >= 0);
  const [crew, gear] = [known(CREW, saved?.crew), known(GEAR, saved?.gear)];
  const mats = MATERIALS.map((o) => Math.max(0, Math.floor(Number(saved?.mats?.[o.key]) || 0)));
  const ammo = AMMO.map((a, i) => (i ? Math.min(MAX_AMMO, Math.max(0, Math.floor(Number(saved?.ammo?.[a.key]) || 0))) : 0));
  const load = Math.max(0, AMMO.findIndex((a) => a.key === saved?.load));
  return { ...parts, crew, gear, mats, ammo, load: ammo[load] ? load : 0 };
}

// Det som huskes om et skip mellom øktene. Nivåene lagres med nøkkelen til hver oppgradering, så lista kan
// endres uten at lagrede skip får nivåene sine på feil plass. Oppgraderinger som ikke finnes lenger, faller bort.
// `pals` er de hemmelige nøklene til spillerne skipet vil være alliert med, og skal aldri sendes til klienten.
export const saveOf = (ship) => ({
  keys: UPGRADES.map((up) => up.key), lv: ship.lv, gold: ship.gold, score: ship.score, story: ship.story,
  pals: [...ship.pals].filter((uid) => uid[0] !== '#'),
  ...Object.fromEntries(Object.values(PARTS).flatMap(({ list, now, own }) => [[own, list.filter((_, i) => i && ship[own][i]).map((o) => o.key)], [now, list[ship[now]].key]])),
  fleet: Object.fromEntries(SHIPS.map(({ key }, k) => [key, k === ship.lv[SHIP] ? ship.lv : ship.fleet[k]]).filter(([, lv]) => lv)),
  paid: Object.fromEntries(SHIPS.map(({ key }, k) => [key, ship.paid[k]]).filter(([, sum]) => sum)),
  crew: ship.crew.map((k) => CREW[k].key), gear: ship.gear.map((k) => GEAR[k].key), mats: Object.fromEntries(MATERIALS.map((o, i) => [o.key, ship.mats[i]])),
  ammo: Object.fromEntries(AMMO.map((a, i) => [a.key, ship.ammo[i]]).filter(([, n]) => n)), load: AMMO[ship.load].key,
});
export const savedLevels = (keys, lv) => UPGRADES.map((up) => lv[keys.indexOf(up.key)] || 0);

// Skutene. Den siste plassen i nivåene er nummeret på den man seiler. Hver skute har sine egne oppgraderinger,
// som begynner på null, og de man har kjøpt, kan byttes fritt i verftet.
// `was` er prisen før skutene ble dyrere, og `cls` er klassen: hver klasse starter
// litt over der den forrige slutter, og kan oppgraderes ett nivå høyere. `hp`, `speed` og `turn` er ganget med det
// klassen gir, `guns` er kanoner per side før noen er kjøpt, `crew` køyene til mannskapet og plassene til utstyret, og `lob` ladetiden for mortere. Nye skuter legges
// til sist, og de tre første er én fra hver klasse i rekkefølge, for det regner marinen med.
export const SHIP = UPGRADES.length - 1;
export const SHIPS = [
  { key: 'corvette', name: 'Corvette', desc: 'Where everyone starts. A little of everything', cost: 0, cls: 0, size: 1, guns: 2, crew: 1 },
  { key: 'frigate', name: 'Frigate', desc: 'Solid all-rounder with chase guns', cost: 5000, was: 2500, cls: 1, size: 1.15, guns: 5, crew: 2 },
  { key: 'galleon', name: 'Galleon', desc: 'Two gun decks. Heavy, slow and frightening', cost: 45000, was: 9000, cls: 2, size: 1.3, guns: 8, crew: 3, hp: 1.2, speed: 0.85, turn: 0.75 },
  { key: 'cutter', name: 'Cutter', desc: 'Tiny and quick. Turns on a coin, few guns', cost: 3500, was: 1500, cls: 1, size: 0.9, guns: 3, crew: 1, hp: 0.65, speed: 1.15, turn: 1.4 },
  { key: 'ketch', name: 'Bomb ketch', desc: 'Slow, but mortars load twice as fast', cost: 6000, was: 2800, cls: 1, size: 1.1, guns: 4, crew: 2, hp: 0.95, speed: 0.85, turn: 0.85, lob: 0.5 },
  { key: 'clipper', name: 'Clipper', desc: 'The fastest thing afloat, even against the wind', cost: 22000, was: 7000, cls: 2, size: 1.25, guns: 5, crew: 2, hp: 0.65, speed: 1.12, turn: 1.1, upwind: 0.4 },
];
export const TOP_CLASS = 2;

// Salg i verftet: så stor del av gullet får man tilbake. Materialene er brukt opp.
export const SELL_BACK = 0.6;
export const sellPrice = (sum) => Math.floor(sum * SELL_BACK);
// Gullet som er lagt i en skute: det den kostet (`paid`) og oppgraderingene om bord.
export const shipWorth = (lv, paid) => UPGRADES.reduce((sum, up, i) => sum + (up.stock ? 0 : up.costs.slice(0, i === SHIP ? 0 : lv[i]).reduce((a, b) => a + b, 0)), paid);
// Hva spilleren betalte for hver skute. Skuter lagret før det ble husket, ble kjøpt til den gamle prisen (`was`).
export const savedPaid = (saved, fleet) => SHIPS.map(({ key, cost, was = 0 }, k) => (fleet[k] ? Math.min(cost, Math.max(0, Math.floor(Number(saved?.paid?.[key] ?? was) || 0))) : 0));
export const OIL_TIME = 5; // sekunder oljen renner ut, og sekunder hver flekk brenner
export const MAX_GUNS_PER_DECK = 6;
// Så mange nivåer er klassen verdt i seg selv: ett mer enn den forrige klassen kunne kjøpe.
export const CLASS_START = [0, 4, 9];

// Høyeste nivå skipet kan ha av oppgradering i med den klassen det har nå.
export function levelCap(lv, i) {
  const max = UPGRADES[i].costs.length;
  return i === SHIP || UPGRADES[i].stock ? max : Math.max(0, max - TOP_CLASS + SHIPS[lv[SHIP] || 0].cls);
}

// Så mye materiale det neste nivået av oppgradering i koster. Bare de to øverste nivåene krever noe.
export function matNeed(lv, i) {
  const { costs, mat } = UPGRADES[i];
  return mat === undefined ? 0 : [0, 4, 2][costs.length - lv[i]] || 0;
}

// Nivåene om bord i skute `k` for den som nå har `lv`. `had` er oppgraderingene den hadde sist, om den er kjøpt
// før. Bare forrådet blir med over.
export function changeShip(lv, k, had) {
  return UPGRADES.map((up, i) => (i === SHIP ? k : up.stock ? lv[i] || 0 : had?.[i] || 0));
}

// Skutene i en lagring: nivåene for hver som er kjøpt, ellers null. Skip lagret før man kunne eie flere, har dem
// opp til og med den man seilte.
export function savedFleet(saved, now) {
  const keys = Array.isArray(saved?.keys) ? saved.keys : UPGRADES.map((up) => up.key);
  return SHIPS.map(({ key }, k) => {
    const had = saved?.fleet?.[key];
    if (!Array.isArray(had)) return k === 0 || (!saved?.fleet && now <= TOP_CLASS && k < now) ? changeShip([], k) : null;
    const lv = changeShip([], k, savedLevels(keys, had));
    return lv.map((v, i) => (i === SHIP ? k : Math.min(levelCap(lv, i), Math.max(0, Math.floor(Number(v) || 0)))));
  });
}

// Gulltransporten («g») er en egen, enorm skute: treg, men med fem ganger så sterkt skrog som andre i klassen.
export function shipStats(levels, kind = 'p', gun = 0, rig = 0, wood = 0, crew = []) {
  const heavy = kind === 'g';
  const lv = UPGRADES.map((_, i) => levels[i] || 0);
  const ship = SHIPS[lv[SHIP]] || SHIPS[0];
  const cls = ship.cls;
  const build = heavy ? {} : ship;
  const e = (i) => lv[i] + CLASS_START[cls]; // nivået medregnet det skuta er verdt i seg selv
  const cannons = ship.guns + lv[2];
  // Det aller siste skrognivået gir en lang, forgylt rambukk som rammer mye hardere.
  const gilded = lv[0] >= UPGRADES[0].costs.length;
  const type = GUNS[gun];
  const sails = SAILS[rig];
  const hull = HULLS[wood];
  const duty = onDuty(crew, lv[SHIP]);
  const by = (key) => duty.reduce((v, k) => v * (CREW[k][key] || 1), 1); // det mannskapet på vakt ganger med
  // Jaktkanonene: vanlige kanoner, uansett hva som står i bredsiden.
  const chase = { damage: Math.round(10 + 1.3 * e(3)), reload: 2.6 * Math.pow(0.945, e(4)) * by('reload'), ballSpeed: (60 + 2.9 * e(5)) * by('range') };
  return {
    cls,
    size: heavy ? 1.6 : ship.size, // modellen og skroget i kollisjoner
    maxHp: Math.round((100 + 25 * e(0)) * (heavy ? 5 : 1) * (build.hp || 1) * (hull.hp || 1)),
    maxSpeed: (heavy ? 11 : 16 + 0.9 * e(1)) * (build.speed || 1) * (sails.speed || 1) * (hull.speed || 1) * by('speed'),
    turn: (heavy ? 0.45 : (0.85 + 0.028 * e(1)) * (1 - 0.05 * cls)) * (build.turn || 1) * (sails.turn || 1) * (hull.turn || 1),
    upwind: 1 - (1 - (sails.upwind || 0)) * (1 - (build.upwind || 0)),
    tear: sails.tear || 1,
    sight: sails.sight || 1,
    burn: hull.burn || 1,
    cannons,
    shots: type.lob ? Math.ceil(cannons / 2) : cannons, // kuler i en bredside
    lob: !!type.lob,
    chase,
    bow: cannons >= 7 ? 2 : cannons >= 4 ? 1 : 0, // jaktkanoner forover
    stern: cannons >= 7 ? 1 : 0, // og akterut
    ram: 1 + 0.12 * e(0) + (gilded ? 0.8 : 0), // hvor hardt baugen rammer, og hvor godt den tåler støtet
    ramLv: e(0), // hvor stor rambukken er
    gilded,
    damage: chase.damage * type.dmg,
    reload: chase.reload * type.reload * (type.lob ? build.lob || 1 : 1),
    ballSpeed: chase.ballSpeed * type.range,
    regenDelay: (6 - 0.28 * e(6)) * by('delay'), // sekunder uten treff før skroget begynner å repareres
    regen: (5 + 1.07 * e(6)) * by('regen'), // skrog per sekund
    reach: 8 * by('reach'), // så langt unna får man tak i det som flyter
    gold: by('gold'),
  };
}

// Hvor langt en kule av typen `ammo` flyr før den treffer vannet. For mortere er det så langt de kan sikte.
export function cannonRange(st, ammo = 0) {
  const t = (BALL_VY + Math.sqrt(BALL_VY * BALL_VY + 2 * GRAVITY * CANNON_Y)) / GRAVITY;
  return st.ballSpeed * t * (AMMO[ammo].range || 1);
}

// Vinden blåser mot retningen `wind` (samme vinkelmål som skipets kurs). Farten avhenger av vinkelen mellom
// dem: rett mot vinden nesten stopper skipet, men 45 grader på den (bidevind) går det aller fortest. Skal
// man mot vinden, må man altså krysse fram og tilbake. `upwind` er andelen av tapet seilene tar igjen.
const POLAR = [[0, 1.1], [45, 1.18], [90, 1.12], [135, 1.3], [160, 0.7], [180, 0.45]]; // [grader fra medvind, fart]
export function windFactor(rot, wind, upwind = 0) {
  const a = (Math.acos(Math.max(-1, Math.min(1, Math.cos(rot - wind)))) * 180) / Math.PI;
  let i = 1;
  while (i < POLAR.length - 1 && a > POLAR[i][0]) i++;
  const [[a0, f0], [a1, f1]] = [POLAR[i - 1], POLAR[i]];
  const k = (a - a0) / (a1 - a0);
  const f = f0 + (f1 - f0) * k * k * (3 - 2 * k);
  return f + upwind * Math.max(0, 1 - f);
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

// Øyene: navn, største radius, form og landskap. Den største står først og har landsbyen på startskjermen.
const ISLANDS = [
  ['Pillar Bay', 74, 'bay', 'spruce'],
  ['Skeleton Island', 66, 'claw', 'volcano'],
  ['Lighthouse Isle', 64, 'long', 'autumn'],
  ['Parrot Islet', 56, 'bay', 'palm'],
  ['Spruce Islet', 56, 'twin', 'spruce'],
  ['Storm Rock', 50, 'claw', 'mesa'],
  ['Cinnamon Islet', 48, 'star', 'autumn'],
  ['Rum Cove', 44, 'star', 'palm'],
  ['Foggy Point', 44, 'long', 'mesa'],
  ['Anchor Isle', 38, 'twin', 'spruce'],
  ['Black Stack', 28, 'round', 'mesa'],
  ['Crab Island', 32, 'star', 'sand'],
  ['Gull Skerry', 26, 'long', 'sand'],
  ['Whalebone Isle', 60, 'claw', 'autumn'],
  ['Pearl Cove', 54, 'bay', 'palm'],
  ['Grave Islet', 48, 'twin', 'mesa'],
  ['Sugarloaf', 46, 'round', 'volcano'],
  ['Copper Point', 44, 'long', 'spruce'],
  ['Lantern Isle', 40, 'star', 'palm'],
  ['Wolf Skerry', 34, 'claw', 'spruce'],
  ['Sunny Cove', 32, 'bay', 'sand'],
  ['Smuggler’s Hole', 28, 'claw', 'mesa'],
];

// Øyene i The Other Half.
const FAR_ISLANDS = [
  ['Iron Harbour', 116, 'claw', 'volcano'],
  ['Gallows Bay', 98, 'bay', 'mesa'],
  ['Twice-Drowned Isle', 84, 'twin', 'autumn'],
  ['Bone Orchard', 76, 'star', 'spruce'],
  ['Ember Cay', 68, 'round', 'volcano'],
  ['Half Moon Key', 62, 'bay', 'palm'],
  ['Widow’s Tooth', 56, 'claw', 'mesa'],
  ['Saltgrave', 52, 'long', 'sand'],
  ['Last Candle', 46, 'star', 'autumn'],
  ['Old Nobody', 42, 'twin', 'mesa'],
  ['Ledger Rock', 36, 'long', 'spruce'],
  ['Compass End', 32, 'round', 'sand'],
];

// De store øyene har faste plasser, der det er god plass mellom de andre.
const BIG_ISLANDS = [
  { name: 'Thunder Crown', x: -680, z: 660, r: 104, shape: 'claw', land: 'volcano', seed: 5101 },
  { name: 'Merrow Land', x: 620, z: 480, r: 108, shape: 'bay', land: 'palm', seed: 5202 },
];

// The Narrows: en stor øy delt i to av en smal, buktende kanal. Kysten er én avstand per retning, så hver
// halvdel er en øy for seg. Kanalen går langs z, med midten i `narrowsMid(z)` (lokale koordinater).
export const NARROWS = { x: 600, z: -200, r: 150, width: 46 };
const HALF_AT = 72; // så langt fra kanalen ligger midten av hver halvdel
const narrowsMid = (z) => 9 * Math.sin(z / 38);
const halves = new Map();
function halfTable(side) {
  let table = halves.get(side);
  if (table) return table;
  table = Array.from({ length: COAST_N }, (_, i) => {
    const a = (i / COAST_N) * Math.PI * 2;
    for (let d = 1; ; d += 0.25) {
      const x = side * HALF_AT + Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const u = Math.atan2(z, x);
      const rim = NARROWS.r * (0.95 + 0.035 * Math.sin(u * 5 + 1) + 0.015 * Math.sin(u * 11));
      if (Math.hypot(x, z) > rim || side * (x - narrowsMid(z)) < NARROWS.width / 2) return d;
    }
  });
  // Rund av hjørnene der kanalen munner ut.
  for (let n = 0; n < 2; n++) table = table.map((v, i) => (table.at(i - 1) + 2 * v + table[(i + 1) % COAST_N]) / 4);
  halves.set(side, table);
  return table;
}

function makeNarrows() {
  return [-1, 1].map((side) => {
    const name = side < 0 ? 'West Narrows' : 'East Narrows';
    const isl = { x: NARROWS.x + side * HALF_AT, z: NARROWS.z, r: Math.max(...halfTable(side)), seed: 5300 + side, name, side, land: 'mesa' };
    // Tollvokterne holder til på hver sin side av kanalen, og skattene ligger langs veggene.
    isl.posts = [-96, -34, 34, 96].map((z) => z + side * 14).map((z) => ({ x: isl.x - side * HALF_AT + narrowsMid(z) + side * (NARROWS.width / 2 + 8), z: isl.z + z }));
    isl.loot = (side < 0 ? [-78, 0, 78] : [-40, 40]).map((z) => ({ x: NARROWS.x + narrowsMid(z) + side * 14, z: NARROWS.z + z }));
    return isl;
  });
}

// Skjærene stikker opp av sjøen rundt øyene. I kanalen ligger de vekselvis på hver side av midten.
function makeRocks(isl, islands) {
  const rnd = mulberry32(isl.seed + 11);
  const rocks = [];
  const inNarrows = (x, z) => Math.abs(x - NARROWS.x) < NARROWS.width && Math.abs(z - NARROWS.z) < NARROWS.r + 45;
  for (let i = 0, want = 3 + Math.floor(isl.r / 14); i < 200 && rocks.length < want; i++) {
    const a = rnd() * Math.PI * 2;
    const d = coast(isl, a) + 12 + rnd() * 26;
    const k = { x: isl.x + Math.cos(a) * d, z: isl.z + Math.sin(a) * d, r: 1.8 + rnd() * 2.4 };
    if (!inSea(k.x, k.z, seaOf(isl.x), 20) || inNarrows(k.x, k.z)) continue;
    if (rocks.some((o) => Math.hypot(o.x - k.x, o.z - k.z) < 26) || islands.some((o) => shoreDist(o, k.x, k.z).d < 8 + k.r)) continue;
    rocks.push(k);
  }
  if (isl.side < 0) {
    [-122, -94, -62, -32, -4, 26, 56, 86, 116].forEach((z, i) => {
      const s = i % 2 ? 1 : -1;
      rocks.push({ x: NARROWS.x + narrowsMid(z) + s * (4 + rnd() * 3), z: NARROWS.z + z, r: 2.6 + rnd() * 1.4 });
      if (i % 2 === 0) rocks.push({ x: NARROWS.x + narrowsMid(z + 12) + s * 17, z: NARROWS.z + z + 12, r: 1.8 + rnd() });
    });
  }
  return rocks;
}

// Øyene er deterministiske, så server og klient er alltid enige uten å sende dem over nettet.
export function makeIslands() {
  const rnd = mulberry32(1337);
  const islands = [];
  for (const [name, r, shape, land] of ISLANDS) {
    for (let guard = 0; guard < 2000; guard++) {
      const x = (rnd() * 2 - 1) * (WORLD - 110);
      const z = (rnd() * 2 - 1) * (WORLD - 110);
      if (islands.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 90)) continue;
      islands.push({ x, z, r, seed: Math.floor(rnd() * 1e9), name, shape, land });
      break;
    }
  }
  islands.push(...BIG_ISLANDS.map((o) => ({ ...o })), ...makeNarrows());
  // Det andre havet har sin egen rekke med tall og ligger sist, så øyene i det første blir liggende der de er.
  const far = mulberry32(3546);
  for (const [name, r, shape, land] of FAR_ISLANDS) {
    for (let guard = 0; guard < 5000; guard++) {
      const [x, z] = [WORLD + far() * (FAR - WORLD), (far() * 2 - 1) * WORLD];
      if (!inSea(x, z, 1, r + 50) || islands.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 110)) continue;
      islands.push({ x, z, r, seed: Math.floor(far() * 1e9), name, shape, land });
      break;
    }
  }
  for (const isl of islands) isl.rocks = makeRocks(isl, islands);
  return islands;
}

// Battle: to lag stjeler skattekister fra hverandres havn. Rødt lag holder til i vest og blått i øst.
export const BATTLE = {
  time: 15 * 60, // sekunder en runde varer
  extra: 3 * 60, // så lenge ventes det på neste kiste når det står likt
  chests: 5, // i hver havn, og så mange som skal til for å vinne
  load: 4, // sekunder skuta må ligge stille for å få kista om bord
  drag: 0.8, // farten med kiste om bord
  adrift: 45, // sekunder en kiste flyter før den driver hjem igjen
  gold: 6 * 60, // da legger gulltransporten ut
};
// Koden til rommet i en adresse som ender på ?battle=koden, eller null når den ikke gjelder en Battle.
export const battleCode = (search) => /^[a-z0-9]{4,12}$/.exec(new URLSearchParams(search).get('battle') || '')?.[0] || null;
export const TEAMS = ['Red', 'Blue'];
// Havnene: det merkede vannet i bukta foran hver hjemøy.
export const HARBOURS = [-1, 1].map((side) => ({ x: side * 530, z: 0, r: 26, side }));
const HOME = { x: -600, z: 0, r: 92, shape: 'bay', land: 'spruce', seed: 6100, turn: 0 };
// Øyene i vest, med navnet på tvillingen i øst til slutt.
const BATTLE_ISLANDS = [
  ['Skeleton Island', 66, 'claw', 'volcano', 'Cinder Island'],
  ['Hangman’s Hill', 60, 'long', 'autumn', 'Hangman’s Rest'],
  ['Port Regret', 56, 'twin', 'spruce', 'Port Relief'],
  ['Heads Cove', 52, 'bay', 'palm', 'Tails Cove'],
  ['Morning Isle', 48, 'star', 'autumn', 'Evening Isle'],
  ['Low Table', 44, 'long', 'mesa', 'High Table'],
  ['Rum Key', 40, 'star', 'palm', 'Gin Key'],
  ['Salt Isle', 36, 'twin', 'spruce', 'Pepper Isle'],
  ['Left Boot', 30, 'round', 'mesa', 'Right Boot'],
  ['Crab Skerry', 28, 'claw', 'sand', 'Clam Skerry'],
];
const LANE = 130; // så langt fra midten holder øyene seg, så leia der er åpen

// Den vestlige halvdelen trekkes, og den østlige er den samme sett i speilet.
export function makeBattleIslands() {
  const rnd = mulberry32(2024);
  const west = [{ ...HOME, name: `${TEAMS[0]} Harbour` }];
  const names = [`${TEAMS[1]} Harbour`];
  for (const [name, r, shape, land, twin] of BATTLE_ISLANDS) {
    for (let guard = 0; guard < 5000; guard++) {
      const [x, z] = [-rnd() * WORLD, (rnd() * 2 - 1) * WORLD];
      if (x > -LANE - r || !inSea(x, z, 0, r + 50) || Math.hypot(HARBOURS[0].x - x, z) < r + 120) continue;
      if (west.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 85)) continue;
      west.push({ x, z, r, seed: Math.floor(rnd() * 1e9), name, shape, land });
      names.push(twin);
      break;
    }
  }
  for (const isl of west) isl.rocks = makeRocks(isl, west).filter((k) => k.x < -LANE / 2 && Math.hypot(k.x - HARBOURS[0].x, k.z) > 75);
  return [...west, ...west.map((o, i) => ({ ...o, x: -o.x, name: names[i], twin: o, rocks: o.rocks.map((k) => ({ ...k, x: -k.x })) }))];
}

// Omrisset som andel av r i retning u: bukter der man kan seile inn, lange nes, odder og avrundede holmer.
const notch = (u, at, width) => Math.exp(-((Math.atan2(Math.sin(u - at), Math.cos(u - at)) / width) ** 2));
const SHAPES = {
  round: () => 1,
  long: (u) => 0.42 / Math.hypot(0.42 * Math.cos(u), Math.sin(u)),
  bay: (u) => (1 - 0.56 * notch(u, 0, 0.44)) * (0.92 - 0.08 * Math.cos(2 * u)),
  twin: (u) => 0.74 + 0.26 * Math.cos(2 * u),
  star: (u) => 0.76 + 0.24 * Math.cos(3 * u),
  claw: (u) => 1 - 0.5 * notch(u, 0, 0.36) - 0.42 * notch(u, 2.3, 0.4) - 0.2 * notch(u, 4.2, 0.5),
};

const COAST_N = 256;
const coasts = new WeakMap();
// Kystlinjen som tabell, i andel av r, for jevnt fordelte vinkler atan2(z, x).
export function coastTable(isl) {
  let table = coasts.get(isl);
  if (!table && isl.side) {
    table = Float32Array.from(halfTable(isl.side), (v) => v / isl.r);
    coasts.set(isl, table);
  }
  if (!table && isl.twin) {
    const west = coastTable(isl.twin);
    table = west.map((_, i) => west[(COAST_N * 1.5 - i) % COAST_N]);
    coasts.set(isl, table);
  }
  if (!table) {
    const rnd = mulberry32(isl.seed + 3);
    const [drawn, p1, p2, p3] = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
    const turn = isl.turn ?? drawn;
    const outline = SHAPES[isl.shape] || SHAPES.round;
    table = new Float32Array(COAST_N);
    for (let i = 0; i < COAST_N; i++) {
      const a = (i / COAST_N) * Math.PI * 2;
      table[i] = outline(a - turn) * (1 + 0.05 * Math.sin(a * 5 + p1) + 0.035 * Math.sin(a * 9 + p2) + 0.018 * Math.sin(a * 15 + p3));
    }
    const top = Math.max(...table);
    for (let i = 0; i < COAST_N; i++) table[i] /= top;
    coasts.set(isl, table);
  }
  return table;
}

// Avstanden fra øyas midte til vannkanten i retning a.
export function coast(isl, a) {
  const table = coastTable(isl);
  const f = (a / (Math.PI * 2)) * COAST_N;
  const i = Math.floor(f);
  const p = table[((i % COAST_N) + COAST_N) % COAST_N];
  const q = table[(((i + 1) % COAST_N) + COAST_N) % COAST_N];
  return isl.r * (p + (q - p) * (f - i));
}

// Omtrentlig avstand til vannkanten (negativ på land) og retningen rett ut fra den.
export function shoreDist(isl, x, z) {
  const dx = x - isl.x;
  const dz = z - isl.z;
  const d = Math.hypot(dx, dz) || 1;
  const a = Math.atan2(dz, dx);
  const slope = (coast(isl, a + 0.03) - coast(isl, a - 0.03)) / 0.06 / d;
  const inv = 1 / Math.hypot(1, slope);
  return { d: (d - coast(isl, a)) * inv, nx: ((dx + slope * dz) / d) * inv, nz: ((dz - slope * dx) / d) * inv };
}

// Verftet: hver øy har et, og skuta kan bare bygges om så nær stranda. Serveren gir litt `slack`, for den som
// handler ser skuta si litt etter serveren, og den driver litt før ankeret tar.
export const YARD_RANGE = 60;
export function yardAt(islands, x, z, slack = 0) {
  let best = YARD_RANGE + slack;
  let found = null;
  for (const o of islands) {
    if (Math.hypot(o.x - x, o.z - z) > o.r + best) continue;
    const { d } = shoreDist(o, x, z);
    if (d < best) [best, found] = [d, o];
  }
  return found;
}

// Radien rundt hele øya: utenfor den er det alltid åpent hav.
export const islandBlockRadius = (isl) => isl.r;

// Oppdrag: ett om gangen per spiller. `n` er antallet som skal til, `pay` lønnen med en korvett. {n} er
// antallet og {name} øya i teksten.
export const MISSIONS = {
  coins: { text: 'Fish up {n} gold coins', n: 12, pay: 80 },
  barrels: { text: 'Shoot {n} floating barrels', n: 5, pay: 100 },
  merchant: { text: 'Sink {n} merchant ships', n: 2, pay: 200 },
  navy: { text: 'Sink a navy ship', n: 1, pay: 300 },
  post: { text: 'Deliver the letter to {name}', n: 1, pay: 130 },
  treasure: { text: 'Find the treasure at the cross', n: 1, pay: 150 },
};
// Flaska viser hvor godt oppdraget betaler. `glow` er skjæret rundt den, `odds` andelen av flaskene, og `pay`
// ganges med lønnen.
export const BOTTLES = [
  { name: 'Bronze', color: '#b0582c', glow: 0xb03c10, odds: 0.7, pay: 1 },
  { name: 'Silver', color: '#d9e4f2', glow: 0x9fc4ff, odds: 0.23, pay: 2 },
  { name: 'Gold', color: '#ffd23f', glow: 0xffa000, odds: 0.07, pay: 4 },
];

export const PLAYER_COLORS = [
  0xd8362f, 0x2f7fd8, 0xe8a81c, 0x35a85a, 0x9b4fd6, 0xe8672a, 0x24b5b5, 0xd64f9b,
];
