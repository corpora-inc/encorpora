#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (it builds first)
//
// Always measured in Verdana: a Linux runner's fonts are about a fifth wider
// than a Mac's, and Verdana is wider still, so what fits here fits there.
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title on a first
// visit and after some rounds, the first round with its teaching thumb, held
// by the host's pause, its menu, the results, a splash with a second chance
// on offer, the moment after a problem, a round carried on after it, the
// results with a crate, the crate missed, the pick screen, the rivals book
// and a rival's page, the trophies, the wardrobe and each of its shelves, a
// declined second chance, the end card)
// and at each frame size, with that device's safe-area insets, measures inside
// the game's frame:
//
//   * every control lies wholly inside the frame, outside the safe-area
//     insets, and inside every box that clips it;
//   * every control is at least 44 px each way;
//   * no two controls overlap;
//   * every piece of visible text lies inside the frame and inside the
//     control it belongs to, and nothing else is drawn over it;
//   * in a round, the count-in's goals, the goals in the corner, the hearts, a
//     toast and a big call do not touch each other, the menu button or the
//     bonk button, and none lies on the child's own number.
//
// Prints each screen at each size, and exits 1 if anything fails. A
// screenshot of each lands in .check/layout/.

import { spawnSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")

type Insets = { top: number; right: number; bottom: number; left: number }
const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

/** The game's frame, with the insets that device gives: phones sideways and upright, small and large, a tablet, a laptop. */
export const SIZES: readonly { readonly w: number; readonly h: number; readonly inset: Insets }[] = [
  { w: 832, h: 384, inset: { top: 0, right: 47, bottom: 21, left: 47 } },
  { w: 667, h: 331, inset: none },
  { w: 568, h: 276, inset: none },
  { w: 390, h: 844, inset: { top: 47, right: 0, bottom: 34, left: 0 } },
  { w: 320, h: 568, inset: { top: 20, right: 0, bottom: 0, left: 0 } },
  { w: 768, h: 1024, inset: { top: 24, right: 0, bottom: 20, left: 0 } },
  { w: 1280, h: 800, inset: none },
]

const MIN_TARGET = 44
/** A child ninety rounds in, with one friend short of all and everything about to be won at once. */
const LATE = {
  v: 2,
  rounds: 92,
  wins: 39,
  stars: 59,
  skill: 500,
  streak: 2,
  rivals: Object.fromEntries(["gobbo", "fizz", "bonko", "clank", "zigzag", "gloop", "snoot"].map((id) => [id, { beats: 3, lost: 3, met: 9 }])),
  book: { gobbo: 0x1f1f, fizz: 0x71f },
  trophies: 1,
  arenas: Object.fromEntries(["green", "bloom", "pond", "clouds", "factory"].map((a) => [a, { r: 18, w: 6, best: 12 }])),
  modes: Object.fromEntries(["scramble", "buddies", "boss", "splash", "daily", "duel", "cup"].map((m) => [m, { r: 9, w: 3 }])),
  totals: { bonks: 200, pins: 30, golds: 50, steals: 90, splashed: 9, best: 30 },
  mode: "scramble",
  arena: "green",
  friends: 0b00111111,
  cup: 26,
  seen: 3,
}
const SHOTS = join(HERE, ".check", "layout")

type Frame = {
  evaluate<T, A>(fn: (arg: A) => T, arg: A): Promise<T>
  evaluate<T>(fn: () => T): Promise<T>
  waitForSelector(selector: string, options?: { timeout?: number; state?: "visible" | "attached" }): Promise<unknown>
  click(selector: string, options?: { force?: boolean }): Promise<void>
  addStyleTag(options: { content: string }): Promise<unknown>
}
type Page = {
  goto(url: string): Promise<unknown>
  frames(): Frame[]
  mainFrame(): Frame
  setViewportSize(size: { width: number; height: number }): Promise<void>
  screenshot(options: { path: string }): Promise<unknown>
  waitForTimeout(ms: number): Promise<void>
  evaluate<T>(fn: () => T): Promise<T>
  waitForFunction(fn: () => unknown, arg?: unknown, options?: { timeout?: number }): Promise<unknown>
  keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void>; press(key: string): Promise<void> }
  on(event: "pageerror", listener: (error: Error) => void): void
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void
}
type Browser = { newContext(options: { viewport: { width: number; height: number } }): Promise<{ newPage(): Promise<Page> }>; close(): Promise<void> }

