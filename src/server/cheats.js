// Juksekoder til testing. Den som kaller, avgjør om de er lov. Gir svaret som skal stå i
// terminalen, eller ingenting om det ikke er en kode.
export function cheat(game, id, line) {
  const s = game.ships.get(id);
  const [code, arg] = String(line).trim().toLowerCase().split(/\s+/);
  const amount = (std) => (arg === undefined ? std : /^\d{1,7}$/.test(arg) ? Number(arg) : 0);
  if (!s) return '';
  if (code === 'getgoldcoin') {
    const n = amount(10000);
    if (!n) return 'Try: getgoldcoin 5000';
    s.gold += n; // uten addGold, så det ikke teller som skatt på topplista
    s.dirty = true;
    return `+${n} gold`;
  }
  if (code === 'mats') {
    const n = amount(50);
    if (!n) return 'Try: mats 20';
    s.mats = s.mats.map((v) => v + n);
    s.dirty = true;
    return `+${n} of each material`;
  }
  return code === 'help' ? 'getgoldcoin [amount], mats [amount]' : '';
}
