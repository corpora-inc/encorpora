// How the runner ends up when it hits something. What it hit decides the kind
// of fall, so the way a run ended is always plain; how that fall finishes is
// one of several, and never the same twice running.

import type { Kind } from "../sim/physics.ts"

export type Fall = "ball" | "flat" | "pleat" | "tumble"
export type Ending = { readonly fall: Fall; readonly end: number }

const FALL_OF: Record<Kind, Fall> = { hedge: "ball", arch: "flat", wall: "pleat", cart: "tumble", block: "pleat" }
/** How many ways each fall can finish; `drawCrumple` draws them. The hedge ends most runs, and has the most. */
export const ENDS: Record<Fall, number> = { ball: 5, flat: 3, pleat: 3, tumble: 3 }

export function createFalls(random: () => number = Math.random): (hit: Kind) => Ending {
  const last = new Map<Fall, number>()
  return (hit) => {
    const fall = FALL_OF[hit]
    const n = ENDS[fall]
    const was = last.get(fall)
    const end = was === undefined ? Math.floor(random() * n) : (was + 1 + Math.floor(random() * (n - 1))) % n
    last.set(fall, end)
    return { fall, end }
  }
}
