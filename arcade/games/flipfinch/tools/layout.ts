#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool), each at its
// fullest: the longest words, two figures in every count, a tower nearly full.
// Nothing here is whatever chance brings: it would fit on one run and not the next.
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { deal, emptyLeft, type GardenId, gardenName, riddleAgain, RIDDLES, seat, turning } from "../src/core/board.ts"
import { FEATS } from "../src/core/feats.ts"
import { playOut, replay, rivalOf } from "../src/core/rivals.ts"
import { RIDDLE_STOP, riddleRound, TOUR } from "../src/core/tour.ts"
import { EVERY_VOICE } from "../src/game/voices.ts"
import { type Going, SAVE } from "../src/save.ts"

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
  const at = states.findLastIndex((s) => emptyLeft(s) >= 6 && s.turn === match.side && s.moves.length > 0)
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
/** A small match where the landing the hand shows turns birds along this one way. */
function lesson(dx: number, dy: number): Going {
  for (let seed = 1; seed < 400; seed++) {
    const match = playOut({ rival: "pud", garden: "sill", seed, side: 1, ease: 0, child: "careful" })
    for (const [n, s] of replay(match, "sill").entries()) {
      if (s.turn !== 1 || s.moves.length === 0 || s.passed || n === 0) continue
      const best = [...s.moves].sort((a, b) => turning(s, b).turned.length - turning(s, a).turned.length)[0] as number
      const { turned, ways } = turning(s, best)
      const near = turned[0] as number
      if (ways === 1 && (near % 4) - (best % 4) === dx && Math.floor(near / 4) - Math.floor(best / 4) === dy) return { stop: 0, wilds: 0, round: 0, match: { ...match.data(), moves: match.moves.slice(0, n), hints: 1 } }
    }
  }
  throw new Error(`no match shows ${dx}, ${dy}`)
}
/** What the sweep's own measure does not look at, asked each time the screen is sized: nothing over a bird, and no words at a card's edge. */
const WATCH = `
  const relayout = T.relayout
  const faults = T.faults = []
  T.relayout = () => {
    relayout()
    const at = innerWidth + "x" + innerHeight
    const box = (el) => el.getBoundingClientRect()
    for (const mark of document.querySelectorAll(".stop-mark")) {
      const bird = mark.parentElement.querySelector(".rival-art")
      if (bird && box(mark).left < box(bird).right - 1 && box(mark).bottom > box(bird).top + 1) faults.push(at + ": eggs over " + mark.parentElement.getAttribute("aria-label"))
    }
    for (const look of innerHeight < 420 ? document.querySelectorAll(".look canvas.swatch-art") : []) if (box(look).height < 48) faults.push(at + ": a look " + Math.round(box(look).height) + " px tall")
    for (const words of document.querySelectorAll(".look .earn, .look .price")) {
      const card = box(words.closest(".look"))
      if (box(words).left < card.left + 5 || box(words).right > card.right - 5) faults.push(at + ": " + words.textContent + " at the edge of its card")
    }
  }`

// Nothing earned yet: every look shows its price, and how far there is to go.
const early = SAVE.empty()
early.games = 5
early.wins = 5
// And a hundred matches in: three figures of three, beside a price.
const hundred = SAVE.empty()
hundred.games = 100
hundred.wins = 79
const puzzled = structuredClone(later)
puzzled.games = riddleRound(3)

