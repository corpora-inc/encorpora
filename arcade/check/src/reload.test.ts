import assert from "node:assert/strict"
import { test } from "node:test"

import { changed, fieldsOf, lost, untried } from "./reload.ts"

const fresh = { v: 1, hat: "none", stars: {}, own: [], runs: 1, day: { streak: 0 } }
const kept = { v: 1, hat: "red", stars: { one: 3 }, own: ["red"], runs: 6, day: { streak: 4 } }

test("fields are named by their path, and a list is one field", () => {
  assert.deepEqual([...fieldsOf(kept).keys()], ["v", "hat", "stars.one", "own", "runs", "day.streak"])
})

test("random play's save: a visit that counts itself, or a finished game cleared away, loses nothing", () => {
  assert.deepEqual(lost(kept, kept, fresh), [])
  assert.deepEqual(lost(kept, { ...kept, runs: 7, stars: { one: 3, two: 1 }, own: ["red", "blue"] }, fresh), [])
  assert.deepEqual(lost({ ...kept, stars: {} }, kept, fresh), [])
  assert.deepEqual(lost({ ...kept, resume: { seed: 5, at: 2 } }, { ...kept, resume: null }, { ...fresh, resume: null }), [])
})

test("random play's save: what goes back to a new child's value, or goes, is lost and named", () => {
  assert.deepEqual(lost(kept, { ...kept, hat: "none", day: { streak: 0 }, stars: {} }, fresh), [
    'hat was "red" and is "none" again',
    "stars.one was 3 and is gone",
    "day.streak was 4 and is 0 again",
  ])
  assert.deepEqual(lost(kept, { ...kept, own: [] }, fresh), ['own was ["red"] and is [] again'])
})

const full = { save: { v: 1, hat: "red", coins: 500, own: ["a", "b", "c"], best: [3, 1], resume: { seed: 5 }, day: "mon" }, mayChange: ["resume", "day"] }

test("a full save: numbers may grow, lists may gain, and what may change does", () => {
  assert.deepEqual(changed(full, { ...full.save, coins: 510, own: ["c", "a", "b", "d"], best: [3, 2], resume: null, day: "tue" }), [])
})

test("a full save: a changed choice, a falling number and a shrunken list are each named", () => {
  assert.deepEqual(changed(full, { ...full.save, hat: "blue", coins: 3, own: ["a"], best: [3, 0] }), [
    'hat was "red" and is "blue"',
    "coins was 500 and is 3",
    'own: 2 of 3 gone, "b" first',
    "best: 1 in place 2 is 0",
  ])
})

test("a full save that leaves a field as a new child has it says which", () => {
  assert.deepEqual(untried(full, { v: 1, hat: "red", coins: 0, own: [], best: [0, 0], resume: { seed: 5 }, day: "mon" }), ["hat"])
})
