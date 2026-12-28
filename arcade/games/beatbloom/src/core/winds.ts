// The winds: what the garden makes of a child's tune. Each is a pure function
// from the tune to the notes it blows, and each is a thing composers have done
// to a tune for centuries: a canon, an inversion, a retrograde, an
// augmentation, a diminution, a sequence, an arpeggio.
//
// The child's own flowers always sound. A wind plays over them ("with") or in
// every other round ("answer").

import { ROWS, rowsIn, type Tune } from "./bed.ts"

export type WindId = "still" | "canon" | "mirror" | "slow" | "back" | "climb" | "quick" | "ripple"
/** A petal: a note in the air. `at`: columns from the start, and it may be between two. `row`: steps of the scale, and it may be off the top of the bed or under it. */
export type Petal = { readonly at: number; readonly row: number }
export type Wind = {
  readonly id: WindId
  readonly name: string
  readonly manner: "with" | "answer"
  /** Rounds it takes. */
  readonly rounds: 1 | 2
  /** Octaves from the bed. */
  readonly octave: number
  readonly blow: (tune: Tune, cols: number) => readonly Petal[]
}

const notes = (tune: Tune, cols: number): Petal[] => tune.slice(0, cols).flatMap((bits, at) => rowsIn(bits).map((row) => ({ at, row })))
/** In order, each once. */
function tidy(list: readonly Petal[]): Petal[] {
  const seen = new Map(list.map((p) => [`${p.at}:${p.row}`, p]))
  return [...seen.values()].sort((a, b) => a.at - b.at || a.row - b.row)
}
const wind = (id: WindId, name: string, manner: Wind["manner"], each: (p: Petal, cols: number) => readonly Petal[], more: { readonly rounds?: 1 | 2; readonly octave?: number } = {}): Wind => ({
  id, name, manner, rounds: more.rounds ?? 1, octave: more.octave ?? 0,
  blow: (tune, cols) => tidy(notes(tune, cols).flatMap((p) => each(p, cols))),
})

export const WINDS: readonly Wind[] = [
  wind("still", "No wind", "with", () => []),
  /** The same tune, half a round behind itself. */
  wind("canon", "Follow me", "with", (p, cols) => [{ at: (p.at + Math.floor(cols / 2)) % cols, row: p.row }]),
  /** High for low. */
  wind("mirror", "Upside down", "answer", (p) => [{ at: p.at, row: ROWS - 1 - p.row }]),
  /** Twice as long, an octave under, so that it carries the tune like a boat. */
  wind("slow", "Slow and deep", "with", (p) => [{ at: p.at * 2, row: p.row }], { rounds: 2, octave: -1 }),
  /** Last for first. */
  wind("back", "Backwards", "answer", (p, cols) => [{ at: cols - 1 - p.at, row: p.row }]),
  /** The same shape, two steps up. */
  wind("climb", "Up the hill", "answer", (p) => [{ at: p.at, row: p.row + 2 }]),
  /** Twice as fast, and so twice. */
  wind("quick", "Quick quick", "answer", (p, cols) => [{ at: p.at / 2, row: p.row }, { at: (p.at + cols) / 2, row: p.row }]),
  /** Each note opens upward. */
  wind("ripple", "Ripples", "answer", (p) => [p, { at: p.at + 0.5, row: p.row + 2 }]),
]
export const windOf = (id: string): Wind => WINDS.find((w) => w.id === id) ?? (WINDS[0] as Wind)

/** What a wind blows in one round, counted from the round it began: `at` from the start of that round. */
export function gust(w: Wind, tune: Tune, cols: number, round: number): readonly Petal[] {
  if (w.manner === "answer" && round % 2 === 0) return []
  const from = (round % w.rounds) * cols
  return w.blow(tune, cols).filter((p) => p.at >= from && p.at < from + cols).map((p) => ({ at: p.at - from, row: p.row }))
}

/** Two notes struck together and nearer than this, in cents, grate. The closest rows of any bed are 182 apart. */
export const CLOSE = 170
/** Where a petal sounds beside what is struck with it: where it is, or, if it would grate on one of them, at one with that one. */
export function friendly(cents: number, struck: readonly number[]): number {
  const near = struck.filter((c) => Math.abs(c - cents) < CLOSE)
  return near.length === 0 ? cents : near.reduce((a, b) => (Math.abs(b - cents) < Math.abs(a - cents) ? b : a))
}
