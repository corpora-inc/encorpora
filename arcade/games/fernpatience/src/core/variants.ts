// The patiences: one set of rules with a few switches. All are traditional.
// `family` says how cards stack, `cols` and `cells` what is on the table,
// `draw` how many the stock turns at once, and `suits` which mark each of the
// deck's four thirteens wears (one mark for all in Cobweb).

export type VariantId = "classic" | "three" | "cobweb" | "windfall" | "burrows" | "tangle"
export type Family = "klondike" | "spider" | "yukon" | "freecell"

export type Variant = {
  readonly id: VariantId
  readonly name: string
  /** The traditional name, for whoever wants to look it up. */
  readonly known: string
  readonly line: string
  readonly family: Family
  readonly cols: number
  readonly cells: number
  readonly draw: 0 | 1 | 3
  readonly suits: readonly [number, number, number, number]
}

const ALL = [0, 1, 2, 3] as const

export const VARIANTS: readonly Variant[] = [
  { id: "classic", name: "Fern Path", known: "Klondike, one at a time", line: "Turn one card at a time.", family: "klondike", cols: 7, cells: 0, draw: 1, suits: ALL },
  { id: "three", name: "Three Leaves", known: "Klondike, three at a time", line: "Turn three, play the top one.", family: "klondike", cols: 7, cells: 0, draw: 3, suits: ALL },
  { id: "cobweb", name: "Cobweb", known: "Spiderette, one suit", line: "Spin whole runs, king to ace.", family: "spider", cols: 7, cells: 0, draw: 0, suits: [1, 1, 1, 1] },
  { id: "windfall", name: "Windfall", known: "Yukon", line: "No stock. Lift any open card, and all on it.", family: "yukon", cols: 7, cells: 0, draw: 0, suits: ALL },
  { id: "burrows", name: "Burrows", known: "FreeCell", line: "All open. Four burrows hold a card each.", family: "freecell", cols: 8, cells: 4, draw: 0, suits: ALL },
  { id: "tangle", name: "Tangle", known: "Spiderette, two suits", line: "Cobweb with two suits. Runs keep to one.", family: "spider", cols: 7, cells: 0, draw: 0, suits: [1, 0, 1, 0] },
]

export const variant = (id: VariantId): Variant => VARIANTS.find((v) => v.id === id) as Variant
export const isVariantId = (id: unknown): id is VariantId => VARIANTS.some((v) => v.id === id)
