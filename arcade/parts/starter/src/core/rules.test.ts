import assert from "node:assert/strict"
import { test } from "node:test"

import { CHILDREN, LAMPS, LEVELS, LIGHTS, playRound, Round, starsFor } from "./rules.ts"

test("a round lights every lamp in turn, and ends", () => {
  const round = new Round(1, 7)
  const lit = new Set<number>()
  while (!round.over) {
    lit.add(round.lit)
    assert.equal(round.press((round.lit + 1) % LAMPS), false)
    assert.equal(round.press(round.lit), true)
  }
  assert.equal(round.score, LIGHTS)
  assert.equal(lit.size, LAMPS)
  assert.equal(round.press(0), false)
})

/** Average stars over many rounds. */
const stars = (level: number, who: keyof typeof CHILDREN) => {
  let sum = 0
  for (let seed = 1; seed <= 200; seed++) sum += starsFor(playRound(level, seed, CHILDREN[who]).score)
  return sum / 200
}

test("the youngest wins on the first day; the last level is still hard for the oldest", () => {
  assert.ok(stars(1, "careless") >= 1.8, String(stars(1, "careless")))
  assert.ok(stars(LEVELS, "careful") < 3, String(stars(LEVELS, "careful")))
  for (const level of [1, 8, LEVELS]) assert.ok(stars(level, "careful") >= stars(level, "middling") && stars(level, "middling") >= stars(level, "careless"))
})
