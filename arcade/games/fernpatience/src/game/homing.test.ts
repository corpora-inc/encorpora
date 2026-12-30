import assert from "node:assert/strict"
import { test } from "node:test"

import { Homing } from "./homing.ts"

test("with the menu open no card sets off, and none is lost: all go home after", () => {
  const h = new Homing([1, 2, 3, 4, 5, 6])
  const out = h.step(0.2, false)
  assert.ok(out.length > 0 && out.length < 6)
  for (let i = 0; i < 100; i++) assert.deepEqual(h.step(0.1, true), [])
  assert.equal(h.done, false)
  for (let i = 0; i < 20; i++) out.push(...h.step(0.1, false))
  assert.deepEqual(out, [1, 2, 3, 4, 5, 6])
  assert.equal(h.done, true)
})
