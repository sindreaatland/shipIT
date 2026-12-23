// Historien «Half to the Sea»: en rød tråd gjennom fem kapitler. Serveren bruker `k`, `n`, `to`, `at`, `ship` og
// `pay` til å drive den framover, og klienten viser `text` i historieboksen og lar `who` si `say` når steget
// begynner. Uten `say` er steget stille, og siste replikk står ved lag.
//
// Slags steg: barrels, coins, merchant (tell opp `n`), go (seil til øya `to`), treasure (hent noe ved et kryss
// nær øya `at`), hunt (senk skipet i `ship`, som venter ved øya `at`) og galleon (skaff en galeon eller klipper). {navn} blir
// spillerens navn.
//
// Det som kan skje underveis:
//   haste   så mye ekstra får man for å bli ferdig i tide
//   chase   skip som ligger på lur: `ships` er navnene, og `who` sier `say` når de dukker opp
//   hunted  så mange stjerner har spilleren på turen, uansett hvor fredelig hen er
//   fog     tåke rundt skipet
//   cargo   det man har om bord. Blir man senket, ligger det igjen der, og må hentes før turen går videre
//
// Et steg med `choice` begynner med et valg. Flagget til svaret huskes, og `alt` endrer steg etter hvilke flagg
// man har. `gold` er det svaret gir, og `repair` setter skuta i stand. {lines} i en replikk er setningene i
// `lines` som hører til flaggene.

// `look` styrer portrettet, se src/client/portraits.js.
const ADMIRAL = { bg: '#1c2540', skin: '#e0ac84', hair: '#5a3a2c', style: 'combed', coat: '#1c3560', trim: '#ffd34f' };
export const CAST = {
  fathom: { name: 'Mrs Fathom', role: 'The Sea’s case officer for drownings', look: { bg: '#1f5a63', skin: '#b9d6c4', hair: '#5f8a80', style: 'bun', coat: '#2f4a5c', trim: '#a9d3b0', glasses: true, star: true, crab: true, wet: true } },
  betty: { name: 'Betty Boom', role: 'Shipbuilder, your old first mate and best friend', look: { bg: '#7a4a2c', skin: '#c98d68', hair: '#3a2320', style: 'long', coat: '#b5452c', trim: '#6a4630', hat: 'scarf', pencils: true, broad: true } },
  lucky: { name: 'Lucky Lundy', role: 'Ship insurance salesman', look: { bg: '#8a6a8e', skin: '#efc09a', hair: '#8a5a34', style: 'short', beard: 'moustache', coat: '#3f7d6a', trim: '#ffd34f', hat: 'top' } },
  admiral: { name: 'The Admiral', role: 'Head of the navy', look: { ...ADMIRAL, hat: 'bicorne', mask: true } },
  unmasked: { name: 'The Admiral', role: 'Head of the navy, and the other half of you', look: ADMIRAL },
  halford: { name: 'Halford', role: 'Formerly the Admiral', look: ADMIRAL },
};

