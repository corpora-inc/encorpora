// The title's dragon has a place of its own at every size, in every jar.

import assert from "node:assert/strict"
import { test } from "node:test"

import { JARS } from "../sim/jars.ts"
import { flightFor, layoutFor, type Rect, reachOf } from "./layout.ts"

/** The name, Play, the jar's name and the tiles, about where they stand in wide letters. */
const TITLES: readonly { readonly size: readonly [number, number]; readonly foot: number; readonly boxes: readonly Rect[] }[] = [
  { size: [320, 568], foot: 96, boxes: [{ x: 34, y: 128, w: 252, h: 58 }, { x: 66, y: 262, w: 188, h: 76 }, { x: 80, y: 344, w: 160, h: 24 }, { x: 20, y: 456, w: 280, h: 104 }] },
  { size: [390, 844], foot: 60, boxes: [{ x: 60, y: 220, w: 270, h: 62 }, { x: 95, y: 440, w: 200, h: 80 }, { x: 110, y: 528, w: 170, h: 24 }, { x: 20, y: 750, w: 350, h: 74 }] },
  { size: [768, 1024], foot: 60, boxes: [{ x: 134, y: 285, w: 505, h: 105 }, { x: 288, y: 596, w: 194, h: 84 }, { x: 300, y: 682, w: 168, h: 24 }, { x: 148, y: 932, w: 472, h: 76 }] },
  { size: [1280, 800], foot: 60, boxes: [{ x: 380, y: 140, w: 525, h: 110 }, { x: 544, y: 448, w: 194, h: 84 }, { x: 560, y: 534, w: 160, h: 24 }, { x: 190, y: 708, w: 232, h: 74 }, { x: 858, y: 708, w: 232, h: 74 }] },
  { size: [667, 331], foot: 0, boxes: [{ x: 8, y: 155, w: 264, h: 62 }, { x: 440, y: 96, w: 170, h: 58 }, { x: 415, y: 217, w: 118, h: 48 }, { x: 541, y: 217, w: 118, h: 48 }, { x: 415, y: 273, w: 118, h: 48 }, { x: 541, y: 273, w: 118, h: 48 }] },
  { size: [568, 276], foot: 0, boxes: [{ x: 10, y: 135, w: 218, h: 50 }, { x: 365, y: 80, w: 146, h: 56 }, { x: 316, y: 172, w: 118, h: 44 }, { x: 442, y: 172, w: 118, h: 44 }, { x: 316, y: 224, w: 118, h: 44 }, { x: 442, y: 224, w: 118, h: 44 }] },
]

test("nothing on the title lies over any place its dragon flies to, and it stays a dragon worth looking at", () => {
  for (const { size, foot, boxes } of TITLES) {
    for (const jar of JARS) {
      const layout = layoutFor(size[0], size[1], { top: 0, right: 0, bottom: foot, left: 0 }, jar)
      const flight = flightFor(jar, layout, boxes)
      const reach = reachOf(flight)
      const l = layout.ox + reach.l * layout.scale
      const r = layout.ox + reach.r * layout.scale
      const t = layout.oy + reach.t * layout.scale
      const b = layout.oy + reach.b * layout.scale
      const where = `${jar.name} at ${size.join("x")}: ${[l, t, r, b].map(Math.round)}`
      // In letters 6% wider too, and with a little air.
      for (const box of boxes) {
        const more = box.w * 0.03 + 2
        assert.ok(r <= box.x - more || l >= box.x + box.w + more || b <= box.y - 2 || t >= box.y + box.h + 2, `${where} is under ${Object.values(box)}`)
      }
      assert.ok(flight.size * layout.scale >= 44, `${where}: ${Math.round(flight.size * layout.scale)} px is too small`)
      assert.ok(t >= 0 && b <= size[1])
    }
  }
})

test("everything over the jar is inside the frame, clear of the rest, at every shape of screen", () => {
  for (let w = 320; w <= 1440; w += 38) {
    for (let h = 276; h <= 1200; h += 33) {
      for (const jar of JARS) {
        const l = layoutFor(w, h, { top: 0, right: 0, bottom: 0, left: 0 }, jar)
        const at = `${jar.name} at ${w}x${h}, ${l.mode}`
        for (const [name, b] of Object.entries({ menu: l.menu, score: l.score, next: l.next, power: l.power })) {
          assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h, `${name} leaves the frame: ${at}`)
        }
        assert.ok(l.score.x + l.score.w <= l.next.x || l.mode === "wide", `the score meets what is next: ${at}`)
        if (l.mode === "wide") assert.ok(l.menu.x + l.menu.w <= l.ox && l.next.x >= l.ox + jar.width * l.scale, `the columns meet the jar: ${at}`)
      }
    }
  }
})
