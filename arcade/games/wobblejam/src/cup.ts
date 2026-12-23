// The Jam Cup: a ladder with no end. Each rung is one round, the same for
// every child, made from its number: an arena in one of its layouts, a way to
// play, twists, and more and smarter rivals as it climbs. Winning goes up a
// rung; anything else is another try at the same one, a little kinder each
// time. Nothing is ever lost. Every third rung earns a pennant, and no two of
// the first hundred pennants look alike.

import type { SaveData } from "./save.ts"
import { ARENA_ORDER, type ArenaId, type Layout } from "./sim/arenas.ts"
import { hashSeed, int, type Stream } from "./sim/rng.ts"
import type { Modifier } from "./sim/sim.ts"

export const CUP_PENNANT = 3

export type CupPlan = {
  readonly rung: number
  readonly arena: ArenaId
  readonly mode: "scramble" | "splash" | "boss"
  readonly modifiers: readonly Modifier[]
  readonly rivals: number
  readonly rank: 1 | 2 | 3
  readonly layout: Layout
  readonly night: boolean
}

const TWISTS: readonly Modifier[] = ["giant", "gold", "quick", "moon", "rain", "tiny", "slick", "steady"]

/** The round of a rung, counted from 1. */
export function cupPlan(rung: number): CupPlan {
  const rng: Stream = { s: hashSeed(`wobblejam-cup-${rung}`) }
  const mode = rung % 5 === 0 ? "boss" : rung % 5 === 3 ? "splash" : "scramble"
  const arena = mode === "splash" ? (rung % 10 === 3 ? "pond" : "clouds") : (ARENA_ORDER[(rung * 2 + Math.floor(rung / 5)) % ARENA_ORDER.length] as ArenaId)
  const modifiers: Modifier[] = []
  const n = rung < 2 ? 0 : rung < 9 ? 1 : 1 + int(rng, 2)
  // The rarer twists wait until the career has shown them (career.ts).
  const pool = TWISTS.filter((t) => !((rung < 12 && t === "tiny") || (rung < 4 && t === "moon")) && !(mode === "splash" && (t === "gold" || t === "rain")))
  while (modifiers.length < n) {
    const t = pool.splice(int(rng, pool.length), 1)[0] as Modifier
    // Two sizes at once is neither.
    if ((t === "tiny" && modifiers.includes("giant")) || (t === "giant" && modifiers.includes("tiny"))) continue
    modifiers.push(t)
  }
  return {
    rung,
    arena,
    mode,
    modifiers,
    rivals: Math.min(6, 2 + Math.floor(rung / 4)),
    rank: rung < 5 ? 1 : rung < 14 ? 2 : 3,
    layout: int(rng, 3) as Layout,
    night: rung % 4 === 2,
  }
}

export const pennants = (save: Pick<SaveData, "cup">) => Math.floor(save.cup / CUP_PENNANT)

/** A pennant's look, from its number (1 up): two colours, a cut and a mark. */
export type Pennant = { readonly a: number; readonly b: number; readonly cut: number; readonly mark: number }
export function pennantOf(n: number): Pennant {
  const i = n - 1
  const a = i % 6
  return { a, b: (a + 1 + (Math.floor(i / 6) % 5)) % 6, cut: Math.floor(i / 2) % 3, mark: Math.floor(i / 3) % 5 }
}