const CHAPTERS = [
  {
    title: 'You appear to be dead',
    hook: 'Why would the navy arrest someone who has been dead for seven years?',
    steps: [
      { k: 'coins', n: 10, pay: 60, who: 'fathom', text: 'Fish up 10 coins', say: 'Good morning, {navn}. You drowned seven years ago. I handle the Sea’s paperwork, and yours is finally done: you may live again. Here’s a ship. The fee is 10 coins, so start fishing.' },
      { k: 'go', to: 'Rum Cove', pay: 100, who: 'fathom', text: 'Sail to Rum Cove', say: 'Remember the agreement: if you sink, the Sea takes half. The signature is yours, even if you don’t recall it. Try Rum Cove, where people remember things they ought to have forgotten.' },
      { k: 'barrels', n: 5, pay: 120, who: 'lucky', text: 'Shoot 5 barrels', say: '{navn}?! But you’re dead, I paid out the insurance! Shoot some barrels for me. Ghosts always miss.' },
      { k: 'hunt', at: 'Rum Cove', ship: { name: 'Final Notice', lv: [], soft: 1.5 }, pay: 250, who: 'lucky', text: 'Sink the enemy ship “Final Notice” at Rum Cove', say: 'Alive, then. That’ll cost me. And here comes the “Final Notice” to arrest you, so I’ll go and stand somewhere else entirely.' },
    ],
  },
  {
    title: 'Seven years and a hammer',
    hook: 'What does the torn-out page say?',
    steps: [
      { k: 'go', to: 'Anchor Isle', pay: 250, who: 'lucky', text: 'Sail to Anchor Isle', say: 'This floated up from the wreck: an arrest warrant for {navn}. It says you snore, cheat at cards and are afraid of seagulls. Only Betty on Anchor Isle would know that. Wear a helmet.', chase: { ships: ['Reminder'] } },
      { k: 'treasure', at: 'Storm Rock', pay: 150, fog: true, who: 'betty', text: 'Retrieve the hammer at the cross near Storm Rock', say: 'Seven years, {navn}. I woke up alone on a beach, and you were gone with the ship, the gold and my hammer. Find the hammer. Then we can talk.' },
      { k: 'go', to: 'Anchor Isle', pay: 200, who: 'betty', text: 'Bring the hammer to Betty on Anchor Isle', cargo: 'Retrieve the hammer where you went down' },
      {
        k: 'merchant', n: 2, pay: 300, who: 'betty', text: 'Sink 2 merchant ships carrying old logbooks to the Admiral',
        choice: {
          who: 'betty', text: 'What happened that night?', say: 'It was in the wreck of our ship? But you sailed off and left me. What happened that night, {navn}?',
          options: [{ flag: 'honest', label: '“I don’t remember a thing.”', repair: true }, { flag: 'lie', label: '“I came back to get you.”', gold: 500 }],
        },
        alt: {
          honest: { say: 'She looks at you for a long time. Then she starts repairing your ship.' },
          lie: { say: 'She is so moved that she gives you 500 gold. It’s a lie, and she will find out.' },
        },
      },
      { k: 'hunt', at: 'Wolf Skerry', ship: { name: 'Prim and Proper', lv: [2, 1, 0, 1, 0, 1] }, pay: 450, who: 'betty', text: 'Sink the enemy ship “Prim and Proper” at Wolf Skerry', say: 'Here’s our logbook, but the last page has been torn out. It’s aboard the “Prim and Proper”. The Admiral collects everything about you, and that isn’t healthy.' },
    ],
  },
  {
    title: 'The half mask',
    hook: 'The mask floats up among the wreckage. Who was wearing it?',
    steps: [
      { k: 'go', to: 'Pillar Bay', pay: 300, hunted: 2, who: 'betty', text: 'Sail to Pillar Bay', say: 'The page just says: “Take half.” Half of what, {navn}? The Admiral tore it out and is giving a speech in Pillar Bay, so we’re going there to ask.' },
      { k: 'barrels', n: 12, pay: 400, who: 'admiral', text: 'Shoot 12 barrels', say: '{navn}. You still take your turns too wide. And you hum when you’re scared, just like now. I’ve put out some barrels, since you never could leave them alone.', chase: { ships: ['Second Reminder', 'Red Tape'], who: 'admiral', say: 'The barrels were bait, and it worked.' } },
      { k: 'treasure', at: 'Smuggler’s Hole', pay: 300, haste: 300, fog: true, who: 'lucky', text: 'Retrieve the policy at the cross near Smuggler’s Hole', say: 'Curious business! The Admiral has life insurance with me, and it’s signed {navn}. In your handwriting! Fetch the policy before somebody else does.' },
      { k: 'hunt', at: 'Black Stack', ship: { name: 'Right Hand', lv: [1, 1, 0, 1, 1, 1, 0, 0, 0, 1] }, pay: 800, who: 'betty', text: 'Sink the enemy ship “Right Hand” at Black Stack', say: 'Enough riddles. The Admiral’s guard ship, the “Right Hand”, is at Black Stack. Sink it, and that mask is coming off if I have to use the hammer.' },
    ],
  },
  {
    title: 'The small print',
    hook: 'Two half people, one contract. Which of you is {navn}?',
    steps: [
      {
        k: 'go', to: 'Whalebone Isle', pay: 300, who: 'unmasked', text: 'Sail to Whalebone Isle and ask Mrs Fathom',
        choice: {
          who: 'unmasked', text: 'A truce?', say: 'Yes, it’s your face. The Sea takes half, {navn}. Did you never ask what it took the first time? I got the memory, you got the charm, and now I propose a truce.',
          options: [{ flag: 'truce', label: 'Take the hand', gold: 2000 }, { flag: 'slap', label: 'Slap it away' }],
        },
        alt: { slap: { hunted: 4 } },
      },
      { k: 'treasure', at: 'Grave Islet', pay: 300, fog: true, who: 'fathom', text: 'Retrieve the contract at the cross near Grave Islet', say: 'I’m afraid I can’t say why you signed. But our archive is the seabed, and I am now looking the other way. Bring a handkerchief, {navn}.' },
      { k: 'go', to: 'Anchor Isle', pay: 200, who: 'fathom', text: 'Bring the contract to Betty on Anchor Isle', cargo: 'Retrieve the contract where you went down', alt: { honest: { pay: 1200 } } }, // sparepengene til Betty
      {
        k: 'barrels', n: 20, pay: 500, who: 'betty', text: 'Shoot 20 barrels, the powder store for the Admiral’s flagship',
        alt: {
          honest: { say: 'I was the one who drowned. You gave the Sea half of yourself to get me back up. And I’ve been sulking about a hammer for seven years.' },
          lie: { say: 'You lied to me, {navn}. You didn’t come back, you never left. You gave half of yourself for me, you fool, and then you didn’t even remember it.' },
        },
      },
      { k: 'hunt', at: 'Skeleton Island', ship: { name: 'Left Hand', lv: [3, 2, 2, 2, 2, 2, 0, 0, 0, 1] }, pay: 1200, who: 'lucky', text: 'Sink the enemy ship “Left Hand” at Skeleton Island', say: 'Bad news: the “Left Hand” is at Skeleton Island, and it’s angrier than the right one. Good news: I have a discount on funerals. You get the regulars’ price!', alt: { truce: { chase: { ships: ['Handshake', 'Small Print'] } } } },
    ],
  },
  {
    title: 'All of you',
    steps: [
      { k: 'merchant', n: 6, pay: 1200, who: 'fathom', text: 'Sink 6 merchant ships carrying supplies to the Admiral', say: 'The Sea has spotted the error: two people on one contract. The case will be settled where it began, and for that you must bring a galleon or a clipper. The Admiral is hoarding cannonballs for the meeting, which was not on the agenda.' },
      { k: 'galleon', pay: 0, who: 'fathom', text: 'Buy a galleon or a clipper in the shipyard' },
      { k: 'go', to: 'Storm Rock', pay: 500, haste: 500, hunted: 4, who: 'betty', text: 'Sail to Storm Rock', say: 'Storm Rock, seven years to the day. Last time you went down alone for my sake, {navn}. This time you’ve got a first mate.' },
      {
        k: 'hunt', at: 'Storm Rock', ship: { name: 'Better Half', mirror: true, soft: 1.2 }, pay: 2000, who: 'unmasked', text: 'Sink the enemy ship “Better Half” at Storm Rock', say: 'I remember everything, {navn}, and remembering for two is heavy. {lines} Show me what I lost.',
        lines: {
          honest: 'You told Betty the truth, and I would never have dared.',
          lie: 'You lied to Betty, exactly as I would have done.',
          truce: 'You took my hand, and still here we are.',
          slap: 'You slapped my hand away, and it still stings.',
        },
        chase: { ships: ['Last Reminder'] },
      },
      {
        k: 'go', to: 'Anchor Isle', pay: 0, who: 'fathom', text: 'Sail to Anchor Isle',
        choice: {
          who: 'fathom', text: 'What shall we write?', say: 'There floats the Admiral on a plank, back perfectly straight. The contract has room for one name, but I can be a little short-sighted today. What shall we write, {navn}?',
          options: [{ flag: 'one', label: '“We belong together.”' }, { flag: 'two', label: '“There are two of us.”' }],
        },
        alt: { two: { to: 'Pillar Bay', pay: 3000, text: 'Sail to Pillar Bay' } },
      },
    ],
  },
];

