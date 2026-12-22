import assert from "node:assert/strict"
import { test } from "node:test"

import { TALL } from "./critters.ts"
import { type Insets, place } from "./layout.ts"

const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
const FRAMES: readonly [number, number, Insets][] = [
  [320, 568, { ...none, top: 20 }],
  [390, 844, { ...none, top: 47, bottom: 34 }],
  [430, 932, none],
  [768, 1024, { ...none, top: 24, bottom: 20 }],
  [1024, 768, none],
  [1440, 900, none],
  [832, 384, { top: 0, right: 47, bottom: 21, left: 47 }],
  [667, 331, none],
  [568, 276, none],
  [800, 760, none],
]
const BOARDS = [[7, 6, false], [7, 6, true], [9, 7, false], [9, 7, true], [6, 7, true]] as const

test("in every frame the trellis, the animal and the buttons are inside and do not meet", () => {
  for (const [w, h, inset] of FRAMES) {
    for (const [cols, rows, pulls] of BOARDS) {
      const at = `${w}x${h} ${cols}x${rows}${pulls ? " pull" : ""}`
      const l = place(w, h, inset, cols, rows, pulls, "play")
      assert.ok(l.board.x >= inset.left && l.board.x + l.board.w <= w - inset.right, `${at}: across`)
      assert.ok(l.laneY - l.cell * 0.5 >= inset.top - 1, `${at}: the fruit in hand fits`)
      const foot = l.pull ? l.pull.y + l.pull.h : l.board.y + l.board.h
      if (l.wide) {
        assert.ok(foot <= h - inset.bottom, `${at}: down`)
        assert.ok(l.hud.w >= 56, `${at}: buttons' width ${l.hud.w}`)
        assert.ok(l.hud.x + l.hud.w <= w - inset.right + 0.5, `${at}: buttons inside`)
      } else assert.ok(foot <= l.hud.y + 1, `${at}: over the buttons`)
      assert.ok(l.animal.y - l.animal.r * TALL >= inset.top - l.animal.r * 0.2, `${at}: the animal's hat`)
      assert.ok(l.animal.r >= 26, `${at}: an animal big enough to know, ${l.animal.r}`)
      assert.ok(l.bubble.w >= 110, `${at}: room to speak, ${l.bubble.w}`)
    }
  }
})

test("the plain trellis is as big as the frame allows", () => {
  assert.ok(place(320, 568, FRAMES[0]?.[2] ?? none, 7, 6, false, "play").cell >= 40)
  assert.ok(place(390, 844, none, 7, 6, false, "play").cell >= 49)
  assert.ok(place(832, 384, FRAMES[6]?.[2] ?? none, 7, 6, false, "play").cell >= 44)
  assert.ok(place(768, 1024, none, 7, 6, false, "play").cell >= 90)
  assert.ok(place(1440, 900, none, 7, 6, false, "play").cell >= 100)
})
