// Røyktest av simuleringen: kjøres med `npm test`.
import assert from 'node:assert/strict';
import { Game } from '../src/server/game.js';
import { Battle } from '../src/server/battle.js';
import { cheat } from '../src/server/cheats.js';
import { parley } from '../src/client/parley.js';
import { STORY, CAST, ENDINGS, TROPHIES, savedStory, storyStep, trophies } from '../src/story.js';
import { WORLD, saveOf, savedLevels, savedArms, windFactor, yardAt, cannonRange, shipStats, levelCap, GUNS, CREW, GEAR, canBoard, STEEL, SILK, OAK, matNeed, onDuty, SAILS, HULLS, AMMO, MAX_AMMO, LOB_MIN, UPGRADES, SHIP, SHIPS, KEGS, OIL, NARROWS, makeIslands, makeBattleIslands, battleCode, shoreDist, BATTLE, HARBOURS } from '../src/shared.js';

const DT = 0.05;
const run = (g, secs) => {
  const events = [];
  for (let t = 0; t < secs; t += DT) {
    g.tick(DT);
    events.push(...g.snapshot().e);
  }
  return events;
};

// Et hav der man kan handle hvor som helst, til testene som ikke handler om verftet.
const openShop = () => Object.assign(new Game(), { inYard: () => true });

// Verden starter med mynter, tønner og NPC-skip.
{
  const g = new Game();
  const init = g.initMessage(0);
  assert.equal(init.coins.length, 185); // fem av dem er kistene i kanalen
  assert.equal(init.barrels.length, 80);
  assert.equal(init.bottles.length, 12);
  assert.equal(init.ships.length, 16);
}

// En bredside på kloss hold treffer og senker til slutt motstanderen.
{
  const g = new Game();
  const a = g.addPlayer('A');
  const b = g.addPlayer('B');
  g.coins.clear();
  g.barrels.clear(); // ingen tønner eller nye mynter som tilfeldig gir gull underveis
  g.spawnTimer = -1e9;
  for (const s of [...g.ships.values()]) if (s.ai) g.ships.delete(s.id);
  const place = () => {
    Object.assign(a, { x: 0, z: -300, rot: 0, speed: 0 });
    Object.assign(b, { x: 25, z: -300, rot: 0, speed: 0 }); // rett til babord for A
  };
  g.islands.length = g.posts.length = 0; // vokterne i kanalen kan ellers treffe B når hen kommer tilbake
  place();
  b.gold = 200;
  g.setInput(a.id, 0, 0, true, false);
  let sunk = false;
  for (let i = 0; i < 60 && !sunk; i++) {
    place();
    sunk = run(g, 0.5).some((e) => e[0] === 'x' && e[1] === b.id && e[2] === a.id);
  }
  assert.ok(sunk, 'B skal bli senket');
  assert.equal(b.dead, true);
  assert.equal(b.gold, 100, 'offeret mister halve skatten');
  assert.equal(a.gold, 50, 'dusør for å senke en spiller');
  const dropped = [...g.coins.values()].filter((c) => Math.hypot(c.x - 25, c.z + 300) < 12);
  assert.equal(dropped.length, 4, 'tapt gull flyter igjen som mynter');
  assert.equal(dropped.reduce((sum, c) => sum + c.v, 0), 100);
  g.setInput(a.id, 0, 0, false, false);
  run(g, 6);
  assert.equal(b.dead, false, 'B respawner');
  assert.equal(b.hp, b.st.maxHp);
}

// Et lagret skip (alene-modus) kommer tilbake med oppgraderingene og skatten sin, og tull i
// lagringen gir et vanlig nytt skip.
{
  const g = new Game();
  const a = g.addPlayer('A', { lv: [2, 1, 2, 0, 0, 1, 3, 4, 1, 1], gold: 340, score: 900 });
  assert.deepEqual(a.lv, [2, 1, 2, 0, 0, 1, 3, 4, 1, 1]);
  assert.equal(a.gold, 340);
  assert.equal(a.score, 900);
  assert.equal(a.hp, shipStats(a.lv).maxHp);
  assert.equal(a.st.cls, 1);
  const b = g.addPlayer('B', { lv: [99, -3, 'x', 2.7], gold: -50, score: NaN });
  assert.equal(b.lv[0], UPGRADES[0].costs.length);
  assert.deepEqual(b.lv.slice(1, 4), [0, 0, 2]);
  assert.equal(b.gold, 0);
  assert.equal(b.score, 0);
  assert.ok(g.addPlayer('C').lv.every((v) => v === 0));
  // Et skip lagret før skipsklassene fantes beholder nivåene sine og får klassen som skal til.
  const d = g.addPlayer('D', { lv: [2, 1, 4, 0, 0, 1], gold: 0, score: 0 });
  assert.deepEqual(d.lv.slice(0, 6), [2, 1, 4, 0, 0, 1]);
  assert.equal(d.lv[SHIP], 2);
  assert.equal(d.st.bow, 2);
}

// En korvett tåler ikke de høyeste nivåene: de krever en skute av høyere klasse. Hver skute har sine egne
// oppgraderinger, som begynner på null, og fregatten er fra første stund bedre enn en fullt oppgradert korvett.
{
  const g = openShop();
  const a = g.addPlayer('A');
  const at = (key) => SHIPS.findIndex((o) => o.key === key);
  const fill = () => UPGRADES.forEach((up, i) => {
    for (let n = 0; n < 10; n++) g.buy(a.id, i);
  });
  g.sail(a.id, at('cutter'));
  assert.equal(a.lv[SHIP], 0, 'ingen skute uten gull');
  a.gold = 1e6;
  fill();
  assert.equal(a.lv[0], levelCap(a.lv, 0));
  assert.equal(a.lv[0], UPGRADES[0].costs.length - 2);
  assert.equal(a.lv[SHIP], 0, 'skuter kjøpes ikke som oppgraderinger');
  const corvette = [...a.lv];
  const before = a.st;
  a.hp = a.st.maxHp / 2;
  a.gold = 1e6;
  g.sail(a.id, at('frigate'));
  assert.equal(a.gold, 1e6 - SHIPS[at('frigate')].cost);
  for (const k of ['size', 'maxHp', 'maxSpeed', 'ram', 'damage', 'ballSpeed', 'regen']) assert.ok(a.st[k] > before[k], `${k}: ${a.st[k]} mot ${before[k]}`);
  for (const k of ['reload', 'regenDelay']) assert.ok(a.st[k] < before[k], `${k}: ${a.st[k]} mot ${before[k]}`);
  assert.ok(a.st.cannons >= before.cannons && a.st.bow >= before.bow, 'minst like mange kanoner');
  assert.ok(Math.abs(a.hp - a.st.maxHp / 2) < 1, 'like skadet som før');
  assert.ok(a.reloadL > 0, 'kanonene må lades');
  UPGRADES.forEach((up, i) => assert.equal(a.lv[i], i === SHIP ? at('frigate') : up.stock ? up.costs.length : 0, `${up.key} etter skutebytte`));

  // Tilbake til korvetten koster ingenting, og oppgraderingene er der ennå. Forrådet følger med.
  g.buy(a.id, 1);
  a.lv[KEGS] = 2;
  const gold = a.gold;
  g.sail(a.id, 0);
  assert.equal(a.gold, gold);
  assert.deepEqual(a.lv, corvette.map((v, i) => (i === KEGS ? 2 : v)));
  g.sail(a.id, at('frigate'));
  assert.equal(a.lv[1], 1);
  assert.equal(a.gold, gold);

  // Flåten huskes, også gjennom JSON.
  g.sail(a.id, at('clipper'));
  const saved = JSON.parse(JSON.stringify(saveOf(a)));
  const b = new Game().addPlayer('A', { ...saved, lv: savedLevels(saved.keys, saved.lv) });
  assert.deepEqual(b.lv, a.lv);
  assert.deepEqual(b.fleet.map((lv) => !!lv), SHIPS.map((o) => ['corvette', 'frigate', 'clipper'].includes(o.key)));
  assert.equal(b.fleet[0][0], corvette[0]);
  assert.equal(b.fleet[1][1], 1);
  // Skip lagret før man kunne eie flere, har dem opp til og med sitt eget. Tull i lagringen vaskes bort.
  const old = new Game().addPlayer('B', { lv: UPGRADES.map((_, i) => (i === SHIP ? 2 : 0)) });
  assert.deepEqual(old.fleet.map((lv) => !!lv), [true, true, true, false, false, false]);
  const junk = new Game().addPlayer('C', { lv: [], fleet: { cutter: [99, 'x', -4], clipper: 'nei', ghost: [1] } });
  assert.deepEqual(junk.fleet.map((lv) => !!lv), [true, false, false, true, false, false]);
  assert.deepEqual(junk.fleet[3].slice(0, 3), [UPGRADES[0].costs.length - 1, 0, 0]);
  // Langt fra land går det ikke an å bytte.
  g.inYard = () => false;
  g.sail(a.id, 0);
  assert.equal(a.lv[SHIP], at('clipper'));
}

// Det man har kjøpt, kan selges i verftet for 60 % av gullet.
{
  const g = openShop();
  const a = g.addPlayer('A');
  const at = (key) => SHIPS.findIndex((o) => o.key === key);
  const sold = (what, k) => {
    const gold = a.gold;
    g.sell(a.id, what, k);
    return a.gold - gold;
  };
  a.gold = 1e6;

  // Oppgraderinger selges ett nivå om gangen, det øverste først. Livet synker med skroget, men aldri til null.
  g.buy(a.id, 0);
  g.buy(a.id, 0);
  a.hp = 5;
  assert.equal(sold('up', 0), Math.floor(UPGRADES[0].costs[1] * 0.6));
  assert.equal(a.lv[0], 1);
  assert.equal(a.hp, 1);
  assert.equal(a.st.maxHp, shipStats(a.lv).maxHp);
  assert.equal(sold('up', 0), Math.floor(UPGRADES[0].costs[0] * 0.6));
  assert.equal(sold('up', 0), 0, 'ingen nivåer igjen');
  a.lv[KEGS] = 2;
  assert.deepEqual([sold('up', KEGS), sold('up', SHIP), a.lv[KEGS]], [0, 0, 2], 'forråd og skute selges ikke som nivåer');

  // Deler: selges den som er i bruk, tar den vanlige over. Den vanlige selv er ikke til salgs.
  for (const [part, list, now, own] of [['gun', GUNS, 'gun', 'guns'], ['rig', SAILS, 'rig', 'rigs'], ['wood', HULLS, 'wood', 'woods']]) {
    g.equip(a.id, part, 1);
    assert.equal(a[now], 1);
    assert.equal(sold(part, 1), Math.floor(list[1].cost * 0.6));
    assert.deepEqual([a[now], !!a[own][1]], [0, false]);
    assert.deepEqual([sold(part, 1), sold(part, 0)], [0, 0]);
  }
  for (const [what, list] of [['crew', CREW], ['gear', GEAR]]) {
    g.muster(a.id, 0, what);
    assert.equal(sold(what, 0), Math.floor(list[0].cost * 0.6));
    assert.deepEqual([a[what], sold(what, 0)], [[], 0]);
  }

  // En skute selges med oppgraderingene sine, men ikke mens man seiler den. Korvetten beholder man alltid.
  const k = at('frigate');
  g.sail(a.id, k);
  g.buy(a.id, 1);
  assert.equal(sold('ship', k), 0, 'man står om bord');
  g.sail(a.id, 0);
  assert.equal(sold('ship', k), Math.floor((SHIPS[k].cost + UPGRADES[1].costs[0]) * 0.6));
  assert.deepEqual([a.fleet[k], sold('ship', k), sold('ship', 0)], [null, 0, 0]);
  g.sail(a.id, k);
  assert.equal(a.lv[1], 0, 'en ny fregatt har ingen oppgraderinger');

  // Prisen man betalte, huskes i lagringen. Eldre lagringer har ikke tallet, og da gjelder den gamle prisen.
  g.sail(a.id, at('cutter'));
  const saved = JSON.parse(JSON.stringify(saveOf(a)));
  const load = (o) => g.addPlayer('B', { ...o, lv: savedLevels(o.keys, o.lv) });
  assert.deepEqual(load(saved).paid, a.paid);
  const { paid, ...older } = saved;
  assert.deepEqual(load(older).paid, SHIPS.map((o, i) => (i === k || i === at('cutter') ? o.was : 0)));
  assert.deepEqual(load({ ...saved, paid: { frigate: 1e9, cutter: 'x' } }).paid, SHIPS.map((o, i) => (i === k ? o.cost : 0)));
  assert.equal(new Game().addPlayer('C', { lv: UPGRADES.map((_, i) => (i === SHIP ? 2 : 0)) }).paid[2], SHIPS[2].was);

  // Tull fra klienten gir ingenting, og langt fra land går det ikke an å selge.
  for (const [what, n] of [['up', 99], ['up', -1], ['ship', 99], ['ship', -1], ['crew', 99], ['gun', 99], ['toString', 1], [undefined, 0], ['uid', 0]]) assert.equal(sold(what, n), 0, `${what} ${n}`);
  g.inYard = () => false;
  assert.equal(sold('ship', k), 0);
}

// Hver skute er god til sitt.
{
  const st = Object.fromEntries(SHIPS.map((o, k) => [o.key, shipStats(UPGRADES.map((_, i) => (i === SHIP ? k : 0)))]));
  const mortar = (k) => shipStats(UPGRADES.map((_, i) => (i === SHIP ? k : 0)), 'p', GUNS.findIndex((o) => o.lob)).reload;
  const best = (get) => Object.keys(st).sort((a, b) => get(st[b]) - get(st[a]))[0];
  assert.equal(best((o) => o.maxHp), 'galleon');
  assert.equal(best((o) => o.cannons), 'galleon');
  assert.equal(best((o) => o.maxSpeed), 'clipper');
  assert.equal(best((o) => o.upwind), 'clipper');
  assert.equal(best((o) => o.turn), 'cutter');
  assert.equal(best((o) => -o.turn), 'galleon');
  assert.ok(st.cutter.maxSpeed > st.frigate.maxSpeed && st.cutter.maxHp < st.frigate.maxHp);
  assert.equal(mortar(4) * 2, mortar(1), 'bombeketsjen lader mortere dobbelt så fort');
  assert.equal(st.ketch.reload, st.frigate.reload, 'men ikke vanlige kanoner');
}

// Tømmermann: skroget repareres tidligere og raskere.
{
  const hpAfter = (lv, secs) => {
    const g = new Game();
    const a = g.addPlayer('A', { lv });
    for (const s of [...g.ships.values()]) if (s.ai) g.ships.delete(s.id);
    g.islands.length = 0;
    g.damage(a, 60, 0);
    run(g, secs);
    return a.hp;
  };
  assert.equal(hpAfter([], 5.8), 40, 'uten tømmermann skjer ingenting de første sekundene');
  assert.ok(hpAfter([0, 0, 0, 0, 0, 0, 3], 5.8) > 43, 'med tømmermann er reparasjonen i gang');
}

