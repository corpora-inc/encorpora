// Endless: fair hands always, but the tide rises with the score, so even a
// careful player's run meets its end, and a new run starts calm.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Board } from "./board.ts"
import { BARNACLES_FROM, driftFor, Game, KELP_FROM } from "./game.ts"
import { carefulMove } from "./players.ts"
import { Rng } from "./rng.ts"
import { POOLS } from "./shapes.ts"

test("nothing drifts in early; barnacles, then more and more kelp, as the score climbs", () => {
  const rng = new Rng(3)
  const total = (score: number) => {
    let n = 0
    for (let i = 0; i < 200; i++) {
      const d = driftFor(score, rng)
      n += d.barnacles + d.kelp
    }
    return n / 200
  }
  assert.equal(total(BARNACLES_FROM - 1), 0)
  assert.ok(total(BARNACLES_FROM) > 0.3)
  assert.ok(total(KELP_FROM) > total(BARNACLES_FROM))
  assert.ok(total(20_000) > total(KELP_FROM + 2500))
  assert.ok(total(1e9) <= 7)
})

test("a careful player's endless run still ends, after a good long while", () => {
  const lengths: number[] = []
  for (let seed = 1; seed <= 3; seed++) {
    const game = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed })
    for (let i = 0; i < 1500 && !game.over; i++) {
      const m = carefulMove(game)
      if (!m) break
      game.playAhead(m[0], m[1], m[2])
    }
    assert.equal(game.over, "stuck", `seed ${seed} ends with no room`)
    lengths.push(game.moves)
  }
  assert.ok(Math.min(...lengths) >= 80, `runs last ${lengths.join(", ")} moves`)
})
