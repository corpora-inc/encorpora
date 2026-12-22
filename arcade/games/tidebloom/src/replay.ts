// A pool already won, played again: the same pool with a new deal, so it is a
// new puzzle. The careful player has won it inside its three-shell line, with
// no tide, before anyone sees it. The teaching pools keep their own hands, and
// so do the open-sea pools, which are puzzles to perfect.

import { Game, type Setup } from "./core/game.ts"
import { type LevelRef, levelSetup } from "./core/levels.ts"
import { carefulMove } from "./core/players.ts"
import { Rng } from "./core/rng.ts"

/** Pieces placed looking for a deal, all told, before the pool's own is used again: it happens inside a tap. */
const PIECES = 90

export function replaySetup(level: LevelRef, seed: number): Setup {
  if (level.data.teach || level.data.fixed || level.budget === null) return levelSetup(level)
  const rng = new Rng(seed)
  let left = PIECES
  while (left > 0) {
    const deal = 1 + rng.int(0x7ffffffe)
    const setup = () => ({ ...levelSetup(level), seed: deal, script: [] })
    const g = new Game(setup())
    while (!g.over && g.tides === 0 && g.moves < level.budget) {
      const m = carefulMove(g)
      if (!m) break
      g.playAhead(m[0], m[1], m[2])
      left -= 1
    }
    if (g.over === "won" && g.tides === 0) return setup()
  }
  return levelSetup(level)
}
