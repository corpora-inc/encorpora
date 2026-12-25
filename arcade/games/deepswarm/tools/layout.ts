#!/usr/bin/env node
// Every screen fits every frame, in both schemes: a phone held either way, a
// tablet, a laptop. What is measured, and how: arcade/parts/layout-tool.
//
//     node tools/layout.ts          (builds first)
//     node tools/layout.ts --wide   the same, in a wide font
//     node tools/layout.ts --light  one scheme only (or --dark)
//
// Walks what a child sees: the title new and far along, the hand that shows how
// to swim, a dive with everything on it, cards with and without the sealed
// cache, each moment after a problem, the end card at its emptiest and its
// fullest, the farewell, and the three pages, at the top and at the end.

import { type Deep, hats } from "../../../../dynawalla/games/horde/src/game/deep.ts"
import { KINDS } from "../../../../dynawalla/games/horde/src/game/waters.ts"
import { LINES } from "../../../../dynawalla/games/horde/src/game/words.ts"
import { type Walk, walkGame } from "../../../parts/layout-tool/index.ts"
import { FULL } from "./full-save.ts"

const longest = (lines: readonly string[]): string => lines.reduce((a, b) => (b.length > a.length ? b : a))

/** Nothing comes and nothing hurts while a screen is measured. */
const still = "const g = T.game; g.director = () => {}; g.invuln = 1e9; g.levels.take = () => false;"

