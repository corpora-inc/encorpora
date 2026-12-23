import assert from "node:assert/strict"
import { test } from "node:test"

import { falls, steers } from "./keys.ts"

/** Every key that means something somewhere in the game. */
const ACTS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Enter", " ", "Escape", "h", "H", "z", "u", "d", "Backspace"]

test("a key held down acts once: only steering goes on", () => {
  for (const key of ACTS) {
    assert.equal(falls(key, false), false, `${key} pressed`)
    assert.equal(falls(key, true), true, `${key} held`)
    assert.equal(steers(key), false, key)
  }
  for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp"]) assert.deepEqual([steers(key), falls(key, true)], [true, false], key)
  // It walks a menu, and over the trellis it lets go of the fruit: there it is no steering.
  assert.deepEqual([steers("ArrowDown"), falls("ArrowDown", true)], [false, false])
})
