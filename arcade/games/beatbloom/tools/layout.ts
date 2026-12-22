#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool).
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { fullSave } from "../src/full.ts"

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("the first bed")
  await w.host("resume()")
  await w.key("Escape")

  await w.seed(fullSave())
  await w.sweep("title, later")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("a full bed, every tool")
  await w.host("resume()")
  await w.key("Escape")
  await w.tap(".tile.friends")
  await w.sweep("dancers")
  await w.key("Escape")
  await w.tap(".tile.pots")
  await w.sweep("pots, and a packet")
  await w.host("set({ next: 'correct' })")
  await w.tap(".offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("it grew")
  await w.host("resume()")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
