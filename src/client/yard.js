// Verftet på skjermen: faner for delene av skuta, kort å velge mellom, og hva valget gjør med tallene før man
// kjøper. Skuta selv, kameraet og prøveskytingen styres fra main.js.
import { UPGRADES, MATERIALS, matNeed, CREW, GEAR, onDuty, PARTS, AMMO, MAX_AMMO, SHIP, SHIPS, KEGS, OIL, levelCap, changeShip, shipStats, cannonRange, sellPrice, shipWorth } from '../shared.js';

const $ = (id) => document.getElementById(id);
const up = (key) => ({ up: UPGRADES.findIndex((u) => u.key === key) });
const types = (part) => PARTS[part].list.map((_, k) => ({ part, k }));

const TABS = [
  { key: 'ship', name: 'Ship', groups: [['Each ship has her own upgrades', SHIPS.map((_, ship) => ({ ship })).sort((a, b) => SHIPS[a.ship].cost - SHIPS[b.ship].cost)]] },
  { key: 'gun', name: 'Cannons', groups: [['Pick one', types('gun')], ['Improve', [up('cannons'), up('power'), up('range')]]] },
  { key: 'rig', name: 'Sails', groups: [['Pick one', types('rig')], ['Improve', [up('sails')]]] },
  { key: 'wood', name: 'Hull', groups: [['Pick one', types('wood')], ['Improve', [up('hull')]]] },
  { key: 'crew', name: 'Crew', groups: [[(m) => `On duty: ${onDuty(m.cr, m.l[SHIP]).length} of ${SHIPS[m.l[SHIP]].crew}`, CREW.map((_, crew) => ({ crew }))], ['Improve', [up('reload'), up('repair')]]] },
  { key: 'hold', name: 'Hold', groups: [[(m) => `Gear: ${onDuty(m.gr, m.l[SHIP]).length} of ${SHIPS[m.l[SHIP]].crew} rigged`, GEAR.map((_, gear) => ({ gear }))], ['Ammunition', AMMO.map((_, ammo) => ({ ammo })).slice(1)], ['Astern', [{ up: KEGS }, { up: OIL }]]] },
];

// Navnet på delene i beskjeden om skipet fra serveren: typen i bruk, og hvilke som er kjøpt.
export const META = { gun: ['u', 'us'], rig: ['r', 'rs'], wood: ['w', 'ws'] };
export const lookStats = (o) => shipStats(o.l, 'p', o.u, o.r, o.w, o.cr);

// Det skuta har et visst antall plasser til: lista, feltet i beskjeden fra serveren, og ordene på kortene.
const BERTHS = {
  crew: { list: CREW, own: 'cr', on: 'On duty', off: 'Ashore', use: 'Put on duty', buy: 'Hire', sell: 'Let go', out: 'Takes over from the' },
  gear: { list: GEAR, own: 'gr', on: 'Rigged', off: 'Owned', use: 'Rig', buy: 'Buy', sell: 'Sell', out: 'Replaces the' },
};

const STATS = [
  ['Hull', 720, 0, '', (s) => s.maxHp],
  ['Speed', 46, 1, ' knots', (s) => s.maxSpeed],
  ['Turning', 2, 2, '', (s) => s.turn],
  ['Damage', 500, 0, ' a second', (s) => (s.shots * s.damage) / s.reload],
  ['Range', 180, 0, ' m', (s) => cannonRange(s)],
  ['Repairs', 37, 1, ' a second', (s) => s.regen],
];

