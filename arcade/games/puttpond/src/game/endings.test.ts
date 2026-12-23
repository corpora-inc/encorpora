// How a hole ends: many forms, each true of its hole, none twice running; and
// the words beside the cup and not over it.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { GROWN_HOLES, holeAt } from "../core/gardens.ts"
import type { G } from "./art.ts"
import { ACES, ENDINGS, Endings, lasts, TOGETHER } from "./endings.ts"
import { besideCup, fitHole, snailBox, toScreen } from "./table.ts"

test("a dozen forms and more; twenty holes run on without two alike among nine", () => {
  assert.ok(ENDINGS.length >= 12)
  assert.equal(new Set([...ENDINGS, ...ACES, TOGETHER].map((e) => e.id)).size, ENDINGS.length + ACES.length + 1)
  const rng = new Rng(3)
  const endings = new Endings(() => rng.next())
  const lately: string[] = []
  const seen = new Set<string>()
  for (let n = 0; n < GROWN_HOLES; n++) {
    const { hole } = holeAt(n)
    const { id, when } = endings.pick({ hole, strokes: 3, nudged: false })
    assert.ok(when?.({ hole, strokes: 3, nudged: false }) ?? true, `${id} at hole ${n + 1}`)
    assert.ok(!lately.slice(-8).includes(id), `${id} again at hole ${n + 1}`)
    lately.push(id)
    seen.add(id)
  }
  assert.equal(seen.size, ENDINGS.length)
  // The first round alone shows three.
  assert.equal(new Set(lately.slice(0, 3)).size, 3)
})

test("a hole in one has its own, longer, and never the same twice running; and so has one the snail helped with", () => {
  const endings = new Endings()
  const { hole } = holeAt(0)
  const aces = Array.from({ length: 12 }, () => endings.pick({ hole, strokes: 1, nudged: false }))
  for (const [i, e] of aces.entries()) assert.ok(ACES.includes(e) && e !== aces[i - 1])
  assert.equal(endings.pick({ hole, strokes: 9, nudged: true }), TOGETHER)
  assert.ok(lasts({ hole, strokes: 1, nudged: false }) > lasts({ hole, strokes: 2, nudged: false }))
})

test("each draws something, from its start to its end, and every number in it is one", () => {
  let drawn = 0
  const g = new Proxy({}, { get: (_, k) => (...args: unknown[]) => {
    drawn += 1
    for (const a of args) assert.ok(typeof a !== "number" || Number.isFinite(a), String(k))
  }, set: () => true }) as unknown as G
  for (const e of [...ENDINGS, ...ACES, TOGETHER]) {
    const { hole } = Array.from({ length: 144 }, (_, n) => holeAt(n)).find((p) => e.when?.({ hole: p.hole, strokes: 2, nudged: false }) ?? true) ?? holeAt(0)
    drawn = 0
    let moved = 0
    for (let t = 0; t <= 1; t += 0.05) {
      for (const up of [0, -Math.PI / 2]) {
        e.under?.(g, t, hole, up, [hole.tee, ...hole.way, hole.cup])
        e.over?.(g, t, hole, up, [hole.tee, ...hole.way, hole.cup])
      }
      const pose = e.snail?.(t)
      moved = Math.max(moved, Math.abs(pose?.up ?? 0), pose?.hide ?? 0, Math.abs(1 - (e.flag?.(t) ?? 1)), e.acorn?.(t) ?? 0, e.frog?.(t, 0) ?? 0, Math.abs(e.post?.(t, 0) ?? 0), e.mill?.(t) ?? 0)
    }
    assert.ok(drawn > 0 || moved > 0.2, e.id)
  }
})

test("the words stand beside the cup and its flag while they rise, on every hole and every size, and seldom over the snail", () => {
  let [all, onSnail] = [0, 0]
  for (const [w, hh, area] of [[320, 568, { x: 4, y: 72, w: 312, h: 488 }], [390, 844, { x: 4, y: 125, w: 382, h: 677 }], [568, 276, { x: 154, y: 8, w: 408, h: 265 }], [1280, 800, { x: 270, y: 22, w: 990, h: 770 }]] as const) {
    const v = fitHole(area)
    for (const px of [Math.min(38, w * 0.095), Math.min(52, w * 0.125)]) for (let n = 0; n < GROWN_HOLES; n++) {
      const { hole } = holeAt(n)
      const { cup } = hole
      // A bed beside the cup, as the snail has.
      const snail = snailBox(v, [cup[0] > 50 ? 27 : 73, cup[1]], 0.8)
      const [x, y] = besideCup(v, cup, px, 14, { w, top: area.y, bottom: hh }, snail)
      const [, cy] = toScreen(v, cup)
      const [top, bottom] = [y - px * 0.8 - px / 2, y + px / 2]
      assert.ok(bottom <= cy - 17 * v.s || top >= cy + 5.5 * v.s, `over the cup: hole ${n + 1} at ${w}x${hh}`)
      assert.ok(top >= area.y - 1 && bottom <= hh + 1, `off the screen: hole ${n + 1} at ${w}x${hh}`)
      const half = px * 0.31 * 14
      const mid = Math.max(half + 4, Math.min(w - half - 4, x))
      all += 1
      onSnail += Number(bottom > snail.y && top < snail.y + snail.h && mid + half > snail.x && mid - half < snail.x + snail.w)
    }
  }
  assert.ok(onSnail / all < 0.1, `${onSnail} of ${all}`)
})
