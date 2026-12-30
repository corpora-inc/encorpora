import assert from "node:assert/strict"
import { test } from "node:test"

import { PressKeys } from "./keys.ts"

test("a held Space or Enter acts once, however often it repeats", () => {
  for (const key of [" ", "Enter"]) {
    const keys = new PressKeys()
    let acted = 0
    if (keys.press(key, false)) acted++
    for (let i = 0; i < 60; i++) if (keys.press(key, true)) acted++
    // A keyboard that does not say it repeats.
    for (let i = 0; i < 60; i++) if (keys.press(key, false)) acted++
    assert.equal(acted, 1)
    keys.lift(key)
    assert.equal(keys.press(key, false), true, "and again once it has been up")
  }
})

test("a key held as a card opens does nothing on the card until it has been up", () => {
  const keys = new PressKeys()
  assert.ok(keys.press("Enter", false))
  keys.opened()
  assert.equal(keys.press("Enter", true), false)
  assert.equal(keys.press("Enter", false), false)
  assert.ok(keys.press(" ", false), "another key is its own press")
  keys.lift("Enter")
  assert.ok(keys.press("Enter", false))
})

test("arrows may repeat", () => {
  const keys = new PressKeys()
  assert.ok(keys.press("ArrowLeft", true) && keys.press("ArrowLeft", true))
})
