// Historien «Half to the Sea»: en rød tråd gjennom bøker med kapitler. Serveren bruker `k`, `n`, `to`, `at`, `ship` og
// `pay` til å drive den framover, og klienten viser `text` i historieboksen og lar `who` si `say` når steget
// begynner. Uten `say` er steget stille, og siste replikk står ved lag.
//
// Slags steg: barrels, coins, merchant (tell opp `n`), go (seil til øya `to`), treasure (hent noe ved et kryss
// nær øya `at`, eller i kanalen med `canal`), hunt (senk skipet i `ship`, som venter ved øya `at`), galleon (skaff en
// større skute enn korvetten), posts (skyt ut `n` tollvoktere i kanalen), shadow (følg skipet i `ship` usett i `n` sekunder)
// escort (pass på skipet i `ship` fra øya `at` til øya `to`, mens skipene i `waves` angriper det bølge for bølge),
// navy (senk `n` marineskip), capture (skyt skipet i `ship` til det gir seg, og ligg inntil det i `n` sekunder), race (seil
// om kapp med skipet i `ship` fra øya `at` til øya `to`), defend (forsvar skipet i `ship` ved øya `at` mot bølgene i `waves`)
// og sink (ligg i ro i `n` sekunder ved korset nær øya `at`, og synk med vilje).
// {navn} blir spillerens navn.
//
// Nye bøker legges bakerst i BOOKS, med pynt for hvert kapittel i TROPHIES. De som er ferdige, fortsetter rett på den
// nye boka. Et steg kan byttes ut, men ikke flyttes eller fjernes: spillerne er lagret med nummeret på steget de er på.
//
// Det som kan skje underveis:
//   haste   så mye ekstra får man for å bli ferdig i tide
//   chase   skip som ligger på lur: `ships` er navnene, og `who` sier `say` når de dukker opp
//   friends vennlige skip som slår følge og skyter på fiendene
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
  voice: { name: 'The Admiral', role: 'Now a voice in your head', look: { ...ADMIRAL, bg: '#4a3a6a' } },
  hush: { name: 'Hush', role: 'The quiet half of Betty', look: { bg: '#2c4650', skin: '#d8b8a0', hair: '#4a4550', style: 'long', coat: '#3c5a78', trim: '#8fa6b0', hat: 'scarf', broad: true, note: true } },
  ebb: { name: 'Mr Ebb', role: 'The Sea’s auditor', look: { bg: '#4a1f2a', skin: '#d9c9b4', hair: '#a8a49a', style: 'combed', coat: '#2b2338', trim: '#c4283a', glasses: true, quill: true } },
  flood: { name: 'Commodore Flood', role: 'Gives everything away', look: { bg: '#c98a2e', skin: '#8a5a3c', hair: '#c4452a', style: 'long', coat: '#1f8f8a', trim: '#ffe08a', hat: 'plume', grin: true, pearls: true, broad: true } },
  nobody: { name: 'Nobody', role: 'That really is the name', look: { bg: '#4a5a6a', skin: '#d8a888', hair: '#e8e4da', style: 'short', beard: 'full', coat: '#e0a82e', trim: '#8a6420', hat: 'souwester' } },
};

