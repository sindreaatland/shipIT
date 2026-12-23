// Skipsterminalen. Den åpnes med tasten til venstre for 1 eller fra menyen på Esc, og svarer som en pirat (se parley.js).
import { parley, BOOT, IDLE } from './parley.js';

// Mac og PC er uenige om hva tasten heter på tastatur med en ekstra tast ved Z.
const KEYS = ['Backquote', 'IntlBackslash'];
const MAX_LINES = 60;
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// `ready` sier om man er i spill, og `who` gir navnet på spilleren og skuta. `send` kan ta seg av en linje selv.
// Da gir den true, og svaret kommer til `hear`.
export function createTerminal({ ready, who, send }) {
  const box = $('terminal');
  const log = $('termlog');
  const input = $('termline');
  const queue = []; // linjer som venter på å bli skrevet ut
  const past = []; // det spilleren har skrevet, til pil opp
  const asked = []; // linjer `send` har tatt, og som venter på svar
  let at = 0;
  let writing = false;
  let hurry = false; // skriv ut det som venter med en gang, for spilleren er alt på neste linje
  let booted = false;
  let idle = 0;

  function add(text, kind) {
    const p = document.createElement('p');
    p.className = kind;
    p.textContent = text;
    log.append(p);
    while (log.children.length > MAX_LINES) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    return p;
  }
  // Svarene tikker fram noen tegn om gangen, én linje etter den andre.
  async function print(text, kind = '') {
    queue.push([text, kind]);
    if (writing) return;
    writing = true;
    while (queue.length) {
      const [line, k] = queue.shift();
      if (k === 'said') hurry = false;
      const p = add(k === 'said' ? line : '', k);
      for (let i = 2; k !== 'said' && i < line.length + 2; i += 2) {
        p.textContent = hurry ? line : line.slice(0, i);
        log.scrollTop = log.scrollHeight;
        if (hurry) break;
        await wait(16);
      }
    }
    writing = false;
  }
  const prompt = () => `${who().name.toLowerCase().replace(/\s+/g, '_')}@${who().ship.toLowerCase()}:~$`;

  // Står den åpen en stund uten at noen skriver, mumler den for seg selv.
  function mutter() {
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (box.hidden) return;
      if (!input.value && !writing) print(IDLE[Math.floor(Math.random() * IDLE.length)], 'dim');
      mutter();
    }, 14000 + Math.random() * 10000);
  }

  function open(on) {
    box.hidden = !on;
    if (!on) {
      clearTimeout(idle);
      input.blur();
      return;
    }
    $('termprompt').textContent = prompt();
    input.focus();
    mutter();
    if (!booted) for (const line of BOOT) print(line, 'dim');
    booted = true;
  }

  const answer = (line) => print(parley(line, who().name));
  function enter(line) {
    hurry = writing;
    print(`${prompt()} ${line}`, 'said');
    past.push(line);
    at = past.length;
    mutter();
    const word = line.toLowerCase();
    if (word === 'clear' || word === 'cls') {
      queue.length = 0;
      log.replaceChildren();
    } else if (word === 'exit' || word === 'quit') {
      print('Fair winds, captain.');
      setTimeout(() => open(false), 900);
    } else if (send(line)) asked.push(line);
    else answer(line);
  }

  input.addEventListener('keydown', (e) => {
    e.stopPropagation(); // det som skrives, skal ikke styre skipet
    if (e.code === 'Escape' || KEYS.includes(e.code)) {
      e.preventDefault();
      open(false);
    } else if (e.key === 'Enter' && input.value.trim()) {
      const line = input.value.trim();
      input.value = '';
      enter(line);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      at = Math.min(past.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = past[at] || '';
    }
  });
  box.addEventListener('click', () => input.focus());
  addEventListener('keydown', (e) => {
    if (!KEYS.includes(e.code) || !ready()) return;
    e.preventDefault();
    open(true);
  });

  return {
    open,
    // Svaret på en linje `send` tok seg av. Er det tomt, svarer piraten i stedet.
    hear(text) {
      const line = asked.shift() || '';
      if (text) print(text);
      else answer(line);
    },
  };
}
