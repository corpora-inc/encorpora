// Where the pool, the bar and the tray go, for every frame a child might
// hold: nothing overlaps, nothing leaves the safe area, cells stay grabbable.

import assert from "node:assert/strict"
import { test } from "node:test"

import { computeLayout, type Insets, type Rect } from "./layout.ts"

const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
const FRAMES: readonly [number, number, Insets][] = [
  [320, 568, { ...none, top: 20 }],
  [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }],
  [430, 932, { top: 59, right: 0, bottom: 34, left: 0 }],
  [768, 1024, { top: 24, right: 0, bottom: 20, left: 0 }],
  [1024, 768, { top: 24, right: 0, bottom: 20, left: 0 }],
  [1280, 800, none],
  [1920, 1080, none],
  [832, 384, { top: 0, right: 47, bottom: 21, left: 47 }],
  [667, 331, none],
  [568, 276, none],
  [568, 320, none],
]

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
