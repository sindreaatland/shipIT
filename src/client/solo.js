// Spill alene: samme simulering som serveren kjører, men her i nettleseren. Objektet oppfører seg som
// WebSocket-en mot serveren (send og readyState), så resten av klienten ikke merker forskjell.
// Skipet lagres i nettleseren, så man kan fortsette med de samme oppgraderingene og den samme skatten.
import { Game } from '../server/game.js';
import { cheat } from '../server/cheats.js';
import { SEASON, saveOf, savedLevels } from '../shared.js';

const KEY = `shipit-solo-${SEASON}`; // den første sesongen ligger i `shipit-solo`
const TICK = 0.05;

// Rekkefølgen oppgraderingene hadde i lagringer fra før nøklene ble lagret sammen med nivåene.
const OLD_KEYS = ['hull', 'sails', 'cannons', 'power', 'reload', 'range', 'repair', 'net', 'fire', 'mines', 'ship'];

export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (!s || !Array.isArray(s.lv)) return null;
    return { ...s, lv: savedLevels(Array.isArray(s.keys) ? s.keys : OLD_KEYS, s.lv) };
  } catch {
    return null;
  }
}

export function clearSave() {
  localStorage.removeItem(KEY);
}

// `deliver` får de samme meldingene som serveren ville sendt. `resync` kalles når spillet har stått
// stille (fanen var skjult), så klienten stiller klokka si på nytt.
export function createSolo(name, deliver, resync) {
  const game = new Game();
  const me = game.addPlayer(name, loadSave());
  let last = performance.now() / 1000;
  let saved = '';

  function save() {
    const data = JSON.stringify({ name, ...saveOf(me) });
    if (data === saved) return;
    saved = data;
    try {
      localStorage.setItem(KEY, data);
    } catch {} // full eller avslått lagring skal ikke stoppe spillet
  }
  save();

  return {
    readyState: 1,
    start() {
      deliver(game.initMessage(me.id));
    },
    send(data) {
      const m = JSON.parse(data);
      if (m.t === 'in') game.setInput(me.id, m.th, m.tu, m.fl, m.fr, m.ff, m.fb, m.fm, m.fo, m.d, m.y, m.fx, m.fs);
      else if (m.t === 'buy') game.buy(me.id, m.k | 0);
      else if (m.t === 'sell') game.sell(me.id, m.w, m.k | 0);
      else if (m.t === 'equip') game.equip(me.id, m.p, m.k | 0);
      else if (m.t === 'sail') game.sail(me.id, m.k | 0);
      else if (m.t === 'crew' || m.t === 'gear') game.muster(me.id, m.k | 0, m.t);
      else if (m.t === 'pack') game.buyAmmo(me.id, m.k | 0);
      else if (m.t === 'load') game.loadAmmo(me.id, m.k | 0);
      else if (m.t === 'skip') game.dropTask(me.id);
      else if (m.t === 'pick') game.choose(me.id, m.o | 0);
      else if (__CHEATS__ && m.t === 'cheat') deliver({ t: 'cheat', text: cheat(game, me.id, m.c) });
    },
    // Kalles hvert bilde: kjører simuleringen i faste steg fram til nå.
    update(now) {
      if (now - last > 0.5) {
        last = now - TICK;
        resync();
      }
      while (now - last >= TICK) {
        last += TICK;
        game.tick(TICK);
        deliver(game.snapshot());
        save();
      }
    },
  };
}
