import assert from "node:assert/strict"
import { test } from "node:test"

import { drawing } from "./child.ts"
import { drawnOf, isKnot, nextOf, KNOTS, pathOf } from "./knots.ts"

test("a shape's picture fills in cell by cell as it is drawn, and is full only when it is", () => {
  for (const [k, knot] of KNOTS.entries()) {
    const moves: number[] = [1]
    let last = 0
    for (const d of drawing(knot.draw, 1, false)) {
      moves.unshift(d)
      const now = drawnOf(k, moves)
      assert.ok(now >= last, `${knot.id}: ${last} then ${now}`)
      last = now
      assert.equal(now === pathOf(k).length, isKnot(k, moves), knot.id)
    }
    assert.equal(last, pathOf(k).length)
  }
})

test("a turn the wrong way lets the picture go, and it can be begun again", () => {
  const bowl = KNOTS.findIndex((k) => k.id === "bowl")
  // Straight, straight, right, then at once right again: no bowl has that.
  assert.ok(drawnOf(bowl, [2, 1, 1, 1]) > 0)
  assert.equal(drawnOf(bowl, [3, 2, 1, 1, 1]), 0)
})

test("a shape begun can be finished by going the way it says, both ways round", () => {
  for (const [k, knot] of KNOTS.entries()) for (const mirrored of [false, true]) {
    const presses = drawing(knot.draw, 1, mirrored)
    const first = [...knot.draw].findIndex((t) => t !== "S") + 1
    if (first === 0) continue
    const moves: number[] = [...presses.slice(0, first).reverse(), 1]
    for (let i = first; i < presses.length; i++) moves.unshift(nextOf(k, moves) as number)
    assert.ok(isKnot(k, moves), knot.id)
    assert.equal(nextOf(k, moves), null)
  }
})
