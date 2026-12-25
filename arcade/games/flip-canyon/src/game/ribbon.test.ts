import assert from "node:assert/strict"
import { test } from "node:test"

import { COLOURS, Ribbon } from "./ribbon.ts"

test("a clean landing adds a colour, a clean flip two a turn, and seven is all of them", () => {
  const r = new Ribbon()
  r.landed(0, true)
  assert.equal(r.colours, 1)
  r.landed(1, true)
  assert.equal(r.colours, 3)
  r.landed(2, true)
  assert.equal(r.colours, COLOURS.length)
  r.landed(1, true)
  assert.equal(r.colours, COLOURS.length)
  r.landed(1, false)
  assert.equal(r.colours, 0)
})

test("it follows the buggy, fades when let go, and is never long", () => {
  const r = new Ribbon()
  for (let i = 0; i < 60; i++) r.update(1 / 60, i / 3, 0)
  assert.equal(r.length, 0, "none before a clean landing")
  r.landed(0, true)
  for (let i = 0; i < 6000; i++) r.update(1 / 60, i / 2, Math.sin(i))
  assert.ok(r.length > 20 && r.length <= 121, `${r.length}`)
  r.drop()
  for (let i = 0; i < 60; i++) r.update(1 / 60, i / 3, 0)
  assert.equal(r.length, 0)
})
