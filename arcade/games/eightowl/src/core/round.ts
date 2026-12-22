// One round at a table: a `Match` between the child and the owls who sit there.

import type { Rng } from "../../../../parts/rng/index.ts"
import { Match, type MatchData } from "../../../../parts/turns/index.ts"
import { sorted } from "../../../../parts/deck/index.ts"
import { choose, type Mind, owlsAt, viewOf } from "./mind.ts"
import { OWLS, type Sitting, tableOf } from "./places.ts"
import { isOwl, lay, type Move, moves, playable, rulesFor, type State, winner } from "./rules.ts"

export type Round = Match<State, Move>
const mayTake = (s: State): boolean => moves(s).includes("take")
const crew = (sitting: Sitting) => owlsAt(sitting.owls.map((o) => (OWLS[o] as (typeof OWLS)[number]).mind), mayTake)

export const newRound = (sitting: Sitting, seed: number, ease: number): Round => new Match(rulesFor(tableOf(sitting)), crew(sitting), { seed, side: 0, ease })
export const roundFrom = (sitting: Sitting, data: MatchData<Move>): Round | null => Match.from(rulesFor(tableOf(sitting)), crew(sitting), data)

/** Simulated children. They are shown which cards fit, as a real one is, so none of them misses one. */
export const CHILDREN = {
  /** Any card that is lifted, and any suit. */
  mindless: { notice: 1, care: 0 },
  careless: { notice: 1, care: 0.25 },
  middling: { notice: 1, care: 0.6 },
  careful: { notice: 1, care: 1 },
} as const satisfies Record<string, Mind>
export type Child = keyof typeof CHILDREN | "enter"

/** One key and nothing else: what the keys begin each turn on, and the first suit there is. */
const enter = (s: State): Move => {
  const first = sorted(playable(s, 0))[0]
  if (first !== undefined) return lay(first, isOwl(first) ? 0 : null)
  const can = moves(s)
  return can.includes("take0") ? "take0" : (can[0] as Move)
}
export const childMove = (round: Round, child: Child, rng: Rng): Move => (child === "enter" ? enter(round.state) : choose(viewOf(round.state, mayTake(round.state)), CHILDREN[child], rng))
/** The whole of a round, at once. */
export function playOut(round: Round, child: Child, rng: Rng): Round {
  while (round.over === null) {
    if (round.mine) round.play(childMove(round, child, rng))
    else round.tick(9, 1)
  }
  return round
}
export const wonBy = (round: Round): number | "draw" | null => winner(round.state)
