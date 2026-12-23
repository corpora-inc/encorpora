#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool). What the game picks
// by chance (a card's words, who stands where, which present) is set here to
// the longest, the tallest and the fullest there is, so that a run that passes
// passes again.
//
//     node tools/layout.ts [--wide]

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { PIECES } from "../src/core/fort.ts"
import { RIVAL_IDS } from "../src/core/rivals.ts"
import { TRICKS } from "../src/core/tricks.ts"
import { YARDS } from "../src/core/yards.ts"
import { ENDING, FULL } from "../src/game/words.ts"
import { SAVE } from "../src/save.ts"
import { WARDROBE } from "../src/wardrobe.ts"

const longest = (list: readonly string[]): string => [...list].sort((a, b) => b.length - a.length)[0] as string
/** The longest line, and the line with the longest word: either may be the one that does not fit. */
const worst = (list: readonly string[]): string[] => [...new Set([longest(list), [...list].sort((a, b) => longest(b.split(" ")).length - longest(a.split(" ")).length)[0] as string])]
const named = <T extends { readonly name: string }>(list: readonly T[]): T => list.find((x) => x.name === longest(list.map((y) => y.name))) as T
const longYard = YARDS.indexOf(named(YARDS))
/** The yard with the most hits to win, for the fullest row of them. */
const mostHits = YARDS.findIndex((y) => y.goal === Math.max(...YARDS.map((z) => z.goal)))
const looks = [...WARDROBE.items].filter((i) => i.earn !== null)
const keyOf = (i: { readonly shelf: string; readonly id: string }) => `${i.shelf}:${i.id}`
const NEWS = [`yard:${longYard}`, `trick:${named(TRICKS).id}`, `look:${keyOf(named(looks))}`]

const later = SAVE.empty()
later.wins = YARDS.map(() => 12)
later.rounds = YARDS.map(() => 20)
later.hits = 900
later.snow = 9000
later.fort = PIECES.map((p) => p.id)
later.tricks = 2 ** 16 - 1
later.met = [...RIVAL_IDS]
later.seen = 63
later.news = NEWS
// The main button of the card names the yard played least: the longest name.
later.rounds[longYard] = 19
/** A card at its fullest: news, two pieces to pick from, a parcel. */
const full = SAVE.empty()
full.snow = 60
full.rests = 9
full.news = NEWS
// The next present is the one with the longest name that can be in it.
for (const last of [...looks].sort((a, b) => b.name.length - a.name.length)) {
  full.gifts = looks.filter((i) => i !== last).map(keyOf)
  if (WARDROBE.nextGift(full, new Set())) break
}

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700", marks: ".flags i" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("in play")
  await w.host("resume()")
  // Down behind the wall; and the hand of a lesson, which is up by now.
  await w.test("T.round().duck(9)")
  await w.rest(400)
  await w.host("pause()")
  await w.sweep("ducked")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  // On a phone on its side the lesson stands beside the buttons, and the card is well inside the frame.
  await w.check("the menu leaves room round it", (await w.read<number>('Math.min(document.querySelector(".sheet-card").getBoundingClientRect().top, innerHeight - document.querySelector(".sheet-card").getBoundingClientRect().bottom)')) >= 8)
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".round-card")
  await w.rest(500)
  await w.sweep("won")
  await w.key("Escape")
  for (const shelf of [1, 2, 3]) {
    await w.see(".screen.home .tile.looks")
    await w.tap(".tile.looks")
    await w.tap(`.tab:nth-child(${shelf})`)
    await w.sweep(`looks to earn, ${shelf}`)
    await w.key("Escape")
  }

  await w.seed(full)
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.test("T.win()")
  await w.see(".round-card")
  await w.rest(500)
  await w.sweep("won, fullest")
  for (const winner of [1, 2, 3] as const)
    for (const words of worst(winner === 1 ? [...ENDING[1], ...FULL] : ENDING[winner])) {
      await w.test(`T.card(${winner}, ${JSON.stringify(words)})`)
      await w.sweep(`card, ${words}`)
    }
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("moment")
  await w.host("resume()")
  await w.see(".round-card")
  await w.seed(full)
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.test("T.win()")
  await w.see(".card .offer")
  await w.host("set({ next: 'incorrect' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("moment, tied")
  await w.host("resume()")
  await w.see(".round-card")

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.yards")
  await w.sweep("yards")
  await w.key("Escape")
  await w.tap(".tile.tree")
  await w.sweep("the tree")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.sweep("creatures")
  await w.tap(".tab:nth-child(2)")
  await w.sweep("hats")
  await w.tap(".tab:last-child")
  await w.sweep("snowballs")
  await w.key("Escape")
  for (const [i, y] of YARDS.entries()) {
    await w.test(`T.start(${i}, 7)`)
    await w.see(".hud:not([hidden])")
    await w.host("pause()")
    await w.sweep(`in play, ${y.id}`)
    // The fort is whole in the frame, at every size, and clear of the buttons.
    await w.test("T.fort(true)")
    await w.sweep(`fort, ${y.id}`)
    await w.test("T.fort(false)")
    await w.host("resume()")
  }
  // The tallest up on the hill, the smallest on the lawn, and each side one hit from the end.
  await w.test(`T.start(${mostHits}, 7); T.crowd(["mole", "moose", "heron"])`)
  await w.host("pause()")
  await w.sweep("in play, fullest")
  await w.host("resume()")
  await w.test("T.win()")
  await w.see(".round-card")
  await w.rest(500)
  await w.sweep("won, three new")
  await w.test(`T.start(${longYard}, 7)`)
  await w.key("ArrowUp")
  await w.key("Escape")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu, by keys")
  await w.key("Escape")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
