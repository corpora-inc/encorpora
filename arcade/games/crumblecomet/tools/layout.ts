#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool). The fullest of
// each, on purpose: the longest line, the longest names, both pieces of news.
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { PICTURES } from "../src/core/bakes.ts"
import { fullSave } from "../src/full.ts"
import { SAVE, type SaveData } from "../src/save.ts"
import { WARDROBE } from "../src/wardrobe.ts"

/** Weeks in: the two longest names are news, the oven is ready, and a hat with a long name is on. */
const later: SaveData = { ...SAVE.empty(), pics: SAVE.empty().pics.fill(2, 0, 27), walls: 118, buns: 260, caught: 128, seen: 1, cloud: "croissant", rests: 3, fresh: ["sky:morning", "turn:feast", "sky:cliffs", "turn:tower"] }
/** Every picture done, and the wall with the longest name put down half eaten. */
const full = fullSave()
const half: SaveData = { ...full, left: [{ id: "cake", seed: 5, hits: "1".repeat(40), drops: 2, crumbs: 60, treat: 0 }, ...full.left] }
/** Every look had: the oven gives a treat. */
const all: SaveData = { ...later, gifts: WARDROBE.items.filter((i) => i.earn).map((i) => `${i.shelf}:${i.id}`) }

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  /** On the card, its entrance over. */
  const settled = async (what: string) => {
    await w.see(what)
    for (let i = 0; i < 40 && !(await w.read<boolean>("document.getAnimations().every((a) => a.effect?.getTiming().iterations === Infinity || a.playState === 'finished')")); i++) await w.rest(100)
  }
  const start = async (id: string) => {
    await w.test(`T.start('${id}')`)
    await w.see(".hud:not([hidden])")
  }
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
  await w.test("T.longest(); T.win(12)")
  await settled(".round-card")
  await w.sweep("cleared")

  await w.seed(half)
  await w.sweep("title, a long name half crumbled")
  await w.tap(".tile.book")
  await w.see(".page-wall")
  // Round the whole book: every name there is, on its page.
  for (let i = 0; i < PICTURES.length / 5; i++) {
    await w.sweep(`pictures, ${await w.text(".page-name")}, ${await w.text(".page-count")}`)
    await w.tap(".turn.nxt")
    await w.rest(100)
  }
  await w.key("Escape")
  await start("tin-man")
  await w.test("T.fill()")
  await w.host("pause()")
  await w.sweep("in play, the longest name and the most crumbs")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu, the longest name")
  await w.key("Escape")

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.book")
  await w.see(".page-wall.locked")
  await w.sweep("pictures, some still to come")
  await w.key("Escape")
  await w.tap(".tile.looks")
  for (const [i, shelf] of ["hats", "comets", "birds"].entries()) {
    await w.tap(`.shelves .tab:nth-child(${i + 1})`)
    await w.see(`.shelves .tab.on:nth-child(${i + 1})`)
    await w.sweep(`looks, ${shelf}`)
  }
  await w.key("Escape")
  await start("robot")
  await w.host("pause()")
  await w.sweep("in play, birds and oven")
  await w.host("resume()")
  await w.test("T.longest(); T.win(12)")
  await settled(".round-card .offer")
  await w.sweep("cleared, news and oven")
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.rest(400)
  await w.host("pause()")
  await w.sweep("moment")
  await w.host("resume()")
  await w.see(".round-card")

  // A cutter's name comes out with its card; the news waits for the next.
  await w.seed(later)
  await start("tin-man")
  await w.test("T.longest(); T.win(12)")
  await settled(".round-card .offer")
  await w.sweep("cleared, what a cutter was")
  await start("train")
  await w.test("T.cold()")
  await settled(".round-card .news")
  await w.sweep("oven cold, news and oven")

  await w.seed(all)
  await start("robot")
  await w.test("T.win()")
  await settled(".round-card .offer")
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.rest(400)
  await w.host("pause()")
  await w.sweep("moment, a treat")
  await w.host("resume()")

  await w.seed({ ...later, fresh: [], pics: SAVE.empty().pics.fill(2, 0, 25) })
  await start("cake")
  await w.test("T.longest(); T.fill(); T.win(12)")
  await settled(".round-card .card-said")
  await w.sweep("cleared, a picture for the book")
  await start("train")
  await w.test("T.cold()")
  await settled(".round-card")
  await w.host("timeUp()")
  await settled(".end-card")
  await w.sweep("end")
})
