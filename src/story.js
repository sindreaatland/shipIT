// Historien: en rød tråd gjennom fem kapitler. Serveren bruker `k`, `n`, `to`, `at`, `ship` og `pay` til å
// drive den framover, og klienten viser `text` i oppdragspanelet og lar `who` si `say` når steget begynner.
//
// Slags steg: barrels, coins, merchant (tell opp `n`), go (seil til øya `to`), treasure (hent noe ved et kryss
// nær øya `at`) og hunt (senk skipet i `ship`, som venter ved øya `at`). {navn} blir spillerens navn.
//
// Det som kan skje på en seiltur:
//   haste   så mye ekstra får man for å komme fram i tide
//   chase   skip som ligger på lur underveis: `ships` er navnene, og `who` sier `say` når de dukker opp
//   hunted  så langt unna ser marinen spilleren, ettersøkt eller ikke
//   fog     tåke rundt skipet
//   cargo   det man har om bord. Blir man senket, ligger det igjen der, og må hentes før turen går videre
//
// Et steg med `choice` begynner med et valg. Flagget til svaret huskes, og `alt` endrer steg etter hvilke flagg
// man har. `gold` er det svaret gir eller koster, og `via` en omvei i DETOURS man må gjennom først.

// `look` styrer portrettet, se src/client/portraits.js.
export const CAST = {
  solveig: { name: 'Solveig Dram', role: 'Vertshuskone i Romvika', look: { bg: '#7a3b46', skin: '#e8b48a', hair: '#b5452c', style: 'bun', coat: '#3f7d6a', trim: '#f3ead2' } },
  tobias: { name: 'Tobias Tran', role: 'Pengeutlåner på Krabbøya', look: { bg: '#3d5a5a', skin: '#d99a72', hair: '#3a2b2b', style: 'bald', beard: 'moustache', coat: '#6b4a7d', trim: '#ffd34f', glasses: true } },
  magnhild: { name: 'Magnhild Birk', role: 'Fyrvokter på Fyrøya', look: { bg: '#27496d', skin: '#f0c49c', hair: '#e9dcc0', style: 'braid', coat: '#d9a441', trim: '#7a4a1f', hat: 'sou' } },
  isak: { name: 'Isak Blekk', role: 'Kartmaker på Granholmen', look: { bg: '#4c5f3a', skin: '#8a5636', hair: '#d8d4cc', style: 'short', beard: 'full', coat: '#2f3f5c', trim: '#f0d7a2', glasses: true } },
  gudrun: { name: 'Gudrun Aske', role: 'Eneboer på Skjelettøya', look: { bg: '#5a2f2a', skin: '#c98d68', hair: '#77707c', style: 'wild', coat: '#4a4048', trim: '#ff7a3c', patch: true } },
  rosa: { name: 'Rosa Kanel', role: 'Smugler på Papegøyholmen', look: { bg: '#2f7c80', skin: '#a5673f', hair: '#1f1a26', style: 'long', coat: '#c23a5a', trim: '#ffd34f', hat: 'scarf' } },
  jonas: { name: 'Jonas Birk', role: 'Mannen som druknet', look: { bg: '#364a63', skin: '#efc09a', hair: '#cdb06a', style: 'long', beard: 'full', coat: '#7d7466', trim: '#a89d88' } },
  stal: { name: 'Kommandør von Stål', role: 'Marinens jernhånd', look: { bg: '#1c2540', skin: '#e6c3ae', hair: '#f3ead2', style: 'short', beard: 'moustache', coat: '#1c3560', trim: '#ffd34f', hat: 'bicorne', scar: true } },
};

