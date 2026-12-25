// Children, simulated: how many of the swaps on the board they notice, whether
// they think of what the garden asks for, and what they make of the wind.
// `blind` swaps anything.

import { Rng } from "../../../../parts/rng/index.ts"
import { Board, type Foreseen, type Swap } from "./board.ts"
import { type Level, levelOf } from "./levels.ts"

export type Child = {
  /** Swaps noticed before choosing. */
  readonly sees: number
  /** How often the goal is thought of. */
  readonly minds: number
  /** How much big ones are liked. */
  readonly plans: number
  /** "no": every swap is judged as in still air. "now": the gust is seen on its own swap. "saves": a match that stands is kept for it. */
  readonly wind: "no" | "now" | "saves"
  /** Thinks through the few best: what falls into place of itself, and what could be done next. */
  readonly ahead?: boolean
}
export const CHILDREN = {
  blind: { sees: 1, minds: 0, plans: 0, wind: "no" },
  young: { sees: 2, minds: 0.5, plans: 0, wind: "no" },
  careless: { sees: 5, minds: 0.85, plans: 0, wind: "now" },
  middling: { sees: 10, minds: 0.95, plans: 0.15, wind: "now" },
  careful: { sees: 99, minds: 1, plans: 0.3, wind: "saves", ahead: true },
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
  if (child.ahead) return think(board, seen, worth)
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
/** Of the six that promise most now, the one that leaves the garden best: by what is done, and by what could be done after. */
function think(board: Board, seen: readonly Swap[], worth: (f: Foreseen) => number): Swap {
  const { asked } = board
  const few = seen.map((s) => ({ s, now: worth(board.foresee(...s)) })).sort((a, b) => b.now - a.now).slice(0, 6)
  let best = few[0]?.s as Swap
  let most = Number.NEGATIVE_INFINITY
  for (const { s, now } of few) {
    const then = board.imagine(...s)
    const next = then.won ? 40 : Math.max(0, ...then.moves().map((m) => then.foresee(...m).goals))
    const value = asked - then.asked + now * 0.15 + next * 0.6
    if (value > most) {
      most = value
      best = s
    }
  }
  return best
}
/** Hands with no thought in them that no level may pay: any legal swap, always the first, always the one in the far corner. */
export const HANDS: Readonly<Record<string, (board: Board, rng: Rng) => Swap>> = {
  any: (board, rng) => rng.pick(board.moves()),
  first: (board) => board.moves()[0] as Swap,
  corner: (board) => board.moves().at(-1) as Swap,
}
export function playHand(level: Level, seed: number, hand: string, given?: number): Board {
  const board = new Board(level, seed)
  if (given !== undefined) board.given = given
  const rng = new Rng(seed ^ 0x51ab)
  const how = HANDS[hand]
  if (!how) throw new Error(`jellygust: no hand is called ${hand}`)
  while (!board.over) board.play(...how(board, rng))
  return board
}
/** A whole level, to its end. `given`: so many swaps, whatever the level gives. */
export function playLevel(n: number, seed: number, child: Child, extra = 0, given?: number): Board {
  return playOn(levelOf(n), seed, child, extra, given)
}
export function playOn(level: Level, seed: number, child: Child, extra = 0, given?: number): Board {
  const board = new Board(level, seed, extra)
  if (given !== undefined) board.given = given
  const rng = new Rng(seed ^ 0x2f6e)
  while (!board.over) board.play(...choose(board, child, rng))
  return board
}
