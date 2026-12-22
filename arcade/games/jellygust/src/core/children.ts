// Children, simulated: how many of the swaps on the board they notice, and
// whether they think of what the garden asks for. `blind` swaps anything.

import { Rng } from "../../../../parts/rng/index.ts"
import { Board, type Swap } from "./board.ts"
import { levelOf } from "./levels.ts"

/** `sees`: swaps noticed before choosing. `minds`: how often the goal is thought of. `plans`: how much big ones are liked. */
export type Child = { readonly sees: number; readonly minds: number; readonly plans: number }
export const CHILDREN = {
  blind: { sees: 1, minds: 0, plans: 0 },
  careless: { sees: 5, minds: 0.85, plans: 0 },
  middling: { sees: 10, minds: 0.95, plans: 0.15 },
  careful: { sees: 99, minds: 1, plans: 0.3 },
} as const satisfies Record<string, Child>
export type ChildName = keyof typeof CHILDREN

export function choose(board: Board, child: Child, rng: Rng): Swap {
  const all = rng.shuffle(board.moves())
  let best = all[0] as Swap
  if (!rng.chance(child.minds)) return best
  let most = -1
  for (const s of all.slice(0, child.sees)) {
    const { goals, rare, cleared, power } = board.foresee(...s)
    const worth = goals + child.plans * (power * 2 + cleared * 0.25 + rare * 3)
    if (worth > most) {
      most = worth
      best = s
    }
  }
  return best
}
/** A whole level, to its end. `given`: so many swaps, whatever the level gives. */
export function playLevel(n: number, seed: number, child: Child, extra = 0, given?: number): Board {
  const board = new Board(levelOf(n), seed, extra)
  if (given !== undefined) board.given = given
  const rng = new Rng(seed ^ 0x2f6e)
  while (!board.over) board.play(...choose(board, child, rng))
  return board
}
