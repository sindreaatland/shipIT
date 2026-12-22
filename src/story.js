// Historien: en rød tråd gjennom fem kapitler. Serveren bruker `k`, `n`, `to`, `at`, `ship` og `pay` til å
// drive den framover, og klienten viser `text` i oppdragspanelet og lar `who` si `say` når steget begynner.
//
// Slags steg: barrels, coins, merchant (tell opp `n`), go (seil til øya `to`), treasure (hent noe ved et kryss
// nær øya `at`) og hunt (senk skipet i `ship`, som venter ved øya `at`). {navn} blir spillerens navn.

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
      { k: 'go', to: 'Krabbøya', pay: 80, who: 'solveig', text: 'Lever pengene til Tobias Tran på Krabbøya', say: 'Det holder til hele gjelda! Ta pengene til Tobias Tran på Krabbøya. Tell dem to ganger, for det gjør han.' },
      { k: 'go', to: 'Fyrøya', pay: 350, who: 'tobias', text: 'Lever brevet til Magnhild på Fyrøya', say: 'Så Solveig betaler faktisk? Da skal du få noe igjen. Dette brevet har ligget hos meg i tre år. Det skal til Magnhild Birk, fyrvokteren på Fyrøya. Hun betaler godt for det.' },
    ],
  },
  {
    title: 'Brev fra en druknet mann',
    steps: [
      { k: 'coins', n: 12, pay: 120, who: 'magnhild', text: 'Fisk opp 12 mynter til lampeolje', say: 'Dette er skriften til Jonas, broren min! Alle sa at han druknet. Han skriver at han delte et skattekart i tre og gjemte bitene. Skal vi lete, må fyret brenne hele natta. Skaff meg mynter til olje.' },
      { k: 'go', to: 'Granholmen', pay: 180, who: 'magnhild', text: 'Vis brevet til Isak Blekk på Granholmen', say: 'Fyret brenner. Seil til Isak Blekk på Granholmen med brevet. Han tegnet kart for Jonas, og han vet mer enn han sier.' },
      { k: 'treasure', at: 'Måkeskjær', pay: 250, who: 'isak', text: 'Hent den første kartbiten ved krysset', say: 'Lever Jonas? Da har jeg tiet lenge nok. Den første biten senket jeg selv, ved Måkeskjær. Jeg har satt et kryss på kartet ditt.' },
      { k: 'merchant', n: 2, pay: 300, who: 'isak', text: 'Senk 2 handelsskip og finn den andre kartbiten', say: 'Der er den! Den andre biten ble stjålet og solgt til en kremmer. Den ligger i lasta på et av handelsskipene. Du får lete på piratvis.' },
    ],
  },
  {
    title: 'Kommandørens hunder',
    steps: [
      { k: 'go', to: 'Skjelettøya', pay: 250, who: 'isak', text: 'Finn Gudrun Aske på Skjelettøya', say: 'To av tre! Den siste biten har Gudrun Aske, som bor ved vulkanen på Skjelettøya. Og pass deg: Kommandør von Stål har begynt å spørre etter deg.' },
      { k: 'hunt', at: 'Skjelettøya', ship: { name: 'Bikkja', lv: [2, 1, 0, 1, 0, 1] }, pay: 400, who: 'gudrun', text: 'Senk jageren «Bikkja»', say: 'Du førte dem rett hit! Det der er «Bikkja», von Ståls jager. Senk den, så får du biten min. Rust opp skuta først om du må. Den venter på deg.' },
      { k: 'go', to: 'Fyrøya', pay: 250, who: 'gudrun', text: 'Ta kartet med til Magnhild på Fyrøya', say: 'Fint skutt. Her er den siste biten. Jonas druknet aldri, skjønner du. Von Stål tok ham til fange. Det bør Magnhild få høre av deg.' },
    ],
  },
  {
    title: 'Fangeskipet',
    steps: [
      { k: 'go', to: 'Papegøyholmen', pay: 200, who: 'magnhild', text: 'Finn Rosa Kanel på Papegøyholmen', say: 'I live, og i lenker! Da trenger vi en som kjenner rutene til marinen. Rosa Kanel på Papegøyholmen har smuglet rett forbi nesa på dem i tjue år.' },
      { k: 'barrels', n: 8, pay: 250, who: 'rosa', text: 'Skyt 8 tønner og berg kruttet', say: 'Fangeskipet heter «Lenken», og jeg vet hvor det ligger. Men du trenger mer krutt. Jeg måtte kaste lasta mi da marinen kom, så den flyter i tønner der ute.' },
      { k: 'hunt', at: 'Stormhella', ship: { name: 'Lenken', lv: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1] }, pay: 700, who: 'rosa', text: 'Senk «Lenken» og befri Jonas', say: 'Nå smeller det! «Lenken» ligger ved Stormhella. Skyt hull i den, så hopper Jonas over bord og svømmer til deg. Han svømmer bedre enn han seiler.' },
      { k: 'go', to: 'Romvika', pay: 400, who: 'jonas', text: 'Ta Jonas med til Solveig i Romvika', say: 'Tre år i mørket! Takk, {navn}. Skatten får vente litt. Først må jeg til Romvika. Solveig er kona mi, og hun tror at hun er enke.' },
    ],
  },
  {
    title: 'Det siste krysset',
    steps: [
      { k: 'go', to: 'Tåkeneset', pay: 300, who: 'solveig', text: 'Les kartet fra Tåkeneset', say: 'Jonas! Du skylder meg tre års husleie, din tosk. Og du, {navn}: Kartet er helt nå, men linjene stemmer bare når man ser dem fra Tåkeneset. Ta ham med dit.' },
      { k: 'treasure', at: 'Gravholmen', pay: 800, who: 'jonas', text: 'Hev skatten ved Gravholmen', say: 'Her stemmer det! Skatten ligger ved Gravholmen. Von Stål tok den fra øyfolket, og jeg tok den fra ham. Nå skal den hjem.' },
      { k: 'hunt', at: 'Gravholmen', ship: { name: 'Jernviljen', lv: [3, 2, 2, 2, 2, 2, 0, 0, 0, 1] }, pay: 1500, who: 'stal', text: 'Senk von Ståls flaggskip «Jernviljen»', say: 'Så det er du som har hevet skatten min. Jeg er kommandør von Stål, og dette er «Jernviljen». Overgi lasta, {navn}, eller bli med den til bunns!' },
      { k: 'go', to: 'Romvika', pay: 1500, who: 'magnhild', text: 'Ta skatten med hjem til Romvika', say: 'Jeg så røyken helt fra fyret! Von Stål er ferdig, og havet er fritt. Seil til Romvika, {navn}. Alle øyene venter på deg og skatten.' },
    ],
  },
];

export const STORY = CHAPTERS.flatMap((c, i) => c.steps.map((s, j) => ({ ...s, chapter: i + 1, title: c.title, first: j === 0 })));
export const EPILOGUE = { who: 'solveig', say: 'Skål for {navn}! Gjelda er betalt, Jonas er hjemme, og fyret brenner. Havet er ditt nå. Vil du ha mer å gjøre, er det alltid noen her ute som trenger en god skute.' };
