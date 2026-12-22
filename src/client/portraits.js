// Portrettene i historien: små pikselbilder satt sammen av noen få deler (hår, skjegg, hatt og klær).
const S = 24;
const INK = '#1a1423';
const shade = (hex, k) => `#${[1, 3, 5].map((i) => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('')}`;

export function drawPortrait(canvas, p) {
  canvas.width = canvas.height = S;
  const c = canvas.getContext('2d');
  const box = (color, x, y, w, h) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const dark = shade(p.skin, 0.78);
  const hair2 = shade(p.hair, 0.72);
  box(p.bg, 0, 0, S, S);
  for (let i = 0; i < S * 5; i++) if ((i + ((i / S) | 0)) % 2) box(shade(p.bg, 1.25), i % S, (i / S) | 0, 1, 1); // rutete lys øverst

  // Hår bak hodet
  if (p.style === 'long' || p.style === 'wild') box(hair2, 5, 6, 14, 13);
  if (p.style === 'wild') for (const [x, y] of [[4, 5], [3, 9], [4, 13], [19, 5], [20, 9], [19, 13], [8, 2], [12, 1], [16, 2]]) box(p.hair, x, y, 2, 4);
  if (p.style === 'bun') box(p.hair, 9, 0, 6, 5);
  if (p.style === 'braid') {
    for (let y = 10; y < 22; y += 3) {
      box(p.hair, 17, y, 3, 2);
      box(hair2, 18, y + 2, 2, 1);
    }
  }

  // Skuldre og krage
  box(INK, 2, 19, 20, 5);
  box(p.coat, 3, 19, 18, 5);
  box(shade(p.coat, 0.72), 3, 21, 4, 3);
  box(shade(p.coat, 0.72), 17, 21, 4, 3);
  box(dark, 9, 17, 6, 4);
  box(p.trim, 7, 19, 2, 5);
  box(p.trim, 15, 19, 2, 5);

  // Hodet
  box(INK, 6, 5, 12, 13);
  box(p.skin, 7, 5, 10, 12);
  box(dark, 15, 6, 2, 11);
  box(dark, 8, 17, 8, 1);
  box(dark, 11, 11, 2, 2); // nese
  box(INK, 9, 9, 2, 2);
  box(INK, 14, 9, 2, 2);
  box('#fff6dc', 9, 9, 1, 1);
  box('#fff6dc', 14, 9, 1, 1);
  box(shade(p.skin, 0.55), 10, 14, 4, 1); // munn
  box(hair2, 8, 7, 3, 1);
  box(hair2, 13, 7, 3, 1);

  if (p.style === 'bald') {
    box(hair2, 6, 8, 1, 5);
    box(hair2, 17, 8, 1, 5);
    box(shade(p.skin, 1.12), 9, 5, 3, 1);
  } else {
    box(p.hair, 6, 3, 12, 3);
    box(p.hair, 6, 5, 2, 5);
    box(hair2, 16, 5, 2, 5);
    box(shade(p.hair, 1.2), 8, 3, 5, 1);
  }
  if (p.beard === 'full') {
    box(p.hair, 7, 13, 10, 5);
    box(hair2, 9, 18, 6, 2);
    box(shade(p.skin, 0.55), 10, 14, 4, 1);
  }
  if (p.beard) box(p.beard === 'full' ? hair2 : p.hair, 8, 12.99 | 0, 8, 1);
  if (p.beard === 'moustache') {
    box(p.hair, 7, 13, 2, 2);
    box(p.hair, 15, 13, 2, 2);
  }
  if (p.glasses) {
    c.strokeStyle = '#ffd34f';
    c.lineWidth = 1;
    c.strokeRect(8.5, 8.5, 3, 3);
    c.strokeRect(13.5, 8.5, 3, 3);
    box('#ffd34f', 12, 9, 1, 1);
  }
  if (p.patch) {
    box(INK, 13, 8, 4, 4);
    box(INK, 6, 6, 3, 1);
    box(INK, 9, 7, 5, 1);
  }
  if (p.scar) for (const [x, y] of [[8, 11], [9, 12], [9, 13]]) box('#c23a3a', x, y, 1, 1);

  if (p.hat === 'sou') {
    // Sydvest
    box(INK, 4, 4, 16, 2);
    box('#f2c14e', 4, 3, 16, 2);
    box('#f2c14e', 7, 0, 10, 4);
    box('#c8902a', 13, 0, 4, 4);
  } else if (p.hat === 'scarf') {
    box(p.coat, 6, 2, 12, 4);
    box(shade(p.coat, 0.7), 6, 5, 12, 1);
    box(p.coat, 18, 5, 3, 3);
    box(p.trim, 8, 3, 1, 1);
    box(p.trim, 12, 3, 1, 1);
    box(p.trim, 16, 3, 1, 1);
    box('#ffd34f', 6, 12, 1, 2); // ørering
  } else if (p.hat === 'bicorne') {
    box(INK, 2, 3, 20, 3);
    box(p.coat, 3, 2, 18, 3);
    box(p.coat, 7, 0, 10, 3);
    box(p.trim, 3, 4, 18, 1);
    box(p.trim, 11, 1, 2, 2);
  }
}
