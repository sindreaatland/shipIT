// Røyktest av simuleringen: kjøres med `npm test`.
import assert from 'node:assert/strict';
import { Game } from '../src/server/game.js';
import { cannonRange, shipStats, levelCap, UPGRADES, SHIP, KEGS, OIL } from '../src/shared.js';

const DT = 0.05;
const run = (g, secs) => {
  const events = [];
  for (let t = 0; t < secs; t += DT) {
    g.tick(DT);
    events.push(...g.snapshot().e);
  }
  return events;
};

// Verden starter med mynter, tønner og NPC-skip.
{
  const g = new Game();
  const init = g.initMessage(0);
  assert.equal(init.coins.length, 90);
  assert.equal(init.barrels.length, 40);
  assert.equal(init.ships.length, 9);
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
  g.islands.length = 0;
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

// En korvett tåler ikke de høyeste nivåene: de krever større skute. Den koster, og gir større skrog.
{
  const g = new Game();
  const a = g.addPlayer('A');
  a.gold = 1e6;
  for (let i = 0; i < 10; i++) g.buy(a.id, 0);
  assert.equal(a.lv[0], levelCap(a.lv, 0));
  assert.equal(a.lv[0], UPGRADES[0].costs.length - 2);
  const before = a.st;
  g.buy(a.id, SHIP);
  assert.equal(a.st.cls, 1);
  assert.ok(a.st.maxHp > before.maxHp && a.st.cannons > before.cannons && a.st.size > before.size);
  g.buy(a.id, SHIP);
  for (let i = 0; i < 10; i++) g.buy(a.id, 0);
  for (let i = 0; i < 10; i++) g.buy(a.id, SHIP);
  assert.equal(a.lv[0], UPGRADES[0].costs.length);
  assert.equal(a.lv[SHIP], 2);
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
  assert.equal(hpAfter([], 4), 40, 'uten tømmermann skjer ingenting de første sekundene');
  assert.ok(hpAfter([0, 0, 0, 0, 0, 0, 3], 4) > 45, 'med tømmermann er reparasjonen i gang');
}

// Krutttønner kjøpes én og én, høyst fem om bord. De slippes bak hekken og skader den som seiler
// på dem, men ikke eieren.
{
  const g = new Game();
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
  const g = new Game();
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

// Oppgraderinger koster gull og kan ikke kjøpes uten.
{
  const g = new Game();
  const a = g.addPlayer('A');
  g.buy(a.id, 0);
  assert.equal(a.lv[0], 0);
  a.gold = UPGRADES[0].costs[0] + 5;
  g.buy(a.id, 0);
  assert.equal(a.lv[0], 1);
  assert.equal(a.gold, 5);
  assert.equal(a.hp, 140);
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
  const start = [...g.ships.values()].map((s) => [s.x, s.z]);
  run(g, 120);
  const ships = [...g.ships.values()];
  const moved = ships.filter((s, i) => Math.hypot(s.x - start[i][0], s.z - start[i][1]) > 30).length;
  assert.ok(moved >= 7, `bare ${moved} av 9 NPC-er flyttet seg`);
  for (const s of ships) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.rot));
}

// Marinen lar ferske pirater være, men angriper ettersøkte og dem som skyter først.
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
  let fired = run(g, 5).some((e) => e[0] === 'b');
  assert.equal(fired, false, 'marinen skyter ikke på en fersk pirat');
  a.score = 200;
  for (let i = 0; i < 20 && !fired; i++) {
    park();
    fired = run(g, 0.5).some((e) => e[0] === 'b');
  }
  assert.ok(fired, 'marinen skyter på en ettersøkt pirat');
}

// Medvind gir høyere toppfart enn motvind.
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
  assert.ok(Math.abs(tail - 20) < 0.5, `medvind ga ${tail}`);
  assert.ok(Math.abs(head - 8.8) < 0.5, `motvind ga ${head}`);
}

console.log('ok');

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
  assert.ok(strong.toB > weak.toB * 1.8, `sterkere skrog rammer hardere (${weak.toB} -> ${strong.toB})`);
  assert.ok(strong.toA < weak.toA, `og tåler støtet bedre (${weak.toA} -> ${strong.toA})`);
}

// Jaktkanoner: én forover fra kanonnivå 2, to forover og én akterut på nivå 4.
{
  const shots = (cannonLv) => {
    const g = new Game();
    g.islands.length = 0;
    g.ships.clear();
    const a = g.addPlayer('A');
    a.lv[2] = cannonLv;
    a.st = shipStats(a.lv);
    Object.assign(a, { x: 0, z: 0, rot: 0 });
    g.setInput(a.id, 0, 0, false, false, true, true);
    const fired = run(g, 0.2).filter((e) => e[0] === 'b');
    return Object.fromEntries(fired.map((e) => [e[2], e[4]]));
  };
  assert.deepEqual(shots(1), {}, 'ingen jaktkanoner før nivå 2');
  const two = shots(2);
  assert.equal(two[2].length, 1);
  assert.ok(two[2][0][6] > 50 && Math.abs(two[2][0][4]) < 6, 'kula går rett forover');
  assert.equal(two[-2], undefined);
  const four = shots(4);
  assert.equal(four[2].length, 2);
  assert.equal(four[-2].length, 1);
  assert.ok(four[-2][0][6] < -50, 'akterkanonen skyter bakover');
}

// Et skip som renner inn i en øy står på grunn: det kommer ikke forover og må rygge seg løs.
{
  const g = new Game();
  g.ships.clear();
  g.islands.length = 0;
  g.islands.push({ x: 0, z: 0, r: 40, seed: 1 });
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
