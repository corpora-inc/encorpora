#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool).
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { SAVE } from "../src/save.ts"

const later = SAVE.empty()
later.way = 359
later.blooms = later.blooms.map((_, i) => (i < 359 ? 1 + (i % 3) : 0))
later.holes = 160
later.rounds = 60
later.allBlooms = 330
later.aces = 20
later.hops = 12

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("in play")
  await w.test("T.strokes(9)")
  await w.sweep("in play, the snail offers")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".round-card")
  await w.rest(400)
  await w.sweep("round done")

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.gardens")
  await w.sweep("gardens")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.sweep("acorns")
  await w.tap(".turn.prev")
  await w.sweep("shells")
  await w.key("Escape")
  await w.tap(".tile.plants")
  await w.sweep("plants")
  await w.key("Escape")
  for (const garden of [1, 2, 3, 4, 5, 6, 7, 13, 15, 16, 19, 36]) {
    await w.test(`T.go(${garden * 9 + 6})`)
    await w.see(".hud:not([hidden])")
    await w.host("pause()")
    await w.sweep(`in play, garden ${garden + 1}`)
    await w.host("resume()")
    await w.test("T.win()")
    await w.see(".round-card")
  }
  await w.rest(400)
  await w.sweep("round done, basket")
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("moment")
  await w.host("resume()")
  await w.see(".round-card")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
