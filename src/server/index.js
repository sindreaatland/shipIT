// Cloudflare Worker + Durable Object. Hvert rom er én Durable Object som kjører simuleringen
// og kringkaster øyeblikksbilder til alle tilkoblede spillere over WebSocket.
import { DurableObject } from 'cloudflare:workers';
import { Game } from './game.js';
import { Battle } from './battle.js';
import { cheat } from './cheats.js';
import { MAX_PLAYERS, SEASON, battleCode, saveOf, savedLevels } from '../shared.js';

const TICK_MS = 50;
const SAVE_TICKS = 200; // hvor ofte framgangen lagres mens man spiller
const TABLE = `players_${SEASON}`; // den første sesongen ligger i `players`
const TAKEN = 4001; // lukkekode: samme spiller koblet til fra et annet sted
const AGAIN = 4002; // og: en ny runde begynner, så siden lastes på nytt
const KEEP_BATTLE = 60000; // så lenge venter en runde på at noen kommer tilbake når alle har falt ut

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.cheats = env.CHEATS === '1'; // settes bare av `npm run dev`, aldri på Cloudflare
    this.game = null;
    this.clients = new Set();
    this.timer = null;
    this.battle = false; // rommet er en Battle, der ingenting lagres
    this.last = 0;
    this.ticks = 0;
    this.sql = null;
  }

  // Framgangen til hver spiller. Nøkkelen er hemmelig, lages i nettleseren og sendes aldri til andre.
  open() {
    if (this.sql || this.battle) return;
    this.sql = this.ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS ${TABLE} (key TEXT PRIMARY KEY, data TEXT NOT NULL, seen INTEGER NOT NULL)`);
  }

  load(key) {
    const row = this.sql.exec(`SELECT data FROM ${TABLE} WHERE key = ?`, key).toArray()[0];
    if (!row) return null;
    const s = JSON.parse(row.data);
    return { ...s, lv: savedLevels(s.keys, s.lv) };
  }

  save(c) {
    const ship = !this.battle && c.key && this.game?.ships.get(c.id);
    if (!ship) return;
    const data = JSON.stringify(saveOf(ship));
    if (data === c.saved) return;
    c.saved = data;
    this.sql.exec(`INSERT OR REPLACE INTO ${TABLE} (key, data, seen) VALUES (?, ?, ?)`, c.key, data, Date.now());
  }

  async fetch(request) {
    this.battle = !!battleCode(new URL(request.url).search);
    this.open();
    const [client, server] = Object.values(new WebSocketPair());
    // Vanlig accept() (ikke hibernation): objektet må ligge i minnet for at spill-loopen skal gå.
    server.accept();
    if (this.clients.size >= MAX_PLAYERS) {
      server.send(JSON.stringify({ t: 'full' }));
      server.close(1013, 'full');
    } else {
      const c = { ws: server, id: 0, key: '', saved: '' };
      this.clients.add(c);
      server.addEventListener('message', (ev) => this.onMessage(c, ev.data));
      server.addEventListener('close', () => this.drop(c));
      server.addEventListener('error', () => this.drop(c));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  onMessage(c, data) {
    if (typeof data !== 'string' || data.length > 300) return;
    let m;
    try {
      m = JSON.parse(data);
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;

    if (m.t === 'join' && !c.id) {
      const name = String(m.name ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || 'Pirate';
      const key = /^[0-9a-f]{32}$/.test(m.key) ? m.key : '';
      // Samme spiller en gang til, gjerne etter et brudd serveren ikke har merket: den nye overtar skipet.
      for (const o of this.clients) if (key && o.key === key) this.drop(o, TAKEN);
      clearTimeout(this.closing);
      if (!this.game) this.game = this.battle ? new Battle() : new Game();
      const ship = this.battle ? this.game.join(name, key) : this.game.addPlayer(name, key && this.load(key), key);
      c.id = ship.id;
      c.key = key;
      c.saved = JSON.stringify(saveOf(ship)); // et helt nytt skip lagres først når det har noe å huske
      c.ws.send(JSON.stringify(this.game.initMessage(c.id)));
      if (!this.timer) {
        this.last = Date.now();
        this.timer = setInterval(() => this.tick(), TICK_MS);
      }
    } else if (c.id && m.t === 'in') {
      this.game.setInput(c.id, m.th, m.tu, m.fl, m.fr, m.ff, m.fb, m.fm, m.fo, m.d, m.y, m.fx, m.fs);
    } else if (c.id && m.t === 'buy') {
      this.game.buy(c.id, m.k | 0);
      this.save(c);
    } else if (c.id && m.t === 'sell') {
      this.game.sell(c.id, m.w, m.k | 0);
      this.save(c);
    } else if (c.id && (m.t === 'equip' || m.t === 'pack' || m.t === 'sail' || m.t === 'crew' || m.t === 'gear')) {
      if (m.t === 'equip') this.game.equip(c.id, m.p, m.k | 0);
      else if (m.t === 'sail') this.game.sail(c.id, m.k | 0);
      else if (m.t === 'crew' || m.t === 'gear') this.game.muster(c.id, m.k | 0, m.t);
      else this.game.buyAmmo(c.id, m.k | 0);
      this.save(c);
    } else if (c.id && m.t === 'battle' && this.battle) {
      if (m.a === 'start') this.game.start(c.id);
      else if (m.a === 'team') this.game.swap(c.id);
      else if (m.a === 'again') this.again(c.id);
    } else if (c.id && m.t === 'load') {
      this.game.loadAmmo(c.id, m.k | 0);
    } else if (c.id && m.t === 'skip') {
      this.game.dropTask(c.id);
    } else if (c.id && (m.t === 'ally' || m.t === 'give')) {
      if (m.t === 'ally') this.game.setAlly(c.id, m.o, !!m.on);
      else this.game.giveGold(c.id, m.o, m.g);
      for (const o of this.clients) this.save(o); // gjelder to spillere, og begge skal huske det
    } else if (c.id && m.t === 'cheat' && this.cheats) {
      c.ws.send(JSON.stringify({ t: 'cheat', text: cheat(this.game, c.id, m.c) }));
      this.save(c);
    } else if (c.id && m.t === 'pick') {
      this.game.choose(c.id, m.o | 0);
      this.save(c);
    }
  }

  drop(c, code = 1000) {
    if (!this.clients.delete(c)) return;
    this.save(c);
    try {
      c.ws.close(code);
    } catch {}
    if (c.id && this.game) this.game.removePlayer(c.id);
    if (![...this.clients].some((o) => o.id)) {
      // Ingen spillere igjen: stopp loopen og slipp verdenen, så objektet kan sovne.
      clearInterval(this.timer);
      this.timer = null;
      if (this.battle) this.closing = setTimeout(() => (this.game = null), KEEP_BATTLE);
      else this.game = null;
    }
  }

  // En ny runde i samme rom og med de samme lagene. Klientene laster siden på nytt og kommer rett inn igjen.
  again(id) {
    if (this.game.phase !== 'over' || id !== this.game.host()) return;
    const next = new Battle(this.game.roster);
    for (const o of [...this.clients]) this.drop(o, AGAIN);
    this.game = next;
  }

  tick() {
    const now = Date.now();
    // Har serveren hengt et øyeblikk, tas tiden igjen i flere steg. Ellers ville spillklokka sakke etter
    // klokka hos spillerne.
    const dt = Math.min(1, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    const steps = Math.ceil(dt / 0.1);
    for (let i = 0; i < steps; i++) this.game.tick(dt / steps);
    if (++this.ticks % SAVE_TICKS === 0) for (const c of this.clients) this.save(c);
    const msg = JSON.stringify(this.game.snapshot());
    for (const c of this.clients) {
      if (!c.id) continue;
      try {
        c.ws.send(msg);
      } catch {
        this.drop(c);
      }
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected WebSocket', { status: 426 });
      }
      const battle = battleCode(url.search);
      const open = (url.searchParams.get('room') || 'main').slice(0, 32);
      // Et vanlig rom kan ikke hete det samme som en Battle, ellers kunne man kommet inn i den utenom reglene.
      const room = battle ? `battle-${battle}` : open.startsWith('battle-') ? 'main' : open;
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(request);
    }
    return new Response('Not found', { status: 404 });
  },
};
