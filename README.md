# Half to the Sea

3D piratspill for én eller flere. Seil rundt, plukk opp gull, skyt tønner, handelsskip, marinen og andre
spillere, og bruk gullet på å oppgradere skuta. All tekst i spillet er på engelsk.

- **Spill alene:** simuleringen kjører i nettleseren (`src/client/solo.js`), uten server. Skuta lagres i
  nettleseren, så oppgraderingene og gullet er der neste gang. «New ship» på startskjermen begynner forfra.
- **Flerspiller:** alle i samme rom seiler på samme hav. Serveren husker
  skuta, gullet og historien din i hvert rom (SQLite i Durable Object-en) under en hemmelig nøkkel som ligger
  i nettleseren. Mister du kontakten, kobler spillet seg til igjen av seg selv.
  To spillere kan inngå allianse (**P**): da kan de ikke skade hverandre, og de kan sende gull til hverandre.
  Den som blir spurt, får et varsel som står til hen svarer.
- **Battle:** to lag i et eget rom, i runder på et kvarter. Se under.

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

### Terminalen og juksekodene

Tasten til venstre for 1, eller «Terminal» i menyen på Esc, åpner skipsterminalen. Den svarer som en pirat på det man
skriver, og svarene står i `src/client/parley.js`.

Er spillet startet med `npm run dev`, tar den også imot koder for å prøve ulike oppsett, både alene og i flerspiller.
`npm run deploy` bygger klienten uten kodene, og serveren på Cloudflare svarer ikke på dem. Det du får, lagres med skipet.

| Kode | Virkning |
| --- | --- |
| `getgoldcoin 5000` | Gull (10 000 uten tall) |
| `mats 20` | Så mange av hvert materiale (50 uten tall) |

## Publisere til Cloudflare

```bash
npx wrangler login
npm run deploy
```

Spillet ligger på https://half-to-the-sea.grensesnitt-games.workers.dev. Den gamle adressen,
https://ship-it.grensesnitt-games.workers.dev, sender videre dit. Den er en egen liten Worker i `redirect/`, og publiseres
bare om den endres: `npx wrangler deploy --config redirect/wrangler.jsonc`.

## Styring

| Tast | Handling |
| --- | --- |
| W / S | Heis og rev seil. S en gang til rygger |
| A / D | Styr |
| Q / E | Bredside til babord / styrbord. Med mortere: hold for å sikte, slipp for å skyte |
| Mellomrom | Begge sider |
| R / F | Jaktkanoner forover / akterut (fra fire og sju kanoner per side) |
| G | Slipp krutttønne bak skipet. Hold inne for å helle brennende olje. Har du bare det ene, brukes det med en gang |
| 1–5 | Velg kuler: vanlige, kjetting, flammekuler, hagl eller granater |
| B | Åpne og lukke verftet når du er nær en øy |
| Tab | Hold inne for stort kart |
| T | Velg hvilken spiller pila peker mot (ellers nærmeste) |
| P | Allianser i flerspiller, og gull til laget i Battle |
| N | Kast oppdraget fra flaskeposten (historien kan ikke kastes) |
| J | Les siste beskjed i historien om igjen |
| K / L | Svar når historien gir deg et valg |
| M | Lyd av og på |
| Esc | Meny: fortsett, hjelp eller avslutt til startsiden. Alene står spillet på pause så lenge den er åpen |
| H | Vis og skjul hjelpen. Den ligger også bak «How to play» på startsiden |
| Mus | Dra for å se rundt, rull for å zoome |

Vinden dreier sakte: rett mot vinden er farten 45 %, men 45 grader på den
(bidevind, grønt i vindringen) går skipet fortest, 130 %. Skal du mot vinden, må du krysse. Skipene er tunge og
skrenser i skarpe svinger. Første seiltrinn heiser toppseil, klyver og mesan, andre trinn resten. Skip som støter sammen tar skade, og den
som renner baugen inn i den andre gir mest og tar minst. Skrogoppgraderinger gjør rambukken sterkere.
Renner du inn i en øy eller på et skjær, står skipet på grunn til du rygger løs, og skroget tar skade. Et skjær i full
fart koster nesten en femdel av skroget, en strand en tidel. Jo saktere, jo mindre. Skjærene ligger rundt alle øyene
og er små kryss på kartet.

