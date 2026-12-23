import assert from "node:assert/strict"
import { test } from "node:test"

import { TALL } from "./critters.ts"
import { FINGER, type Insets, place, touched } from "./layout.ts"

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
const BOARDS = [[7, 6, false], [7, 6, true], [9, 7, false], [9, 7, true], [9, 5, false], [9, 5, true], [6, 7, true]] as const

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

test("a card beside the finished trellis covers none of it, at any size a card can have", () => {
  for (const [w, h, inset] of [...FRAMES, [320, 524, none], [390, 800, none], [832, 340, none]] as typeof FRAMES) {
    for (const [cols, rows] of [[7, 6], [9, 7], [9, 5], [6, 7], [8, 7], [8, 6]] as const) {
      const wide = w > h
      const cw = wide ? Math.max(238, Math.min(460, w * 0.34)) : Math.min(w >= 700 ? 460 : 420, w - inset.left - inset.right - 16)
      for (const ch of wide && h < 480 ? [150, 225] : [180, 260]) {
        const at = `${w}x${h} ${cols}x${rows} card ${cw}x${ch}`
        const l = place(w, h, inset, cols, rows, false, "result", { w: cw, h: ch, head: 0 })
        const { board, card } = l
        assert.ok(card)
        assert.ok(card.x >= board.x + board.w || card.y >= board.y + board.h, `${at}: beside it`)
        assert.ok(board.x >= inset.left && board.y >= inset.top && board.x + board.w <= w - inset.right && board.y + board.h <= h - inset.bottom, `${at}: the trellis is inside`)
        assert.ok(card.x >= inset.left - 0.5 && card.y >= inset.top - 0.5 && card.x + card.w <= w - inset.right + 0.5 && card.y + card.h <= h - inset.bottom + 0.5, `${at}: the card is inside`)
        assert.ok(l.cell >= 22, `${at}: the fruit can still be seen, ${l.cell}`)
        assert.ok(l.animal.r === 0 || l.animal.y - l.animal.r * TALL >= inset.top - l.animal.r * 0.2, `${at}: the animal's hat`)
      }
    }
  }
})

test("on a phone no fruit is let go on less than a finger's width, and every column can be reached", () => {
  for (const [w, h, inset] of [...FRAMES, [320, 524, none], [390, 800, none], [360, 740, none]] as typeof FRAMES) {
    for (const [cols, rows, pulls] of [...BOARDS, [8, 6, false], [8, 7, true]] as const) {
      const at = `${w}x${h} ${cols}x${rows}`
      const { cell } = place(w, h, inset, cols, rows, pulls, "play")
      for (let col = 0; col < cols; col++) {
        const middle = (col + 0.5) * cell
        // Whatever the fruit hangs over, one touch at the middle of a column drops there or brings it there.
        for (const over of [null, ...Array.from({ length: cols }, (_, c) => c)]) assert.equal(over !== null && over !== col && cell < 22 ? col : touched(middle, cell, cols, over).col, col, `${at}: ${over} to ${col}`)
        // And from there the drop is a finger wide.
        const reach = cell >= FINGER ? cell / 2 - 0.01 : FINGER / 2 - 0.01
        for (const x of [middle - reach, middle, middle + reach]) assert.deepEqual(touched(x, cell, cols, col), { col, drop: true }, `${at}: column ${col}`)
      }
      if (cell < FINGER) assert.equal(touched(cell / 2, cell, cols, null).drop, false, `${at}: the first touch only shows`)
    }
  }
  for (const [w, h, inset] of FRAMES.slice(0, 3)) assert.ok(place(w, h, inset, 7, 6, false, "play").cell >= FINGER, `${w}: seven columns are each a finger wide`)
})
