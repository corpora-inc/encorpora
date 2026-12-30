// Where the pool, the bar and the tray go, for every frame a child might
// hold: nothing overlaps, nothing leaves the safe area, cells stay grabbable.

import assert from "node:assert/strict"
import { test } from "node:test"

import { FRAMES } from "./bench.ts"
import { computeLayout, type Insets, type Rect, visitorPath } from "./layout.ts"

const inside = (r: Rect, w: number, h: number, i: Insets) => r.x >= i.left - 0.5 && r.y >= i.top - 0.5 && r.x + r.w <= w - i.right + 0.5 && r.y + r.h <= h - i.bottom + 0.5
const apart = (a: Rect, b: Rect) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5

test("in play: the pool, the bar and the tray fit the safe area and never overlap", () => {
  for (const [w, h, inset] of FRAMES) {
    for (const [cols, rows] of [
      [8, 8],
      [6, 6],
      [7, 8],
      [10, 10],
    ] as const) {
      const l = computeLayout(w, h, inset, cols, rows)
      const at = `${w}x${h} ${cols}x${rows}`
      for (const [name, r] of [
        ["board", l.board],
        ["hud", l.hud],
        ["tray", l.tray],
      ] as const)
        assert.ok(inside(r, w, h, inset), `${at}: the ${name} is inside`)
      assert.ok(apart(l.board, l.hud), `${at}: the bar is clear of the pool`)
      assert.ok(apart(l.board, l.tray), `${at}: the tray is clear of the pool`)
      assert.ok(apart(l.hud, l.tray), `${at}: the bar is clear of the tray`)
      for (const s of l.slots) assert.ok(s.x >= l.tray.x - 0.5 && s.x + s.w <= l.tray.x + l.tray.w + 0.5, `${at}: a slot is in the tray`)
      assert.ok(l.cell >= (cols >= 10 ? 20 : 26), `${at}: a cell is ${l.cell} px`)
      assert.equal(l.wide, w > h * 1.15)
    }
  }
})

test("the title's pool leaves the name and buttons room on the left when wide", () => {
  for (const [w, h, inset] of FRAMES) {
    const l = computeLayout(w, h, inset, 8, 8, "title")
    assert.ok(inside(l.board, w, h, inset), `${w}x${h}: the pool is inside`)
    if (l.wide) assert.ok(l.board.x - inset.left >= (w - inset.left - inset.right) * 0.45, `${w}x${h}: half the width is free`)
  }
})

test("a friend swimming by never crosses the tray, at any size", () => {
  for (const [w, h, inset] of FRAMES) {
    for (const lane of [0, 0.5, 1]) {
      const l = computeLayout(w, h, inset, 8, 8)
      const { r, y, from, to } = visitorPath(l, w, h, lane)
      // Its whole body, as it bobs.
      const path: Rect = { x: from - r * 1.2, y: y - r * 1.4, w: to - from + r * 2.4, h: r * 2.8 }
      for (const slot of l.slots) assert.ok(apart(path, slot), `${w}x${h}`)
      assert.ok(r >= 8, `${w}x${h}: still to be seen, ${r}`)
    }
  }
})
