#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (after npm run build)
//     node tools/layout.ts --wide   the same, in a wide font: Linux runners'
//                                   fonts are wider than a Mac's
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title on a first
// visit and with everything open, a hill in play, held by the host's pause,
// its menu, the largest hill, a hill in threes, a match with a friend, the
// lantern walk, the lanterns out, each moment after a problem, each card,
// the hills by day and by moonlight, the friends, the village, a visit to a
// family with a basket of things, the picture book, the errands, the looks on each shelf, the end)
// and at each frame size, with that device's safe-area insets, measures inside
// the game's frame:
//
//   * every control lies wholly inside the frame, outside the safe-area
//     insets, and inside every box that clips it;
//   * every control is at least 44 px each way;
//   * no two controls overlap;
//   * every door in play is inside the safe area and clear of every control;
//   * every piece of visible text lies inside the frame and inside the
//     control it belongs to, and nothing else is drawn over it.
//
// Prints each screen at each size, and exits 1 if anything fails. A
// screenshot of each lands in .check/layout/.

import { spawnSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { FOLK } from "../src/core/pictures.ts"
import { emptySave } from "../src/save.ts"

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
  { w: 1024, h: 768, inset: { top: 24, right: 0, bottom: 20, left: 0 } },
  { w: 1440, h: 900, inset: none },
]

