// What the bird says and does. Short, dry, kind; about the garden, never
// about the child. Each list is dealt by a deck that remembers.

export type Gesture = "hop" | "flap" | "tilt" | "nod" | "spin" | "bow" | "preen" | "stretch" | "peek" | "wiggle"

export const LINES = {
  /** One group finished, every square of it right. */
  bloom: [
    "Another flower for the lattice.",
    "That line is singing now.",
    "Listen to that one.",
    "A new note!",
    "The vine liked that.",
    "Snug as a nest.",
    "All present in there.",
    "That one clicked shut.",
    "Every one in its place.",
    "The bees have noticed.",
    "I can use that note.",
    "And that makes a tune.",
    "There goes a bud.",
    "Tidy as a feather.",
    "The song got longer.",
    "Mm. That one hums.",
  ],
  /** Two or more at once. */
  double: [
    "Two at a stroke!",
    "Double bloom!",
    "That was a chord.",
    "One number, two flowers!",
    "The whole hedge turned to look.",
    "I felt that in my feathers.",
    "Two birds, no stone at all.",
    "That opened both ways.",
    "Flowers on both sides!",
    "I need another beak for that.",
    "One seed, two stalks.",
    "The bees do not know where to look.",
  ],
  /** All of a number are in, each in its own square. */
  number: [
    "That is all the {d}s.",
    "No more {d}s to find.",
    "The {d}s are all home.",
    "{d} has a full set.",
    "Goodbye, {d}. Well placed.",
    "Every {d} has a bed.",
    "The last {d} is tucked in.",
    "That was the last {d}.",
    "The {d}s are having a party.",
    "All the {d}s are planted.",
    "The {d}s can rest now.",
    "Not one {d} left in the shed.",
  ],
  /** Back at a puzzle left open. */
  back: [
    "I kept your place.",
    "Right where we left it.",
    "The vine waited.",
    "Nothing has moved. I checked.",
    "I sat on it to keep it warm.",
    "The buds held on.",
    "I only peeked at one square.",
    "Here is our lattice again.",
    "The snail kept watch.",
    "I hummed the first bit all night.",
    "The gate was open. In we go.",
    "The dew has dried. Ready.",
  ],
  /** A long quiet. */
  quiet: [
    "No hurry. I like it here.",
    "Hm. That corner looks busy.",
    "A cloud went by.",
    "I am counting too.",
    "The snail says hello.",
    "Good thinking weather.",
    "I will hum while we look.",
    "Somewhere a square is ready.",
    "I once lost a worm in here.",
    "Quiet is when the buds grow.",
    "Try a full row. Or a full box.",
    "The bulb has an idea, if you want one.",
  ],
  /** Two of a number meet. */
  clash: [
    "Two of those can see each other.",
    "Those two are twins.",
    "One of that pair wants to move.",
    "Oh, there are two in one line.",
    "Twins! They want their own beds.",
    "Those two are waving at each other.",
    "Two the same. Which one stays?",
    "Hm, I see double.",
    "One of those is a visitor.",
    "Those two both want that spot.",
    "A pair! One can sit elsewhere.",
    "They match. They would rather not.",
  ],
  /** Full, and not yet right. */
  nearly: [
    "All full. One or two want to swap.",
    "So close. Something is in the wrong bed.",
    "Every bed is full. A couple are mixed up.",
    "Full! A few have changed places.",
    "Nearly a song. One note is off.",
    "Two of them got turned about.",
    "Something here wants to trade beds.",
    "The big song is one swap away.",
    "Full to the gate. Now to sort it.",
    "One of these is a cuckoo.",
    "A bud or two are in odd beds.",
    "I can nearly sing it. Nearly.",
  ],
  /** Nearly there. */
  last: [
    "Just a few buds left.",
    "I am warming up for the big song.",
    "The gate is almost green.",
    "I can see the end of the vine.",
    "Nearly the whole tune.",
    "A few more and I fly.",
    "The butterflies are gathering.",
    "My wings are itching.",
    "The last beds are the sweetest.",
    "Shh. The hedge is holding its breath.",
    "One small corner to go.",
    "I have saved my best note.",
  ],
  /** Won: on the card, when the bird has landed. */
  won: ["The whole garden sang.", "In full bloom!", "Every bed is planted.", "What a tune that made.", "That is one fine lattice.", "The hedges are clapping.", "Sung to the last note.", "Not one bud left over.", "The bees want an encore.", "Green from gate to gate.", "I flew all the way round!", "Even the snail looked up."],
  /** The host's last call. The bird names no time: the host shows it. */
  soon: ["I will keep your place.", "This one will wait for you.", "I will mind the garden.", "Stop anywhere. I remember it all.", "Every square is safe with me.", "I will hold this branch.", "The vine never forgets.", "Leave it open. I will sit on it.", "Nothing will move. I promise.", "It will all be here.", "I will hum it until you are back.", "The buds will wait."],
  /** The bird planted a few before the start. */
  planted: ["I planted a few to start us off.", "A few are in already.", "I got up early and planted some.", "Some beds are done. The rest are ours.", "I could not wait. I began.", "A little head start.", "I found these in my nest.", "The first few are from me.", "I dug a bit before you came.", "Some seeds jumped in early.", "I warmed up the corners.", "These ones planted themselves. Nearly."],
} as const

/** Starting. The first times on a pattern its rule is said, and light runs along the lines that count. */
export const RULE: Readonly<Record<string, readonly string[]>> = {
  plain: ["Each row, column and box wants one of each.", "One of each in every row, column and box."],
  cross: ["The two diagonals want one of each, too.", "Mind the diagonals. They count here."],
  patch: ["Odd boxes here. Follow the colours.", "Each patch wants one of each."],
  panes: ["Four windows here want one of each, too.", "Mind the windows. They count here."],
}
export const START: readonly string[] = [
  "A fresh bed to plant.",
  "New lattice, new tune.",
  "The buds are listening.",
  "I do not know this song yet.",
  "Fresh earth. I can smell it.",
  "What will this one sing?",
  "Mind the snail. Off we go.",
  "I swept the paths.",
  "The vine is stretching.",
  "A tune is hiding in here.",
  "Pick any corner.",
  "The gate is open.",
  "I have a good feeling about this one.",
  "The bees are up early.",
]

export const GESTURES: readonly Gesture[] = ["hop", "flap", "tilt", "nod", "spin", "bow", "wiggle", "stretch"]
export const IDLES: readonly Gesture[] = ["tilt", "preen", "stretch", "peek", "nod", "tilt", "preen", "wiggle"]