De 26 øyene har hver sin form og sitt landskap: granskog, høstskog, palmebukter, platåer, sandrev og
vulkaner. De står i listene `ISLANDS` og `BIG_ISLANDS` i `src/shared.js`. Serveren, 3D-øyene, brenningen og sjøkartet leser
samme kystlinje, så det går an å seile inn i buktene.

Folk bor på øyene. De rusler langs stranda, fisker og danser rundt bål, og vinker når du seiler forbi. De er bare med i
klienten (`src/client/folk.js`).

**The Narrows** øst på kartet er en stor øy delt i to av en smal kanal. Der ligger fem kister med 120 gull, og en ny
skylles inn fire minutter etter at den forrige ble tatt. Kanalen er full av skjær, og åtte vaktposter skyter på alle som
kommer for nær. Skyter du ut en post, får du 15 gull, og vokterne er borte i halvannet minutt. Det gir ingen stjerner.

## The Other Half

Øst for det første havet ligger et til, og det åpner for hver spiller når hen er ferdig med bok én. Grensen er en rekke
bøyer med rød lykt, som blir gul når den er åpen. Der ute er handelsskipene galeoner som tåler over tre ganger så mye og
frakter fire ganger så mye, marinen er like sterk som den sterkeste piraten, gulltransporten er større, og oppdragene
betaler dobbelt. Skipene holder seg i sitt eget hav. **Tab** viser begge havene når skjermen er bred nok, og kartet i
hjørnet viser det man er i. Havet er tomt til noen som får seile dit, er på nett.

Størrelsen (`FAR`) og øyene (`FAR_ISLANDS`) står i `src/shared.js`, og skipene (`FAR_TYPES`) i `src/server/game.js`.

## Battle

«Battle» på startsiden lager et rom med en egen lenke (`/?battle=koden`). Den som laget rommet, starter runden. Spillerne deles
i et rødt og et blått lag på et eget hav, der den østlige halvdelen er den vestlige sett i speilet.

- Seil, flagg og malingen på skroget har lagets farge, uansett seiltype og treverk, og navnet står på en bunn i samme farge.
- Hvert lag har fem skattekister i havna si. Ligg stille i havna til de andre i fire sekunder, så har du en om bord. Seil den hjem.
- Bare én kiste fra hver havn er ute om gangen. Med kiste om bord går skuta 20 % saktere, og alle ser den på kartet.
- Senkes skuta, flyter kista i 45 sekunder. Motstanderne kan ta den videre, og eierne redder den hjem ved å seile over den.
- Først til fem kister vinner, ellers laget med flest etter 15 minutter. Står det likt, avgjør neste kiste, og etter tre
  minutter til er det uavgjort.
- Alle begynner med en korvett og 300 gull. Handelsskip, marinen, mynter og flaskepost er som ellers, men alt gull er verdt tre
  ganger så mye. Å skyte på det andre laget gir ingen stjerner. Etter seks minutter seiler gulltransporten langs midten av kartet.
- Vinden skifter hele tiden. Den heller mot det ene laget, og så like mye og like lenge mot det andre.

Ingenting lagres, og det vanlige skipet ditt er urørt. Faller du ut, får du skuta og laget ditt igjen når du kommer tilbake.
Tallene står i `BATTLE` og øyene i `BATTLE_ISLANDS` i `src/shared.js`, reglene i `src/server/battle.js` og skjermene i
`src/client/battle.js`.

## Oppdrag og gulltransport

Historien, «Half to the Sea», er delt i bøker. Bok én har ni kapitler. Du druknet for sju år siden, og Havet tok
halvparten av deg. Mrs Fathom, Betty Boom, Lucky Lundy og The Admiral hjelper deg (eller ikke) med å finne ut hva det var,
og fra kapittel seks hvem som egentlig skrev kontrakten. Bok to har også ni kapitler og foregår i The Other Half. Der
gir Commodore Flood bort alt gratis, og valgene fra bok én får følger.

På seilturene kan det dukke opp forfølgere, tåke, en tidsfrist eller hele marinen. Blir du senket med noe viktig
om bord, må du hente det der skipet gikk ned. Andre oppdrag er av et eget slag:

