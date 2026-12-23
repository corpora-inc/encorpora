#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool), each at its
// fullest: the longest words, two figures in every count, a tower nearly full.
// Nothing here is whatever chance brings: it would fit on one run and not the next.
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { emptyLeft, type GardenId, gardenName, seat } from "../src/core/board.ts"
import { FEATS } from "../src/core/feats.ts"
import { playOut, replay, rivalOf } from "../src/core/rivals.ts"
import { TOUR } from "../src/core/tour.ts"
import { AGAIN, HELLO, KEPT, STUCK, TOOK, TURNED } from "../src/game/lines.ts"
import { SAVE } from "../src/save.ts"

/** Where the longest of these is. */
const longest = (list: readonly string[]) => list.reduce((best, s, i) => (s.length > (list[best] as string).length ? i : best), 0)
const TOWERS: readonly GardenId[] = ["court", "walk", "great"]
const stopIn = (garden: GardenId) => TOUR.findIndex((s) => s.garden === garden)

/** A match in this tower with a few places left, and the child to move. */
function nearlyFull(garden: GardenId) {
  const stop = stopIn(garden)
  const seed = 7
  const match = playOut({ ...(TOUR[stop] as (typeof TOUR)[number]), seed, side: seat(garden, seed), ease: 0, child: "middle" })
  const states = replay(match, garden)
  const at = states.findLastIndex((s) => emptyLeft(s) >= 4 && s.turn === match.side && s.moves.length > 0)
  return { stop, wilds: 0, round: 0, match: { ...match.data(), moves: match.moves.slice(0, at) } }
}

// Play leads to the stop with the most to say, and the next match brings the basket.
const next = longest(TOUR.map((s) => `${rivalOf(s.rival).name}, ${gardenName(s.garden)}`))
const later = SAVE.empty()
later.won.fill(2)
later.won[next] = 0
later.feats = FEATS.map(() => 4)
later.games = 140
later.wins = 90
later.seen = 3
later.rests = 2
const playing = structuredClone(later)
playing.going = TOWERS.map(nearlyFull)
// Nothing earned yet: every look shows its price, and how far there is to go.
const early = SAVE.empty()
early.games = 5
early.wins = 5

const said = [...Object.values(HELLO).flat(), ...TURNED, ...TOOK, ...KEPT, ...STUCK, ...AGAIN].map((s) => s.replaceAll("{n}", "12"))
const talker = longest(TOUR.map((s) => `${rivalOf(s.rival).name} ${rivalOf(s.rival).kind} ${rivalOf(s.rival).manner}`))

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".tile.feathers")
  await w.see(".feathers-grid")
  await w.sweep("feathers, first")
  await w.key("Escape")
  await w.see(".screen.home .play")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("in play, 4 by 4")
  await w.host("resume()")
  await w.test(`T.start(${talker})`)
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")

  await w.seed(early)
  for (const shelf of ["Finch", "Tower", "Sky"]) {
    if (shelf === "Finch") await w.tap(".tile.looks")
    else await w.tap(`.tab:nth-child(${shelf === "Tower" ? 2 : 3})`)
    await w.see(".look-grid")
    await w.sweep(`looks to earn, ${shelf}`)
  }

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.map")
  await w.see(".levels")
  await w.sweep("gardens")
  await w.key("Escape")
  await w.see(".screen.home .play")
  await w.tap(".tile.feathers")
  await w.see(".feathers-grid")
  await w.tap(`.leaf:nth-child(${longest(FEATS.map((f) => f.say)) + 1})`)
  await w.see(".leaf.chosen")
  await w.sweep("feathers")
  await w.key("Escape")
  await w.see(".screen.home .play")
  await w.tap(".tile.looks")
  await w.see(".look-grid")
  await w.sweep("looks")
  await w.key("Escape")

  await w.seed(playing)
  for (const garden of TOWERS) {
    await w.test(`T.start(${stopIn(garden)})`)
    await w.see(".hud:not([hidden])")
    await w.test(`T.say(${JSON.stringify(said[longest(said)])})`)
    await w.host("pause()")
    await w.sweep(`in play, ${garden}`)
    await w.host("resume()")
  }
  await w.test("T.start(0)")
  for (let i = 0; i < 60 && !(await w.has(".match-card")); i++) {
    await w.test("T.move()")
    await w.rest(500)
  }
  await w.see(".match-card .offer")
  await w.rest(700)
  for (const how of ["lost", "won"]) {
    await w.test(`T.fullest("${how}")`)
    await w.see(`.match-card.${how} .offer`)
    await w.sweep(`the card, ${how}`)
  }
  await w.host("set({ next: 'correct' })")
  await w.tap(".match-card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("the basket, open")
  await w.host("resume()")
  await w.see(".match-card")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
