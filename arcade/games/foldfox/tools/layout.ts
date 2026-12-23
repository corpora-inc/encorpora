#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (after npm run build)
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title, the missions,
// each shelf of the wardrobe, a run with its HUD, a run held by the host's
// pause, the offer to carry on after a crash, the moment after a problem, the
// countdown, the results card with a gift, the end card) and at each frame
// size, with that device's safe-area insets, measures inside the game's frame:
//
//   * every control (a button, a pad) lies wholly inside the frame and inside
//     every box that clips it: nothing to scroll to, nothing cut off;
//   * every control is at least 44 px each way;
//   * no two controls overlap;
//   * every piece of visible text lies inside the frame, and inside the
//     control it belongs to;
//   * no text is cut by its own box (an ellipsis, a squeezed line) or by a
//     box around it, and nothing else on the screen draws over it.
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

type Insets = { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

/** Frames a child plays in, with the safe area a host reports there: phones upright and sideways, a tablet, a laptop. */
export const SIZES: readonly (readonly [number, number, Insets])[] = [
  [320, 568, { top: 20, right: 0, bottom: 0, left: 0 }],
  [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }],
  [768, 1024, { top: 24, right: 0, bottom: 20, left: 0 }],
  [1280, 800, NONE],
  [832, 384, { top: 0, right: 47, bottom: 21, left: 47 }],
  [568, 276, { top: 0, right: 0, bottom: 0, left: 0 }],
  [667, 331, { top: 0, right: 0, bottom: 21, left: 0 }],
]

const MIN_TARGET = 44
const SHOTS = join(HERE, ".check", "layout")

