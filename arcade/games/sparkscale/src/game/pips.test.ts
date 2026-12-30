import assert from "node:assert/strict"
import { test } from "node:test"

import { PIPS_SHOWN, pipFills } from "./pips.ts"

test("the beads fill in turn, a start shows, and only the whole is full", () => {
  assert.deepEqual(pipFills(0), [0, 0, 0, 0, 0])
  assert.deepEqual(pipFills(1), [1, 1, 1, 1, 1])
  assert.deepEqual(pipFills(0.5), [1, 1, 0.5, 0, 0])
  assert.ok((pipFills(0.001)[0] as number) >= 0.2, "a start can be seen")
  assert.ok((pipFills(0.999)[PIPS_SHOWN - 1] as number) <= 0.8, "nearly is not there")
  assert.deepEqual(pipFills(Number.POSITIVE_INFINITY), [1, 1, 1, 1, 1])
  assert.deepEqual(pipFills(Number.NaN), [0, 0, 0, 0, 0])
})

test("every tenth of the way changes what is seen, and never backwards", () => {
  let before = ""
  let sum = -1
  for (let k = 0; k <= 10; k++) {
    const fills = pipFills(k / 10)
    assert.notEqual(fills.join(), before)
    before = fills.join()
    const total = fills.reduce((a, b) => a + b, 0)
    assert.ok(total > sum)
    sum = total
  }
})
