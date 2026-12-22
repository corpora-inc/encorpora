// The results are seen: a key or a thumb still playing never answers a card.

import assert from "node:assert/strict"
import { test } from "node:test"

import { CardGuard, GUARD_MS } from "./guard.ts"

function guard() {
  let now = 1000
  const g = new CardGuard(() => now)
  return { g, wait: (ms: number) => (now += ms) }
}

test("a key held from the round does nothing to the card, nor its repeats, nor letting it go", () => {
  const { g, wait } = guard()
  g.keydown(" ", false)
  g.raise()
  wait(3000)
  assert.equal(g.keydown(" ", true), true)
  assert.equal(g.keyup(" "), true)
  assert.equal(g.keydown(" ", false), false, "a new press after it is the card's")
  assert.equal(g.keyup(" "), false)
})

test("hammering Space across the bell: the card stays until the hammering stops", () => {
  for (const key of [" ", "Enter"]) {
    const { g, wait } = guard()
    g.raise()
    for (let t = 0; t < 3000; t += 150) {
      assert.equal(g.keydown(key, false), true, `${key} at ${t} ms`)
      assert.equal(g.keyup(key), true)
      wait(150)
    }
    wait(500)
    assert.equal(g.keydown(key, false), false, "then it answers")
  }
})

test("nobody is kept out for long, and a calm press is heard after a moment", () => {
  const { g, wait } = guard()
  g.raise()
  for (let t = 0; t < 4000; t += 100) {
    g.press()
    wait(100)
  }
  assert.equal(g.press(), false)
  g.raise()
  assert.equal(g.press(), true)
  const h = guard()
  h.g.raise()
  h.wait(GUARD_MS)
  assert.equal(h.g.press(), false)
  assert.equal(h.g.keydown("ArrowLeft", false), false, "other keys are nobody's business")
})
