// One tap does one thing, whatever the screen it opens puts under the finger.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SETTLE_MS, Settle } from "./settle.ts"

test("the second tap of a double tap does nothing on the screen the first one opened", () => {
  const s = new Settle()
  assert.equal(s.down(1000), true)
  assert.equal(s.click(1005), true)
  s.changed(1010)
  for (const gap of [40, 120, 250, 400]) {
    assert.equal(s.down(1010 + gap), false)
    assert.equal(s.click(1010 + gap), false)
  }
  assert.equal(s.down(1010 + SETTLE_MS), true)
  assert.equal(s.click(1010 + SETTLE_MS), true)
})

test("a press that changed the screen as it went down makes no click on the new one", () => {
  const s = new Settle()
  s.down(1000)
  s.changed(1000)
  assert.equal(s.click(1080), false)
})

test("a click with no press, as a screen reader makes, counts once the screen has settled", () => {
  const s = new Settle()
  s.down(1000)
  s.changed(1010)
  assert.equal(s.click(1100), false)
  assert.equal(s.click(1010 + SETTLE_MS), true)
})
