// Logoen på startsiden: «Half to the Sea» med den nederste linja halvveis under vann. Den tegnes piksel for
// piksel på et lite lerret som nettleseren forstørrer, i samme stil som resten av spillet.
const W = 164;
const H = 100;
const SIZE = 50;
const LINES = [['Half to', 42], ['the Sea', 84]];
const SEA = 73; // høyden vannet står i
const DEPTH = 4; // hvor tykke bokstavene er

// Fargene ovenfra og ned i hver linje, over og under vann.
const GOLD = [[255, 244, 190], [255, 220, 110], [246, 190, 66], [214, 134, 38]];
const WET = [[150, 236, 222], [104, 208, 206], [72, 176, 190], [50, 142, 170]];
const EDGE = { gold: [122, 66, 18], dark: [36, 18, 12], wet: [16, 58, 92], deep: [8, 32, 58] };

export async function drawLogo(canvas) {
  const font = `${SIZE}px "Jersey 25", ui-monospace, Menlo, monospace`;
  try {
    await document.fonts.load(font, 'Half to the Sea');
  } catch {} // uten skriften tegnes den med maskinens egen
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = font;
  ctx.textAlign = 'center';
  for (const [text, y] of LINES) ctx.fillText(text, W / 2, y, W - 8);
  const alpha = ctx.getImageData(0, 0, W, H).data;
  const ink = (x, y) => x >= 0 && y >= 0 && x < W && y < H && alpha[(y * W + x) * 4 + 3] > 127;

  // Hvert punkt er flate (0–3), tykkelse, omriss eller tomt.
  const EMPTY = 0, FACE = 1, SIDE = 5, LINE = 6;
  const cells = new Uint8Array(W * H);
  const solid = (x, y) => {
    for (let d = 0; d <= DEPTH; d++) if (ink(x, y - d)) return true;
    return false;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const base = LINES[y > LINES[0][1] + DEPTH + 1 ? 1 : 0][1];
      const up = (base - y) / (SIZE * 0.62); // 0 ved grunnlinja, 1 øverst i de høye bokstavene
      if (ink(x, y)) cells[y * W + x] = ink(x, y - 1) ? FACE + (up > 0.72 ? 1 : up > 0.34 ? 2 : 3) : FACE;
      else if (solid(x, y)) cells[y * W + x] = SIDE;
      else if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) cells[y * W + x] = LINE;
      else cells[y * W + x] = EMPTY;
    }
  }

  const img = ctx.createImageData(W, H);
  const out = img.data;
  const wave = (x, t) => SEA + Math.round(Math.sin(x * 0.075 + t * 1.7) * 1.8 + Math.sin(x * 0.19 - t * 1.1));
  const put = (i, [r, g, b], a) => {
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = a;
  };
  return (t) => {
    out.fill(0);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const top = wave(x, t);
        const deep = y - top;
        if (deep < 0) {
          const c = cells[y * W + x];
          if (c) put(i, c < SIDE ? GOLD[c - FACE] : c === SIDE ? EDGE.gold : EDGE.dark, 255);
          continue;
        }
        // Under vann bølger bokstavene sidelengs og blir blåere.
        const from = x + Math.round(Math.sin(y * 0.55 + t * 2.6) * Math.min(1.3, deep * 0.16));
        const c = from >= 0 && from < W ? cells[y * W + from] : EMPTY;
        if (c) put(i, c < SIDE ? WET[c - FACE] : c === SIDE ? EDGE.wet : EDGE.deep, 255);
        // Skumkanten tynnes ut mot endene og slipper lys gjennom her og der.
        const end = Math.min(x, W - 1 - x) / 22;
        const gap = Math.sin(x * 0.31 + t * 0.9) + Math.sin(x * 0.13 - t * 0.6);
        if (deep === 0 && (c || (gap > -0.9 && end > 0.25 + ((x * 7) % 5) * 0.15))) put(i, [240, 252, 240], 255);
        else if (deep === 1 && gap > 0.2 && end > 0.5) put(i, [140, 222, 214], 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  };
}