const BOOK_ONE = [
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
        k: 'shadow', at: 'Sunny Cove', n: 25, ship: { name: 'Dear Diary', lv: [], look: 'm' }, pay: 300, who: 'betty', text: 'Follow the “Dear Diary”, which carries our old logbooks, without being seen',
        choice: {
          who: 'betty', text: 'What happened that night?', say: 'It was in the wreck of our ship? But you sailed off and left me. What happened that night, {navn}?',
          options: [{ flag: 'honest', label: '“I don’t remember a thing.”', repair: true }, { flag: 'lie', label: '“I came back to get you.”', gold: 500 }],
        },
        alt: {
          honest: { say: 'She looks at you for a long time. Then she repairs your ship. “The Admiral has our logbooks sent over on the ‘Dear Diary’. Follow it and we’ll see where they end up.”' },
          lie: { say: 'She is so moved that she gives you 500 gold. It’s a lie, and she will find out. “The Admiral has our logbooks sent over on the ‘Dear Diary’. Follow it and we’ll see where they end up.”' },
        },
      },
      { k: 'hunt', at: 'Wolf Skerry', ship: { name: 'Prim and Proper', lv: [2, 1, 0, 1, 0, 1] }, pay: 450, who: 'betty', text: 'Sink the enemy ship “Prim and Proper” at Wolf Skerry', say: 'It led us straight to our logbook, but the last page has been torn out. It’s aboard the “Prim and Proper”. The Admiral collects everything about you, and that isn’t healthy.' },
    ],
  },
  {
    title: 'The half mask',
    hook: 'The mask floats up among the wreckage. Who was wearing it?',
    steps: [
      { k: 'go', to: 'Pillar Bay', pay: 300, hunted: 2, who: 'betty', text: 'Sail to Pillar Bay', say: 'The page just says: “Take half.” Half of what, {navn}? The Admiral tore it out and is giving a speech in Pillar Bay, so we’re going there to ask.' },
      { k: 'barrels', n: 12, pay: 400, who: 'admiral', text: 'Shoot 12 barrels', say: '{navn}. You still take your turns too wide. And you hum when you’re scared, just like now. I’ve put out some barrels, since you never could leave them alone.', chase: { ships: ['Second Reminder', 'Red Tape'], who: 'admiral', say: 'The barrels were bait, and it worked.' } },
      { k: 'escort', at: 'Sunny Cove', to: 'Smuggler’s Hole', ship: { name: 'No Refunds', lv: [2, 0, 0, 0, 0, 0, 0, 0, 0, 1], look: 'm' }, waves: [['Fire Hazard'], ['Act of God']], pay: 600, who: 'lucky', text: 'Get Lucky Lundy and the “No Refunds” safely to Smuggler’s Hole', say: 'Curious business! The Admiral has life insurance with me, and it’s signed {navn}. In your handwriting! I’m off to fetch the policy at Smuggler’s Hole. Get me there alive, because I’m not insured.' },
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
        k: 'escort', at: 'Anchor Isle', to: 'Skeleton Island', ship: { name: 'Boom Boom', lv: [3, 0, 0, 0, 0, 0, 0, 0, 0, 1], look: 'm' }, waves: [['Damp Match'], ['Wet Blanket', 'Bucket Brigade']], pay: 700, who: 'betty', text: 'Get Betty and her powder ship “Boom Boom” safely to Skeleton Island',
        alt: {
          honest: { say: 'I was the one who drowned. You gave the Sea half of yourself to get me back up. And I’ve been sulking about a hammer for seven years. Come on, I’m sailing with a full load of powder.' },
          lie: { say: 'You lied to me, {navn}. You didn’t come back, you never left. You gave half of yourself for me, you fool, and then you didn’t even remember it. Come on, I’m sailing with a full load of powder.' },
        },
      },
      { k: 'hunt', at: 'Skeleton Island', ship: { name: 'Left Hand', lv: [3, 2, 2, 2, 2, 2, 0, 0, 0, 1] }, pay: 1200, who: 'lucky', text: 'Sink the enemy ship “Left Hand” at Skeleton Island', say: 'Bad news: the “Left Hand” is at Skeleton Island, and it’s angrier than the right one. Good news: I have a discount on funerals. You get the regulars’ price!', alt: { truce: { chase: { ships: ['Handshake', 'Small Print'] } } } },
    ],
  },
  {
    title: 'All of you',
    steps: [
      { k: 'posts', n: 3, pay: 1200, who: 'fathom', text: 'Shoot out 3 toll keepers in the Narrows', say: 'The Sea has spotted the error: two people on one contract. The case will be settled where it began, and for that you must bring a bigger ship than a corvette. The Admiral is hoarding cannonballs with the toll keepers in the Narrows, which was not on the agenda.' },
      { k: 'galleon', pay: 0, who: 'fathom', text: 'Buy a bigger ship than the corvette in the shipyard' },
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
    ends: ['one', 'two'],
  },
  {
    title: 'The third signature',
    hook: 'Betty signed on the same night as you. What did she give away?',
    steps: [
      {
        k: 'go', to: 'Lighthouse Isle', pay: 800, who: 'fathom', text: 'Take the contract to the light on Lighthouse Isle',
        say: 'There is a third signature on your contract, {navn}. The ink only shows in strong light, so take it to Lighthouse Isle.',
        alt: {
          one: { who: 'voice', say: 'It’s me, {navn}. I live in your head now, and it’s draughty. There’s a third signature on our contract. The ink only shows in strong light, so take it to Lighthouse Isle.' },
          two: { who: 'halford', say: 'Halford here. There’s a third signature on our contract, {navn}, and it isn’t ours. The ink only shows in strong light, so take it to Lighthouse Isle.' },
        },
      },
      { k: 'treasure', at: 'Foggy Point', pay: 700, fog: true, who: 'fathom', text: 'Retrieve the archive copy at the cross near Foggy Point', say: 'Somebody did sign, but salt water has eaten the name. We keep a copy of everything, {navn}. This one lies on the seabed at Foggy Point, filed under fog.' },
      {
        k: 'go', to: 'Anchor Isle', pay: 900, who: 'betty', text: 'Show the copy to Betty on Anchor Isle', cargo: 'Retrieve the copy where you went down',
        choice: {
          who: 'lucky', text: 'Will you tell Betty?', say: 'It says Betty Boom! I’d know that handwriting anywhere, she once signed my hat. But she has never said a word about it. Are you going to tell her, {navn}?',
          options: [{ flag: 'tell', label: '“She has a right to know.”', repair: true }, { flag: 'hide', label: '“Not until I know more.”', gold: 1000 }],
        },
        alt: {
          tell: { say: 'That’s my handwriting. I’d know it anywhere, it’s awful. But I don’t remember signing a thing. Bring it to Anchor Isle, {navn}, and mind the seagulls.' },
          hide: { who: 'lucky', to: 'Sugarloaf', text: 'Fetch Betty’s old letters on Sugarloaf', say: 'A secret! Here’s 1000 gold, I love secrets. Her old letters are on Sugarloaf, so you can compare the handwriting. Try not to look guilty.' },
        },
        chase: { ships: ['Paper Trail', 'Paper Cut'], who: 'ebb', say: 'Good day. Ebb, the Sea’s auditor. You are carrying a document that belongs to me.' },
      },
      { k: 'hunt', at: 'Gull Skerry', ship: { name: 'Carbon Copy', mirror: true, soft: 1.3 }, pay: 2200, who: 'ebb', text: 'Sink the enemy ship “Carbon Copy” at Gull Skerry', say: 'Nobody reads page two, {navn}. I built a career on page two. My “Carbon Copy” is waiting at Gull Skerry to collect the document. You may find it familiar.' },
    ],
  },
  {
    title: 'The quiet one',
    hook: 'Hush holds up one more note: “It was never only gold I carried.”',
    steps: [
      { k: 'shadow', at: 'Cinnamon Islet', n: 40, ship: { name: 'Hush Money', lv: [4, 0, 0, 0, 0, 0, 0, 0, 0, 2], look: 'g' }, pay: 1200, who: 'fathom', text: 'Follow the “Hush Money” without being seen', say: 'I looked it up. While you gave half of yourself to save Betty, she gave half of herself to save you. Her other half has sailed for us ever since, on the “Hush Money”. Follow it, {navn}, but stay out of sight.' },
      { k: 'go', to: 'Pearl Cove', pay: 900, who: 'hush', text: 'Bring Betty to Pearl Cove', say: '(She holds up a note.) “You follow people very loudly. Meet me at Pearl Cove. Bring the noisy one.”' },
      {
        k: 'merchant', n: 4, pay: 1200, who: 'betty', text: 'Sink 4 merchant ships carrying paper to Mr Ebb',
        alt: {
          tell: { say: 'We both drowned to save each other? {navn}, that’s the stupidest thing two people have ever done. And she got all the quiet! Ebb owns her contract, so let’s stop his paper.' },
          hide: { say: 'You KNEW? You let me sail in here and meet myself without a word of warning? We’ll talk about that later, {navn}. Ebb owns her contract, so let’s stop his paper.' },
        },
      },
      { k: 'treasure', at: 'Copper Point', pay: 900, haste: 600, who: 'hush', text: 'Retrieve the other hammer at the cross near Copper Point', say: '(A note.) “There were two hammers. I have missed mine. It is at Copper Point, and Ebb has sent somebody for it. Hurry. Don’t tell her I cried.”' },
      { k: 'hunt', at: 'Lantern Isle', ship: { name: 'Quiet Word', like: 0.75, soft: 1.1 }, pay: 2600, who: 'ebb', text: 'Sink the enemy ship “Quiet Word” at Lantern Isle', say: 'Miss Hush has stopped working and started making friends. That is not in her contract. The “Quiet Word” is at Lantern Isle, {navn}, and would like to be had with you.' },
    ],
  },
  {
    title: 'Half of what?',
    hook: 'Where do you hide ten thousand half sailors?',
    steps: [
      { k: 'go', to: 'Whalebone Isle', pay: 1000, hunted: 3, who: 'hush', text: 'Sail to Whalebone Isle and ask Mrs Fathom', say: '(A long note.) “Bottles. Thousands of them. Half a laugh in one, half a song in another. Half a sailor in each. Ask your Mrs Fathom what it is she stamps all day.”' },
      { k: 'treasure', at: 'West Narrows', canal: true, pay: 1500, who: 'fathom', text: 'Retrieve the very first contract in the Narrows', say: 'I stamp what I’m given, {navn}. But the very first contract was never copied. Somebody hid it in the Narrows, behind the reefs and the toll keepers. I’m beginning to wonder who.' },
      {
        k: 'go', to: 'Pillar Bay', pay: 1400, haste: 800, hunted: 4, who: 'fathom', text: 'Take the contract to the printer in Pillar Bay', cargo: 'Retrieve the very first contract where you went down',
        choice: {
          who: 'fathom', text: 'What do you say to her?', say: 'It says: “If you sink, the Sea takes half the gold.” Somebody crossed out “the gold”, and I stamped it without reading. Every day, for years. I’m so sorry, {navn}.',
          options: [{ flag: 'forgive', label: '“You’re reading it now.”', repair: true }, { flag: 'blame', label: '“You should have read it.”', gold: 2000 }],
        },
        alt: {
          forgive: { say: 'Thank you. From now on I read everything, even menus. There’s a printer in Pillar Bay, {navn}. Let’s give every sailor a copy.' },
          blame: { who: 'lucky', say: 'She paid you 2000 gold and hasn’t said a word since, and that’s Hush’s job. There’s a printer in Pillar Bay, {navn}. Let’s give every sailor a copy.' },
        },
        chase: { ships: ['Errata', 'Footnote'], who: 'ebb', say: 'That is only a draft, {navn}. Kindly hand it back.' },
      },
      { k: 'barrels', n: 15, pay: 1500, who: 'betty', text: 'Shoot 15 barrels of powder, a gift from the islands', say: 'Everybody has read it, {navn}, and they’re furious. They’ve rolled their powder into the sea for us. Shoot the barrels open and I’ll fish it up. Yes, I know how that sounds.' },
      { k: 'hunt', at: 'Crab Island', ship: { name: 'Red Ink', like: 0.85 }, pay: 3000, who: 'ebb', text: 'Sink the enemy ship “Red Ink” at Crab Island', say: 'The Sea only ever wanted gold. I wanted people, and for years nobody noticed. You have cost me my good name, {navn}. The “Red Ink” at Crab Island will settle the account.' },
    ],
  },
  {
    title: 'Paid in full',
    steps: [
      { k: 'treasure', at: 'Thunder Crown', pay: 1200, fog: true, who: 'hush', text: 'Retrieve the key at the cross near Thunder Crown', say: '(A note, written in a hurry.) “The bottles are under Thunder Crown. I carried them there. Find the key at the cross, and I will carry them out again.”' },
      { k: 'escort', at: 'Whalebone Isle', to: 'Merrow Land', ship: { name: 'Hush Money', lv: [4, 0, 0, 0, 0, 0, 0, 0, 0, 2], look: 'g' }, waves: [['Late Fee'], ['Surcharge', 'Interest']], pay: 3000, who: 'betty', text: 'Get Hush and the “Hush Money” safely from Whalebone Isle to Merrow Land', say: 'She’s got every bottle on board, {navn}, and she won’t fire a single cannon because it’s noisy. So we’ll do the shooting. Stay close to her, all the way to Merrow Land.' },
      {
        k: 'go', to: 'Thunder Crown', pay: 1500, haste: 1000, hunted: 4, who: 'fathom', text: 'Sail to Thunder Crown', say: 'Mr Ebb is at Thunder Crown, packing. Hurry, {navn}.',
        alt: {
          one: { who: 'voice', say: 'Ebb is at Thunder Crown, packing. My old navy still takes orders from him, and I can’t shout at it from in here. It will hunt us all the way, {navn}. Take your turns too wide, for once.' },
          two: { who: 'halford', hunted: 0, say: 'Ebb is at Thunder Crown, packing. I’ve told my navy to look the other way, {navn}, and it’s getting quite good at it. Hurry.' },
        },
      },
      {
        k: 'hunt', at: 'Thunder Crown', n: 6, ship: { name: 'The Bottom Line', like: 0.9, soft: 1.1, forms: [3, 0, 4, 1, 5, 2] }, pay: 6000, who: 'ebb', text: 'Sink “The Bottom Line” at Thunder Crown, all six of it', say: 'I took the best half of six great captains, {navn}, and built one ship. Sink it, and the next half takes the wheel. {lines}',
        lines: {
          tell: 'You told Betty everything, which is terrible business.',
          hide: 'You kept secrets from Betty, so you’d have done well in my office.',
          forgive: 'You even forgave Fathom.',
          blame: 'You even made Fathom cry.',
        },
      },
      {
        k: 'go', to: 'Merrow Land', pay: 2000, who: 'hush', text: 'Sail to Merrow Land and open the bottles',
        choice: {
          who: 'fathom', text: 'What about the bottles?', say: 'Mr Ebb is rowing away in a very small boat. I have read his contract, {navn}, and he owes himself nothing. That leaves ten thousand bottles, and most of them are humming. What shall we do?',
          options: [{ flag: 'all', label: '“Give every half back.”' }, { flag: 'keep', label: '“All but one. That’s mine.”', gold: 10000 }],
        },
        alt: {
          all: { say: '(A note.) “Come and listen.”' },
          keep: { who: 'fathom', to: 'Anchor Isle', pay: 0, text: 'Take your bottle home to Anchor Isle', say: 'One bottle, and 10,000 gold you found beside it. I’ll write it down properly, {navn}. Somebody is going to wonder where their whistling went.' },
        },
      },
    ],
    ends: ['all', 'keep'],
  },
];

