#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool).
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { PIECES } from "../src/core/fort.ts"
import { RIVAL_IDS } from "../src/core/rivals.ts"
import { YARDS } from "../src/core/yards.ts"
import { SAVE } from "../src/save.ts"

const later = SAVE.empty()
later.wins = YARDS.map(() => 12)
later.rounds = YARDS.map(() => 20)
later.hits = 900
later.snow = 9000
later.fort = PIECES.map((p) => p.id)
later.tricks = 2 ** 16 - 1
later.met = [...RIVAL_IDS]
later.seen = 63
/** A card at its fullest: news, two pieces to pick from, a parcel. */
const full = SAVE.empty()
full.snow = 60
full.rests = 9
full.news = ["look:hat:holly", "trick:long"]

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
  await w.see(".round-card")
  await w.rest(500)
  await w.sweep("won")

  await w.seed(full)
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.test("T.win()")
  await w.see(".round-card")
  await w.rest(500)
  await w.sweep("won, fullest")
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("moment")
  await w.host("resume()")
  await w.see(".round-card")

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.yards")
  await w.sweep("yards")
  await w.key("Escape")
  await w.tap(".tile.tree")
  await w.sweep("the tree")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.sweep("creatures")
  await w.tap(".tab:nth-child(2)")
  await w.sweep("hats")
  await w.tap(".tab:last-child")
  await w.sweep("snowballs")
  await w.key("Escape")
  for (const [i, y] of YARDS.entries()) {
    await w.test(`T.start(${i})`)
    await w.see(".hud:not([hidden])")
    await w.host("pause()")
    await w.sweep(`in play, ${y.id}`)
    await w.host("resume()")
  }
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
