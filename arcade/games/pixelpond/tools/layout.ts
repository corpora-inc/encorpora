#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool).
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { LARGE, MIDDLE, SMALL } from "../src/core/pictures.ts"
import { wildId } from "../src/core/wild.ts"
import { SAVE, TAUGHT } from "../src/save.ts"

const later = SAVE.empty()
for (const p of [...SMALL, ...MIDDLE, ...LARGE.slice(0, 5)]) later.met[p.id] = 2
later.rounds = 97
later.glow = 150
later.rests = 2
later.koi = 3
later.wilds = 14
later.friends = Array.from({ length: 14 }, (_, i) => wildId(14 - i, i % 2 ? 8 : 10))
later.seen = TAUGHT
later.news = ["pond:deep", "pad:shell"]

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("the first pond")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".met-card")
  await w.rest(400)
  await w.sweep("met")

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.book")
  await w.sweep("book")
  await w.tap(".tab:nth-child(4)")
  await w.sweep("book, two kinds")
  await w.tap(".tab:last-child")
  await w.sweep("book, strangers met")
  await w.key("Escape")
  await w.tap(".tile.strangers")
  await w.sweep("strangers")
  await w.key("Escape")
  await w.tap(".tile.swim")
  await w.see(".swim-name")
  await w.sweep("friends together")
  await w.tap(".turn.nxt")
  await w.sweep("who will come")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.sweep("pads")
  await w.key("Escape")
  for (const [id, what] of [["shrimp", "five by five"], ["grebe", "eight by eight"], ["tigerkoi", "two kinds, eight by eight"], ["t2x10", "two kinds, ten by ten"], ["kingcrab", "ten by ten"]] as const) {
    await w.test(`T.start("${id}")`)
    await w.see(".tool.hint")
    await w.host("pause()")
    await w.sweep(what)
    await w.host("resume()")
  }
  await w.test("T.win()")
  await w.see(".met-card .offer")
  await w.rest(400)
  await w.sweep("met, with news and a basket")
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("moment")
  await w.host("resume()")
  await w.see(".met-card")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
