// What the game rewards, played by the children every game is tried with
// (arcade/parts/children): one who taps, one who holds a key, one who sweeps,
// one who takes every hint, and two who think.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { sunsFor } from "../game/seam.ts"
import { Board, type Swap } from "./board.ts"
import { CHILDREN, type ChildName, choose, playLevel } from "./children.ts"
import { BEYOND, EACH, LEVELS, levelOf, PLACES, ROUND, UNDER } from "./levels.ts"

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
test("in every garden and under every sky thinking pays, and whoever takes every hint finishes far less", () => {
  const places = [...PLACES.map(({ name }, i) => ({ name, first: i * EACH, many: EACH })), ...BEYOND.map(({ name }, i) => ({ name, first: LEVELS + i * UNDER, many: UNDER }))]
  for (const { name, first, many } of places) {
    const table = playChildren({ name, games: 110, start: from(first, many), most: 200 })
    thinkingPays(table, { by: 0.2, measure: "wins" })
    thinkingPays(table, { by: 0.6, measure: "rewards" })
    hintDoesNotPlay(table, { below: 0.4, measure: "wins" })
  }
})

/** How many in a hundred finish, on deals that the search for the levels never saw. */
const rate = (n: number, who: ChildName, games: number) => {
  let won = 0
  for (let s = 0; s < games; s++) won += Number(playLevel(n, 90_000 + s, CHILDREN[who]).won)
  return (won * 100) / games
}
test("level by level: after the third, any swap that matches finishes 55 in a hundred at most, and thinking ahead beats both that and care without it", () => {
  const faults: string[] = []
  const gain: number[] = []
  for (let n = 3; n < LEVELS + ROUND; n++) {
    // Of so many levels chance alone puts a few far out in a hundred games: one that looks bad is played four times as long, and judged by that.
    const sure = (who: ChildName, few: number, bad: (r: number) => boolean) => {
      const first = rate(n, who, few)
      return bad(first) ? rate(n, who, few * 4) : first
    }
    const blind = sure("blind", 100, (r) => r > 50)
    const careless = rate(n, "careless", 60)
    const careful = sure("careful", 60, (r) => r < careless || r < blind + 30)
    gain.push(careful - careless)
    // Sixty games may be out by a few either way.
    if (blind > 55 || careful < blind + 25 || careful < careless - 5) faults.push(`level ${n + 1}: ${blind}, ${careless}, ${careful}`)
  }
  assert.deepEqual(faults, [])
  const mean = gain.reduce((a, b) => a + b, 0) / gain.length
  assert.ok(mean > 10, `thinking ahead is worth ${mean} in a hundred`)
})
test("three suns are for thought: under a third of blind games after the third level, and four times as many of the careful in every garden", () => {
  const three = (n: number, who: ChildName, games: number) => Array.from({ length: games }, (_, s) => Number(sunsFor(playLevel(n, 80_000 + s, CHILDREN[who])) === 3)).reduce((a, b) => a + b, 0) / games
  for (let n = 3; n < LEVELS + ROUND; n++) assert.ok(three(n, "blind", 60) < 0.34, `level ${n + 1}: ${three(n, "blind", 60)}`)
  for (let p = 0; p < PLACES.length; p++) {
    const mean = Array.from({ length: EACH }, (_, i) => three(p * EACH + i, "careful", 20)).reduce((a, b) => a + b, 0) / EACH
    const none = Array.from({ length: EACH }, (_, i) => three(p * EACH + i, "blind", 60)).reduce((a, b) => a + b, 0) / EACH
    assert.ok(mean > 0.4 && mean > none * 4, `${PLACES[p]?.name}: ${mean}, and blind ${none}`)
  }
})
