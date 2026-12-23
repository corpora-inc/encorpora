// A dozen ways to fall and more, told by what was hit, and no two running alike.

import assert from "node:assert/strict"
import { test } from "node:test"

import { createFalls, ENDS } from "./falls.ts"

test("a dozen ends or more, and four or more for the hedge, which ends most runs", () => {
  assert.ok(Object.values(ENDS).reduce((a, b) => a + b, 0) >= 12)
  assert.ok(ENDS.ball >= 4)
})

test("the kind of fall says what was hit, and no two running end alike", () => {
  const next = createFalls()
  const kinds = new Map<string, Set<string>>()
  for (const hit of ["hedge", "arch", "wall", "cart", "block"] as const) {
    let last = -1
    for (let i = 0; i < 200; i++) {
      const { fall, end } = next(hit)
      assert.ok(end >= 0 && end < ENDS[fall])
      if (i > 0) assert.notEqual(end, last)
      last = end
      kinds.set(hit, (kinds.get(hit) ?? new Set()).add(fall))
    }
    assert.equal(kinds.get(hit)?.size, 1)
  }
})
