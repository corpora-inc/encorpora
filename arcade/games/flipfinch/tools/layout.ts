#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool).
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { FEATS } from "../src/core/feats.ts"
import { TOUR } from "../src/core/tour.ts"
import { SAVE } from "../src/save.ts"

const later = SAVE.empty()
later.won.fill(2)
later.feats = FEATS.map(() => 9)
later.games = 140
later.wins = 90
later.seen = 1
later.news = ["bird:rosehip", "feat:wide", "lattice:ebony", "garden:stars"]
const stopIn = (garden: string) => TOUR.findIndex((s) => s.garden === garden)

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("in play, 4 by 4")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.map")
  await w.sweep("gardens")
  await w.key("Escape")
  await w.tap(".tile.feathers")
  await w.tap(".leaf")
  await w.sweep("feathers")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.sweep("looks")
  await w.key("Escape")
  for (const garden of ["court", "walk", "great"]) {
    await w.test(`T.start(${stopIn(garden)})`)
    await w.see(".hud:not([hidden])")
    await w.test(`T.say("No perch for you. I go again.")`)
    await w.host("pause()")
    await w.sweep(`in play, ${garden}`)
    await w.host("resume()")
  }
  await w.test("T.start(0)")
  for (let i = 0; i < 60 && !(await w.has(".match-card")); i++) {
    await w.test("T.move()")
    await w.rest(500)
  }
  await w.see(".match-card")
  await w.rest(700)
  await w.sweep("the card")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