const BOOK_TWO = [
  {
    title: 'A very small boat',
    hook: 'What frightens a man like Mr Ebb?',
    steps: [
      { k: 'go', to: 'Bone Orchard', pay: 1500, who: 'fathom', text: 'Sail east to Bone Orchard, in The Other Half', say: 'When you sink, {navn}, the Sea takes half your gold and sends it east. I have asked for a receipt every year, and never had one. Let’s find out where it goes. Start at Bone Orchard.' },
      { k: 'treasure', at: 'Bone Orchard', pay: 1500, fog: true, who: 'betty', text: 'Find what is drifting at the cross near Bone Orchard', say: 'There’s something out there in the fog. It’s too small for a ship and too tidy for driftwood. Take us closer, {navn}, and I’ll get the hammer.' },
      {
        k: 'go', to: 'Widow’s Tooth', pay: 2000, who: 'betty', text: 'Take Mr Ebb to Widow’s Tooth',
        choice: {
          who: 'ebb', text: 'What do you do with Mr Ebb?', say: 'Good day, {navn}. Yes, it’s me, and yes, this is a very small boat. Somebody here is looking for me, and I would like to stand behind you when she arrives. May I?',
          options: [{ flag: 'aboard', label: '“Get in. Touch nothing.”', gold: 2500 }, { flag: 'tow', label: '“You can have a rope.”', repair: true }],
        },
        alt: {
          aboard: { say: 'He paid 2500 gold for his ticket, put our rum in alphabetical order and went to bed at eight. I don’t trust him, {navn}. He wants to go to Widow’s Tooth.' },
          tow: { say: 'He’s sitting back there under an umbrella, nodding at the waves. I patched up the ship while he looked for a comfortable position. Widow’s Tooth, {navn}, and take your turns nice and wide.' },
        },
        chase: { ships: ['Warm Welcome'] },
      },
      { k: 'hunt', at: 'Widow’s Tooth', ship: { name: 'Welcome Committee', like: 0.7, soft: 1.1 }, pay: 3500, who: 'ebb', text: 'Sink the enemy ship “Welcome Committee” at Widow’s Tooth', say: 'That is the “Welcome Committee”. It greets everybody who comes to this sea, {navn}, and then it counts how many are left.' },
    ],
  },
  {
    title: 'Free ships',
    hook: 'Who can afford to give ships away?',
    steps: [
      { k: 'go', to: 'Iron Harbour', pay: 1500, who: 'lucky', text: 'Sail to Iron Harbour', say: '{navn}! Commodore Flood is giving away ships in Iron Harbour. Free ones! I’ve signed for two. And it’s all above board, the contract is written in gold letters.' },
      { k: 'coins', n: 15, pay: 1500, who: 'flood', text: 'Fish up 15 coins, a gift from Commodore Flood', say: 'So you’re {navn}! I’m Commodore Flood. The Sea takes half when you sink? Half? Darling, think bigger. I’ve thrown some coins in the water for you, so help yourself.' },
      { k: 'treasure', at: 'Ember Cay', pay: 1500, who: 'hush', text: 'Retrieve one of Flood’s contracts at the cross near Ember Cay', say: '(She holds up a note.) “Lucky signed without reading. One contract fell overboard near Ember Cay. I think we should read it for him.”' },
      { k: 'go', to: 'Ledger Rock', pay: 2000, who: 'fathom', text: 'Bring the contract to Mrs Fathom on Ledger Rock', cargo: 'Retrieve Flood’s contract where you went down', say: 'You found one? Then hold it up to the lamp, {navn}, and read me page one. “If you sink, the Sea takes everything.” The gold, the ship and the sailor. Bring it to me on Ledger Rock.', chase: { ships: ['Gift Wrap', 'Ribbon'], who: 'flood', say: 'That one’s used, darling. Give it back and I’ll find you a fresh one!' } },
      { k: 'hunt', at: 'Ledger Rock', ship: { name: 'Free Gift', like: 0.75, soft: 1.1 }, pay: 4000, who: 'flood', text: 'Sink the enemy ship “Free Gift” at Ledger Rock', say: 'You don’t want a ship? But everybody wants a ship! Then the “Free Gift” will just have to come to you, {navn}. No, no, don’t thank me.' },
    ],
  },
  {
    title: 'Your contribution',
    hook: 'One person can stop every contract. Who signed the first one?',
    steps: [
      { k: 'shadow', at: 'Saltgrave', n: 45, ship: { name: 'Loose Change', lv: [6, 0, 0, 0, 0, 0, 0, 0, 0, 2], look: 'g' }, pay: 2500, who: 'fathom', text: 'Follow the “Loose Change” without being seen', say: 'Here it comes: the Sea’s half of all the gold, aboard the “Loose Change”. It crosses the border near Saltgrave. Follow it, {navn}, and don’t let them see you.' },
      { k: 'capture', at: 'Ember Cay', n: 4, ship: { name: 'Petty Cash', like: 0.6, soft: 1.1 }, pay: 3000, who: 'ebb', text: 'Make the “Petty Cash” surrender at Ember Cay, then lie alongside it', say: 'It all goes to Flood. The accounts are aboard the “Petty Cash”, and I would very much like to see them. Please don’t sink it, {navn}. Fire until it surrenders, then lie alongside while I read.' },
      { k: 'go', to: 'Twice-Drowned Isle', pay: 2000, haste: 1000, hunted: 4, who: 'ebb', text: 'Take the accounts to Twice-Drowned Isle', say: 'Your name is on every page, {navn}. You sink, the Sea takes half, and Flood spends it on warships. You have been paying for the navy that hunts you. I must say, it is rather elegant. And here it comes.' },
      { k: 'merchant', n: 4, pay: 3000, who: 'betty', text: 'Sink 4 merchant ships carrying Flood’s presents', say: 'So every time I fished you out of the water, we’d bought them another cannon? Right. Those merchant ships are full of her presents, {navn}, and I want a refund.' },
      { k: 'hunt', at: 'Twice-Drowned Isle', ship: { name: 'Your Contribution', like: 0.8, soft: 1 }, pay: 4500, who: 'flood', text: 'Sink the enemy ship “Your Contribution” at Twice-Drowned Isle', say: 'You’ve seen the accounts! Then you know we’re partners, {navn}. I named this one after you: the “Your Contribution”. Hasn’t your money been well spent?' },
    ],
  },
  {
    title: 'Nobody knows',
    hook: 'Nobody has met Mr Ebb before. Where?',
    steps: [
      { k: 'go', to: 'Last Candle', pay: 2000, fog: true, who: 'ebb', text: 'Ask for the first signature on Last Candle', say: 'If the first contract is cancelled, they all are. But only the one who signed it can do that. I have always taken the signature for a clerical error, {navn}, because it says “Nobody”. Let us ask on Last Candle.' },
      { k: 'barrels', n: 15, pay: 2500, who: 'lucky', text: 'Shoot 15 barrels and look for letters', say: 'I’ve asked the whole island! Who signed it? Nobody. Who lives out here? Nobody. Who sends them letters in barrels? Nobody! These people are hopeless, {navn}. Shoot some barrels open and have a look.' },
      { k: 'race', at: 'Old Nobody', to: 'Compass End', ship: { name: 'Second Wind', lv: [0, 0, 0, 2, 0, 0, 0, 0, 0, 5], look: 'p' }, pay: 3500, who: 'betty', text: 'Find the “Second Wind” at Old Nobody, then beat it to Compass End', say: 'Lucky, you turnip, it’s a NAME! Somebody is called Nobody, and the letters come from Compass End. Flood has read them too. Her “Second Wind” is at Old Nobody and sets off when it sees us. Get there first, {navn}.' },
      {
        k: 'hunt', at: 'Compass End', ship: { name: 'Second Wind', like: 0.8, soft: 1, forms: [5] }, pay: 5000, who: 'nobody', text: 'Sink the enemy ship “Second Wind” at Compass End', say: 'Good evening. I’m Nobody. {lines} We can talk about that contract, {navn}, once the “Second Wind” has stopped shooting at my kitchen.',
        lines: { all: 'My whistle came back to me the other day, so I’m in a good mood.', keep: 'That bottle of yours, the one that whistles at night? That’s my whistle.' },
      },
    ],
  },
  {
    title: 'High and low',
    steps: [
      { k: 'go', to: 'Half Moon Key', pay: 2000, who: 'nobody', text: 'Take Mr Ebb to Half Moon Key', say: 'Mr Ebb and Commodore Flood were one person once, {navn}. The name was Tide, and Tide knew when to give and when to take. Now one can only take and the other can only give. They lived on Half Moon Key. Take him home.' },
      { k: 'treasure', at: 'Half Moon Key', pay: 2500, fog: true, who: 'ebb', text: 'Retrieve the clock hand at the cross near Half Moon Key', say: 'I had forgotten this house. There is a clock on the wall that shows high water and low water, but one of the hands is gone. I believe I threw it in the sea, {navn}. I believe I was upset.' },
      { k: 'hunt', at: 'Gallows Bay', ship: { name: 'High Water', like: 0.85, soft: 0.95 }, pay: 5500, who: 'flood', text: 'Sink the enemy ship “High Water” at Gallows Bay', say: 'Your friend Lucky sank this morning, darling, and he’d signed twice, so now I own him twice. He’s in Gallows Bay. The “High Water” will show you in, {navn}.' },
      {
        k: 'go', to: 'Compass End', pay: 0, who: 'ebb', text: 'Bring Lucky to Compass End',
        choice: {
          who: 'flood', text: 'Trade Mr Ebb for Lucky?', say: 'Let’s not quarrel! I have something of yours, and you have something of mine. Give me my little man, {navn}, and you can have Lucky back, moustache and all.',
          options: [{ flag: 'swap', label: '“Take him.”', gold: 5000 }, { flag: 'refuse', label: '“Nobody gets traded.”' }],
        },
        alt: {
          swap: { say: 'It is a fair price, {navn}. I would have done the same, and I find I don’t like that at all. Do give my pen to Mrs Fathom.' },
          refuse: { to: 'Gallows Bay', pay: 3000, hunted: 4, text: 'Sail into Gallows Bay and get Lucky out', say: 'You kept me. That is not good business, {navn}. Please don’t tell anyone I said thank you. Now, about Lucky: the guards change at noon, and they are always late.' },
        },
      },
    ],
    ends: ['swap', 'refuse'],
  },
  {
    title: 'The best shipyard in the world',
    hook: 'What is Betty building?',
    steps: [
      {
        k: 'go', to: 'Iron Harbour', pay: 2500, who: 'betty', text: 'Sail Betty to Iron Harbour',
        choice: {
          who: 'betty', text: 'What do you tell Betty?', say: 'Flood has offered me a shipyard, {navn}. The best in the world, with cranes, forty carpenters and a chair that spins. I know what she’s like. But I’ve been patching holes for years, and I’d love to build something whole.',
          options: [{ flag: 'stay', label: '“Please don’t go.”', gold: 2000 }, { flag: 'let', label: '“You should build it.”', repair: true }],
        },
        alt: {
          stay: { say: 'You’ve never said please before. Here, take what’s left of my hammer money, because I’m going anyway. Sail me to Iron Harbour, {navn}, and don’t wave, or I’ll cry on the carpenters.' },
          let: { say: 'And here I’d prepared a whole argument. I’ve fixed everything that leaks, so you’ll manage for a week. Sail me to Iron Harbour, {navn}, before I change my mind.' },
        },
      },
      { k: 'go', to: 'Saltgrave', pay: 2500, haste: 1500, who: 'hush', text: 'Sail to Saltgrave', say: '(A note.) “It is very quiet without her. I thought I would enjoy that.” (Another note.) “The sailors who won’t sign are hiding on Saltgrave. Flood knows. Hurry.”' },
      {
        k: 'defend', at: 'Saltgrave', ship: { name: 'Open House', lv: [8, 0, 0, 0, 0, 0, 0, 0, 0, 2], look: 'm' }, waves: [['Peer Review'], ['Everyone Else', 'Next Door'], ['Limited Offer', 'Last Chance']], pay: 5000, who: 'fathom', text: 'Defend the “Open House” at Saltgrave', say: 'The “Open House” is full of sailors who said no, and there isn’t a cannon on board. Flood’s ships are on their way, {navn}. Keep them off her.',
        alt: {
          one: { who: 'voice', say: 'Four hundred sailors aboard the “Open House”, and not a single cannon. I’d have had words with them, if I still had a mouth. Keep Flood’s ships off her, {navn}. I’ll be quiet while you aim.' },
          two: { who: 'halford', say: 'Half my navy has taken her free ships, {navn}, and the other half is asking me why it can’t have one. You’ll have to hold Saltgrave without us. Keep her ships off the “Open House”.' },
        },
      },
      { k: 'hunt', at: 'Saltgrave', ship: { name: 'Peer Pressure', like: 0.85, soft: 0.9 }, pay: 6000, who: 'flood', text: 'Sink the enemy ship “Peer Pressure” at Saltgrave', say: 'But everybody else has signed, {navn}! Isn’t it lonely, being the only one who hasn’t? I’m sending the “Peer Pressure” to keep you company.' },
    ],
  },
  {
    title: 'One bolt missing',
    hook: 'Mrs Fathom knows the way to the Sea’s office. You won’t like it.',
    steps: [
      { k: 'treasure', at: 'Iron Harbour', pay: 2500, fog: true, who: 'hush', text: 'Retrieve Betty’s bottle at the cross near Iron Harbour', say: '(A note.) “Betty has thrown a bottle over the harbour wall. She writes the way she talks, so it sank at once. It is at the cross near Iron Harbour.”' },
      { k: 'go', to: 'Iron Harbour', pay: 2500, haste: 1500, hunted: 4, who: 'betty', text: 'Bring Hush to Iron Harbour', say: '(A very long letter.) “It’s the finest ship I’ve ever built, {navn}, and now I know what it’s for. It’s for you. They lock the gate at night, so send the quiet one, nobody ever hears her coming. PS: I’ve left out one bolt.”' },
      { k: 'escort', at: 'Iron Harbour', to: 'Twice-Drowned Isle', ship: { name: 'Spinning Chair', lv: [8, 0, 0, 0, 0, 0, 0, 0, 0, 2], look: 'm' }, waves: [['Night Shift'], ['Overtime', 'Foreman']], pay: 5500, who: 'hush', text: 'Get Betty and the “Spinning Chair” safely to Twice-Drowned Isle', say: '(The gate is locked. She puts down her notes, takes a deep breath and shouts.) “BETTY! COME HOME!” (Every dog in Iron Harbour starts to bark, and something large comes crashing through the gate.)' },
      { k: 'hunt', at: 'Twice-Drowned Isle', ship: { name: 'Betty’s Best', like: 1, soft: 1.2, forms: [2] }, pay: 6500, who: 'betty', text: 'Sink the enemy ship “Betty’s Best” at Twice-Drowned Isle', say: 'She shouted! Did you hear that, {navn}? I heard it through two walls! Oh. And there’s my ship. Isn’t she beautiful? Sink her. There’s one bolt missing, so she can’t take as much as she thinks.' },
    ],
  },
  {
    title: 'Going down',
    hook: 'The chair is empty. Who gets there first?',
    steps: [
      { k: 'go', to: 'Compass End', pay: 2500, who: 'fathom', text: 'Fetch Nobody at Compass End', say: 'Contracts are cancelled at the top desk in the Sea’s office. I have worked there for years, {navn}, and I’ve never met the one who sits at it. We’ll need Nobody with us. Fetch him at Compass End.' },
      { k: 'sink', at: 'Last Candle', n: 5, pay: 3000, who: 'fathom', text: 'Lie still at the cross near Last Candle and let the water in', say: 'The office is at the bottom, so I need you to sink, {navn}. Yes, on purpose. Take in your sails at the cross near Last Candle and let the water in. I’ll waive the fee.' },
      { k: 'treasure', at: 'Old Nobody', pay: 3000, fog: true, who: 'nobody', text: 'Retrieve the big stamp at the cross near Old Nobody', say: 'Now you’ve seen it, {navn}: an empty desk and a dusty chair. Who runs the Sea? Nobody. I got tired one day and went home, and after that no one told the tide when to turn. I threw the stamp in the water near Old Nobody.' },
      { k: 'hunt', at: 'Old Nobody', ship: { name: 'Deep Trouble', like: 0.9, soft: 0.8 }, pay: 7000, who: 'flood', text: 'Sink the enemy ship “Deep Trouble” at Old Nobody', say: 'An empty chair? At the very top? Oh, darling, why didn’t you say so? I’ll go and sit down at once. The “Deep Trouble” will keep you busy in the meantime.' },
    ],
  },
  {
    title: 'The turn of the tide',
    steps: [
      { k: 'go', to: 'Saltgrave', pay: 3000, who: 'lucky', text: 'Take the stamp to Saltgrave', say: 'CANCELLED! Look at that, {navn}, both my contracts, stamped by Nobody himself! I’ve never felt so uninsured. They’re queueing for it on Saltgrave, so let’s get the stamp over there.', chase: { ships: ['Fine Print', 'Terms Apply'], who: 'flood', say: 'Cancelled? You can’t cancel a present, darling. That’s just rude!' } },
      {
        k: 'navy', n: 3, pay: 5000, who: 'fathom', text: 'Sink 3 of the navy’s ships in The Other Half', say: 'The way to Gallows Bay is full of warships, {navn}, and you paid for every one of them. I think you may have three back.',
        alt: {
          one: { who: 'voice', say: 'I know those captains, {navn}. I trained half of them, and they were dreadful. The way to Gallows Bay is full of warships, so let’s make some room.' },
          two: { who: 'halford', say: 'My navy came back, {navn}! The free ships leaked. It’s clearing the north side, so you take the south. Three warships should open the way to Gallows Bay.' },
        },
      },
      {
        k: 'go', to: 'Gallows Bay', pay: 4000, haste: 2500, hunted: 4, who: 'ebb', text: 'Sail to Gallows Bay', say: 'Flood is in Gallows Bay, {navn}, and she means to sail down to that chair tonight.',
        alt: {
          swap: { say: '(A letter in very neat handwriting.) “She gave me an office and a cushion, {navn}, and I have counted her ships for you. There are too many. She sails for the chair tonight, so I have left the chain across Gallows Bay unlocked. Hurry.”' },
          refuse: { say: 'I have done the sum, {navn}, and we can’t win. Betty says that’s the wrong sum, and that we are leaving in five minutes. I find I have already packed. Flood is in Gallows Bay.' },
        },
      },
      {
        k: 'hunt', at: 'Gallows Bay', ship: { name: 'All In', like: 1, soft: 0.6 }, friends: [{ name: 'Boom Boom', look: 'm' }, { name: 'No Refunds', look: 'm' }, { name: 'Hush Money', look: 'g' }], chase: { ships: ['Second Helping', 'One for the Road'] }, pay: 12000, who: 'flood', text: 'Sink the enemy ship “All In” at Gallows Bay', say: 'You came! And you brought everybody! I’ve brought everything I own, {navn}, I never could do things by halves. {lines} Shall we?',
        lines: {
          swap: 'Even my little man is smiling, and he left the gate open, the rascal.',
          refuse: 'Is that my little man at your side? He’s got some colour in his cheeks!',
        },
      },
      {
        k: 'go', to: 'Half Moon Key', pay: 8000, who: 'ebb', text: 'Sail to Half Moon Key and mend the clock',
        choice: {
          who: 'nobody', text: 'Who gets the chair?', say: 'There she sits on a barrel, laughing, and Mr Ebb is holding out his hand to her. I didn’t know he could do that. So, {navn}: the chair is free. They can share it, or you can sit down yourself. I’m not going back.',
          options: [{ flag: 'share', label: '“Let them share it.”' }, { flag: 'desk', label: '“I’ll sit down.”', gold: 25000 }],
        },
        alt: {
          share: { say: 'Six hours for her and six for me, {navn}. I have drawn up a contract for it. It is one page long, everybody has read it, and Flood has drawn a fish in the margin. Now, that clock on Half Moon Key.' },
          desk: { who: 'fathom', to: 'Old Nobody', pay: 0, text: 'Sail to Old Nobody and collect your papers', say: 'So you’re my new director, {navn}. The pay is 25,000 gold, in advance, and the chair squeaks. Your papers are on Old Nobody. There are quite a few of them.' },
        },
      },
    ],
    ends: ['share', 'desk'],
  },
];

