import assert from "node:assert/strict"
import { test } from "node:test"

import { answers } from "../core/pick.ts"
import { SIZES } from "../core/shape.ts"
import { homeLayout, type Insets, MIN, playLayout, type Rect, clearPerches } from "./layout.ts"

const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
const FRAMES: readonly (readonly [number, number, Insets])[] = [
  [320, 568, { top: 20, right: 0, bottom: 0, left: 0 }],
  [320, 568, none],
  [320, 524, none],
  [360, 640, none],
  [375, 667, none],
  [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }],
  [430, 932, { top: 47, right: 0, bottom: 34, left: 0 }],
  [768, 1024, { top: 24, right: 0, bottom: 20, left: 0 }],
  [820, 1180, none],
  [1024, 1366, none],
  [568, 276, none],
  [667, 331, none],
  [832, 384, { top: 0, right: 47, bottom: 21, left: 47 }],
  [1024, 768, none],
  [1280, 800, none],
  [1366, 768, none],
  [1440, 900, none],
  [1920, 1080, none],
  [900, 860, none],
]
const inside = (r: Rect, w: number, h: number, i: Insets) => r.x >= i.left - 0.01 && r.y >= i.top - 0.01 && r.x + r.w <= w - i.right + 0.01 && r.y + r.h <= h - i.bottom + 0.01
const apart = (a: Rect, b: Rect) => a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01

for (const [w, h, i] of FRAMES) {
  test(`play fits ${w}x${h}${i.top || i.left ? " with its insets" : ""}`, () => {
    for (const n of SIZES) {
      for (const clock of [false, true]) {
        const l = playLayout(w, h, i, n, clock)
        const b = l.board
        const board = { x: b.x - b.edge, y: b.y - b.edge, w: b.size + 2 * b.edge, h: b.size + 2 * b.edge }
        const buttons = [...l.keys, l.erase, l.undo, l.notes, l.hint, l.menu]
        const all: Rect[] = [...buttons, l.bubble, board, ...(l.clock ? [l.clock] : [])]
        const at = `${n} at ${w}x${h}`
        assert.equal(l.keys.length, n)
        for (const r of buttons) assert.ok(r.w >= MIN && r.h >= MIN, `${at}: ${r.w.toFixed(1)}x${r.h.toFixed(1)}`)
        for (const r of all) assert.ok(inside(r, w, h, i), `${at}: ${JSON.stringify(r)}`)
        all.forEach((a, x) => {
          for (const c of all.slice(x + 1)) if (c !== l.bubble && a !== l.bubble) assert.ok(apart(a, c), `${at}: ${JSON.stringify([a, c])}`)
        })
        for (const r of [...buttons, board, ...(l.clock && Math.min(w, h) > 700 ? [l.clock] : [])]) assert.ok(apart(r, l.bubble), `${at}: the bubble and ${JSON.stringify(r)}`)
        assert.ok(l.bubble.w >= 128, `${at}: the bubble is ${l.bubble.w.toFixed(0)} wide`)
        assert.ok(l.lark.y - l.lark.s >= i.top - l.lark.s * 0.14, `${at}: the lark's head`)
        // The squares: 44 px wherever the frame has room for it, else as large as the frame's short side allows.
        const short = Math.min(w - i.left - i.right, h - i.top - i.bottom)
        if (short / n >= 48) assert.ok(b.cell >= MIN, `${at}: ${b.cell}`)
        else assert.ok(b.size + 2 * b.edge >= short * (h - i.top < 548 && !l.wide ? 0.9 : 0.955), `${at}: the board fills the short side`)
        if (w >= 320 && !l.wide) assert.ok(answers(b.cell, 1) >= MIN || h < 540, `${at}: beside a filled square a square answers over ${answers(b.cell, 1)}`)
      }
      const home = homeLayout(w, h, i, 4)
      const hb = home.board
      const list = [home.logo, home.play, home.sizes, home.tiles, { x: hb.x - hb.edge, y: hb.y - hb.edge, w: hb.size + 2 * hb.edge, h: hb.size + 2 * hb.edge }]
      for (const r of list) assert.ok(inside(r, w, h, i), `home ${w}x${h}: ${JSON.stringify(r)}`)
      list.forEach((a, x) => {
        for (const c of list.slice(x + 1)) assert.ok(apart(a, c), `home ${w}x${h}: ${JSON.stringify([a, c])}`)
      })
      assert.ok(home.lark.y - home.lark.s >= i.top - 1 && home.lark.s >= 40, `home ${w}x${h}: the bird's head, ${JSON.stringify(home.lark)}`)
      assert.ok(home.play.h >= 56 && home.sizes.h >= MIN && home.tiles.h >= 60)
    }
  })
}

test("the bird on a shelf stands only where it covers no words", () => {
  const badge = { x: 150, y: 290, w: 90, h: 34 }
  const name = { x: 140, y: 250, w: 110, h: 30 }
  // On the goods under them, as it once did: on the name and the seeds. On the picture above, clear of both.
  assert.deepEqual(clearPerches([{ x: 195, y: 330 }], 70, [badge, name]), [])
  assert.deepEqual(clearPerches([{ x: 195, y: 330 }, { x: 195, y: 140 }], 70, [badge, name]), [{ x: 195, y: 140 }])
})
