import assert from "node:assert/strict"
import { test } from "node:test"

import { SETTLE_MS, SheetGuard } from "./guard.ts"

test("the second tap of a double tap is refused on every kind of card, and a later one is not", () => {
  for (const kind of ["move", "goals", "book", "decor", "nest", "crate", "card", "welcome", "moment"]) {
    const g = new SheetGuard()
    assert.equal(g.shown(kind, 1000), true)
    for (const gap of [0, 80, 200, 300]) assert.equal(g.takes(2, 1000 + gap), false, `${kind} after ${gap} ms`)
    assert.equal(g.takes(1, 1000 + SETTLE_MS), true)
    assert.equal(g.takes(0, 1001), true, "a key is not a tap")
  }
})

test("a card drawn again is not a new card; another card, or the same one opened again, is", () => {
  const g = new SheetGuard()
  g.shown("decor", 0)
  assert.equal(g.shown("decor", 5000), false)
  assert.equal(g.takes(1, 5001), true, "turning a page does not deafen it")
  assert.equal(g.shown("moment", 6000), true)
  assert.equal(g.takes(1, 6100), false)
  g.closed()
  assert.equal(g.shown("moment", 7000), true)
  assert.equal(g.takes(1, 7100), false)
})
