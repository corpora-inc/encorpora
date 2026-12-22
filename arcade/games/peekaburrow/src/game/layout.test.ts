import assert from "node:assert/strict"
import { test } from "node:test"

import { cellCenter, layoutFor } from "./layout.ts"

const none = { top: 0, right: 0, bottom: 0, left: 0 }
const FRAMES = [
  [320, 568, { top: 20, right: 0, bottom: 0, left: 0 }],
  [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }],
  [832, 384, { top: 0, right: 47, bottom: 21, left: 47 }],
  [568, 276, none],
  [768, 1024, { top: 24, right: 0, bottom: 20, left: 0 }],
  [1024, 768, none],
  [1440, 900, none],
] as const

test("on every frame, every hill's doors are inside the safe area, apart, clear of the bar, and big enough to touch", () => {
  for (const [w, h, inset] of FRAMES)
    for (const cells of [6, 8, 9, 12, 15, 16, 18, 20, 24, 30, 36]) {
      const l = layoutFor(w, h, inset, cells)
      const name = `${w}x${h}, ${cells} doors: ${l.cols}x${l.rows}, ${l.dw.toFixed(0)} px`
      assert.equal(l.cols * l.rows, cells)
      // The whole cell answers a touch.
      assert.ok(l.cw >= 44 && l.ch >= 44, `${name}, cell ${l.cw.toFixed(0)}x${l.ch.toFixed(0)}`)
      assert.ok(l.dw >= 38, name)
      for (let c = 0; c < cells; c++) {
        const p = cellCenter(l, c)
        assert.ok(p.x - l.dw / 2 >= inset.left && p.x + l.dw / 2 <= w - inset.right, name)
        assert.ok(p.y - l.dh / 2 >= inset.top && p.y + l.dh / 2 <= h - inset.bottom + 0.5, name)
        if (l.wide) assert.ok(p.x - l.dw / 2 >= l.bar.x + l.bar.w, name)
        else assert.ok(p.y - l.dh / 2 >= l.bar.y + l.bar.h && p.y + l.dh / 2 <= l.strip.y, name)
      }
    }
})
