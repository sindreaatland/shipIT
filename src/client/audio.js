// Lyd: alt syntetiseres med WebAudio, ingen lydfiler. Lyder ute i verden får styrke, stereoplassering,
// demping og forsinkelse etter avstanden til kameraet, så et skudd langt unna drønner inn litt etter glimtet.
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

let ctx = null;
let master = null;
let verb = null;
let noise = null;
let muted = false;
const amb = {};
const ear = { x: 0, z: 0, rx: 1, rz: 0 };

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    ctx = new AudioContext();
  } catch {
    return;
  }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 5;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.85;
  master.connect(comp);

  // Romklang: en støyhale som dør ut, så smell ruller utover åpent hav.
  const ir = ctx.createBuffer(2, ctx.sampleRate * 2.8, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.4;
  }
  verb = ctx.createConvolver();
  verb.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  verb.connect(wet).connect(master);

  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // Bakgrunn: dønninger, vind i riggen og vann langs skroget. Styrken settes i ambience().
  const layer = (type, freq, q) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = rand(0.8, 1.1);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(master);
    src.start();
    return { f, g };
  };
  amb.sea = layer('lowpass', 420, 0.3);
  amb.hiss = layer('bandpass', 2600, 0.6);
  amb.wind = layer('bandpass', 520, 1.6);
  amb.hull = layer('highpass', 1700, 0.4);
  amb.creak = rand(3, 6);
  amb.gull = rand(6, 14);
}

export function setMuted(on) {
  muted = on;
  if (master) master.gain.setTargetAtTime(on ? 0 : 0.85, ctx.currentTime, 0.05);
}

// Kameraets posisjon og retningen mot høyre i bildet.
export function setListener(x, z, rx, rz) {
  Object.assign(ear, { x, z, rx, rz });
}

// Hvordan en lyd i (x, z) høres fra kameraet. Uten posisjon ligger lyden midt i øret.
function place(x, z) {
  if (x === undefined) return { vol: 1, pan: 0, delay: 0, top: 16000 };
  const dx = x - ear.x;
  const dz = z - ear.z;
  const d = Math.hypot(dx, dz);
  return {
    vol: 1 / (1 + (d / 95) ** 2),
    pan: clamp((dx * ear.rx + dz * ear.rz) / Math.max(d, 40), -0.85, 0.85),
    delay: Math.min(d / 340, 0.9),
    top: 16000 / (1 + d / 70), // fjerne lyder mister diskanten
  };
}

function out(node, pan, wet) {
  let end = node;
  if (pan) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    end = p;
  }
  end.connect(master);
  if (wet) {
    const g = ctx.createGain();
    g.gain.value = wet;
    end.connect(g).connect(verb);
  }
}

// Støystøt gjennom et filter som sveiper fra f0 til f1.
function hiss({ at = 0, dur, vol, type = 'lowpass', f0, f1 = f0, q = 0.7, attack = 0.004, pan = 0, wet = 0 }) {
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = rand(0.7, 1.3);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g);
  out(g, pan, wet);
  src.start(t, rand(0, 1));
  src.stop(t + dur + 0.05);
}

// Tone som glir fra f0 til f1.
function tone({ at = 0, dur, vol, type = 'sine', f0, f1 = f0, attack = 0.006, pan = 0, wet = 0, vibrato = 0 }) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  if (vibrato) {
    const l = ctx.createOscillator();
    l.frequency.value = rand(9, 14);
    const lg = ctx.createGain();
    lg.gain.value = vibrato;
    l.connect(lg).connect(o.frequency);
    l.start(t);
    l.stop(t + dur + 0.05);
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  out(g, pan, wet);
  o.start(t);
  o.stop(t + dur + 0.05);
}

// Klokkeklang: uharmoniske overtoner som dør ut i ulik takt.
function bell(freq, vol, at, dur = 1.4, wet = 0.5) {
  [[1, 1], [2.41, 0.5], [3.02, 0.32], [4.53, 0.18], [5.95, 0.1]].forEach(([k, a], i) => {
    tone({ at, dur: dur / (1 + i * 0.45), vol: vol * a, f0: freq * k, wet });
  });
}

const ready = () => ctx && !muted;