- **Skygging:** følg et skip uten å bli sett. Kommer du for nær, går tellingen bakover, og er du for langt unna, står den stille.
- **Trygt følge:** hold et vennlig skip flytende helt fram, mens fiender angriper det i bølger. Går det ned, begynner turen på nytt.
- **Tollvoktere:** skyt ut noen av postene i The Narrows.
- **Kapring:** skyt et skip til det gir seg (under 30 % skrog), og ligg så langs siden til lasten er om bord. Det må ikke synke.
- **Kappløp:** møt den andre ved start og kom først fram. Taper du, venter den på nytt.
- **Forsvar:** hold et skip som ligger i ro, flytende mens fiender kommer i bølger.
- **Synke med vilje:** ligg stille ved krysset og slipp vannet inn. Det koster ikke noe gull.

I noen av de store slagene får du følge av vennlige skip. De slåss for deg, men gjør lite skade alene.

Noen steder tar du et valg (**K** og **L**) som endrer det som kommer etterpå. Både første halvdel (kapittel fem) og slutten
av hver bok har to utfall, og hvert kapittel gir skuta ny pynt som alle kan se.
Alt ligger i `src/story.js`. En ny bok legges til sist i `BOOKS`. Lagrede spill husker hvilket steg spilleren er på,
så steg kan byttes ut, men ikke flyttes eller fjernes. **J** viser siste beskjed om igjen.

De vanlige oppdragene ligger i flaskepost som flyter rundt i sjøen og synes på kartet. Fargen på flaska viser hva
oppdraget betaler: bronse er vanligst, sølv betaler det dobbelte, og gull er sjeldnest og betaler fire ganger så mye. Seil over en flaske, så får du
ett oppdrag i sin egen boks ved siden av historien: fisk opp mynter, skyt tønner, senk skip, lever brev på en øy eller finn en
skatt. Pilene i boksene viser veien, og kartet får et kryss: rødt for historien og lilla for oppdraget. **N** kaster oppdraget. Lønnen øker med skuteklassen.

Gulltransporten legger ut etter litt over ett minutt og kommer tilbake fire minutter etter at den er
senket. Den er treg, men har enormt skrog, full bredside og følge av marinen. Den angriper bare den som
skyter på den. Senkes den, flyter 30 kister opp rundt vraket, og de er fritt fram for alle.

Marinen lar deg være i fred til du gjør ugagn. Skader du andre skip, eller skyter nær et marineskip, får du stjerner
(én til fem). De regnes av skaden: et senket handelsskip gir to. Jo flere stjerner, jo lengre unna kommer marineskipene fra:

| Stjerner | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| Kommer fra | 160 m | 260 m | 400 m | 600 m | 900 m |

Uten nye skudd slukner en stjerne hvert tolvte sekund når ingen marineskip er nærmere enn 130 meter. Da blinker stjernene.
Ser marinen deg, tar det litt over tre ganger så lang tid. Blir du senket, er alt glemt. Noen seilturer i historien gir
stjerner uansett. Fiendene i historien teller ikke som ugagn.

Marinen ruster seg opp etter den sterkeste piraten på havet, men slåss med hver spiller som om den var
rustet for akkurat hen: skade, skrog, fart og rekkevidde tilpasses den den angriper. Mot en tung skute holder den igjen på farten.

## Verftet

Skuta bygges bare om ved øyene. Er du nærmere stranda enn 60 meter, kommer Shipyard-knappen fram. I verftet ligger skuta
for anker mens havet går videre, så et treff eller en ramming jager deg ut. Velg en del, så vises den på skuta sammen med
det du får og mister, før du kjøper med ett klikk. Kulene om bord kan byttes hvor som helst.

«Test your guns» er en skytebane med de ekte reglene. Der kan du prøve kanoner, kuler og sikting på et mål i valgt avstand,
også med deler du ikke har kjøpt. Det koster ingenting.

Verftet har sju oppgraderinger, to slags forråd, seks skuter, fem kanontyper, fem seiltyper, fire skrogtyper, tre slags
utstyr og fem slags kuler, alle definert i `src/shared.js`:

- **Hull, Sails, Cannons, Calibre, Gun drill, Powder:** mer liv, fart, kanoner, skade, ladefart og rekkevidde.
- **Repairs:** skroget repareres tidligere og raskere etter et treff.
- **Powder keg (krutttønner):** kjøpes én og én, høyst fem om bord. De slippes bak hekken og smeller når et annet
  skip seiler på dem. Eieren kan seile over sine egne, og de kan skytes i lufta.
