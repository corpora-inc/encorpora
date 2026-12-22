#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool).
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { SAVE } from "../src/save.ts"

const later = SAVE.empty()
later.suns.fill(2)
later.suns.fill(0, 78)
later.seeds = 420
later.rounds = 160
later.chain = 12
later.seen = 4095
later.rests = 9
// The card at its fullest.
later.news = ["place:8", "find:21"]

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("in play")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".level-card")
  await w.rest(500)
  await w.sweep("won")
  await w.test("T.start(2)")
  await w.see(".sheet .how-panel")
  await w.sweep("a new thing")

  await w.seed(later)
  await w.sweep("title, later")
  for (const id of ["levels", "garden", "looks"]) {
    await w.tap(`.tile.${id}`)
    await w.sweep(id)
    await w.key("Escape")
  }
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.rest(900)
  await w.sweep("in play, later")
  await w.test("T.win()")
  await w.see(".level-card .offer")
  await w.rest(500)
  await w.sweep("won, basket and news")
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("moment")
  await w.host("resume()")
  await w.see(".level-card")
  await w.test("T.start(76)")
  await w.rest(900)
  await w.test("T.lose()")
  await w.see(".calm-card")
  await w.rest(500)
  await w.sweep("run out")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