/** Runs inside the game's frame: what does not fit. */
function measure(arg: { minTarget: number; inset: Insets }): string[] {
  const { minTarget, inset } = arg
  const W = window.innerWidth
  const H = window.innerHeight
  const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const name = (el: Element) => {
    const label = el.getAttribute("aria-label") ?? el.textContent?.trim() ?? ""
    return (label || el.className.toString()).replace(/\s+/g, " ").slice(0, 28)
  }
  const box = (el: Element) => {
    let l = 0
    let t = 0
    let r = W
    let b = H
    for (let a = el.parentElement; a; a = a.parentElement) {
      const style = getComputedStyle(a)
      if (style.overflowX === "visible" && style.overflowY === "visible") continue
      const ar = a.getBoundingClientRect()
      l = Math.max(l, ar.left)
      t = Math.max(t, ar.top)
      r = Math.min(r, ar.right)
      b = Math.min(b, ar.bottom)
    }
    return { l, t, r, b }
  }
  const px = (n: number) => Math.round(n)
  const problems: string[] = []
  // An open sheet takes every touch: the controls behind it cannot be reached, so only its own count.
  const modal = [...document.querySelectorAll("[data-modal]")].find(shown)
  const controls = [...(modal ?? document).querySelectorAll("button")].filter(shown)
  for (const el of controls) {
    const rect = el.getBoundingClientRect()
    const clip = box(el)
    if (rect.left < clip.l - 0.5 || rect.top < clip.t - 0.5 || rect.right > clip.r + 0.5 || rect.bottom > clip.b + 0.5) {
      problems.push(`clipped  "${name(el)}" at ${px(rect.left)},${px(rect.top)} ${px(rect.width)}x${px(rect.height)}, visible box ${px(clip.l)},${px(clip.t)} to ${px(clip.r)},${px(clip.b)}`)
    }
    if (rect.left < inset.left - 0.5 || rect.top < inset.top - 0.5 || rect.right > W - inset.right + 0.5 || rect.bottom > H - inset.bottom + 0.5) {
      problems.push(`unsafe   "${name(el)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}, inside the insets`)
    }
    if (rect.width < minTarget - 0.5 || rect.height < minTarget - 0.5) problems.push(`small    "${name(el)}" ${px(rect.width)}x${px(rect.height)}`)
  }
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      const a = (controls[i] as Element).getBoundingClientRect()
      const c = (controls[j] as Element).getBoundingClientRect()
      const w = Math.min(a.right, c.right) - Math.max(a.left, c.left)
      const h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top)
      if (w > 1 && h > 1) problems.push(`overlap  "${name(controls[i] as Element)}" and "${name(controls[j] as Element)}" by ${px(w)}x${px(h)}`)
    }
  }
  const stage = document.querySelector(".stage")
  for (const el of document.querySelectorAll("body *")) {
    const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== "")
    if (!own || !shown(el)) continue
    const rect = el.getBoundingClientRect()
    const clip = box(el)
    if (rect.width === 0 || rect.height === 0) continue
    const text = (el.textContent ?? "").trim().slice(0, 28)
    if (rect.left < clip.l - 0.5 || rect.top < clip.t - 0.5 || rect.right > clip.r + 0.5 || rect.bottom > clip.b + 0.5) {
      problems.push(`text off "${text}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
    }
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible") problems.push(`cut      "${text}": ${el.scrollWidth} px of text in ${el.clientWidth}`)
    const owner = el.closest("button")
    if (owner && owner !== el) {
      const o = owner.getBoundingClientRect()
      if (rect.left < o.left - 0.5 || rect.top < o.top - 0.5 || rect.right > o.right + 0.5 || rect.bottom > o.bottom + 0.5) {
        problems.push(`spills  "${text}" out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
      }
    }
    // Covered: whatever is on top at the text's middle and near its ends must be the text, inside it, or what holds it.
    const y = rect.top + rect.height / 2
    for (const x of [rect.left + Math.min(4, rect.width / 2), rect.left + rect.width / 2, rect.right - Math.min(4, rect.width / 2)]) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue
      const hit = document.elementFromPoint(x, y)
      if (!hit || hit === stage || hit === el || el.contains(hit) || hit.contains(el)) continue
      // A sheet laid over the pool dims what is under it on purpose.
      if (hit.closest("[data-modal]") && !el.closest("[data-modal]")) continue
      problems.push(`covered  "${text}" by ${hit.tagName.toLowerCase()}.${hit.className.toString().split(" ")[0]} at ${px(x)},${px(y)}`)
      break
    }
  }
  // Over a round: what hangs there keeps apart, and off the child's own number (drawn on the canvas, so the game is asked where).
  if (!modal && document.querySelector(".hud:not([hidden])")) {
    const parts = [".hud-menu", ".bonk", ".hud-hearts", ".hud-goals", ".hud-count", ".hud-call.show", ".hud-toast.show", ...[1, 2, 3].map((n) => `.hud-ask:not(.gone) .ask-card:nth-child(${n})`)].flatMap((sel) => {
      const el = document.querySelector(sel)
      const rect = el && shown(el) && (el.textContent !== "" || !/count|call/.test(sel)) ? el.getBoundingClientRect() : null
      return rect && rect.width > 0 ? [{ sel, rect }] : []
    })
    const you = (globalThis as { wobblejamTest?: { label?: () => { left: number; top: number; right: number; bottom: number } | null } }).wobblejamTest?.label?.()
    const button = document.querySelector(".bonk")?.getBoundingClientRect()
    if (you && button && button.width > 0 && you.right > button.left + 1 && you.left < button.right - 1 && you.bottom > button.top + 1 && you.top < button.bottom - 1) problems.push("covers   the bonk button lies on the child's \"You\"")
    const badges = (globalThis as { wobblejamTest?: { badges?: () => readonly { left: number; top: number; right: number; bottom: number }[] } }).wobblejamTest?.badges?.() ?? []
    for (const [i, a] of parts.entries()) {
      if (a.rect.left < -0.5 || a.rect.right > W + 0.5 || a.rect.top < -0.5 || a.rect.bottom > H + 0.5) problems.push(`off      ${a.sel} at ${px(a.rect.left)},${px(a.rect.top)} to ${px(a.rect.right)},${px(a.rect.bottom)}`)
      const meets = (b: { left: number; top: number; right: number; bottom: number }) => Math.min(a.rect.right, b.right) - Math.max(a.rect.left, b.left) > 1 && Math.min(a.rect.bottom, b.bottom) - Math.max(a.rect.top, b.top) > 1
      for (const b of parts.slice(i + 1)) if (meets(b.rect)) problems.push(`overlap  ${a.sel} and ${b.sel}`)
      for (const badge of badges) if ((a.sel === ".hud-call.show" || a.sel === ".hud-toast.show") && meets(badge)) problems.push(`covers   ${a.sel} lies on a number it may not cover at ${px(badge.left)},${px(badge.top)}`)
    }
  }
  // Marks drawn without text (a face, a lock, stamps, a price) must stay inside their control too.
  for (const el of document.querySelectorAll("button canvas, button .earn, button .price, button .stamps, button .pips, button .lock, button .chip-left")) {
    if (!shown(el)) continue
    const owner = el.closest("button") as Element
    const rect = el.getBoundingClientRect()
    const o = owner.getBoundingClientRect()
    if (rect.top < o.top - 0.5 || rect.bottom > o.bottom + 0.5 || rect.left < o.left - 0.5 || rect.right > o.right + 0.5) {
      problems.push(`spills  ${el.className.toString() || el.tagName.toLowerCase()} out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
    }
  }
  return problems
}

async function main(): Promise<void> {
  const built = spawnSync("npm", ["run", "build"], { cwd: HERE, encoding: "utf8" })
  if (built.status !== 0) throw new Error(`the build failed:\n${built.stdout}\n${built.stderr}`)

  mkdirSync(SHOTS, { recursive: true })
  const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(): Promise<Browser> } }
  const host = await startDevhost({ gameDir: HERE, port: 0 })
  const browser = await chromium.launch()
  const failures: string[] = []
  let checked = 0
  try {
    const first = SIZES[0] as (typeof SIZES)[number]
    const page = await (await browser.newContext({ viewport: { width: first.w, height: first.h } })).newPage()
    page.on("pageerror", (error) => failures.push(`the game threw: ${error.message}`))
    page.on("console", (message) => {
      if (message.type() === "error") failures.push(`logged: ${message.text().slice(0, 200)}`)
    })
    // The whole frame is the game's, as on the player's page.
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900`)
    await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    type Test = { pilot?: boolean; finish?: () => void; splash?: () => void; relayout?: () => void; shout?: () => void; begin?: (mode: string, arena: string, rounds?: number) => void }
    const hook = (call: "pilot-on" | "pilot-off" | "finish" | "splash") =>
      game().evaluate((v: string) => {
        const t = (globalThis as { wobblejamTest?: Test }).wobblejamTest as Test
        if (v === "pilot-on") t.pilot = true
        else if (v === "pilot-off") t.pilot = false
        else if (v === "finish") t.finish?.()
        else t.splash?.()
      }, call)
    const click = (selector: string) => game().click(selector, { force: true })
    const insets = (inset: Insets) =>
      game().evaluate((v: Insets) => {
        ;(globalThis as { wobblejamInsets?: Insets }).wobblejamInsets = v
        ;(globalThis as { wobblejamTest?: Test }).wobblejamTest?.relayout?.()
      }, inset)

    // Cards answer at once here, and every line is the longest it can be.
    await game().evaluate(() => (globalThis as { wobblejamTest?: { still?: () => void } }).wobblejamTest?.still?.())

    /** Measure the screen as it is now at every size. */
    const sweep = async (screen: string) => {
      for (const size of SIZES) {
        await insets(size.inset)
        await page.setViewportSize({ width: size.w, height: size.h })
        await page.waitForTimeout(300)
        const problems = await game().evaluate(measure, { minTarget: MIN_TARGET, inset: size.inset })
        await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z]+/g, "-")}-${size.w}x${size.h}.png`) })
        checked += 1
        const where = `${screen.padEnd(18)} ${`${size.w}x${size.h}`.padEnd(9)}`
        if (problems.length === 0) console.log(`  ok    ${where}`)
        else {
          console.log(`  FAIL  ${where}`)
          for (const p of problems) console.log(`          ${p}`)
          failures.push(`${screen} at ${size.w}x${size.h}: ${problems.length}`)
        }
      }
      await insets(first.inset)
      await page.setViewportSize({ width: first.w, height: first.h })
      await page.waitForTimeout(200)
    }
    /** The count-in of a round, held at its first number: the three goals, told before play. */
    const countIn = async (name: string, mode: string, arena: string) => {
      await game().evaluate((a: string[]) => (globalThis as { wobblejamTest?: Test }).wobblejamTest?.begin?.(a[0] ?? "", a[1] ?? "", 34), [mode, arena])
      await page.waitForTimeout(700)
      await host$("pause()")
      const cards = await game().evaluate(() => [...document.querySelectorAll(".hud-ask:not([hidden]):not(.gone) .ask-card")].map((c) => `${c.querySelector("canvas") ? "" : "no picture: "}${c.textContent}`))
      if (cards.length !== 3 || cards.some((c) => c === "" || c.startsWith("no picture"))) failures.push(`${name}: the three goals are not told (${cards.join(", ")})`)
      await sweep(name)
      await host$("resume()")
      await page.waitForTimeout(2800)
    }
    /** Ring the bell on the round in play and wait for its card. */
    const finishRound = async () => {
      await hook("finish")
      await game().waitForSelector(".screen.results .result-card", { timeout: 15_000 })
      await page.waitForTimeout(300)
    }

    await game().waitForSelector(".screen.home .play")
    await sweep("title, first visit")

    // The first round, against Gobbo, with the teaching thumb.
    await click(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(4200)
    await sweep("play, first")
    await host$("pause()")
    await sweep("play, paused")
    await host$("resume()")
    await click(".hud .hud-menu")
    await game().waitForSelector(".menu:not([hidden])")
    await sweep("menu")
    await page.keyboard.press("Escape")
    // The bell is said at once, before any card.
    await hook("finish")
    await page.waitForTimeout(250)
    const bell = await game().evaluate(() => document.querySelector(".hud-call.show.stay")?.textContent ?? "")
    if (bell === "") failures.push("the bell: nothing on screen says the round is over a quarter of a second after it")
    await host$("pause()")
    await sweep("the bell")
    await host$("resume()")
    await game().waitForSelector(".screen.results .result-card", { timeout: 15_000 })
    await page.waitForTimeout(300)
    await sweep("results, first")

    // A scramble, played by the pilot; a splash with a second chance on offer.
    await click(".result-card .next")
    await game().waitForSelector(".hud:not([hidden])")
    await hook("pilot-on")
    await page.waitForTimeout(6000)
    await sweep("play, scramble")
    await hook("splash")
    await game().waitForSelector(".revive-card")
    await sweep("revive")
    await host$(`set({ next: "correct" })`)
    await click(".revive-card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, saved")
    await host$("resume()")
    await game().waitForSelector(".screen[hidden]", { state: "attached", timeout: 5_000 })
    await page.waitForTimeout(800)
    await sweep("play, back in")
    await finishRound()

    // The third round: a crate on the card; its problem missed.
    await click(".result-card .next")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(3000)
    await finishRound()
    await hook("pilot-off")
    await game().waitForSelector(".result-card .offer")
    await sweep("results, crate")
    await host$(`set({ next: "incorrect" })`)
    await click(".result-card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, missed")
    await host$("resume()")
    await game().waitForSelector(".screen.results .result-card", { timeout: 5_000 })

    // The crate solved, on another card three rounds on.
    for (let i = 0; i < 3; i++) {
      await click(".result-card .next")
      await game().waitForSelector(".hud:not([hidden])")
      await page.waitForTimeout(400)
      await finishRound()
    }
    await game().waitForSelector(".result-card .offer")
    await host$(`set({ next: "correct" })`)
    await click(".result-card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, gift")
    await host$("resume()")
    await game().waitForSelector(".screen.results .result-card", { timeout: 5_000 })
    await sweep("results, gift")

    // Home again, with tiles; the pick screen; the daily challenge.
    await click(".result-card .round >> nth=0")
    await game().waitForSelector(".screen.home .tile")
    await sweep("title")
    await click(".pick-tile")
    await game().waitForSelector(".screen.pick")
    await sweep("pick")
    await click(".screen.pick .pick-row:first-child .chip >> nth=4")
    await sweep("pick, daily")
    await page.keyboard.press("Escape")

    // The rivals book, a rival's page, the trophies.
    await click(".book-tile")
    await game().waitForSelector(".screen.book")
    await sweep("book")
    await click(".screen.book .rival >> nth=1")
    await sweep("book, a rival")
    await click(".screen.book [role=tab] >> nth=1")
    await sweep("trophies")
    await click(".screen.book .trophy >> nth=0")
    await sweep("trophies, a cup")
    await page.keyboard.press("Escape")

    // The wardrobe and each of its shelves.
    await click(".style-tile")
    await game().waitForSelector(".screen.wardrobe")
    for (let i = 0; i < 3; i++) {
      await click(`.screen.wardrobe [role=tab] >> nth=${i}`)
      const label = await game().evaluate((n: number) => document.querySelectorAll(".screen.wardrobe [role=tab]")[n]?.textContent?.trim() ?? String(n), i)
      await sweep(`wardrobe ${label.toLowerCase()}`)
    }
    await page.keyboard.press("Escape")

    // A second chance declined: the card stays, Go on goes on. Then time is up.
    await click(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await hook("pilot-on")
    await page.waitForTimeout(8000)
    await sweep("play, full")
    await hook("pilot-off")
    await hook("splash")
    await game().waitForSelector(".revive-card")
    await host$(`set({ next: "declined" })`)
    await click(".revive-card .offer")
    await page.waitForTimeout(300)
    await game().waitForSelector(".revive-card .offer")
    await sweep("revive, declined")
    await click(".revive-card .secondary")
    await page.waitForTimeout(600)

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end")

    // The longest call, with a goal just met, in the ways to play whose strips are fullest; and their count-ins.
    await host$(`set({ remaining: 900 })`)
    await host$("reload()")
    await page.waitForTimeout(1500)
    await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    await game().evaluate(() => (globalThis as { wobblejamTest?: { still?: () => void } }).wobblejamTest?.still?.())
    await game().waitForSelector(".screen.home .play")
    for (const [mode, arena] of [["scramble", "green"], ["splash", "clouds"], ["buddies", "pond"], ["boss", "factory"]] as const) {
      await countIn(`count-in, ${mode}`, mode, arena)
      await game().evaluate(() => (globalThis as { wobblejamTest?: { win?: () => void } }).wobblejamTest?.win?.())
      await page.waitForTimeout(200)
      await game().evaluate(() => (globalThis as { wobblejamTest?: Test }).wobblejamTest?.shout?.())
      await page.waitForTimeout(300)
      await sweep(`a call, ${mode}`)
      await finishRound()
      await sweep(`results, ${mode}`)
    }

    // A long career, all at once: friends, pennants, a duel waiting, a full card of news, a round left part-way.
    await host$(`set({ remaining: 900 })`)
    await host$(`seedSave(${JSON.stringify(LATE)})`)
    await page.waitForTimeout(1500)
    await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    await game().evaluate(() => (globalThis as { wobblejamTest?: { still?: () => void } }).wobblejamTest?.still?.())
    await game().waitForSelector(".screen.home .tile")
    await sweep("title, late")
    await click(".pick-tile")
    await click(".screen.pick .pick-row:first-child .chip >> nth=5")
    await sweep("pick, cup")
    await page.keyboard.press("Escape")
    await click(".book-tile")
    await click(".screen.book .rival >> nth=6")
    await game().waitForSelector(".book-caption .duel")
    await sweep("book, a duel")
    await click(".screen.book .rival >> nth=7")
    await sweep("book, big wob")
    await click(".book-caption .duel")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(3200)
    await sweep("play, duel")
    await game().evaluate(() => (globalThis as { wobblejamTest?: { win?: () => void } }).wobblejamTest?.win?.())
    await finishRound()
    await game().waitForSelector(".news-box.more")
    await sweep("results, a friend")
    await click(".result-card .next")
    await page.waitForTimeout(3600)
    await finishRound()
    await sweep("results, late")
    await click(".result-card .next")
    await page.waitForTimeout(4000)
    await host$("pause()")
    await host$("resume()")
    await host$("reload()")
    await page.waitForTimeout(1500)
    await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    await game().waitForSelector(".screen.home .tile")
    await sweep("title, keep playing")
  } finally {
    await browser.close()
    await host.close()
  }
  console.log(failures.length === 0 ? `layout: ${checked} screens and sizes, all fit.` : `layout: ${failures.length} of ${checked} do not fit.`)
  if (failures.length > 0) process.exit(1)
}

main().catch((error: unknown) => {
  console.error("[layout] failed", error)
  process.exit(1)
})
