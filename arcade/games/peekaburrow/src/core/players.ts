// Simulated children, for the tests, the daisies' measure, and the checks'
// pilot: the same memories the friends have, playing alone.

import { Game } from "./game.ts"
import type { Setup } from "./game.ts"
import { Mind, type Traits } from "./mind.ts"

export const CHILDREN = {
  /** Holds about two doors, and often points beside them. */
  young: { notice: 0.55, fade: 0.12, muddle: 0.2, hold: 3, wise: false },
  middle: { notice: 0.88, fade: 0.025, muddle: 0.05, hold: 8, wise: false },
  keen: { notice: 0.97, fade: 0.006, muddle: 0.02, hold: 16, wise: false },
  perfect: { notice: 1, fade: 0, muddle: 0, hold: 99, wise: false },
} as const satisfies Record<string, Traits>
export type Child = keyof typeof CHILDREN

/** Play one hill alone to its end. */
export function playAlone(setup: Setup, who: Traits, seed: number, relight = 0): Game {
  const game = new Game(setup)
  const mind = new Mind(who, seed)
  let again = relight
  for (let guard = 0; guard < 4000; guard++) {
    if (game.over === "dark" && again > 0) {
      again -= 1
      game.relight(2)
    }
    if (game.over) return game
    const turned = game.openDoor(game.held.find((c) => game.canOpen(c)) ?? mind.pick(game))
    if (!turned) throw new Error("a mind picked a door that cannot open")
    mind.saw(turned.card)
    for (const s of turned.stirs) {
      if (s.kind === "swap") mind.stirred(s.cards)
      else for (const c of s.cards) if (!s.stay) mind.saw(c)
    }
  }
  throw new Error("the hill was never finished")
}

/** A match between two minds. Who won: 0, 1, or null for a tie. */
export function playMatch(setup: Setup, a: Traits, b: Traits, seed: number): { winner: 0 | 1 | null; scores: [number, number] } {
  const game = new Game(setup)
  const minds = [new Mind(a, seed), new Mind(b, seed + 1)] as const
  if (seed % 2 === 1) game.turn = 1
  for (let guard = 0; guard < 6000 && !game.over; guard++) {
    const turned = game.openDoor(minds[game.turn].pick(game))
    if (!turned) throw new Error("a mind picked a door that cannot open")
    for (const m of minds) {
      m.saw(turned.card)
      for (const s of turned.stirs) if (s.kind === "swap") m.stirred(s.cards)
    }
  }
  const [x, y] = game.scores
  return { winner: x === y ? null : x > y ? 0 : 1, scores: [x, y] }
}