const CHAPTERS = [
  {
    title: 'Gjelda i Romvika',
    steps: [
      { k: 'barrels', n: 5, pay: 60, who: 'solveig', text: 'Skyt 5 tønner med smuglergods', say: 'Ohoi, {navn}! Jeg er Solveig Dram, og jeg driver kroa i Romvika. Jeg skylder Tobias Tran penger, og tålmodig er han ikke. Skyt noen av tønnene som flyter der ute, så har vi nok til å gjøre opp.' },
      { k: 'go', to: 'Krabbøya', pay: 80, haste: 80, who: 'solveig', text: 'Lever pengene til Tobias Tran på Krabbøya', say: 'Det holder til hele gjelda! Ta pengene til Tobias Tran på Krabbøya. Skynd deg, så legger han noe på toppen. Tell dem to ganger, for det gjør han.' },
      {
        k: 'go', to: 'Fyrøya', pay: 350, who: 'tobias', text: 'Lever brevet til Magnhild på Fyrøya', say: 'Et ærlig valg. Magnhild betaler godt, det lover jeg. Men hold øynene åpne: Det er flere enn meg som vet om det brevet.',
        choice: {
          who: 'tobias', text: 'Hva gjør du med brevet?', say: 'Så Solveig betaler faktisk? Da skal du få noe igjen. Dette brevet har ligget her i tre år. Det skal til Magnhild Birk, fyrvokteren på Fyrøya. Men marinen byr 600 gull for det, uten å si hvorfor.',
          options: [{ flag: 'brev', label: 'Lever det til Magnhild' }, { flag: 'selg', label: 'Selg det til marinen', gold: 600, via: 'kurer' }],
        },
        chase: { ships: ['Snushanen'], who: 'stal', say: 'Skipet der framme! Du har et brev som tilhører marinen. Kast det over bord, ellers kommer «Snushanen» og henter det!' },
        cargo: { text: 'Fisk opp brevet der du sank', who: 'tobias', say: 'Senket? Da er det flaks at jeg la brevet i en flaske. Den flyter nok fortsatt der du gikk ned.' },
        alt: { selg: { pay: 150, who: 'magnhild', say: 'Du fikk det altså tilbake. Kom til Fyrøya med det, så skal jeg prøve å glemme resten. Og pass deg, for marinen vil ha det igjen.' } },
      },
    ],
  },
  {
    title: 'Brev fra en druknet mann',
    steps: [
      { k: 'coins', n: 12, pay: 120, who: 'magnhild', text: 'Fisk opp 12 mynter til lampeolje', say: 'Dette er skriften til Jonas, broren min! Alle sa at han druknet. Han skriver at han delte et skattekart i tre og gjemte bitene. Skal vi lete, må fyret brenne hele natta. Skaff meg mynter til olje.', alt: { selg: { n: 20, text: 'Fisk opp 20 mynter til lampeolje', say: 'Dette er skriften til Jonas, broren min! Alle sa at han druknet. Han skriver at han delte et skattekart i tre og gjemte bitene. Og dette solgte du? Da skaffer du meg olje til fyret, og godt med olje.' } } },
      { k: 'go', to: 'Granholmen', pay: 180, who: 'magnhild', text: 'Vis brevet til Isak Blekk på Granholmen', say: 'Fyret brenner. Seil til Isak Blekk på Granholmen med brevet. Han tegnet kart for Jonas, og han vet mer enn han sier.' },
      { k: 'treasure', at: 'Måkeskjær', pay: 250, who: 'isak', text: 'Hent den første kartbiten ved krysset', say: 'Lever Jonas? Da har jeg tiet lenge nok. Den første biten senket jeg selv, ved Måkeskjær. Jeg har satt et kryss på kartet ditt.' },
      { k: 'merchant', n: 2, pay: 300, who: 'isak', text: 'Senk 2 handelsskip og finn den andre kartbiten', say: 'Der er den! Den andre biten ble stjålet og solgt til en kremmer. Den ligger i lasta på et av handelsskipene. Du får lete på piratvis.' },
    ],
  },
  {
    title: 'Kommandørens hunder',
    steps: [
      { k: 'go', to: 'Skjelettøya', pay: 250, hunted: 300, who: 'isak', text: 'Finn Gudrun Aske på Skjelettøya', say: 'To av tre! Den siste biten har Gudrun Aske, som bor ved vulkanen på Skjelettøya. Og pass deg: Kommandør von Stål har satt pris på hodet ditt. Hold god avstand til marinen.' },
      { k: 'hunt', at: 'Skjelettøya', ship: { name: 'Bikkja', lv: [2, 1, 0, 1, 0, 1] }, pay: 400, who: 'gudrun', text: 'Senk jageren «Bikkja»', say: 'Du førte dem rett hit! Det der er «Bikkja», von Ståls jager. Senk den, så får du biten min. Rust opp skuta først om du må. Den venter på deg.' },
      {
        k: 'go', to: 'Granholmen', pay: 250, who: 'gudrun', text: 'Ta kartbitene med til Isak på Granholmen', say: 'Fint skutt. Her er den siste biten. Få Isak på Granholmen til å sette dem sammen. Og si det til Magnhild: Jonas druknet aldri. Von Stål tok ham til fange.',
        chase: { ships: ['Blodhunden', 'Sporhunden'], who: 'stal', say: 'Du senket «Bikkja», men jeg har flere hunder. «Blodhunden»! «Sporhunden»! Hent kartet mitt!' },
        cargo: { text: 'Hent kartet der du sank', who: 'gudrun', say: 'Kartet ligger i en tett tønne der du gikk ned. Hent det før von Stål gjør det.' },
      },
    ],
  },
  {
    title: 'Fangeskipet',
    steps: [
      { k: 'go', to: 'Papegøyholmen', pay: 200, haste: 200, who: 'isak', text: 'Finn Rosa Kanel på Papegøyholmen', say: 'Kartet passer sammen! Men Jonas i live, og i lenker? Jeg sender bud til Magnhild. Vi trenger en som kjenner rutene til marinen. Rosa Kanel på Papegøyholmen har smuglet rett forbi nesa på dem i tjue år. Skynd deg, hun blir aldri lenge på ett sted.' },
      { k: 'barrels', n: 8, pay: 250, who: 'rosa', text: 'Skyt 8 tønner og berg kruttet', say: 'Fangeskipet heter «Lenken», og jeg vet hvor det ligger. Men du trenger mer krutt. Jeg måtte kaste lasta mi da marinen kom, så den flyter i tønner der ute.' },
      {
        k: 'hunt', at: 'Ankerøya', ship: { name: 'Lenken', lv: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1] }, pay: 700, who: 'rosa', text: 'Senk «Lenken» og befri Jonas', say: 'Nå smeller det! Skyt hull i «Lenken», så hopper Jonas over bord og svømmer til deg. Han svømmer bedre enn han seiler.',
        choice: {
          who: 'rosa', text: 'Hvordan får du Jonas ut?', say: '«Lenken» ligger ved Ankerøya med Jonas om bord. Du kan senke den, men den biter fra seg. Eller så stikker du 400 gull til vakta, så står døra åpen i natt. Jeg stoler ikke på ham, men han er billig.',
          options: [{ flag: 'storm', label: 'Senk «Lenken»' }, { flag: 'bestikk', label: 'Bestikk vakta', gold: -400 }],
        },
        alt: { bestikk: { k: 'go', to: 'Ankerøya', pay: 300, text: 'Hent Jonas ved Ankerøya', say: 'Vakta tok gullet. Legg til ved Ankerøya, så sniker Jonas seg om bord. Og ikke vent på kvittering.' } },
      },
      {
        k: 'go', to: 'Romvika', pay: 400, who: 'jonas', text: 'Ta Jonas med til Solveig i Romvika', say: 'Tre år i mørket! Takk, {navn}. Skatten får vente litt. Først må jeg til Romvika. Solveig er kona mi, og hun tror at hun er enke.',
        chase: { ships: ['Håndjernet'], who: 'stal', say: 'Fangen min er på rømmen! «Håndjernet» skal ha ham tilbake, og deg med på kjøpet!' },
        cargo: { text: 'Fisk opp Jonas der du sank', who: 'jonas', say: 'Hallo! Her borte, i tønna! Jeg kom meg ut av et fangeskip, så jeg drukner ikke av litt vann. Men kom fort!' },
        alt: { bestikk: { chase: { ships: ['Håndjernet', 'Nøkkelen'], who: 'jonas', say: 'Den vakta! Han tok gullet ditt og slo alarm likevel. To skip rett på oss, {navn}!' } } },
      },
    ],
  },
  {
    title: 'Det siste krysset',
    steps: [
      { k: 'go', to: 'Tåkeneset', pay: 300, fog: true, who: 'solveig', text: 'Les kartet fra Tåkeneset', say: 'Jonas! Du skylder meg tre års husleie, din tosk. Og du, {navn}: Kartet er helt nå, men linjene stemmer bare når man ser dem fra Tåkeneset. Ta ham med dit, og følg pila, for der ser du ikke din egen baug.' },
      { k: 'treasure', at: 'Gravholmen', pay: 800, who: 'jonas', text: 'Hev skatten ved Gravholmen', say: 'Her stemmer det! Skatten ligger ved Gravholmen. Von Stål tok den fra øyfolket, og jeg tok den fra ham. Nå skal den hjem.' },
      { k: 'hunt', at: 'Gravholmen', ship: { name: 'Jernviljen', lv: [3, 2, 2, 2, 2, 2, 0, 0, 0, 1] }, pay: 1500, who: 'stal', text: 'Senk von Ståls flaggskip «Jernviljen»', say: 'Så det er du som har hevet skatten min. Jeg er kommandør von Stål, og dette er «Jernviljen». Overgi lasta, {navn}, eller bli med den til bunns!' },
      {
        k: 'go', to: 'Romvika', pay: 1500, hunted: 550, who: 'magnhild', text: 'Ta skatten med hjem til Romvika', say: 'Jeg så røyken helt fra fyret! Von Stål er ferdig, men marinen vil hevne ham, og alle skipene leter etter deg. Kom deg til Romvika, {navn}. Øyfolket venter!',
        choice: {
          who: 'jonas', text: 'Hva gjør du med skatten?', say: 'Von Stål er på bunnen, og skatten er vår! Øyfolket har ventet på den i mange år. Men det er du som står ved roret, {navn}, og en slik skatt er verdt 4000 gull for den som beholder den.',
          options: [{ flag: 'del', label: 'Gi den til øyfolket' }, { flag: 'behold', label: 'Behold alt selv' }],
        },
        cargo: { text: 'Hev skatten der du sank', who: 'jonas', say: 'Skatten har ligget på bunnen før, så den tåler det. Den ligger der du gikk ned. Hent den!' },
        alt: { behold: { to: 'Smuglerhullet', pay: 4000, who: 'rosa', text: 'Gjem skatten i Smuglerhullet', say: 'Så du beholder alt? Jeg dømmer ingen, jeg er jo smugler. Gjem den i Smuglerhullet. Men alt det gullet synes på lang avstand, og hele marinen er ute etter deg.' } },
      },
    ],
  },
];

