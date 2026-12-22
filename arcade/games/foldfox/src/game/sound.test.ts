// Pitch with meaning, and nothing the same three times running.

import assert from "node:assert/strict"
import { test } from "node:test"

import { starStep } from "./sound.ts"

test("stars one after another climb, and at the top the note keeps moving", () => {
  for (let n = 2; n <= 12; n++) assert.equal(starStep(n), starStep(n - 1) + 1)
  for (let n = 2; n < 500; n++) {
    assert.notEqual(starStep(n), starStep(n - 1), `star ${n}`)
    assert.ok(starStep(n) >= 0 && starStep(n) <= 12)
  }
})