type Frame = {
  evaluate<T, A>(fn: (arg: A) => T, arg: A): Promise<T>
  evaluate<T>(fn: () => T): Promise<T>
  waitForSelector(selector: string, options?: { timeout?: number; state?: "visible" | "attached" }): Promise<unknown>
  click(selector: string): Promise<void>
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

/** Runs inside the game's frame: what does not fit, or reaches into the safe area. */
function measure(args: { minTarget: number; insets: Insets }): string[] {
  const { minTarget, insets } = args
  const W = window.innerWidth
  const H = window.innerHeight
  const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const name = (el: Element) => {
    const label = el.getAttribute("aria-label") ?? el.textContent?.trim() ?? ""
    return (label || el.className.toString()).replace(/\s+/g, " ").slice(0, 28)
  }
  const box = (el: Element) => {
    let l = insets.left
    let t = insets.top
    let r = W - insets.right
    let b = H - insets.bottom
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
  const controls = [...document.querySelectorAll("button")].filter(shown)
  for (const el of controls) {
    const rect = el.getBoundingClientRect()
    const clip = box(el)
    if (rect.left < clip.l - 0.5 || rect.top < clip.t - 0.5 || rect.right > clip.r + 0.5 || rect.bottom > clip.b + 0.5) {
      problems.push(`clipped  "${name(el)}" at ${px(rect.left)},${px(rect.top)} ${px(rect.width)}x${px(rect.height)}, visible box ${px(clip.l)},${px(clip.t)} to ${px(clip.r)},${px(clip.b)}`)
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
    const owner = el.closest("button")
    if (owner && owner !== el) {
      const o = owner.getBoundingClientRect()
      if (rect.left < o.left - 0.5 || rect.top < o.top - 0.5 || rect.right > o.right + 0.5 || rect.bottom > o.bottom + 0.5) {
        problems.push(`spills  "${text}" out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
      }
    }
  }
  // Text is never cut by its own box (an ellipsis, a squeezed line) nor drawn
  // over by anything beside it: a name under a price row, a label over an icon.
  const textRect = (el: Element) => {
    let l = Number.POSITIVE_INFINITY
    let t = Number.POSITIVE_INFINITY
    let r = Number.NEGATIVE_INFINITY
    let b = Number.NEGATIVE_INFINITY
    for (const n of el.childNodes) {
      if (n.nodeType !== Node.TEXT_NODE || (n.textContent ?? "").trim() === "") continue
      const range = document.createRange()
      range.selectNodeContents(n)
      for (const q of range.getClientRects()) {
        if (q.width === 0 || q.height === 0) continue
        l = Math.min(l, q.left)
        t = Math.min(t, q.top)
        r = Math.max(r, q.right)
        b = Math.max(b, q.bottom)
      }
    }
    return Number.isFinite(l) ? { l, t, r, b } : null
  }
  const ink: { el: Element; l: number; t: number; r: number; b: number; text: boolean }[] = []
  for (const el of document.querySelectorAll(".screen:not([hidden]) *, .hud:not([hidden]) *")) {
    if (!shown(el)) continue
    const own = textRect(el)
    if (own) {
      ink.push({ el, ...own, text: true })
      continue
    }
    if (el.children.length > 0) continue
    const q = el.getBoundingClientRect()
    if (q.width < 2 || q.height < 2) continue
    const style = getComputedStyle(el)
    const paints = el.tagName === "CANVAS" || style.backgroundImage !== "none" || (style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent")
    if (paints) ink.push({ el, l: q.left, t: q.top, r: q.right, b: q.bottom, text: false })
  }
  for (const a of ink) {
    if (!a.text) continue
    const label = (a.el.textContent ?? "").trim().slice(0, 28)
    const style = getComputedStyle(a.el)
    const clips = style.overflowX !== "visible" || style.overflowY !== "visible"
    if (clips && (a.el.scrollWidth > a.el.clientWidth + 1 || a.el.scrollHeight > a.el.clientHeight + 1)) {
      problems.push(`cut      "${label}": its box shows ${px(a.el.clientWidth)}x${px(a.el.clientHeight)} of ${px(a.el.scrollWidth)}x${px(a.el.scrollHeight)}`)
    }
    const clip = box(a.el)
    const own = a.el.getBoundingClientRect()
    const l = Math.max(clip.l, clips ? own.left : clip.l)
    const t = Math.max(clip.t, clips ? own.top : clip.t)
    const r = Math.min(clip.r, clips ? own.right : clip.r)
    const b = Math.min(clip.b, clips ? own.bottom : clip.b)
    if (a.l < l - 1 || a.t < t - 1 || a.r > r + 1 || a.b > b + 1) {
      problems.push(`cut      "${label}" at ${px(a.l)},${px(a.t)} to ${px(a.r)},${px(a.b)}, shown ${px(l)},${px(t)} to ${px(r)},${px(b)}`)
    }
    for (const c of ink) {
      if (c === a || c.el.contains(a.el) || a.el.contains(c.el)) continue
      const w = Math.min(a.r, c.r) - Math.max(a.l, c.l)
      const h = Math.min(a.b, c.b) - Math.max(a.t, c.t)
      if (w > 1 && h > 1) {
        const other = c.text ? `"${(c.el.textContent ?? "").trim().slice(0, 20)}"` : c.el.className.toString() || c.el.tagName.toLowerCase()
        problems.push(`covered  "${label}" and ${other} by ${px(w)}x${px(h)}`)
      }
    }
  }
  // Marks drawn without text (a lock, a star row) must stay inside their control too.
  for (const el of document.querySelectorAll("button .lock, button .price, button .earn, button canvas, button .paper-chip, button .trail-chip, button .dots")) {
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
    const [w0, h0] = SIZES[0] as readonly [number, number, Insets]
    const page = await (await browser.newContext({ viewport: { width: w0, height: h0 } })).newPage()
    page.on("pageerror", (error) => failures.push(`the game threw: ${error.message}`))
    page.on("console", (message) => {
      if (message.type() === "error") failures.push(`logged: ${message.text().slice(0, 200)}`)
    })
    // The whole frame is the game's; each size below sets the insets a host would report there.
    // Every move learned, two runs played: no teaching pause, and the next run's card carries the gift.
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900&next=correct`)
    await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    await host$(`seedSave(${JSON.stringify({ v: 1, learned: 7, runs: 2, best: 400, far: 300, stars: 180, done: 4, rank: 1 })})`)
    await page.waitForTimeout(400)
    await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }

    /** Measure the screen as it is now at every size. */
    const sweep = async (screen: string) => {
      for (const [width, height, insets] of SIZES) {
        await page.setViewportSize({ width, height })
        await game().evaluate((i: Insets) => {
          for (const side of ["top", "right", "bottom", "left"] as const) document.documentElement.style.setProperty(`--arcade-safe-${side}`, `${i[side]}px`)
        }, insets)
        await page.waitForTimeout(250)
        const problems = await game().evaluate(measure, { minTarget: MIN_TARGET, insets })
        await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z]+/g, "-")}-${width}x${height}.png`) })
        checked += 1
        const where = `${screen.padEnd(16)} ${`${width}x${height}`.padEnd(9)}`
        if (problems.length === 0) console.log(`  ok    ${where}`)
        else {
          console.log(`  FAIL  ${where}`)
          for (const p of problems) console.log(`          ${p}`)
          failures.push(`${screen} at ${width}x${height}: ${problems.length}`)
        }
      }
      await page.setViewportSize({ width: w0, height: h0 })
      await page.waitForTimeout(200)
    }

    await game().waitForSelector(".screen.title .play")
    await sweep("title")

    await game().click(".title-row .tile:nth-child(1)")
    await game().waitForSelector(".screen.missions")
    await sweep("missions")
    await page.keyboard.press("Escape")
    // A card just up takes no press for a moment: that is the end of a double tap.
    await page.waitForTimeout(400)

    await game().click(".title-row .tile:nth-child(2)")
    await game().waitForSelector(".screen.wardrobe")
    const shelves = await game().evaluate(() => document.querySelectorAll(".screen.wardrobe [role=tab]").length)
    for (let i = 0; i < shelves; i++) {
      await game().click(`.screen.wardrobe [role=tab] >> nth=${i}`)
      const label = await game().evaluate((n: number) => document.querySelectorAll(".screen.wardrobe [role=tab]")[n]?.textContent?.trim() ?? String(n), i)
      await sweep(`wardrobe ${label.toLowerCase()}`)
    }
    await page.keyboard.press("Escape")
    // A card just up takes no press for a moment: that is the end of a double tap.
    await page.waitForTimeout(400)

    /**
     * Let the run go on until a screen comes. A sheet across the road waits for
     * the child for as long as they like, so it is folded the way the hint shows.
     */
    const runTo = async (selector: string) => {
      for (const end = Date.now() + 60_000; Date.now() < end; ) {
        const there = await game().evaluate((wanted: string) => {
          const way = document.querySelector(".hint.folding:not([hidden])")?.classList
          const key = way?.contains("left") ? "ArrowLeft" : way?.contains("right") ? "ArrowRight" : way?.contains("up") ? "ArrowUp" : way?.contains("down") ? "ArrowDown" : null
          if (key) window.dispatchEvent(new KeyboardEvent("keydown", { key }))
          return document.querySelector(wanted) !== null
        }, selector)
        if (there) break
        await page.waitForTimeout(200)
      }
      await game().waitForSelector(selector, { timeout: 5_000 })
    }

    // A run, not steered: the first thing in the way ends it.
    await game().click(".screen.title .play")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(300)
    await host$("pause()")
    await sweep("run, paused")
    await host$("resume()")
    await runTo(".screen.revive .carry")
    await host$("pause()")
    await sweep("carry on?")
    await host$("resume()")
    await game().click(".screen.revive .carry")
    await game().waitForSelector(".screen.moment .moment-card")
    await host$("pause()")
    await sweep("moment")
    await host$("resume()")
    await game().waitForSelector(".screen.countdown .count")
    await host$("pause()")
    await sweep("countdown")
    await host$("resume()")

    await runTo(".result-card .offer")
    await sweep("results, gift")

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end")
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
