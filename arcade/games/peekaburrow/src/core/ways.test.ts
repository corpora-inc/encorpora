import assert from "node:assert/strict"
import { test } from "node:test"

import { newWay, WAYS, waysFor } from "./ways.ts"

test("five ways home from the start, and more as families move in, each told once", () => {
  assert.equal(waysFor(0).length, 5)
  assert.equal(new Set(WAYS.map((w) => w.name)).size, WAYS.length)
  let told = 0
  for (let pairs = 1; pairs <= 8000; pairs++) {
    const way = newWay(pairs)
    if (!way) continue
    told += 1
    assert.ok(waysFor(pairs).includes(way) && !waysFor(pairs - 1).includes(way))
  }
  assert.equal(told, WAYS.length - 5)
  assert.ok(new Set(WAYS.map((w) => w.path)).size >= 6)
})
