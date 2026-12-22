import assert from "node:assert/strict"
import { test } from "node:test"

import { NEAR, SETTLE, Turning } from "./turning.ts"

test("the second tap of a double tap does nothing on the screen the first one opened", () => {
  const t = new Turning()
  assert.equal(t.press(100, 200, 1000), false)
  t.turned(1010)
  assert.equal(t.press(104, 196, 1160), true)
  assert.equal(t.press(104, 196, 1300), true, "nor the third")
  assert.equal(t.press(104, 196, 1010 + SETTLE), false, "a moment later it is a move")
})

test("a press elsewhere, or with no turn before it, is never let fall", () => {
  const t = new Turning()
  assert.equal(t.press(100, 200, 1000), false)
  assert.equal(t.press(100, 200, 1100), false, "two quick drops in one column")
  t.turned(1110)
  assert.equal(t.press(100 + NEAR + 1, 200, 1200), false)
})

test("nor does a key held or struck twice", () => {
  const t = new Turning()
  assert.equal(t.key(5), false)
  t.turned(1000)
  assert.equal(t.key(1200), true)
  assert.equal(t.key(1000 + SETTLE), false)
})
