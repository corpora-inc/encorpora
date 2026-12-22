// A pool already won, played again: the same pool with a new deal, so it is a
// new puzzle. The careful player has won each deal inside the pool's
// three-shell line, with no tide (`tools/deals.ts`, kept in `deals.json`). The
// teaching pools keep their own hands, and so do the open-sea pools, which are
// puzzles to perfect.

import DEALS from "./core/deals.json" with { type: "json" }
import type { Setup } from "./core/game.ts"
import { type LevelRef, levelSetup } from "./core/levels.ts"

/** A pool with its hands dealt from another seed. */
export const dealSetup = (level: LevelRef, seed: number): Setup => ({ ...levelSetup(level), seed, script: [] })

export const dealsOf = (level: LevelRef): readonly number[] => (DEALS as Record<string, readonly number[]>)[String(level.number)] ?? []

/** The pool with one of its proven deals; `turn` goes through them, whatever number it is. */
export function replaySetup(level: LevelRef, turn: number): Setup {
  const deals = dealsOf(level)
  const seed = deals[Math.abs(Math.floor(turn)) % Math.max(1, deals.length)]
  return seed === undefined ? levelSetup(level) : dealSetup(level, seed)
}
