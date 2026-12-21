// Røyktest av simuleringen: kjøres med `npm test`.
import assert from 'node:assert/strict';
import { Game } from '../src/server/game.js';
import { cannonRange, shipStats, UPGRADES } from '../src/shared.js';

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

console.log('ok');
