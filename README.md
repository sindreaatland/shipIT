# Ship It!

3D piratspill for én eller flere. Seil rundt, plukk opp gull, skyt tønner, handelsskip, marinen og andre
spillere, og bruk gullet på å oppgradere skuta. All tekst i spillet er på engelsk.

- **Spill alene:** simuleringen kjører i nettleseren (`src/client/solo.js`), uten server. Skuta lagres i
  nettleseren, så oppgraderingene og gullet er der neste gang. «New ship» på startskjermen begynner forfra.
- **Flerspiller:** alle i samme rom seiler på samme hav. Serveren husker
  skuta, gullet og historien din i hvert rom (SQLite i Durable Object-en) under en hemmelig nøkkel som ligger
  i nettleseren. Mister du kontakten, kobler spillet seg til igjen av seg selv.
  To spillere kan inngå allianse (**P**): da kan de ikke skade hverandre, og de kan sende gull til hverandre.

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
| R / F | Jaktkanoner forover / akterut (fra fire og sju kanoner per side) |
| G | Slipp krutttønne bak skipet. Hold inne for å helle brennende olje. Har du bare det ene, brukes det med en gang |
| 1–9 | Kjøp oppgraderinger, tønner og olje |
| B | Kjøp større skute |
| Tab | Hold inne for stort kart |
| T | Velg hvilken spiller pila peker mot (ellers nærmeste) |
| P | Allianser i flerspiller |
| N | Kast oppdraget fra flaskeposten (historien kan ikke kastes) |
| J | Les siste beskjed i historien om igjen |
| K / L | Svar når historien gir deg et valg |
| M | Lyd av og på |
| Mus | Dra for å se rundt, rull for å zoome |

Vinden dreier sakte: rett mot vinden er farten 45 %, men 45 grader på den
(bidevind, grønt i vindringen) går skipet fortest, 130 %. Skal du mot vinden, må du krysse. Skipene er tunge og
skrenser i skarpe svinger. Første seiltrinn heiser toppseil, klyver og mesan, andre trinn resten. Skip som støter sammen tar skade, og den
som renner baugen inn i den andre gir mest og tar minst. Skrogoppgraderinger gjør rambukken sterkere.
Renner du inn i en øy, står skipet på grunn til du rygger løs.

De 22 øyene har hver sin form og sitt landskap: granskog, høstskog, palmebukter, platåer, sandrev og
en vulkan. De står i lista `ISLANDS` i `src/shared.js`. Serveren, 3D-øyene, brenningen og sjøkartet leser
samme kystlinje, så det går an å seile inn i buktene.

## Oppdrag og gulltransport

Historien, «Half to the Sea», går gjennom fem kapitler. Du druknet for sju år siden, og Havet tok halvparten av deg.
Mrs Fathom, Betty Boom, Lucky Lundy og The Admiral hjelper deg (eller ikke) med å finne ut hva det var.
På seilturene kan det dukke opp forfølgere, tåke, en tidsfrist eller hele marinen. Blir du senket med noe viktig
om bord, må du hente det der skipet gikk ned. Tre steder tar du et valg (**K** og **L**) som endrer det som kommer
etterpå og hvilken av to slutter du får, og hvert kapittel gir skuta ny pynt som alle kan se.
Alt ligger i `src/story.js` og er lett å bygge videre på. **J** viser siste beskjed om igjen.

De vanlige oppdragene ligger i flaskepost som flyter rundt i sjøen og synes på kartet. Seil over en flaske, så får du
ett oppdrag i sin egen boks ved siden av historien: fisk opp mynter, skyt tønner, senk skip, lever brev på en øy eller finn en
skatt. Pilene i boksene viser veien, og kartet får et kryss: rødt for historien og lilla for oppdraget. **N** kaster oppdraget. Lønnen øker med skuteklassen.

Gulltransporten legger ut etter litt over ett minutt og kommer tilbake fire minutter etter at den er
senket. Den er treg, men har enormt skrog, full bredside og følge av marinen. Den angriper bare den som
skyter på den. Senkes den, flyter 30 kister opp rundt vraket, og de er fritt fram for alle.

Marinen ruster seg opp etter den sterkeste piraten på havet, men slåss med hver spiller som om den var
rustet for akkurat hen: skade, skrog, fart og rekkevidde tilpasses den den angriper.

## Verftet

Sju oppgraderinger, to slags forråd og tre skipsklasser, alle definert i `src/shared.js`:

- **Hull, Sails, Cannons, Calibre, Crew, Powder:** mer liv, fart, kanoner, skade, ladefart og rekkevidde.
- **Carpenter:** skroget repareres tidligere og raskere etter et treff.
- **Powder keg (krutttønner):** kjøpes én og én, høyst fem om bord. De slippes bak hekken og smeller når et annet
  skip seiler på dem. Eieren kan seile over sine egne, og de kan skytes i lufta.
- **Burning oil (brennende olje):** bare én om bord om gangen. Oljen renner ut bak skipet i fem sekunder og legger et
  brennende spor, halvannen skipsbredde bredt. Hver bit brenner i fem sekunder, og skip som ligger i
  flammene mister skrog til de er ute av dem. Én olje koster som fem tønner og gjør omtrent like mye
  skade på ett skip som følger etter, men den tar alle som seiler i sølet.
- **Bigger ship:** korvett → fregatt → galeon. En ny skute nullstiller alle oppgraderingene (forrådet av
  tønner og olje blir med over), men er fra første stund litt bedre på alt enn den forrige var fullt
  oppgradert, og lar oppgraderingene gå ett nivå høyere. En korvett stopper to nivåer under maks.
- **Sails** synes: hvert nivå gir høyere master og bredere seil.
- **Hull** synes også: rambukken i baugen blir lengre og får mer beslag for hvert nivå. Det aller siste
  nivået, som bare galeonen når, gir en lang forgylt rambukk som rammer mye hardere.

### Mobil og nettbrett

På berøringsskjerm står knappene på skjermen: pilene i hjørnene styrer, «Fire» over dem skyter bredsiden
på samme side, og seilene heises og reves i midten. Shipyard-knappen åpner verftet (den lyser når du har råd til noe), og
et trykk på kartet viser hele havet. Dra med én finger for å se rundt, knip med to for å zoome. Spillet virker både på
høykant og på tvers.

## Musikk

Bakgrunnsmusikken er en original sjøvise som lages med kode (krever Python med numpy og scipy, og macOS for `afconvert`):

```bash
python3 scripts/make-music.py sjovise.wav
```

```bash
afconvert -f m4af -d aac -b 128000 -q 127 sjovise.wav public/music/sjovise.m4a
```

## Test

```bash
npm test
```
