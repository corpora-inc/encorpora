import assert from "node:assert/strict"
import { test } from "node:test"

import { drawFruit, FRUIT, type Kind } from "./fruit.ts"

/** What was drawn: a context that writes down its ellipses and circles. */
function drawn(set: (typeof FRUIT)[number], kind: Kind) {
  const petals: number[] = []
  const rings: number[] = []
  let stroked = false
  let circle = 0
  const g = new Proxy({} as Record<string, unknown>, {
    get: (_, name) => {
      if (name === "createRadialGradient") return () => ({ addColorStop: () => {} })
      if (name === "ellipse") return (_x: number, _y: number, rx: number, ry: number, turn: number) => {
        if (Math.abs(rx / ry - 0.5 / 0.38) < 0.01) petals.push(turn)
      }
      if (name === "arc") return (_x: number, _y: number, r: number, from: number, to: number) => {
        circle = Math.abs(to - from - Math.PI * 2) < 0.01 ? r : 0
      }
      if (name === "beginPath") return () => {
        circle = 0
      }
      if (name === "stroke") return () => {
        stroked = true
        if (circle > 0.08 && circle < 0.2) rings.push(circle)
      }
      return () => {}
    },
    set: () => true,
  }) as unknown as CanvasRenderingContext2D
  drawFruit(g, set, kind, 0, 0, 1)
  return { petals, rings, stroked }
}

test("every fruit of the child's carries a blossom and every one of theirs a ring, whatever is worn", () => {
  assert.equal(FRUIT.length, 6)
  for (const set of FRUIT) {
    const mine = drawn(set, "mine")
    assert.equal(mine.petals.length, 5, `${set.id}: a blossom on yours`)
    assert.equal(new Set(mine.petals.map((a) => a.toFixed(2))).size, 5)
    assert.equal(mine.rings.length, 0, `${set.id}: and no ring`)
    const theirs = drawn(set, "theirs")
    assert.equal(theirs.rings.length, 1, `${set.id}: a ring on theirs`)
    assert.equal(theirs.petals.length, 0, `${set.id}: and no blossom`)
  }
})