// Alt som skal stå om et valg: navn, tekst, merkelappen på kortet, knappen, og hvordan skuta blir med det.
function describe(it, m) {
  const price = (cost, verb) => (m.g >= cost ? { label: `${verb} for ${cost} gold`, can: true } : { label: `${cost} gold. You need ${cost - m.g} more` });
  if (it.part) {
    const t = PARTS[it.part].list[it.k];
    const [now, own] = META[it.part];
    const look = { ...m, [now]: it.k };
    const on = m[now] === it.k;
    const act = on ? { label: 'Equipped' } : m[own][it.k] ? { label: 'Equip', can: true } : price(t.cost, 'Buy');
    return { name: t.name, desc: t.desc, tag: on ? 'Equipped' : m[own][it.k] ? 'Owned' : t.cost, on, act, look, send: { t: 'equip', p: it.part, k: it.k }, sale: !m[own][it.k] };
  }
  if (it.ammo) {
    const a = AMMO[it.ammo];
    const full = m.am[it.ammo] + a.pack > MAX_AMMO;
    return { name: a.name, desc: `${a.desc}. ${m.am[it.ammo]} on board`, tag: a.cost, act: full ? { label: 'The hold is full' } : price(a.cost, `Buy ${a.pack}`), look: m, send: { t: 'pack', k: it.ammo } };
  }
  for (const [t, w] of Object.entries(BERTHS)) {
    if (!(t in it)) continue;
    const k = it[t];
    const { name, desc, cost } = w.list[k];
    const duty = onDuty(m[w.own], m.l[SHIP]);
    const on = duty.includes(k);
    const had = m[w.own].includes(k);
    // Er det fullt, må den eller det som har vært lengst i bruk, vike.
    const out = !on && duty.length >= SHIPS[m.l[SHIP]].crew ? w.list[duty[0]].name.toLowerCase() : '';
    return {
      name, on, desc: out ? `${desc}. ${w.out} ${out}` : desc, tag: on ? w.on : had ? w.off : cost, sale: !had,
      look: on ? m : { ...m, [w.own]: [...m[w.own].filter((o) => o !== k), k] }, send: { t, k },
      act: on ? { label: w.on } : had ? { label: w.use, can: true } : price(cost, w.buy),
    };
  }
  if ('ship' in it) {
    const { name, desc, cost } = SHIPS[it.ship];
    const on = m.l[SHIP] === it.ship;
    const had = m.f[it.ship];
    return {
      name, desc, on, look: on ? m : { ...m, l: changeShip(m.l, it.ship, had) }, send: { t: 'sail', k: it.ship }, sale: !on && !had,
      tag: on ? 'Sailing' : had ? 'Owned' : cost,
      act: on ? { label: 'Sailing' } : had ? { label: 'Sail her', can: true } : price(cost, 'Buy'),
    };
  }
  const u = UPGRADES[it.up];
  const lv = m.l[it.up];
  const cap = levelCap(m.l, it.up);
  const cost = u.costs[lv];
  const next = { ...m, l: m.l.map((v, i) => v + (i === it.up ? 1 : 0)) };
  if (u.stock) return { name: u.name, desc: `${u.desc}. ${lv} of ${cap} on board`, tag: cost ?? 'Full', act: cost === undefined ? { label: 'No room for more' } : price(cost, 'Buy one'), look: m, send: { t: 'buy', k: it.up } };
  const need = lv < cap ? matNeed(m.l, it.up) : 0;
  const mat = MATERIALS[u.mat];
  const act = cost === undefined ? { label: 'Top level' } : lv >= cap ? { label: 'Needs a bigger ship' } : price(cost, `Level ${lv + 1}`);
  if (act.can && need) {
    if (m.mt[u.mat] < need) Object.assign(act, { can: false, label: `Needs ${need} ${mat.name}. You have ${m.mt[u.mat]}` });
    else act.label += ` + ${need} ${mat.key}`;
  }
  return { name: u.name, desc: need > m.mt[u.mat] ? `${u.desc}. ${mat.from}` : u.desc, pips: [lv, cap, u.costs.length], tag: cost === undefined ? 'Max' : lv >= cap ? 'Bigger ship' : need ? `${cost} + ${need} ${mat.key}` : cost, act, look: lv < cap ? next : m, send: { t: 'buy', k: it.up }, sale: true };
}

// Kan det selges, og for hvor mye? Forråd og kuler er til å bruke opp, og skuta man seiler, må man gå fra borde på først.
function saleOf(it, m) {
  const offer = (w, k, sum, verb = 'Sell') => ({ label: `${verb} for ${sellPrice(sum)} gold`, send: { t: 'sell', w, k } });
  if (it.part) {
    const { cost } = PARTS[it.part].list[it.k];
    return cost && m[META[it.part][1]][it.k] ? offer(it.part, it.k, cost) : null;
  }
  for (const [t, w] of Object.entries(BERTHS)) if (t in it) return m[w.own].includes(it[t]) ? offer(t, it[t], w.list[it[t]].cost, w.sell) : null;
  if ('ship' in it) return SHIPS[it.ship].cost && m.f[it.ship] && it.ship !== m.l[SHIP] ? offer('ship', it.ship, shipWorth(m.f[it.ship], m.pd[it.ship])) : null;
  if (!('up' in it) || UPGRADES[it.up].stock || !m.l[it.up]) return null;
  return offer('up', it.up, UPGRADES[it.up].costs[m.l[it.up] - 1], `Sell level ${m.l[it.up]}`);
}

// Har spilleren råd til noe som gjør skuta bedre? Forråd og kuler teller ikke.
const onSale = (tab, m) => tab.groups.some(([, items]) => items.some((it) => {
  const d = describe(it, m);
  return d.sale && d.act.can;
}));
export const canImprove = (m) => TABS.some((tab) => onSale(tab, m));

