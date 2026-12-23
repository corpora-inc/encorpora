// A simulated child who only ever taps Play, by the game's own rules, birds
// and save: for tools/career.ts and the test.

import { type Career, simulateVisits } from "../../../../parts/career/index.ts"
import { type ChildId, childMove } from "../core/rivals.ts"
import { birdsMet, farOpen, gardensOpen, riddlesMet, stopsWon } from "../core/tour.ts"
import { FEATS } from "../core/feats.ts"
import { GOLD } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { Seam } from "./seam.ts"

export const MATCHES_A_VISIT = 3

/** Play what Play leads to, to its end. */
export function playNext(seam: Seam, child: ChildId, seed: number): void {
  const table = seam.sit(seam.next, seed)
  const { match, of } = table
  seam.beginRound()
  while (match.over === null) {
    if (match.mine) match.play(childMove(child, of.garden, match.state, seed, match.moves.length))
    else match.tick(10, 60_000)
  }
  seam.win(() => seam.finish(table), () => seam.takeNews(3))
}
export const live = (child: ChildId, sessions: number, salt = 0): Promise<Career> =>
  simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      for (let i = 0; i < MATCHES_A_VISIT; i++) playNext(seam, child, salt * 100_003 + n * 101 + i)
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
    }),
    // A win is a win, and gold is a feather found again: counted, and not called new.
    notNews: ["won", "stop", "gold"],
  })