export const STORY = CHAPTERS.flatMap((c, i) => c.steps.map((s) => ({ ...s, chapter: i + 1, title: c.title })));

// Omveier etter et valg. Når de er gjort, fortsetter historien der den var.
export const DETOURS = {
  kurer: { chapter: 1, title: CHAPTERS[0].title, k: 'hunt', at: 'Svartstabben', ship: { name: 'Depesjen', lv: [], soft: 1.5 }, pay: 50, who: 'magnhild', text: 'Senk «Depesjen» og ta brevet tilbake', say: 'Er det du som solgte brevet mitt til marinen? Det var fra broren min! Kurerskipet «Depesjen» ligger ennå ved Svartstabben. Hent brevet tilbake, ellers slukker jeg fyret hver gang du seiler forbi.' },
};

export const EPILOGUES = {
  del: { who: 'solveig', say: 'Skål for {navn}! Gjelda er betalt, Jonas er hjemme, og øyfolket har fått skatten sin. Heretter betaler vi alle litt ekstra når du gjør noe for oss. Havet er ditt nå.' },
  behold: { who: 'magnhild', say: 'Så du beholdt alt. Fyret skal brenne for deg også, {navn}, men ikke vent at noen vinker. Og marinen ser gullet på dekket ditt på lang avstand.' },
};

