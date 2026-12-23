import assert from "node:assert/strict"
import { test } from "node:test"

import { Calls } from "./calls.ts"

test("a dozen flips in a row are called a dozen ways", () => {
  const calls = new Calls()
  for (const perfect of [true, false]) {
    const said = Array.from({ length: 12 }, () => calls.stunt({ flips: 1, back: true, perfect, air: 1.5 }))
    assert.equal(new Set(said).size, 12)
  }
})

test("no call comes twice running, and a small clean landing is not called", () => {
  const calls = new Calls()
  let last: string | null = ""
  for (let i = 0; i < 200; i++) {
    const said = calls.stunt({ flips: 0, back: false, perfect: true, air: 2 })
    assert.ok(said)
    assert.notEqual(said, last)
    last = said
  }
  assert.equal(calls.stunt({ flips: 0, back: false, perfect: true, air: 0.7 }), null)
  assert.equal(calls.stunt({ flips: 2, back: false, perfect: false, air: 2 })?.toLowerCase().includes("double front flip"), true)
})
