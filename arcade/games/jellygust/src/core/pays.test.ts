// What the game rewards, played by the children every game is tried with
// (arcade/parts/children): one who taps, one who holds a key, one who sweeps,
// one who takes every hint, and two who think.

import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { sunsFor } from "../game/seam.ts"
import { Board, type Swap } from "./board.ts"
import { CHILDREN, choose } from "./children.ts"
import { EACH, levelOf, PLACES } from "./levels.ts"

/** One of `many` levels from `first`, a new deal for each seed. */
const from = (first: number, many: number) => (seed: number): Play<Swap> => {
  const board = new Board(levelOf(first + (seed % many)), seed)
  return {
    moves: () => (board.over ? [] : board.moves()),
    play: (s) => void board.play(...s),
    outcome: () => ({ wins: Number(board.won), progress: Math.min(1, board.used / board.given), rewards: sunsFor(board) }),
    think: (rng) => choose(board, CHILDREN.careful, rng),
    hint: () => board.hint(),
  }
}

test("the first level is kind to a child who thinks half the time", () => {
  firstIsKind(playChildren({ name: "the first level", games: 100, start: from(0, 1), most: 200 }), { least: 0.9, measure: "wins" })
})
test("in the first garden, level by level, thinking does better than any hand with no thought in it", () => {
  for (let n = 0; n < EACH; n++) {
    const table = playChildren({ name: `level ${n + 1}`, games: 150, start: from(n, 1), most: 200 })
    thinkingPays(table, { by: 0.15, measure: "wins" })
    hintDoesNotPlay(table, { below: 0.5, measure: "wins" })
  }
})
test("in every garden thinking pays, and whoever takes every hint finishes far less", () => {
  for (const [p, { name }] of PLACES.entries()) {
    const table = playChildren({ name, games: 160, start: from(p * EACH, EACH), most: 200 })
    thinkingPays(table, { by: 0.2, measure: "wins" })
    thinkingPays(table, { by: 0.6, measure: "rewards" })
    hintDoesNotPlay(table, { below: 0.4, measure: "wins" })
  }
})
