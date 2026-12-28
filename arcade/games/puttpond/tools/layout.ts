#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool), and at its fullest:
// the longest name, the most caps, the widest purse are asked for by name and
// never left to what comes up.
//
//     node tools/layout.ts [--wide]

import { SIZES, type Walk, walkGame } from "../../../parts/layout-tool/index.ts"
import { GARDENS, GROWN_HOLES, holeAt, NINE } from "../src/core/gardens.ts"
import { ACES, ENDINGS, TOGETHER } from "../src/game/endings.ts"
import { SAVE } from "../src/save.ts"

const later = SAVE.empty()
later.way = GROWN_HOLES - 1
later.blooms = later.blooms.map((_, i) => (i < later.way ? 1 + (i % 3) : 0))
// One short of the last look on each shelf: the longest counts there are.
later.holes = 339
later.rounds = 60
later.allBlooms = 519
later.aces = 29
later.hops = 4

/** The garden with the longest name: a child who has come to its last hole. */
const LONGEST = GARDENS.reduce((best, g, i) => (g.name.length > (GARDENS[best]?.name.length ?? 0) ? i : best), 0)
const named = { ...later, way: LONGEST * NINE + 8 }
/** The hole with the most caps in the bar, and of those one with a log's button beside them. */
const fullest = Array.from({ length: GROWN_HOLES + 60 }, (_, n) => n).reduce((best, n) => {
  const worth = (k: number) => holeAt(k).par * 2 + Number(holeAt(k).hole.logs.length > 0)
  return worth(n) > worth(best) ? n : best
}, 0)
/** Until the hole has come in and lies still: what is measured and photographed is what a child plays on. */
const settled = async (w: Walk) => {
  for (let i = 0; i < 50 && !(await w.read<boolean>("globalThis.arcadeTest.arrived()")); i++) await w.rest(100)
  w.check("the hole has come in", await w.read<boolean>("globalThis.arcadeTest.arrived()"))
}
/** The most caps that are drawn one by one: seven. More are a number. */
const widest = Array.from({ length: GROWN_HOLES }, (_, n) => n).find((n) => holeAt(n).par === 7) ?? fullest
const query = "remaining=3000&balance=99999"
const dir = new URL("..", import.meta.url)

await walkGame({ dir, name: "layout", query }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await settled(w)
  await w.host("pause()")
  await w.sweep("in play")
  await w.host("resume()")
  await w.test("T.stand()")
  await w.rest(300)
  await w.host("pause()")
  await w.sweep("in play, a line stands")
  await w.test("T.strokes(9)")
  await w.sweep("in play, the snail offers")
  await w.host("resume()")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".round-card")
  await w.rest(400)
  await w.sweep("round done")

  await w.seed(named)
  await w.sweep("title, longest name")
  await w.tap(".tile.gardens")
  await w.see(".screen.gardens")
  await w.sweep("gardens, longest name")
  await w.key("Escape")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu, longest name")

  await w.seed(later)
  await w.sweep("title, later")
  await w.tap(".tile.gardens")
  await w.see(".screen.gardens")
  await w.sweep("gardens")
  await w.key("Escape")
  await w.tap(".tile.looks")
  await w.see(".screen.looks")
  await w.sweep("acorns")
  await w.tap(".turn.nxt")
  await w.sweep("acorns, the last")
  await w.tap(".turn.nxt")
  await w.sweep("shells")
  await w.tap(".turn.nxt")
  await w.sweep("shells, the last")
  await w.key("Escape")
  await w.tap(".tile.plants")
  await w.see(".screen.plants")
  await w.sweep("plants")
  await w.key("Escape")
  for (const garden of [1, 2, 3, 4, 5, 6, 7, 13, 15, 16, 18, 27, 36]) {
    await w.test(`T.go(${garden * 9 + 6})`)
    await w.see(".hud:not([hidden])")
    await settled(w)
    await w.host("pause()")
    await w.sweep(`in play, garden ${garden + 1}`)
    await w.host("resume()")
    await w.test("T.win()")
    await w.see(".round-card")
  }
  await w.rest(400)
  await w.test("T.fullCard()")
  await w.see(".round-card .offer")
  await w.sweep("round done, everything on it")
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

