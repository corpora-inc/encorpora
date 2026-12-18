import assert from "node:assert/strict"
import { test } from "node:test"

import { Feel } from "./feel.ts"

test("still (the arcade's reduced motion): no flash, no kick, no punch, no shake offset", () => {
  const feel = new Feel()
  feel.reduced = true
  feel.still = true
  feel.flash(1, 1, 1, 1)
  feel.kick(1, 0, 40)
  feel.punch(1)
  feel.shake(1)
  feel.update(1 / 60)
  assert.equal(feel.flashA, 0)
  assert.equal(feel.kickX, 0)
  assert.equal(feel.zoom, 1)
  const out = new Float32Array(2)
  feel.shakeOffset(out, 1, 3)
  assert.deepEqual([...out], [0, 0])
})

test("reduced alone (Dynawalla) keeps a dim flash, as before", () => {
  const feel = new Feel()
  feel.reduced = true
  feel.flash(1, 1, 1, 1)
  assert.ok(feel.flashA > 0 && feel.flashA <= Feel.MAX_FLASH_REDUCED)
})
