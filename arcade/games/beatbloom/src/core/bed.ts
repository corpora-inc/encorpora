// A bed of flowers is a tune: a row of columns in time, and in each column the
// rows that are planted, a bit for each. Row 0 is the lowest note. Nothing
// here knows of sound or of a screen.

/** Notes a bed is tall, drums it has, and the most columns any bed is long. */
export const ROWS = 5
export const DRUMS = 3
export const COLS = 8

/** Rows planted in each column. Always `COLS` long: a shorter bed leaves the end of it unheard, and nothing is lost by moving a tune there and back. */
export type Tune = readonly number[]

export type BedId = "meadow" | "bronze" | "monsoon" | "lanterns" | "cave"
export type BedInfo = {
  readonly id: BedId
  readonly name: string
  readonly cols: number
  /** The columns a beat begins on. */
  readonly beats: readonly number[]
  readonly dancer: string
}
/** In the order of the scores in parts/music/scores/beatbloom.ts: a test holds the two together. */
export const BEDS: readonly BedInfo[] = [
  { id: "meadow", name: "Meadow", cols: 8, beats: [0, 2, 4, 6], dancer: "Dot" },
  { id: "bronze", name: "Bronze", cols: 8, beats: [0, 4], dancer: "Clonk" },
  { id: "monsoon", name: "Monsoon", cols: 7, beats: [0, 3, 5], dancer: "Stilt" },
  { id: "lanterns", name: "Lanterns", cols: 8, beats: [0, 2, 4, 6], dancer: "Zig" },
  { id: "cave", name: "Echo Cave", cols: 6, beats: [0, 3], dancer: "Oom" },
]
export const bedOf = (i: number): BedInfo => BEDS[i] ?? (BEDS[0] as BedInfo)

export type Kind = "tune" | "drums"
export const rowsOf = (kind: Kind): number => (kind === "tune" ? ROWS : DRUMS)

/** One child's tune, with everything about how it is played. */
export type Pot = {
  readonly id: number
  bed: number
  tune: number[]
  drums: number[]
  /** Which of the bed's three instruments. */
  seed: number
  /** 0 and 1 are the bed's two grounds, 2 is none: only the drone. */
  ground: number
  /** 0 slow, 1 as it is, 2 quick. */
  water: number
  wind: string
  /** What was in the bed before it was raked, tune then drums. Empty: it was not. */
  raked: number[]
}
const bare = () => new Array<number>(COLS).fill(0)
export const newPot = (id: number, bed = 0): Pot => ({ id, bed, tune: bare(), drums: bare(), seed: 0, ground: 0, water: 1, wind: "still", raked: [] })
/** The first bed a child ever sees has two flowers in it, so that the light has something to say. */
export function firstPot(id: number): Pot {
  const pot = newPot(id)
  pot.tune[0] = 1
  pot.tune[4] = 1 << 2
  return pot
}

export const has = (tune: Tune, col: number, row: number): boolean => (((tune[col] ?? 0) >> row) & 1) === 1
/** Plants or pulls one square. False if it was so already. */
export function put(tune: number[], col: number, row: number, on: boolean): boolean {
  if (has(tune, col, row) === on) return false
  tune[col] = on ? (tune[col] ?? 0) | (1 << row) : (tune[col] ?? 0) & ~(1 << row)
  return true
}
export const rowsIn = (bits: number): number[] => Array.from({ length: ROWS }, (_, r) => r).filter((r) => ((bits >> r) & 1) === 1)
/** Flowers that will be heard in a bed so long. */
export const flowers = (tune: Tune, cols: number): number => tune.slice(0, cols).reduce((n, bits) => n + rowsIn(bits).length, 0)
export const isBare = (pot: Pot): boolean => pot.tune.every((b) => b === 0) && pot.drums.every((b) => b === 0)

/** Clears the bed and keeps what was in it; asked again of a bare bed, brings it back. True if anything changed. */
export function rake(pot: Pot): boolean {
  if (!isBare(pot)) {
    pot.raked = [...pot.tune, ...pot.drums]
    pot.tune = bare()
    pot.drums = bare()
    return true
  }
  if (pot.raked.length === 0) return false
  pot.tune = pot.raked.slice(0, COLS)
  pot.drums = pot.raked.slice(COLS)
  pot.raked = []
  return true
}

/**
 * One stroke of a finger. The first square decides what it does: from an empty
 * one it plants, from a flower it pulls, and it goes on doing that. A square is
 * changed once in a stroke, however long the finger stays on it.
 */
export class Stroke {
  private on: boolean | null = null
  private readonly done = new Set<string>()
  /** What to do here: plant, pull, or nothing. */
  at(tune: Tune, kind: Kind, col: number, row: number): "plant" | "pull" | null {
    const key = `${kind}:${col}:${row}`
    if (this.done.has(key)) return null
    this.done.add(key)
    const there = has(tune, col, row)
    this.on ??= !there
    return there === this.on ? null : this.on ? "plant" : "pull"
  }
}
