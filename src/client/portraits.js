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
  if (p.style === 'long') box(hair2, 5, 6, 14, 13);
  if (p.style === 'bun') box(p.hair, 9, 0, 6, 5);

  // Skuldre og krage
  const wide = p.broad ? 2 : 0;
  box(INK, 2 - wide, 19, 20 + wide * 2, 5);
  box(p.coat, 3 - wide, 19, 18 + wide * 2, 5);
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

  if (p.style === 'combed') {
    // Vannkjemmet, med sideskill
    box(p.hair, 6, 3, 12, 3);
    box(p.hair, 6, 6, 1, 3);
    box(hair2, 17, 6, 1, 3);
    box(shade(p.hair, 1.35), 10, 3, 7, 1);
    box(dark, 9, 3, 1, 3);
  } else {
    box(p.hair, 6, 3, 12, 3);
    box(p.hair, 6, 5, 2, 5);
    box(hair2, 16, 5, 2, 5);
    box(shade(p.hair, 1.2), 8, 3, 5, 1);
  }
  if (p.beard === 'moustache') {
    // Svidd i endene
    box(p.hair, 8, 12, 8, 1);
    box(p.hair, 7, 13, 2, 1);
    box(p.hair, 15, 13, 2, 1);
    box(INK, 6, 12, 1, 1);
    box(INK, 17, 12, 1, 1);
    box('#ff8a3a', 18, 11, 1, 1);
  }
  if (p.beard === 'full') {
    // Stort og hvitt, ned på brystet
    box(p.hair, 7, 12, 10, 7);
    box(p.hair, 8, 19, 8, 2);
    box(p.hair, 10, 21, 4, 1);
    box(hair2, 15, 13, 2, 6);
    box(shade(p.skin, 0.55), 10, 14, 4, 1);
    for (const [x, y] of [[9, 16], [12, 18], [10, 20], [14, 15]]) box(hair2, x, y, 1, 2);
  }
  if (p.grin) {
    // Et bredt smil med tenner
    box(INK, 9, 13, 6, 3);
    box('#fff6dc', 10, 13, 4, 2);
    box('#e0607a', 8, 12, 1, 1);
    box('#e0607a', 15, 12, 1, 1);
  }
  if (p.pearls) {
    for (let i = 0; i < 6; i++) box(i % 2 ? '#fff6dc' : '#d8cfe0', 8 + i + (i > 2 ? 2 : 0), 18 + Math.min(i, 5 - i), 1, 1);
    box('#ffd34f', 5, 13, 1, 3);
    box('#ffd34f', 18, 13, 1, 3);
  }
  if (p.glasses) {
    c.strokeStyle = '#ffd34f';
    c.lineWidth = 1;
    c.strokeRect(8.5, 8.5, 3, 3);
    c.strokeRect(13.5, 8.5, 3, 3);
    box('#ffd34f', 12, 9, 1, 1);
  }
  if (p.star) {
    // Sjøstjerne i knuten
    box('#ff8a5a', 14, 0, 1, 5);
    box('#ff8a5a', 12, 2, 5, 1);
    box('#ffc08a', 14, 2, 1, 1);
  }
  if (p.crab) {
    // En liten krabbe holder brillene
    box('#e8402a', 17, 10, 4, 2);
    box('#e8402a', 16, 9, 1, 1);
    box('#e8402a', 21, 9, 1, 2);
    box('#a82a1c', 17, 12, 1, 1);
    box('#a82a1c', 20, 12, 1, 1);
    box('#fff6dc', 18, 9, 1, 1);
    box('#fff6dc', 20, 9, 1, 1);
  }
  if (p.wet) for (const [x, y] of [[4, 6], [5, 14], [19, 4], [8, 16], [3, 17], [20, 16]]) box('#8fe0ea', x, y, 1, 2);
  if (p.mask) {
    // Halv sølvmaske
    box('#d5dee6', 12, 5, 5, 11);
    box('#98a6b4', 16, 6, 1, 10);
    box('#f6fbff', 12, 6, 1, 6);
    box(INK, 14, 9, 2, 2);
  }

  if (p.quill) {
    // En fjærpenn bak øret, med rødt blekk på spissen
    for (let i = 0; i < 6; i++) box(i % 2 ? '#e8e0d0' : '#fff6dc', 18 + (i >> 1), 7 - i, 2, 2);
    box('#c4283a', 17, 9, 1, 2);
  }
  if (p.note) {
    // Lappen hun holder opp
    box(INK, 1, 14, 9, 9);
    box('#fff6dc', 2, 15, 7, 7);
    for (const [y, w] of [[16, 5], [18, 4], [20, 5]]) box('#5a4a6a', 3, y, w, 1);
    box(p.skin, 7, 21, 3, 2);
  }

  if (p.hat === 'top') {
    // Flosshatt som ryker litt
    box(INK, 3, 4, 18, 2);
    box(INK, 6, 0, 12, 4);
    box('#2b2338', 7, 0, 10, 4);
    box(p.trim, 7, 3, 10, 1);
    box('#5a4a6a', 8, 0, 2, 3);
    box('#ff8a3a', 15, 0, 1, 1);
    for (const [x, y] of [[17, 1], [19, 0], [18, 2], [21, 1]]) box('#cfc8d8', x, y, 1, 1);
  } else if (p.hat === 'scarf') {
    box(p.coat, 6, 2, 12, 4);
    box(shade(p.coat, 0.7), 6, 5, 12, 1);
    box(p.coat, 18, 5, 3, 3);
    box(p.trim, 8, 3, 1, 1);
    box(p.trim, 12, 3, 1, 1);
    box(p.trim, 16, 3, 1, 1);
    if (p.pencils) {
      // En blyant bak hvert øre
      for (const x of [4, 18]) {
        box('#ffd34f', x, 8, 2, 4);
        box('#fff6dc', x, 12, 2, 1);
        box(INK, x, 13, 1, 1);
      }
    }
  } else if (p.hat === 'plume') {
    // Bredbremmet hatt med en alt for stor fjær
    box(INK, 1, 4, 22, 2);
    box(p.coat, 2, 3, 20, 2);
    box(p.coat, 6, 0, 11, 3);
    box(shade(p.coat, 0.7), 6, 2, 11, 1);
    box(p.trim, 2, 4, 20, 1);
    for (let i = 0; i < 6; i++) box(i % 2 ? '#ffb0c8' : '#ff7aa8', 15 + i, Math.max(0, 3 - i), 3, 2);
    box('#ffb0c8', 21, 1, 2, 5);
  } else if (p.hat === 'souwester') {
    // Gul sydvest, lengst bak
    box(INK, 3, 5, 18, 1);
    box(p.coat, 4, 3, 16, 2);
    box(p.coat, 7, 0, 10, 3);
    box(shade(p.coat, 1.2), 8, 0, 4, 1);
    box(shade(p.coat, 0.72), 3, 5, 3, 4);
    box(shade(p.coat, 0.72), 18, 5, 3, 4);
  } else if (p.hat === 'bicorne') {
    box(INK, 2, 3, 20, 3);
    box(p.coat, 3, 2, 18, 3);
    box(p.coat, 7, 0, 10, 3);
    box(p.trim, 3, 4, 18, 1);
    box(p.trim, 11, 1, 2, 2);
  }
}
