// Thinking pays: hands with no thought in them (one that taps anywhere, one
// that takes the first place every time, one that fills a corner over and
// over) against a child who takes a clear when one is plain to see.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, thinkingPays } from "../../../parts/children/index.ts"
import { Board } from "./core/board.ts"
import { Game } from "./core/game.ts"
import { HAND_WORLDS } from "./core/levels.ts"
import { carelessMove, middleMove } from "./core/players.ts"
import { Rng } from "./core/rng.ts"
import { POOLS, SHAPES } from "./core/shapes.ts"
import { type Move, moves } from "./core/solver.ts"
import { endlessTable, placeTable } from "./mind.ts"

test("in the open sea every hand without thought is far behind, by the run and by the minute", () => {
  const table = endlessTable(200)
  thinkingPays(table, { by: 1000, measure: "rewards" })
  const row = (child: string) => table.rows.find((r) => r.child === child) as (typeof table.rows)[number]
  const pace = (r: (typeof table.rows)[number]) => r.rewards / r.moves
  for (const r of table.rows.filter((r) => r.mindless)) {
    assert.ok(row("careless").rewards > r.rewards * 1.4, `${r.child}: ${r.rewards} against ${row("careless").rewards}`)
    assert.ok(pace(row("careful")) > pace(row("careless")) && pace(row("careless")) > pace(r), `${r.child}, by the move`)
  }
})

for (let world = 0; world < HAND_WORLDS; world++) {
  test(`in hand-drawn place ${world + 1} thinking brings more shells`, () => {
    const table = placeTable(world, 160)
    thinkingPays(table, { by: 0.4, measure: "rewards" })
    for (const r of table.rows) assert.equal(r.stuck, 0, `${r.child}: every pool ends, whoever plays it`)
    if (world === 0) firstIsKind(table, { least: 1.7, measure: "rewards" })
  })
}

const runs = (pick: (g: Game, rng: Rng) => Move | null, { games = 300, kelp = true } = {}) => {
  const scores = Array.from({ length: games }, (_, i) => {
    const game = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed: 301 + i })
    const rng = new Rng((i + 1) * 31)
    for (let m = pick(game, rng); m && !game.over; m = game.over ? null : pick(game, rng)) {
      game.playAhead(m[0], m[1], m[2])
      // Without the kelp of quiet water: as if every quarter had just been played.
      if (!kelp) {
        game.touched = game.touched.map(() => game.moves)
        game.sprouts = []
      }
    }
    return game.score
  }).sort((a, b) => a - b)
  return { mean: scores.reduce((a, b) => a + b, 0) / games, median: scores[games >> 1] as number, past: (mark: number) => scores.filter((s) => s >= mark).length / games }
}

test("even the youngest child of `players.ts`, who drops half its pieces anywhere, does better than any first gap, the biggest piece first or not", () => {
  const careless = runs(carelessMove)
  const size = (g: Game, m: Move) => SHAPES[g.tray[m[0]] ?? -1]?.cells.length ?? 0
  const gaps: Record<string, (g: Game, m: Move) => number> = {
    "first gap": (_, m) => m[0] * 1000 + m[2] * 20 + m[1],
    "biggest, first gap": (g, m) => size(g, m) * -1000 + m[2] * 20 + m[1],
    "biggest, by columns": (g, m) => size(g, m) * -1000 + m[1] * 20 + m[2],
    "biggest, corner out": (g, m) => size(g, m) * -1000 + (m[1] + m[2]) * 20 + m[1],
  }
  for (const [name, value] of Object.entries(gaps)) {
    const hand = runs((g) => {
      let best: Move | null = null
      let least = Number.POSITIVE_INFINITY
      for (const m of moves(g)) {
        const v = value(g, m)
        if (v < least) [least, best] = [v, m]
      }
      return best
    })
    console.log(`${name}: median ${hand.median}, mean ${Math.round(hand.mean)}; careless ${careless.median}, ${Math.round(careless.mean)}`)
    assert.ok(careless.median > hand.median * 1.1, `${name}: median ${hand.median} against ${careless.median}`)
    assert.ok(careless.mean > hand.mean * 1.1, `${name}: mean ${hand.mean} against ${careless.mean}`)
  }
})

test("kelp in quiet water costs the youngest child nothing: a run is worth as much with it as without", () => {
  const [on, off] = [runs(carelessMove), runs(carelessMove, { kelp: false })]
  console.log(`careless, with kelp: median ${on.median}, mean ${Math.round(on.mean)}; without: ${off.median}, ${Math.round(off.mean)}`)
  assert.ok(on.median >= off.median && on.mean >= off.mean)
})

test("a score is worth what it was before there were sea stars: the looks at 1,500 and 4,000 points are no easier to come by", () => {
  // Measured in the game before stars, the same 300 runs of the middling child: median 1,376, 47% past 1,500 and 3% past 4,000.
  const middle = runs(middleMove)
  console.log(`middle: median ${middle.median}, past 1,500 ${middle.past(1500)}, past 4,000 ${middle.past(4000)}`)
  assert.ok(middle.median > 1376 * 0.75 && middle.median < 1376 * 1.25, `median ${middle.median}`)
  assert.ok(middle.past(1500) > 0.47 * 0.75 && middle.past(1500) < 0.47 * 1.25, `${middle.past(1500)} past 1,500`)
  assert.ok(middle.past(4000) <= 0.05, `${middle.past(4000)} past 4,000`)
})