export const sfx = {
  // Kanonskudd: skarpt smell, tungt drønn, dunk i brystet og et ekko som ruller bort.
  cannon(x, z, extraDelay = 0) {
    if (!ready()) return;
    const { vol, pan, delay, top } = place(x, z);
    if (vol < 0.015) return;
    const at = delay + extraDelay;
    const pitch = rand(0.85, 1.15);
    hiss({ at, dur: 0.06, vol: 0.5 * vol, type: 'highpass', f0: 1400, pan });
    hiss({ at, dur: 0.6, vol: 0.95 * vol, f0: Math.min(top, 1500 * pitch), f1: 80, pan, wet: 0.5 });
    tone({ at, dur: 0.42, vol: 0.9 * vol, f0: 150 * pitch, f1: 36, pan });
    hiss({ at: at + 0.1, dur: 1.7, vol: 0.22 * vol, f0: 320, f1: 50, pan, wet: 0.9, attack: 0.15 });
  },
  // Kule i treverk: dunk og en byge av splinter. `mine` er treff i ditt eget skip.
  hit(x, z, mine) {
    if (!ready()) return;
    const { vol, pan, delay, top } = place(x, z);
    if (vol < 0.02) return;
    const v = vol * (mine ? 1.5 : 1);
    tone({ at: delay, dur: 0.2, vol: 0.7 * v, f0: 190, f1: 55, pan });
    hiss({ at: delay, dur: 0.16, vol: 0.5 * v, f0: Math.min(top, 3200), f1: 400, pan, wet: 0.2 });
    for (let i = 0; i < 5; i++) {
      hiss({ at: delay + rand(0.01, 0.2), dur: rand(0.03, 0.07), vol: rand(0.15, 0.4) * v, type: 'bandpass', f0: Math.min(top, rand(1100, 3400)), q: 5, pan });
    }
    if (mine) tone({ dur: 0.5, vol: 0.5, f0: 70, f1: 30 });
  },
  // Harpun eller entrehaker: et smekk, tau som løper ut, og treverk som knirker når det strammes.
  rope(x, z) {
    if (!ready()) return;
    const { vol, pan, delay } = place(x, z);
    if (vol < 0.03) return;
    tone({ at: delay, dur: 0.12, vol: 0.5 * vol, f0: 320, f1: 90, pan });
    for (let i = 0; i < 9; i++) hiss({ at: delay + 0.05 + i * 0.045, dur: 0.03, vol: 0.2 * vol, type: 'bandpass', f0: 1900 + i * 130, q: 7, pan });
    tone({ at: delay + 0.5, dur: 0.5, vol: 0.1 * vol, type: 'sawtooth', f0: 120, f1: 170, pan, vibrato: 14, attack: 0.1 });
  },
  // Røykpottene freser i gang.
  pots(x, z) {
    if (!ready()) return;
    const { vol, pan, delay, top } = place(x, z);
    if (vol < 0.03) return;
    hiss({ at: delay, dur: 2.4, vol: 0.4 * vol, type: 'bandpass', f0: Math.min(top, 2400), f1: 500, q: 0.6, pan, wet: 0.4, attack: 0.12 });
  },
  // Kule i sand og stein.
  thud(x, z) {
    if (!ready()) return;
    const { vol, pan, delay } = place(x, z);
    if (vol < 0.03) return;
    tone({ at: delay, dur: 0.18, vol: 0.5 * vol, f0: 120, f1: 45, pan });
    hiss({ at: delay, dur: 0.35, vol: 0.3 * vol, type: 'bandpass', f0: 900, f1: 300, q: 0.8, pan });
  },
  // Plask: et dypt «plomp», sprut som faller ned igjen, og et par bobler.
  splash(x, z) {
    if (!ready()) return;
    const { vol, pan, delay, top } = place(x, z);
    if (vol < 0.04) return;
    tone({ at: delay, dur: 0.16, vol: 0.3 * vol, f0: 260, f1: 70, pan });
    hiss({ at: delay, dur: 0.14, vol: 0.3 * vol, type: 'bandpass', f0: 700, f1: Math.min(top, 2600), q: 0.9, pan });
    hiss({ at: delay + 0.12, dur: 0.6, vol: 0.2 * vol, type: 'bandpass', f0: Math.min(top, 2800), f1: 900, q: 0.7, pan, attack: 0.05 });
    for (let i = 0; i < 3; i++) tone({ at: delay + rand(0.15, 0.5), dur: 0.07, vol: 0.07 * vol, f0: rand(320, 520), f1: rand(700, 1100), pan });
  },
  // Senkning: eksplosjon, skroget som stønner og gir etter, og luft som bobler opp.
  sink(x, z) {
    if (!ready()) return;
    const { vol, pan, delay } = place(x, z);
    if (vol < 0.02) return;
    hiss({ at: delay, dur: 1.5, vol: 1.1 * vol, f0: 1200, f1: 45, pan, wet: 0.8 });
    tone({ at: delay, dur: 0.9, vol: 1.0 * vol, f0: 110, f1: 28, pan });
    for (let i = 0; i < 3; i++) {
      tone({ at: delay + 0.5 + i * rand(0.6, 0.9), dur: rand(0.7, 1.2), vol: 0.16 * vol, type: 'sawtooth', f0: rand(95, 140), f1: rand(45, 70), pan, wet: 0.5, vibrato: 12, attack: 0.1 });
    }
    for (let i = 0; i < 16; i++) tone({ at: delay + rand(0.8, 4), dur: 0.08, vol: rand(0.03, 0.09) * vol, f0: rand(180, 420), f1: rand(500, 900), pan });
  },
  // Gull: lyst myntklirr som stiger i tone når du plukker flere på rad. Kister får et drønn av gull.
  coin(value, streak) {
    if (!ready()) return;
    const base = 1175 * 2 ** (Math.min(streak, 7) / 12);
    for (const [i, k] of [1, 1.5].entries()) {
      for (const [h, a] of [[1, 0.13], [2.76, 0.06], [5.4, 0.03]]) tone({ at: i * 0.075, dur: 0.38 - h * 0.04, vol: a, type: 'triangle', f0: base * k * h, wet: 0.25 });
    }
    hiss({ dur: 0.05, vol: 0.08, type: 'highpass', f0: 6000 });
    if (value >= 40) [1, 1.25, 1.5, 2, 2.5, 3].forEach((k, i) => tone({ at: 0.16 + i * 0.06, dur: 0.5, vol: 0.09, type: 'triangle', f0: base * k, wet: 0.4 }));
  },
  // Oppdrag utført: en kort, glad trompetstrofe over et dryss av mynter.
  quest() {
    if (!ready()) return;
    [[392, 0], [523, 0.12], [659, 0.24], [784, 0.36], [659, 0.52], [1047, 0.64]].forEach(([f, at], i) => {
      tone({ at, dur: i === 5 ? 0.9 : 0.18, vol: 0.12, type: 'sawtooth', f0: f, wet: 0.35 });
      tone({ at, dur: i === 5 ? 0.9 : 0.18, vol: 0.1, type: 'square', f0: f / 2, wet: 0.3 });
    });
    for (let i = 0; i < 9; i++) tone({ at: 0.7 + i * 0.06, dur: 0.3, vol: 0.05, type: 'triangle', f0: rand(1800, 3400), wet: 0.4 });
  },
  // En ny stjerne: skipsklokka slår alarm, ett slag for hver stjerne.
  wanted(n) {
    if (!ready()) return;
    for (let i = 0; i < n; i++) for (const [h, a] of [[1, 0.12], [2.4, 0.06], [4.1, 0.03]]) tone({ at: i * 0.14, dur: 0.6, vol: a, type: 'triangle', f0: 740 * h, wet: 0.3 });
  },
  // Oppgradering: to hammerslag fra verftet og en liten fanfare.
  buy() {
    if (!ready()) return;
    for (const at of [0, 0.13]) {
      hiss({ at, dur: 0.05, vol: 0.35, type: 'bandpass', f0: 2100, q: 3 });
      tone({ at, dur: 0.1, vol: 0.3, f0: 240, f1: 110 });
    }
    [523, 659, 784, 1047].forEach((f, i) => {
      tone({ at: 0.3 + i * 0.09, dur: i === 3 ? 0.7 : 0.2, vol: 0.11, type: 'square', f0: f, wet: 0.35 });
      tone({ at: 0.3 + i * 0.09, dur: i === 3 ? 0.7 : 0.2, vol: 0.1, type: 'triangle', f0: f * 2.005, wet: 0.35 });
    });
  },
  // Seil heises eller reves: duk som slår og tau som løper gjennom blokkene.
  sail(up) {
    if (!ready()) return;
    hiss({ dur: 0.35, vol: 0.28, type: 'bandpass', f0: up ? 300 : 900, f1: up ? 1000 : 320, q: 1.2, attack: 0.05 });
    hiss({ at: 0.18, dur: 0.12, vol: 0.2, f0: 700, f1: 200 });
    for (let i = 0; i < 4; i++) hiss({ at: i * 0.055, dur: 0.03, vol: 0.09, type: 'bandpass', f0: 2600, q: 8 });
  },
  // En bredside er ladet og klar.
  loaded(side) {
    if (!ready()) return;
    hiss({ dur: 0.04, vol: 0.16, type: 'bandpass', f0: 3000, q: 6, pan: -side * 0.5 });
    tone({ at: 0.05, dur: 0.09, vol: 0.14, f0: 300, f1: 180, pan: -side * 0.5 });
  },
  // Skipet ditt er senket.
  lost() {
    if (!ready()) return;
    [440, 349, 294, 220].forEach((f, i) => tone({ at: 0.9 + i * 0.32, dur: i === 3 ? 1.6 : 0.5, vol: 0.14, type: 'triangle', f0: f, wet: 0.6, attack: 0.03 }));
  },
  // Nytt skip: to slag på skipsklokka.
  bell() {
    if (!ready()) return;
    bell(990, 0.2, 0);
    bell(990, 0.2, 0.42);
  },
};