// Krutttønner kjøpes én og én, høyst fem om bord. De slippes bak hekken og skader den som seiler
// på dem, men ikke eieren.
{
  const g = openShop();
  const a = g.addPlayer('A');
  const b = g.addPlayer('B');
  for (const s of [...g.ships.values()]) if (s.ai) g.ships.delete(s.id);
  g.islands.length = 0;
  a.gold = 1000;
  for (let i = 0; i < 8; i++) g.buy(a.id, KEGS);
  assert.equal(a.lv[KEGS], 5, 'høyst fem tønner om bord');
  assert.equal(a.gold, 1000 - 5 * UPGRADES[KEGS].costs[0]);
  assert.equal(a.st.cls, 0, 'forråd krever ikke større skute');
  Object.assign(a, { x: 0, z: 0, rot: 0, speed: 0 });
  Object.assign(b, { x: 200, z: 200 });
  g.setInput(b.id, 0, 0, false, false, false, false, true);
  g.setInput(a.id, 0, 0, false, false, false, false, true);
  let ev = run(g, 0.5);
  g.setInput(a.id, 0, 0, false, false, false, false, false);
  g.setInput(b.id, 0, 0, false, false, false, false, false);
  assert.equal(g.mines.size, 1, 'bare den som har tønner kan slippe dem, én per trykk');
  assert.equal(a.lv[KEGS], 4);
  run(g, 2);
  const [m] = g.mines.values();
  assert.ok(m.z < -6, 'tønna ligger bak hekken');
  assert.equal(a.hp, a.st.maxHp, 'eieren tar ikke skade');
  Object.assign(b, { x: m.x, z: m.z, speed: 0 });
  ev = run(g, 0.2);
  assert.ok(ev.some((e) => e[0] === 'n-' && e[1] === m.id && e[2] === 1), 'tønna smeller');
  assert.ok(b.hp < b.st.maxHp - 40);
  assert.equal(g.mines.size, 0);
  g.buy(a.id, KEGS);
  assert.equal(a.lv[KEGS], 5, 'brukte tønner kan kjøpes på nytt');
}

// Brennende olje: én om gangen. Den renner ut bak skipet i fem sekunder, og skip som ligger i
// flammene mister skrog til de er ute av dem. Hver flekk brenner i fem sekunder.
{
  const g = openShop();
  const a = g.addPlayer('A');
  const b = g.addPlayer('B');
  const c = g.addPlayer('C');
  for (const s of [...g.ships.values()]) if (s.ai) g.ships.delete(s.id);
  g.islands.length = 0;
  g.wind = g.windTarget = 0;
  g.windHold = 1e9;
  a.gold = 1000;
  g.buy(a.id, OIL);
  g.buy(a.id, OIL);
  assert.equal(a.lv[OIL], 1, 'bare én olje om bord');
  Object.assign(a, { x: 0, z: 0, rot: 0, speed: 16 });
  Object.assign(b, { x: 0, z: -40, rot: 0, speed: 16 }); // rett bak A, samme kurs
  Object.assign(c, { x: 60, z: 0, rot: 0, speed: 16 }); // ved siden av, utenfor sølet
  for (const s of [a, b, c]) g.setInput(s.id, 1, 0);
  g.setInput(a.id, 1, 0, false, false, false, false, false, true);
  let ev = run(g, 0.1);
  g.setInput(a.id, 1, 0);
  assert.equal(a.lv[OIL], 0);
  const patch = ev.find((e) => e[0] === 'o');
  assert.ok(Math.abs(patch[3] * 2 - 1.5 * 5.8) < 0.2, 'sølet er halvannen skipsbredde bredt');
  ev.push(...run(g, 6));
  assert.ok(ev.filter((e) => e[0] === 'o').length > 15, 'oljen legger et spor bak skipet');
  assert.ok(g.oil.length > 0 && g.oil.every((o) => o.z > 5), 'de første flekkene har brent ut, og det kommer ingen nye');
  assert.ok(b.dead || b.hp < b.st.maxHp - 60, 'skipet bak tar stor skade i flammene');
  assert.equal(a.hp, a.st.maxHp, 'den som helte ut oljen går fri');
  assert.equal(c.hp, c.st.maxHp, 'skip utenfor sølet går fri');
  run(g, 6);
  assert.equal(g.oil.length, 0, 'sølet brenner ut');
  assert.ok(!g.snapshot().s.find((s) => s[0] === b.id)?.[7], 'brannen slukner utenfor flammene');
}

// Kulene lander omtrent der cannonRange sier.
{
  const g = new Game();
  g.islands.length = 0;
  g.ships.clear();
  g.barrels.clear();
  const a = g.addPlayer('A');
  Object.assign(a, { x: 0, z: 0, rot: 0 });
  g.fire(a, 1);
  const ball = g.balls[0];
  let last = 0;
  while (g.balls.includes(ball)) {
    last = ball.x;
    g.updateBalls(DT);
  }
  const range = cannonRange(shipStats([0, 0, 0, 0, 0, 0]));
  assert.ok(Math.abs(last - range) < 8, `landet på ${last}, forventet ~${range}`);
}

// To skip alene på åpent hav, side om side med `gap` meter mellom seg. `b` ligger til babord for `a`.
const duel = (gap, lvA = [], lvB = []) => {
  const g = openShop();
  const a = g.addPlayer('A', { lv: lvA, gold: 1e5 });
  const b = g.addPlayer('B', { lv: lvB });
  for (const s of [...g.ships.values()]) if (s.ai) g.ships.delete(s.id);
  for (const list of [g.islands, g.npcRespawns]) list.length = 0;
  for (const map of [g.coins, g.barrels, g.bottles]) map.clear();
  g.spawnTimer = -1e9;
  const place = () => {
    Object.assign(a, { x: 0, z: 0, rot: 0, speed: 0, slip: 0, yaw: 0 });
    Object.assign(b, { x: gap, z: 0, rot: 0, speed: 0, slip: 0, yaw: 0 });
  };
  place();
  const shoot = (aim) => {
    a.reloadL = 0;
    g.setInput(a.id, 0, 0, true, false, false, false, false, false, aim);
    g.setInput(a.id, 0, 0, false, false);
    return run(g, 4);
  };
  return { g, a, b, place, shoot };
};
const [CULVERIN, CARRONADE, SWIVEL, MORTAR] = [1, 2, 3, 4];
const [CHAIN, FIRE, GRAPE, SHELL] = [1, 2, 3, 4];

// Kanontypene koster gull én gang, kan så byttes fritt, og gir hver sin styrke. Nye kanoner må lades.
{
  const { g, a } = duel(200);
  const sea = a.st;
  a.gold = 100;
  g.equip(a.id, 'gun', CULVERIN);
  assert.equal(a.gun, 0, 'uten gull blir det ingen nye kanoner');
  a.gold = 1e5;
  for (const k of [CULVERIN, CARRONADE, SWIVEL, MORTAR]) g.equip(a.id, 'gun', k);
  assert.equal(a.gold, 1e5 - GUNS.reduce((sum, u) => sum + u.cost, 0));
  const gold = a.gold;
  const st = GUNS.map((_, k) => (g.equip(a.id, 'gun', k), a.st));
  assert.equal(a.gold, gold, 'kjøpte kanoner byttes gratis');
  assert.ok(a.reloadL > 0 && a.reloadR > 0);
  assert.ok(cannonRange(st[CULVERIN]) > cannonRange(sea) && st[CULVERIN].damage < sea.damage);
  assert.ok(cannonRange(st[CARRONADE]) < cannonRange(sea) && st[CARRONADE].damage > sea.damage);
  assert.ok(st[SWIVEL].reload < sea.reload && st[SWIVEL].damage < sea.damage);
  assert.equal(st[MORTAR].shots, 1);
  assert.deepEqual(st[MORTAR].chase, sea.chase, 'jaktkanonene er de samme uansett');
  // Større skute: oppgraderingene nullstilles, men kanonene blir med.
  g.sail(a.id, 1);
  assert.equal(a.gun, MORTAR);
  assert.ok(a.guns.every(Boolean) && a.st.lob);
  for (const k of [-1, 9, NaN]) g.equip(a.id, 'gun', k);
  assert.equal(a.gun, MORTAR);
}

// Skuta kan bare bygges om ved en øy, men kulene om bord kan byttes hvor som helst.
{
  const g = new Game();
  const a = g.addPlayer('A');
  a.gold = 1e5;
  const isl = g.islands[0];
  const shop = () => {
    g.buy(a.id, 0);
    g.equip(a.id, 'rig', 1);
    g.buyAmmo(a.id, CHAIN);
  };
  const far = [];
  for (let x = -800; x < 800; x += 40) for (let z = -800; z < 800; z += 40) if (!yardAt(g.islands, x, z, 25)) far.push([x, z]);
  [a.x, a.z] = far[0];
  shop();
  assert.equal(a.gold, 1e5, 'ingen handel på åpent hav');
  a.ammo[CHAIN] = 5;
  g.loadAmmo(a.id, CHAIN);
  assert.equal(a.load, CHAIN);
  // Seil rett inn fra øst til verftet åpner.
  a.z = isl.z;
  for (a.x = isl.x + isl.r + 60; !yardAt(g.islands, a.x, a.z); a.x--);
  assert.equal(yardAt(g.islands, a.x, a.z), isl);
  shop();
  assert.ok(a.lv[0] === 1 && a.rig === 1 && a.ammo[CHAIN] === 55);
  // For anker stopper skuta fort nok til å bli liggende ved verftet.
  Object.assign(a, { speed: 20, rot: Math.PI / 2 });
  g.setInput(a.id, 0, 0, false, false, false, false, false, false, 0, true);
  run(g, 3);
  assert.ok(a.speed === 0 && g.inYard(a));
}

// Seil og skrog: hver type har sin fordel og sin pris, skaden følger med over, og valgene lagres.
{
  const { g, a, b, shoot } = duel(25);
  const plain = a.st;
  a.hp = a.st.maxHp / 2;
  const rigs = SAILS.map((_, k) => (g.equip(a.id, 'rig', k), a.st));
  g.equip(a.id, 'rig', 0);
  const woods = HULLS.map((_, k) => (g.equip(a.id, 'wood', k), a.st));
  assert.ok(Math.abs(a.hp / a.st.maxHp - 0.5) < 0.01, 'skrogbytte reparerer ikke');
  assert.equal(a.gold, 1e5 - [...SAILS, ...HULLS].reduce((sum, o) => sum + o.cost, 0));
  const [, racing, lateen, storm, black] = rigs;
  assert.ok(racing.maxSpeed > plain.maxSpeed && racing.turn < plain.turn);
  assert.ok(lateen.turn > plain.turn && lateen.maxSpeed < plain.maxSpeed);
  assert.ok(windFactor(Math.PI, 0, lateen.upwind) > windFactor(Math.PI, 0) && windFactor(0, 0, lateen.upwind) === windFactor(0, 0));
  assert.ok(storm.tear < 0.5 && black.sight === 0.5);
  const [, cedar, copper, iron] = woods;
  assert.ok(cedar.maxSpeed > plain.maxSpeed && cedar.maxHp < plain.maxHp);
  assert.ok(iron.maxHp > plain.maxHp && iron.maxSpeed < plain.maxSpeed);
  assert.equal(copper.burn, 0.5);
  for (const [part, k] of [['rig', 9], ['wood', -1], ['tull', 0], ['constructor', 0]]) g.equip(a.id, part, k);
  assert.equal(a.wood, 3);
  g.equip(a.id, 'rig', 3);
  const back = new Game().addPlayer('A', { ...JSON.parse(JSON.stringify(saveOf(a))) });
  assert.deepEqual([back.rig, back.wood, back.rigs, back.woods], [3, 3, a.rigs, a.woods]);
  assert.equal(back.hp, back.st.maxHp);
  // Kjetting biter mye dårligere på stormseil.
  const torn = (rig) => {
    b.torn = 0;
    b.hp = b.st.maxHp;
    g.equip(b.id, 'rig', rig);
    a.ammo[CHAIN] = 50;
    a.load = CHAIN;
    shoot();
    return b.torn;
  };
  b.gold = 1e5;
  const [soft, tough] = [torn(0), torn(3)];
  assert.ok(soft > 0 && tough < soft * 0.6, `${tough} mot ${soft}`);
}

// Kuler kjøpes i pakker og brukes opp én per kanon. Er det for få, tar vanlige kuler over.
{
  const { g, a, shoot } = duel(300, [0, 0, 2]);
  g.loadAmmo(a.id, CHAIN);
  assert.equal(a.load, 0, 'kan ikke lade noe man ikke har');
  g.buyAmmo(a.id, 0);
  g.buyAmmo(a.id, CHAIN);
  assert.equal(a.gold, 1e5 - AMMO[CHAIN].cost);
  g.loadAmmo(a.id, CHAIN);
  a.ammo[CHAIN] = 6;
  const kinds = (ev) => ev.find((e) => e[0] === 'b')[4].map((b) => b[7]);
  assert.deepEqual(kinds(shoot()), [1, 1, 1, 1]);
  assert.deepEqual(kinds(shoot()), [1, 1, 0, 0]);
  assert.equal(a.load, 0);
  assert.deepEqual(kinds(shoot()), [0, 0, 0, 0]);
  for (let i = 0; i < 20; i++) g.buyAmmo(a.id, CHAIN);
  assert.equal(a.ammo[CHAIN], MAX_AMMO);
}

// Kjettinger river seilene, så målet går saktere til de er lappet. Hagl gjør at målet lader saktere, og
// flammekuler fortsetter å brenne. Ingen av dem slår like hardt mot skroget som en vanlig kule.
{
  const hit = (load) => {
    const d = duel(22, [0, 0, 2], [2]);
    d.g.buyAmmo(d.a.id, load);
    d.g.loadAmmo(d.a.id, load);
    const ev = d.shoot();
    return { ...d, ev, dmg: ev.filter((e) => e[0] === 'h' && e[6] === d.b.id).reduce((sum, e) => sum + e[7], 0) };
  };
  const round = hit(0);
  assert.ok(round.dmg >= 30);
  assert.equal(round.b.torn + round.b.stun + round.b.fire, 0);

  const speed = (d) => {
    d.b.lastHit = -100;
    d.g.wind = d.g.windTarget = 0;
    Object.assign(d.b, { x: 300, z: -300, rot: 0 });
    d.g.setInput(d.b.id, 1, 0);
    run(d.g, 6);
    return d.b.speed;
  };
  const chain = hit(CHAIN);
  assert.ok(chain.b.torn > 0.25 && chain.dmg < round.dmg);
  chain.b.torn = 0.6;
  assert.ok(speed(chain) < speed(round) * 0.8, 'revne seil gir mindre fart');
  run(chain.g, 60);
  assert.equal(chain.b.torn, 0, 'mannskapet lapper seilene');

  const grape = hit(GRAPE);
  assert.ok(grape.b.stun > 0);
  grape.b.stun = 0.5;
  grape.g.setInput(grape.b.id, 0, 0, false, true);
  const slow = run(grape.g, 0.1).find((e) => e[0] === 'b')[3];
  assert.ok(slow > grape.b.st.reload * 1.4, 'færre til å lade');

  const fire = hit(FIRE);
  const left = fire.b.hp;
  assert.ok(150 - left > fire.dmg, 'brannen gjør skade i tillegg til treffet');
  run(fire.g, 15);
  assert.ok(fire.b.fire === 0 && fire.b.hp > 0, 'og slukner av seg selv');

  const shell = hit(SHELL);
  assert.ok(shell.dmg > round.dmg);
  assert.ok(shell.ev.some((e) => e[0] === 'h' && e[2] === 4));
}

