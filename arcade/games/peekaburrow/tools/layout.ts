#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
// What is measured, and how: arcade/parts/layout-tool.
//
//     node tools/layout.ts          (builds first)
//     node tools/layout.ts --wide   the same, in a wide font

import { type Walk, walkGame } from "../../../parts/layout-tool/index.ts"
import { twentieth } from "./twentieth.ts"

/** The marks of this game beside its pictures; a house and Nod are drawn on squares with clear edges, larger than what is drawn. */
const marks = "button .earn, button .price, button .tick, button .tile-sub, button .look-foot"
const loose = ".house, .nod-art"

const pilot = (w: Walk, who: "perfect" | "young" | null, pace = 0.06) => w.test(`T.pilot = ${JSON.stringify(who)}; T.pace = ${pace}`)
const playing = (w: Walk) => w.see(".hud:not([hidden])")
const carded = (w: Walk, kind: string) => w.see(`.screen.result .card.${kind}`, 120)

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700", marks, loose }, async (w) => {
  // Titles, lines and what is new come by chance: each card is looked at with the longest it can say.
  const longest = () => w.test("T.longest()")
  await w.see(".screen.home .play")
  await longest()
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await playing(w)
  await w.rest(500)
  await w.sweep("first hill")
  await w.host("pause()")
  await w.sweep("first hill, paused")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")
  await pilot(w, "perfect")
  await carded(w, "hill")
  await pilot(w, null)
  await w.rest(1100)
  await w.sweep("won")

  // Some twenty visits in.
  await w.seed(twentieth())
  await longest()
  await w.sweep("title, twentieth")
  await w.tap(".tile.hills")
  await w.see(".screen.hills")
  await w.rest(400)
  for (const n of [0, 4, 7]) {
    await w.tap(`.screen.hills [role=tab] >> nth=${n}`)
    await w.sweep(`hills ${n + 1}`)
  }
  await w.tap(".screen.hills [role=tab] >> nth=0")
  await w.tap(".moon-toggle")
  await w.sweep("hills by moonlight")
  await w.key("Escape")
  await w.tap(".tile.friends")
  await w.see(".screen.friends")
  await w.sweep("friends")
  await w.key("Escape")
  await w.tap(".tile.village")
  await w.see(".plot")
  await w.sweep("village")
  await w.tap(".plot >> nth=9")
  await w.see(".visit")
  await w.sweep("a family")
  await w.key("Escape")
  await w.tap(".screen.village [role=tab] >> nth=1")
  for (let i = 0; i < 4; i++) {
    if (i === 0 || i === 3) await w.sweep(`pictures ${i + 1}`)
    await w.tap(".turn.nxt")
  }
  await w.tap(".screen.village [role=tab] >> nth=2")
  await w.sweep("errands")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.see(".screen.looks")
  await w.rest(400)
  for (const n of [0, 1, 2]) {
    await w.tap(`.screen.looks [role=tab] >> nth=${n}`)
    await w.sweep(`looks ${n + 1}`)
  }
  await w.key("Escape")

  // The largest hill, threes, and a friend.
  await w.test("T.hill(48)")
  await playing(w)
  await pilot(w, "perfect", 0.12)
  await w.rest(2500)
  await pilot(w, null)
  await w.sweep("thirty-six doors")
  await w.test("T.hill(37)")
  await w.rest(700)
  await w.sweep("threes")
  await w.test("T.friend('nibble', 'large')")
  await w.rest(700)
  await w.sweep("with a friend")
  await pilot(w, "perfect")
  await carded(w, "match")
  await pilot(w, null)
  await w.rest(500)
  await w.sweep("match over")

  // The walk, until the lanterns are out; lit again by a right answer; out for good.
  await w.test("T.walk()")
  await playing(w)
  await w.sweep("the walk")
  await pilot(w, "young")
  await carded(w, "dark-card")
  await pilot(w, null)
  await w.sweep("lanterns out")
  await w.host("set({ next: 'correct' })")
  await w.tap(".dark-card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("moment, lit")
  await w.host("resume()")
  await playing(w)
  await pilot(w, "young")
  await carded(w, "walk")
  await pilot(w, null)
  await w.rest(400)
  await w.sweep("walk over")

  // Hills until a parcel comes; missed, and then the next one opened.
  for (const outcome of ["incorrect", "correct"] as const) {
    for (let i = 0; i < 4; i++) {
      await w.test("T.hill(1)")
      await playing(w)
      await pilot(w, "perfect")
      await carded(w, "hill")
      await pilot(w, null)
      if (await w.has(".card .offer")) break
    }
    await w.rest(1000)
    if (outcome === "correct") await w.sweep("won, parcel")
    await w.host(`set({ next: "${outcome}" })`)
    await w.tap(".card .offer")
    await w.see(".moment-card")
    await w.host("pause()")
    await w.sweep(outcome === "correct" ? "moment, present" : "moment, missed")
    await w.host("resume()")
    await carded(w, "hill")
    if (outcome === "correct") await w.sweep("won, present")
  }

  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
