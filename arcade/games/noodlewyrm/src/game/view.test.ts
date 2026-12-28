import assert from "node:assert/strict"
import { test } from "node:test"

import { Child, CHILDREN } from "../core/child.ts"
import { type Garden, GARDENS, SIZE } from "../core/gardens.ts"
import { Run } from "../core/run.ts"
import { lineOf, playView, RIM } from "./view.ts"

test("the bowl, the pads and the wish fit every frame, apart, with a finger's room", () => {
  for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [1280, 800], [1366, 768], [568, 276], [844, 390], [600, 600], [320, 480]] as const)
    for (const inset of [{ top: 0, right: 0, bottom: 0, left: 0 }, { top: 24, right: 0, bottom: 20, left: 0 }]) {
      const v = playView(w, h, inset)
      const r = v.field.c * RIM
      const bowl = { x: v.field.x - r, y: v.field.y - r, w: v.field.c * SIZE + r * 2, h: v.field.c * SIZE + r * 2 }
      const at = `${w}x${h}, inset ${inset.top}`
      for (const [name, b] of [["bowl", bowl], ["wish", v.wish], ...v.pads.map((p, i) => [`pad ${i}`, p] as const)] as const) assert.ok(b.x >= -0.5 && b.y >= inset.top - 0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h - inset.bottom + 0.5, `${at}: ${name} ${JSON.stringify(b)}`)
      const clear = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5
      // The menu, the length and the garden's name: 46 px and two lines where the bar stands over the wish.
      const bar = v.wide ? { ...v.bar, h: Math.min(v.bar.h, h < 460 ? 110 : 150) } : v.bar
      assert.ok(clear(v.wish, bar) && clear(v.wish, bowl), `${at}: the wish is over something`)
      for (const p of v.pads) {
        assert.ok(p.w >= 44 && p.h >= 44, at)
        assert.ok(p.x >= bowl.x + bowl.w - 0.5 || p.y >= bowl.y + bowl.h - 0.5, `${at}: a pad over the bowl`)
      }
      if (h >= 500) assert.ok(v.field.c >= 18, `${at}: a cell of ${v.field.c}`)
    }
})

test("the wyrm never jumps: from frame to frame its head goes a little way, through turns and round the edge", () => {
  for (const of of GARDENS.filter((g) => !g.whirls)) {
    const run = new Run({ garden: of as Garden, seed: 6, pace: 2 })
    const child = new Child(CHILDREN.careful, 6)
    let last: { x: number; y: number } | null = null
    for (let k = 0; k < 160; k++) {
      const d = child.press(run)
      if (d !== null) run.turn(d)
      const { head } = run
      run.step()
      if (run.head === head) continue
      for (let t = 0; t <= 1.0001; t += 0.1) {
        const line = lineOf(run, Math.min(1, t), false)
        if (last) {
          const by = (a: number, b: number) => Math.min(Math.abs(a - b), SIZE - Math.abs(a - b))
          assert.ok(Math.hypot(by(line.head.x, last.x), by(line.head.y, last.y)) < 0.2, `${of.id} step ${k} at ${t.toFixed(1)}`)
        }
        last = line.head
        // All of it is drawn, and every stretch is in one piece.
        for (const s of line.stretches) for (let i = 1; i < s.pts.length; i++) {
          const [a, b] = [s.pts[i - 1], s.pts[i]] as [{ x: number; y: number }, { x: number; y: number }]
          assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.4, `${of.id}: a gap`)
        }
        const drawn = new Set(line.stretches.flatMap((s) => s.pts.map((_, i) => s.from + i)))
        assert.equal(drawn.size, line.total)
      }
    }
  }
})
