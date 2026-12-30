import assert from "node:assert/strict"
import { test } from "node:test"

import { type Drop, dropGoal, type Goal } from "./drop.ts"

// Seven columns of 40 px cards, 4 px apart, as at 320 px.
const W = 40
const column = (i: number): Goal => ({ to: i, x: 6 + i * 44, top: 80, foot: 300 })
const over = (i: number, more: Partial<Drop> = {}): Drop => ({ x: 6 + i * 44, y: 200, w: W, h: 57, gap: 4, fx: 26 + i * 44, fy: 228, vx: 0, vy: 0, ...more })

test("a card let go on its column lands there, however fast the hand came", () => {
  for (let i = 0; i < 7; i++)
    for (const vx of [-9000, -3000, -800, 0, 800, 3000, 9000])
      for (const vy of [-4000, 0, 4000]) assert.equal(dropGoal(over(i, { vx, vy }), [0, 1, 2, 3, 4, 5, 6].map(column)), i, `column ${i} at ${vx},${vy}`)
})

test("nearly on it is enough: up to half a card aside, or a little under the last card", () => {
  for (const dx of [-19, -8, 8, 19]) assert.equal(dropGoal(over(3, { x: 6 + 3 * 44 + dx, fx: 26 + 3 * 44 + dx }), [column(1), column(3), column(5)]), 3, `${dx} px aside`)
  assert.equal(dropGoal(over(3, { y: 270, fy: 298 }), [column(3)]), 3)
})

test("a flick over nothing reaches the place it is thrown at, and a slow drop there does not", () => {
  const from = over(1, { vx: 1400 })
  assert.equal(dropGoal(from, [column(4)]), 4)
  assert.equal(dropGoal({ ...from, vx: 200 }, [column(4)]), -1)
  assert.equal(dropGoal({ ...from, vx: -1400 }, [column(4)]), -1)
})

test("a card taken by its edge goes where the finger points or where the card lies, whichever is more", () => {
  // The finger is on column 2, the card half over 2 and half over 3.
  assert.equal(dropGoal(over(2, { x: 6 + 2 * 44 + 22 }), [column(2), column(3)]), 2)
  // Only the third can take it.
  assert.equal(dropGoal(over(2, { x: 6 + 2 * 44 + 22 }), [column(3)]), 3)
})