// Kalles hvert bilde. speed og wind er andeler fra 0 til 1; turning er hvor hardt roret ligger over.
export function ambience(dt, speed, wind, turning) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const swell = 0.5 + 0.5 * Math.sin(t * 0.8) * Math.sin(t * 0.23 + 1);
  amb.sea.g.gain.setTargetAtTime(0.05 + 0.06 * swell, t, 0.3);
  amb.hiss.g.gain.setTargetAtTime(0.004 + 0.016 * swell * swell, t, 0.3);
  const gust = 0.75 + 0.25 * Math.sin(t * 0.37) * Math.sin(t * 1.3);
  amb.wind.g.gain.setTargetAtTime((0.012 + 0.05 * wind) * gust, t, 0.4);
  amb.wind.f.frequency.setTargetAtTime(380 + 500 * wind * gust, t, 0.4);
  amb.hull.g.gain.setTargetAtTime(0.035 * speed * speed, t, 0.3);
  if (muted) return;

  // Treverket knirker, oftere i fart og når skipet krenger i svingene.
  if ((amb.creak -= dt * (0.5 + speed + turning * 2)) <= 0) {
    amb.creak = rand(2.5, 6);
    const f = rand(70, 120);
    const pan = rand(-0.5, 0.5);
    for (let i = 0; i < 2; i++) {
      const at = i * rand(0.18, 0.3);
      hiss({ at, dur: 0.3, vol: 0.05, type: 'bandpass', f0: f * 9, f1: f * 6, q: 12, attack: 0.08, pan });
      tone({ at, dur: 0.28, vol: 0.02, type: 'sawtooth', f0: f * (i ? 1.12 : 1), f1: f * 0.8, vibrato: 6, attack: 0.08, pan });
    }
  }
  // Måker roper et sted over havet.
  if ((amb.gull -= dt) <= 0) {
    amb.gull = rand(9, 24);
    const pan = rand(-0.8, 0.8);
    const vol = rand(0.015, 0.04);
    const cries = 2 + Math.floor(rand(0, 4));
    for (let i = 0; i < cries; i++) {
      const at = i * rand(0.24, 0.34);
      const f = rand(1500, 1900);
      tone({ at, dur: 0.22, vol, type: 'triangle', f0: f, f1: f * 0.62, vibrato: 60, attack: 0.03, pan, wet: 0.6 });
      tone({ at, dur: 0.22, vol: vol * 0.5, f0: f * 2, f1: f * 1.24, attack: 0.03, pan, wet: 0.6 });
    }
  }
}