/** What is drawn round the play and is no button and no word (the caps): inside its bar, clear of the buttons and of the hole. */
const BAR = `(() => {
  const T = globalThis.arcadeTest
  const box = (el) => el.getBoundingClientRect()
  const room = T.room()
  const mine = [...document.querySelectorAll(".hud-title, .hud-left canvas, .hud-left i, .hud-left span")].filter((el) => box(el).width > 0)
  const buttons = [...document.querySelectorAll(".hud button")].filter((el) => box(el).width > 0)
  const wrong = []
  const c = T.course()
  if (c.x < room.x - 0.5 || c.y < room.y - 0.5 || c.x + c.w > room.x + room.w + 0.5 || c.y + c.h > room.y + room.h + 0.5) wrong.push("the hole is outside its room")
  if (room.x < -0.5 || room.y < -0.5 || room.x + room.w > innerWidth + 0.5 || room.y + room.h > innerHeight + 0.5) wrong.push("its room is outside the screen")
  for (const el of mine) {
    const r = box(el)
    const name = el.tagName + "." + el.className + " " + (el.textContent ?? "")
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) wrong.push(name + " off the screen")
    if (room.wide ? r.right > room.x + 1 : r.bottom > room.y + 1) wrong.push(name + " over the hole")
    for (const b of buttons) if (Math.min(r.right, box(b).right) - Math.max(r.left, box(b).left) > 1 && Math.min(r.bottom, box(b).bottom) - Math.max(r.top, box(b).top) > 1) wrong.push(name + " under " + b.getAttribute("aria-label"))
  }
  return wrong.join("; ")
})()`
/** A page's own name, the arrows' and what is under them keep clear of each other. */
const HEAD = `(() => {
  const box = (s) => document.querySelector(s).getBoundingClientRect()
  const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
  const parts = [".bar-title", ".page-name", ".page-count", ".nine"].map((s) => [s, box(s)])
  return parts.flatMap(([a, p], i) => parts.slice(i + 1).filter(([, q]) => over(p, q)).map(([b]) => a + " and " + b)).join("; ")
})()`
const nothing = async (w: Walk, what: string, code: string) => {
  const wrong = await w.read<string>(code)
  w.check(what, wrong === "", wrong)
}
// The same two at every size: a walk of its own for each, since the page is read at the size it stands at.
for (const size of SIZES) {
  await walkGame({ dir, name: `bar-${size.w}x${size.h}`, query, sizes: [size], at: size }, async (w) => {
    await w.seed(named)
    await w.tap(".tile.gardens")
    await w.see(".screen.gardens")
    await nothing(w, `gardens, longest name, ${size.w}x${size.h}`, HEAD)
    await w.key("Escape")
    for (const [name, n] of [["most caps", widest], ["highest par", fullest], ["longest name", named.way]] as const) {
      await w.test(`T.go(${n})`)
      await w.see(".hud:not([hidden])")
      await settled(w)
      await nothing(w, `the bar, ${name}, ${size.w}x${size.h}`, BAR)
      await w.test("T.strokes(38)")
      await nothing(w, `the bar, ${name}, far past par, ${size.w}x${size.h}`, BAR)
    }
  })
}

// Every ending, in the middle of it, on a tall phone and on its side: pictures to look at.
await walkGame({ dir, name: "endings", query, sizes: SIZES.filter((s) => s.w === 390 || s.w === 568) }, async (w) => {
  await w.seed(later)
  for (const { id, when } of [...ENDINGS, ...ACES, TOGETHER]) {
    const at = Array.from({ length: 16 * NINE }, (_, n) => n + 3).find((n) => when?.({ hole: holeAt(n).hole, strokes: 2, nudged: false }) ?? true) ?? 0
    await w.test(`T.go(${at})`)
    await w.see(".hud:not([hidden])")
    await settled(w)
    await w.test(`T.finish(${ACES.some((a) => a.id === id) ? 1 : 2}, ${JSON.stringify(id)})`)
    await w.rest(950)
    await w.host("pause()")
    await w.sweep(`ending ${id}`)
    await w.host("resume()")
  }
})
