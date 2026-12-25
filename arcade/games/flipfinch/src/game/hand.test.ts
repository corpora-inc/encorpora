import assert from "node:assert/strict"
import { test } from "node:test"

import { handFrom } from "./hand.ts"

const frame = { w: 390, h: 844 }
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

test("whichever of the eight ways the line runs, and from every niche, the hand lies well away from it and in the frame", () => {
  for (const x of [48, 146, 244, 342]) for (const y of [270, 460, 560]) for (let k = 0; k < 8; k++) {
    const line = (k * Math.PI) / 4
    const way = handFrom([line], { x, y }, 60, frame)
    assert.ok(apart(way, line) >= 1.2, `line ${k} from ${x},${y}: ${way}`)
    const end = x + Math.cos(way) * 60
    assert.ok(end >= -6 && end <= frame.w + 6, `line ${k} from ${x},${y}`)
  }
})
test("of three lines side by side, it still covers none", () => {
  for (let k = 0; k < 8; k++) {
    const lines = [k, k + 1, k + 2].map((n) => (n * Math.PI) / 4)
    const way = handFrom(lines, { x: 195, y: 400 }, 60, frame)
    for (const l of lines) assert.ok(apart(way, l) >= 1.2)
  }
})
test("with nothing in the way it lies as a hand does", () => {
  assert.ok(apart(handFrom([Math.PI], { x: 195, y: 400 }, 60, frame), 0.82) < 0.01)
})
