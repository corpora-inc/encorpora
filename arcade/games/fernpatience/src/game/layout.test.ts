// The table at every size a child may hold: big cards, nothing off the frame,
// nothing over anything else, and the longest columns still readable.

import assert from "node:assert/strict"
import { test } from "node:test"

import { VARIANTS, variant } from "../core/variants.ts"
import { columnOffsets, type Insets, type Layout, layoutFor, type Rect } from "./layout.ts"

const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
const SIZES: readonly (readonly [number, number, Insets, least: number])[] = [
  [320, 568, { ...none, top: 20 }, 40],
  [320, 524, none, 40],
  [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }, 50],
  [832, 384, { top: 0, right: 47, bottom: 21, left: 47 }, 52],
  [667, 331, none, 46],
  [568, 276, none, 38],
  [768, 1024, { ...none, top: 24, bottom: 20 }, 86],
  [1024, 768, none, 76],
  [1280, 800, none, 112],
  [1440, 900, none, 124],
]

const rects = (l: Layout): [string, Rect][] => [
  ...l.cols.map((c, i): [string, Rect] => [`column ${i}`, { x: c.x, y: c.y, w: l.w, h: l.floor - c.y }]),
  ...l.homes.map((r, i): [string, Rect] => [`home ${i}`, r]),
  ...l.cells.map((r, i): [string, Rect] => [`cell ${i}`, r]),
  ...(l.stock ? [["stock", l.stock] as [string, Rect]] : []),
  ...(l.waste ? [["waste", { ...l.waste, x: l.waste.x - 2 * l.fan, w: l.w + 2 * l.fan }] as [string, Rect]] : []),
  ...l.buttons.map((r, i): [string, Rect] => [`button ${i}`, r]),
  ["burr", l.burr],
  ["clock", l.clock],
]

for (const [W, H, inset, least] of SIZES) {
  test(`${W}x${H}: every patience fits, apart, with cards of ${least} px or more`, () => {
    for (const v of VARIANTS) {
      const l = layoutFor(W, H, inset, v)
      // Four burrows and an eighth column take more room; a turned three takes a little.
      const want = v.cols > 7 ? Math.min(least * 0.86, 92) : v.draw === 3 ? least * 0.9 : least
      assert.ok(l.w >= want, `${v.id}: cards ${l.w.toFixed(1)} wide, want ${want.toFixed(1)}`)
      const all = rects(l)
      for (const [name, r] of all) {
        assert.ok(r.x >= inset.left - 0.5 && r.y >= inset.top - 0.5 && r.x + r.w <= W - inset.right + 0.5 && r.y + r.h <= H - inset.bottom + 0.5, `${v.id}: ${name} leaves the frame`)
        assert.ok(r.w > 0 && r.h > 0, `${v.id}: ${name} has no size`)
      }
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) {
          const [an, a] = all[i] as [string, Rect]
          const [bn, b] = all[j] as [string, Rect]
          const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
          const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
          assert.ok(w <= 0.5 || h <= 0.5, `${v.id}: ${an} over ${bn} by ${w.toFixed(1)}x${h.toFixed(1)}`)
        }
    }
  })
}

test("a column never leaves its room, and a common one shows every rank whole", () => {
  for (const [W, H, inset] of SIZES)
    for (const v of VARIANTS) {
      const l = layoutFor(W, H, inset, v)
      for (let down = 0; down <= 6; down++)
        for (let open = 1; open <= 19; open++) {
          const off = columnOffsets(l, down + open, down)
          const y = l.cols[0]?.y ?? 0
          assert.ok(y + (off.at(-1) as number) + l.h <= l.floor + 0.6, `${v.id} ${W}x${H}: ${down}+${open} runs under`)
          for (const [i, o] of off.entries()) assert.ok(i === 0 || o > (off[i - 1] as number))
          if (open > 1 && down + open <= 13) assert.ok((off.at(-1) as number) - (off.at(-2) as number) >= l.index * 0.7, `${v.id} ${W}x${H}: ${down}+${open} hides its ranks`)
        }
    }
})

test("the finish button and the top of the play stay in thumb's reach", () => {
  const l = layoutFor(390, 844, { top: 47, right: 0, bottom: 34, left: 0 }, variant("classic"))
  assert.equal(l.side, false)
  for (const b of l.buttons) assert.ok(b.w >= 44 && b.h >= 44 && b.y > 844 * 0.8)
  assert.ok(l.finish.y > 844 * 0.6)
})

test("a phone upright spreads its cards: every open card of a common column is a place a thumb can press", () => {
  for (const [W, H, inset, least] of [[390, 844, { top: 47, right: 0, bottom: 34, left: 0 }, 38], [320, 568, { ...none, top: 20 }, 26]] as const) {
    const l = layoutFor(W, H, inset, variant("classic"))
    const off = columnOffsets(l, 9, 3)
    for (let i = 4; i < 9; i++) assert.ok((off[i] as number) - (off[i - 1] as number) >= least, `${W}x${H}: ${((off[i] as number) - (off[i - 1] as number)).toFixed(1)} px`)
  }
})

test("a frame with no size yet still lays out: nothing negative", () => {
  for (const [W, H] of [[0, 0], [1, 1], [320, 0], [0, 568], [60, 60]] as const)
    for (const v of VARIANTS) {
      const l = layoutFor(W, H, { top: 47, right: 47, bottom: 34, left: 47 }, v)
      assert.ok(l.w > 0 && l.h > 0 && l.index > 0 && l.gap > 0 && l.burr.w > 0 && l.burr.h > 0, `${v.id} ${W}x${H}: ${JSON.stringify([l.w, l.h, l.burr])}`)
    }
})
