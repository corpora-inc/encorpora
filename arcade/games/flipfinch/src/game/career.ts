// A simulated child who only ever taps Play, by the game's own rules, birds
// and save: for tools/career.ts and the test.

import { type Career, simulateVisits } from "../../../../parts/career/index.ts"
import { riddleAnswer } from "../core/board.ts"
import { canHint, type ChildId, childMove, hintFor } from "../core/rivals.ts"
import { birdsMet, farOpen, gardensOpen, RIDDLE_STOP, riddlesMet, stopsWon } from "../core/tour.ts"
import { FEATS } from "../core/feats.ts"
import { GOLD } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { Seam } from "./seam.ts"

export const MATCHES_A_VISIT = 3

/** Play what Play leads to, to its end. */
export function playNext(seam: Seam, child: ChildId, seed: number, asks = false): void {
  const { next } = seam
  if (next === RIDDLE_STOP) {
    // One place after another, until the answer: what is tried and missed is shut.
    for (let tries = 0; ; tries++) {
      const at = seam.sit(next)
      const { state } = at.match
      if (tries === 0) seam.beginRound()
      at.match.play(childMove(child, "riddle", state, seed, tries))
      if (at.match.moves[0] !== riddleAnswer(at.match.seed)) {
        seam.keep(at)
        continue
      }
      seam.win(() => seam.solve(at), () => seam.takeNews(2, seam.riddleOver(at)))
      return
    }
  }
  const table = seam.sit(next, seed)
  const { match, of } = table
  seam.beginRound()
  while (match.over === null) {
    if (match.mine) {
      let lit: readonly number[] = []
      if (asks && canHint(match.state, match.hints)) {
        const hint = hintFor(of.garden, match.state)
        hint.think(60_000)
        match.hints += 1
        lit = hint.places()
      }
      match.play(childMove(child, of.garden, match.state, seed, match.moves.length, lit.length > 0 ? lit : undefined))
    }
    else match.tick(10, 60_000)
  }
  seam.win(() => seam.finish(table), (ended) => seam.takeNews(ended.how === "won" ? 3 : 2, ended))
}
/** `asks`: takes every hint there is. */
export const live = (child: ChildId, sessions: number, salt = 0, asks = false): Promise<Career> =>
  simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      for (let i = 0; i < MATCHES_A_VISIT; i++) playNext(seam, child, salt * 100_003 + n * 101 + i, asks)
    },
    had: ({ save }) => ({
      bird: birdsMet(save.won),
      garden: [...gardensOpen(save.won), ...farOpen(save.won, save.wilds)],
      riddle: Array.from({ length: riddlesMet(save.games) }, (_, i) => String(i)),
      stop: stopsWon(save.won),
      feather: FEATS.filter((_, i) => (save.feats[i] ?? 0) > 0).map((f) => f.id),
      gold: FEATS.filter((_, i) => (save.feats[i] ?? 0) >= GOLD).map((f) => f.id),
      look: [...WARDROBE.keys(save, new Set())],
      won: save.wins,
      egg: save.won.reduce((a, b) => a + b, 0),
    }),
    // A win is a win, and gold is a feather found again: counted, and not called new.
    notNews: ["won", "stop", "gold", "egg"],
  })
