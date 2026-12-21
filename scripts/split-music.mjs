// Deler en MP3 i biter Cloudflare tar imot (maks 25 MiB per fil) og legger dem i public/music/.
// Bitene kuttes mellom MP3-rammer, så de kan spilles etter hverandre uten omkoding.
//   node scripts/split-music.mjs <fil.mp3> [maks MiB per bit]
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const [file, maxMiB = '24'] = process.argv.slice(2);
if (!file) throw new Error('Bruk: node scripts/split-music.mjs <fil.mp3> [maks MiB per bit]');
const max = Number(maxMiB) * 1024 * 1024;
const data = readFileSync(file);

const BITRATES = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], // MPEG-1 lag III
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], // MPEG-2 og 2.5 lag III
};
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

// Lengden på rammen som starts ved i, eller 0 hvis det ikke står en gyldig MP3-ramme der.
function frameLength(i) {
  if (i + 4 > data.length || data[i] !== 0xff || (data[i + 1] & 0xe0) !== 0xe0) return 0;
  const version = (data[i + 1] >> 3) & 3;
  const layer = (data[i + 1] >> 1) & 3;
  const bitrate = BITRATES[version === 3 ? 1 : 2][data[i + 2] >> 4];
  const rate = RATES[version]?.[(data[i + 2] >> 2) & 3];
  if (layer !== 1 || !bitrate || !rate) return 0;
  const padding = (data[i + 2] >> 1) & 1;
  return Math.floor(((version === 3 ? 144 : 72) * bitrate * 1000) / rate) + padding;
}

// Hopp over ID3v2-merkelappen i starten.
let pos = 0;
if (data.toString('latin1', 0, 3) === 'ID3') {
  pos = 10 + ((data[6] & 0x7f) << 21 | (data[7] & 0x7f) << 14 | (data[8] & 0x7f) << 7 | (data[9] & 0x7f));
}

const cuts = [pos];
while (pos < data.length) {
  const len = frameLength(pos);
  if (!len) {
    pos++; // søppel mellom rammer: let videre til neste gyldige ramme
    continue;
  }
  if (pos + len - cuts.at(-1) > max) cuts.push(pos);
  pos += len;
}
cuts.push(data.length);

mkdirSync('public/music', { recursive: true });
for (const old of readdirSync('public/music')) if (/^theme-\d+\.mp3$/.test(old)) rmSync(`public/music/${old}`);
for (let n = 1; n < cuts.length; n++) {
  const part = data.subarray(cuts[n - 1], cuts[n]);
  writeFileSync(`public/music/theme-${n}.mp3`, part);
  console.log(`public/music/theme-${n}.mp3  ${(part.length / 1048576).toFixed(1)} MiB`);
}
