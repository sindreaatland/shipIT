// Spill alene: samme simulering som serveren kjører, men her i nettleseren. Objektet oppfører seg som
// WebSocket-en mot serveren (send og readyState), så resten av klienten ikke merker forskjell.
// Skipet lagres i nettleseren, så man kan fortsette med de samme oppgraderingene og den samme skatten.
import { Game } from '../server/game.js';

const KEY = 'shipit-solo';
const TICK = 0.05;

export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s && Array.isArray(s.lv) ? s : null;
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
    const data = JSON.stringify({ name, lv: me.lv, gold: me.gold, score: me.score });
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
      if (m.t === 'in') game.setInput(me.id, m.th, m.tu, m.fl, m.fr, m.ff, m.fb, m.fm);
      else if (m.t === 'buy') game.buy(me.id, m.k | 0);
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