// `send` sender kjøpet, `show` kalles når skuta skal vise et annet valg, og `turn` når fanen er byttet.
export function createYard({ send, show, turn }) {
  let meta = null;
  let tab = TABS[1];
  let pick = null;
  let cards = [];
  let asked = ''; // salget som venter på det andre trykket
  let heads = []; // overskriftene som følger med på hva man har

  const tabs = TABS.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = o.name;
    b.addEventListener('click', () => open(o.key));
    $('yardtabs').append(b);
    return b;
  });
  const bars = STATS.map(([name]) => {
    const el = document.createElement('div');
    el.innerHTML = `<span>${name}</span><b></b><i><u></u><s></s></i>`;
    $('yardstats').append(el);
    return el;
  });

  const mats = MATERIALS.map((o) => {
    const el = document.createElement('span');
    el.style.setProperty('--mat', `#${o.color.toString(16).padStart(6, '0')}`);
    el.title = o.from;
    $('yardmats').append(el);
    return el;
  });

  function open(key) {
    tab = TABS.find((o) => o.key === key);
    cards = [];
    heads = [];
    $('yardcards').replaceChildren(...tab.groups.flatMap(([title, items]) => {
      const h = Object.assign(document.createElement('h3'), { textContent: typeof title === 'function' ? title(meta) : title });
      if (typeof title === 'function') heads.push([h, title]);
      return [h, ...items.map((it) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.innerHTML = '<span></span><em></em><small></small>';
        el.addEventListener('click', () => {
          pick = it;
          asked = '';
          refresh();
        });
        cards.push([el, it]);
        return el;
      })];
    }));
    $('yardcards').scrollTop = 0;
    // Det som er i bruk, er valgt til å begynne med. Ellers det første på lista.
    const all = cards.map(([, it]) => it);
    pick = all.find((it) => describe(it, meta).on) || all[0];
    refresh();
    turn(tab.key);
  }

  function refresh() {
    tabs.forEach((b, i) => {
      b.setAttribute('aria-pressed', TABS[i] === tab);
      b.classList.toggle('sale', onSale(TABS[i], meta));
    });
    for (const [el, it] of cards) {
      const d = describe(it, meta);
      el.setAttribute('aria-pressed', it === pick);
      el.classList.toggle('on', !!d.on);
      el.classList.toggle('can', !!d.act.can);
      el.querySelector('span').textContent = d.name;
      el.querySelector('em').textContent = d.tag;
      el.querySelector('small').textContent = d.desc;
      if (d.pips) {
        const pips = Object.assign(document.createElement('span'), { className: 'pips' });
        for (let i = 0; i < d.pips[2]; i++) pips.append(Object.assign(document.createElement('i'), { className: i < d.pips[0] ? 'on' : i >= d.pips[1] ? 'off' : '' }));
        el.querySelector('small').append(pips);
      }
    }
    const d = describe(pick, meta);
    for (const [h, title] of heads) h.textContent = title(meta);
    $('yardgold').textContent = `${meta.g} gold`;
    MATERIALS.forEach((o, i) => (mats[i].textContent = `${meta.mt[i]} ${o.name}`));
    $('yardname').textContent = d.name;
    $('yarddesc').textContent = d.desc;
    $('yarddo').textContent = d.act.label;
    $('yarddo').disabled = !d.act.can;
    // Salg krever to trykk, så ingen selger noe i vanvare.
    const sale = saleOf(pick, meta);
    if (sale?.label !== asked) asked = '';
    $('yardsell').hidden = !sale;
    $('yardsell').classList.toggle('sure', !!asked);
    $('yardsell').textContent = asked ? `Sure? ${asked}` : sale?.label || '';
    const [now, then] = [lookStats(meta), lookStats(d.look)];
    STATS.forEach(([, max, digits, unit, get], i) => {
      const [a, b] = [get(now), get(then)];
      const diff = Number((b - a).toFixed(digits));
      const at = (v) => Math.min(100, (v / max) * 100);
      const bar = bars[i];
      bar.className = diff > 0 ? 'up' : diff < 0 ? 'down' : '';
      bar.querySelector('b').textContent = b.toFixed(digits) + unit + (diff ? ` (${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(digits)})` : '');
      bar.querySelector('u').style.width = `${at(Math.min(a, b))}%`;
      Object.assign(bar.querySelector('s').style, { left: `${at(Math.min(a, b))}%`, width: `${at(Math.max(a, b)) - at(Math.min(a, b))}%` });
    });
    show(d.look);
  }

  // Et dobbeltklikk skal ikke kjøpe to nivåer.
  let bought = 0;
  $('yarddo').addEventListener('click', () => {
    const d = describe(pick, meta);
    if (!d.act.can || performance.now() - bought < 600) return;
    bought = performance.now();
    send(d.send);
  });
  $('yardsell').addEventListener('click', () => {
    const sale = saleOf(pick, meta);
    if (!sale || performance.now() - bought < 600) return;
    if (asked) {
      bought = performance.now();
      asked = '';
      send(sale.send);
    } else asked = sale.label;
    refresh();
  });

  return {
    open(m, key = tab.key) {
      meta = m;
      open(key);
    },
    update(m) {
      meta = m;
      refresh();
    },
    tab: () => tab.key,
  };
}