const said = EVERY_VOICE.map((s) => s.replaceAll("{n}", "12"))
const talker = longest(TOUR.map((s) => `${rivalOf(s.rival).name} ${rivalOf(s.rival).kind} ${rivalOf(s.rival).manner}`))

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  const clear = async (screen: string) => {
    const faults = await w.read<string[]>("globalThis.arcadeTest.faults ?? ['nobody watched']")
    w.check(`${screen}: nothing over a bird, no words at an edge`, faults.length === 0, faults.join("; "))
  }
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

  // From whichever side the line runs, the hand is not on it: to be looked at.
  for (const [name, dx, dy] of [["to the left", -1, 0], ["to the right", 1, 0], ["up", 0, -1], ["down", 0, 1], ["to lower right", 1, 1], ["to upper left", -1, -1], ["to lower left", -1, 1], ["to upper right", 1, -1]] as const) {
    const first = SAVE.empty()
    first.going = [lesson(dx, dy)]
    await w.seed(first)
    await w.tap(".screen.home .play")
    await w.see(".hud:not([hidden])")
    await w.rest(1500)
    await w.host("pause()")
    await w.sweep(`the hand, ${name}`)
    await w.host("resume()")
  }

  for (const [when, save] of [["", early], [" a hundred in,", hundred]] as const) {
    await w.seed(save)
    await w.test(WATCH)
    for (const shelf of ["Finch", "Tower", "Sky"]) {
      if (shelf === "Finch") await w.tap(".tile.looks")
      else await w.tap(`.tab:nth-child(${shelf === "Tower" ? 2 : 3})`)
      await w.see(".look-grid")
      await w.sweep(`looks to earn,${when} ${shelf}`)
    }
    await clear(`looks${when}`)
  }

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.map")
  await w.see(".levels")
  await w.test(WATCH)
  await w.sweep("gardens")
  await w.tap(".page-head > :last-child")
  await w.sweep("gardens, the next page")
  await clear("gardens")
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

  await w.seed(puzzled)
  await w.sweep("title, a riddle next")
  await w.test(`T.start(${RIDDLE_STOP})`)
  await w.see(".hud:not([hidden])")
  // The door of the picture opens after a moment, and it stays for two more.
  await w.rest(1300)
  await w.host("pause()")
  await w.sweep("a riddle is set, the egg")
  await w.host("resume()")
  await w.rest(3200)
  await w.host("pause()")
  await w.sweep("a riddle")
  await w.host("resume()")
  await w.tap(".hint")
  await w.host("pause()")
  await w.sweep("a riddle, counted")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu, a riddle")
  await w.key("Escape")
  // Tried and missed: that place is shut.
  await w.test(`T.start(${RIDDLE_STOP}, undefined, ${riddleAgain(3, deal("riddle", 3).moves.find((m) => m !== RIDDLES[3][3]))})`)
  await w.rest(3200)
  await w.host("pause()")
  await w.sweep("a riddle, one place shut")
  await w.host("resume()")
  // One of the last six: the lamp counts for the other side. And the answer found.
  await w.test(`T.start(${RIDDLE_STOP}, ${riddleRound(12)})`)
  await w.rest(3200)
  await w.tap(".hint")
  await w.host("pause()")
  await w.sweep("a late riddle, counted")
  await w.host("resume()")
  await w.test("T.move()")
  await w.rest(1500)
  await w.host("pause()")
  await w.sweep("a riddle, found")
  await w.host("resume()")
  await w.see(".match-card.won", 40)
  await w.rest(700)
  await w.sweep("the card of a riddle")
  // The lamp at the start of a large tower waits; it does not look spent.
  await w.test(`T.start(${stopIn("great")})`)
  await w.rest(2500)
  await w.host("pause()")
  await w.sweep("the lamp, waiting")
  await w.host("resume()")

  await w.seed(playing)
  for (const garden of TOWERS) {
    await w.test(`T.start(${stopIn(garden)})`)
    await w.see(".hud:not([hidden])")
    await w.test(`T.say(${JSON.stringify(said[longest(said)])})`)
    await w.host("pause()")
    await w.sweep(`in play, ${garden}`)
    await w.host("resume()")
    await w.rest(500)
    if (garden === "great") {
      await w.tap(".hint")
      await w.rest(4000)
      await w.host("pause()")
      await w.sweep("a hint, great")
      await w.host("resume()")
    }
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