// `lastWords` er det siste som blir sagt i boka.
const BOOKS = [
  { chapters: BOOK_ONE, lastWords: { who: 'fathom', say: 'We still take half the gold when you sink. But now it says so on page one. And your papers are in order, so the sea to the east is open. We call it The Other Half. The ships are bigger there, and so is the navy.' } },
  { chapters: BOOK_TWO, lastWords: { who: 'nobody', say: 'I’m going home, {navn}. The kettle’s on, and there’s a kitchen wall to mend. If anybody asks who helped you save the Sea, tell them the truth: Nobody did.' } },
];
const CHAPTERS = BOOKS.flatMap(({ chapters, lastWords }, b) => chapters.map((c, i) => ({ ...c, book: b + 1, chapter: i + 1, lastWords: i === chapters.length - 1 ? lastWords : undefined })));

// Alle stegene etter hverandre. Det siste i hvert kapittel har `prize`, nummeret på pynten i TROPHIES.
export const STORY = CHAPTERS.flatMap(({ steps, book, chapter, title, hook, ends, lastWords }, i) =>
  steps.map((s, j) => ({ ...s, book, chapter, title, ...(j === steps.length - 1 && { prize: i, hook, ends, lastWords }) })),
);

// Sluttene, midtveis og sist i boka: én for hvert svar på valget i kapitlets siste steg.
export const ENDINGS = {
  one: { title: 'Whole again', who: 'betty', say: 'Betty is waiting on the dock: “Do you remember what you said when you borrowed the hammer?” For the first time, you do: “You’ll have it back tomorrow.” She laughs until she cries. You fold a map correctly on the first try. And you remember one more thing: there was a third signature.' },
  two: { title: 'Two wholes', who: 'halford', say: 'The Admiral gets a name of their own and picks “Halford”. You part as siblings, and the navy gets an unusually kind boss. Later, a message in a bottle arrives: “I’ve found a third signature on the contract. It isn’t ours.”' },
  all: { title: 'Paid in full', who: 'hush', say: 'Ten thousand bottles open at once, and every island starts to sing. Betty and Hush decide to stay two, since it’s nice to have somebody to talk at. Hush starts writing a note, then puts it down and says it out loud: “Thank you.”' },
  keep: { title: 'Half a whistle', who: 'betty', say: 'The islands sing, all but one old sailor who can’t find the tune. You have 10,000 gold and a bottle that whistles at night. Betty looks at it, then at you. “We’ll give it back tomorrow, won’t we?” You both know how that goes.' },
  swap: { title: 'A fair price', who: 'lucky', say: 'Lucky is home, and he hasn’t told a joke all day. In Gallows Bay, Flood has given Mr Ebb an office with a view. He counts and she gives, and by Friday her navy is twice the size. “She’s asked for me too,” says Betty. “She wants a shipbuilder.”' },
  refuse: { title: 'Bad business', who: 'lucky', say: 'Lucky walks out of Gallows Bay on his own. He has sold life insurance to all eleven guards, and they were too moved to stop him. Mr Ebb makes tea for everybody and forgets to charge for it. Then a letter in gold ink arrives. It’s for Betty.' },
  share: { title: 'In and out', who: 'flood', say: 'The clock on Half Moon Key has two hands again, and the sea goes out and comes back in, right on time. Ebb and Flood share a house and argue about the curtains. Lucky sells tide tables, and they’re even correct. Betty and Hush are building a ship together. You can hear only one of them.' },
  desk: { title: 'Management', who: 'betty', say: 'You run the Sea now. Every morning there is a queue of wet people at your desk, and they all want a stamp. One day Betty comes by with coffee and finds the window open and the chair still spinning. “Who’s in charge here?” asks the queue. Betty drinks both coffees. “Nobody,” she says.' },
};

