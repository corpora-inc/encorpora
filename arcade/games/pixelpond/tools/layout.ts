#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool). Each is walked at
// its worst, chosen here and never by chance: the longest name, line and news
// there are, the pond whose numbers stand deepest, the pads whose goals and
// prices take most room, everyone met.
//
//     node tools/layout.ts [--wide]

import { type Walk, walkGame } from "../../../parts/layout-tool/index.ts"
import { cluesOf } from "../src/core/logic.ts"
import { kindsOf, LARGE, MIDDLE, PICTURES, SMALL, TWO } from "../src/core/pictures.ts"
import { PONDS } from "../src/core/ponds.ts"
import { wildId } from "../src/core/wild.ts"
import { fullSave } from "../src/full.ts"
import { GATHERINGS } from "../src/game/gather.ts"
import { BACK, CLEAN, FOUND, LIT, NEW, UNAIDED, WOKEN } from "../src/game/words.ts"
import { SAVE, TAUGHT } from "../src/save.ts"
import { WARDROBE } from "../src/wardrobe.ts"

const longest = <T>(list: readonly T[], name: (t: T) => string): T => [...list].sort((a, b) => name(b).length - name(a).length)[0] as T
const pondName = longest(PONDS, (p) => p.name).name
const creature = longest(PICTURES, (p) => p.name)
const line = longest([...CLEAN, ...UNAIDED, ...LIT, ...WOKEN, ...FOUND, ...NEW, ...BACK], (l) => l)
const news = [
  ...PONDS.map((p) => ({ key: `pond:${p.id}`, name: p.name })),
  ...GATHERINGS.map((p) => ({ key: `swim:${p.id}`, name: p.name })),
  ...WARDROBE.items.map((p) => ({ key: `pad:${p.id}`, name: p.name })),
].sort((a, b) => b.name.length - a.name.length).slice(0, 2).map((x) => x.key)
const swim = longest(GATHERINGS, (g) => g.name).name
const deepest = (list: typeof PICTURES) => [...list].sort((a, b) => numbers(b) - numbers(a))[0] as (typeof PICTURES)[number]
/** How many numbers stand over the board and beside it, at the most. */
function numbers(p: (typeof PICTURES)[number]): number {
  const { rows, cols } = cluesOf(p.rows.length, kindsOf(p))
  return Math.max(...rows.map((c) => c.length)) + Math.max(...cols.map((c) => c.length))
}

/** A child half way: three pads still to earn, their goals as wide as they get, and the pond with the longest name. */
const later = SAVE.empty()
for (const p of [...SMALL, ...MIDDLE, ...LARGE.slice(0, 5)]) later.met[p.id] = 2
later.rounds = 99
later.glow = 189
later.rests = 2
later.koi = 3
later.wilds = 14
later.friends = Array.from({ length: 14 }, (_, i) => wildId(14 - i, i % 2 ? 8 : 10))
later.seen = TAUGHT

