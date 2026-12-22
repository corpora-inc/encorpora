// A key or a tap carried over from the run never opens a problem, nor skips the card.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Settle, SETTLE_MOST } from "./settle.ts"

test("mashing from the crash on never presses the card, for as long as two seconds and more", () => {
  for (const every of [90, 180, 240, 380]) {
    const s = new Settle()
    s.begin(1000, true)
    for (let t = 1000; t < 1000 + SETTLE_MOST - 200; t += every) assert.equal(s.press(t), false, `a press each ${every} ms, at ${t - 1000}`)
  }
})

test("a press after a rest is the child's own, and the card never stays shut", () => {
  const s = new Settle()
  s.begin(0, true)
  assert.equal(s.press(200), false)
  assert.equal(s.press(700), true)
  const m = new Settle()
  m.begin(0, true)
  for (let t = 0; t < SETTLE_MOST; t += 100) m.press(t)
  assert.equal(m.press(SETTLE_MOST), true)
})

test("between screens only the second half of a double tap is turned away", () => {
  const s = new Settle()
  s.begin(0, false)
  assert.equal(s.press(120), false)
  assert.equal(s.press(260), true)
})
