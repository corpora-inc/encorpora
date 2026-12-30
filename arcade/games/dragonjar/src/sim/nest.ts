// The nest: a road to a dragon for every child. Every run warms it, a little
// for playing and more for the bigger creatures made. When it is full, the
// next run in a jar starts with the nest's egg on the floor, and the first
// rainbow the magic brings flies straight to it. The nest stays full until its
// egg hatches, so the road never closes; then it starts warming again.

import { DRAGON } from "./kinds.ts"

/** Warmth that fills the nest. */
export const NEST_FULL = 36
/** A run this short warms nothing: the nest is for playing, not for starting runs. */
export const NEST_MIN_DROPS = 20

/** What the save keeps: warmth ever given, and nest eggs ever hatched. Both only grow, so two saves merge by the larger. */
export type Nest = { warmth: number; hatched: number }

/** Warmth a run gives: two for playing, and one more for each kind past Prickle (a Snuffle 1 … a dragon 5). */
export function warmthOf(stats: { readonly drops: number; readonly highest: number }): number {
  if (stats.drops < NEST_MIN_DROPS) return 0
  return 2 + Math.max(0, Math.min(DRAGON, stats.highest) - 5)
}

/** How full the nest is now, 0 … NEST_FULL. */
export function nestFill(nest: Nest): number {
  return Math.max(0, Math.min(NEST_FULL, nest.warmth - nest.hatched * NEST_FULL))
}

export const nestReady = (nest: Nest): boolean => nestFill(nest) >= NEST_FULL

/** The nest after a run: warmer, never past full while its egg waits. */
export function warmed(nest: Nest, warmth: number): Nest {
  return { warmth: Math.min(nest.warmth + warmth, (nest.hatched + 1) * NEST_FULL), hatched: nest.hatched }
}

/** The nest's egg hatched: the nest starts again from what was left over. */
export function hatchedNest(nest: Nest): Nest {
  return { warmth: Math.max(nest.warmth, (nest.hatched + 1) * NEST_FULL), hatched: nest.hatched + 1 }
}
