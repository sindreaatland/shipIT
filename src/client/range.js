// Prøveskytingen i verftet. Den kjører de ekte reglene i en egen, tom verden med to skip som ligger stille, så
// treff, skade og rekkevidde er akkurat som i spillet. Den vises langt utenfor kartet og rører ikke spillet ellers.
import { Game } from '../server/game.js';
import { AMMO, GUNS, LOB_MIN, WORLD, cannonRange } from '../shared.js';

const TICK = 0.05;
export const RANGE_AT = [WORLD * 2, WORLD * 2];
const TARGET_LV = [3, 2, 0, 3, 1, 2]; // en korvett fra marinen, slik den er før den ruster opp

// `setMeta` og `event` er de samme som tar imot meldingene fra serveren, og `ships` skipene de lager. `say` viser
// hvordan det gikk.
export function createRange({ setMeta, event, ships, say }) {
  const game = new Game();
  for (const list of [game.ships, game.coins, game.barrels, game.bottles, game.mines]) list.clear();
  game.islands = [];
  game.npcRespawns = [];
  game.spawnTimer = game.refitTimer = -Infinity;
  game.nextId = -1e9; // egne id-er, så ingenting forveksles med det som er på havet
  const me = game.addPlayer('You');
  me.missionAt = Infinity;
  Object.assign(me, { x: 0, z: 0, rot: 0 });
  let target = null;
  let dist = 45;
  let last = performance.now() / 1000;
  let volley = null; // salven som er i lufta: { n, hits, dmg }
  let again = 0; // når neste mål kommer

  function place() {
    target = game.makeShip('n', 'Target', TARGET_LV, 0, { x: dist, z: 0 });
    target.rot = 0;
    setMeta(game.meta(target));
  }

  function verdict() {
    const { hits, dmg, load } = volley;
    volley = null;
    const a = AMMO[load];
    if (target.dead) return say('Sunk! Another target is on its way');
    if (hits) {
      const extra = a.sails ? `, sails ${Math.round(target.torn * 100)}% torn` : a.burn ? ', and she is on fire' : a.crew ? `, reloads ${Math.round(target.stun * 100)}% slower` : '';
      return say(`${hits} ${hits === 1 ? 'hit' : 'hits'}, ${dmg} damage${extra}`);
    }
    if (me.st.lob) return say(me.aim < dist ? `Too short, by ${Math.round(dist - me.aim)} m` : `Too far, by ${Math.round(me.aim - dist)} m`);
    say(`Splash! These cannons reach ${Math.round(cannonRange(me.st, load))} m`);
  }

  place();
  return {
    id: me.id,
    get dist() {
      return dist;
    },
    get reload() {
      return Math.max(0, me.reloadL) / me.st.reload;
    },
    // Skuta som prøves, slik den er valgt i verftet, også med deler som ikke er kjøpt ennå.
    use(look) {
      const swap = me.gun !== look.u;
      Object.assign(me, { lv: [...look.l], gun: look.u, rig: look.r, wood: look.w, crew: look.cr, gear: look.gr, color: look.c });
      game.refit(me);
      me.hp = me.st.maxHp;
      if (swap) me.reloadL = 0;
      setMeta({ ...game.meta(me), t: look.t });
    },
    move(d) {
      dist = d;
      if (!target.dead) target.x = d;
    },
    // Hvor langt unna morterne kan sikte med kula `load`.
    reach: (load) => [LOB_MIN, Math.max(LOB_MIN, Math.round(cannonRange(me.st, load)))],
    fire(load, aim) {
      if (me.reloadL > 0 || volley || target.dead) return;
      Object.assign(me, { load, ammo: AMMO.map(() => 1000) });
      volley = { n: 0, hits: 0, dmg: 0, load };
      game.setInput(me.id, 0, 0, true, false, false, false, false, false, aim);
      game.setInput(me.id, 0, 0, false, false);
    },
    // Kjører fram til nå. `rt` er visningstiden i spillet, som kulene tegnes etter.
    update(now, rt) {
      if (now - last > 0.5) last = now - TICK;
      while (now - last >= TICK) {
        last += TICK;
        game.tick(TICK);
        game.npcRespawns.length = 0;
        const msg = game.snapshot();
        for (const e of msg.e) {
          if (!['b', 'h', 'x', 'g'].includes(e[0])) continue;
          if (e[0] === 'b') {
            volley.n = e[4].length;
            event([...e.slice(0, 4), e[4].map(([id, x, y, z, ...v]) => [id, x + RANGE_AT[0], y, z + RANGE_AT[1], ...v])], rt, !document.hidden);
          } else if (e[0] === 'h') {
            if (e[2] === 1 && volley) {
              volley.hits++;
              volley.dmg += e[7];
            }
            event([...e.slice(0, 3), e[3] + RANGE_AT[0], e[4], e[5] + RANGE_AT[1], ...e.slice(6)], rt, !document.hidden);
          } else event(e, rt, !document.hidden);
        }
        for (const [id, x, z, rot, speed, hp, , burning, , torn] of msg.s) {
          const s = ships.get(id);
          if (s) Object.assign(s, { burning, torn, sail: 1, spot: [x + RANGE_AT[0], z + RANGE_AT[1], rot, speed, hp] });
        }
        if (volley?.n && !game.balls.length) verdict();
        if (target.dead && !again) {
          again = now + 3.5;
          ships.get(target.id).spot = null;
        }
        if (again && now > again) {
          again = 0;
          place();
        }
      }
      for (const id of [me.id, target.id]) {
        const s = ships.get(id);
        if (s) s.buf = s.spot ? [[rt, ...s.spot]] : [];
      }
    },
  };
}

export const isLob = (gun) => !!GUNS[gun].lob;
