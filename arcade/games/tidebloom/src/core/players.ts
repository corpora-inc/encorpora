// Players for scripts: the title's demo, the stress load, the simulated
// children in `tools/players.ts`, and the tests.
//
//   careless: a young child. Takes a clear when one is plain to see (the
//             board lights the lines a drop would clear) about half the
//             time; otherwise puts a piece anywhere it fits.
//   careful:  an older child who thinks one placement ahead: the hint's move.

import type { Game } from "./game.ts"
import type { Rng } from "./rng.ts"
import { bestMove, type Move, moves } from "./solver.ts"

export function carelessMove(game: Game, rng: Rng): Move | null {
  const all = moves(game)
  if (all.length === 0) return null
  if (rng.next() < 0.5) {
    const clearing = all.filter((m) => {
      const child = game.clone()
      const r = child.playAhead(m[0], m[1], m[2])
      return r.outcome.rows.length + r.outcome.cols.length > 0
    })
    if (clearing.length > 0) return rng.pick(clearing)
  }
  return rng.pick(all)
}

export function carefulMove(game: Game): Move | null {
  return bestMove(game)
}