- **Burning oil (brennende olje):** bare én om bord om gangen. Oljen renner ut bak skipet i fem sekunder og legger et
  brennende spor, halvannen skipsbredde bredt. Hver bit brenner i fem sekunder, og skip som ligger i
  flammene mister skrog til de er ute av dem. Én olje koster som fem tønner og gjør omtrent like mye
  skade på ett skip som følger etter, men den tar alle som seiler i sølet.
- **Sails** synes: hvert nivå gir høyere master og bredere seil.
- **Hull** synes også: rambukken i baugen blir lengre og får mer beslag for hvert nivå. Det aller siste
  nivået, som bare galeonen og klipperen når, gir en lang forgylt rambukk som rammer mye hardere.

### Skutene

Du velger fritt hvilken skute du vil spare til. Skuter du har kjøpt, beholder du, og du bytter gratis mellom dem i verftet.
Hver skute har sine egne oppgraderinger, som begynner på null. Tønner, olje, kanontyper, seil, skrog og kuler følger med
over. Tallene er uten oppgraderinger:

| Skute | Pris | Liv | Knop | Sving | Kanoner per side | Særpreg |
| --- | --- | --- | --- | --- | --- | --- |
| Corvette | 0 | 100 | 16 | 0,85 | 2 | Den alle begynner med |
| Cutter | 3500 | 130 | 22,5 | 1,28 | 3 | Liten og svinger best |
| Frigate | 5000 | 200 | 19,6 | 0,91 | 5 | God til det meste |
| Bomb ketch | 6000 | 190 | 16,7 | 0,78 | 4 | Lader mortere dobbelt så fort |
| Clipper | 22000 | 211 | 27 | 1,09 | 5 | Raskest, også mot vinden |
| Galleon | 45000 | 390 | 20,5 | 0,74 | 8 | Mest skrog og flest kanoner, men tung |

Korvetten stopper to nivåer under maks. Kutter, fregatt og ketsj når ett nivå høyere, og klipper og galeon når helt opp.
Historien krever en større skute enn korvetten i kapittel fem. Klipperen og galeonen er det man sparer lenge til.

### Salg

I verftet kan du selge det du har kjøpt, og får igjen 60 % av gullet: skuter, kanontyper, seil, skrog, mannskap, utstyr og det
øverste nivået av en oppgradering. En skute selges med oppgraderingene sine, og du får igjen for det du betalte for den.
Materialer får du ikke tilbake, og tønner, olje og kuler kan ikke selges. Skuta du seiler, må du bytte bort først.
Knappen må trykkes to ganger.

### Materialer

De to øverste nivåene av hver oppgradering koster materialer i tillegg til gull: to for det nest øverste, og fire for det
øverste. Korvetten når aldri så høyt, så materialene er for de større skutene. Toppnivået gir beslag av gull som alle ser.

| Materiale | Finnes | Brukes til |
| --- | --- | --- |
| Navy steel | Flyter opp etter marineskip og fiendene i historien | Cannons, Calibre, Powder |
| Silk | Flyter opp etter handelsskip | Sails, Gun drill |
| Black oak | To ved hver skatt, og én i hver kiste i The Narrows | Hull, Repairs |

Det som flyter, er fritt fram for alle og synker etter fire minutter. Det du har om bord, mister du ikke når du synker.

### Mannskapet

Spesialistene hyres én gang i verftet og står på dekk der alle ser dem. Skuta har plass til én (Corvette, Cutter), to
(Frigate, Bomb ketch, Clipper) eller tre (Galleon) på vakt. Er det fullt, går den som har vært lengst på vakt, i land, og
byttet er gratis.

| Spesialist | Pris | Virkning |
| --- | --- | --- |
| Gunner | 500 | Alle kanoner lader 12 % fortere |
| Carpenter | 600 | Skroget repareres 35 % fortere, og reparasjonen kommer tidligere i gang |
| Navigator | 700 | 7 % mer fart |
| Lookout | 700 | 10 % lengre rekkevidde, og får tak i det som flyter lengre unna |
| Quartermaster | 1500 | 20 % mer gull, men ikke av det som flyter etter en spiller eller kommer fra allierte |

### Utstyret

Tre deler gir skuta nye ting å gjøre i kamp. De kjøpes én gang under Hold i verftet og synes på dekk. Skuta har like mange
plasser til utstyr som til mannskap, og det byttes gratis på samme måte.