// Mortere treffer der de siktes, også over en øy, og bommer både for kort og for langt. Avstanden fra
// klienten holdes innenfor det morterne klarer.
{
  const land = (aim, gap = 70) => {
    const d = duel(gap);
    d.g.equip(d.a.id, 'gun', MORTAR);
    const ev = d.shoot(aim);
    const boom = ev.find((e) => e[0] === 'h' && e[2] === 4);
    return { ...d, x: boom[3], hurt: d.b.st.maxHp - d.b.hp };
  };
  const good = land(70);
  assert.ok(good.hurt > 15, `midt på: ${good.hurt}`);
  assert.equal(land(45).hurt, 0, 'for kort');
  assert.equal(land(84, 45).hurt, 0, 'for langt');
  const far = cannonRange(good.a.st);
  for (const [aim, want] of [[-5, LOB_MIN], [1e9, far], [NaN, LOB_MIN], ['x', LOB_MIN]]) {
    assert.ok(Math.abs(land(aim, 400).x - want) < 7, `${aim} skal bli ${want}`);
  }
  const over = duel(80);
  over.g.equip(over.a.id, 'gun', MORTAR);
  over.g.islands.push({ ...makeIslands().find((o) => o.name === 'Gull Skerry'), x: 40, z: 0 });
  // Øya skyver ikke på skipene i denne testen, den skal bare ligge i veien for kulene.
  over.g.moveShip = () => {};
  over.shoot(80);
  assert.ok(over.b.hp < over.b.st.maxHp, 'granaten går over øya');
}

// Granater skader ikke eieren eller allierte, men knuser tønner i nærheten.
{
  const { g, a, b, shoot } = duel(70);
  b.uid = 'b';
  a.uid = 'a';
  g.setAlly(a.id, b.id, true);
  g.setAlly(b.id, a.id, true);
  g.equip(a.id, 'gun', MORTAR);
  g.barrels.set(9999, { id: 9999, x: 70, z: 3 });
  const gold = a.gold;
  shoot(70);
  assert.equal(b.hp, b.st.maxHp);
  assert.equal(a.hp, a.st.maxHp);
  assert.ok(!g.barrels.has(9999) && a.gold > gold);
}

// Kanoner og kuler huskes, skip lagret før de fantes får vanlige kanoner, og rusk i lagringen vaskes bort.
{
  const { g, a } = duel(200);
  g.equip(a.id, 'gun', CARRONADE);
  g.buyAmmo(a.id, FIRE);
  g.loadAmmo(a.id, FIRE);
  const save = JSON.parse(JSON.stringify(saveOf(a)));
  const back = openShop().addPlayer('A', { ...save, lv: savedLevels(save.keys, save.lv) });
  assert.deepEqual([back.gun, back.ammo, back.load, back.guns, back.st], [a.gun, a.ammo, a.load, a.guns, a.st]);
  const none = { guns: [true, false, false, false, false], gun: 0, rigs: [true, false, false, false, false], rig: 0, woods: [true, false, false, false], wood: 0, crew: [], gear: [], mats: [0, 0, 0], ammo: [0, 0, 0, 0, 0], load: 0 };
  assert.deepEqual(savedArms(), none);
  assert.deepEqual(savedArms({ guns: 'mortar', gun: 'mortar', ammo: { chain: -4, fire: 'x' }, load: 'fire' }), none);
  assert.equal(savedArms({ ammo: { shell: 1e9 } }).ammo[SHELL], MAX_AMMO);
}

// Oppgraderinger koster gull og kan ikke kjøpes uten.
{
  const g = openShop();
  const a = g.addPlayer('A');
  g.buy(a.id, 0);
  assert.equal(a.lv[0], 0);
  a.gold = UPGRADES[0].costs[0] + 5;
  g.buy(a.id, 0);
  assert.equal(a.lv[0], 1);
  assert.equal(a.gold, 5);
  assert.equal(a.hp, 125);
}

// Skyter man en tønne får man gull.
{
  const g = new Game();
  g.islands.length = 0;
  for (const s of [...g.ships.values()]) g.ships.delete(s.id);
  const a = g.addPlayer('A');
  Object.assign(a, { x: 0, z: 0, rot: 0 });
  g.barrels.clear();
  const range = cannonRange(a.st);
  for (let d = -6; d <= 6; d += 2) {
    for (let k = -4; k <= 4; k += 2) g.barrels.set(1000 + d * 10 + k, { id: 1000 + d * 10 + k, x: range + d, z: k });
  }
  g.coins.clear();
  g.setInput(a.id, 0, 0, true, false);
  run(g, 2);
  assert.ok(a.gold >= 20, 'tønner gir gull');
}

// NPC-er seiler rundt i lang tid uten å sette seg fast eller forlate kartet.
{
  const g = new Game();
  const ships = [...g.ships.values()];
  const start = ships.map((s) => [s.x, s.z]);
  run(g, 120);
  const moved = ships.filter((s, i) => Math.hypot(s.x - start[i][0], s.z - start[i][1]) > 30).length;
  assert.ok(moved >= 7, `bare ${moved} av 9 NPC-er flyttet seg`);
  for (const s of ships) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.rot));
}

// Marinen lar alle være, også de rike, men angriper dem som har stjerner.
{
  const g = new Game();
  g.islands.length = 0;
  for (const s of [...g.ships.values()]) if (s.kind === 'm') g.ships.delete(s.id);
  const navy = [...g.ships.values()];
  const a = g.addPlayer('A');
  const park = () => {
    Object.assign(a, { x: 0, z: 0, rot: 0, speed: 0 });
    navy.forEach((n, i) => Object.assign(n, { x: 40, z: i * 30 - 30, rot: 0 }));
  };
  park();
  a.score = a.gold = 1e5;
  let fired = run(g, 5).some((e) => e[0] === 'b');
  assert.equal(fired, false, 'marinen skyter ikke på den som er fredelig, uansett hvor rik');
  for (let i = 0; i < 20 && !fired; i++) {
    park();
    g.crime(a, 0);
    fired = run(g, 0.5).some((e) => e[0] === 'b');
  }
  assert.ok(fired, 'marinen skyter på en ettersøkt pirat');
}

// Rett mot vinden går det tregt, men 45 grader på den går det fortere enn i medvind, så det lønner seg å krysse.
{
  const top = (wind) => {
    const g = new Game();
    g.islands.length = 0;
    g.ships.clear();
    g.wind = g.windTarget = wind;
    g.windHold = 1e9;
    const a = g.addPlayer('A');
    Object.assign(a, { x: 0, z: 0, rot: 0 });
    g.setInput(a.id, 1, 0, false, false);
    run(g, 12);
    return a.speed;
  };
  const tail = top(0);
  const head = top(Math.PI);
  const close = top((Math.PI * 3) / 4);
  assert.ok(Math.abs(tail - 17.6) < 0.5, `medvind ga ${tail}`);
  assert.ok(Math.abs(head - 7.2) < 0.5, `motvind ga ${head}`);
  assert.ok(Math.abs(close - 20.8) < 0.5, `bidevind ga ${close}`);
  assert.ok(close * Math.SQRT1_2 > head * 1.8, 'kryssing er raskeste vei mot vinden');
}


// Å renne baugen inn i siden på et annet skip skader begge, mest den som blir truffet, og et
// sterkere skrog gjør rambukken hardere og mer hardfør.
{
  const ram = (hull) => {
    const g = new Game();
    g.islands.length = 0;
    g.ships.clear();
    g.coins.clear();
    g.wind = g.windTarget = 0;
    g.windHold = 1e9;
    const a = g.addPlayer('A');
    const b = g.addPlayer('B');
    a.lv[0] = hull;
    a.st = shipStats(a.lv);
    a.hp = a.st.maxHp;
    Object.assign(a, { x: 0, z: -40, rot: 0, speed: 18 });
    Object.assign(b, { x: 0, z: 0, rot: Math.PI / 2, speed: 0 }); // ligger på tvers foran A
    g.setInput(a.id, 1, 0, false, false);
    const hit = run(g, 4).filter((e) => e[0] === 'k');
    assert.equal(hit.length, 1, 'ett støt, ikke ny skade mens A blir liggende og skyve');
    assert.deepEqual(hit[0].slice(1, 3), [a.id, b.id]);
    return { toA: hit[0][5], toB: hit[0][6], a, b };
  };
  const weak = ram(0);
  const strong = ram(4);
  assert.ok(weak.toB > weak.toA * 2, `rammeren skal ta minst skade (${weak.toA} mot ${weak.toB})`);
  assert.ok(weak.b.hp < weak.b.st.maxHp && weak.a.hp < weak.a.st.maxHp, 'begge tar skade');
  assert.ok(strong.toB > weak.toB * 1.3, `sterkere skrog rammer hardere (${weak.toB} -> ${strong.toB})`);
  assert.ok(strong.toA < weak.toA, `og tåler støtet bedre (${weak.toA} -> ${strong.toA})`);
}

// Det siste skrognivået, som bare galeonen når, gir forgylt rambukk som rammer klart hardere.
{
  const galleon = (hull) => shipStats(UPGRADES.map((_, i) => (i === 0 ? hull : i === SHIP ? 2 : 0)));
  assert.equal(galleon(4).gilded, false);
  assert.equal(galleon(5).gilded, true);
  assert.ok(galleon(5).ram - galleon(4).ram > 0.8, 'det siste nivået er et stort sprang');
  assert.ok(galleon(4).ramLv > galleon(3).ramLv && galleon(0).ramLv > 0, 'rambukken vokser med skroget');
  assert.equal(shipStats([]).ramLv, 0, 'en ny korvett har ingen rambukk');
  assert.equal(shipStats([3]).gilded, false);
}

// Jaktkanoner følger antall kanoner per side: én forover fra fire, to forover og én akterut fra sju.
{
  const shots = (cannonLv, cls = 0) => {
    const g = new Game();
    g.islands.length = 0;
    g.ships.clear();
    const a = g.addPlayer('A');
    a.lv[2] = cannonLv;
    a.lv[SHIP] = cls;
    a.st = shipStats(a.lv);
    Object.assign(a, { x: 0, z: 0, rot: 0 });
    g.setInput(a.id, 0, 0, false, false, true, true);
    const fired = run(g, 0.2).filter((e) => e[0] === 'b');
    return Object.fromEntries(fired.map((e) => [e[2], e[4]]));
  };
  assert.deepEqual(shots(1), {}, 'ingen jaktkanoner med tre kanoner per side');
  const two = shots(2);
  assert.equal(two[2].length, 1);
  assert.ok(two[2][0][6] > 50 && Math.abs(two[2][0][4]) < 6, 'kula går rett forover');
  assert.equal(two[-2], undefined);
  assert.equal(shots(0, 1)[2].length, 1, 'en ny fregatt har én jaktkanon');
  const four = shots(2, 1);
  assert.equal(four[2].length, 2);
  assert.equal(four[-2].length, 1);
  assert.ok(four[-2][0][6] < -50, 'akterkanonen skyter bakover');
}

// Et skip som renner inn i en øy står på grunn: det kommer ikke forover og må rygge seg løs.
{
  const g = new Game();
  g.ships.clear();
  g.islands.length = 0;
  g.islands.push({ rocks: [], x: 0, z: 0, r: 40, seed: 1 });
  g.wind = g.windTarget = 0;
  g.windHold = 1e9;
  const a = g.addPlayer('A');
  Object.assign(a, { x: 0, z: -70, rot: 0, speed: 0 });
  g.setInput(a.id, 1, 0, false, false);
  run(g, 8);
  assert.equal(a.aground, 1, 'skipet står på grunn med baugen');
  assert.equal(a.speed, 0);
  const stuck = { x: a.x, z: a.z, rot: a.rot };
  g.setInput(a.id, 1, 1, false, false);
  run(g, 3);
  assert.deepEqual({ x: a.x, z: a.z, rot: a.rot }, stuck, 'full fart forover og ror hjelper ikke');
  g.setInput(a.id, -1, 0, false, false);
  run(g, 3);
  assert.equal(a.aground, 0, 'rygging får skipet løs');
  assert.ok(a.z < stuck.z - 3 && a.speed < 0, 'og det går bakover');
  g.setInput(a.id, 1, 1, false, false);
  run(g, 3);
  assert.ok(a.speed > 3 && a.rot !== stuck.rot, 'deretter seiler og svinger det som før');
}

// Marinen ruster opp i takt med den sterkeste erfarne piraten, men ligger alltid litt bak.
{
  const g = new Game();
  g.islands.length = 0;
  const navy = [...g.ships.values()].filter((s) => s.kind === 'n');
  assert.equal(navy[0].st.damage, 14, 'marinen starter med 14 i skade');
  const a = g.addPlayer('A', { lv: [5, 5, 4, 5, 5, 5, 0, 0, 0, 2], gold: 0, score: 0 });
  Object.assign(a, { x: 5000, z: 5000 }); // langt unna, så ingen slåss
  run(g, 30);
  assert.equal(navy[0].st.damage, 14, 'en fersk pirat ruster ikke opp marinen');
  a.score = 1000;
  const goal = g.navyLevels();
  assert.deepEqual(goal.slice(0, 6), [1, 1, 1, 1, 1, 1]);
  assert.equal(goal[SHIP], 2, 'mot en fullt rustet galeon trenger marinen galeoner selv');
  run(g, 40);
  const mid = navy[0].lv.slice(0, 6).reduce((x, y) => x + y, 0);
  assert.equal(navy[0].lv[SHIP], 2, 'først bytter den til større skute');
  assert.ok(mid >= 1 && mid <= 5, 'så kommer opprustingen ett nivå om gangen');
  run(g, 300);
  for (const n of navy) {
    assert.deepEqual(n.lv, goal, 'til slutt er hvert marineskip i mål');
    assert.equal(n.hp, n.st.maxHp);
  }
  assert.equal(navy[0].st.damage, 23);
  assert.ok(navy[0].st.damage < a.st.damage && navy[0].st.cannons < a.st.cannons, 'marinen ligger bak piraten');
  assert.ok(navy[0].st.bow >= 1, 'og har fått jaktkanon');
  // Skuddpremien følger med, og nye marineskip kommer ferdig rustet.
  assert.equal(g.bounty(navy[0]), 300 + 15 * (7 + 7 + 8 + 7 + 9 + 8)); // sju kanoner til per side, og styrken over startpunktet
  assert.deepEqual(g.spawnNpc('n').lv, goal);
  assert.equal(g.bounty([...g.ships.values()].find((s) => s.kind === 'm')), 120);
  // En nykjøpt galeon møter fregatter, ikke galeoner: marinen skal ligge bak, ikke foran.
  a.lv = a.lv.map((v, i) => (i === SHIP ? 2 : 0));
  a.st = shipStats(a.lv);
  const easier = g.navyLevels();
  assert.equal(easier[SHIP], 1);
  const st = shipStats(easier);
  assert.ok(st.maxHp < a.st.maxHp && st.damage < a.st.damage && st.cannons < a.st.cannons);
  // En tung galeon er tregere enn fregattene, men marinen holder igjen, så den kan seiles fra.
  g.npcRespawns.length = 0;
  const hunter = g.spawnNpc('n');
  assert.ok(hunter.st.maxSpeed > a.st.maxSpeed * 0.95);
  for (const s of [...g.ships.values()]) if (s !== a && s !== hunter) g.ships.delete(s.id);
  Object.assign(a, { x: 0, z: 0 });
  Object.assign(hunter, { x: 0, z: -100, rot: 0 });
  g.damage(hunter, 1, a.id);
  g.think(hunter);
  assert.ok(hunter.input.th * hunter.st.maxSpeed <= a.st.maxSpeed && hunter.input.th > 0);
}

