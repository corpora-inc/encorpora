import assert from "node:assert/strict"
import { test } from "node:test"

import { drawing } from "./child.ts"
import { drawnOf, isKnot, KNOTS, pathOf } from "./knots.ts"

test("a shape's picture fills in cell by cell as it is drawn, and is full only when it is", () => {
  for (const [k, knot] of KNOTS.entries()) {
    const moves: number[] = [1]
    let last = 0
    for (const d of drawing(knot.draw, 1, false)) {
      moves.unshift(d)
      const now = drawnOf(k, moves).cells
      assert.ok(now >= last, `${knot.id}: ${last} then ${now}`)
      last = now
      assert.equal(now === pathOf(k).length, isKnot(k, moves), knot.id)
    }
    assert.equal(last, pathOf(k).length)
  }
})

test("a turn the wrong way lets the picture go, and it can be begun again", () => {
  const fold = KNOTS.findIndex((k) => k.id === "fold")
  // Straight, straight, right, right, then right again: no fold has that.
  assert.ok(drawnOf(fold, [3, 2, 1, 1, 1]).cells > 0)
  assert.equal(drawnOf(fold, [0, 3, 2, 1, 1, 1]).cells, 0)
})

test("from either end, turned and mirrored, a shape is the same shape; and its picture fills from the end it is drawn from", () => {
  for (const [k, knot] of KNOTS.entries()) {
    // The same cells, walked from the head to the tail.
    const other = [...knot.draw].reverse().join("")
    for (const draw of [knot.draw, other]) for (const mirrored of [false, true]) for (const from of [0, 1, 2, 3] as const) {
      const moves: number[] = [from]
      let last = 0
      for (const d of drawing(draw, from, mirrored)) {
        moves.unshift(d)
        const { cells } = drawnOf(k, moves)
        assert.ok(cells >= last, `${knot.id}: the picture empties, ${last} to ${cells}`)
        last = cells
      }
      assert.ok(isKnot(k, moves), `${knot.id}, ${draw}`)
      assert.equal(last, pathOf(k).length)
    }
  }
  const bun = KNOTS.findIndex((k) => k.id === "bun")
  // From the middle of the bun outward; and from its outer end in.
  assert.equal(drawnOf(bun, [0, 0, 3, 2, 1]).fromHead, true, "the inner end first")
  assert.equal(drawnOf(bun, [2, 2, 1, 1]).fromHead, false)
})

test("drawn a size larger, the picture still only fills, and is full at the end", () => {
  for (const [k, knot] of KNOTS.entries()) for (const form of knot.forms) {
    const moves: number[] = [1]
    let last = 0
    for (const d of drawing(form, 1, false)) {
      moves.unshift(d)
      const { cells } = drawnOf(k, moves)
      assert.ok(cells >= last - 1, `${knot.id} ${form}: ${last} to ${cells}`)
      last = cells
    }
    assert.equal(last, pathOf(k).length, `${knot.id} ${form}`)
  }
})
