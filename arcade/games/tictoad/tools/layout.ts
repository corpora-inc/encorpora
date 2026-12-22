#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool).
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { PONDS } from "../src/core/ponds.ts"
import { SAVE } from "../src/save.ts"

const later = SAVE.empty()
later.wins = PONDS.map((_, i) => (i < 6 ? 12 : 3))
later.games = 140
later.seen = 1023
later.moons = 127
later.pebbles = 0b101111111111
// The card at its fullest.
later.news = ["pond:7", "guest:hedgehog", "trick:4", "pebble:comeback"]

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
  await w.rest(400)
  await w.sweep("won")

  // A new rule is shown before the first game that has it.
  await w.test("T.start(1)")
  await w.see(".sheet .how-panel")
  await w.sweep("a rule")
  await w.tap(".sheet .primary")
  await w.see(".hud:not([hidden])")

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.pebbles")
  await w.sweep("pebbles")
  await w.tap(".tab:last-child")
  await w.sweep("visitors")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.sweep("flowers")
  await w.tap(".tab:last-child")
  await w.sweep("hats")
  await w.key("Escape")
  await w.tap(".tile.ponds")
  await w.sweep("ponds")
  await w.key("Escape")
  for (const i of PONDS.keys()) {
    await w.test(`T.start(${i})`)
    await w.see(".hud:not([hidden])")
    await w.host("pause()")
    await w.sweep(`in play, ${PONDS[i]?.id}`)
    await w.host("resume()")
    await w.test("T.win()")
    await w.see(".round-card")
    await w.rest(500)
  }
  await w.sweep("won, basket")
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
