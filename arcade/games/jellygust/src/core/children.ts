// Children, simulated: how many of the swaps on the board they notice, whether
// they think of what the garden asks for, and what they make of the wind.
// `blind` swaps anything.

import { Rng } from "../../../../parts/rng/index.ts"
import { Board, type Foreseen, type Swap } from "./board.ts"
import { levelOf } from "./levels.ts"

export type Child = {
  /** Swaps noticed before choosing. */
  readonly sees: number
  /** How often the goal is thought of. */
  readonly minds: number
  /** How much big ones are liked. */
  readonly plans: number
  /** "no": every swap is judged as in still air. "now": the gust is seen on its own swap. "saves": a match that stands is kept for it. */
  readonly wind: "no" | "now" | "saves"
}
export const CHILDREN = {
  blind: { sees: 1, minds: 0, plans: 0, wind: "no" },
  careless: { sees: 5, minds: 0.85, plans: 0, wind: "now" },
  middling: { sees: 10, minds: 0.95, plans: 0.15, wind: "now" },
  careful: { sees: 99, minds: 1, plans: 0.3, wind: "saves" },
} as const satisfies Record<string, Child>
export type ChildName = keyof typeof CHILDREN

export function choose(board: Board, child: Child, rng: Rng): Swap {
  const all = rng.shuffle(board.moves())
  if (!rng.chance(child.minds)) return all[0] as Swap
  const worth = ({ goals, rare, cleared, power }: Foreseen) => goals + child.plans * (power * 2 + cleared * 0.25 + rare * 3)
  const seen = all.slice(0, child.sees)
  const until = board.untilGust
  const saving = child.wind === "saves" && until !== null && until > 0
  // What each would be worth when the wind comes, if it is still there.
  const later = saving ? seen.map((s) => ({ s, ...board.foresee(...s, board.nextWind) })).map((f) => ({ s: f.s, worth: worth(f) })) : []
  let best = seen[0] as Swap
  let most = -1
  for (const s of seen) {
    const now = board.foresee(...s, child.wind === "no" ? 0 : board.wind)
    let value = worth(now)
    if (saving) {
      // It is still there if nothing under it, or in it, moves.
      const cols = new Map<number, number>()
      for (const c of now.hit) cols.set(c % 6, Math.max(cols.get(c % 6) ?? -1, Math.floor(c / 6)))
      const stays = (c: number) => (cols.get(c % 6) ?? -1) < Math.floor(c / 6)
      value += Math.max(0, ...later.filter((l) => l.s !== s && l.s.every(stays)).map((l) => l.worth)) * (until === 1 ? 0.8 : 0.45)
    }
    if (value > most) {
      most = value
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
