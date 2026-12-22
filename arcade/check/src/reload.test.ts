import assert from "node:assert/strict"
import { test } from "node:test"

import { fieldsOf, lost } from "./reload.ts"

const fresh = { v: 1, hat: "none", stars: {}, own: [], runs: 1, day: { streak: 0 } }
const kept = { v: 1, hat: "red", stars: { one: 3 }, own: ["red"], runs: 6, day: { streak: 4 } }

test("fields are named by their path, and a list is one field", () => {
  assert.deepEqual([...fieldsOf(kept).keys()], ["v", "hat", "stars.one", "own", "runs", "day.streak"])
})

test("a visit that counts itself loses nothing", () => {
  assert.deepEqual(lost(kept, kept, fresh), [])
  assert.deepEqual(lost(kept, { ...kept, runs: 7, stars: { one: 3, two: 1 }, own: ["red", "blue"] }, fresh), [])
  assert.deepEqual(lost({ ...kept, stars: {} }, kept, fresh), [])
})

test("what goes back to a new child's value, or goes, is lost and named", () => {
  assert.deepEqual(lost(kept, { ...kept, hat: "none", day: { streak: 0 }, stars: {} }, fresh), [
    'hat was "red" and is "none" again',
    "stars.one was 3 and is gone",
    "day.streak was 4 and is 0 again",
  ])
  assert.deepEqual(lost(kept, { ...kept, own: [] }, fresh), ['own was ["red"] and is [] again'])
})
