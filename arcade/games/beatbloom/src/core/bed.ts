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
  /** The step of the bed's scale each row sounds, from the lowest. No two are so near that they grate when struck together (`game/sequencer.test.ts` measures every pair). */
  readonly steps: readonly [number, number, number, number, number]
}
/** In the order of the scores in parts/music/scores/beatbloom.ts: a test holds the two together. */
export const BEDS: readonly BedInfo[] = [
  { id: "meadow", name: "Meadow", cols: 8, beats: [0, 2, 4, 6], dancer: "Dot", steps: [0, 1, 2, 3, 4] },
  { id: "bronze", name: "Bronze", cols: 8, beats: [0, 4], dancer: "Clonk", steps: [0, 1, 2, 3, 4] },
  { id: "monsoon", name: "Monsoon", cols: 7, beats: [0, 3, 5], dancer: "Stilt", steps: [0, 1, 2, 3, 4] },
  { id: "lanterns", name: "Lanterns", cols: 8, beats: [0, 2, 4, 6], dancer: "Zig", steps: [0, 3, 4, 6, 8] },
  { id: "cave", name: "Echo Cave", cols: 6, beats: [0, 3], dancer: "Oom", steps: [0, 1, 2, 3, 4] },
]
export const bedOf = (i: number): BedInfo => BEDS[i] ?? (BEDS[0] as BedInfo)

/** The step of the scale for a row on the bed, over the top of it or under it. */
export const stepOf = (bed: number, row: number, scale: number): number => {
  const { steps } = bedOf(bed)
  const n = steps.length
  return (steps[((row % n) + n) % n] as number) + Math.floor(row / n) * scale
}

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
  /** The instrument and the ground last chosen in each bed, as seed * 3 + ground: going round the beds comes back to them. */
  ways: number[]
  /** What was raked out of this bed, the last made first, each written small (`pack`). They are not pots: a few are kept for the way back, and the oldest leaves for the basket (save.ts, `blown`). */
  raked: string[]
  /** Put away off the shelf. Nothing in it is lost, and it can come back. */
  away: boolean
}
const bare = () => new Array<number>(COLS).fill(0)
export const newPot = (id: number, bed = 0): Pot => ({ id, bed, tune: bare(), drums: bare(), seed: 0, ground: 0, water: 1, wind: "still", ways: BEDS.map(() => 0), raked: [], away: false })
/** To another bed, with the instrument and the ground it had there last. */
export function move(pot: Pot, bed: number): void {
  pot.ways[pot.bed] = pot.seed * 3 + pot.ground
  pot.bed = bed
  const way = pot.ways[bed] ?? 0
  pot.seed = Math.floor(way / 3)
  pot.ground = way % 3
}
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

/** Rakings kept for the way back. */
export const BACK = 4
/** A column to two signs: the flowers in five bits, the drums in the three above them. */
export const pack = (pot: Pick<Pot, "tune" | "drums">): string => pot.tune.map((b, c) => (b | ((pot.drums[c] ?? 0) << ROWS)).toString(16).padStart(2, "0")).join("")
export function unpack(text: string): { readonly tune: number[]; readonly drums: number[] } {
  const bytes = Array.from({ length: COLS }, (_, c) => Number.parseInt(text.slice(c * 2, c * 2 + 2), 16) || 0)
  return { tune: bytes.map((b) => b & (2 ** ROWS - 1)), drums: bytes.map((b) => b >> ROWS) }
}
export const isPacked = (v: unknown): v is string => typeof v === "string" && v.length === COLS * 2 && /^[0-9a-f]+$/.test(v)
const sizeOf = (text: string): number => {
  const { tune, drums } = unpack(text)
  return flowers(tune, COLS) + flowers(drums, COLS)
}
/** Puts what stands in the bed at the head of the list, if it is not in it. The order is the order of making, and looking through the list never changes it: so what leaves is always the oldest. A flower or two takes no tune's place. */
function remember(pot: Pot): string | null {
  const was = pack(pot)
  if (isBare(pot) || pot.raked.includes(was)) return null
  const others = pot.raked.filter((t) => sizeOf(t) >= TUNE)
  pot.raked = [was, ...others].slice(0, BACK)
  return others[BACK - 1] ?? null
}
/** Clears the bed, whatever is in it, and keeps that for the way back. `left`: the oldest, if it had to leave for it. */
export function rake(pot: Pot): { readonly did: boolean; readonly left: string | null } {
  if (isBare(pot)) return { did: false, left: null }
  const left = remember(pot)
  pot.tune = bare()
  pot.drums = bare()
  return { did: true, left }
}
/** Whether there is something to bring back that does not stand in the bed. */
export const hasBack = (pot: Pot): boolean => pot.raked.some((t) => t !== pack(pot))
/** From a bare bed, the last raked; from one of those, the one made before it, and round. What stood there and was new is remembered first. */
export function bringBack(pot: Pot): { readonly did: boolean; readonly left: string | null } {
  if (!hasBack(pot)) return { did: false, left: null }
  const left = remember(pot)
  const at = isBare(pot) ? -1 : pot.raked.indexOf(pack(pot))
  Object.assign(pot, unpack(pot.raked[(at + 1) % pot.raked.length] as string))
  return { did: true, left }
}
/** So many flowers and drums are a tune: worth a pot, and heard by the garden. */
export const TUNE = 3

/**
 * One stroke of a finger. Drawn along the bed it plants, wherever it began: a
 * line may be carried on from its last flower. A flower is pulled only by a tap
 * on it, as the finger lifts from the square it came down on. A square is
 * changed once in a stroke, however long the finger stays on it.
 */
export class Stroke {
  private first: { readonly kind: Kind; readonly col: number; readonly row: number } | null = null
  private moved = false
  private readonly done = new Set<string>()
  /** The finger is on a square: whether to plant it. */
  at(tune: Tune, kind: Kind, col: number, row: number): "plant" | null {
    const key = `${kind}:${col}:${row}`
    if (this.done.has(key)) return null
    if (this.done.size > 0) this.moved = true
    this.done.add(key)
    if (!has(tune, col, row)) return "plant"
    if (!this.moved) this.first = { kind, col, row }
    return null
  }
  /** It has lifted: the flower that was tapped, to be pulled, or nothing. */
  lift(): { readonly kind: Kind; readonly col: number; readonly row: number } | null {
    const tapped = this.moved ? null : this.first
    this.first = null
    return tapped
  }
}
