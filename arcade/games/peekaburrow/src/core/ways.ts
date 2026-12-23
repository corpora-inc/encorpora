// How a family goes home: over the hill to the neighbor's, one of many ways.
// Five are there from the start; the others come as more and more families
// have moved in, each told on the card the first time.

/** How it moves: a low arc, twice over, head over heels, a wave first; under something, on something, or along the ground on it. */
export type Path = "hop" | "skip" | "tumble" | "wave" | "hang" | "ride" | "roll"
export type Way = {
  /** Families moved in before it comes: every one the child has ever matched. */
  readonly at: number
  readonly path: Path
  /** What they go by, out of the attic, the pantry or the garden. */
  readonly prop: string | null
  /** After "Home". */
  readonly name: string
}
export const WAYS: readonly Way[] = [
  { at: 0, path: "hop", prop: null, name: "with a hop" },
  { at: 0, path: "skip", prop: null, name: "in two hops" },
  { at: 0, path: "tumble", prop: null, name: "head over heels" },
  { at: 0, path: "hop", prop: "case", name: "with a suitcase" },
  { at: 0, path: "wave", prop: null, name: "with a wave" },
  { at: 120, path: "hang", prop: "umbrella", name: "by umbrella" },
  { at: 420, path: "roll", prop: "pumpkin", name: "on a pumpkin" },
  { at: 850, path: "hang", prop: "balloon", name: "by balloon" },
  { at: 1400, path: "roll", prop: "wheelbarrow", name: "by wheelbarrow" },
  { at: 2000, path: "hang", prop: "kite", name: "by kite" },
  { at: 2600, path: "roll", prop: "cheese", name: "on a whole cheese" },
  { at: 3150, path: "ride", prop: "book", name: "on a flying book" },
  { at: 3650, path: "roll", prop: "drum", name: "on a drum" },
  { at: 4100, path: "ride", prop: "star", name: "on a star" },
  { at: 4550, path: "roll", prop: "boat", name: "in a small boat" },
  { at: 5000, path: "ride", prop: "teapot", name: "in a teapot" },
  { at: 5450, path: "roll", prop: "top", name: "on a spinning top" },
  { at: 5900, path: "ride", prop: "rocket", name: "by rocket" },
  { at: 6400, path: "hang", prop: "bell", name: "on a ringing bell" },
  { at: 7000, path: "ride", prop: "pie", name: "on a warm pie" },
  { at: 7700, path: "ride", prop: "crown", name: "in a crown" },
]
/** Those a child has, by families moved in. */
export const waysFor = (pairs: number): readonly Way[] => WAYS.filter((w) => w.at <= pairs)
/** The one that comes with this very family, if one does. */
export const newWay = (pairs: number): Way | null => WAYS.find((w) => w.at === pairs && pairs > 0) ?? null
