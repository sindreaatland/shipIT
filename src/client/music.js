// Bakgrunnsmusikk fra serveren. Cloudflare tar maks 25 MiB per fil, så musikken ligger som biter
// (public/music/theme-1.mp3, theme-2.mp3 … laget med scripts/split-music.mjs) som spilles etter
// hverandre i løkke.
const el = new Audio();
el.volume = 0.35;

let part = 0;
let on = localStorage.getItem('music') !== 'off';

function load(n) {
  part = n;
  el.src = `/music/theme-${n}.mp3`;
  if (on) el.play().catch(() => {});
}
el.addEventListener('ended', () => load(part + 1));
// Finnes ikke neste bit, er musikken slutt: start forfra. Mangler første bit, er det ingen musikk.
el.addEventListener('error', () => part > 1 && load(1));

// Kalles når spillet starter (etter et klikk, ellers nekter nettleseren å spille av).
export function initMusic() {
  if (!part) load(1);
  return on;
}

export function toggleMusic() {
  on = !on;
  localStorage.setItem('music', on ? 'on' : 'off');
  if (on) el.play().catch(() => {});
  else el.pause();
  return on;
}

export function muteMusic(muted) {
  el.muted = muted;
}
