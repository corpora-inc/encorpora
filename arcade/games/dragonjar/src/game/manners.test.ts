// The creatures' manners: a dozen arrivals or more, two habits a kind, all of
// them small and all of them over soon.

import assert from "node:assert/strict"
import { test } from "node:test"

import { KINDS } from "../sim/kinds.ts"
import { ARRIVALS, HABITS } from "./manners.ts"

test("a dozen ways to arrive or more, and every kind has two habits of its own", () => {
  assert.ok(ARRIVALS.length >= 12)
  assert.equal(new Set(ARRIVALS.map((m) => m.name)).size, ARRIVALS.length)
  assert.equal(HABITS.length, KINDS.length)
  assert.equal(new Set(HABITS.map(([a, b]) => `${a.name}+${b.name}`)).size, HABITS.length, "no two kinds alike")
  for (const [a, b] of HABITS) assert.notEqual(a.name, b.name)
})

test("a manner never bends a creature out of its place in the pile", () => {
  for (const m of [...ARRIVALS, ...HABITS.flat()]) {
    assert.ok(m.seconds >= 0.5 && m.seconds <= 4, m.name)
    for (let k = 0; k <= 1; k += 0.02) {
      assert.ok(Math.abs(m.lean?.(k) ?? 0) <= 0.36, `${m.name} leans`)
      assert.ok(Math.abs(m.stretch?.(k) ?? 0) <= 0.15, `${m.name} stretches`)
      m.face(k)
    }
  }
})
