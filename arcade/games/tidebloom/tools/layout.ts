#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (after npm run build)
//     node tools/layout.ts --wide   the same, in a wide font: Linux runners'
//                                   fonts are wider than a Mac's
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title, the levels,
// the cove and a friend's page, the wardrobe and each of its shelves, a pool in play, held by
// the host's pause, its menu, a level won with the treasure clam, the moment
// after a problem, the card after it, no room with the wave on offer, a pool
// carried on after a wave, the endless summary, a level won carelessly with
// the tide's help, the end card)
// and at each frame size, with that device's safe-area insets, measures inside
// the game's frame:
//
//   * every control lies wholly inside the frame, outside the safe-area
//     insets, and inside every box that clips it;
//   * every control is at least 44 px each way;
//   * no two controls overlap;
//   * every piece of visible text lies inside the frame and inside the
//     control it belongs to, and nothing else is drawn over it.
//
//   * every goal in the bar has its picture.
//
// It taps every kind of button twice, quickly, at five sizes: the second tap
// must do nothing on the screen the first one brought up, and nothing may be
// spent.
//
// On a phone held sideways it also drags with a finger (real touches): a piece
// to every row of a small pool and a large one, and a drop in the bottom row.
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

type Point = { x: number; y: number }
type Row = { row: number; x: number; y: number; drag: { from: Point; to: Point } }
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