export const STORY = CHAPTERS.flatMap((c, i) => c.steps.map((s, j) => ({ ...s, chapter: i + 1, title: c.title, hook: j === c.steps.length - 1 ? c.hook : undefined })));

// De to sluttene, og det siste ordet i begge.
export const ENDINGS = {
  one: { title: 'Whole again', who: 'betty', say: 'Betty is waiting on the dock: “Do you remember what you said when you borrowed the hammer?” For the first time, you do: “You’ll have it back tomorrow.” She laughs until she cries. You fold a map correctly on the first try.' },
  two: { title: 'Two wholes', who: 'halford', say: 'The Admiral gets a name of their own and picks “Halford”. You part as siblings, and the navy gets an unusually kind boss. Later, a message in a bottle arrives: “I’ve found a third signature on the contract. It isn’t ours.”' },
};
export const LAST_WORDS = { who: 'fathom', say: 'We still take half the gold. It’s in the small print.' };

// Mrs Fathom når man synker. Den siste kommer først når man vet hva Havet tok første gang.
export const SINKING = [
  'Welcome back, {navn}. Same form as last time.',
  'Half, please. No, the bigger half.',
  'You have now drowned often enough to earn a loyalty card.',
  'The Sea sends its regards and says you’re one of its favourites.',
  'New ship coming right up. Do try to keep it on top.',
];
export const SINKING_LATE = 'Only gold this time. I promise.';

