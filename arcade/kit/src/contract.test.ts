// The guards both sides run on what arrives.

import assert from "node:assert/strict"
import { test } from "node:test"

import { isBurnRate, isClock, MAX_BURN_RATE } from "./contract.ts"

test("a burn rate is any number from 0 to 4, not only the three presets", () => {
  assert.equal(MAX_BURN_RATE, 4)
  for (const rate of [0, 0.25, 0.5, 1, 1.5, 2, 3.75, 4]) assert.equal(isBurnRate(rate), true, String(rate))
  for (const rate of [-0.01, 4.01, Number.NaN, Number.POSITIVE_INFINITY, "1", null, undefined]) {
    assert.equal(isBurnRate(rate), false, String(rate))
  }
  assert.equal(isClock({ remaining: 30, rate: 2.5, grace: false }), true)
  assert.equal(isClock({ remaining: 30, rate: 5, grace: false }), false)
})
