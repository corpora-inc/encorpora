// What the bird says and does. Short, dry, kind; about the garden, never
// about the child. Each list is dealt by a deck that remembers.

export type Gesture = "hop" | "flap" | "tilt" | "nod" | "spin" | "bow" | "preen" | "stretch" | "peek" | "wiggle"

export const LINES = {
  /** One group finished. */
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
  double: ["Two at a stroke!", "Double bloom!", "That was a chord.", "One number, two flowers!", "The whole hedge turned to look.", "I felt that in my feathers.", "Two birds, no stone at all.", "That opened both ways."],
  /** All of a number are in. */
  number: ["That is all the {d}s.", "No more {d}s to find.", "The {d}s are all home.", "{d} has a full set.", "Goodbye, {d}. Well placed."],
  /** Back at a puzzle left open. */
  back: ["I kept your place.", "Right where we left it.", "The vine waited.", "Nothing has moved. I checked."],
  /** A long quiet. */
  quiet: ["No hurry. I like it here.", "Hm. That corner looks busy.", "A cloud went by.", "I am counting too.", "The snail says hello.", "Good thinking weather.", "I will hum while we look.", "Somewhere a square is ready."],
  /** Two of a number meet. */
  clash: ["Two of those can see each other.", "Those two are twins.", "One of that pair wants to move.", "Oh, there are two in one line."],
  /** Full, and not yet right. */
  nearly: ["All full. One or two want to swap.", "So close. Something is in the wrong bed."],
  /** Nearly there. */
  last: ["Just a few buds left.", "I am warming up for the big song.", "The gate is almost green."],
  /** Won. */
  won: ["The whole garden sang.", "In full bloom!", "Every bed is planted.", "What a tune that made.", "That is one fine lattice.", "The hedges are clapping.", "Sung to the last note.", "Not one bud left over.", "The bees want an encore.", "Green from gate to gate."],
} as const

export const START: Readonly<Record<string, readonly string[]>> = {
  plain: ["Each row, column and box wants one of each.", "A fresh bed to plant.", "New lattice, new tune.", "The buds are listening."],
  cross: ["The two diagonals want one of each, too.", "Mind the diagonals. They count here."],
  patch: ["The boxes went for a wander. Follow the colours.", "Each patch wants one of each."],
  panes: ["Four windows here want one of each, too.", "Mind the windows. They count here."],
}

export const GESTURES: readonly Gesture[] = ["hop", "flap", "tilt", "nod", "spin", "bow", "wiggle", "stretch"]
export const IDLES: readonly Gesture[] = ["tilt", "preen", "stretch", "peek", "nod", "tilt", "preen", "wiggle"]
