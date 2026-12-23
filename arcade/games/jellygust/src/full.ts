// A save with every field away from a new child's: for the tests and the check.
// The game itself does not use it.

import { Board, pairOf } from "./core/board.ts"
import { levelOf, RULE } from "./core/levels.ts"
import { type Left, SAVE, type SaveData } from "./save.ts"

/** A level some swaps in, as play would have left it. */
function partWay(n: number, seed: number, extra: number, many: number): Left {
  const board = new Board(levelOf(n), seed, extra)
  const swaps: number[] = []
  while (swaps.length < many) {
    const [a, b] = board.hint()
    if (!board.play(a, b) || board.over) throw new Error("jellygust: a full save wants its levels unfinished")
    swaps.push(pairOf(a, b))
  }
  return { rule: RULE, n, seed, extra, swaps }
}

export const fullSave = (): SaveData => ({
  ...SAVE.empty(),
  // Twenty-one finished: Play leads to the twenty-second, which is none of those half done.
  suns: SAVE.empty().suns.map((_, i) => (i < 21 ? 1 + (i % 3) : 0)),
  far: 12,
  seeds: 140,
  rounds: 50,
  chain: 7,
  lost: 2,
  rests: 3,
  seen: 21,
  own: ["kite-star"],
  gifts: ["kite:fish"],
  kite: "fish",
  left: [partWay(4, 99, 2, 3), partWay(12, 7, 0, 2)],
  news: ["find:3"],
})