/** Phones held sideways, where the pool runs down to the edge of the glass: a finger drags to every row. */
const SIDEWAYS = [
  { w: 568, h: 276 },
  { w: 667, h: 331 },
  { w: 800, h: 360 },
] as const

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
  mouse: { click(x: number, y: number): Promise<void> }
  screenshot(options: { path: string }): Promise<unknown>
  waitForTimeout(ms: number): Promise<void>
  evaluate<T>(fn: () => T): Promise<T>
  waitForFunction(fn: () => unknown, arg?: unknown, options?: { timeout?: number }): Promise<unknown>
  keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void>; press(key: string): Promise<void> }
  context(): { newCDPSession(page: Page): Promise<{ send(method: string, params: unknown): Promise<unknown> }> }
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
  // The shells in the bar stand clear of what is beside them, tipped or not.
  const shells = document.querySelector(".moves-shells")
  if (shells && shown(shells)) {
    const a = shells.getBoundingClientRect()
    for (const el of document.querySelectorAll(".hud .menu-btn, .hud .pearls, .hud .hud-tools")) {
      const c = el.getBoundingClientRect()
      if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 0 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 0) problems.push(`overlap  the shells and .${el.className}`)
    }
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
  // A goal without its picture says nothing to a child who cannot read, and little to one who can.
  for (const el of document.querySelectorAll(".goals .chip")) {
    if (!shown(el)) continue
    const art = el.querySelector("canvas")
    const r = art?.getBoundingClientRect()
    if (!art || !shown(art) || !r || r.width < 14 || r.height < 14) problems.push(`goal     "${name(el)}" has no picture`)
  }
  // The score stays in its own box.
  const score = document.querySelector(".moves-num")
  if (score && shown(score)) {
    const r = score.getBoundingClientRect()
    const o = (score.parentElement as Element).getBoundingClientRect()
    if (r.left < o.left - 0.5 || r.right > o.right + 0.5) problems.push(`spills  the score "${score.textContent}" out of its box`)
  }
  // Marks drawn without text (a lock, a shell row, a cost) must stay inside their control too.
  for (const el of document.querySelectorAll("button canvas, button .cost, button .earn, button .price, button .shells, button .friend-count")) {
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
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=3000&balance=3000`)
    await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    if (process.argv.includes("--wide")) {
      await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    }
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    type Test = { pilot?: string | null }
    const pilot = (who: "careful" | "careless" | null) =>
      game().evaluate((v: string | null) => {
        ;((globalThis as { tidebloomTest?: Test }).tidebloomTest as Test).pilot = v
      }, who)
    // A screen that has just come up takes no second tap for a moment, on
    // purpose (`Settle`, in app.ts): wait, as a finger would, until it does.
    const click = async (selector: string) => {
      await game().waitForSelector(selector, { state: "attached" })
      await page.waitForTimeout(500)
      await game().click(selector, { force: true })
    }
    const insets = (inset: Insets) =>
      game().evaluate((v: Insets) => {
        ;(globalThis as { tidebloomInsets?: Insets }).tidebloomInsets = v
        ;(globalThis as { tidebloomTest?: { relayout?: () => void } }).tidebloomTest?.relayout?.()
      }, inset)

    /** Measure the screen as it is now at every size. */
    const sweep = async (screen: string, put: (() => Promise<unknown>) | null = null) => {
      for (const size of SIZES) {
        await insets(size.inset)
        await page.setViewportSize({ width: size.w, height: size.h })
        // One that is not the same at every size is put up anew.
        if (put) {
          await page.waitForTimeout(200)
          await put()
          await page.waitForTimeout(500)
        }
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

    // One finger, as the browser hears a real one.
    const cdp = await page.context().newCDPSession(page)
    const finger = (type: "touchStart" | "touchMove" | "touchEnd", at?: Point) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at.x, y: at.y }] : [] })
    const drag = async (from: Point, to: Point) => {
      await finger("touchStart", from)
      for (let i = 1; i <= 6; i++) await finger("touchMove", { x: from.x + ((to.x - from.x) * i) / 6, y: from.y + ((to.y - from.y) * i) / 6 })
      // The browser hands touches on once a frame.
      await page.waitForTimeout(120)
    }
    /** Every row of the pool now in play, by finger, on phones held sideways; then a drop in the lowest. */
    const reach = async (pool: string, again: () => Promise<void>) => {
      await insets(none)
      for (const size of SIDEWAYS) {
        await page.setViewportSize({ width: size.w, height: size.h })
        await again()
        // From its start: a drop at the last size took a place in the lowest row.
        await game().evaluate(() => (globalThis as { tidebloomTest?: { restart?: () => void } }).tidebloomTest?.restart?.())
        await page.waitForTimeout(700)
        const read = () =>
          game().evaluate(() => {
            const t = (globalThis as unknown as { tidebloomTest: { rows(): Row[]; held(): { x: number; y: number } | null; state(): { moves: number; rows: number } } }).tidebloomTest
            return { rows: t.rows(), held: t.held(), moves: t.state().moves, height: t.state().rows }
          })
        const { rows, moves, height } = await read()
        const wrong: string[] = []
        if (rows.length < 5) wrong.push(`only ${rows.length} rows have a place to try`)
        if (!rows.some((r) => r.row === height - 1)) wrong.push("the bottom row has no place to try")
        for (const r of rows) {
          await drag(r.drag.from, r.drag.to)
          const { held } = await read()
          if (held?.x !== r.x || held.y !== r.y) wrong.push(`row ${r.row + 1}: the finger is at ${Math.round(r.drag.to.x)},${Math.round(r.drag.to.y)} for ${r.x},${r.y}, and the piece would land at ${held ? `${held.x},${held.y}` : "no place"}`)
          if (r === rows.at(-1)) await page.screenshot({ path: join(SHOTS, `finger-${pool}-${size.w}x${size.h}.png`) })
          else await finger("touchMove", r.drag.from)
          await finger("touchEnd")
          await page.waitForTimeout(r === rows.at(-1) ? 100 : 350)
        }
        if ((await read()).moves !== moves + 1) wrong.push("the drop in the lowest row did not land")
        checked += 1
        console.log(`  ${wrong.length === 0 ? "ok  " : "FAIL"}  ${`finger, ${pool}`.padEnd(18)} ${size.w}x${size.h}`)
        for (const line of wrong) console.log(`          ${line}`)
        if (wrong.length > 0) failures.push(`a finger in ${pool} at ${size.w}x${size.h}: ${wrong.length}`)
      }
      await insets(first.inset)
      await page.setViewportSize({ width: first.w, height: first.h })
      await page.waitForTimeout(200)
    }

    type Hooks = { open(what: string): void; state(): { card: string } }
    const open = (what: string) =>
      game().evaluate((v: string) => (globalThis as unknown as { tidebloomTest: Hooks }).tidebloomTest.open(v), what)
    const balance = () => page.evaluate(() => (window as unknown as { devhost: { state(): { balance: number | null } } }).devhost.state().balance)
    /** Every kind of button, tapped twice as a child taps: the second must not press the screen the first brought up. */
    const doubles = async () => {
      await game().evaluate(() => {
        const w = window as unknown as { presses: string[]; tidebloomTest: Hooks }
        w.presses = []
        document.addEventListener("click", (e) => {
          const button = (e.target as Element).closest("button")
          if (button) w.presses.push(`${w.tidebloomTest.state().card} | ${button.getAttribute("aria-label") ?? button.textContent ?? ""}`)
        }, true)
      })
      const had = await balance()
      const steps: readonly (readonly [string, string])[] = [
        ["home", ".screen button:not(:disabled)"],
        ["map", ".close-x, .turn:not(:disabled), .level:not(:disabled)"],
        ["cove", ".close-x, .friend"],
        ["wardrobe", ".close-x, .tab, .swatch"],
        ["won", ".result-card button:not(.offer):not(:disabled)"],
        ["stuck", ".result-card button:not(.offer):not(:disabled)"],
        ["summary", ".result-card button:not(:disabled)"],
      ]
      for (const size of SIZES.filter((s) => s.w !== 667 && s.w !== 1280)) {
        await insets(size.inset)
        await page.setViewportSize({ width: size.w, height: size.h })
        await page.waitForTimeout(300)
        const wrong: string[] = []
        let tapped = 0
        for (const [what, selector] of steps) {
          for (let k = 0; k < 8; k++) {
            await open(what)
            await page.waitForTimeout(500)
            const spot = await game().evaluate(({ q, i }: { q: string; i: number }) => {
              const r = document.querySelectorAll(q)[i]?.getBoundingClientRect()
              return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null
            }, { q: selector, i: k })
            if (!spot) {
              if (k === 0) wrong.push(`${what}: no button to tap`)
              break
            }
            await game().evaluate(() => {
              ;(window as unknown as { presses: string[] }).presses = []
            })
            await page.mouse.click(spot.x, spot.y)
            await page.waitForTimeout(110)
            await page.mouse.click(spot.x, spot.y)
            await page.waitForTimeout(40)
            const presses = await game().evaluate(() => (window as unknown as { presses: string[] }).presses)
            tapped += 1
            if (presses.length === 0) wrong.push(`${what}: the first tap at ${Math.round(spot.x)},${Math.round(spot.y)} did nothing`)
            if (new Set(presses.map((p) => p.split(" | ")[0])).size > 1) wrong.push(`${what}: ${presses.join(", then ")}`)
          }
        }
        if ((await balance()) !== had) wrong.push(`points went from ${had} to ${await balance()}`)
        checked += 1
        console.log(`  ${wrong.length === 0 ? "ok  " : "FAIL"}  ${`double taps (${tapped})`.padEnd(18)} ${size.w}x${size.h}`)
        for (const line of wrong) console.log(`          ${line}`)
        if (wrong.length > 0) failures.push(`double taps at ${size.w}x${size.h}: ${wrong.length}`)
      }
      await open("home")
      await insets(first.inset)
      await page.setViewportSize({ width: first.w, height: first.h })
      await page.waitForTimeout(600)
    }

    await game().waitForSelector(".screen.home .play")
    if (process.argv.includes("--doubles")) {
      await doubles()
      return
    }
    await sweep("title")

    await click(".tile.levels")
    await game().waitForSelector(".screen.map")
    await sweep("levels")
    // The place with the longest name.
    for (let i = 0; i < 5; i++) await click(".turn.next")
    await sweep("levels, far")
    await page.keyboard.press("Escape")

    await click(".tile.cove")
    await game().waitForSelector(".screen.cove")
    await sweep("cove")
    await click(".friend >> nth=0")
    await game().waitForSelector(".friend-page")
    await sweep("friend, not found")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")

    await click(".tile.style")
    await game().waitForSelector(".screen.wardrobe")
    for (let i = 0; i < 3; i++) {
      await click(`.screen.wardrobe [role=tab] >> nth=${i}`)
      const label = await game().evaluate((n: number) => document.querySelectorAll(".screen.wardrobe [role=tab]")[n]?.textContent?.trim() ?? String(n), i)
      await sweep(`wardrobe ${label.toLowerCase()}`)
    }
    // A look not had yet, tapped: large, with its price on a button of its own, and nothing spent.
    const before = await balance()
    await click(".screen.wardrobe [role=tab] >> nth=0")
    await click(`.screen.wardrobe .swatch.shop[aria-label*="900"]`)
    await game().waitForSelector(".screen.wardrobe .get")
    if ((await balance()) !== before) failures.push("a look only looked at was paid for")
    await sweep("wardrobe, a price")
    await page.keyboard.press("Escape")

    // The first pool, taught by a hand.
    await click(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(600)
    await sweep("run")
    await host$("pause()")
    await sweep("run, paused")
    await host$("resume()")
    await click(".hud .menu-btn")
    await game().waitForSelector(".sheet:not([hidden])")
    await sweep("menu")
    await page.keyboard.press("Escape")

    // Four goals and a clock: the fullest bar there is.
    await game().evaluate(() => (globalThis as { tidebloomTest?: { level?: (n: number) => void } }).tidebloomTest?.level?.(32))
    await page.waitForTimeout(300)
    await sweep("run, four goals")
    await game().evaluate(() => (globalThis as { tidebloomTest?: { level?: (n: number) => void } }).tidebloomTest?.level?.(1))

    // By finger, in the smallest pool there is and in one with four goals.
    const level = (n: number) => () =>
      game().evaluate((v: number) => {
        ;(globalThis as { tidebloomTest?: { level?: (n: number) => void } }).tidebloomTest?.level?.(v)
      }, n)
    await reach("pool 1", level(1))
    await reach("pool 32", level(32))
    if (process.argv.includes("--finger")) return
    await level(1)()

    // Three pools won by the careful pilot: the third card carries the treasure clam.
    await pilot("careful")
    for (let i = 0; i < 3; i++) {
      await game().waitForSelector(".screen.result .result-card.won", { timeout: 60_000 })
      if (i < 2) {
        await page.waitForTimeout(300)
        await click(".result-card .next")
        await game().waitForSelector(".hud:not([hidden])")
      }
    }
    await pilot(null)
    await game().waitForSelector(".result-card .offer")
    await sweep("won, clam")

    // A problem answered: the moment after it, held by the host's pause while measured.
    await host$(`set({ next: "correct" })`)
    await click(".result-card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, gift")
    await host$("resume()")
    await game().waitForSelector(".screen.result .result-card.won", { timeout: 5_000 })
    await sweep("won, gift")

    // Endless, played carelessly until nothing fits: the wave on offer.
    await click(".result-card .round")
    await game().waitForSelector(".screen.map")
    await page.keyboard.press("Escape")
    await game().waitForSelector(".tile.endless:not([disabled])")
    await click(".tile.endless")
    await game().waitForSelector(".hud:not([hidden])")
    await pilot("careless")
    await game().waitForSelector(".result-card.stuck", { timeout: 120_000 })
    await pilot(null)
    await sweep("no room, wave")
    await host$(`set({ next: "correct" })`)
    await click(".result-card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, wave")
    await host$("resume()")
    await game().waitForSelector(".hud:not([hidden])", { timeout: 5_000 })
    await page.waitForTimeout(500)
    await sweep("run, endless")
    await pilot("careless")
    await game().waitForSelector(".result-card.stuck, .result-card.summary", { timeout: 120_000 })
    await pilot(null)
    if (await game().evaluate(() => document.querySelector(".result-card.stuck") !== null)) {
      await sweep("no room, undo")
      await click(".result-card.stuck .secondary:last-child")
    }
    await game().waitForSelector(".result-card.summary")
    await sweep("summary")

    // A level played carelessly: never lost, the tide helping, a shell or two at the end.
    await click(".result-card .round")
    await click(".tile.levels")
    await game().waitForSelector(".screen.map")
    await click(".screen.map .level >> nth=3")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(300)
    await sweep("run, level")
    await pilot("careless")
    await game().waitForSelector(".result-card.won", { timeout: 120_000 })
    await pilot(null)
    await page.waitForTimeout(400)
    await sweep("won, careless")

    // A friend's page in the cove.
    await click(".result-card.won .round")
    await game().waitForSelector(".screen.map")
    await page.keyboard.press("Escape")
    await click(".tile.cove")
    await game().waitForSelector(".screen.cove")
    await click(".friend.found >> nth=0")
    await game().waitForSelector(".friend-page")
    await sweep("friend")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")

    // Each size as it first comes up: a bar that is fitted again by the turn of the frame hides one that was not.
    await sweep("run, longest goals", async () => {
      await open("few pearls")
      await page.waitForTimeout(120)
      await open("goals")
    })
    await sweep("run, kelp sprouts", () => open("sprouts"))
    await sweep("run, a find", () => open("find"))
    await sweep("run, a sea star", () => open("star"))
    await sweep("won, much that is new", () => open("news"))
    await open("home")
    await game().waitForSelector(".screen.home")
    await doubles()
    await sweep("title, a great best")

    // A new endless run, played carelessly until nothing fits; the wave's problem missed.
    await click(".tile.endless")
    await game().waitForSelector(".hud:not([hidden])")
    await pilot("careless")
    await game().waitForSelector(".result-card.stuck .offer", { timeout: 120_000 })
    await pilot(null)
    await host$(`set({ next: "incorrect" })`)
    // The offer, and the way on in the same breath: the way on does nothing while the problem is on its way.
    const heldOn = await game().evaluate(() => {
      const card = document.querySelector(".result-card.stuck")
      card?.querySelector<HTMLButtonElement>(".offer")?.click()
      card?.querySelector<HTMLButtonElement>(".result-actions .secondary:last-child")?.click()
      return card !== null && card.isConnected
    })
    if (!heldOn) failures.push("a problem is on its way: the button beside it still answered")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, missed")
    await host$("resume()")

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end")
  } finally {
    await browser.close()
    await host.close()
  }
  console.log(failures.length === 0 ? `layout: ${checked} screens and sizes, all fit.` : `layout: ${failures.length} of ${checked} do not fit.`)
  for (const failure of failures) console.log(`  ${failure}`)
  if (failures.length > 0) process.exit(1)
}

main().catch((error: unknown) => {
  console.error("[layout] failed", error)
  process.exit(1)
})
