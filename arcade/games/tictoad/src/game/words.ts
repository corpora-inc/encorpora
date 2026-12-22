// What the toads say. Short, kind, and only what is so. Nothing here has to
// be read: the toad's face and the pads say it too.

export const WORDS = {
  start: ["Ready when you are.", "Nice evening for it.", "I like your flower.", "Three in a row, was it?", "I had a fly for lunch.", "The water is warm.", "Let us see, then.", "Hello again, hello.", "Mind the splash.", "I washed my snails.", "Plop away.", "A good pond, this."],
  startFour: ["Four in a row here.", "Four, on this pond.", "A big one. Four in a row!", "It takes four here.", "Count with me: four.", "Lots of room. Four!"],
  blocked: ["Oh! You saw that.", "I wanted that pad.", "Well stopped.", "Hmm! Not there, then.", "You were looking!", "My row! Good eyes.", "And I was so near.", "You read my face."],
  again: ["The dragonfly! Go again.", "Two hops for you.", "Off it goes. Your turn still.", "Lucky wings! Again.", "One more for you.", "Again, again!"],
  mineAgain: ["Dragonfly! I go again.", "Two hops for me.", "Wings! Me again.", "I get one more."],
  won: ["You did it! I am clapping.", "What a row!", "That was a good one.", "You beat me fair.", "I did not stop that.", "Splendid. Splash!", "Your row, your pond.", "My snails are cheering.", "Croak! You won.", "I shall think about that.", "All in a row, too.", "Show me that again!"],
  lost: ["My row this time.", "Another? I am not tired.", "That one was mine.", "I got there first.", "Good game. Again?", "My snails lined up.", "Watch my eyes next time.", "A row for the toad.", "That was fun.", "I like playing you.", "Phew. That was thinking.", "One for me."],
  /** Only when it is: a sinking pond never fills. */
  full: ["A full pond.", "Not a pad left.", "No room, no row!"],
  shared: ["Nobody's! We share it.", "Well, well. A draw.", "We are both good at this.", "Shared, like a puddle.", "Even as two eyes.", "Neither of us, then.", "A tie. Shall we go on?", "Neither of us blinked.", "You here, me there.", "All square. All round, too."],
} as const satisfies Record<string, readonly string[]>
export type Moment = keyof typeof WORDS

/** Said once, the first time at each pond, while the pads show it. */
export const HELLO: readonly string[] = [
  "I am Dollop. Three in a row!",
  "Land on the dragonfly: go again.",
  "Wider! Still three in a row.",
  "Only three each. The oldest sinks.",
  "Four in a row, on mine.",
  "Four, round the reeds.",
  "Your pad picks my pond.",
  "New every night. Watch!",
]

export const TITLES = {
  won: ["You won!", "Your row!", "Hop hooray!", "Lovely!", "In a row!", "Got it!", "Splash!", "Yes!", "What a hop!", "Well hopped!", "Ta-da!", "Blooming!"],
  lost: ["Toad's row", "Toad got it", "Plop!", "The toad this time", "Snails in a row"],
  shared: ["Shared!", "Side by side", "A tie!", "Even!", "You both held on", "Nobody's row"],
} as const
