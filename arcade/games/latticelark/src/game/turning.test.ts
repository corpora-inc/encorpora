import assert from "node:assert/strict"
import { test } from "node:test"

import { Turning } from "./turning.ts"

test("a double tap on Next does nothing in the next puzzle, wherever Next was", () => {
  const t = new Turning()
  assert.ok(t.down(300, 790, 1000))
  assert.ok(t.click())
  t.turned(1050)
  assert.equal(t.down(302, 792, 1180), false, "the second tap")
  assert.equal(t.click(), false, "and its click")
  assert.ok(t.down(302, 792, 1600), "the same place, when it is meant")
  assert.ok(t.click())
})

test("a quick tap somewhere else on the new screen is answered at once", () => {
  const t = new Turning()
  t.down(300, 790, 1000)
  t.turned(1050)
  assert.ok(t.down(100, 300, 1120))
  assert.ok(t.click())
})

test("three quick taps on Next are all the last screen's; two quick taps on the new one are both its own", () => {
  const t = new Turning()
  t.down(300, 790, 1000)
  t.turned(1050)
  assert.equal(t.down(300, 790, 1150), false)
  assert.equal(t.down(300, 790, 1300), false)
  assert.ok(t.down(80, 200, 1320))
  assert.ok(t.down(80, 200, 1400), "the same square again, soon after the board came")
})

test("a press that changes the screen leaves no click behind on it", () => {
  const t = new Turning()
  assert.ok(t.down(12, 720, 1000))
  t.turned(1001)
  assert.equal(t.click(), false)
})

test("a held key, and the same key twice, act once", () => {
  const t = new Turning()
  assert.ok(t.key("Enter", false, 1000))
  t.turned(1001)
  assert.equal(t.key("Enter", false, 1150), false)
  assert.equal(t.key("Enter", true, 2000), false)
  assert.ok(t.key("Enter", false, 2500))
})
