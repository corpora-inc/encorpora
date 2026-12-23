import assert from "node:assert/strict"
import { test } from "node:test"

import { Gate, NEAR, SETTLE, Turning } from "./turning.ts"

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
  assert.equal(t.key(9000, true), true, "held through one card and the next, it presses nothing")
})

test("what is asked before the save has come waits for it: the last thing asked, once", () => {
  const shown: boolean[] = []
  const gate = new Gate((waiting) => shown.push(waiting))
  const done: string[] = []
  gate.when(() => done.push("a game"))
  gate.when(() => done.push("the cellar"))
  assert.deepEqual([...done], [])
  gate.lift()
  gate.lift()
  assert.deepEqual([...done], ["the cellar"])
  assert.deepEqual(shown, [true, true, false], "and the button says so meanwhile")
  gate.when(() => done.push("a game"))
  assert.deepEqual([...done], ["the cellar", "a game"])
})
