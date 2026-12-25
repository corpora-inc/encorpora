// A save with every field away from a new child's: for the tests and the check
// (`npm run full-save`). The game itself does not use it.

import { RIDDLES, seat } from "./core/board.ts"
import { FEATS } from "./core/feats.ts"
import { playOut, RIVALS } from "./core/rivals.ts"
import { TOUR } from "./core/tour.ts"
import { type Going, SAVE, type SaveData } from "./save.ts"

/** A real match at this stop, put down after so many moves. */
function partWay(stop: number, seed: number, moves: number): Going {
  const of = TOUR[stop]
  if (!of) throw new Error(`flipfinch: no stop ${stop}`)
  const data = playOut({ ...of, seed, side: seat(of.garden, seed), ease: 2, child: "middle" }).data()
  if (data.moves.length <= moves) throw new Error("flipfinch: a full save wants its match unfinished")
  return { stop, wilds: 1, round: 7, match: { seed: data.seed, side: data.side, ease: data.ease, moves: data.moves.slice(0, moves), undone: 1, hints: 2 } }
}

export const fullSave = (): SaveData => ({
  ...SAVE.empty(),
  won: TOUR.map((_, i) => (i % 3) + 1),
  lostAt: TOUR.map((_, i) => 1 + (i % 5)),
  lost: { pud: 2, soot: 6 },
  feats: FEATS.map((_, i) => 1 + i),
  games: 61,
  wins: 40,
  wilds: 3,
  riddles: RIDDLES.map((_, i) => 1 + (i % 3)),
  met: RIVALS.map((_, i) => 3 + i),
  going: [partWay(4, 9, 6), partWay(13, 5, 9)],
  news: ["feat:nest", "coat:snow"],
  rests: 2,
  seen: 3,
  own: ["coat-mint"],
  gifts: ["garden:roses"],
  coat: "mint",
  lattice: "tile",
  garden: "roses",
})