| Utstyr | Pris | Tast | Virkning |
| --- | --- | --- | --- |
| Harpoon (harpun) | 1200 | **X** | Treffer et skip inntil 60 meter foran baugen og vinsjer det inn i opptil sju sekunder. Det tyngste skipet flytter seg minst. Lades på 15 sekunder |
| Boarding hooks (entrehaker) | 1100 | **X** | Virker på et skip tett ved som går i under halv fart, eller sitter i harpunen. Ligger dere sammen i tre sekunder, er gullet ditt. Lades på 20 sekunder |
| Smoke pots (røykpotter) | 600 | **C** | Legger røyk bak skuta i tre sekunder. Ingen ser gjennom den mens den ligger der, i ni sekunder. Lades på 40 sekunder |

Harpun og entrehaker deler tast, og knappen sier hva et trykk gjør. Bording gir en fjerdedel av gullet til en spiller, tre
firedeler av skuddpremien for vanlige skip og 30 % for gulltransporten. Senkes skipet etterpå, er bare resten av premien
igjen. Et skip kan bordes én gang, og en spiller får være i fred i ett minutt etterpå. Bording gir én stjerne eller mer.

Marinen, fiendene i historien og tollvokterne sikter ikke på den de ikke ser. Skip som jaktet på deg, leter der de sist så
deg i åtte sekunder etter at røyken har lettet, og stjernene slukner i full fart så lenge. Andre spillere ser verken navnet
ditt eller merket på kartet mens du ligger i røyken. Allierte ser hverandre likevel.

### Seil og skrog

Typene kjøpes én gang og byttes så gratis. De blir med over til en større skute. Oppgraderingene av seil og skrog virker
sammen med alle typene.

| Seil | Fordel | Pris |
| --- | --- | --- |
| Square sails (råseil) | Gode i det meste | – |
| Racing sails (regattaseil) | 14 % raskere | Svinger 18 % dårligere |
| Lateen sails (latinerseil) | Svinger 25 % bedre, og taper halvparten så mye mot vinden | 4 % saktere |
| Storm sails (stormseil) | Kjettinger river 30 % så mye, svinger 5 % bedre | 5 % saktere |
| Black sails (svarte seil) | Marinen ser deg først på halve avstanden | Koster mest |

| Skrog | Fordel | Pris |
| --- | --- | --- |
| Oak planks (eik) | Helt vanlig | – |
| Light cedar (seder) | 8 % raskere, svinger 10 % bedre | 20 % mindre liv |
| Copper bottom (kobber) | 4 % raskere, 5 % mer liv, ild gjør halv skade | Koster mer enn seder |
| Iron plating (jern) | 30 % mer liv | 7 % saktere og tregere |

### Kanoner og kuler

Kanontypen gjelder bredsidene. Den kjøpes én gang og kan så byttes gratis, men nye kanoner må lades først.
Jaktkanonene i baugen og hekken er de samme uansett.

| Kanon | Skade | Ladetid | Rekkevidde |
| --- | --- | --- | --- |
| Sea cannon | 1 | 1 | 1 |
| Culverin (feltslange) | 0,7 | 1,15 | 1,5 |
| Carronade (karronade) | 1,6 | 1,2 | 0,6 |
| Swivel guns (svingkanoner) | 0,36 | 0,4 | 0,7 |
| Mortars (mortere) | 2,4 | 2 | 1,7 |

Mortere er halvparten så mange, men skyter i bue over skip og øyer og treffer alt rundt nedslaget. Hold skyteknappen
nede, så glir en ring utover sjøen og tilbake igjen. Slipp når den ligger der målet er om to og et halvt sekund.

Kuler kjøpes i pakker, høyst 300 av hver, og det går én per kanon. Når de er brukt opp, lades det med vanlige kuler.

- **Chain shot (kjetting):** river seilene, så målet går og svinger saktere til mannskapet har lappet dem.
- **Fire shot (flammekuler):** setter fyr på skipet, som brenner en stund etter treffet.
- **Grapeshot (hagl):** skader mannskapet, så målet lader saktere. Kort rekkevidde.
- **Explosive shell (granater):** skader alt i nærheten av treffet.

### Mobil og nettbrett

På berøringsskjerm står knappene på skjermen: pilene i hjørnene styrer, «Fire» over dem skyter bredsiden
på samme side, og seilene heises og reves i midten. Kulene om bord ligger over knappene, og et trykk velger dem. Nær en øy kommer Shipyard-knappen fram (den lyser når du har råd til noe), og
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
