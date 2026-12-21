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
| W / S | Heis og rev seil |
| A / D | Styr |
| Q / E | Bredside til babord / styrbord |
| Mellomrom | Begge sider |
| 1–6 | Kjøp oppgraderinger |
| Mus | Dra for å se rundt, rull for å zoome |

## Test

```bash
npm test
```
