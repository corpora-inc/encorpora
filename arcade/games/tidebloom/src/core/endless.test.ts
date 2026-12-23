// Endless: fair hands always, but the tide rises with the score, so even a
// careful player's run meets its end, and a new run starts calm.

import assert from "node:assert/strict"
import { test } from "node:test"

import { friendOf, GLOW, GLOW_FROM, glowChance } from "./creatures.ts"
import { BARNACLES_FROM, driftFor, Game, KELP_FROM, STAR_MOST, STAR_POINTS } from "./game.ts"
import { Board, SLEEPER } from "./board.ts"
import { carefulMove } from "./players.ts"
import { Rng } from "./rng.ts"
import { POOLS, shapeByName } from "./shapes.ts"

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

test("shimmering friends sleep only in deep endless, and are rare there", () => {
  assert.equal(glowChance(0), 0)
  assert.equal(glowChance(GLOW_FROM - 1), 0)
  assert.ok(glowChance(GLOW_FROM) > 0)
  assert.ok(glowChance(1e9) <= 0.2)
  let glows = 0
  let friends = 0
  for (let seed = 1; seed <= 3; seed++) {
    const game = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed })
    for (let i = 0; i < 1500 && !game.over; i++) {
      const m = carefulMove(game)
      if (!m) break
      const r = game.playAhead(m[0], m[1], m[2])
      for (const s of r.spawned) {
        if (s.kind !== SLEEPER) continue
        friends += 1
        if (s.who >= GLOW) {
          glows += 1
          assert.ok(friendOf(s.who)?.glow, "a shimmering friend has its own look")
        }
      }
    }
  }
  assert.ok(glows >= 1, "a long careful run meets a shimmering friend")
  assert.ok(glows / friends < 0.25, `${glows} of ${friends} sleepers shimmer`)
})

/** A pool with row 3 and column 5 each one twin short, and tiles about their crossing. */
function crossing(mode: "endless" | "level" = "endless"): Game {
  const board = new Board(8, 8)
  for (let x = 0; x < 6; x++) board.setTile(x, 3, 1, 1)
  for (let y = 0; y < 6; y++) if (y !== 3) board.setTile(5, y, 2, 2)
  board.setTile(6, 2, 3, 3)
  board.setUnder(6, 2, SLEEPER, 0)
  board.setTile(0, 7, 3, 4)
  const game = new Game({ mode, board, goals: [{ kind: "score", need: 1e6 }], budget: null, pool: POOLS.easy, seed: 5 })
  game.tray = [shapeByName("twin-h").id, shapeByName("stick-v").id, shapeByName("pebble").id]
  return game
}

test("a row and then a column open a sea star where they cross: it washes what is around, wakes who sleeps there, and counts", () => {
  const game = crossing()
  const row = game.play(0, 6, 3)
  assert.deepEqual([row.outcome.rows, row.star, game.starRow, game.starCol], [[3], null, 3, -1], "half a star")
  // The column has lost its tile in that row: three to go.
  const data = JSON.parse(JSON.stringify(game.toData()))
  for (const y of [3]) game.board.setTile(5, y, 1, 9)
  game.tray[1] = shapeByName("twin-v").id
  const col = game.play(1, 5, 6)
  assert.ok(col.star)
  assert.deepEqual([col.star.x, col.star.y, col.star.n], [5, 3, 1])
  assert.equal(col.star.points, STAR_POINTS + 25, "and the friend it woke")
  assert.deepEqual(col.star.outcome.freed.map((f) => [f.x, f.y]), [[6, 2]])
  assert.equal(game.board.grid.isSolid(0, 7), true, "far off, nothing is touched")
  assert.deepEqual([game.starRow, game.starCol, game.stars], [-1, -1, 1])
  assert.equal(game.undo(), true)
  assert.deepEqual([game.starRow, game.starCol, game.stars, game.freed], [3, -1, 0, 0], "undone, half a star again")
  // Half a star waits in the save.
  const later = crossing()
  assert.equal(later.restore(data), true)
  assert.deepEqual([later.starRow, later.starCol, later.stars], [3, -1, 0])
  delete data.star
  assert.equal(later.restore(data), true)
  assert.deepEqual([later.starRow, later.starCol, later.stars], [-1, -1, 0], "a run from before there were stars")
})

test("only the open sea has stars; rows alone never make one; each is worth more, up to the fifth", () => {
  assert.equal(crossing("level").play(0, 6, 3).star, null)
  let most = 0
  for (let seed = 1; seed <= 3; seed++) {
    const game = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed })
    let rows = false
    let cols = false
    for (let i = 0; i < 200 && !game.over; i++) {
      const m = carefulMove(game)
      if (!m) break
      const r = game.playAhead(m[0], m[1], m[2])
      rows ||= r.outcome.rows.length > 0
      cols ||= r.outcome.cols.length > 0
      assert.equal(r.star !== null, rows && cols)
      if (!r.star) continue
      rows = cols = false
      most = Math.max(most, r.star.n)
      assert.ok(r.star.points >= STAR_POINTS * Math.min(STAR_MOST, r.star.n))
    }
  }
  assert.ok(most > STAR_MOST)
})
