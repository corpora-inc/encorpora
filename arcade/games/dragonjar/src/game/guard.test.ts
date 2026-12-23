// A finger still tapping when a card comes up presses nothing on it, and never
// opens a problem.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Guard, LONGEST_MS, QUIET_MS } from "./guard.ts"

test("a card's buttons wake after a quiet moment", () => {
  const guard = new Guard()
  guard.card(1000)
  assert.equal(guard.awake(1000), false)
  assert.equal(guard.offerAwake(1000), false)
  assert.equal(guard.awake(1000 + QUIET_MS), true)
  assert.equal(guard.offerAwake(1000 + QUIET_MS), true)
  // Once awake, the tap that presses it does not put it back to sleep.
  guard.touch(1000 + QUIET_MS + 50)
  assert.equal(guard.awake(1000 + QUIET_MS + 60), true)
  assert.equal(guard.offerAwake(1000 + QUIET_MS + 60), true)
})

test("taps every 170 ms, for as long as they go on, never wake an offer; the plain buttons wake in the end", () => {
  const guard = new Guard()
  guard.card(0)
  for (let t = 0; t < 20_000; t += 170) {
    guard.touch(t)
    for (const at of [t, t + 169]) {
      assert.equal(guard.offerAwake(at), false, `at ${at}`)
      if (at >= LONGEST_MS) assert.equal(guard.awake(at), true)
    }
  }
})

test("the next card sleeps again", () => {
  const guard = new Guard()
  guard.card(0)
  assert.equal(guard.offerAwake(900), true)
  guard.card(1000)
  assert.equal(guard.offerAwake(1100), false)
  assert.equal(guard.awake(1100), false)
})
