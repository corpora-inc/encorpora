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
later.run = 128
later.best = 134
// One firefly short of the last pond: its lock shows the longest count.
const almost = SAVE.empty()
almost.wins = [11, 11, 11, 7, 2, 0, 0, 0]
almost.games = 60
almost.seen = 1023
// The two cards with most on them, a move away: the last win before a silver
// moth, and a shared game that is half a firefly and sends the child on. Each
// has a basket and the longest names there are to tell.
const longest = ["trick:4", "pebble:corner", "guest:hedgehog"]
const winning = { ...later, wins: later.wins.with(0, 14), rests: 9, news: longest }
const sharing = {
  ...later,
  pond: 0,
  wins: later.wins.with(0, 1),
  shares: later.shares.with(0, 2),
  ties: later.ties.with(0, 1),
  rests: 9,
  news: longest,
  left: [{ pond: 0, first: 1 as const, match: { seed: 1, side: 0 as const, ease: 0, moves: [0, 1, 2, 4, 3, 5, 7, 6], undone: 0, hints: 0 } }],
}

/** Every bubble and every toad's eyes, at each size the walk looks at. */
const CLEAR = `(() => {
  const T = globalThis.arcadeTest
  if (T.over) return
  T.over = []
  const size = T.relayout
  T.relayout = () => {
    size()
    const bubble = document.querySelector(".bubble.on")
    if (!bubble || document.querySelector(".hud[hidden]")) return
    const b = bubble.getBoundingClientRect()
    const e = T.eyes()
    const w = Math.min(b.right, e.x + e.w) - Math.max(b.left, e.x)
    const h = Math.min(b.bottom, e.y + e.h) - Math.max(b.top, e.y)
    T.over.push({ at: innerWidth + "x" + innerHeight, by: w > 0 && h > 0 ? Math.round(w) + "x" + Math.round(h) : "" })
  }
})()`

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
  await w.test("T.win()")
  await w.see(".round-card")
  // Without motion it is three pictures in a row.
  await w.host("set({ reducedMotion: true })")
  await w.see(":root[data-calm]")
  await w.test("T.start(6)")
  await w.see(".sheet .how-panel")
  await w.rest(3200)
  await w.sweep("a rule, still")
  await w.tap(".sheet .primary")
  await w.host("set({ reducedMotion: false })")

  // The toad wants a pad: its eyes shine there.
  await w.seed({ ...almost, wins: almost.wins.with(0, 1), pond: 0, left: [{ pond: 0, first: 1, match: { seed: 7, side: 0, ease: 0, moves: [4, 0, 5, 3], undone: 0, hints: 0 } }] })
  await w.test("T.start(0)")
  await w.see(".hud:not([hidden])")
  await w.rest(1500)
  w.check("the toad looks at the pad it wants", (await w.read<string>("arcadeTest.state().wants.join()")) === "6")
  await w.sweep("the toad wants a pad")

  await w.seed(almost)
  await w.tap(".tile.ponds")
  await w.sweep("ponds, one locked")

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
    await w.test("T.wordy()")
    await w.host("pause()")
    await w.test(`${CLEAR}; T.over.length = 0`)
    await w.sweep(`in play, ${PONDS[i]?.id}`)
    // What is drawn on the canvas the sweep cannot see: the toad's eyes, which a child is told to watch.
    const over = await w.read<{ at: string; by: string }[]>("arcadeTest.over")
    w.check(`the bubble clears ${PONDS[i]?.toad}'s eyes at ${new Set(over.map((o) => o.at)).size} sizes`, new Set(over.map((o) => o.at)).size === 10 && over.every((o) => o.by === ""), JSON.stringify(over.filter((o) => o.by !== "")))
    await w.host("resume()")
    await w.test("T.win()")
    await w.see(".round-card")
    await w.rest(500)
  }

  await w.seed(sharing)
  await w.test("T.wordy(); T.start(0)")
  await w.see(".hud:not([hidden])")
  await w.test("T.press(8)")
  await w.see(".round-card.even .half")
  await w.see(".round-card .offer")
  await w.rest(500)
  await w.sweep("shared, fullest")
  await w.seed(winning)
  await w.test("T.wordy(); T.start(0); T.win()")
  await w.see(".round-card.won .offer")
  await w.rest(500)
  await w.sweep("won, fullest")
  // The trick a full lantern teaches, and the board of every kind, on the card.
  await w.seed({ ...later, wins: later.wins.with(0, 10), pond: 0 })
  // Held still in the middle of it, on the row and then on the card.
  await w.test("T.start(0); T.win()")
  await w.rest(850)
  await w.host("pause()")
  await w.sweep("the trick on the row")
  await w.host("resume()")
  await w.see(".round-card .trick")
  await w.rest(2500)
  await w.tap(".round-card .trick")
  await w.rest(330)
  await w.host("pause()")
  await w.sweep("won, a trick")
  await w.host("resume()")
  await w.seed({ ...later, rests: 9 })
  await w.test("T.start(6); T.win()")
  await w.see(".round-card")
  await w.rest(500)
  await w.sweep("won, nine ponds")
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
