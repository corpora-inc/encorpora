// Burr's roll: every card is met, carried, worn and thrown, and none jumps.

import assert from "node:assert/strict"
import { test } from "node:test"

import { ballAt, caughtAt, ROLL_SECONDS, rollPose, STANDS } from "./roll.ts"

test("every card lies down, is rolled up, stands on Burr's back and flies, with no jump on the way", () => {
  for (const [W, H] of [[320, 568], [390, 844], [1280, 800]] as const) {
    for (let i = 0; i < 52; i++) {
      const when = caughtAt(i, W, H)
      assert.ok(when > 0.9 && when < STANDS)
      let last = rollPose(i, 0, when, W * 0.1, 60, W, H)
      assert.ok(Math.hypot(last.x - W * 0.1, last.y - 60) < 1, "it begins on its pile")
      for (let t = 1 / 60; t < ROLL_SECONDS; t += 1 / 60) {
        const p = rollPose(i, t, when, W * 0.1, 60, W, H)
        const { r } = ballAt(t, W, H)
        assert.ok(Math.hypot(p.x - last.x, p.y - last.y) < Math.max(W, H) * 0.06 + r * 0.4, `${W}x${H} card ${i} jumps at ${t.toFixed(2)}`)
        last = p
      }
      assert.equal(last.alpha, 0, "gone at the end")
    }
  }
})
