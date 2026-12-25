#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
// What is measured, and how: arcade/parts/layout-tool.
//
//     node tools/layout.ts          (builds first)
//     node tools/layout.ts --wide   the same, in a wide font

import { SIZES, type Walk, walkGame } from "../../../parts/layout-tool/index.ts"
import { twentieth } from "./twentieth.ts"

/** The marks of this game beside its pictures; a house and Nod are drawn on squares with clear edges, larger than what is drawn. */
const marks = "button .earn, button .price, button .tick, button .tile-sub, button .look-foot"
const loose = ".house, .nod-art"

const pilot = (w: Walk, who: "perfect" | "young" | null, pace = 0.06) => w.test(`T.pilot = ${JSON.stringify(who)}; T.pace = ${pace}`)
const playing = (w: Walk) => w.see(".hud:not([hidden])")
const carded = (w: Walk, kind: string) => w.see(`.screen.result .card.${kind}`, 120)

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700", marks, loose }, async (w) => {
  // The shared measure asks what a tap would meet, and a bubble takes no taps; so what lies over what is asked here,
  // all through a sweep: a bubble over a score or the menu, a score tile out of its card or on a button.
  const watch = () => w.read(`(() => {
    const seen = {}
    globalThis.clashes = {}
    globalThis.looks = {}
    setInterval(() => {
      const size = innerWidth + "x" + innerHeight
      const box = (s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => ({ what: s, r: e.getBoundingClientRect() }))
      const cross = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
      const now = []
      globalThis.looks[size] = (globalThis.looks[size] ?? 0) + 1
      for (const a of box(".hud:not([hidden]) .bubble.on")) for (const b of box(".hud-score, .menu-btn, .hud-title, .hud-left")) if (cross(a.r, b.r)) now.push("a bubble over the score or the bar")
      for (const a of box(".hud:not([hidden]) .hud-score")) for (const b of box(".hud .bar")) if (a.r.right > b.r.right) now.push("the score out of its bar")
      for (const a of box(".hud:not([hidden]) .part")) for (const b of box(".hud-score, .menu-btn")) if (cross({ left: a.r.left - 4, right: a.r.right + 4, top: a.r.top, bottom: a.r.bottom }, b.r)) now.push("the words of the bar against the score or the menu")
      for (const e of document.querySelectorAll(".hud:not([hidden]) .tally")) {
        const t = e.getBoundingClientRect()
        const inside = (r, o) => r.left >= o.left + 1 && r.right <= o.right - 1
        if (!inside(t, e.parentElement.getBoundingClientRect()) || [...e.children].some((c) => !inside(c.getBoundingClientRect(), t))) now.push("a score out of its tile")
      }
      for (const a of box(".card .side")) {
        for (const c of box(".card")) if (a.r.left < c.r.left + 8 || a.r.right > c.r.right - 8 || a.r.top < c.r.top + 4) now.push("a score tile at the edge of its card")
        for (const b of box(".card button")) if (cross(a.r, b.r)) now.push("a score tile on a button")
      }
      for (const c of box(".card.match")) {
        for (const e of box(".card.match .card-title, .card.match .match-score, .card.match .moved, .card.match .met, .card.match button")) if (Math.min(e.r.left - c.r.left, c.r.right - e.r.right, e.r.top - c.r.top, c.r.bottom - e.r.bottom) < 10) now.push("no air at the edge of the card")
        for (const e of document.querySelectorAll(".card.match .side-name")) {
          const n = e.getBoundingClientRect()
          const t = e.parentElement.getBoundingClientRect()
          if (n.left < t.left + 3 || n.right > t.right - 3) now.push("a name from side to side of its tile")
        }
      }
      // As each size is left: what was there while the frame was still turning, and is gone, is no fault.
      const here = new Set(now)
      for (const key of Object.keys(seen)) if (key.endsWith(" at " + size) && !here.has(key.slice(0, -(" at " + size).length))) {
        delete seen[key]
        delete globalThis.clashes[key]
      }
      for (const what of here) {
        const key = what + " at " + size
        seen[key] = (seen[key] ?? 0) + 1
        if (seen[key] >= 3) globalThis.clashes[key] = true
      }
    }, 50)
  })()`)
  /** Sweep, and what the watch saw while it did: what it saw before is no look at this screen. */
  const clear = async (screen: string) => {
    await w.read("void (globalThis.looks = {})")
    await w.sweep(screen)
    const found = await w.read<string[]>("Object.keys(globalThis.clashes)")
    w.check(`${screen}: nothing lies over a score, and no score leaves its card`, found.length === 0, found.join("; "))
    // A page too busy to be looked at has shown nothing.
    const looks = await w.read<Record<string, number>>("globalThis.looks")
    const few = SIZES.map((s) => `${s.w}x${s.h}`).filter((s) => (looks[s] ?? 0) < 3)
    w.check(`${screen}: looked at three times or more at every size`, few.length === 0, few.map((s) => `${s}: ${looks[s] ?? 0}`).join("; "))
    await w.read("void (globalThis.clashes = {}, globalThis.looks = {})")
  }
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
  await watch()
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
  // The first plot of someone still to come.
  await w.read("void [...document.querySelectorAll('.plot')].find((b) => b.getAttribute('aria-label') === 'An empty plot').click()")
  await w.see(".visit .visit-play")
  await w.sweep("an empty plot")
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
  await w.test("T.say()")
  await clear("thirty-six doors")
  // The same two doors a second time: nothing is lost yet, and a petal trembles over the door.
  await w.test("T.hill(12)")
  await w.rest(700)
  const other = await w.read<number>("arcadeTest.peek().mates.findIndex((m) => m !== arcadeTest.peek().mates[0])")
  for (const card of [0, other, 0, other]) {
    await w.test(`T.knock(${card})`)
    await w.rest(card === other ? 400 : 300)
  }
  await w.host("pause()")
  const told = await w.read<{ slips: number; told: number; telling: boolean }>("arcadeTest.peek()")
  w.check("the same two doors again: shown, and free the first time", told.slips === 0 && told.told === 1 && told.telling, JSON.stringify([told.slips, told.told, told.telling]))
  await w.sweep("the same two doors")
  await w.host("resume()")
  await w.test("T.hill(37)")
  await w.rest(700)
  await w.sweep("threes")
  await w.test("T.friend('nibble', 'large')")
  await w.rest(700)
  await w.test("T.say()")
  await clear("with a friend")
  await pilot(w, "perfect")
  await carded(w, "match")
  await pilot(w, null)
  await w.rest(500)
  await clear("match over")

  // A match that ends with a parcel due, with the friend whose name is longest.
  await w.seed({ ...twentieth(), rests: 3 })
  await longest()
  await watch()
  await w.test("T.friend('moonwit', 'small')")
  await playing(w)
  await pilot(w, "perfect")
  await carded(w, "match")
  await pilot(w, null)
  await w.see(".card.match .offer")
  await w.rest(900)
  await clear("match over, parcel")

  // The walk, until the lanterns are out; lit again by a right answer; out for good.
  await w.test("T.walk()")
  await playing(w)
  await w.test("T.say()")
  await clear("the walk")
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
