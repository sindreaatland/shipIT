# Ship It!

3D multiplayer piratspill. Seil rundt, plukk opp gull, skyt tønner, handelsskip, marinen og andre
spillere, og bruk gullet på å oppgradere skuta.

- **Klient:** Three.js (`src/client`), bygges med esbuild til `public/game.js`.
- **Server:** Cloudflare Worker + Durable Object (`src/server`). Hvert rom er én Durable Object som
  kjører simuleringen 20 ganger i sekundet og sender øyeblikksbilder over WebSocket.
- **Delt:** `src/shared.js` har konstanter, oppgraderinger og øygenerering som begge sider bruker.

## Kjøre lokalt

```bash
npm install
npm run dev
```

Åpne http://localhost:8787. Åpne flere faner for å teste flerspiller. `?room=navn` gir et eget rom.

## Publisere til Cloudflare

```bash
npx wrangler login
npm run deploy
```

## Styring

| Tast | Handling |
| --- | --- |
| W / S | Heis og rev seil. S en gang til rygger |
| A / D | Styr |
| Q / E | Bredside til babord / styrbord |
| Mellomrom | Begge sider |
| F / R | Jaktkanoner forover / akterut (kanonnivå 2 og 4) |
| 1–6 | Kjøp oppgraderinger |
| Tab | Hold inne for stort kart |
| T | Velg hvilken spiller pila peker mot (ellers nærmeste) |
| M | Lyd av og på |
| Mus | Dra for å se rundt, rull for å zoome |

Vinden dreier sakte: medvind gir 125 % fart, motvind 55 %. Skip som støter sammen tar skade, og den
som renner baugen inn i den andre gir mest og tar minst. Skrogoppgraderinger gjør rambukken sterkere.
Renner du inn i en øy, står skipet på grunn til du rygger løs.

## Musikk

Bakgrunnsmusikken ligger ikke i repoet. Cloudflare tar maks 25 MiB per fil, så en MP3 deles i biter
som spillet spiller etter hverandre i løkke:

```bash
node scripts/split-music.mjs sti/til/musikk.mp3
```

Bitene havner i `public/music/` (utelatt fra git) og følger med ved neste `npm run deploy`.

## Test

```bash
npm test
```