// Stjernene: skade gir flere, og flere stjerner henter marineskip lengre unna. De slukner når man holder seg unna.
{
  const g = new Game();
  g.islands.length = 0;
  g.npcRespawns.length = 0;
  const [near, far, ...rest] = [...g.ships.values()].filter((s) => s.kind === 'n');
  const [merchant, second, ...others] = [...g.ships.values()].filter((s) => s.kind === 'm');
  for (const s of [...rest, ...others]) g.ships.delete(s.id);
  const a = g.addPlayer('A');
  const place = () => {
    // Handelsskipene ligger på motsatt kant, så marinens eskorte ikke forveksles med jakt.
    Object.assign(merchant, { x: 800, z: 800 });
    Object.assign(second, { x: 850, z: 800 });
    Object.assign(a, { x: 30, z: 0, rot: 0, speed: 0, hp: a.st.maxHp });
    Object.assign(near, { x: 230, z: 0, rot: 0 });
    Object.assign(far, { x: 0, z: 390, rot: 0 });
  };
  // Et marineskip som alt peker mot spilleren, holder roret i ro bare når det er hen det er på vei til.
  const chases = (n) => {
    n.rot = Math.atan2(a.x - n.x, a.z - n.z);
    g.think(n);
    return Math.abs(n.input.tu) < 0.01;
  };
  place();
  assert.equal(g.stars(a), 0);
  g.damage(merchant, 10, a.id);
  assert.equal(g.stars(a), 1, 'et treff gir én stjerne');
  assert.equal(chases(near), false, 'marineskipet er for langt unna for én stjerne');
  g.damage(merchant, 1e4, a.id);
  assert.equal(g.stars(a), 2, 'et senket handelsskip gir to');
  assert.deepEqual([chases(near), chases(far)], [true, false]);
  g.damage(second, 1e4, a.id);
  assert.deepEqual([g.stars(a), chases(far)], [3, true], 'med tre stjerner kommer også de lengre unna');
  assert.equal(g.meta(a).h, 3);
  // Ute av syne slukner de én etter én, og saktere når marinen ser deg.
  g.ships.delete(far.id);
  const wait = (sec, d) => {
    for (let t = 0; t < sec; t += 0.5) {
      Object.assign(a, { x: 0, z: 0, hp: a.st.maxHp });
      Object.assign(near, { x: d, z: 0 });
      g.updateWanted(a, 0.5);
    }
    return g.stars(a);
  };
  assert.equal(wait(12, 100), 3);
  assert.equal(a.hidden, false);
  a.cool = 0;
  assert.equal(wait(12, 400), 2);
  assert.equal(a.hidden, true);
  assert.equal(wait(24, 400), 0);
  assert.equal(a.hidden, false);
  // Skudd nær et marineskip gir en stjerne, uansett hva man skyter på. Skudd langt unna gjør ikke.
  const shoot = (d) => {
    Object.assign(near, { x: d, z: 0 });
    g.fire(a, -1);
    g.balls.length = 0;
    return g.stars(a);
  };
  assert.deepEqual([shoot(300), shoot(100)], [0, 1]);
  // Blir man dultet borti eller skyter fiendene i historien, teller det ikke.
  g.forget(a);
  g.damage(near, 5, a.id, false);
  const foe = g.makeFoe(a, 'Fiende', [], { x: 40, z: 0 }, {});
  g.damage(foe, 20, a.id);
  assert.equal(g.stars(a), 0);
  // Den som er senket, begynner på null, også på en tur der historien ga stjerner.
  g.crime(a, 5);
  a.hunted = 4;
  assert.equal(g.stars(a), 4);
  g.crime(a, 5);
  assert.equal(g.stars(a), 5);
  g.damage(a, 1e5, near.id);
  assert.equal(g.stars(a), 0);
  run(g, 7);
  assert.ok(!a.dead);
  Object.assign(a, { x: 0, z: 0, speed: 0, hp: a.st.maxHp });
  Object.assign(near, { x: 40, z: 0, rot: 0 });
  g.leave(foe.id);
  assert.equal(run(g, 5).some((e) => e[0] === 'b' && e[1] === near.id), false, 'marinen lar det nye skipet være');
}

// Marinen sikter foran et mål i fart, og trekker seg unna når den er hardt skadd.
{
  const g = new Game();
  g.islands.length = 0;
  for (const s of [...g.ships.values()]) if (s.kind === 'm') g.ships.delete(s.id);
  const [n, ...rest] = [...g.ships.values()];
  for (const s of rest) g.ships.delete(s.id);
  const a = g.addPlayer('A');
  g.wind = g.windTarget = 0;
  g.windHold = 1e9;
  // Piraten seiler rett fram i full fart 35 unna, rett ut fra marinens babord side.
  let hits = 0;
  for (let i = 0; i < 12; i++) {
    Object.assign(n, { x: 0, z: 0, rot: 0, speed: 0, reloadL: 0, hp: n.st.maxHp });
    Object.assign(a, { x: 35, z: -8, rot: 0, speed: 16, hp: a.st.maxHp });
    g.crime(a, 1);
    g.setInput(a.id, 1, 0, false, false);
    hits += run(g, 1.5).filter((e) => e[0] === 'h' && e[6] === a.id).length;
  }
  assert.ok(hits >= 8, `marinen traff bare ${hits} ganger på et mål i fart`);
  Object.assign(n, { x: 0, z: 0, rot: 0, speed: 0, hp: n.st.maxHp * 0.2 });
  Object.assign(a, { x: 35, z: 0, rot: 0, speed: 0 });
  g.setInput(a.id, 0, 0, false, false);
  n.lastHit = g.time;
  run(g, 4);
  assert.equal(n.ai.flee, true);
  assert.ok(Math.hypot(n.x - a.x, n.z - a.z) > 45, 'hardt skadd seiler den vekk');
}

// Marineskipene eskorterer hvert sitt handelsskip når ingen pirater er i sikte.
{
  const g = new Game();
  g.islands.length = 0;
  run(g, 60);
  const navy = [...g.ships.values()].filter((s) => s.kind === 'n');
  const wards = navy.map((n) => n.ai.escort);
  assert.equal(new Set(wards).size, 5, 'fem marineskip passer på fem forskjellige handelsskip');
  for (const n of navy) assert.equal(g.ships.get(n.ai.escort).kind, 'm');
  run(g, 120);
  const close = navy.filter((n) => Math.hypot(n.x - g.ships.get(n.ai.escort).x, n.z - g.ships.get(n.ai.escort).z) < 120).length;
  assert.ok(close >= 3, `bare ${close} av 5 marineskip ligger ved handelsskipet sitt`);
}

// Oppdrag: de fiskes opp som flaskepost, ett om gangen, telles opp og betaler ut én gang.
{
  const g = new Game();
  g.islands.length = 0;
  g.ships.clear();
  g.coins.clear();
  g.barrels.clear();
  g.spawnTimer = -1e9; // ingen nye mynter eller tønner
  g.npcRespawns.length = 0;
  const a = g.addPlayer('A');
  Object.assign(a, { x: 0, z: 0, rot: 0 });
  assert.equal(a.task, null);
  a.missionAt = 1e9;
  g.bottles.clear();
  const bottle = (x, z, tier = 0) => g.bottles.set(++g.nextId, { id: g.nextId, x, z, tier });
  a.task = { k: 'coins', n: 2, have: 0, pay: 80 };
  g.spawnCoin(2, 0, 5);
  let ev = run(g, 0.1);
  assert.deepEqual([a.task.have, a.gold], [1, 5]);
  g.spawnCoin(2, 0, 5);
  g.spawnCoin(3, 0, 5);
  ev = run(g, 0.1);
  assert.equal(ev.filter((e) => e[0] === 'q' && e[3]).length, 1, 'oppdraget fullføres én gang');
  assert.equal(a.gold, 15 + 80);
  ev = run(g, 20);
  assert.ok(a.task.done && !ev.some((e) => e[0] === 'q'), 'det kommer ikke noe nytt av seg selv');
  bottle(a.x + 40, a.z);
  run(g, 0.1);
  assert.equal(g.bottles.size, 1, 'flaska må seiles på');
  g.bottles.clear();
  a.lastTask = 'coins';
  bottle(a.x + 4, a.z);
  bottle(a.x - 4, a.z);
  ev = run(g, 0.1);
  const next = ev.find((e) => e[0] === 'q');
  assert.ok(next && !next[3] && a.task.k !== 'coins' && a.task.k !== 'navy', 'flaska gir et av en annen type');
  assert.equal(g.bottles.size, 1, 'den andre blir liggende så lenge man har et oppdrag');
  assert.equal(ev.filter((e) => e[0] === 'f-' && e[2] === a.id).length, 1);
  g.bottles.clear();
  // Mål på kartet: betales når skipet er framme.
  a.task = { k: 'treasure', n: 1, have: 0, pay: 150, x: 300, z: 0, r: 14 };
  run(g, 0.2);
  assert.equal(a.gold, 95);
  Object.assign(a, { x: 295, z: 0 });
  run(g, 0.2);
  assert.equal(a.gold, 95 + 150);
  // Kaster man oppdraget, må man fiske opp et nytt.
  a.task = { k: 'barrels', n: 5, have: 0, pay: 100 };
  g.dropTask(a.id);
  g.dropTask(a.id);
  assert.equal(a.task, null);
  assert.equal(run(g, 0.1).filter((e) => e[0] === 'q' && e[3] === 2).length, 1);
  // Sjøen fylles på med nye flasker.
  g.spawnTimer = 0;
  run(g, 14);
  assert.equal(g.bottles.size, 12);
}

// Bronse, sølv og gull: sølv er sjeldnere og betaler det dobbelte, gull er sjeldnest og betaler fire ganger så mye.
{
  const g = new Game();
  const a = g.addPlayer('A');
  a.missionAt = 1e9;
  const count = [0, 0, 0];
  g.bottles.clear();
  for (let i = 0; i < 4000; i++) g.spawnBottle(0);
  for (const b of g.bottles.values()) count[b.tier]++;
  assert.ok(count[2] > 150 && count[1] > 2 * count[2] && count[0] > 2 * count[1], `fordelingen er ${count}`);
  assert.ok(g.initMessage(a.id).bottles.every((b) => b[3] >= 0 && b[3] <= 2));
  // Mynter ligger ikke et sted på kartet, så lønnen er den samme hver gang.
  const pay = (tier) => {
    do g.newTask(a, tier);
    while (a.task.k !== 'coins');
    return a.task.pay;
  };
  assert.deepEqual([pay(0), pay(1), pay(2)], [80, 160, 320]);
  // Fargen på flaska følger med inn i oppdraget.
  g.bottles.clear();
  a.task = null;
  g.bottles.set(1e6, { id: 1e6, x: a.x, z: a.z, tier: 2 });
  g.updateMissions();
  assert.equal(a.task.tier, 2);
}

