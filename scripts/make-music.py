"""Lager bakgrunnsmusikken til spillet: en original sjøvise i 6/8, a-dorisk, bygd opp av syntetiske instrumenter.

    python3 scripts/make-music.py ut.wav        (krever numpy og scipy)
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 44100
BEAT = 60 / 94  # et punktert fjerdedelsslag, to per takt
EIGHTH = BEAT / 3
BAR = BEAT * 2
rng = np.random.default_rng(7)

SEMI = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'A': 9, 'B': 11}
SCALE = [0, 2, 4, 6, 7, 9, 11]  # C D E F# G A B


def midi(name):
    return SEMI[name[:-1]] + 12 * (int(name[-1]) + 1)


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def step(m, n):
    """Tonen n trinn unna i skalaen."""
    i = SCALE.index(m % 12) + n
    return (m // 12 + i // 7) * 12 + SCALE[i % 7]


# ---------- låta: toner som «navn:åttendedeler», r er pause, | skiller taktene ----------

def tune(text):
    bars = []
    for bar in text.split('|'):
        notes = [(None if n == 'r' else midi(n), int(d)) for n, d in (t.split(':') for t in bar.split())]
        assert sum(d for _, d in notes) == 6, bar
        bars.append(notes)
    return bars


A = tune('''A4:2 C5:1 E5:2 D5:1 | B4:2 G4:1 D5:2 B4:1 | C5:2 A4:1 E4:2 A4:1 | B4:3 E4:2 G4:1 |
            A4:2 C5:1 E5:2 F#5:1 | G5:2 E5:1 C5:2 E5:1 | D5:1 C5:1 B4:1 G4:2 B4:1 | A4:4 r:2 |
            A4:2 C5:1 E5:2 D5:1 | B4:2 G4:1 D5:2 B4:1 | C5:2 A4:1 E4:2 A4:1 | B4:3 E4:2 G4:1 |
            E5:2 A5:1 G5:2 E5:1 | F#5:2 D5:1 A4:2 D5:1 | E5:1 D5:1 B4:1 G4:1 A4:1 B4:1 | A4:5 r:1''')
A_CH = 'Am G Am Em Am C G Am Am G Am Em Am D Em Am'.split()

B = tune('''E5:2 G5:1 G5:2 E5:1 | D5:2 B4:1 G4:1 B4:1 D5:1 | F#5:2 A5:1 A5:1 G5:1 F#5:1 | E5:3 C5:2 D5:1 |
            E5:1 F#5:1 G5:1 E5:2 C5:1 | D5:1 E5:1 D5:1 B4:2 G4:1 | G4:1 A4:1 B4:1 E5:1 D5:1 B4:1 | A4:3 A4:3 |
            E5:2 G5:1 G5:2 E5:1 | D5:2 B4:1 G4:1 B4:1 D5:1 | F#5:2 A5:1 A5:1 G5:1 F#5:1 | E5:3 C5:2 D5:1 |
            E5:1 F#5:1 G5:1 E5:2 C5:1 | D5:1 E5:1 D5:1 B4:2 G4:1 | B4:1 D5:1 E5:1 G5:1 E5:1 D5:1 | A4:5 r:1''')
B_CH = 'C G D Am C G Em Am C G D Am C G Em Am'.split()

C = tune('''E5:5 D5:1 | C5:3 A4:3 | B4:5 C5:1 | D5:3 G4:3 | C5:5 D5:1 | B4:3 D5:3 | A4:5 B4:1 | B4:3 E4:3 |
            E5:5 F#5:1 | G5:3 E5:3 | D5:5 E5:1 | D5:3 B4:3 | C5:3 E5:3 | B4:3 G4:3 | G4:3 B4:3 | A4:6''')
C_CH = 'Am Am G G C G D Em Am C G G C G Em Am'.split()

# Grunntone i bassen, og gitargrepet (toner i mellomleiet)
CHORDS = {
    'Am': ('A2', 'A3 E4 A4 C5'), 'G': ('G2', 'G3 D4 G4 B4'), 'Em': ('E2', 'B3 E4 G4 B4'),
    'C': ('C3', 'G3 E4 G4 C5'), 'D': ('D3', 'A3 D4 F#4 A4'),
}

# ---------- instrumenter ----------


def times(dur):
    return np.arange(int(dur * SR)) / SR


def env(n, attack, release):
    e = np.ones(n)
    a, r = min(n, int(attack * SR)), min(n, int(release * SR))
    e[:a] *= np.linspace(0, 1, a) ** 0.7
    e[n - r:] *= np.linspace(1, 0, r) ** 1.4
    return e


def band(x, lo, hi):
    if lo:
        x = sosfilt(butter(2, lo, 'high', fs=SR, output='sos'), x)
    if hi:
        x = sosfilt(butter(2, hi, 'low', fs=SR, output='sos'), x)
    return x


def peak(x, f, q, gain):
    """Klangtopp i kassa eller strupen (én resonans lagt oppå lyden)."""
    w = 2 * np.pi * f / SR
    r = np.exp(-w / (2 * q))
    return x + gain * lfilter([1 - r], [1, -2 * r * np.cos(w), r * r], x) * 2 * np.sin(w)


cache = {}


def pluck(m, dur, bright, pos=0.19, body=True):
    """Knipset streng: deltoner som dør ut, de lyse først."""
    key = (m, round(dur, 2), bright, int(rng.integers(3)))
    if key not in cache:
        t = times(dur)
        f = hz(m)
        out = np.zeros(len(t))
        for k in range(1, 40):
            fk = f * k * np.sqrt(1 + 0.00012 * k * k)
            if fk > 9000:
                break
            amp = abs(np.sin(np.pi * k * pos)) / k ** (1.9 - bright) * rng.uniform(0.85, 1.15)
            out += amp * np.exp(-t * (1.5 + f / 260 + 0.55 * k)) * np.sin(2 * np.pi * fk * t + rng.uniform(0, 0.5))
        pick = band(rng.standard_normal(len(t)), 1500, 6000) * np.exp(-t * 260) * 0.12
        out = (out + pick) * env(len(t), 0.0015, 0.06)
        if body:
            out = peak(peak(out, 115, 3, 0.7), 225, 4, 0.6)
        cache[key] = out
    return cache[key]


def tone(f, t, harmonics, vib=0.0, rate=5.4, late=0.18, phase=0.0):
    """Holdt tone av deltoner, med vibrato som kommer etter hvert."""
    wob = vib * np.clip((t - late) / 0.25, 0, 1) * np.sin(2 * np.pi * rate * t + phase)
    ph = 2 * np.pi * f * np.cumsum(1 + wob) / SR
    out = np.zeros(len(t))
    for k, a in enumerate(harmonics, 1):
        if a and f * k < 14000:
            out += a * np.sin(k * ph + k * k * 0.7)
    return out


REED = [1, 0.62, 0.7, 0.34, 0.4, 0.2, 0.22, 0.11, 0.12, 0.06, 0.05, 0.03]
BOW = [1 / k ** 1.05 for k in range(1, 26)]
VOICE = [1 / k ** 1.15 for k in range(1, 34)]


def concertina(m, dur, vel):
    t = times(dur + 0.07)
    f = hz(m)
    out = tone(f * 1.0021, t, REED) + tone(f * 0.9979, t, REED, phase=1) + 0.22 * tone(f / 2, t, REED[:6])
    swell = 0.86 + 0.14 * np.sin(np.pi * np.clip(t / dur, 0, 1))  # belgen presses mest midt i tonen
    return band(out, 160, 3000 + 1700 * vel) * swell * env(len(t), 0.028, 0.075) * vel * 0.13


def fiddle(m, dur, vel):
    t = times(dur + 0.09)
    out = tone(hz(m), t, BOW, vib=0.0055, rate=rng.uniform(5.2, 5.9), phase=rng.uniform(0, 6))
    out += band(rng.standard_normal(len(t)), 1800, 6500) * (0.018 + 0.12 * np.exp(-t * 38))
    for f, q, g in ((285, 5, 0.9), (460, 5, 0.9), (1150, 3, 0.6), (2500, 2.5, 0.5)):
        out = peak(out, f, q, g)
    return band(out, 190, 5200) * env(len(t), 0.045, 0.085) * vel * 0.12


def whistle(m, dur, vel):
    t = times(dur + 0.06)
    f = hz(m + 12)
    scoop = 1 - 0.012 * np.exp(-t * 45)
    out = tone(f, t, [1, 0.26, 0.09, 0.03], vib=0.0045, rate=5.0, late=0.28)
    out = out * scoop + band(rng.standard_normal(len(t)), f * 0.7, min(9000, f * 2.4)) * (0.03 + 0.12 * np.exp(-t * 40))
    return out * env(len(t), 0.022, 0.06) * vel * 0.13


def choir(m, dur, vel, vowel='o'):
    """Mannskor: flere stemmer som ikke er helt samstemte, gjennom resonansene til vokalen."""
    t = times(dur + 0.16)
    out = np.zeros((2, len(t)))
    formants = ((430, 7, 2.2), (820, 8, 1.6), (2500, 9, 0.35)) if vowel == 'o' else ((560, 6, 2.0), (1650, 9, 1.2), (2500, 9, 0.5))
    for i in range(5):
        v = tone(hz(m) * 2 ** (rng.normal(0, 7) / 1200), t, VOICE, vib=0.006, rate=rng.uniform(4.6, 5.8), late=0.1, phase=rng.uniform(0, 6))
        late = int(rng.uniform(0, 0.022) * SR)
        v = np.concatenate([np.zeros(late), v])[:len(t)]
        pan = -0.8 + 0.4 * i
        out += np.outer([1 - max(0, pan), 1 + min(0, pan)], v)
    for f, q, g in formants:
        out = np.array([peak(c, f, q, g) for c in out])
    out = np.array([band(c, 90, 3400) for c in out])
    return out * env(len(t), 0.07, 0.15) * vel * 0.03


def drum(vel, low=True):
    """Rammetromme (bodhrán): skinn som synker i tone, og slaget av pinnen."""
    t = times(0.5 if low else 0.2)
    f0 = 74 if low else 150
    ph = 2 * np.pi * np.cumsum(f0 * (1 + 0.65 * np.exp(-t * 32))) / SR
    skin = np.sin(ph) * np.exp(-t * (8.5 if low else 24)) + 0.3 * np.sin(1.59 * ph) * np.exp(-t * 26)
    stick = band(rng.standard_normal(len(t)), 350, 2600) * np.exp(-t * 95)
    return (skin * (0.55 if low else 0.34) + stick * 0.5) * vel * env(len(t), 0.002, 0.03)


def jingle(vel):
    t = times(0.13)
    return band(rng.standard_normal(len(t)), 6200, 12500) * np.exp(-t * 42) * vel * 0.3 * env(len(t), 0.003, 0.02)


def stomp(vel):
    """Støvler mot dekket."""
    t = times(0.3)
    knock = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * d) * a for f, d, a in ((58, 15, 1), (131, 28, 0.6), (243, 45, 0.35)))
    return (knock + band(rng.standard_normal(len(t)), 120, 1400) * np.exp(-t * 60) * 0.5) * vel * 0.6


# ---------- arrangement ----------

SECTIONS = [  # (navn, melodi, akkorder, hvem som spiller)
    ('intro', None, 'Am Am G G Am Am Em Em'.split(), {'gtr': 0.75, 'drone': 1, 'kick': 0.35}),
    ('A', A, A_CH, {'gtr': 0.85, 'bass': 0.8, 'conc': 1, 'kick': 0.5}),
    ('B', B, B_CH, {'gtr': 0.95, 'bass': 0.95, 'fid': 1, 'drums': 0.75, 'pad': 0.5}),
    ('A2', A, A_CH, {'gtr': 0.95, 'bass': 1, 'conc': 1.15, 'fid_low': 0.42, 'drums': 0.85}),
    ('C', C, C_CH, {'harp': 1, 'bass': 0.6, 'whi': 1, 'pad': 0.75}),
    ('B2', B, B_CH, {'gtr': 1, 'bass': 1, 'fid': 1.2, 'whi': 0.6, 'drums': 1, 'choir': 0.75, 'stomp': 1}),
    ('A3', A, A_CH, {'gtr': 1, 'bass': 1, 'conc': 1.2, 'fid': 0.8, 'fid_low': 0.25, 'drums': 1, 'choir': 0.6, 'stomp': 0.8}),
    ('slutt', None, 'Am G Am Em Am Am'.split(), {'gtr': 0.8, 'drone': 1, 'bass': 0.6, 'kick': 0.35}),
]
total = sum(len(s[2]) for s in SECTIONS) * BAR
dry = np.zeros((2, int((total + 4) * SR)))
wet = np.zeros_like(dry)


def put(x, at, pan=0.0, room=0.25, human=0.006):
    i = max(0, int((at + rng.normal(0, human)) * SR))
    if x.ndim == 1:
        a = (pan + 1) * np.pi / 4
        x = np.outer([np.cos(a), np.sin(a)], x) * 1.2
    x = x[:, :dry.shape[1] - i]
    dry[:, i:i + x.shape[1]] += x
    wet[:, i:i + x.shape[1]] += x * room


def melody(bars, start, play, level, pan, room, shift=0, legato=0.94):
    for b, notes in enumerate(bars):
        pos = 0
        for m, d in notes:
            if m is not None:
                accent = 1.0 if pos == 0 else 0.92 if pos == 3 else 0.8
                n = step(m, shift) if shift else m
                put(play(n, d * EIGHTH * legato, accent * level), start + b * BAR + pos * EIGHTH, pan, room)
            pos += d


at = 0.0
for name, bars, chords, who in SECTIONS:
    last = name == 'slutt'
    for b, ch in enumerate(chords):
        t0 = at + b * BAR
        root, shape = CHORDS[ch]
        shape = [midi(n) for n in shape.split()]
        root = midi(root)
        fifth = root + 7 if root + 7 < 50 else root - 5
        final = last and b >= len(chords) - 2
        if 'gtr' in who:
            v = who['gtr'] * (0.7 + 0.3 * min(1, b / 4) if name == 'intro' else 1)
            if final:
                if b == len(chords) - 2:  # siste akkord brytes langsomt og får ringe ut
                    for i, n in enumerate([root, *shape]):
                        put(pluck(n, 3.2, 0.55) * 0.3 * v, t0 + i * 0.07, -0.3 + i * 0.12, 0.4)
            else:
                put(pluck(root + 12 if root < 45 else root, 0.9, 0.5) * 0.26 * v, t0, -0.28, 0.2)
                put(pluck(fifth + 12 if fifth < 45 else fifth, 0.7, 0.5) * 0.2 * v, t0 + 3 * EIGHTH, -0.28, 0.2)
                strums = [(2, 0.75), (5, 0.8)] + ([(1, 0.32), (4, 0.36)] if who['gtr'] > 0.9 else [])
                for pos, sv in strums:
                    down = pos in (2, 5)
                    for i, n in enumerate(shape if down else shape[::-1]):
                        put(pluck(n, 0.42, 0.75) * 0.13 * v * sv, t0 + pos * EIGHTH + i * 0.009, -0.38, 0.22, 0.002)
        if 'harp' in who:
            arp = [root + 12 if root < 45 else root, shape[0], shape[1], shape[2], shape[3], shape[2]]
            for i, n in enumerate(arp):
                put(pluck(n, 1.5, 0.35, 0.3, False) * 0.24 * (1 if i == 0 else 0.75), t0 + i * EIGHTH, -0.45 + i * 0.16, 0.5)
        if 'bass' in who and not final:
            put(pluck(root, 0.8, 0.3, 0.3) * 0.33 * who['bass'], t0, 0.0, 0.08)
            if 'harp' not in who:
                put(pluck(fifth, 0.55, 0.3, 0.3) * 0.27 * who['bass'], t0 + 3 * EIGHTH, 0.0, 0.08)
        if 'drone' in who and b % 2 == 0:
            swell = 0.5 if name == 'intro' and b == 0 else 0.62
            for n in (root + 12 if root < 45 else root, (fifth if fifth > root else fifth + 12) + 12):
                put(concertina(n, BAR * 1.96, swell) * np.linspace(0.7, 1, int((BAR * 1.96 + 0.07) * SR)), t0, 0.18, 0.4)
        if 'pad' in who:
            for i, n in enumerate(shape[:3]):
                put(concertina(n, BAR * 0.97, 0.36 * who['pad']), t0, 0.35 - 0.1 * i, 0.45)
        if 'choir' in who:
            shout = b % 8 == 7
            if not shout:
                for n in (root + 12 if root < 48 else root, shape[1], shape[0]):
                    put(choir(n, BAR * 0.9, 0.95 * who['choir']), t0, 0, 0.5)
            else:  # hei! hei! på slutten av hver linje
                for pos in (0, 3):
                    for n in (root + 12, shape[1], shape[1] + 5):
                        put(choir(n, 0.2, 1.5 * who['choir'], 'e'), t0 + pos * EIGHTH, 0, 0.4)
        if 'kick' in who and not final:
            put(drum(who['kick']), t0, 0.05, 0.25)
            put(drum(who['kick'] * 0.45, False), t0 + 3 * EIGHTH, 0.1, 0.25)
        if 'drums' in who:
            v = who['drums']
            for pos, dv, low in ((0, 0.8, True), (2, 0.42, False), (3, 0.62, True), (4, 0.25, False), (5, 0.5, False)):
                put(drum(dv * v, low), t0 + pos * EIGHTH, 0.06 if low else 0.16, 0.2)
            if b % 8 == 7:
                for i in range(6):
                    put(drum((0.25 + 0.08 * i) * v, False), t0 + (3 + i * 0.5) * EIGHTH, 0.16, 0.2)
            for pos, jv in ((0, 0.35), (2, 0.2), (3, 0.5), (5, 0.25)):
                put(jingle(jv * v), t0 + pos * EIGHTH, 0.45, 0.15)
        if 'stomp' in who:
            for pos in (0, 3):
                put(stomp(0.55 * who['stomp']), t0 + pos * EIGHTH, -0.1, 0.3)
    if bars:
        parts = (('conc', concertina, 1.0, 0.22, 0.3, 0), ('fid', fiddle, 0.95, 0.3, 0.38, 0), ('fid_low', fiddle, 0.8, 0.5, 0.38, -2), ('whi', whistle, 0.95, -0.12, 0.5, 0))
        for key, play, level, pan, room, shift in parts:
            if key in who:
                melody(bars, at, play, level * who[key], pan, room, shift, 0.98 if name == 'C' else 0.93)
    at += len(chords) * BAR

# ---------- rom og sluttmiks ----------

n = int(2.0 * SR)
t = np.arange(n) / SR
ir = np.array([band(rng.standard_normal(n), 220, 5200) * np.exp(-t * 3.6) for _ in range(2)])
ir[:, :int(0.012 * SR)] = 0
ir /= np.sqrt((ir ** 2).sum(axis=1, keepdims=True))
mix = dry + 1.5 * np.array([fftconvolve(wet[c], ir[c])[:dry.shape[1]] for c in range(2)])
mix = np.array([band(c, 45, None) for c in mix])
mix += 0.9 * np.array([band(c, 1300, None) for c in mix])  # lysere, så den bærer på små høyttalere
# Myk komprimering så de stille partiene ikke drukner i sjøen, og de kraftige ikke stikker ut.
level = np.sqrt(lfilter([1 - np.exp(-1 / (0.12 * SR))], [1, -np.exp(-1 / (0.12 * SR))], (mix ** 2).mean(axis=0)) + 1e-9)
ref = np.percentile(level, 75)
mix *= np.clip((level / ref), 0.25, None) ** -0.35
mix /= np.percentile(np.abs(mix), 99.7)
mix = np.tanh(mix * 0.72) * 0.86
fade = int(2.5 * SR)
mix[:, -fade:] *= np.linspace(1, 0, fade) ** 1.5
wavfile.write(sys.argv[1], SR, (mix.T * 32767).astype(np.int16))
print(f'{mix.shape[1] / SR:.0f} s')
at = 0
for name, _, chords, _ in SECTIONS:
    i, j = int(at * SR), int((at + len(chords) * BAR) * SR)
    seg = mix[:, i:j]
    print(f'{name:6} {at:5.1f} s  rms {20 * np.log10(np.sqrt((seg ** 2).mean())):6.1f} dB  topp {np.abs(seg).max():.2f}')
    at += len(chords) * BAR
