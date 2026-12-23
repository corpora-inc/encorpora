// Something to wear. A garden that goes on growing gives its dancers hats, one
// dancer after another, made of what grows there: a shape, a color and a
// trimming, and no two alike for years.

import { BEDS } from "./bed.ts"

const FIRST = 230
const EVERY = 45
/** How many have been given. */
export const hatsOf = (grown: number): number => (grown < FIRST ? 0 : 1 + Math.floor((grown - FIRST) / EVERY))

export const SHAPES = 8
export const COLORS = 7
export const TRIMS = 5
export type Hat = { readonly n: number; readonly shape: number; readonly color: number; readonly trim: number }
export const wearerOf = (n: number): number => n % BEDS.length
/** The nth: every one of them comes before any comes again, and a dancer's own differ from each other. */
export function hatAt(n: number): Hat {
  const i = (n * 37) % (SHAPES * COLORS * TRIMS)
  return { n, shape: i % SHAPES, color: Math.floor(i / SHAPES) % COLORS, trim: Math.floor(i / (SHAPES * COLORS)) }
}
/** Those a dancer has, the last first. */
export const hatsFor = (bed: number, grown: number): readonly number[] => Array.from({ length: hatsOf(grown) }, (_, n) => n).filter((n) => wearerOf(n) === bed).reverse()
