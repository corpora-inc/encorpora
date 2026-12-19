// The nest: every run warms it, more for bigger creatures; full, it gives a
// run with its egg until that egg hatches.

import assert from "node:assert/strict"
import { test } from "node:test"

import { DRAGON } from "./kinds.ts"
import { hatchedNest, NEST_FULL, NEST_MIN_DROPS, nestFill, nestReady, warmed, warmthOf } from "./nest.ts"

test("a run warms the nest: a little for playing, more for bigger creatures, nothing for a run barely begun", () => {
  assert.equal(warmthOf({ drops: NEST_MIN_DROPS - 1, highest: 8 }), 0)
  assert.equal(warmthOf({ drops: 40, highest: 4 }), 2)
  assert.equal(warmthOf({ drops: 40, highest: 6 }), 3)
  assert.equal(warmthOf({ drops: 40, highest: 7 }), 4)
  assert.equal(warmthOf({ drops: 40, highest: 9 }), 6)
  assert.equal(warmthOf({ drops: 40, highest: DRAGON }), 7)
})

test("full, the nest waits for its egg to hatch, then starts again", () => {
  let nest = { warmth: 0, hatched: 0 }
  let runs = 0
  while (!nestReady(nest)) {
    nest = warmed(nest, 4)
    runs += 1
  }
  assert.equal(runs, Math.ceil(NEST_FULL / 4))
  // A run that does not hatch it: the nest stays full, no warmer.
  const kept = warmed(nest, 6)
  assert.equal(nestFill(kept), NEST_FULL)
  assert.equal(kept.warmth, NEST_FULL)
  nest = hatchedNest(kept)
  assert.equal(nestFill(nest), 0)
  assert.equal(nestReady(nest), false)
  nest = warmed(nest, 5)
  assert.equal(nestFill(nest), 5)
})