// Mrs Fathom når man synker. Den siste kommer først når man vet hva Havet tok første gang.
export const SINKING = [
  'Welcome back, {navn}. Same form as last time.',
  'Half, please. No, the bigger half.',
  'You have now drowned often enough to earn a loyalty card.',
  'The Sea sends its regards and says you’re one of its favourites.',
  'New ship coming right up. Do try to keep it on top.',
];
export const SINKING_LATE = 'Only gold this time. I promise.';
// Når man synker med vilje.
export const SINKING_FREE = 'Mind the step, {navn}. The office is down the hall on the left. No charge.';

// Pynten skuta får for hvert kapittel.
export const TROPHIES = [
  'a flag stamped DECEASED',
  'Betty’s golden hammer on the bow',
  'half a silver mask on the figurehead',
  'a stern lantern with the Seal of the Sea',
  'a mainsail in two colours',
  'the lighthouse lamp at the top of the mast',
  'Hush’s silver hammer on the bow',
  'glowing bottles along the rail',
  'a flag that says PAID IN FULL',
  'a very small boat in tow',
  'a gold sign that says FREE',
  'a receipt nailed to the mast',
  'a compass that points the wrong way',
  'a tide clock on the stern',
  'the lanterns from Saltgrave',
  'one golden bolt on the bow',
  'shells and seaweed along the hull',
  'a flag with the moon on it',
];
const ends = CHAPTERS.map((_, i) => CHAPTERS.slice(0, i + 1).reduce((n, c) => n + c.steps.length, 0));

// Pynten som ett tall, med én bit for hver ting.
export const trophies = (story) => ends.reduce((mask, end, i) => mask | (story.i >= end ? 1 << i : 0), 0);
export const hasTrophy = (mask, i) => !!((mask >> i) & 1);
// Det andre havet er åpent for den som har pynten fra siste kapittel i bok én.
export const seaOpen = (mask) => hasTrophy(mask, BOOK_ONE.length - 1);

// Steget slik det ble etter valgene: `st` er stedet i historien, `pk` flaggene fra valgene, og `lost` er satt når
// lasta må hentes der skipet sank.
export function storyStep({ st, pk = [], lost }) {
  let step = STORY[st];
  if (!step) return null;
  const { choice, book, chapter, title } = step;
  if (choice && !choice.options.some((o) => pk.includes(o.flag))) return { book, chapter, title, k: 'choice', pay: 0, ...choice };
  for (const flag of pk) step = { ...step, ...step.alt?.[flag] };
  if (lost && step.cargo) return { book, chapter, title, k: 'treasure', pay: 0, text: step.cargo };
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
