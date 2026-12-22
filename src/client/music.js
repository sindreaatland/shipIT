// Bakgrunnsmusikk i løkke (laget med scripts/make-music.py). Hele fila hentes før den spilles, for
// Safari spiller bare lydfiler rett fra servere som kan sende dem i biter, og det gjør ikke Cloudflare.
const el = new Audio();
el.volume = 0.35;
el.loop = true;

let started = false;
let loading = null;
let on = localStorage.getItem('music') !== 'off';

function load() {
  loading ||= fetch('/music/sjovise.m4a')
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(res.status)))
    .then((data) => {
      el.src = URL.createObjectURL(new Blob([data], { type: 'audio/mp4' }));
    })
    .catch(() => (loading = null)); // prøver igjen neste gang musikken slås på
  return loading;
}
if (on) load();

async function play() {
  await load();
  if (!started || !on || !el.src || !el.paused) return;
  // Ble fila ferdig for lenge etter klikket, sier nettleseren nei. Da starter musikken ved neste trykk.
  el.play().catch(() => {
    for (const type of ['pointerup', 'keydown']) addEventListener(type, play, { once: true });
  });
}

// Kalles når spillet starter (etter et klikk, ellers nekter nettleseren å spille av).
export function initMusic() {
  started = true;
  play();
  return on;
}

export function toggleMusic() {
  on = !on;
  localStorage.setItem('music', on ? 'on' : 'off');
  if (on) play();
  else el.pause();
  return on;
}

export function muteMusic(muted) {
  el.muted = muted;
}