// Pynten skuta får for hvert kapittel.
export const TROPHIES = [
  'a flag stamped DECEASED',
  'Betty’s golden hammer on the bow',
  'half a silver mask on the figurehead',
  'a stern lantern with the Seal of the Sea',
  'a mainsail in two colours',
];
const ends = CHAPTERS.map((_, i) => CHAPTERS.slice(0, i + 1).reduce((n, c) => n + c.steps.length, 0));

// Pynten som ett tall, med én bit for hver ting.
export const trophies = (story) => ends.reduce((mask, end, i) => mask | (story.i >= end ? 1 << i : 0), 0);
export const hasTrophy = (mask, i) => !!((mask >> i) & 1);

// Steget slik det ble etter valgene: `st` er stedet i historien, `pk` flaggene fra valgene, og `lost` er satt når
// lasta må hentes der skipet sank.
export function storyStep({ st, pk = [], lost }) {
  let step = STORY[st];
  if (!step) return null;
  const { choice, chapter, title } = step;
  if (choice && !choice.options.some((o) => pk.includes(o.flag))) return { chapter, title, k: 'choice', pay: 0, ...choice };
  for (const flag of pk) step = { ...step, ...step.alt?.[flag] };
  if (lost && step.cargo) return { chapter, title, k: 'treasure', pay: 0, text: step.cargo };
  if (step.lines) step = { ...step, say: step.say.replace('{lines}', pk.map((flag) => step.lines[flag]).filter(Boolean).join(' ')) };
  return step;
}

// Vasker en lagret historie. Lagringer fra den forrige historien (uten `v`) begynner på den nye fra starten.
const VERSION = 2;
export function savedStory(saved) {
  const from = saved?.v === VERSION ? saved : null;
  const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const flags = STORY.flatMap((s) => s.choice?.options.map((o) => o.flag) ?? []);
  const at = from?.lost;
  return {
    v: VERSION,
    i: Math.min(STORY.length, whole(from?.i)),
    have: whole(from?.have),
    picks: Array.isArray(from?.picks) ? flags.filter((f) => from.picks.includes(f)) : [],
    lost: Number.isFinite(at?.x) && Number.isFinite(at?.z) ? { x: at.x, z: at.z } : null,
  };
}
