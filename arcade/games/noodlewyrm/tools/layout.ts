#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool).
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { fullSave } from "../src/full.ts"

const later = { ...fullSave(), heat: "mild", news: ["garden:whirl", "noodle:tube", "guest:bowl"], rests: 0 }

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("in play")
  await w.host("resume()")
  // The first wish: a guest at the rim, the path on the soup, the hand on a pad.
  await w.test("T.wish()")
  await w.rest(200)
  await w.host("pause()")
  await w.sweep("in play, with a wish")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".round-card")
  await w.rest(400)
  await w.sweep("won")

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.gardens")
  await w.sweep("gardens")
  await w.key("Escape")
  await w.tap(".tile.guests")
  await w.sweep("guests")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.sweep("noodles")
  await w.key("Escape")
  for (let i = 0; i < 4 && !(await w.has(".card .offer")); i++) {
    await w.tap(i === 0 ? ".screen.home .play" : ".round-card .primary")
    await w.see(".hud:not([hidden])")
    await w.test("T.win()")
    await w.see(".round-card")
    if (i === 0) {
      await w.rest(400)
      await w.sweep("won, with news")
    }
  }
  await w.rest(400)
  await w.sweep("won, pot")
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