const MIN_TARGET = 44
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
  // Marks drawn without text (a lock, a shell row, a cost) must stay inside their control too.
  for (const el of document.querySelectorAll("button canvas, button .cost, button .earn, button .price, button .shells, button .tick, button .tile-sub, button .look-foot")) {
    // A house and Nod are drawn on squares with clear edges, larger than what is drawn; Nod's breathes.
    if (!shown(el) || el.matches(".house, .nod-art")) continue
    const owner = el.closest("button") as Element
    const rect = el.getBoundingClientRect()
    const o = owner.getBoundingClientRect()
    if (rect.top < o.top - 0.5 || rect.bottom > o.bottom + 0.5 || rect.left < o.left - 0.5 || rect.right > o.right + 0.5) {
      problems.push(`spills  ${el.className.toString() || el.tagName.toLowerCase()} out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
    }
  }
  // The doors, which are drawn: each touch area clear of the insets and of every control.
  type Peek = { at: { x: number; y: number }[]; done: readonly number[]; reach: { w: number; h: number; foot: number } } | null
  const peek = modal ? null : ((globalThis as { peekaburrowTest?: { peek?: () => Peek } }).peekaburrowTest?.peek?.() ?? null)
  if (peek && document.querySelector(".hud:not([hidden])")) {
    const rw = peek.reach.w / 2
    const rh = peek.reach.h / 2
    if (rw * 2 < minTarget || rh * 2 < minTarget) problems.push(`small    a door's touch area, ${px(rw * 2)}x${px(rh * 2)}`)
    for (const { x, y } of peek.at) {
      if (x - rw < inset.left - 1 || y - rh < inset.top - 1 || x + rw > W - inset.right + 1 || y + peek.reach.foot > H - inset.bottom + 1) problems.push(`unsafe   a door at ${px(x)},${px(y)}`)
      for (const el of controls) {
        const r = el.getBoundingClientRect()
        const ox = Math.min(r.right, x + rw) - Math.max(r.left, x - rw)
        const oy = Math.min(r.bottom, y + peek.reach.foot) - Math.max(r.top, y - rh)
        if (ox > 3 && oy > 3) problems.push(`overlap  a door at ${px(x)},${px(y)} and "${name(el)}" by ${px(ox)}x${px(oy)}`)
      }
    }
  }
  return problems
}

/** A child some twenty visits in, with everything open. */
function twentieth() {
  const s = emptySave()
  for (let i = 0; i < 40; i++) s.day[i] = 1 + (i % 3)
  for (let i = 0; i < 5; i++) s.moon[i] = 2
  s.village = FOLK.map((_, i) => (i * i * 3) % 420)
  s.book = { folk: "fffff", hats: "ffff0f0f3", socks: "2ffff" }
  s.friends = { dabble: { w: 12, l: 10, y: 7 }, velvet: { w: 3, l: 12, y: 1 }, nibble: { w: 1, l: 0, y: 1 } }
  s.walk = { best: 128, walks: 20 }
  s.daily = { date: "2026-01-01", daisies: 3, streak: 12, days: 12 }
  s.flowers = 118
  s.errandsDone = 60
  s.garden = s.garden.map((_, i) => (i % 3 === 0 && i / 3 < 13 ? i / 3 + 1 : 0))
  s.errands = [
    { k: "clean", need: 3, have: 1, who: 0 },
    { k: "folk", need: 8, have: 1, who: 2 },
    { k: "friend", need: 3, have: 2, who: 0 },
  ]
  s.seen = 3
  return s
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
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=3000&balance=700`)
    const connected = () => page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    await connected()
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    const widen = async () => {
      if (process.argv.includes("--wide")) await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    }
    await widen()
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    type Test = { pilot?: string | null; pace?: number; relayout?: () => void; hill?: (n: number, moon?: boolean) => void; walk?: () => void; friend?: (who: string, yard: string) => void }
    const pilot = (who: "perfect" | "young" | null, pace = 0.06) =>
      game().evaluate(
        (v: { who: string | null; pace: number }) => {
          const test = (globalThis as { peekaburrowTest?: Test }).peekaburrowTest as Test
          test.pilot = v.who
          test.pace = v.pace
        },
        { who, pace },
      )
    const go = (to: { hill?: number; moon?: boolean; friend?: string; yard?: string }) =>
      game().evaluate((v: { hill?: number; moon?: boolean; friend?: string; yard?: string }) => {
        const test = (globalThis as { peekaburrowTest?: Test }).peekaburrowTest as Test
        if (v.hill) test.hill?.(v.hill, v.moon ?? false)
        else if (v.friend) test.friend?.(v.friend, v.yard ?? "small")
        else test.walk?.()
      }, to)
    const click = (selector: string) => game().click(selector, { force: true })
    const insets = (inset: Insets) =>
      game().evaluate((v: Insets) => {
        ;(globalThis as { peekaburrowInsets?: Insets }).peekaburrowInsets = v
        ;(globalThis as { peekaburrowTest?: Test }).peekaburrowTest?.relayout?.()
      }, inset)

    /** Measure the screen as it is now at every size. */
    const sweep = async (screen: string) => {
      for (const size of SIZES) {
        await page.setViewportSize({ width: size.w, height: size.h })
        await page.waitForTimeout(120)
        await insets(size.inset)
        await page.waitForTimeout(230)
        const problems = await game().evaluate(measure, { minTarget: MIN_TARGET, inset: size.inset })
        await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z0-9]+/g, "-")}-${size.w}x${size.h}.png`) })
        checked += 1
        const where = `${screen.padEnd(20)} ${`${size.w}x${size.h}`.padEnd(9)}`
        if (problems.length === 0) console.log(`  ok    ${where}`)
        else {
          console.log(`  FAIL  ${where}`)
          for (const p of problems) console.log(`          ${p}`)
          failures.push(`${screen} at ${size.w}x${size.h}: ${problems.length}`)
        }
      }
      await page.setViewportSize({ width: first.w, height: first.h })
      await page.waitForTimeout(120)
      await insets(first.inset)
      await page.waitForTimeout(100)
    }
    const playing = () => game().waitForSelector(".hud:not([hidden])", { timeout: 10_000 })
    const carded = (kind: string) => game().waitForSelector(`.screen.result .card.${kind}`, { timeout: 120_000 })

    await game().waitForSelector(".screen.home .play")
    await page.waitForTimeout(1000)
    await sweep("title, first")
    await click(".screen.home .play")
    await playing()
    await page.waitForTimeout(500)
    await sweep("first hill")
    await host$("pause()")
    await sweep("first hill, paused")
    await host$("resume()")
    await click(".menu-btn")
    await game().waitForSelector(".sheet:not([hidden])")
    await sweep("menu")
    await page.keyboard.press("Escape")
    await pilot("perfect")
    await carded("hill")
    await pilot(null)
    await page.waitForTimeout(1100)
    await sweep("won")

    // Some twenty visits in.
    await page.evaluate(new Function(`return window.devhost.seedSave(${JSON.stringify(twentieth())})`) as () => unknown)
    await page.waitForTimeout(400)
    await connected()
    await page.waitForTimeout(900)
    await widen()
    await insets(first.inset)
    await sweep("title, twentieth")
    await click(".tile.hills")
    await game().waitForSelector(".screen.hills")
    for (const n of [0, 4, 7]) {
      await click(`.screen.hills [role=tab] >> nth=${n}`)
      await sweep(`hills ${n + 1}`)
    }
    await click(".screen.hills [role=tab] >> nth=0")
    await click(".moon-toggle")
    await sweep("hills by moonlight")
    await page.keyboard.press("Escape")
    await click(".tile.friends")
    await game().waitForSelector(".screen.friends")
    await sweep("friends")
    await page.keyboard.press("Escape")
    await click(".tile.village")
    await game().waitForSelector(".plot")
    await sweep("village")
    await click(".plot >> nth=9")
    await game().waitForSelector(".visit")
    await sweep("a family")
    await page.keyboard.press("Escape")
    await click(".screen.village [role=tab] >> nth=1")
    for (let i = 0; i < 4; i++) {
      if (i === 0 || i === 3) await sweep(`pictures ${i + 1}`)
      await click(".turn.nxt")
    }
    await click(".screen.village [role=tab] >> nth=2")
    await sweep("errands")
    await page.keyboard.press("Escape")
    await click(".tile.looks")
    await game().waitForSelector(".screen.looks")
    for (const n of [0, 1, 2]) {
      await click(`.screen.looks [role=tab] >> nth=${n}`)
      await sweep(`looks ${n + 1}`)
    }
    await page.keyboard.press("Escape")

    // The largest hill, threes, and a friend.
    await go({ hill: 48 })
    await playing()
    await pilot("perfect", 0.12)
    await page.waitForTimeout(2500)
    await pilot(null)
    await sweep("thirty-six doors")
    await go({ hill: 37 })
    await page.waitForTimeout(700)
    await sweep("threes")
    await go({ friend: "nibble", yard: "large" })
    await page.waitForTimeout(700)
    await sweep("with a friend")
    await pilot("perfect")
    await carded("match")
    await pilot(null)
    await page.waitForTimeout(500)
    await sweep("match over")

    // The walk, until the lanterns are out; lit again by a right answer; out for good.
    await go({})
    await playing()
    await sweep("the walk")
    await pilot("young")
    await carded("dark-card")
    await pilot(null)
    await sweep("lanterns out")
    await host$(`set({ next: "correct" })`)
    await click(".dark-card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, lit")
    await host$("resume()")
    await playing()
    await pilot("young")
    await carded("walk")
    await pilot(null)
    await page.waitForTimeout(400)
    await sweep("walk over")

    // Hills until a parcel comes; missed, and then the next one opened.
    for (const outcome of ["incorrect", "correct"] as const) {
      for (let i = 0; i < 4; i++) {
        await go({ hill: 1 })
        await playing()
        await pilot("perfect")
        await carded("hill")
        await pilot(null)
        if (await game().evaluate(() => document.querySelector(".card .offer") !== null)) break
      }
      await page.waitForTimeout(1000)
      if (outcome === "correct") await sweep("won, parcel")
      await host$(`set({ next: "${outcome}" })`)
      await click(".card .offer")
      await game().waitForSelector(".moment-card")
      await host$("pause()")
      await sweep(outcome === "correct" ? "moment, present" : "moment, missed")
      await host$("resume()")
      await carded("hill")
      if (outcome === "correct") await sweep("won, present")
    }

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end")
  } finally {
    await browser.close()
    await host.close()
  }
  console.log(failures.length === 0 ? `layout: ${checked} screens and sizes, all fit.` : `layout: ${failures.length} of ${checked} do not fit.`)
  if (failures.length > 0) {
    for (const f of failures) if (f.startsWith("logged") || f.startsWith("the game")) console.log(`  ${f}`)
    process.exit(1)
  }
}

main().catch((error: unknown) => {
  console.error("[layout] failed", error)
  process.exit(1)
})
