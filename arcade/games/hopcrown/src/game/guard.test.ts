import assert from "node:assert/strict"
import { test } from "node:test"

import { endSeen, FRESH_MS, Guard } from "./guard.ts"

test("the first title takes a tap at once; every screen after it, not the second tap of a double one", () => {
  const g = new Guard()
  g.drawn("home", 0)
  assert.equal(g.takes(1), true)
  g.played()
  assert.equal(g.takes(2), true, "the first move is the child's however soon it comes")
  for (const screen of ["result", "moment", "result", "home", "looks"]) {
    g.drawn(screen, 1000)
    assert.equal(g.takes(1200), false, screen)
    assert.equal(g.takes(1000 + FRESH_MS), true, screen)
  }
})

test("a list drawn again at a tab goes on taking presses; a card after a card is new", () => {
  const g = new Guard()
  g.drawn("home", 0)
  g.drawn("looks", 1000)
  g.drawn("looks", 2000)
  assert.equal(g.takes(2001), true)
  g.drawn("result", 3000)
  g.drawn("result", 4000)
  assert.equal(g.takes(4001), false)
})

test("a sheet that has just come over the pond takes no press either, and the page under it is not made new", () => {
  const g = new Guard()
  g.drawn("home", 0)
  g.drawn("rivals", 1000)
  g.opened(3000)
  assert.equal(g.takes(3100), false)
  assert.equal(g.takes(3000 + FRESH_MS), true)
  g.drawn("rivals", 5000)
  assert.equal(g.takes(5001), true, "a tab under it goes on taking presses")
})

test("how a game ended is seen before a press brings the card, longer when frogs are stuck", () => {
  assert.equal(endSeen(0.3, false), false)
  assert.equal(endSeen(0.7, false), true)
  assert.equal(endSeen(0.7, true), false)
  assert.equal(endSeen(1.3, true), true)
})
