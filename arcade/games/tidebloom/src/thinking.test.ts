// Thinking pays: hands with no thought in them (one that taps anywhere, one
// that takes the first place every time, one that fills a corner over and
// over) against a child who takes a clear when one is plain to see.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, thinkingPays } from "../../../parts/children/index.ts"
import { Board } from "./core/board.ts"
import { Game } from "./core/game.ts"
import { HAND_WORLDS } from "./core/levels.ts"
import { carelessMove } from "./core/players.ts"
import { Rng } from "./core/rng.ts"
import { POOLS } from "./core/shapes.ts"
import { moves } from "./core/solver.ts"
import { endlessTable, placeTable } from "./mind.ts"

test("in the open sea every hand without thought is far behind", () => {
  const table = endlessTable(200)
  thinkingPays(table, { by: 2000, measure: "rewards" })
  const of = (child: string) => table.rows.find((r) => r.child === child)?.rewards ?? 0
  const best = Math.max(...table.rows.filter((r) => r.mindless).map((r) => r.rewards))
  assert.ok(of("careless") > best * 1.4, `${of("careless")} against ${best}`)
})

for (let world = 0; world < HAND_WORLDS; world++) {
  test(`in hand-drawn place ${world + 1} thinking brings more shells`, () => {
    const table = placeTable(world, 160)
    thinkingPays(table, { by: 0.4, measure: "rewards" })
    if (world === 0) firstIsKind(table, { least: 1.7, measure: "rewards" })
  })
}

test("even the youngest child of `players.ts`, who drops half its pieces anywhere, does better than the first place that fits", () => {
  const mean = (pick: (g: Game, rng: Rng) => ReturnType<typeof carelessMove>) => {
    const scores = Array.from({ length: 300 }, (_, i) => {
      const game = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed: i + 1 })
      const rng = new Rng((i + 1) * 31)
      for (let m = pick(game, rng); m && !game.over; m = game.over ? null : pick(game, rng)) game.playAhead(m[0], m[1], m[2])
      return game.score
    }).sort((a, b) => a - b)
    return { mean: scores.reduce((a, b) => a + b, 0) / scores.length, median: scores[150] as number }
  }
  const first = mean((g) => moves(g)[0] ?? null)
  const careless = mean(carelessMove)
  assert.ok(careless.median > first.median, `median ${careless.median} against ${first.median}`)
  assert.ok(careless.mean > first.mean * 1.1, `mean ${careless.mean} against ${first.mean}`)
})
