// Endless goals: three at a time, all different, harder as more are done,
// each one reachable by a player who plays well.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Board } from "./board.ts"
import { Game } from "./game.ts"
import { firstGoals, GOAL_KEYS, goalProgress, goalText, nextGoal, readGoal, type RunGoal } from "./goals.ts"
import { carefulMove, middleMove } from "./players.ts"
import { Rng } from "./rng.ts"
import { POOLS } from "./shapes.ts"

/** Turn goals the way the save does: each slot met, replaced in order. */
function turnAll(rounds: number): RunGoal[][] {
  let list = firstGoals()
  let done = 0
  const seen: RunGoal[][] = [list]
  for (let r = 0; r < rounds; r++) {
    const slot = r % 3
    done += 1
    const next = [...list]
    next[slot] = nextGoal(done, list.filter((_, j) => j !== slot))
    list = next
    seen.push(list)
  }
  return seen
}

test("the three goals on show are always three different things", () => {
  for (const list of turnAll(300)) {
    assert.equal(new Set(list.map((g) => g.key)).size, 3, JSON.stringify(list))
  }
})

test("goals get harder as more are done, and every kind turns up", () => {
  const early = turnAll(12).flat()
  const late = turnAll(120).slice(100).flat()
  const ease = (gs: RunGoal[]) => gs.filter((g) => g.key === "score").map((g) => g.need)
  assert.ok(Math.max(...ease(late), 0) >= Math.max(...ease(early), 0))
  const keys = new Set(turnAll(120).flat().map((g) => g.key))
  assert.deepEqual([...keys].sort(), [...GOAL_KEYS].sort())
  // Kelp needs the deeper tide: it never shows before six goals are done.
  assert.ok(turnAll(5).flat().every((g) => g.key !== "kelp"))
})

test("every goal has short words for a chip", () => {
  for (const list of turnAll(200)) for (const g of list) assert.ok(goalText(g).length <= 18, goalText(g))
})

test("a goal read back from a save is checked", () => {
  assert.deepEqual(readGoal({ key: "swell", need: 4 }), { key: "swell", need: 4 })
  for (const bad of [null, 3, { key: "warp", need: 3 }, { key: "swell", need: 0 }, { key: "swell", need: 2.5 }, { key: "swell" }]) assert.equal(readGoal(bad), null)
})

test("the first goals are met in an ordinary endless run, and the hardest ones by a careful player", () => {
  const met = (goals: RunGoal[], pick: (g: Game, rng: Rng) => ReturnType<typeof carefulMove>, seed: number) => {
    const game = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed })
    const rng = new Rng(seed * 7)
    for (let i = 0; i < 2000 && !game.over; i++) {
      const m = pick(game, rng)
      if (!m) break
      game.playAhead(m[0], m[1], m[2])
    }
    return goals.filter((g) => goalProgress(game, g.key) >= g.need).length
  }
  let first = 0
  for (let seed = 1; seed <= 4; seed++) first += met(firstGoals(), middleMove, seed)
  assert.ok(first >= 8, `a middle player meets ${first} of 12 first goals in four runs`)
  const hard: RunGoal[] = [
    { key: "score", need: 5000 },
    { key: "swell", need: 6 },
    { key: "barnacles", need: 15 },
  ]
  assert.ok(met(hard, (g) => carefulMove(g), 2) >= 2)
})
