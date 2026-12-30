import assert from "node:assert/strict"
import { test } from "node:test"

import { BUTTON, centre, computeLayout, type Insets, PAD, type Rect, squareAt } from "./layout.ts"

const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
const SIZES: [number, number, Insets, number][] = [
  [320, 568, { ...none, top: 20 }, 44],
  [390, 844, { ...none, top: 47, bottom: 34 }, 44],
  [832, 384, { top: 0, right: 47, bottom: 21, left: 47 }, 44],
  [667, 331, none, 44],
  [568, 276, none, 36],
  [768, 1024, { ...none, top: 24, bottom: 20 }, 60],
  [1024, 768, none, 60],
  [1280, 800, none, 60],
  [1440, 900, none, 60],
]
const inside = (r: Rect, w: number, h: number, i: Insets) => r.x >= i.left - 0.5 && r.y >= i.top - 0.5 && r.x + r.w <= w - i.right + 0.5 && r.y + r.h <= h - i.bottom + 0.5
const apart = (a: Rect, b: Rect) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5

test("at every size the pond is large, its pads are big enough to touch, and nothing overlaps", () => {
  for (const [w, h, inset, touch] of SIZES) {
    for (const size of [6, 8]) {
      const l = computeLayout(w, h, inset, size)
      const at = `${w}x${h}, ${size} squares`
      assert.ok(l.cell * PAD >= touch, `${at}: a pad is ${Math.round(l.cell * PAD)} px`)
      const cap: Rect = { x: l.captain.x - l.captain.r, y: l.captain.y - l.captain.r, w: l.captain.r * 2, h: l.captain.r * 2 }
      const parts = { board: l.board, bubble: l.bubble, rivalTray: l.rivalTray, mineTray: l.mineTray, buttons: l.buttons, cap }
      for (const [name, r] of Object.entries(parts)) assert.ok(inside(r, w, h, inset), `${at}: ${name} ${JSON.stringify(r)}`)
      const list = Object.entries(parts)
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const [a, ra] = list[i] as [string, Rect]
        const [b, rb] = list[j] as [string, Rect]
        assert.ok(apart(ra, rb), `${at}: ${a} ${JSON.stringify(ra)} over ${b} ${JSON.stringify(rb)}`)
      }
      assert.ok(l.buttons.h >= BUTTON, `${at}: buttons ${l.buttons.h}`)
      if (size === 8 && w < h) assert.ok(l.board.w >= w * 0.9, `${at}: the pond is as wide as the phone`)
    }
  }
})

test("a touch finds the pad under it, anywhere on the pad", () => {
  const l = computeLayout(320, 568, { ...none, top: 20 }, 8)
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const c = centre(l, x, y)
      if ((x + y) % 2 === 0) continue
      for (const [dx, dy] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6], [0.42, 0.42]] as const) assert.deepEqual(squareAt(l, c.x + dx * l.cell, c.y + dy * l.cell), [x, y])
    }
  }
  assert.equal(squareAt(l, l.board.x - 200, l.board.y), null)
})
