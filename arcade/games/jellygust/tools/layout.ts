#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool).
//
//     node tools/layout.ts [--wide]
//
// Each screen is looked at when it is fullest: the longest name, the longest
// line, the most goals. Nothing here is left to which line chance picks.

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { FINDS } from "../src/core/finds.ts"
import { BEYOND, LEVELS, levelOf, PLACES, UNDER } from "../src/core/levels.ts"
import { ALL_SEEN } from "../src/game/seam.ts"
import { CARDS } from "../src/game/words.ts"
import { SAVE } from "../src/save.ts"

const longest = (list: readonly string[]) => list.reduce((best, x, i) => (x.length > (list[best] ?? "").length ? i : best), 0)
const FIND = longest(FINDS)
const PLACE = longest(PLACES.map((p) => p.name))
const SKY = longest(BEYOND.map((p) => p.name))
/** The level that asks for the most things at once; of several the last, so that nearly everything is owned by then and the basket has its longest word. */
const asks = (n: number) => {
  const l = levelOf(n)
  return [l.mist.some((m) => m > 0), l.kites.length > 0, l.sleepers.length > 0, l.basket !== null, l.bells.length > 0, l.clocks.length > 0].filter(Boolean).length
}
const MOST = Array.from({ length: LEVELS }, (_, n) => n).reduce((best, n) => (asks(n) >= asks(best) ? n : best), 0)

const later = SAVE.empty()
later.suns.fill(2)
later.suns.fill(0, MOST)
later.seeds = 420
later.rounds = 160
later.chain = 12
later.seen = ALL_SEEN
later.rests = 9
later.news = ["place:8", `find:${FIND}`]

/** Under the sky with the longest name, with a level of three figures. */
const all = SAVE.empty()
all.suns.fill(3)
all.far = UNDER * SKY + 3
all.seeds = 1e5
all.rounds = 500
all.chain = 24
all.seen = ALL_SEEN

/** Seconds for the last chain and the cheer, on a machine that draws slowly. */
const SLOW = 30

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
  await w.see(".hud:not([hidden])")
  await w.test("T.win()")
  await w.see(".level-card", SLOW)
  await w.test(`T.fullest(["find:0"])`)
  await w.sweep("won")
  await w.test("T.start(2)")
  await w.see(".sheet .how-panel")
  await w.sweep("a new thing")
  // With reduced motion the picture is three, side by side.
  await w.host("set({ reducedMotion: true })")
  await w.test("T.start(3)")
  await w.see(".sheet .how-panel + .how-panel")
  await w.sweep("a new thing, still")
  await w.host("set({ reducedMotion: false })")

  await w.seed(later)
  await w.see(".tile.gardens .tile-sub")
  await w.sweep("title, later")
  for (const id of ["gardens", "garden", "looks"]) {
    await w.tap(`.tile.${id}`)
    await w.see(`.screen.${id}`)
    await w.sweep(id)
    await w.key("Escape")
    await w.see(".screen.home")
  }
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.rest(900)
  await w.sweep("in play, most goals")
  await w.test("T.lose()")
  await w.see(".calm-card .offer", SLOW)
  await w.test("T.fullest([])")
  await w.see(".calm-card .offer")
  await w.sweep("run out")
  await w.test(`T.start(${MOST})`)
  await w.rest(900)
  await w.test("T.win()")
  await w.see(".level-card:not(.calm-card) .offer", SLOW)
  await w.test(`T.fullest(["place:${PLACE}", "find:${FIND}"])`)
  await w.see(".level-card .offer")
  await w.sweep("won, basket and news")
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  w.check("every kite is here, so the basket says its longest word", (await w.text(".moment-word")) === CARDS.seeds)
  await w.host("pause()")
  await w.sweep("moment")
  await w.host("resume()")
  await w.see(".level-card")

  // The gardens' own ideas in play: the sign with the gust next, and the gust itself, held still. Then each sky.
  for (const [level, name, blow] of [[3, "gust", true], [41, "bells", true], [57, "dusk", true], [73, "moon", true], ...BEYOND.map((s, i) => [LEVELS + 1 + i * UNDER + 5, s.id, i % 3 === 0] as const)] as const) {
    await w.test(`T.start(${level - 1})`)
    await w.see(".hud:not([hidden])")
    await w.rest(1000)
    await w.test("T.windy()")
    await w.sweep(`${name}, gust next`)
    if (!blow) continue
    await w.test("T.go()")
    await w.rest(420)
    await w.host("pause()")
    await w.sweep(`${name}, blowing`)
    await w.host("resume()")
  }

  await w.seed(all)
  await w.see(".tile.gardens .tile-sub")
  await w.sweep("title, everything")
  await w.tap(".tile.gardens")
  await w.see(".screen.gardens")
  await w.sweep("past the last garden")
  for (let p = PLACES.length; p > PLACE; p--) await w.tap(".turn.prev")
  w.check("the garden with the longest name is up", (await w.text(".page-name")) === PLACES[PLACE]?.name)
  await w.sweep("gardens, every sun")
  await w.key("Escape")
  await w.see(".screen.home")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.rest(900)
  await w.sweep("in play, longest name")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu, longest name")
  await w.test("Object.assign(T.visit, { levels: 24, suns: 48, finds: 12, freed: 12345 })")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
