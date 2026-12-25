// A big call never lies on the child's own number, and the kick of a pin is
// the pin's alone.

import assert from "node:assert/strict"
import { test } from "node:test"

import { stream } from "../../../../parts/rng/index.ts"
import { type Box, kickAfter, placeCall, type Spot } from "./place.ts"

const call = { width: 240, height: 40 }
const room: Box = { left: 0, top: 58, right: 320, bottom: 500 }
const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom })
const covers = (s: Spot, c: { width: number; height: number }, b: Box) => {
  const half = (c.width * s.size) / 2
  return b.right > s.x - half && b.left < s.x + half && b.bottom > s.top && b.top < s.top + c.height * s.size
}

test("a call stands under the strip, or below whatever is there: the child's number, the goals, a toast", () => {
  assert.deepEqual(placeCall(call, room, []), { x: 160, top: 58, size: 1 })
  assert.deepEqual(placeCall(call, room, [box(0, 50, 30, 200)]), { x: 160, top: 58, size: 1 }, "beside it is clear")
  for (let y = 40; y < 300; y += 7) {
    const taken = [box(130, y, 190, y + 45), box(200, 58, 320, 90), box(60, 110, 260, 140)]
    const spot = placeCall(call, room, taken)
    assert.ok(spot && spot.size === 1)
    for (const b of taken) assert.ok(!covers(spot, call, b), `number at ${y}: ${JSON.stringify(spot)} covers ${JSON.stringify(b)}`)
  }
})

test("a call that stands clear does not jump about; one the child's number walks into moves", () => {
  const now = { x: 160, top: 120, size: 1 }
  assert.deepEqual(placeCall(call, room, [], now), now)
  assert.notDeepEqual(placeCall(call, room, [box(100, 110, 160, 150)], now), now)
})

test("the smallest phone on its side: the bell finds a place clear of every number, whatever the letters' width", () => {
  const side: Box = { left: 8, top: 58, right: 560, bottom: 237 }
  const fixed = [box(446, 12, 560, 48), box(474, 184, 554, 264)]
  // Seen on GitHub's runner: the child's number at the call's left end.
  const seen = placeCall({ width: 350, height: 98 }, side, [...fixed, box(110, 62, 150, 150)])
  assert.equal(seen?.size, 1, "it steps aside before it shrinks")
  const rng = stream(3, "bell")
  let small = 0
  let wordless = 0
  for (let i = 0; i < 4000; i++) {
    // Up to four numbers under their crowns, with a hop's room; letters from narrow to half as wide again.
    const taken = [...fixed]
    for (let n = 1 + rng.int(4); n > 0; n--) {
      const [x, y] = [rng.int(520), 58 + rng.int(180)]
      taken.push(box(x, y, x + 46, y + 80))
    }
    const bell = { width: 220 + rng.int(240), height: 98 }
    const spot = placeCall(bell, side, taken)
    if (!spot) {
      // Then the bell swings alone (hud.ts): there is always room for that.
      wordless += 1
      assert.ok(placeCall({ width: 56, height: 56 }, side, taken), JSON.stringify(taken))
      continue
    }
    for (const b of taken) assert.ok(!covers(spot, bell, b))
    if (spot.size < 0.6) small += 1
  }
  assert.ok(small < 400, `${small} of 4000 are small`)
  assert.ok(wordless < 80, `${wordless} of 4000 have no room for words`)
})

test("after a pin, a small bonk kicks like a small bonk; two at once keep the harder", () => {
  assert.equal(kickAfter(9, 0, 1), 1)
  assert.equal(kickAfter(1, 1, 0.3), 0.3, "a second later the pin is over")
  assert.equal(kickAfter(0.1, 1, 0.3), 1)
})