// Pynten skuta får for hvert kapittel, og til slutt for hva man gjorde med skatten.
export const TROPHIES = [
  'Solveigs lanterner lyser langs rekka',
  'Magnhilds fyrlykt snurrer på mesanmasten',
  'Gudruns havdrage vokter baugen',
  'Rosas røde seil er heist',
  'Von Ståls flagg henger som trofé',
];
const SHARED = 5;
const KEPT = 6;
const ends = CHAPTERS.map((_, i) => CHAPTERS.slice(0, i + 1).reduce((n, c) => n + c.steps.length, 0));

// Pynten som ett tall, med én bit for hver ting.
export function trophies(story) {
  let mask = 0;
  ends.forEach((end, i) => (mask |= story.i >= end ? 1 << i : 0));
  if (story.i >= STORY.length) mask |= 1 << (story.picks.includes('behold') ? KEPT : SHARED);
  return mask;
}
export const hasTrophy = (mask, i) => !!((mask >> i) & 1);

// Steget et oppdrag hører til, slik det ble etter valgene: `st` er stedet i historien, `via` en omvei,
// `pk` flaggene fra valgene, og `lost` er satt når lasta må hentes der skipet sank.
export function storyStep({ st, via, pk = [], lost }) {
  let step = via ? DETOURS[via] : STORY[st];
  if (!step) return null;
  const { choice } = step;
  if (!via && choice && !choice.options.some((o) => pk.includes(o.flag))) {
    return { chapter: step.chapter, title: step.title, k: 'choice', pay: 0, ...choice };
  }
  for (const flag of pk) step = { ...step, ...step.alt?.[flag] };
  if (lost && step.cargo) return { chapter: step.chapter, title: step.title, k: 'treasure', pay: 0, ...step.cargo };
  return step;
}

// Vasker en lagret historie. Lagringer fra før valgene fantes, mangler alt annet enn `i` og `have`.
export function savedStory(saved) {
  const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const flags = STORY.flatMap((s) => s.choice?.options.map((o) => o.flag) ?? []);
  const at = saved?.lost;
  return {
    i: Math.min(STORY.length, whole(saved?.i)),
    have: whole(saved?.have),
    picks: Array.isArray(saved?.picks) ? flags.filter((f) => saved.picks.includes(f)) : [],
    via: Object.hasOwn(DETOURS, saved?.via) ? saved.via : '',
    lost: Number.isFinite(at?.x) && Number.isFinite(at?.z) ? { x: at.x, z: at.z } : null,
  };
}
