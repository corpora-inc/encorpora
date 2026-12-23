// A big call never lies on the child's own number, and the kick of a pin is
// the pin's alone.

import assert from "node:assert/strict"
import { test } from "node:test"

import { type Box, callTop, kickAfter } from "./place.ts"

const call = { left: 40, right: 280, height: 40 }
const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom })
const covers = (top: number, b: Box) => b.right > call.left && b.left < call.right && b.bottom > top && b.top < top + call.height

test("a call stands under the strip, or below whatever is there: the child's number, the goals, a toast", () => {
  assert.equal(callTop(call, 58, 500, []), 58)
  assert.equal(callTop(call, 58, 500, [box(0, 50, 30, 200)]), 58, "beside it is clear")
  for (let y = 40; y < 300; y += 7) {
    const taken = [box(130, y, 190, y + 45), box(200, 58, 320, 90), box(60, 110, 260, 140)]
    const top = callTop(call, 58, 500, taken)
    for (const b of taken) assert.ok(!covers(top, b), `number at ${y}: a call at ${top} covers ${JSON.stringify(b)}`)
  }
})

test("a call that stands clear does not jump about; one the child's number walks into moves", () => {
  assert.equal(callTop(call, 58, 500, [], 120), 120)
  assert.notEqual(callTop(call, 58, 500, [box(100, 110, 160, 150)], 120), 120)
})

test("after a pin, a small bonk kicks like a small bonk; two at once keep the harder", () => {
  assert.equal(kickAfter(9, 0, 1), 1)
  assert.equal(kickAfter(1, 1, 0.3), 0.3, "a second later the pin is over")
  assert.equal(kickAfter(0.1, 1, 0.3), 1)
})
