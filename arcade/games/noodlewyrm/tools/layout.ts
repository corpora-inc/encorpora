#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool), each at its
// fullest: the longest names, the widest numbers, a card with news and a pot.
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { earlySave, widestSave } from "../src/full.ts"

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=12345" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  // Everything still locked: the goals are on the cards.
  await w.tap(".tile.gardens")
  await w.see(".screen.gardens")
  await w.sweep("gardens, first")
  await w.tap(".tab:nth-child(2)")
  await w.see(".levels.few")
  await w.sweep("other bowls, first")
  await w.key("Escape")
  await w.tap(".tile.guests")
  await w.see(".screen.guests")
  await w.sweep("guests, first")
  await w.key("Escape")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("in play")
  await w.host("resume()")

  // The first wish: a guest at the rim, the path on the soup, the hand on a pad.
  await w.seed(earlySave())
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.test("T.wish()")
  await w.rest(200)
  await w.host("pause()")
  await w.sweep("in play, with a wish")
  // It comes true, and the guest is over the soup.
  await w.test("T.grant(0, 1.1)")
  await w.sweep("a wish come true")
  await w.host("resume()")
  // Here, where a bump ends nothing: with peppers in the run may be over before the menu is up.
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")

  await w.seed(widestSave())
  await w.sweep("title, later")
  await w.tap(".tile.gardens")
  await w.see(".screen.gardens")
  await w.sweep("gardens")
  await w.tap(".tab:nth-child(2)")
  await w.see(".levels.few")
  await w.sweep("other bowls")
  await w.key("Escape")
  await w.tap(".tile.guests")
  await w.see(".screen.guests")
  await w.sweep("guests")
  await w.key("Escape")
  await w.tap(".tile.looks")
  for (const [i, shelf] of ["noodle", "hat", "bowl"].entries()) {
    await w.tap(`.tab:nth-child(${i + 1})`)
    await w.see(`.look-grid.${shelf}`)
    await w.sweep(`looks, ${shelf}`)
  }
  await w.key("Escape")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  // The bar is held clear of the wish's place at every size, with a guest there or not (`relayout`).
  await w.host("pause()")
  await w.test("T.long()")
  await w.sweep("in play, long")
  await w.host("resume()")
  await w.test("T.win()")
  await w.see(".round-card .offer")
  await w.rest(400)
  await w.sweep("won, with news")
  await w.test("T.fullest()")
  await w.sweep("won, at its fullest")
  await w.host("set({ next: 'incorrect' })")
  await w.tap(".card .offer")
  await w.see(".moment-card.soft")
  await w.host("pause()")
  await w.sweep("moment, the lid stays on")
  await w.host("resume()")

  // The next look a pot gives here has the longest name of all.
  await w.seed(widestSave())
  await w.host("set({ next: 'correct' })")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.test("T.win()")
  await w.see(".round-card .offer")
  await w.tap(".card .offer")
  await w.see(".moment-card.good")
  await w.host("pause()")
  await w.sweep("moment, a look")
  await w.host("resume()")
  await w.see(".round-card")
  await w.test("T.busy()")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