async function walk(w: Walk, scheme: "dark" | "light"): Promise<void> {
  const at = (screen: string) => `${scheme} ${screen}`
  const dive = async () => {
    await w.see(".hz-tapstart.hz-open .hz-btn", 60)
    await w.tap(".hz-tapstart .hz-btn")
    await w.see(".hz-hud .hz-life", 60)
    await w.rest(300)
  }
  const over = (line: string, extras: string) =>
    w.test(`const g = T.game; g.mode = "over"; g.ui.hideCards(); g.ui.showOver([{ label: "AWAKE", value: "1,204" }, { label: "LEVEL", value: "24" }, { label: "MOST AWAKE", value: "4,105" }], ${JSON.stringify(line)}, ${extras}); g.ui.setOverReady(true)`)

  const sweep = async (screen: string) => {
    await w.sweep(at(screen))
    // The first size is a phone on its side, where lettering is smallest.
    const small = await w.read<string>(`[...document.querySelectorAll(".hz-root *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.className + " " + getComputedStyle(e).fontSize).filter((x, i, a) => a.indexOf(x) === i).join(", ")`)
    w.check(`${at(screen)}: no lettering under 13 px`, small === "", small)
  }

  // A child's first session.
  await w.host(`set({ scheme: ${JSON.stringify(scheme)} })`)
  await w.seed(null)
  // The sea comes up once its first frame is drawn: a machine that draws in software takes seconds.
  await w.see(".hz-root:not(.hz-settling)", 60)
  await w.rest(600)
  // The name is one line at every size, in letters wider than any the game was drawn with.
  await w.test(`T.names = []; T.look = () => setTimeout(() => {
    const name = document.querySelector(".hz-tapstart > .hz-big"); const wide = document.createElement("style"); const words = document.createRange(); words.selectNodeContents(name)
    for (const css of ["", ".hz-tapstart > .hz-big { font-family: Verdana, 'DejaVu Sans', sans-serif !important; letter-spacing: 0.3em !important }"]) {
      wide.textContent = css; document.head.appendChild(wide); T.game.ui.relayout()
      const r = words.getBoundingClientRect()
      T.names.push([words.getClientRects().length === 1 && r.left >= -0.5 && r.right <= innerWidth + 0.5, innerWidth + " wide: " + Math.round(r.left) + " to " + Math.round(r.right)])
    }
    wide.remove(); T.game.ui.relayout()
  }, 200); addEventListener("resize", T.look)`)
  await sweep("title, first")
  const names = await w.read<[boolean, string][]>("(() => { const T = globalThis.arcadeTest; removeEventListener('resize', T.look); return T.names })()")
  w.check(`${at("title, first")}: the name is one line, inside the frame, in any letters`, names.length >= 18 && names.every(([ok]) => ok), names.filter(([ok]) => !ok).map(([, where]) => where).join("; "))
  await dive()
  await w.rest(2600)
  await w.see(".hz-teach.hz-on", 60)
  await sweep("the hand")
  await w.test(`${still} g.swum = true; g.dive.lesson = false; g.deaths = []; g.E.pool.reset(); g.levels.earned(); g.levelUp()`)
  await w.see(".hz-picks.hz-open .hz-card", 60)
  await w.rest(500)
  await sweep("cards, first")
  await w.test("const g = T.game; g.wallT += 1; g.pickCard(0); g.invuln = 0; g.hurt(1e6)")
  await w.see(".hz-ended .hz-overbtns .hz-btn", 60)
  await w.rest(700)
  await w.check(`${scheme}: the free way on has the keyboard, not the problem`, (await w.read<string>("document.activeElement?.textContent ?? ''")) === "DIVE AGAIN")
  const offers = `(() => { const shown = [...document.querySelectorAll("button")].filter((b) => b.checkVisibility()); const marked = shown.filter((b) => b.querySelector("[data-problem-mark]")); return JSON.stringify(marked.map((b) => [b.getAttribute("aria-label"), b.querySelectorAll("[data-problem-mark]").length, b.querySelector("[data-problem-mark]").getBoundingClientRect().height >= 20])) })()`
  w.check(`${scheme}: RISE AGAIN says a problem follows, and it alone`, (await w.read<string>(offers)) === '[["Rise again: solve a problem",1,true]]', await w.read<string>(offers))
  w.check(`${scheme}: the free way on is first, and larger`, await w.read<boolean>("(() => { const [a, b] = [...document.querySelectorAll('.hz-overbtns .hz-btn:not([hidden])')].map((e) => [e, e.getBoundingClientRect()]); return a[0].textContent === 'DIVE AGAIN' && (a[1].top < b[1].top - 1 || a[1].left < b[1].left) && a[1].height >= b[1].height })()"))
  await sweep("fallen, first")

  // Far along: everything at its longest.
  await w.seed(FULL)
  await sweep("title, far")
  for (const [i, page] of ["map", "divers", "book"].entries()) {
    await w.tap(`.hz-tab >> nth=${i}`)
    await w.see(".hz-sheet.hz-open")
    await w.rest(300)
    if (page === "divers") w.check(`${scheme}: what is new to wear has a dot while the page is open`, (await w.read<number>("document.querySelectorAll('.hz-peg.hz-fresh').length")) === hats(FULL.deep as Deep).length - (FULL.deep as Deep).seen.hats)
    if (page === "divers") w.check(`${scheme}: what is new and the first divers are both on the screen that opens`, await w.read<boolean>("(() => { const seen = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 40 }; return seen('.hz-peg.hz-fresh') && seen('.hz-tile') })()"))
    // A page scrolls. It is looked at from its top to its end, and at each stop what its edge or the home bar cuts through is left to another.
    for (const [n, stop] of [0, 0.33, 0.67, 1].entries()) {
      await w.test(`T.again?.(); const whole = () => { const b = document.querySelector(".hz-sheetbody"); b.scrollTop = ${stop} * (b.scrollHeight - b.clientHeight); const r = b.getBoundingClientRect(); for (const e of b.querySelectorAll("button, .hz-page, .hz-sheetline")) { const q = e.getBoundingClientRect(); e.style.visibility = q.top < r.top - 0.5 || q.bottom > Math.min(r.bottom, innerHeight - (globalThis.arcadeInsets?.bottom ?? 0)) + 0.5 ? "hidden" : "" } }; const later = () => setTimeout(whole, 150); whole(); addEventListener("resize", later); T.again = () => { removeEventListener("resize", later); for (const e of document.querySelectorAll(".hz-sheetbody *")) e.style.visibility = "" }`)
      await sweep(`${page} ${n + 1}`)
    }
    await w.test("T.again?.(); T.again = null; document.querySelector('.hz-sheetbody').scrollTop = 0")
    if (page === "book") {
      await w.rest(300)
      await w.test("document.querySelector('.hz-sheetbody').scrollTop = 0")
      const top = await w.read<number>("document.querySelector('.hz-sheetbody').scrollTop")
      await w.key("ArrowDown")
      await w.check(`${scheme}: the arrow turns the book`, (await w.read<number>("document.querySelector('.hz-sheetbody').scrollTop")) > top)
    }
    await w.tap(".hz-close")
    await w.rest(200)
  }
  await dive()
  const wish = "WAKE 80 CAPTAIN SIDLES"
  await w.test(`${still} g.E.pool.reset(); g.ui.setWish(${JSON.stringify(wish)}, 31, 80); g.waterStep = () => {}; g.ui.setCache(0.6); g.ui.setWeapons(["SPLINTER", "SPLASH", "COMET", "CHIME", "SPORE"]); g.ui.setLife(188, 260); g.ui.setKills(4105); g.kills = g.shownKills = 4105`)
  // The opening's own words come up large and settle: they are looked at below.
  await w.rest(2600)
  // What stands over the water stands apart. The measure knows only buttons and covered words.
  await w.test(`T.over = []; T.apart = () => setTimeout(() => {
    const at = [".hz-lvl", ".hz-clock", ".hz-top .hz-chip:last-child", ".hz-wish", ".hz-cache", ".hz-weps", ".hz-where", ".hz-life"].map((s) => [s, document.querySelector(s).getBoundingClientRect()])
    for (const [i, [a, p]] of at.entries()) for (const [b, q] of at.slice(i + 1)) if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) T.over.push(a + " and " + b + " at " + innerWidth + "x" + innerHeight)
  }, 220); addEventListener("resize", T.apart)`)
  await sweep("a dive, full")
  const touching = await w.read<string[]>("(() => { const T = globalThis.arcadeTest; removeEventListener('resize', T.apart); return T.over })()")
  w.check(`${at("a dive, full")}: nothing over the water stands on another`, touching.length === 0, touching.join("; "))
  await w.test(`const g = T.game; g.ui.say(${JSON.stringify(longest(LINES.tide))}, "CAPTAIN SIDLES", "#7fe6ff", 1e6); document.querySelectorAll(".hz-banner, .hz-sub").forEach((e) => { e.style.animation = "none"; e.style.opacity = "1" })`)
  await w.test(`T.over = []; T.apart = () => setTimeout(() => {
    const words = (s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); return r.getBoundingClientRect() }
    const box = (s) => document.querySelector(s).getBoundingClientRect()
    const at = [["the banner", words(".hz-banner")], ["its line", words(".hz-sub")], ["the wish", box(".hz-wish")], ["the life", box(".hz-life")], ["the clock", box(".hz-clock")]]
    const mid = { left: innerWidth / 2 - 22, right: innerWidth / 2 + 22, top: innerHeight / 2 - 22, bottom: innerHeight / 2 + 22 }
    if (innerHeight < 440) at.push(["the diver", mid])
    for (const [i, [a, p]] of at.entries()) for (const [b, q] of at.slice(i + 1)) if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) T.over.push(a + " and " + b + " at " + innerWidth + "x" + innerHeight)
  }, 220); addEventListener("resize", T.apart)`)
  await sweep("a banner")
  const crossed = await w.read<string[]>("(() => { const T = globalThis.arcadeTest; removeEventListener('resize', T.apart); return T.over })()")
  w.check(`${at("a banner")}: what is said crosses neither the wish, the life nor the diver`, crossed.length === 0, crossed.join("; "))
  await w.test(`document.querySelectorAll(".hz-banner, .hz-sub").forEach((e) => { e.style.animation = ""; e.style.opacity = "" })`)
  for (const kind of ["offer", "carry"]) {
    await w.test(`const g = T.game; g.ui.hideCards(); g.mode = "levelup"; const hue = [1, 0.66, 0.95]; const card = (icon, title, tag, before, badge, rank, max) => ({ kind: "weapon-up", icon, title, tag, before, badge, rank, max, hue, id: icon }); g.ui.showCards([card("splinter", "SPLINTER", "TWICE AS STRONG", "", "stronger", 4, 8), card("pulse", "PULSE", "NEW LIGHT", "a ring that shoves the swarm off you", "new", 0, 1), card("fins", "FINS", "+10% SWIMMING", "", null, 2, 5)], { kind: ${JSON.stringify(kind)} }, 24)`)
    await w.rest(500)
    const want = kind === "offer" ? '[["Open the sealed cache: solve a problem",1,true]]' : "[]"
    w.check(`${scheme} cards, ${kind}: ${kind === "offer" ? "the cache says a problem follows, and it alone" : "a cache to keep asks for nothing"}`, (await w.read<string>(offers)) === want, await w.read<string>(offers))
    await sweep(`cards, ${kind}`)
  }
  for (const [name, moment] of Object.entries({
    opened: { tone: "open", kicker: "CACHE OPEN", title: "SPLINTER", sub: "TWICE AS STRONG", time: "+1:00", seconds: 1e6 },
    sealed: { tone: "sealed", kicker: "SEALED CACHE", title: "STILL SEALED", sub: "CHOOSE AN UPGRADE", time: "", seconds: 1e6 },
    rises: { tone: "rise", kicker: "", title: "RISEN", sub: "THE LIGHT RETURNS", time: "+1:00", seconds: 1e6 },
    holds: { tone: "dark", kicker: "", title: "THE DARK HOLDS", sub: "THIS DIVE IS COUNTED", time: "", seconds: 1e6 },
  })) {
    await w.test(`const g = T.game; g.ui.hideCards(); g.ui.showMoment(${JSON.stringify(moment)})`)
    await w.rest(700)
    await sweep(`moment ${name}`)
  }
  await w.test("T.game.ui.hideMoment()")

  // The end card with the longest news there is of each kind, and more than any size has words for.
  // The frame turns under it, and the game itself deals it again.
  const news = `[
    { kind: "water", id: "ice", says: "UNDER THE ICE IS OPEN" },
    { kind: "guardian", id: "captain", says: "YOU MET CAPTAIN SIDLE" },
    { kind: "manner", id: "vents", says: "TREASURE BY THE WARM VENTS NOW" },
    { kind: "hat", id: "propeller", says: "NEW TO WEAR: PROPELLER CAP" },
  ]`
  const more = JSON.stringify(KINDS.slice(0, 16).map((k) => ({ kind: "creature", id: k.key, says: `YOU MET ${k.name}` })))
  for (const [name, extras] of [["with a revive", "revive: true, again: 'DIVE AGAIN'"], ["counted", "revive: false, again: 'DIVE AGAIN'"], ["farewell", "revive: false, again: null"]] as const) {
    await w.test(`const g = T.game; g.mode = "over"; g.dive.card = { lines: ${news}, more: ${more} }; g.ui.showOver([{ label: "AWAKE", value: "1,204" }, { label: "LEVEL", value: "24" }, { label: "MOST AWAKE", value: "4,105" }], ${JSON.stringify(longest([...LINES.fell, ...LINES.surfaced]))}, { news: [], line: "UNDER THE ICE, DEPTH 12: CLEARED", ${extras} }); g.ui.setOverReady(true); g.resize()`)
    await w.rest(400)
    await sweep(`end, ${name}`)
  }
  await w.test("T.game.dive.card = null")
  await over(longest(LINES.fell), "{ news: [], line: '', revive: false, again: 'DIVE AGAIN' }")
  await sweep("end, no news")
}

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&hostClock=1" }, async (w) => {
  for (const scheme of ["light", "dark"] as const) {
    const other = scheme === "light" ? "--dark" : "--light"
    if (!process.argv.includes(other)) await walk(w, scheme)
  }
})
