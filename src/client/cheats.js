// Terminalen for juksekoder, som åpnes med tasten til venstre for 1. Den er bare med i bygget fra `npm run dev`
// (se `__CHEATS__`), så alt den trenger, lages her og ikke i index.html.

// Mac og PC er uenige om hva tasten heter på tastatur med en ekstra tast ved Z.
const KEYS = ['Backquote', 'IntlBackslash'];
const STYLE = `
  #cheats { position: fixed; left: 50%; top: 80px; transform: translateX(-50%); z-index: 11; width: min(440px, calc(100% - 16px)); padding: 10px 12px; font-size: 18px; }
  #cheats[hidden] { display: none; }
  #cheats p { margin: 0 0 3px; color: var(--muted); overflow-wrap: anywhere; }
  #cheats label { display: flex; gap: 8px; color: var(--gold); }
  #cheats input { flex: 1; min-width: 0; padding: 0; font: inherit; color: var(--text); background: none; border: 0; outline: 0; }`;

// `ready` sier om man er i spill, og `send` tar imot det som skrives.
export function createCheats(ready, send) {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);
  const box = document.createElement('div');
  box.id = 'cheats';
  box.className = 'panel';
  box.innerHTML = '<div></div><label>&gt;<input maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Cheat code"></label>';
  document.body.append(box);
  const log = box.firstChild;
  const input = box.querySelector('input');

  function open(on) {
    box.hidden = !on;
    if (on) input.focus();
    else input.blur();
  }
  function print(text) {
    const p = document.createElement('p');
    p.textContent = text;
    log.append(p);
    while (log.children.length > 8) log.firstChild.remove();
  }
  open(false);
  print('getgoldcoin [amount], mats [amount]');

  input.addEventListener('keydown', (e) => {
    e.stopPropagation(); // det som skrives, skal ikke styre skipet
    if (e.code === 'Escape' || KEYS.includes(e.code)) {
      e.preventDefault();
      open(false);
    } else if (e.key === 'Enter' && input.value.trim()) {
      print(`> ${input.value}`);
      send(input.value);
      input.value = '';
    }
  });
  addEventListener('keydown', (e) => {
    if (!KEYS.includes(e.code) || !ready()) return;
    e.preventDefault();
    open(true);
  });
  return { print, open };
}
