// What the toads say. Short, kind, and only what is so. Nothing here has to
// be read: the toad's face and the pads say it too.

export const WORDS = {
  start: ["Ready when you are.", "Nice evening for it.", "I like your flower.", "Three in a row, was it?", "I had a fly for lunch.", "The water is warm.", "Let us see, then.", "Hello again, hello.", "Mind the splash.", "I washed my snails.", "Plop away.", "A good pond, this."],
  startSinks: ["Three each. The oldest sinks.", "Mind: the old ones go under.", "We keep three each here."],
  startFour: ["Four in a row here.", "Four, on this pond.", "A big one. Four in a row!", "It takes four here.", "Count with me: four.", "Lots of room. Four!"],
  blocked: ["Oh! You saw that.", "You spotted it!", "That was my pad.", "Bother. Good eyes.", "You were too awake.", "I wanted that pad.", "Well stopped.", "Hmm! Not there, then.", "You were looking!", "My row! Good eyes.", "And I was so near.", "You read my face."],
  again: ["The dragonfly! Go again.", "Two hops for you.", "Off it goes. Your turn still.", "Lucky wings! Again.", "One more for you.", "Again, again!"],
  mineAgain: ["Dragonfly! I go again.", "Two hops for me.", "Wings! Me again.", "I get one more."],
  won: ["You did it! I am clapping.", "What a row!", "That was a good one.", "You beat me fair.", "I did not stop that.", "Splendid. Splash!", "Your row, your pond.", "My snails are cheering.", "Croak! You won.", "I shall think about that.", "All in a row, too.", "Show me that again!"],
  lost: ["My row this time.", "Another? I am not tired.", "That one was mine.", "I got there first.", "Good game. Again?", "My snails lined up.", "Watch my eyes next time.", "A row for the toad.", "That was fun.", "I like playing you.", "Phew. That was thinking.", "One for me."],
  /** Only when it is: a sinking pond never fills. */
  /** Only when it is: a sinking game stopped because it would go on for ever. */
  long: ["We could go on all night!", "Round and round. Shared!", "My legs are asleep. Shared!"],
  full: ["A full pond.", "Not a pad left.", "No room, no row!"],
  shared: ["Nobody's! We share it.", "Well, well. A draw.", "Shared, like a puddle.", "Even as two eyes.", "Neither of us, then.", "A tie. Shall we go on?", "Neither of us blinked.", "You here, me there.", "All square. All round, too."],
} as const satisfies Record<string, readonly string[]>
export type Moment = keyof typeof WORDS

/** What each toad says besides, in its own voice, by the order of the ponds. */
export const VOICES: readonly { readonly start: readonly string[]; readonly won: readonly string[]; readonly lost: readonly string[] }[] = [
  { start: ["Mmf? Oh. Hello.", "Is it morning? No?"], won: ["Was I asleep?", "Yawn. Well played."], lost: ["Did I win? In my sleep?", "I dreamed that one."] },
  { start: ["Go go go go!", "Is it here yet? The dragonfly?"], won: ["Zip! You were fast.", "Wheee, you got me!"], lost: ["Zoom! Mine!", "Hop hop hop, hooray!"] },
  { start: ["Blub. Where you go, I go.", "Blub blub."], won: ["Glub. I am sunk.", "Bubbles for you. Blub!"], lost: ["Blub! I floated.", "Up came my row. Glub."] },
  { start: ["I will take the middle.", "Plenty of room for us."], won: ["I shall lie down now.", "I felt that one wobble."], lost: ["I spread out a bit.", "Wide is good."] },
  { start: ["I have sat here a long time.", "No rush. Moss is slow."], won: ["In all my years! Well done.", "The moss is impressed."], lost: ["Slow and mossy wins it.", "I waited for that."] },
  { start: ["Ha! I see a row already.", "Mind my prickles."], won: ["Ouch! Right on the thistle.", "Prickly good, you are."], lost: ["Prickle, prickle, four!", "I went straight for it."] },
  { start: ["I do like a corner.", "Count the ponds. All nine!"], won: ["A penny for that trick.", "You have paid me back."], lost: ["Heads, I win.", "That is one for my purse."] },
  { start: ["Look, a new board again.", "The moon is in the water."], won: ["You shine tonight.", "The moon saw that."], lost: ["Moonlight helps me.", "I glow a little."] },
]
/** Said once, the first time at each pond, after its picture. */
export const HELLO: readonly string[] = [
  "I am Dollop. Three in a row!",
  "Skitter! Catch the dragonfly!",
  "I am Glub. We keep three each.",
  "Wallow. Three in a row, more room.",
  "Old Moss. Four in a row, on mine.",
  "Thistle! Four, round the reeds.",
  "Ninepence. Your pad picks my pond.",
  "Moonwart. A new board each game.",
]
/** On the cards and pages. */
export const CARDS = {
  basket: "Open the basket",
  /** After a problem missed. It is so: another comes in a few games. */
  shut: "The basket floats on",
  another: "Another will come by.",
  noLook: "A big splash!",
  trick: "learned a trick. Tap it!",
  moth: "Silver moth",
  half: "Half a firefly",
  lesson: "Play",
  end: "The toads wave",
} as const

export const TITLES = {
  won: ["You won!", "Your row!", "Hop hooray!", "Lovely!", "In a row!", "Got it!", "Splash!", "Yes!", "What a hop!", "Well hopped!", "Ta-da!", "Blooming!"],
  lost: ["Toad's row", "Toad got it", "Plop!", "The toad this time", "Snails in a row"],
  shared: ["Shared!", "Side by side", "A tie!", "Even!", "You both held on", "Nobody's row"],
} as const
