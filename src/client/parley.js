// Det skipsterminalen svarer når noen skriver til den. Bare tekst, så det kan testes uten nettleser.
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Skrives når terminalen åpnes første gang.
export const BOOT = [
  'BILGE-OS 1.7, property of whoever holds the ship',
  'Scraping barnacles off the disk ... done',
  'Counting rum ... 3 barrels, 1 suspiciously light',
  'Waking the parrot ... regretted',
  "Ready. Type help if ye're lost, captain.",
];

// Mumles når terminalen står åpen uten at noen skriver.
export const IDLE = [
  '... creak ...',
  '... something is chewing on the cables ...',
  '... the parrot is reading over yer shoulder ...',
  '... drip ... drip ... probably fine ...',
  "... a crab has logged in as root ...",
  '... the ship hums a tune it should not know ...',
];

// Første treff vinner, så de smale mønstrene står først.
const REPLIES = [
  [/^(help|man|\?+)\b|^\?+$/, ["Commands: ahoy, look, whoami, sing, joke, map, rum, clear, exit. The rest ye'll have to guess.", "Help? Out here? Try ahoy, look, whoami, sing, joke, map, rum, clear or exit."]],
  [/^(ls|dir|look)\b/, ['rum.txt   regrets.log   map_FINAL_v7.jpg   parrot.exe (running)   cannon.zip', 'bilge/   booty/ (empty)   mutiny_plans.doc (locked by: the crew)']],
  [/^cd\b/, ["Ye can't change directory at sea. Use the wheel.", 'Now in: /sea/more_sea/even_more_sea']],
  [/^pwd\b|where am i/, ['/world/sea/middle/of/nowhere', 'Somewhere wet. The map is in the corner, captain.']],
  [/^(cat|open|less|more|vi|vim|nano)\b/, ['The page is soaked. All I can read is "never trust Tuesdays".', "Nobody has ever left that program alive. I'm not opening it."]],
  [/^sudo\b/, ['Ye be captain, not admiral. Request denied.', 'The parrot must approve that. The parrot says no.']],
  [/^(rm|del|format|kill|shutdown|reboot)\b/, ['Delete that? It is holding the ship together!', 'Arr, the last one who typed that is now a figurehead.']],
  [/^(ping|curl|wget|ssh|telnet)\b/, ['Message in a bottle sent. Expect a reply in 4 to 40 years.', '64 bytes from kraken: time=NOW']],
  [/whoami|who am i/, ['{name}. Drowned once, back by popular paperwork.', "Ye be {name}, captain of this fine heap. Don't ye remember?"]],
  [/who are (you|ye)|your name/, ['I be the ship. Well, the part of her that answers back.', 'BILGE-OS. I was a toaster once. The sea changes a machine.']],
  [/cheat|hack|code|password|secret/, ["Secret words, is it? The parrot knows them. The parrot isn't talking.", "Psst. Not so loud, {name}. The navy reads these logs."]],
  [/gold|coin|money|rich|booty|loot/, ['Gold, ye say? Fish it up like the rest of us, {name}.', 'I checked the hold. Two moths and an IOU.', 'Ask the merchants. Loudly. With cannons.']],
  [/treasure|map|chest/, ['X marks the spot. I ate the X. Sorry.', "The map says 'here be treasure'. It says that everywhere."]],
  [/rum|grog|drink|beer/, ['Pouring rum ... error: rum already poured.', 'One for ye, two for the bilge. That be the law.']],
  [/parrot|polly/, ['SQUAWK! Pieces of eight bits! Pieces of eight bits!', 'The parrot asks for a raise. Again.']],
  [/kraken|monster|shark|whale/, ["Don't type its name! ... Great. Now it's typing.", 'Big? Aye. Friendly? It said so while eating the last ship.']],
  [/navy|police|wanted|star/, ["Navy? Never heard of 'em. Also, act natural.", 'If they ask, we be a very angry fishing boat.']],
  [/fire|cannon|shoot|attack/, ["BOOM! ... that was just me saying it. Use Q and E, captain.", 'The gunner fired a stern look. Zero damage.']],
  [/wind|sail|fast|speed/, ['Never straight into the wind, {name}. Forty-five degrees and a brave face.', 'More sail? She be holding on with string and optimism.']],
  [/sing|song|shanty|music/, ['Yo ho, yo ho, the disk is full, the hull is not, so grab a bucket and pull!', "Ohhh, the captain steered us into land, and called it 'close inspection'!"]],
  [/joke|funny/, ['Why do pirates never finish the alphabet? They get lost at C.', "What's a pirate's favourite key? Ye'd think R, but it be Esc."]],
  [/thank|cheers/, ['Think nothing of it. I already billed ye.', "Aw. Now the bilge pump is crying."]],
  [/sorry|please/, ['Manners! On a pirate ship! Who raised ye?', "Say it again, slower. I'm recording."]],
  [/stupid|idiot|dumb|hate|shut up/, ['I control the pumps, {name}. Choose yer next words with care.', 'Noted in the log. In ink.']],
  [/^(hi|hello|hey|hei|ahoy|yo|arr+|good (morning|evening|day))\b/, ['Ahoy, {name}! Mind the wet keys.', 'Arrr! State yer business, or at least yer favourite rum.']],
  [/^(yes|aye|ok|okay|ja)\b/, ['Aye aye! ... What did we just agree to?', 'Bold. I like it.']],
  [/^(no|nay|nei)\b/, ['Mutiny! Oh wait, ye be the captain. Carry on.', 'Fine. I never liked that idea either.']],
  [/\?$/, ['Ask me again at low tide.', 'The answer be 42 knots. No idea why.', 'Good question. The crew voted: "arr".']],
];
const LOST = [
  '"{line}"? The parrot laughed so hard it fell off the perch.',
  "I typed that into the sea. The sea said no.",
  'Command walked the plank: {line}',
  "Arr, that be no word I know, and I know most of the bad ones.",
  'Tried it. The bilge is now one inch deeper.',
  "Not on this ship, {name}. Maybe on a worse one.",
  'Sent it to the first mate. He is pretending to be asleep.',
  '{line}: no such command, treasure or excuse.',
  'Something moved below deck. Type it again, I dare ye.',
];

let last = '';
// Svaret på en linje. Det samme svaret kommer aldri to ganger på rad.
export function parley(line, name) {
  const said = line.trim().toLowerCase();
  const list = REPLIES.find(([pattern]) => pattern.test(said))?.[1] || LOST;
  last = pick(list.filter((o) => o !== last));
  return last.replace('{name}', () => name).replace('{line}', () => line.trim());
}
