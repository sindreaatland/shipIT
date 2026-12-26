// Battle i klienten: havnene og kistene på havet, stillingen, målet akkurat nå, og panelet før og etter runden.
// Reglene ligger i server/battle.js, og alt her tegnes ut fra tilstanden derfra.
import * as THREE from 'three';
import { BATTLE, HARBOURS, PLAYER_COLORS, TEAMS, coast } from '../shared.js';
import { islandShape } from './world.js';
import { waveHeight } from './ocean.js';
import { toon } from './toon.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
export const TEAM_COLORS = TEAMS.map((_, i) => hex(PLAYER_COLORS[i]));
const harbourName = (team) => `${TEAMS[team]} Harbour`;

// `chest` er modellen av en kiste: [kasse, beslag, tre]. `clock` gir tiden på serveren, og `send` sender en ordre.
export function createBattle({ scene, islands, ships, chest: [box, trim, wood], makePillar, myShip, clock, send, feed, sfx }) {
  let state = null;
  const me = () => myShip()?.meta;
  const nameOf = (id) => ships.get(id)?.meta.n || 'Someone';
  // Kista fra havna til `team` som er ute, om noen er det. Det er aldri mer enn én.
  const loose = (team) => state?.ch.find((c) => c[0] === team && (c[1] === 'ship' || c[1] === 'sea'));
  const carrying = (id) => !!state?.ch.some((c) => c[1] === 'ship' && c[2] === id);

  // ---------- på havet ----------

  const makeChest = (team) => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(box, wood), new THREE.Mesh(trim, toon({ color: PLAYER_COLORS[team], emissive: PLAYER_COLORS[team], emissiveIntensity: 0.35 })));
    for (const mesh of group.children) mesh.castShadow = true;
    group.visible = false;
    scene.add(group);
    return group;
  };
  const harbours = HARBOURS.map((h, team) => {
    const color = toon({ color: PLAYER_COLORS[team], emissive: PLAYER_COLORS[team], emissiveIntensity: 0.45, flatShading: true });
    // Lagets egne kister står på stranda innerst i bukta, og de som er stjålet, i raden bak.
    const isl = islands.find((o) => o.name === harbourName(team));
    const height = islandShape(isl);
    const inward = h.side < 0 ? 0 : Math.PI; // retningen fra øya mot havna
    const spot = (a, k) => {
      const d = coast(isl, inward + a) * k;
      const [x, z] = [Math.cos(inward + a) * d, Math.sin(inward + a) * d];
      return [isl.x + x, height(x, z), isl.z + z];
    };
    const row = (owner, k) => Array.from({ length: BATTLE.chests }, (_, i) => {
      const group = makeChest(owner);
      group.position.set(...spot((i - 2) * 0.13 + 0.06, k));
      group.rotation.y = Math.PI / 2;
      group.scale.setScalar(1.5);
      return group;
    });
    const flags = [-0.75, 0.75].map((a) => {
      const [x, y, z] = spot(a, 0.8);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 24, 6).translate(0, 12, 0), wood);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 5, 9, 1, 1, 8).translate(0, 21, 4.7), color);
      pole.position.set(x, y, z);
      pole.add(flag);
      pole.castShadow = flag.castShadow = true;
      scene.add(pole);
      return flag;
    });
    return { flags, own: row(team, 0.9), taken: row(1 - team, 0.76), loose: makeChest(team), pillar: makePillar(PLAYER_COLORS[team]) };
  });

  function updateSea(t, wind) {
    harbours.forEach((h, team) => {
      h.flags.forEach((flag, i) => (flag.rotation.y = wind + Math.sin(t * 2.6 + i) * 0.14));
      const home = state.ch.filter((c) => c[0] === team && c[1] === 'home').length;
      h.own.forEach((group, i) => (group.visible = i < home));
      h.taken.forEach((group, i) => (group.visible = i < state.sc[team]));
      // Kista som er ute, og lyssøylen over den, ses av alle.
      const c = loose(team);
      const s = c?.[1] === 'ship' ? ships.get(c[2]) : null;
      const at = c?.[1] === 'sea' ? { x: c[2], y: waveHeight(c[2], c[3], t) - 0.3, z: c[3] } : s?.alive ? null : undefined;
      h.loose.visible = h.pillar.visible = at !== undefined;
      if (at === undefined) return;
      if (at) {
        h.loose.position.copy(at);
        h.loose.rotation.set(Math.sin(t * 1.3) * 0.12, t * 0.2, 0);
      } else {
        h.loose.position.copy(s.view.root.position);
        h.loose.position.y += 4.4 * s.stats.size;
        h.loose.position.x -= Math.sin(s.rot) * 3.6 * s.stats.size;
        h.loose.position.z -= Math.cos(s.rot) * 3.6 * s.stats.size;
        h.loose.rotation.set(0, s.rot, 0);
      }
      h.pillar.position.set(h.loose.position.x, 0, h.loose.position.z);
    });
  }

  // ---------- målet akkurat nå ----------

  // Hva som er viktigst for spilleren: { text, x, z, done, warn }. `done` er hvor langt lastingen er kommet.
  function goal(ship) {
    const { id, meta: { tm } } = ship;
    const foe = 1 - tm;
    if (carrying(id)) return { text: `Take the chest home to ${harbourName(tm)}`, ...HARBOURS[tm] };
    const load = state.ld.find(([who]) => who === id);
    if (load) return { text: 'Lie still! The chest is coming aboard', ...HARBOURS[foe], done: Math.min(1, 1 - (load[1] - clock()) / BATTLE.load) };
    const [ours, theirs] = [loose(tm), loose(foe)];
    const at = (c) => (c[1] === 'sea' ? { x: c[2], z: c[3] } : { x: ships.get(c[2])?.x, z: ships.get(c[2])?.z });
    if (ours) return { text: ours[1] === 'sea' ? 'Your chest is adrift! Sail over it to save it' : `Sink ${nameOf(ours[2])}, who has your chest!`, ...at(ours), warn: true };
    if (theirs) return { text: theirs[1] === 'sea' ? 'A stolen chest is adrift. Pick it up!' : `Guard ${nameOf(theirs[2])}, who has a chest`, ...at(theirs) };
    return { text: `Steal a chest: lie still in ${harbourName(foe)}`, ...HARBOURS[foe] };
  }

  // ---------- panelene ----------

  $('board').prepend(el('div', { id: 'score' }, ...['', '', ''].map((_, i) => el(i === 1 ? 'span' : 'b'))));
  const [red, time, blue] = $('score').children;
  red.style.background = TEAM_COLORS[0];
  blue.style.background = TEAM_COLORS[1];

  function updateClock() {
    const left = state.ph === 'lobby' ? BATTLE.time : Math.max(0, Math.ceil(state.until - clock()));
    if (state.ph !== 'over') time.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    time.classList.toggle('late', state.ph === 'play' && (!!state.x || left <= 60));
  }

  const order = (a) => () => send({ t: 'battle', a });
  $('battlecopy').addEventListener('click', async () => {
    $('battlelink').select();
    const ok = await navigator.clipboard.writeText(location.href).then(() => true, () => document.execCommand('copy'));
    if (ok) $('battlecopy').textContent = 'Copied';
    setTimeout(() => ($('battlecopy').textContent = 'Copy link'), 1500);
  });
  $('battleswap').addEventListener('click', order('team'));
  $('battlego').addEventListener('click', () => order(state.ph === 'over' ? 'again' : 'start')());

  // Panelet før runden og etter den. Imens er det borte.
  function drawPanel() {
    const over = state.ph === 'over';
    $('battle').hidden = state.ph === 'play';
    if (state.ph === 'play' || !me()) return;
    const mine = myShip().id;
    $('battletitle').textContent = !over ? 'Battle' : state.w === 2 ? 'A draw!' : `${TEAMS[state.w]} wins!`;
    $('battletitle').style.color = over && state.w < 2 ? TEAM_COLORS[state.w] : '';
    $('battlesay').textContent = over ? `${state.sc[0]} – ${state.sc[1]}` : `Steal ${BATTLE.chests} chests from the other harbour before they steal yours. Most chests after ${BATTLE.time / 60} minutes wins.`;
    $('battlesay').classList.toggle('big', over);
    $('battleshare').hidden = $('battleswap').hidden = over;
    $('battlelink').value = location.href;
    $('battleteams').replaceChildren(
      ...TEAMS.map((name, team) => {
        const crew = state.pl.filter(([id]) => ships.get(id)?.meta.tm === team).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
        const rows = crew.map(([id, chests, sunk]) => el('li', { className: id === mine ? 'me' : '' }, el('span', { textContent: nameOf(id) }),
          ...(over ? [el('small', { textContent: `${chests} ${chests === 1 ? 'chest' : 'chests'}, ${sunk} sunk, ${ships.get(id).meta.s} gold` })] : [])));
        const box = el('section', {}, el('h3', { textContent: `${name} team` }), el('ul', {}, ...rows));
        box.style.setProperty('--team', TEAM_COLORS[team]);
        return box;
      }),
    );
    const host = state.host === mine;
    $('battlego').hidden = !host;
    $('battlego').textContent = over ? 'New round' : 'Start the round';
    $('battlewait').hidden = host;
    $('battlewait').textContent = `Waiting for ${nameOf(state.host)} to start ${over ? 'a new round' : 'the round'}`;
  }

  return {
    get on() {
      return state?.ph === 'play';
    },
    get over() {
      return state?.ph === 'over';
    },
    carrying,
    set(next) {
      const was = state;
      state = next;
      red.textContent = state.sc[0];
      blue.textContent = state.sc[1];
      drawPanel();
      if (!was) return;
      if (was.ph !== state.ph) {
        sfx.bell();
        if (state.ph === 'play') feed('The round has begun!');
      }
      if (state.x && !was.x) feed('It is a tie! The next chest wins');
    },
    // Navnene og lagene i panelet kommer fra skipene.
    redraw() {
      if (state && state.ph !== 'play') drawPanel();
    },
    event(what, id, team) {
      const who = el('b', { textContent: nameOf(id) });
      if (what === 'took') feed(who, ` has a chest from ${harbourName(team)}`);
      else if (what === 'won') feed(who, ` brought home a chest for ${TEAMS[1 - team]}!`);
      else if (what === 'lost') feed(who, ' lost the chest. It is adrift!');
      else if (id) feed(who, ` saved a chest for ${TEAMS[team]}`);
      else feed(`A chest drifted back to ${harbourName(team)}`);
      // Gode nyheter for laget mitt har en annen lyd enn dårlige.
      const good = (what === 'took' || what === 'won') === (team !== me()?.tm);
      if (good) sfx.quest();
      else sfx.bell();
    },
    goal: (ship) => (state?.ph === 'play' && ship?.alive ? goal(ship) : null),
    update(t, wind) {
      if (!state) return;
      updateSea(t, wind);
      updateClock();
    },
    // Til kartene: havnene og kista som flyter.
    marks: () => HARBOURS.map((h, team) => ({ ...h, color: TEAM_COLORS[team], loose: loose(team) })),
  };
}
