// Moths come to a garden that sings, for as long as there is one. No two are
// alike for many years: each has wings, a pattern, colors and a name of its
// own, and brings a small tune. When a dancer has no dance left to dream of,
// it dreams of the next moth's tune; planted, it brings the moth at once.

import { stream } from "../../../../parts/rng/index.ts"
import { COLS, ROWS, type Tune } from "./bed.ts"

/** How grown the garden is when the first comes by itself, and from each to the next. */
const FIRST = 150
const EVERY = 60
export const byThemselves = (grown: number): number => (grown < FIRST ? 0 : 1 + Math.floor((grown - FIRST) / EVERY))
/**
 * Who has come, the last first of each kind. They come by three roads, and each
 * road has moths of its own: by themselves, for a tune that was dreamed of, and
 * out of a packet. So the one that is dreamed of stays the same until its tune
 * is made, whatever else comes meanwhile.
 */
export function mothsHere(grown: number, called: number, brought: number): readonly number[] {
  const of = (count: number, road: number) => Array.from({ length: count }, (_, k) => k * 3 + road)
  return [...of(byThemselves(grown), 0), ...of(called, 1), ...of(brought, 2)].sort((a, b) => b - a)
}
export const dreamedMoth = (called: number): number => called * 3 + 1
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
/**
 * The nth, which is the kth on one of the three roads (`mothsHere`). Every look
 * comes once before any comes again, on all of them together; and a child who
 * meets one road, or all three mixed, sees every wing in the first six and never
 * two side by side with one wing, one pattern or one color.
 */
export function mothAt(n: number): Moth {
  const road = n % 3
  const k = Math.floor(n / 3)
  const wing = (k + road * 5) % WINGS
  const pattern = (k * 2 + Math.floor(k / 6) + road * 5) % PATTERNS
  const tint = (k * 3 + Math.floor(k / 36) + road) % TINTS
  const feeler = (k + Math.floor(k / 288)) % FEELERS
  const tail = (Math.floor(wing / 2) + pattern + tint + feeler + road) % TAILS
  return { n, wing, pattern, feeler, tint, tail, name: `${FIRSTS[(n * 7) % FIRSTS.length]} ${LASTS[(n * 5) % LASTS.length]}` }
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
