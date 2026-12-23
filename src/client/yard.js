// Verftet på skjermen: faner for delene av skuta, kort å velge mellom, og hva valget gjør med tallene før man
// kjøper. Skuta selv, kameraet og prøveskytingen styres fra main.js.
import { UPGRADES, PARTS, AMMO, MAX_AMMO, SHIP, SHIP_CLASSES, KEGS, OIL, levelCap, nextShip, shipStats, cannonRange } from '../shared.js';

const $ = (id) => document.getElementById(id);
const up = (key) => ({ up: UPGRADES.findIndex((u) => u.key === key) });
const types = (part) => PARTS[part].list.map((_, k) => ({ part, k }));

const TABS = [
  { key: 'ship', name: 'Ship', groups: [['Ships', SHIP_CLASSES.map((_, cls) => ({ cls }))]] },
  { key: 'gun', name: 'Cannons', groups: [['Pick one', types('gun')], ['Improve', [up('cannons'), up('power'), up('range')]]] },
  { key: 'rig', name: 'Sails', groups: [['Pick one', types('rig')], ['Improve', [up('sails')]]] },
  { key: 'wood', name: 'Hull', groups: [['Pick one', types('wood')], ['Improve', [up('hull')]]] },
  { key: 'crew', name: 'Crew', groups: [['Improve', [up('reload'), up('repair')]]] },
  { key: 'hold', name: 'Hold', groups: [['Ammunition', AMMO.map((_, ammo) => ({ ammo })).slice(1)], ['Astern', [{ up: KEGS }, { up: OIL }]]] },
];

const SHIP_TEXT = ['Where everyone starts', 'Three masts and more cannons', 'Two gun decks, and frightening'];

// Navnet på delene i beskjeden om skipet fra serveren: typen i bruk, og hvilke som er kjøpt.
export const META = { gun: ['u', 'us'], rig: ['r', 'rs'], wood: ['w', 'ws'] };
export const lookStats = (o) => shipStats(o.l, 'p', o.u, o.r, o.w);

const STATS = [
  ['Hull', 600, 0, '', (s) => s.maxHp],
  ['Speed', 34, 1, ' knots', (s) => s.maxSpeed],
  ['Turning', 1.6, 2, '', (s) => s.turn],
  ['Damage', 380, 0, ' a second', (s) => (s.shots * s.damage) / s.reload],
  ['Range', 230, 0, ' m', (s) => cannonRange(s)],
  ['Repairs', 21, 1, ' a second', (s) => s.regen],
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
  if ('cls' in it) {
    const have = m.l[SHIP];
    const cost = UPGRADES[SHIP].costs[it.cls - 1];
    const l = it.cls === have ? m.l : UPGRADES.map((u, i) => (i === SHIP ? it.cls : nextShip(m.l)[i]));
    const act = it.cls === have ? { label: 'Sailing' } : it.cls < have ? { label: 'You have outgrown her' } : it.cls > have + 1 ? { label: `Sail a ${SHIP_CLASSES[it.cls - 1].toLowerCase()} first` } : price(cost, 'Buy');
    return {
      name: SHIP_CLASSES[it.cls], on: it.cls === have, act, sale: true, look: { ...m, l }, send: { t: 'buy', k: SHIP },
      desc: it.cls > have ? `${SHIP_TEXT[it.cls]}. Better from day one, but her upgrades start from zero` : SHIP_TEXT[it.cls],
      tag: it.cls === have ? 'Sailing' : it.cls < have ? '' : cost,
    };
  }
  const u = UPGRADES[it.up];
  const lv = m.l[it.up];
  const cap = levelCap(m.l, it.up);
  const cost = u.costs[lv];
  const next = { ...m, l: m.l.map((v, i) => v + (i === it.up ? 1 : 0)) };
  if (u.stock) return { name: u.name, desc: `${u.desc}. ${lv} of ${cap} on board`, tag: cost ?? 'Full', act: cost === undefined ? { label: 'No room for more' } : price(cost, 'Buy one'), look: m, send: { t: 'buy', k: it.up } };
  const act = cost === undefined ? { label: 'Top level' } : lv >= cap ? { label: 'Needs a bigger ship' } : price(cost, `Level ${lv + 1}`);
  return { name: u.name, desc: u.desc, pips: [lv, cap, u.costs.length], tag: cost === undefined ? 'Max' : lv >= cap ? 'Bigger ship' : cost, act, look: lv < cap ? next : m, send: { t: 'buy', k: it.up }, sale: true };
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

  function open(key) {
    tab = TABS.find((o) => o.key === key);
    cards = [];
    $('yardcards').replaceChildren(...tab.groups.flatMap(([title, items]) => {
      const h = Object.assign(document.createElement('h3'), { textContent: title });
      return [h, ...items.map((it) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.innerHTML = '<span></span><em></em><small></small>';
        el.addEventListener('click', () => {
          pick = it;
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
    $('yardgold').textContent = `${meta.g} gold`;
    $('yardname').textContent = d.name;
    $('yarddesc').textContent = d.desc;
    $('yarddo').textContent = d.act.label;
    $('yarddo').disabled = !d.act.can;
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
