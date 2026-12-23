// What the bird says and does. Short, dry, kind; about the garden, never
// about the child. Each list is dealt by a deck that remembers.

export type Gesture = "hop" | "flap" | "tilt" | "nod" | "spin" | "bow" | "preen" | "stretch" | "peek" | "wiggle"

export const LINES = {
  /** One group finished, every square of it right. */
  bloom: [
    "Another flower for the lattice.",
    "That bed is singing now.",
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
  /** Two at once: two, and not three. */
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
  /** A number meets one other of its kind. */
  clash: [
    "Two of those can see each other.",
    "Those two are twins.",
    "One of that pair wants to move.",
    "Oh, those two are the same.",
    "Twins! They want their own beds.",
    "Those two are waving at each other.",
    "Two the same. Which one stays?",
    "Hm, I see double.",
    "One of those is a visitor.",
    "Those two both want that spot.",
    "A pair! One can sit elsewhere.",
    "They match. They would rather not.",
  ],
  /** A number meets two or more of its kind. */
  crowd: [
    "There is a crowd of those.",
    "Three alike! They want more room.",
    "Those ones have all come to one party.",
    "That number has too many neighbours.",
    "They are bumping elbows.",
    "A whole flock of the same.",
    "That one can see twins on two sides.",
    "Lots of the same, looking at each other.",
    "That spot is popular with that one.",
    "They cannot all stay so close.",
    "Same, same and same.",
    "That one has company already.",
  ],
  /** Three groups or more at once. */
  many: [
    "Flowers everywhere at once!",
    "One number opened all that!",
    "The hedge fell over backwards.",
    "That was a whole choir.",
    "I ran out of beak!",
    "Three and more! I lost count.",
    "The bees need a map.",
    "That square held up half the garden.",
    "Bloom, bloom, bloom!",
    "One little number did that.",
    "I had to sit down.",
    "What a bouquet!",
  ],
  /** Full, and exactly one is wrong. */
  oneOff: [
    "All full. One of them wants another bed.",
    "So close. One is in the wrong bed.",
    "Nearly a song. One note is off.",
    "The big song is one square away.",
    "One of these is a cuckoo.",
    "One bud is in an odd bed.",
    "I can nearly sing it. One note is odd.",
    "Full to the gate. One is out of place.",
    "Just one of them is lost.",
    "One of these slipped in by the back gate.",
    "All but one are home.",
    "One sour note. The rest is lovely.",
  ],
  /** Full, and two or three of a good many are wrong. */
  fewOff: [
    "All full. A couple want to move.",
    "Every bed is full. A few are mixed up.",
    "Full! A few are in odd beds.",
    "A few notes are off. The rest is a tune.",
    "A couple of these want to trade beds.",
    "Nearly a song. A few notes are odd.",
    "Most of this is lovely. A few are lost.",
    "A bud or two are in odd beds.",
    "Full to the gate. Now to sort a few.",
    "Some of these got turned about.",
    "I can sing most of it.",
    "A few of these came to the wrong party.",
  ],
  /** Full, and a good many are wrong. True, light, and nothing said of how near it is. */
  manyOff: [
    "Every bed is full. Shall we sort them?",
    "Full to the gate! Now the sorting.",
    "All planted. Some digging to do.",
    "What a jumble! I like a jumble.",
    "The beds are full and rather mixed.",
    "A good shuffle is wanted here.",
    "Full! Now we find who goes where.",
    "They all came in at once, didn't they?",
    "A full house. Let us find them seats.",
    "I can hum it, but it is not the tune yet.",
    "Lots to move about. I have all day.",
    "The bulb can help us sort these.",
  ],
  /** Three squares or fewer left, and nothing wrong. */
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
    "A little more to go.",
    "I have saved my best note.",
  ],
  /** The bulb has shown why: over to the child. The bird never puts it in. */
  yours: [
    "Your turn. Pop it in.",
    "I found the bed. You plant it.",
    "The key is yours.",
    "Go on, you do this one.",
    "I cannot reach the keys. You can.",
    "There it is. In it goes.",
    "My wings are full. You do it.",
    "That square is waiting for you.",
    "You plant, I sing.",
    "See it? Put it there.",
    "I will hold the ladder.",
    "Ready when you are.",
  ],
  /** Won, and the bird found most of it. */
  together: [
    "We did that one together.",
    "Two gardeners, one bed.",
    "I liked doing that with you.",
    "Four hands. Well, two and two wings.",
    "You planted, I pointed.",
    "That was a duet.",
    "We make a good pair.",
    "I showed, you grew.",
    "Same time, next lattice?",
    "I sang, you dug.",
    "Between us, all of it.",
    "Good company, that.",
  ],
  /** The egg sleeps on. */
  asleep: [
    "Still asleep. Next time!",
    "It rolled over. Another day.",
    "Shh. It is dreaming.",
    "Not yet. It is warm in there.",
    "One eye opened. Then it shut.",
    "It wants a longer nap.",
    "I heard a yawn. That is all.",
    "Snug as anything. Let it sleep.",
    "It knocked back. Soon!",
    "It is still getting its feathers on.",
    "It likes it in there for now.",
    "We will sing to it again.",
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
  plain: ["Each row, column and box wants one of each.", "One of each in every row, column and box.", "No twins in a row, a column or a box.", "Every row, column and box is a full set.", "A row, a column, a box: one of each.", "Each kind once in every row, column and box."],
  cross: ["The two diagonals want one of each, too.", "Mind the diagonals. They count here.", "Corner to corner counts here as well.", "No twins on the two long slopes, either.", "The big cross wants one of each.", "Look along the slopes, too."],
  patch: ["Odd boxes here. Follow the shapes.", "Each patch wants one of each.", "The beds are odd shapes today. One of each.", "Every crooked bed is a full set.", "No boxes. Patches! One of each in them.", "Follow the thick lines. One of each inside."],
  panes: ["Four windows here want one of each, too.", "Mind the windows. They count here.", "The four windows are full sets as well.", "No twins inside a window, either.", "Look through the windows, too. One of each.", "Each window wants one of each."],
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

/** The commonest hints, several ways each: where to look, and why. {d} is the number, {w} the row, column, box. */
export const HINTS: Readonly<Record<string, { readonly look: readonly string[]; readonly why: readonly string[] }>> = {
  last: {
    look: ["This {w} is nearly full.", "One gap in this {w}.", "This {w} wants just one more.", "Look here. One bed is empty.", "Who is missing from this {w}?"],
    why: ["Only {d} is missing.", "All here but {d}.", "Count them. No {d} yet.", "Everyone came but {d}.", "{d} makes it a full set."],
  },
  place: {
    look: ["Where can {d} go in this {w}?", "This {w} has no {d} yet.", "Find a bed for {d} in this {w}.", "Hunt for {d} here.", "{d} wants a place in this {w}."],
    why: ["These block every other square.", "These keep the other squares shut.", "They can see all the rest. One is left.", "Every other square has met one.", "Strike those out. One is free."],
  },
  alone: {
    look: ["Where can {d} go in this {w}?", "This {w} has no {d} yet.", "Find a bed for {d} in this {w}.", "Hunt for {d} here.", "{d} wants a place in this {w}."],
    why: ["The other squares are taken.", "Only one square is open to it.", "There is just one bed left for it.", "Nowhere else is free.", "One door is open. That one."],
  },
  only: {
    look: ["Only one number fits in here.", "This square has just one answer.", "Look all round this square.", "What can still go in here?", "This one is nearly choosing itself."],
    why: ["All the others are taken. It is {d}.", "It can see all of them but {d}.", "Every other one is next door. So {d}.", "Cross off what it sees. {d} is left.", "Nobody else can. Only {d}."],
  },
  noted: {
    look: ["Only one number fits in here.", "This square has just one answer.", "Look at the notes for this square.", "What can still go in here?", "This one is nearly choosing itself."],
    why: ["The notes leave only {d}.", "We ruled out the rest. {d} is left.", "{d} is the last one it can be.", "Nothing else is left for it. {d}.", "Remember the notes. So {d}."],
  },
  slip: {
    look: ["Something in this {w} wants another look.", "Have another look at this {w}.", "I am not sure about this {w}.", "One here made me tilt my head.", "Peek at this {w} again."],
    why: ["{d} belongs somewhere else.", "This {d} is in another's bed.", "Not {d}. Not here.", "{d} took a wrong turn.", "{d} has a bed, but not this one."],
  },
  twins: {
    look: ["Something in this {w} wants another look.", "Have another look at this {w}.", "I see double in this {w}.", "Two here look alike.", "Peek at this {w} again."],
    why: ["There are two {d} here.", "Two of {d}. One must move.", "{d} and {d}. One too many.", "They are both {d}.", "{d} is in here twice."],
  },
  slips: {
    look: ["Something in this {w} wants another look.", "Have another look at this {w}.", "I am not sure about this {w}.", "One here made me tilt my head.", "Peek at this {w} again."],
    why: ["These have lost their places. Out they come.", "These want other beds. Up they come.", "Let us lift these and look again.", "These took a wrong turn together.", "These are all in odd beds."],
  },
}