// Alle oppdragstyper kan deles ut, brev går til en øy et stykke unna, og større skuter får bedre betalt.
{
  const g = new Game();
  const a = g.addPlayer('A');
  a.score = 1e4;
  const seen = {};
  for (let i = 0; i < 300; i++) {
    g.newTask(a);
    const m = a.task;
    seen[m.k] = m;
    if (m.k === 'post') assert.ok(m.name && Math.hypot(m.x - a.x, m.z - a.z) > 200);
    assert.ok(m.pay >= 80 && Number.isFinite(m.pay));
  }
  assert.equal(Object.keys(seen).length, 6);
  const pay = seen.merchant.pay;
  a.st = shipStats([0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
  a.task = null;
  while (a.task?.k !== 'merchant') g.newTask(a);
  assert.ok(a.task.pay > pay * 2);
}

// Gulltransporten kommer etter en stund, er mye sterkere enn en galeon, angriper bare den som skyter på
// den, og slipper en formue når den synker.
{
  const g = new Game();
  const isGold = (s) => s.kind === 'g';
  assert.ok(![...g.ships.values()].some(isGold));
  run(g, 80);
  const gold = [...g.ships.values()].find(isGold);
  assert.ok(gold, 'den legger ut etter litt over et minutt');
  assert.ok([...g.ships.values()].some((s) => s.kind === 'n' && s.ai.escort === gold.id), 'marinen følger den');
  assert.ok(gold.st.maxHp > 3.5 * shipStats([5, 0, 0, 0, 0, 0, 0, 0, 0, 2]).maxHp);
  g.islands.length = 0;
  for (const s of [...g.ships.values()]) if (s !== gold) g.ships.delete(s.id);
  g.coins.clear();
  g.spawnTimer = -1e9;
  const a = g.addPlayer('A');
  a.score = 5000;
  a.missionAt = 1e9;
  Object.assign(gold, { x: 0, z: 0, rot: 0 });
  Object.assign(a, { x: 60, z: 0 });
  const shots = (ev) => ev.filter((e) => e[0] === 'b' && e[1] === gold.id).length;
  assert.equal(shots(run(g, 8)), 0, 'den lar fredelige skip være');
  g.damage(gold, 10, a.id);
  Object.assign(a, { x: gold.x + 45, z: gold.z, hp: 1e6 });
  assert.ok(shots(run(g, 15)) > 0, 'men svarer på angrep');
  Object.assign(a, { x: gold.x + 400, z: gold.z });
  const before = a.gold;
  g.damage(gold, 1e6, a.id);
  assert.equal(a.gold - before, 1500);
  const chests = [...g.coins.values()];
  assert.equal(chests.length, 30);
  assert.equal(chests.reduce((sum, c) => sum + c.v, 0), 1500);
  run(g, 230);
  assert.ok(![...g.ships.values()].some(isGold), 'det går lenge før neste');
  run(g, 15);
  assert.ok([...g.ships.values()].some(isGold));
}

// Øyene har ulik form, og skipene stopper ved den kystlinjen som tegnes: uansett retning, også i buktene.
{
  const islands = makeIslands();
  assert.equal(islands.length, 38);
  assert.ok(new Set(islands.map((o) => o.shape)).size >= 5 && new Set(islands.map((o) => o.land)).size >= 5);
  let bays = 0;
  for (const isl of islands) {
    for (let i = 0; i < 12; i++) {
      const g = new Game();
      g.ships.clear();
      g.barrels.clear();
      g.npcRespawns.length = 0;
      const a = g.addPlayer('A');
      for (const o of g.islands) o.rocks = []; // her gjelder det bare stranda
      [a.story.i, g.seas] = [STORY.length, 2]; // får seile i begge havene
      g.posts = [];
      const ang = (i / 12) * Math.PI * 2;
      const from = isl.r + 25;
      // Halvdelene av kanaløya nås ikke utenfra på den siden der den andre halvdelen ligger.
      if (isl.side && Math.cos(ang) * isl.side < 0.4) continue;
      Object.assign(a, { x: isl.x + Math.cos(ang) * from, z: isl.z + Math.sin(ang) * from, rot: Math.atan2(-Math.cos(ang), -Math.sin(ang)), speed: 0, missionAt: 1e9 });
      g.setInput(a.id, 1, 0, false, false);
      run(g, 14);
      const bow = [a.x + Math.sin(a.rot) * 6.5, a.z + Math.cos(a.rot) * 6.5];
      const { d } = shoreDist(isl, ...bow);
      assert.ok(d > 1 && d < 4, `${isl.name}: baugen står ${d.toFixed(1)} m fra stranda`);
      if (Math.hypot(bow[0] - isl.x, bow[1] - isl.z) < isl.r * 0.65) bays++;
      g.setInput(a.id, -1, 0, false, false);
      run(g, 4);
      assert.equal(a.aground, 0, `${isl.name}: skipet kommer løs igjen`);
    }
  }
  assert.ok(bays > 15, 'man kan seile inn i buktene');
}

// Moment: i en skarp sving glir skipet videre dit det var på vei, retter seg så inn, og siger lenge uten seil.
{
  const g = new Game();
  g.islands.length = 0;
  g.ships.clear();
  g.npcRespawns.length = 0;
  g.wind = g.windTarget = 0;
  g.windHold = 1e9;
  const a = g.addPlayer('A');
  Object.assign(a, { x: 0, z: -300, rot: 0 });
  g.setInput(a.id, 1, 0, false, false);
  run(g, 6);
  g.setInput(a.id, 1, 1, false, false);
  run(g, 1.5);
  assert.ok(a.rot > 0.8 && a.slip < -3 && a.slip > -12, `skrens ${a.slip}`);
  assert.ok(a.speed > 10, 'farten er med gjennom svingen');
  g.setInput(a.id, 1, 0, false, false);
  run(g, 3);
  assert.ok(Math.abs(a.slip) < 0.5 && Math.abs(a.yaw) < 0.01, 'kjølen får tak igjen');
  g.setInput(a.id, 0, 0, false, false);
  run(g, 3);
  assert.ok(a.speed > 5, 'skipet siger videre uten seil');
}

// Marinen ruster opp mot den sterkeste piraten, men slåss med en ny spiller som om den var rustet for hen.
{
  const g = new Game();
  g.islands.length = 0;
  const strong = g.addPlayer('Sterk', { lv: [5, 5, 4, 5, 5, 5, 0, 0, 0, 2], gold: 0, score: 9000 });
  const fresh = g.addPlayer('Ny', { lv: [], gold: 0, score: 200 });
  for (let i = 0; i < 60; i++) g.refitNavy();
  const navy = [...g.ships.values()].find((s) => s.kind === 'n');
  assert.ok(navy.st.cannons >= 8 && navy.st.maxHp > 300, 'marinen er rustet for den sterke');
  const base = shipStats([3, 2, 0, 3, 1, 2]);
  const volley = (to) => (navy.st.cannons * g.fitDamage(to, navy.st.damage, navy.id)) / navy.st.reload;
  assert.ok(volley(fresh) < 1.35 * ((base.cannons * base.damage) / base.reload), 'den nye møter en passe bredside');
  assert.ok(volley(strong) > 4 * volley(fresh), 'den sterke får full bredside');
  const hits = (by, st) => navy.st.maxHp / g.fitDamage(navy, st.damage, by.id);
  assert.ok(Math.abs(hits(fresh, fresh.st) - g.fitFor(fresh, navy).maxHp / fresh.st.damage) < 0.01, 'og trenger ikke flere treff enn før');
  assert.ok(g.bounty(navy, fresh) < g.bounty(navy, strong));
  const merchant = [...g.ships.values()].find((s) => s.kind === 'm');
  assert.equal(g.fitDamage(merchant, 10, fresh.id), 10);
}

// Historien: hvert steg kan gjøres, fører til det neste, og huskes når man kommer tilbake. Spilles én gang for
// hvert sett med valg.
const quiet = (g) => {
  for (const s of [...g.ships.values()]) if (s.kind !== 'p' && s.kind !== 'b') g.ships.delete(s.id);
  g.npcRespawns.length = 0;
};
const next = (g, a) => {
  a.missionAt = 0;
  g.updateMissions();
  return a.mission;
};
const foes = (g) => [...g.ships.values()].filter((s) => s.kind === 'b' && s.ai.prey);
const place = (g, a, p) => {
  Object.assign(a, { x: p.x, z: p.z });
  g.updateMissions();
};
for (const answer of [0, 1]) {
  let g = new Game();
  let a = g.addPlayer('A');
  g.bottles.clear();
  const seen = { choices: 0, chases: 0, cargo: 0, haste: 0, shadow: 0, escort: 0, posts: 0, capture: 0, race: 0, defend: 0, sink: 0, navy: 0, mates: 0 };
  a.gold = a.score = 1000;
  for (let turn = 0; a.story.i < STORY.length; turn++) {
    assert.ok(turn < 180, 'historien går i ring');
    quiet(g);
    a.x = a.z = 895; // langt fra alt
    let m = next(g, a);
    const { i } = a.story;
    const step = storyStep(m);
    const where = `steg ${i} (${m.k})`;
    assert.ok(CAST[step.who] && step.text && (step.say || step.cargo || m.k === 'galleon' || STORY[i].choice), `${where} mangler tekst`);
    assert.ok(!/\{(?!navn\})|undefined/.test(step.say || ''), `${where}: ${step.say}`);
    if (step.to || step.at) assert.ok(g.islands.some((o) => o.name === (step.to || step.at)), `ukjent øy i ${where}`);
    if (turn % 3 === 2) {
      // Koble fra og til: samme steg og samme valg, og fienden dobles ikke.
      const save = JSON.parse(JSON.stringify(saveOf(a)));
      g.removePlayer(a.id);
      assert.equal(foes(g).length, 0, 'fienden går når spilleren går');
      g = new Game();
      g.bottles.clear();
      a = g.addPlayer('A', { ...save, lv: savedLevels(save.keys, save.lv) });
      quiet(g);
      a.x = a.z = 895;
      m = next(g, a);
      assert.deepEqual([m.st, m.k], [i, step.k]);
      assert.deepEqual(saveOf(a), save);
    }
    const gold = a.gold;
    if (m.k === 'choice') {
      const o = step.options[answer];
      a.hp = 1;
      g.choose(a.id, 7); // finnes ikke
      g.choose(a.id, answer);
      assert.equal(a.gold, gold + (o.gold || 0));
      assert.equal(a.hp, o.repair ? a.st.maxHp : 1);
      assert.ok(a.story.picks.includes(o.flag) && a.mission.k !== 'choice' && a.story.i === i);
      g.choose(a.id, 1 - answer);
      assert.ok(!a.story.picks.includes(step.options[1 - answer].flag), 'valget kan ikke gjøres om');
      seen.choices++;
      continue;
    }
    assert.equal(a.hunted, step.hunted || 0);
    if (step.chase) {
      // Forfølgerne dukker opp et stykke ut i turen, eller etter en stund, og bare én gang.
      const before = foes(g).length;
      g.updateMissions();
      assert.equal(foes(g).length, before);
      const k = 1 - 130 / Math.hypot(m.x - a.x, m.z - a.z);
      if (m.r) Object.assign(a, { x: m.x + (895 - m.x) * k, z: m.z + (895 - m.z) * k });
      else g.time += 16;
      g.updateMissions();
      g.updateMissions();
      const chasers = foes(g).filter((s) => s.ai.chase);
      assert.deepEqual(chasers.map((s) => s.name), step.chase.ships, where);
      assert.ok(chasers.every((s) => Math.hypot(s.x - a.x, s.z - a.z) > 140), 'de kommer ikke rett i fanget');
      // Å senke en forfølger er ikke det samme som å senke skipet man leter etter.
      g.damage(chasers[0], 1e6, a.id);
      assert.ok(!m.done && a.story.i === i, where);
      a.gold = gold;
      seen.chases++;
    }
    if (step.cargo) {
      // Senket med last: den ligger igjen der, også etter en frakobling, og så går turen videre.
      const at = [a.x, a.z];
      a.hp = 1;
      g.damage(a, 5, 0);
      assert.equal(foes(g).length, 0, 'forfølgerne gir seg');
      a.respawnAt = 0;
      g.respawn(a);
      a.x = a.z = -895;
      m = next(g, a);
      assert.ok(m.lost && m.k === 'treasure' && Math.hypot(m.x - at[0], m.z - at[1]) < 1 && storyStep(m).text, where);
      assert.deepEqual(savedStory(JSON.parse(JSON.stringify(a.story))), a.story);
      place(g, a, m);
      assert.equal(a.story.lost, null);
      assert.equal(a.story.i, i, 'steget er ikke gjort ennå');
      m = next(g, a);
      assert.deepEqual([m.k, m.st, m.lost], ['go', i, undefined]);
      seen.cargo++;
    }
    const before = a.gold;
    if (m.k === 'sink') {
      // Man må ligge i ro ved korset i flere sekunder på rad. Så synker skuta, og Havet tar ingenting.
      seen.sink++;
      const wait = (x, speed) => {
        Object.assign(a, { x: m.x + x, z: m.z, speed });
        g.time += 1.01;
        g.updateMissions();
      };
      wait(0, 0);
      wait(0, 10);
      assert.equal(m.have, 0, 'skuta er i fart');
      wait(0, 0);
      wait(60, 0);
      assert.equal(m.have, 0, 'for langt unna korset');
      for (let k = 0; k < m.n; k++) wait(0, 0);
      assert.ok(a.dead && a.gold === before + step.pay, where);
      a.respawnAt = 0;
      g.respawn(a);
    } else if (m.r) {
      if (step.haste) {
        seen.haste++;
        if (answer) g.time = m.until + 1;
      }
      const isl = g.islands.find((o) => o.name === step.to);
      place(g, a, isl ? { x: isl.x + isl.r + 10, z: isl.z } : m);
      assert.equal(a.gold - before, step.pay + (step.haste && !answer ? step.haste : 0), `${where}: feil betaling`);
    } else if (m.k === 'hunt') {
      const boss = g.ships.get(m.ship);
      assert.equal(boss.name, step.ship.name);
      if (step.ship.mirror) assert.deepEqual([boss.st.cls, boss.color], [a.st.cls, a.color], 'en skute lik din egen');
      if (step.ship.mirror) assert.equal(boss.lv[SHIP], a.lv[SHIP]);
      // Den går løs på spilleren den venter på, men lar andre være i fred.
      const other = g.addPlayer('B', { lv: [], gold: 0, score: 5000 });
      Object.assign(other, { x: boss.x + 40, z: boss.z });
      boss.rot = 0;
      g.think(boss);
      const calm = boss.input.th;
      Object.assign(a, { x: boss.x - 40, z: boss.z });
      g.think(boss);
      assert.ok(calm < 0.6 && boss.input.th > 0.6, `${boss.name} jakter på feil skip`);
      // Venner følger spilleren og skyter bare på fiendene.
      const mates = foes(g).filter((s) => s.ai.mate);
      assert.deepEqual(mates.map((s) => s.name), (step.friends || []).map((o) => o.name));
      for (const mate of mates) {
        seen.mates++;
        Object.assign(mate, { x: boss.x + 30, z: boss.z });
        g.think(mate);
        assert.equal(mate.ai.target, boss.id);
        assert.ok(g.harms({ owner: mate.id }, boss) && !g.harms({ owner: mate.id }, a) && !g.harms({ owner: a.id }, mate));
        assert.equal(g.fitDamage(boss, 50, mate.id), 10);
      }
      g.damage(boss, 1e6, i % 2 ? a.id : other.id);
      // «The Bottom Line» dukker opp igjen som en ny skute til alle er senket.
      for (let k = 1; k < m.n; k++) {
        assert.ok(!m.done && a.story.have === k && a.mission === m);
        const again = g.ships.get(m.ship);
        assert.deepEqual([again.name, again.lv[SHIP], foes(g).length], [step.ship.name, step.ship.forms[k], 1]);
        assert.ok(Math.hypot(again.x - boss.x, again.z - boss.z) < 1);
        g.damage(again, 1e6, a.id);
      }
      g.removePlayer(other.id);
      assert.equal(g.npcRespawns.length, 0, 'fienden kommer ikke tilbake');
      assert.ok(a.gold >= before + step.pay, `${where}: feil betaling`);
    } else if (m.k === 'galleon') {
      g.updateMissions();
      assert.equal(a.story.i, i, 'korvetten duger ikke');
      // Den ene kjøper galeon og den andre fregatt. Alt over korvetten duger.
      const k = SHIPS.findIndex((o) => o.key === ['galleon', 'frigate'][answer]);
      a.gold += SHIPS[k].cost;
      g.inYard = () => true;
      g.sail(a.id, k);
      delete g.inYard;
      assert.equal(a.st.cls, SHIPS[k].cls);
      g.updateMissions();
    } else if (m.k === 'shadow') {
      seen.shadow++;
      const ship = g.ships.get(m.ship);
      const at = (d) => {
        Object.assign(a, { x: ship.x + d, z: ship.z });
        g.time += 1.01;
        g.updateMissions();
      };
      for (let k = 0; k < 5; k++) at(100);
      assert.deepEqual([m.have, m.near, a.story.have], [5, 0, 5]);
      at(400);
      assert.deepEqual([m.have, m.near], [5, -1]);
      at(20);
      assert.deepEqual([m.have, m.near, a.story.have], [2, 1, 2]);
      g.smoke.push({ x: ship.x + 10, z: ship.z, r: 13, until: g.time + 1e3, owner: a.id });
      at(20);
      assert.deepEqual([m.have, m.near], [3, 0], 'i røyken kan man være så nær man vil');
      g.smoke.length = 0;
      assert.ok(!g.harms({ owner: a.id }, ship) && g.fitDamage(ship, 50, a.id) === 0);
      while (!m.done) at(100);
    } else if (m.k === 'escort') {
      // Skipet venter på spilleren, angripes i bølger, og er framme ved øya.
      seen.escort++;
      let ship = g.ships.get(m.ship);
      const { goal } = ship.ai;
      assert.equal(goal.name, step.to);
      g.think(ship);
      assert.equal(ship.input.th, 0);
      Object.assign(a, { x: ship.x + 60, z: ship.z });
      g.think(ship);
      assert.equal(ship.input.th, 0.5);
      // Synker det, begynner steget på nytt.
      g.damage(ship, 1e6, 0);
      assert.ok(a.story.i === i && !foes(g).length && g.npcRespawns.length === 0);
      m = next(g, a);
      ship = g.ships.get(m.ship);
      assert.deepEqual([m.st, m.done, ship.name], [i, undefined, step.ship.name]);
      const from = { x: ship.x, z: ship.z };
      const near = goal.r + 76;
      const far = Math.hypot(goal.x - from.x, goal.z - from.z);
      const sail = (k) => {
        const f = ((far - near) * k) / far;
        Object.assign(ship, { x: from.x + (goal.x - from.x) * f, z: from.z + (goal.z - from.z) * f });
        Object.assign(a, { x: ship.x + 60, z: ship.z });
        g.updateMissions();
      };
      sail(0.05);
      const raiders = () => foes(g).filter((s) => s.ai.mark === ship.id);
      assert.equal(raiders().length, 0);
      sail(0.9);
      g.updateMissions();
      assert.deepEqual(raiders().map((s) => s.name), step.waves.flat());
      const [raider] = raiders();
      Object.assign(raider, { x: ship.x + 20, z: ship.z });
      g.think(raider);
      assert.equal(raider.ai.target, ship.id);
      assert.ok(g.harms({ owner: raider.id }, ship) && g.fitDamage(ship, 50, raider.id) === 22.5);
      // Synker spilleren, drar angriperne, og skipet venter.
      g.damage(a, 1e6, 0);
      assert.ok(!raiders().length && g.ships.get(m.ship) === ship && !m.done);
      a.respawnAt = 0;
      g.respawn(a);
      a.gold = before;
      sail(1.02);
      assert.ok(!foes(g).length && ship.ai.leaveAt, 'skipet blir liggende litt');
    } else if (m.k === 'capture') {
      // Skipet kan ikke senkes. Når det har gitt seg, tas det ved å ligge inntil.
      seen.capture++;
      const ship = g.ships.get(m.ship);
      const by = (d) => {
        Object.assign(a, { x: ship.x + d, z: ship.z });
        g.time += 1.01;
        g.updateMissions();
      };
      by(8);
      assert.equal(m.have, 0, 'det har ikke gitt seg ennå');
      g.damage(ship, 1e6, a.id);
      g.damage(ship, 1e6, a.id);
      assert.ok(g.ships.has(ship.id) && ship.hp > 0 && m.near === 2 && !g.harms({ owner: a.id }, ship));
      g.think(ship);
      assert.deepEqual([ship.input.th, ship.input.fl], [0, false]);
      by(100);
      assert.equal(m.have, 0, 'for langt unna');
      while (!m.done) by(8);
      assert.equal(a.gold - before, step.pay);
    } else if (m.k === 'race') {
      // Den andre venter ved start. Er den først i mål, begynner det på nytt.
      seen.race++;
      const goal = g.islands.find((o) => o.name === step.to);
      const start = () => {
        const ship = g.ships.get(a.mission.ship);
        g.think(ship);
        assert.deepEqual([ship.input.th, a.mission.r], [0, undefined]);
        Object.assign(a, { x: ship.x + 60, z: ship.z });
        g.updateMissions();
        g.think(ship);
        assert.ok(ship.input.th > 0.3 && a.mission.r > 0);
        return ship;
      };
      Object.assign(start(), { x: goal.x + goal.r, z: goal.z });
      g.updateMissions();
      assert.ok(m.done && a.story.i === i, 'tapte');
      a.x = a.z = 895;
      m = next(g, a);
      start();
      Object.assign(a, { x: goal.x + goal.r + 10, z: goal.z });
      g.updateMissions();
      assert.equal(a.gold - before, step.pay);
    } else if (m.k === 'defend') {
      // Bølgene kommer når den forrige er senket, og tellingen huskes når man synker eller kobler fra.
      seen.defend++;
      const raiders = () => foes(g).filter((s) => s.ai.mark);
      const near = () => {
        const ship = g.ships.get(a.mission.ship);
        Object.assign(a, { x: ship.x + 60, z: ship.z });
        g.updateMissions();
        g.updateMissions();
      };
      g.updateMissions();
      assert.equal(raiders().length, 0, 'de venter til spilleren er framme');
      near();
      assert.deepEqual(raiders().map((s) => s.name), step.waves[0]);
      g.think(g.ships.get(m.ship));
      assert.equal(g.ships.get(m.ship).input.th, 0);
      g.damage(raiders()[0], 1e6, a.id);
      near();
      assert.deepEqual([m.have, raiders().map((s) => s.name)], [1, step.waves[1]]);
      g.damage(raiders()[0], 1e6, a.id);
      const gold = a.gold;
      g.damage(a, 1e6, 0);
      assert.equal(raiders().length, 0);
      a.respawnAt = 0;
      g.respawn(a);
      a.gold = gold;
      near();
      assert.deepEqual([m.have, raiders().map((s) => s.name)], [2, [step.waves[1][1]]]);
      const back = savedStory(JSON.parse(JSON.stringify(a.story)));
      assert.equal(back.have, 2);
      while (!m.done) {
        g.damage(raiders()[0], 1e6, a.id);
        if (!m.done) near();
      }
      assert.equal(m.have, step.waves.flat().length);
    } else if (m.k === 'posts') {
      seen.posts++;
      for (let k = 0; k < m.n; k++) g.hitPost(g.posts[k], { id: 0, owner: a.id, kind: 0, dmg: 99, x: 0, y: 1, z: 0 });
    } else {
      if (m.k === 'navy') seen.navy++;
      for (let k = 0; k < m.n; k++) g.progress(a, m.k);
      assert.ok(a.gold >= before + step.pay, `${where}: feil betaling`);
    }
    assert.equal(a.story.i, i + 1, `${where} ble ikke fullført`);
  }
  assert.deepEqual(seen, { choices: 10, chases: answer ? 9 : 10, cargo: 5, haste: 8, shadow: 3, escort: 4, posts: 1, capture: 1, race: 1, defend: 1, sink: 1, navy: 1, mates: 3 });
  assert.equal(next(g, a), null, 'historien er ferdig');
  assert.ok(CAST[ENDINGS[a.story.picks.at(-1)].who]);
  assert.equal(g.meta(a).t, 2 ** 18 - 1);
  assert.deepEqual(STORY.filter((s) => s.prize !== undefined).map((s) => s.prize), TROPHIES.map((_, n) => n));
  assert.deepEqual(STORY.filter((s) => s.lastWords).map((s) => [s.book, s.chapter]), [[1, 9], [2, 9]]);
  for (const s of STORY.filter((o) => o.ends)) assert.equal(s.ends.filter((flag) => ENDINGS[flag] && a.story.picks.includes(flag)).length, 1);
}

// Har man galeonen fra før, hopper historien over det steget. Setningene i 5.3 følger valgene.
{
  const g = new Game();
  const i = STORY.findIndex((s) => s.k === 'galleon');
  const a = g.addPlayer('A', { lv: [0, 0, 0, 0, 0, 0, 0, 0, 0, 2], gold: 0, score: 0, story: { v: 2, i, picks: ['lie', 'slap'] } });
  assert.equal(next(g, a).st, i + 1);
  const st = STORY.findIndex((s) => s.lines);
  assert.match(storyStep({ st, pk: ['lie', 'slap'] }).say, /heavy\. You lied to Betty, .* You slapped my hand away, and it still stings\. Show me/);
  assert.match(storyStep({ st, pk: ['honest', 'truce'] }).say, /heavy\. You told Betty the truth, .* You took my hand, and still here we are\. Show me/);
}

// Lagringer fra den forrige historien begynner på den nye, men beholder gullet. Rusk i lagringen vaskes bort.
{
  const g = new Game();
  const none = { v: 2, i: 0, have: 0, picks: [], lost: null };
  assert.deepEqual(g.addPlayer('C', { lv: [1], gold: 5, score: 5 }).story, none);
  const old = g.addPlayer('D', { lv: [1], gold: 5, score: 5, story: { i: 9, have: 7, picks: ['del'], via: 'kurer', lost: { x: 1, z: 1 } } });
  assert.deepEqual([old.story, old.gold, next(g, old).k], [none, 5, 'coins']);
  assert.equal(trophies(savedStory({ v: 2, i: 4 })), 1);
  assert.deepEqual(savedStory({ v: 2, i: 'x', have: -2, picks: ['lie', 'tull', 3], lost: { x: 'a', z: 1 } }), { ...none, picks: ['lie'] });
}

// Marinen lar en fredelig spiller være, men ikke den historien har gjort ettersøkt.
{
  const g = new Game();
  g.islands.length = 0;
  const a = g.addPlayer('A');
  const n = [...g.ships.values()].find((s) => s.kind === 'n');
  for (const s of [...g.ships.values()]) if (s !== a && s !== n) g.ships.delete(s.id);
  Object.assign(n, { x: 0, z: 0, rot: 0 });
  Object.assign(a, { x: 0, z: 400 });
  g.think(n);
  assert.ok(n.input.th < 1);
  a.hunted = 4;
  g.think(n);
  assert.ok(n.input.th > 0.9 || g.fitFor(a).maxSpeed / n.st.maxSpeed === n.input.th, 'jakten er i gang');
}

// Allianse: begge må ville. Da biter verken kuler, ramming, tønner eller olje, og man kan sende gull.
{
  const g = new Game();
  g.islands.length = 0;
  g.ships.clear();
  g.barrels.clear();
  g.npcRespawns.length = 0;
  g.coins.clear();
  g.spawnTimer = -1e9;
  const [ka, kb] = ['a'.repeat(32), 'b'.repeat(32)];
  const a = g.addPlayer('A', { lv: [], gold: 300, score: 300 }, ka);
  let b = g.addPlayer('B', { lv: [], gold: 0, score: 0 }, kb);
  a.missionAt = b.missionAt = 1e9;
  const broadside = () => {
    Object.assign(a, { x: 0, z: 0, rot: 0, speed: 0, reloadL: 0, hp: 100 });
    Object.assign(b, { x: 25, z: 0, rot: 0, speed: 0, hp: 100 });
    g.setInput(a.id, 0, 0, true, false);
    g.tick(0.05);
    g.setInput(a.id, 0, 0, false, false);
    run(g, 2);
    return 100 - b.hp;
  };
  assert.ok(broadside() > 0);
  g.setAlly(a.id, b.id, true);
  assert.deepEqual([g.meta(a).a, g.meta(b).a], [[b.id], []]);
  assert.ok(!g.allied(a.id, b.id) && broadside() > 0, 'et spørsmål er ikke nok');
  g.giveGold(a.id, b.id, 50);
  assert.equal(b.gold, 0);
  g.setAlly(b.id, a.id, true);
  assert.ok(g.allied(a.id, b.id) && g.allied(b.id, a.id));
  assert.equal(broadside(), 0);
  // Ramming
  Object.assign(a, { x: 0, z: -20, rot: 0, speed: 16 });
  Object.assign(b, { x: 0, z: 0, rot: Math.PI / 2, speed: 0 });
  run(g, 2);
  assert.deepEqual([a.hp, b.hp], [100, 100]);
  // Krutttønne og brennende olje
  Object.assign(a, { x: 300, z: 0 });
  const mine = { id: g.nextId++, x: b.x, z: b.z, owner: a.id, armAt: 0, until: 1e9, dmg: 60 };
  g.mines.set(mine.id, mine);
  g.oil.push({ x: b.x, z: b.z, r: 6, until: g.time + 3, owner: a.id });
  run(g, 1);
  assert.ok(b.hp === 100 && g.mines.size === 1);
  // Gull: bare det man har, og det teller ikke som plyndret
  for (const bad of [-5, 0, 0.5, NaN, '1e9', 301]) g.giveGold(a.id, b.id, bad);
  assert.equal(b.gold, 0);
  g.giveGold(a.id, b.id, 250);
  assert.deepEqual([a.gold, b.gold, a.score, b.score], [50, 250, 300, 0]);
  // Alliansen og gullet holder når den ene kobler fra og til, og nøklene lekker aldri.
  const save = JSON.parse(JSON.stringify(saveOf(b)));
  g.removePlayer(b.id);
  assert.deepEqual(g.meta(a).a, []);
  b = g.addPlayer('B', save, kb);
  assert.ok(g.allied(a.id, b.id));
  assert.deepEqual([b.gold, b.score], [250, 0]);
  a.dirty = true;
  g.tick(0.05);
  assert.ok(!/a{32}|b{32}/.test(JSON.stringify([g.snapshot(), g.initMessage(a.id)])));
  // Et brudd gjelder begge veier, og da er tønna farlig igjen.
  g.mines.clear();
  g.oil.length = 0;
  g.setAlly(b.id, a.id, false);
  assert.ok(!a.pals.size && !b.pals.size);
  b.missionAt = 1e9;
  assert.ok(broadside() > 0);
  g.setAlly(a.id, a.id, true);
  g.setAlly(a.id, 99999, true);
  assert.equal(a.pals.size, 0);
}

// Historien og de vanlige oppdragene går hver for seg: å kaste eller fullføre et oppdrag rører aldri historien.
for (let i = 0; i < STORY.length; i++) {
  const g = new Game();
  const a = g.addPlayer('A', { lv: [], gold: 0, score: 0, story: { v: 2, i, have: 1, picks: [] } });
  a.missionAt = 0;
  a.tailAt = Infinity; // skygging teller av seg selv når skuta tilfeldigvis ligger riktig
  g.updateMissions();
  const step = a.mission;
  assert.equal(step.st, i);
  if (step.done) continue; // en sjelden gang settes skuta ut rett oppå skatten
  for (let n = 0; n < 20; n++) {
    g.newTask(a);
    assert.ok(a.task.st === undefined && a.task.k !== step.k);
    g.dropTask(a.id);
    assert.ok(a.mission === step && !a.task);
  }
  g.newTask(a);
  a.task.have = a.task.n - 1;
  g.advance(a, a.task);
  assert.ok(a.task.done && a.mission === step && !step.done && a.story.i === i && a.story.have === 1);
}

// Det samme kan telle begge steder.
{
  const g = new Game();
  const a = g.addPlayer('A');
  a.missionAt = 0;
  g.updateMissions();
  a.task = { k: a.mission.k, n: 5, have: 0, pay: 100 };
  const had = a.mission.have;
  g.progress(a, a.mission.k);
  assert.deepEqual([a.mission.have, a.task.have], [had + 1, 1]);
}

// The Other Half: stengt til bok én er ferdig, og med sterkere skip som holder seg der.
{
  const g = new Game();
  const inFar = (list) => [...list.values()].filter((o) => o.x > WORLD);
  const a = g.addPlayer('A', { lv: [4, 4, 3, 4, 4, 4, 0, 0, 0, 2], gold: 0, score: 9000 });
  const go = () => Object.assign(a, { x: WORLD - 8, z: 0, rot: Math.PI / 2, speed: 10, slip: 0, aground: 0, hp: a.st.maxHp, missionAt: Infinity });
  g.islands.length = 0;
  g.setInput(a.id, 1, 0, false, false);
  go();
  run(g, 3);
  assert.equal(a.x, WORLD, 'grensen er stengt');
  assert.equal(inFar(g.ships).length + inFar(g.coins).length + inFar(g.barrels).length, 0, 'og det er tomt bak den');

  a.story.i = STORY.length;
  go();
  run(g, 4);
  assert.ok(a.x > WORLD + 10, 'grensen er åpen etter bok én');
  const kinds = inFar(g.ships).map((s) => s.kind);
  assert.deepEqual([kinds.filter((k) => k === 'm').length, kinds.filter((k) => k === 'n').length], [8, 5]);
  assert.ok(inFar(g.coins).length > 100 && inFar(g.bottles).length >= 7); // skipet kan ha plukket opp en på veien inn
  for (let i = 0; i < 40; i++) g.refitNavy();
  const pair = (kind) => [0, 1].map((sea) => [...g.ships.values()].find((s) => s.kind === kind && s.sea === sea));
  const [m0, m1] = pair('m');
  assert.ok(m1.st.maxHp > 3 * m0.st.maxHp && g.bounty(m1, a) > 3 * g.bounty(m0, a), 'handelsskipene tåler og frakter mye mer');
  const [n0, n1] = pair('n');
  const power = (s) => (s.st.cannons * g.fitDamage(a, s.st.damage, s.id)) / s.st.reload;
  assert.ok(power(n1) > 1.2 * power(n0) && g.fitFor(a, n1).maxHp > g.fitFor(a, n0).maxHp && g.bounty(n1, a) > g.bounty(n0, a), 'marinen er sterkere');
  const [g0, g1] = [0, 1].map((sea) => g.spawnNpc('g', sea));
  assert.ok(g1.st.maxHp > 1.3 * g0.st.maxHp && g1.st.cannons >= g0.st.cannons && g.bounty(g1, a) > 2 * g.bounty(g0, a));
  g.leave(g0.id);
  g.leave(g1.id);

  Object.assign(a, { x: 1500, z: 0 });
  for (let i = 0; i < 20; i++) {
    g.newTask(a);
    assert.ok(!a.task.r || a.task.x > WORLD, 'oppdragene derfra blir i det havet');
  }
  g.respawn(a);
  assert.ok(a.x > WORLD, 'man dukker opp igjen i samme hav');
  for (let i = 0; i < 1200; i++) {
    a.hp = a.st.maxHp;
    g.tick(0.05);
  }
  for (const s of g.ships.values()) if (s.kind !== 'p') assert.equal(Number(s.x > WORLD), s.sea, 'skipene holder seg i sitt eget hav');
}

// Skjærene ligger i sjøen, klar av alle øyene, og kanalen kan seiles gjennom med den største skuta.
{
  const islands = makeIslands();
  const rocks = islands.flatMap((o) => o.rocks);
  assert.ok(rocks.length > 100 && islands.every((o) => o.rocks.length >= 3));
  const depth = (x, z) => Math.min(...islands.map((o) => (Math.hypot(o.x - x, o.z - z) > o.r + 60 ? 60 : shoreDist(o, x, z).d)));
  for (const k of rocks) assert.ok(depth(k.x, k.z) > k.r * 0.5, 'et skjær ligger på land');
  for (const p of islands.flatMap((o) => o.loot || [])) assert.ok(depth(p.x, p.z) > 3 && rocks.every((k) => Math.hypot(k.x - p.x, k.z - p.z) > k.r + 1), 'kistene kan nås');
  for (const p of islands.flatMap((o) => o.posts || [])) assert.ok(depth(p.x, p.z) < -3, 'vaktpostene står på land');
  // Flommer sjøen fra nord til sør, med seks meter klaring til alt?
  const open = (x, z) => depth(x, z) > 6 && rocks.every((k) => Math.hypot(k.x - x, k.z - z) > k.r + 6);
  const seen = new Set();
  const queue = [[0, -170]];
  let through = false;
  while (queue.length && !through) {
    const [x, z] = queue.pop();
    const key = `${x},${z}`;
    if (seen.has(key) || Math.abs(x) > 40 || Math.abs(z) > 176 || !open(NARROWS.x + x, NARROWS.z + z)) continue;
    seen.add(key);
    through = z >= 170;
    queue.push([x + 2, z], [x - 2, z], [x, z - 2], [x, z + 2]);
  }
  assert.ok(through, 'kanalen er sperret');
}

// Å gå på land eller på et skjær koster skrog, mest i stor fart og mest på skjær. Så kan man rygge seg løs.
{
  const crash = (speed, rock) => {
    const g = new Game();
    g.ships.clear();
    g.posts = [];
    const a = g.addPlayer('A');
    a.missionAt = Infinity;
    const isl = g.islands.find((o) => o.name === 'Sugarloaf');
    const k = isl.rocks[0];
    // Kom rett mot land fra øst, eller mot skjæret utenfra.
    const to = rock ? k : { x: isl.x, z: isl.z };
    const out = rock ? Math.atan2(k.z - isl.z, k.x - isl.x) : 0;
    if (!rock) isl.rocks = [];
    const from = rock ? k.r + 14 : isl.r + 16;
    Object.assign(a, { x: to.x + Math.cos(out) * from, z: to.z + Math.sin(out) * from, speed });
    a.rot = Math.atan2(to.x - a.x, to.z - a.z);
    let ev = [];
    for (let i = 0; i < 300 && !a.aground; i++) {
      a.speed = speed;
      ev = ev.concat(run(g, 0.05));
    }
    assert.equal(a.aground, 1);
    const hits = ev.filter((e) => e[0] === 'w' && e[1] === a.id);
    assert.equal(hits.length, 1);
    const lost = a.st.maxHp - a.hp;
    assert.equal(lost, hits[0][4]);
    g.setInput(a.id, 1, 0, false, false);
    run(g, 3);
    assert.equal(a.st.maxHp - a.hp <= lost, true, 'å stå på grunn koster ikke mer');
    g.setInput(a.id, -1, 0, false, false);
    run(g, 6);
    assert.equal(a.aground, 0, 'ryggen kommer man seg løs');
    return lost;
  };
  const [slow, fast, rock] = [crash(5, false), crash(16, false), crash(16, true)];
  assert.ok(slow >= 1 && fast > slow && rock > fast, `${slow} ${fast} ${rock}`);
}

// Tollvokterne skyter på spillere i kanalen, ikke på dem utenfor, og kan skytes ut en stund.
{
  const g = new Game();
  g.ships.clear();
  g.npcRespawns.length = 0;
  const a = g.addPlayer('A');
  a.missionAt = Infinity;
  const stay = (x, z, sec) => {
    let ev = [];
    for (let t = 0; t < sec; t += 0.5) {
      Object.assign(a, { x, z, speed: 0, rot: 0, hp: a.st.maxHp });
      ev = ev.concat(run(g, 0.5));
    }
    return ev;
  };
  assert.equal(stay(NARROWS.x, NARROWS.z + 260, 10).some((e) => e[0] === 'b'), false);
  const ev = stay(NARROWS.x, NARROWS.z - 14, 20);
  assert.ok(ev.some((e) => e[0] === 'b' && e[1] <= -100), 'de skyter');
  assert.ok(ev.some((e) => e[0] === 'h' && e[6] === a.id), 'og treffer');
  assert.equal(g.stars(a), 0);
  // En helt ny skute kan skyte ut en post med bredsiden.
  const near = g.posts[4];
  for (let t = 0; t < 30 && !near.downUntil; t += 0.5) {
    g.setInput(a.id, 0, 0, true, true);
    stay(near.x - 31, near.z, 0.5);
  }
  assert.ok(near.downUntil, 'vaktposten kan treffes fra kanalen');
  near.downUntil = 0;
  const post = g.posts[0];
  const gold = a.gold;
  for (let i = 0; i < 9 && !post.downUntil; i++) g.hitPost(post, { id: 0, owner: a.id, kind: 0, dmg: 10, x: 0, y: 1, z: 0 });
  assert.equal(a.gold, gold + 15);
  assert.deepEqual(g.initMessage(a.id).down, [0]);
  Object.assign(a, { x: 0, z: 0 });
  g.time = post.downUntil + 1;
  g.events.length = 0;
  g.updatePosts(0.05);
  assert.deepEqual(g.events.find((e) => e[0] === 'p'), ['p', 0, 1]);
  // Tapt last som ligger inne på en ny øy, drives ut på åpent hav, og ingen post går til kanaløya.
  const step = STORY.findIndex((x) => x.cargo);
  Object.assign(a.story, { i: step, lost: { x: 620, z: 480 } });
  g.storyMission(a);
  assert.equal(a.mission.lost, 1);
  assert.ok(g.islands.every((o) => shoreDist(o, a.mission.x, a.mission.z).d > 0));
  for (let i = 0; i < 200; i++) {
    g.newTask(a);
    assert.ok(!/Narrows/.test(a.task.name || ''));
  }
  // Kistene ligger i kanalen, og kommer tilbake en stund etter at de er tatt.
  const chest = g.loot[0];
  assert.equal(g.coins.get(chest.id).v, 120);
  Object.assign(a, { x: chest.x, z: chest.z });
  g.collectCoins();
  g.updateLoot();
  assert.equal(g.coins.has(chest.id), false);
  g.time += 241;
  g.updateLoot();
  assert.ok(g.coins.has(chest.id));
}

// De to øverste nivåene krever materialer: to og så fire. En korvett når aldri så høyt.
{
  const g = openShop();
  const a = g.addPlayer('A');
  a.gold = 1e6;
  UPGRADES.forEach((up, i) => {
    if (up.stock || i === SHIP) return assert.equal(matNeed(a.lv, i), 0);
    for (let n = 0; n < 9; n++) g.buy(a.id, i);
    assert.equal(a.lv[i], up.costs.length - 2, `${up.key}: korvetten trenger ingen materialer`);
  });
  g.sail(a.id, 2);
  for (let n = 0; n < 9; n++) g.buy(a.id, 0);
  assert.equal(a.lv[0], 3, 'uten eik stopper skroget på nivå tre');
  const gold = a.gold;
  a.mats[OAK] = 1;
  g.buy(a.id, 0);
  assert.deepEqual([a.lv[0], a.gold, a.mats[OAK]], [3, gold, 1], 'ett for lite koster ingenting');
  a.mats = [9, 9, 7];
  g.buy(a.id, 0);
  g.buy(a.id, 0);
  assert.deepEqual([a.lv[0], a.mats], [5, [9, 9, 1]]);
  assert.equal(a.st.gilded, true);
  g.buy(a.id, 1);
  assert.deepEqual(a.mats, [9, 9, 1], 'de første nivåene koster bare gull');
}

// Materialene: silke fra handelsskip, stål fra marinen, og eik fra skattene.
{
  const g = new Game();
  g.islands.length = 0;
  g.npcRespawns.length = 0;
  g.coins.clear();
  g.spawnTimer = -1e9;
  const a = g.addPlayer('A');
  a.missionAt = 1e9;
  const wreck = (kind, killer) => {
    const s = g.spawnNpc(kind);
    Object.assign(s, { x: 300, z: 300 });
    g.coins.clear();
    g.sink(s, killer);
    return [...g.coins.values()].filter((c) => c.m !== undefined).map((c) => c.m);
  };
  for (const s of [...g.ships.values()]) if (s !== a) g.ships.delete(s.id);
  assert.deepEqual([wreck('m', a.id), wreck('n', a.id), wreck('n', 0)], [[SILK], [STEEL], []], 'bare spillere får noe');
  wreck('m', a.id);
  const [c] = g.coins.values();
  const init = g.initMessage(a.id).coins;
  assert.deepEqual(init, [[c.id, 300, 300, 0, SILK]]);
  const gold = a.gold;
  Object.assign(a, { x: 300, z: 295 });
  g.collectCoins();
  assert.deepEqual([a.mats, a.gold, g.coins.size], [[0, 1, 0], gold, 0]);
  assert.ok(g.snapshot().e.some((e) => e[0] === 'mt' && e[1] === a.id && e[2] === SILK && e[3] === 1));
  // Det ingen henter, synker til slutt. Myntene blir liggende.
  wreck('n', a.id);
  g.spawnCoin(500, 500, 5);
  g.time += 241;
  g.spawnTimer = 1;
  g.replenish(0);
  assert.ok([...g.coins.values()].every((o) => o.m === undefined) && [...g.coins.values()].some((o) => o.x === 500));
  // En skatt gir eik i tillegg til gullet, og det samme gjør kistene i kanalen.
  a.task = { k: 'treasure', n: 1, have: 0, pay: 150 };
  g.progress(a, 'treasure');
  assert.equal(a.mats[OAK], 2);
  assert.ok(new Game().initMessage(0).coins.filter((o) => o[3] === 120).every((o) => o[4] === OAK));
  // Materialene mistes ikke når man synker, og de huskes.
  g.sink(a, 0);
  assert.deepEqual(a.mats, [0, 1, 2]);
  assert.deepEqual(savedArms(JSON.parse(JSON.stringify(saveOf(a)))).mats, [0, 1, 2]);
  assert.deepEqual(savedArms({ mats: { steel: -4, silk: 'x', oak: 2.7 }, crew: ['gunner', 'ghost', 'gunner', 7] }), { ...savedArms(), mats: [0, 0, 2], crew: [0] });
}

// Mannskapet: hyres én gang, og de som sist ble satt i arbeid, er på vakt i så mange køyer skuta har.
{
  const g = openShop();
  const a = g.addPlayer('A');
  const at = Object.fromEntries(CREW.map((o, k) => [o.key, k]));
  g.muster(a.id, at.gunner);
  assert.deepEqual(a.crew, [], 'ingen spesialist uten gull');
  a.gold = 1e5;
  const plain = a.st;
  g.muster(a.id, at.gunner);
  assert.equal(a.gold, 1e5 - CREW[at.gunner].cost);
  assert.ok(Math.abs(a.st.reload / plain.reload - 0.88) < 1e-9 && a.st.chase.reload < plain.chase.reload);
  g.muster(a.id, at.navigator);
  assert.equal(a.st.reload, plain.reload, 'korvetten har én køye, så kanonéren går i land');
  assert.ok(Math.abs(a.st.maxSpeed / plain.maxSpeed - 1.07) < 1e-9);
  const gold = a.gold;
  g.muster(a.id, at.gunner);
  g.muster(a.id, at.gunner);
  for (const k of [-1, 99, NaN]) g.muster(a.id, k);
  assert.deepEqual([a.gold, onDuty(a.crew, 0)], [gold, [at.gunner]], 'den som er hyret, byttes gratis');
  // Galeonen har plass til tre, og de som sto over i korvetten, er med igjen.
  g.muster(a.id, at.carpenter);
  g.muster(a.id, at.lookout);
  g.sail(a.id, 2);
  assert.deepEqual(onDuty(a.crew, 2), [at.gunner, at.carpenter, at.lookout]);
  const bare = shipStats(a.lv);
  assert.ok(a.st.regen > bare.regen && a.st.regenDelay < bare.regenDelay && a.st.reach > bare.reach);
  assert.ok(Math.abs(cannonRange(a.st) / cannonRange(bare) - 1.1) < 1e-9);
  assert.equal(a.st.maxSpeed, bare.maxSpeed);
  assert.deepEqual(savedArms(JSON.parse(JSON.stringify(saveOf(a)))).crew, a.crew);
  assert.deepEqual(SHIPS.map((o) => o.crew), [1, 2, 3, 1, 2, 2]);
  g.inYard = () => false;
  g.muster(a.id, at.master);
  assert.ok(!a.crew.includes(at.master), 'mannskap hyres bare ved en øy');

  // Utkikken får tak i det som flyter lengre unna.
  g.coins.clear();
  Object.assign(a, { x: 0, z: 0 });
  g.spawnCoin(13, 0, 5);
  g.collectCoins();
  assert.equal(g.coins.size, 0);
  // Kvartermesteren får en femtedel mer av alt, men ikke av gull som flyter etter en spiller.
  g.inYard = () => true;
  g.muster(a.id, at.master);
  a.gold = 1000;
  g.spawnCoin(0, 0, 50);
  g.collectCoins();
  assert.equal(a.gold, 1060);
  g.sink(a, 0);
  Object.assign(a, { dead: false });
  for (const c of g.coins.values()) Object.assign(c, { x: a.x, z: a.z });
  g.collectCoins();
  assert.ok(Math.abs(a.gold - 1060) <= 8, `${a.gold}: ingen tjener på å synke`);
}

// Utstyret kjøpes og rigges som mannskapet: én plass i korvetten, tre i galeonen.
const [HARPOON, SMOKE, HOOKS] = ['harpoon', 'smoke', 'hooks'].map((key) => GEAR.findIndex((o) => o.key === key));
{
  const g = openShop();
  const a = g.addPlayer('A');
  g.muster(a.id, SMOKE, 'gear');
  assert.deepEqual(a.gear, [], 'ikke uten gull');
  a.gold = 1e5;
  for (const k of [HARPOON, SMOKE, HOOKS, HOOKS, 99, NaN]) g.muster(a.id, k, 'gear');
  assert.equal(a.gold, 1e5 - 1200 - 600 - 1100);
  assert.deepEqual([a.gear, a.crew], [[HARPOON, SMOKE, HOOKS], []]);
  assert.deepEqual([HARPOON, SMOKE, HOOKS].map((k) => g.has(a, GEAR[k].key)), [false, false, true]);
  g.sail(a.id, 2);
  assert.ok(g.has(a, 'harpoon') && g.has(a, 'smoke') && g.has(a, 'hooks'));
  assert.deepEqual(savedArms(JSON.parse(JSON.stringify(saveOf(a)))).gear, a.gear);
  assert.deepEqual(savedArms({ gear: ['smoke', 'gunner', 'smoke', 3] }).gear, [SMOKE]);
}

// Et tomt hav med en galeon som har alt utstyret, og et skip til.
const geared = (kind) => {
  const g = new Game();
  g.islands.length = g.npcRespawns.length = g.posts.length = g.loot.length = 0;
  for (const list of [g.ships, g.coins, g.barrels, g.bottles]) list.clear();
  g.spawnTimer = g.refitTimer = -1e9;
  const a = g.addPlayer('A', { lv: UPGRADES.map((_, i) => (i === SHIP ? 2 : 0)), gear: GEAR.map((o) => o.key) });
  const b = kind === 'p' ? g.addPlayer('B') : g.spawnNpc(kind);
  for (const s of [a, b]) Object.assign(s, { missionAt: 1e9, speed: 0, rot: 0 });
  Object.assign(a, { x: 0, z: 0 });
  const press = (fx, fs) => {
    g.setInput(a.id, 0, 0, false, false, false, false, false, false, 0, false, fx, fs);
    g.setInput(a.id, 0, 0, false, false);
  };
  return { g, a, b, press, dist: () => Math.hypot(a.x - b.x, a.z - b.z) };
};

// Harpunen treffer skipet foran baugen, også litt til siden, og drar det inntil. Det lette skipet flytter seg mest.
{
  const { g, a, b, press, dist } = geared('p');
  Object.assign(b, { x: 14, z: 45, rot: Math.PI / 2 });
  press(true);
  const events = run(g, 2);
  assert.ok(events.some((e) => e[0] === 'hp' && e[1] === a.id) && events.some((e) => e[0] === 'ro' && e[1] === a.id && e[2] === b.id && e[3] === 0));
  assert.ok(b.hp < b.st.maxHp);
  const before = dist();
  assert.equal(g.initMessage(b.id).ropes.length, 1);
  b.input.th = 1; // full seilføring hjelper ikke
  run(g, 3);
  assert.ok(dist() < before - 12 && dist() < 24, `${before} til ${dist()} m`);
  assert.ok(Math.hypot(b.x - 14, b.z - 45) > Math.hypot(a.x, a.z), 'korvetten dras lengst');
  assert.ok(run(g, 4).some((e) => e[0] === 'ro-' && e[1] === a.id), 'tauet ryker til slutt');
  assert.equal(g.ropes.length, 0);
  press(true);
  assert.ok(!run(g, 1).some((e) => e[0] === 'hp'), 'harpunen må lades');
}
{
  // Ingen foran, eller en alliert: harpunen går i sjøen.
  const { g, a, b, press } = geared('p');
  Object.assign(b, { x: 0, z: 40 });
  a.pals.add(b.uid);
  b.pals.add(a.uid);
  press(true);
  run(g, 3);
  assert.deepEqual([g.ropes.length, b.hp, g.balls.length], [0, b.st.maxHp, 0]);
  // Uten utstyr skjer ingenting.
  a.gear = [];
  a.reloadP = a.reloadS = 0;
  press(true, true);
  const events = run(g, 1);
  assert.ok(!events.some((e) => ['hp', 'sp', 'sm'].includes(e[0])));
}

// Entrehakene tar en del av gullet til en spiller som ligger stille ved siden av, og så får hen være i fred en stund.
{
  const { g, a, b, press } = geared('p');
  Object.assign(b, { x: 13, z: 0, gold: 1000 });
  press(true);
  const events = run(g, 3.2);
  assert.ok(events.some((e) => e[0] === 'ro' && e[3] === 1) && events.some((e) => e[0] === 'lo' && e[1] === a.id && e[2] === b.id && e[3] === 250));
  assert.deepEqual([a.gold, b.gold, b.hp], [250, 750, b.st.maxHp]);
  assert.equal(g.stars(a), 1, 'marinen liker det ikke');
  assert.equal(g.meta(b).rb, 1);
  a.reloadH = 0;
  a.reloadP = 99;
  press(true);
  run(g, 4);
  assert.equal(b.gold, 750, 'kan ikke bordes igjen med en gang');
  run(g, 60);
  assert.equal(g.meta(b).rb, undefined);
}
{
  // Seiler målet sin vei, ryker hakene. I fart kan det ikke bordes i det hele tatt, med mindre harpunen holder det.
  const { g, a, b, press } = geared('p');
  Object.assign(b, { x: 13, z: 0, gold: 1000 });
  press(true);
  run(g, 1);
  Object.assign(b, { x: 60 });
  const events = run(g, 3);
  assert.ok(events.some((e) => e[0] === 'ro-' && e[2] === 1) && !events.some((e) => e[0] === 'lo'));
  assert.equal(b.gold, 1000);
  const [near, fast] = [{ x: 13, z: 0, rot: 0, speed: 0 }, { x: 13, z: 0, rot: 0, speed: 14 }];
  const at = { x: 0, z: 0, rot: 0 };
  assert.deepEqual([canBoard(at, a.st, near, b.st), canBoard(at, a.st, fast, b.st), canBoard(at, a.st, fast, b.st, true), canBoard(at, a.st, { ...near, x: 30 }, b.st)], [true, false, true, false]);
}
{
  // Et handelsskip gir tre firedeler av premien når det bordes, og resten om det senkes etterpå.
  const { g, a, b, press } = geared('m');
  g.think = () => {};
  Object.assign(b, { x: 13, z: 0 });
  const worth = g.bounty(b, a);
  press(true);
  run(g, 3.2);
  assert.equal(a.gold, Math.round(worth * 0.75));
  assert.equal(b.ai.aggro, a.id);
  assert.equal(g.bounty(b, a), Math.round(worth * 0.25));
  assert.equal(g.boardTarget(a), null, 'bare én gang');
}

// Røyken skjuler skuta: marinen mister den av syne, leter en stund, og finner den igjen om den blir liggende.
{
  const { g, a, b, press } = geared('n');
  Object.assign(a, { heat: 2 });
  Object.assign(b, { x: 100, z: 0 });
  run(g, 0.2);
  assert.equal(b.ai.target, a.id);
  assert.equal(a.hidden, false);
  press(false, true);
  const events = run(g, 1);
  assert.ok(events.some((e) => e[0] === 'sp' && e[1] === a.id) && events.some((e) => e[0] === 'sm'));
  assert.deepEqual([b.ai.target, a.hidden], [0, true]);
  assert.equal(g.initMessage(a.id).smoke.length, g.smoke.length);
  Object.assign(b, { x: 100, z: 0, speed: 0 });
  run(g, 9);
  assert.equal(g.smoke.length, 0);
  assert.equal(b.ai.target, 0, 'leter fortsatt etter at røyken har lettet');
  Object.assign(b, { x: 100, z: 0, speed: 0 });
  run(g, 9);
  assert.equal(b.ai.target, a.id);
  // Røyk som ligger mellom dem, holder også, men ikke røyk ved siden av.
  g.smoke = [{ x: 50, z: 5, r: 13, until: 1e9, owner: a.id }];
  assert.ok(g.veiled({ x: 0, z: 0 }, { x: 100, z: 0 }) && !g.veiled({ x: 0, z: 30 }, { x: 100, z: 30 }));
}

// Juksekodene gir gull og materialer, men ingen skatt på topplista, og tåler tull.
{
  const g = new Game();
  const a = g.addPlayer('A');
  const [gold, score] = [a.gold, a.score];
  assert.equal(cheat(g, a.id, ' GetGoldCoin 5000 '), '+5000 gold');
  cheat(g, a.id, 'getgoldcoin');
  cheat(g, a.id, 'mats 20');
  assert.deepEqual([a.gold - gold, a.score, a.mats], [15000, score, [20, 20, 20]]);
  for (const line of ['gold 5000', 'getgoldcoin -5', 'getgoldcoin 1e9', 'getgoldcoin x', 'mats 0', 'constructor', '', undefined, {}]) cheat(g, a.id, line);
  assert.deepEqual([a.gold - gold, a.mats], [15000, [20, 20, 20]]);
  assert.equal(cheat(g, 999, 'getgoldcoin'), '');
}

// Terminalen har alltid et svar, aldri det samme to ganger på rad, og røper ingen koder.
{
  assert.equal(cheat(new Game(), 1, 'help'), '');
  const g = new Game();
  const a = g.addPlayer('A');
  assert.equal(cheat(g, a.id, 'ahoy'), '');
  assert.match(cheat(g, a.id, 'help'), /getgoldcoin/);
  let last = '';
  for (let i = 0; i < 4000; i++) {
    const line = ['help', 'ahoy', 'getgoldcoin 5000', 'mats 20', 'xyzzy', 'whoami', 'why?', '$& $1', '?', '  '][i % 10 < 5 ? i % 10 : Math.floor(i / 400)];
    const text = parley(line, '$&');
    assert.ok(text && text !== last && !/\{|getgoldcoin \[|mats \[/.test(text), text);
    last = text;
  }
}

// ---------- Battle ----------

// Havet er likt sett fra begge sider, og havnene og leia i midten er åpne.
{
  const islands = makeBattleIslands();
  const [west, east] = [islands.filter((o) => o.x < 0), islands.filter((o) => o.x > 0)];
  assert.equal(west.length, 11);
  assert.equal(new Set(islands.map((o) => o.name)).size, 22, 'hver øy har sitt eget navn');
  const near = (list, x, z) => Math.min(...list.map((o) => Math.min(shoreDist(o, x, z).d, ...o.rocks.map((k) => Math.hypot(k.x - x, k.z - z) - k.r))));
  for (let x = -890; x < 0; x += 37) for (let z = -890; z < 900; z += 37) assert.ok(Math.abs(near(west, x, z) - near(east, -x, z)) < 1e-6);
  for (const h of HARBOURS) assert.ok(near(islands, h.x, h.z) > h.r, 'havna er åpent vann');
  for (let z = -890; z < 900; z += 10) assert.ok(near(islands, 0, z) > 50, 'leia i midten er åpen');
}

// Koden i adressen.
assert.equal(battleCode('?battle=abc123'), 'abc123');
for (const bad of ['', '?battle=', '?battle=a', '?battle=../../x', '?battle=ABCDEF', '?room=abc123']) assert.equal(battleCode(bad), null);

// En runde uten andre skip og uten gull i sjøen, så ingenting tilfeldig griper inn.
const battle = (n = 2) => {
  const g = new Battle();
  for (const s of [...g.ships.values()]) g.ships.delete(s.id);
  g.coins.clear();
  g.barrels.clear();
  g.bottles.clear();
  g.spawnTimer = -1e9;
  return [g, ...Array.from({ length: n }, (_, i) => g.join(`P${i}`, `k${i}`))];
};
const put = (s, x, z) => Object.assign(s, { x, z, speed: 0, slip: 0, yaw: 0 });
const steal = (g, s) => {
  put(s, HARBOURS[1 - s.team].x, 0);
  return run(g, BATTLE.load + 0.3);
};

// Rommet: lagene fylles likt, bare den første kan starte, og før det ligger alle stille.
{
  const [g, a, b, c] = battle(3);
  assert.deepEqual([a.team, b.team, c.team], [0, 1, 0]);
  assert.ok(g.allied(a.id, c.id) && !g.allied(a.id, b.id));
  assert.deepEqual([a.gold, a.lv.reduce((x, y) => x + y)], [300, 0], 'alle begynner likt');
  const x = a.x;
  g.setInput(a.id, 1, 0, true, true);
  run(g, 2);
  assert.equal(a.x, x);
  assert.equal(g.balls.length, 0);
  g.start(b.id);
  assert.equal(g.phase, 'lobby');
  g.swap(c.id);
  assert.equal(c.team, 1);
  g.start(a.id);
  assert.equal(g.phase, 'play');
  g.swap(c.id);
  assert.equal(c.team, 1, 'ingen bytter lag midt i runden');
  run(g, 1);
  assert.notEqual(a.x, x);
}

// En kiste: om bord etter noen sekunder i ro, saktere hjem, og i havn teller den.
{
  const [g, a, b, c] = battle(3);
  g.start(a.id);
  put(a, HARBOURS[1].x, 0);
  run(g, BATTLE.load - 1);
  assert.ok(!a.chest);
  const events = steal(g, a);
  assert.ok(a.chest && events.some((e) => e[0] === 'bc' && e[1] === 'took' && e[2] === a.id));
  steal(g, c);
  assert.ok(!c.chest, 'bare én kiste fra hver havn er ute om gangen');
  put(c, -300, 700);
  g.wind = g.windTarget = Math.PI;
  g.windHold = 1e9;
  for (const s of [a, c]) {
    Object.assign(s, { rot: 0, x: s === a ? 0 : 40, z: -800, speed: 0 });
    g.setInput(s.id, 1, 0);
  }
  run(g, 12);
  assert.ok(a.speed < c.speed * 0.85 && a.speed > c.speed * 0.75, 'kista gjør skuta tyngre');
  g.setInput(a.id, 0, 0);
  put(a, HARBOURS[0].x, 0);
  run(g, 0.2);
  assert.deepEqual([g.score, a.delivered, a.chest], [[1, 0], 1, null]);
  assert.equal(g.state().ch.filter((c) => c[0] === 1 && c[1] === 'home').length, 4);
  assert.ok(b.team === 1);
}

// Synker man, flyter kista. Tyvene kan ta den igjen, eierne redder den hjem, og ellers driver den hjem selv.
{
  const [g, a, b, c] = battle(3);
  g.start(a.id);
  steal(g, a);
  const sinkAt = (s, x, z) => {
    put(s, x, z);
    g.sink(s, b.id);
    run(g, 0.1);
  };
  put(b, 700, 700);
  sinkAt(a, 0, 0);
  assert.equal(b.sunk, 1);
  const chest = g.chests.find((o) => o.at === 'sea');
  assert.deepEqual([chest.x, chest.z, chest.team], [0, 0, 1]);
  put(c, 5, 0);
  run(g, 0.1);
  assert.equal(c.chest, chest);
  sinkAt(c, 0, 100);
  put(b, 5, 100);
  run(g, 0.1);
  assert.deepEqual([chest.at, b.chest ?? null], ['home', null]);
  put(b, 700, 700);
  run(g, 6);
  assert.ok(!a.dead && Math.hypot(a.x - HARBOURS[0].x, a.z) < 110, 'nytt skip ved egen havn');
  steal(g, a);
  sinkAt(a, 0, 0);
  put(c, 300, -700);
  run(g, BATTLE.adrift + 1);
  assert.equal(g.chests.filter((o) => o.at === 'home').length, 10);
}

// Først til fem. Etterpå ligger havet stille.
{
  const [g, a] = battle();
  g.start(a.id);
  for (let i = 0; i < 5; i++) {
    steal(g, a);
    put(a, HARBOURS[0].x, 0);
    run(g, 0.2);
  }
  assert.deepEqual([g.phase, g.winner, g.score], ['over', 0, [5, 0]]);
  const z = a.z;
  g.setInput(a.id, 1, 0);
  run(g, 2);
  assert.equal(a.z, z);
}

// Når tiden er ute, vinner den som leder. Står det likt, avgjør neste kiste, og til slutt er det uavgjort.
{
  const late = (score) => {
    const [g, a] = battle();
    g.start(a.id);
    g.score = score;
    g.until = g.time + 0.1;
    run(g, 0.3);
    return [g, a];
  };
  assert.equal(late([1, 2])[0].winner, 1);
  const [g, a] = late([2, 2]);
  assert.ok(g.phase === 'play' && g.extra);
  steal(g, a);
  put(a, HARBOURS[0].x, 0);
  run(g, 0.2);
  assert.deepEqual([g.phase, g.winner], ['over', 0]);
  const [h] = late([0, 0]);
  h.until = h.time;
  run(h, 0.1);
  assert.deepEqual([h.phase, h.winner], ['over', 2]);
}

// Faller man ut midt i runden, får man skuta, laget og kistene sine igjen. Kista om bord blir igjen på sjøen.
{
  const [g, a, b] = battle();
  g.start(a.id);
  a.gold = 777;
  a.lv[0] = 2;
  a.delivered = 3;
  steal(g, a);
  g.removePlayer(a.id);
  assert.equal(g.chests.filter((o) => o.at === 'sea').length, 1);
  assert.equal(g.host(), b.id);
  const back = g.join('P0', 'k0');
  assert.deepEqual([back.team, back.gold, back.lv[0], back.delivered, g.host()], [0, 777, 2, 3, back.id]);
}

// Vinden skifter, men heller like mye mot begge lag. Gulltransporten kommer og holder seg i midten.
{
  const [g, a] = battle();
  g.start(a.id);
  let [lean, most, gold] = [0, 0, 0];
  for (let i = 0; i < BATTLE.time / DT; i++) {
    g.tick(DT);
    g.events = [];
    lean += Math.sin(g.wind) * DT;
    most = Math.max(most, Math.abs(Math.sin(g.wind)));
    for (const s of g.ships.values()) if (s.kind === 'g') gold = Math.max(gold, Math.abs(s.x));
  }
  assert.ok(Math.abs(lean / BATTLE.time) < 0.08, `vinden er rettferdig (${lean / BATTLE.time})`);
  assert.ok(most > 0.5, 'og den skifter');
  assert.ok([...g.ships.values()].some((s) => s.kind === 'g') && gold < 70, `gulltransporten holder leia (${gold})`);
}

console.log('ok');
