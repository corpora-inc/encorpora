// The gardens, in the order they open. Each has one thing the others do not.
// A field is SIZE by SIZE; a cell is a number along the rows from the top left.

export const SIZE = 11
export const CELLS = SIZE * SIZE
const at = (x: number, y: number) => y * SIZE + x

export type Garden = {
  readonly id: string
  readonly name: string
  /** Runs, in any garden, before it opens; and dumplings eaten, which any child who steers has by then. */
  readonly opens: number
  readonly eats: number
  /** Going off an edge comes in at the other side; `false`: the edge is a wall. */
  readonly wraps: boolean
  readonly stones: readonly number[]
  /** A second dumpling that hops. */
  readonly hops?: true
  /** Another wyrm, who hurts nobody and leaves buns. */
  readonly friend?: true
  readonly dark?: true
  /** In at one, out at the other. */
  readonly whirls?: readonly [number, number]
  /** Dumplings drift to the right. */
  readonly drifts?: true
}

const four = (x: number, y: number) => [at(x, y), at(SIZE - 1 - x, y), at(x, SIZE - 1 - y), at(SIZE - 1 - x, SIZE - 1 - y)]
export const GARDENS: readonly Garden[] = [
  { id: "broth", name: "Broth Garden", opens: 0, eats: 0, wraps: true, stones: [] },
  { id: "stones", name: "Stepping Stones", opens: 2, eats: 14, wraps: true, stones: [...four(2, 2), at(5, 5)] },
  { id: "hop", name: "Hopping Pot", opens: 5, eats: 35, wraps: true, stones: [], hops: true },
  { id: "friend", name: "Two in a Bowl", opens: 9, eats: 63, wraps: true, stones: four(3, 3), friend: true },
  { id: "moon", name: "Moonlit Broth", opens: 14, eats: 98, wraps: true, stones: [], dark: true },
  { id: "whirl", name: "Whirl Ponds", opens: 21, eats: 147, wraps: true, stones: [at(8, 2), at(2, 8)], whirls: [at(2, 2), at(8, 8)] },
  { id: "drift", name: "Slow River", opens: 30, eats: 210, wraps: true, stones: four(4, 4), drifts: true },
  { id: "wall", name: "Garden Wall", opens: 42, eats: 294, wraps: false, stones: [], hops: true },
]
/** Runs before the peppers can be chosen: with them one bump ends the run. */
export const PEPPER_AT = 8
