// Moths come to a garden that sings, for as long as there is one. No two are
// alike for many years: each has wings, a pattern, colors and a name of its
// own, and brings a small tune. When a dancer has no dance left to dream of,
// it dreams of the next moth's tune; planted, it brings the moth at once.

import { stream } from "../../../../parts/rng/index.ts"
import { COLS, ROWS, type Tune } from "./bed.ts"

/** How grown the garden is when the first comes by itself, and from each to the next. */
const FIRST = 150
const EVERY = 60
/** How many have come. */
export const mothsOf = (grown: number, called: number): number => called + (grown < FIRST ? 0 : 1 + Math.floor((grown - FIRST) / EVERY))
/** When the next will come by itself, and when the last one did. */
export function mothTimes(grown: number): { readonly last: number; readonly next: number } {
  if (grown < FIRST) return { last: 0, next: FIRST }
  const last = FIRST + Math.floor((grown - FIRST) / EVERY) * EVERY
  return { last, next: last + EVERY }
}

export const WINGS = 6
export const PATTERNS = 6
export const FEELERS = 4
export const TINTS = 8
export const TAILS = 3
export type Moth = { readonly n: number; readonly wing: number; readonly pattern: number; readonly feeler: number; readonly tint: number; readonly tail: number; readonly name: string }
const FIRSTS = ["Dusk", "Thistle", "Amber", "Ripple", "Clover", "Ember", "Frost", "Pebble", "Willow", "Saffron", "Velvet", "Marble", "Copper", "Honey", "Lichen", "Cinder", "Pollen", "Juniper", "Opal", "Russet"] as const
const LASTS = ["flit", "wing", "dart", "whisk", "flutter", "hush", "skim", "drift", "glow", "spark", "mantle", "veil", "tumble", "whirl", "plume", "shade", "glint", "bob", "skip"] as const
/** The nth: every look comes once before any comes again, and one is little like the one before. */
export function mothAt(n: number): Moth {
  // A long stride through all there are, so that each differs from the last in most things.
  let i = (n * 1021) % (WINGS * PATTERNS * FEELERS * TINTS * TAILS)
  const pick = (of: number) => {
    const at = i % of
    i = Math.floor(i / of)
    return at
  }
  return { n, wing: pick(WINGS), pattern: pick(PATTERNS), tint: pick(TINTS), feeler: pick(FEELERS), tail: pick(TAILS), name: `${FIRSTS[(n * 7) % FIRSTS.length]} ${LASTS[(n * 5) % LASTS.length]}` }
}
/** Its tune: a line of five or six, in the first six columns, so that it fits every bed. */
export function mothTune(n: number): Tune {
  const rng = stream(n + 1, "moth")
  const tune = new Array<number>(COLS).fill(0)
  const rest = rng.chance(0.6) ? 1 + rng.int(4) : -1
  let row = rng.int(ROWS)
  for (let c = 0; c < 6; c++) {
    if (c === rest) continue
    tune[c] = 1 << row
    // Mostly by near steps, now and then a leap; off neither edge.
    const by = (rng.chance(0.5) ? 1 : -1) * (rng.chance(0.6) ? 1 : rng.chance(0.6) ? 2 : 3)
    const fits = [row + by, row - by, row < 2 ? row + 1 : row - 1].find((r) => r >= 0 && r < ROWS)
    row = fits as number
  }
  return tune
}