/** What the measuring does not ask: nothing on a card stands outside it. 5 px are for what bobs. A logged error fails the walk. */
const CARDS = `void (() => {
  const T = globalThis.arcadeTest
  const { relayout } = T
  T.relayout = () => {
    relayout()
    setTimeout(() => {
      for (const card of document.querySelectorAll(".card, .moment-card, .sheet-card")) {
        const c = card.getBoundingClientRect()
        for (const el of card.querySelectorAll("*")) {
          const r = el.getBoundingClientRect()
          if (r.width > 0 && (r.left < c.left - 5 || r.right > c.right + 5 || r.top < c.top - 5 || r.bottom > c.bottom + 5)) console.error("out of its card at " + innerWidth + "x" + innerHeight + ": " + (el.textContent || el.className))
        }
      }
    }, 160)
  }
})()`

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w: Walk) => {
  const seed = async (save: unknown) => {
    await w.seed(save)
    await w.read(CARDS)
  }
  await w.see(".screen.home .play")
  await w.read(CARDS)
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.host("pause()")
  await w.sweep("the first pond")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu, first pond")
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".met-card")
  await w.rest(400)
  await w.sweep("met")

  await seed(later)
  w.check("the title shows the pond with the longest name", (await w.text(".play-sub")) === pondName, await w.text(".play-sub"))
  await w.sweep("title, later")
  await w.tap(".tile.book")
  await w.see(".leaves")
  await w.sweep("book")
  for (const [n, what] of [[2, "book, eights"], [3, "book, tens"], [4, "book, two kinds"], [5, "book, strangers met"]] as const) {
    await w.tap(`.tab:nth-child(${n})`)
    await w.see(`.tab.on:nth-child(${n})`)
    await w.sweep(what)
  }
  await w.key("Escape")
  await w.tap(".tile.strangers")
  await w.see(".sizes-grid")
  await w.sweep("strangers")
  await w.key("Escape")
  await w.tap(".tile.swim")
  await w.see(".swim-name")
  await w.sweep("friends together")
  await w.tap(".turn.nxt")
  await w.see(".swim-name small")
  await w.sweep("who will come")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.see(".look-grid")
  w.check("pads still to earn, with their prices", (await w.read<number>('document.querySelectorAll(".look .earn").length')) >= 2)
  await w.sweep("pads")
  await w.key("Escape")
  for (const [p, what] of [[deepest(SMALL), "five by five"], [deepest(MIDDLE), "eight by eight"], [deepest(LARGE), "ten by ten"], [deepest(TWO), "two kinds"], [{ id: "u2x10" }, "two kinds, ten by ten"], [{ id: "s2x10" }, "numbers asleep"], [{ id: "q4x8" }, "numbers asleep and in rings"]] as const) {
    await w.test(`T.start("${p.id}")`)
    await w.see(".tool.hint")
    await w.host("pause()")
    await w.sweep(what)
    await w.host("resume()")
  }
  // One stroke, from the press to rest: laid out, planted as the finger lifts, and lying still.
  await w.test('T.start("grebe")')
  await w.see(".tool.hint")
  await w.rest(600)
  for (const [cells, up, what] of [[[42], false, "a stroke, pressed"], [[43, 44, 45], false, "a stroke, half way"], [[], true, "a stroke, lifted"]] as const) {
    await w.test(`T.finger(${JSON.stringify(cells)}, ${up})`)
    await w.rest(what === "a stroke, lifted" ? 60 : 30)
    await w.host("pause()")
    await w.sweep(what)
    await w.host("resume()")
  }
  await w.rest(900)
  await w.host("pause()")
  await w.sweep("a stroke, at rest")
  await w.host("resume()")
  // A firefly asleep, one that stirs, and one that wakes.
  await w.test('T.start("koi"); T.doze()')
  await w.see(".fly.dozed")
  await w.rest(1000)
  for (const [cls, what] of [["stirs", "a firefly stirs"], ["woke", "a firefly wakes"]] as const) {
    await w.test(`T.until("${cls}")`)
    await w.see(`.fly.${cls}`)
    await w.rest(260)
    await w.host("pause()")
    await w.sweep(what)
    await w.host("resume()")
  }
  // Every shore, behind the fullest bar.
  await w.test('T.start("grebe")')
  await w.see(".tool.hint")
  await w.host("pause()")
  for (const { id, name } of PONDS) {
    await w.test(`T.shore("${id}")`)
    await w.sweep(`shore, ${name}`)
  }
  await w.host("resume()")
  // The best moment, in the middle of a bend and on the way home.
  for (const [id, what] of [["spark", "star"], ["frog", "frog"], ["dragonfly", "dragonfly"], ["koi", "koi"], ["v3x10", "stranger"], ["u4x8", "stranger of two kinds"]] as const) {
    await w.test(`T.start("${id}")`)
    await w.see(".hud:not([hidden])")
    await w.test("T.win()")
    await w.rest(1500)
    await w.host("pause()")
    await w.sweep(`${what} awake`)
    await w.host("resume()")
    await w.rest(1150)
    await w.host("pause()")
    await w.sweep(`${what} going home`)
    await w.host("resume()")
    await w.see(".met-card")
  }
  await w.test('T.start("grebe")')
  await w.see(".tool.hint")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".met-card .offer")
  await w.test(`T.card(${JSON.stringify(creature.id)}, ${JSON.stringify(line)}, ${JSON.stringify(news)})`)
  await w.see(".met-card .news:nth-child(2)")
  await w.see(".met-card .offer")
  await w.rest(1000)
  await w.sweep("met, with news and a basket")
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("moment")
  await w.host("resume()")
  await w.see(".met-card")

  // Everyone met, every pad had: a right answer brings a koi.
  for (const [next, what] of [["correct", "moment, a koi"], ["incorrect", "moment, another time"]] as const) {
    await seed(fullSave())
    if (next === "correct") {
      await w.sweep("title, everyone met")
      await w.rest(6000)
      await w.sweep("title, a while later")
      await w.tap(".tile.swim")
      await w.see(".swim-name")
      for (let i = 0; i < GATHERINGS.length && (await w.text(".swim-name")) !== swim; i++) await w.tap(".turn.nxt")
      w.check(`${swim} is up`, (await w.text(".swim-name")) === swim)
      await w.sweep("the longest gathering")
      for (let i = 0; i < GATHERINGS.length && (await w.text(".swim-name")) !== "The whole pond"; i++) await w.tap(".turn.nxt")
      w.check("The whole pond has come", (await w.text(".swim-name")) === "The whole pond")
      await w.rest(1500)
      await w.sweep("the whole pond")
      await w.key("Escape")
    }
    await w.test('T.start("minnow")')
    await w.see(".tool.hint")
    await w.test("T.win()")
    await w.see(".met-card .offer")
    await w.host(`set({ next: '${next}' })`)
    await w.tap(".card .offer")
    await w.see(".moment-card")
    await w.host("pause()")
    await w.sweep(what)
    await w.host("resume()")
    await w.see(".met-card")
  }
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})
