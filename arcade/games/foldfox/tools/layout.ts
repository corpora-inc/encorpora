#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (after npm run build)
//     node tools/layout.ts --wide   the same, in a wide font: Linux runners'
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
//   * no mark in a tile (a picture, a lock, a coin) is cut by it, by the edge
//     of its own canvas, or drawn over another mark or a word;
//   * the runner is wholly on screen in a run, and the results card shows all
//     three missions;
//   * the eight animals, in one paper, differ in outline alone;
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
import { fullSave } from "../src/full.ts"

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
  // In a tile or a row, every mark and word has a place of its own, inside it.
  for (const tile of document.querySelectorAll(".swatch, .prize, .chip-stat, .mission, .tile, .result-actions button, .swap, .offer, .carry")) {
    if (!shown(tile)) continue
    const t = tile.getBoundingClientRect()
    const marks: { what: string; l: number; t: number; r: number; b: number }[] = []
    for (const el of tile.querySelectorAll("*")) {
      if (!shown(el) || el.closest(".new-mark, .check") || (el.closest("svg") && el.tagName.toLowerCase() !== "svg")) continue
      const words = textRect(el)
      const q = words ?? el.getBoundingClientRect()
      const box4 = words ?? { l: (q as DOMRect).left, t: (q as DOMRect).top, r: (q as DOMRect).right, b: (q as DOMRect).bottom }
      const style = getComputedStyle(el)
      const paints = words !== null || el.tagName === "CANVAS" || el.tagName.toLowerCase() === "svg" || (el.children.length === 0 && (style.backgroundImage !== "none" || (style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent")))
      if (!paints || box4.r - box4.l < 1 || box4.b - box4.t < 1) continue
      const what = words ? `"${(el.textContent ?? "").trim().slice(0, 16)}"` : el.getAttribute("class") || el.tagName.toLowerCase()
      marks.push({ what, ...box4 })
    }
    for (const [i, a] of marks.entries()) {
      if (a.l < t.left - 0.5 || a.t < t.top - 0.5 || a.r > t.right + 0.5 || a.b > t.bottom + 0.5) problems.push(`cut mark ${a.what} runs out of "${name(tile)}" at ${px(a.l)},${px(a.t)} to ${px(a.r)},${px(a.b)}, tile ${px(t.left)},${px(t.top)} to ${px(t.right)},${px(t.bottom)}`)
      for (const c of marks.slice(i + 1)) {
        const w = Math.min(a.r, c.r) - Math.max(a.l, c.l)
        const h = Math.min(a.b, c.b) - Math.max(a.t, c.t)
        // A picture keeps some air round it, and a line of type has some above and below.
        if (w > 1 && h > 2.5) problems.push(`over     ${a.what} and ${c.what} in "${name(tile)}" by ${px(w)}x${px(h)}`)
      }
    }
  }
  // A picture is not cut by the edge of its own canvas.
  for (const c of document.querySelectorAll<HTMLCanvasElement>(".swatch canvas, .prize canvas, canvas.portrait")) {
    if (!shown(c) || c.width === 0) continue
    const g = c.getContext("2d")
    if (!g) continue
    const cut = (x: number, y: number, w: number, h: number) => g.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v > 60)
    const sides = [cut(0, 0, c.width, 1) && "top", cut(0, 0, 1, c.height) && "left", cut(c.width - 1, 0, 1, c.height) && "right", cut(0, c.height - 1, c.width, 1) && "bottom"].filter(Boolean)
    const land = c.closest(".prize")?.getAttribute("data-key")?.startsWith("land:")
    if (sides.length > 0 && !land) problems.push(`picture  "${name(c.closest(".swatch, .prize") ?? c)}" is cut at its ${sides.join(" and ")}`)
  }
  const missions = [...document.querySelectorAll(".result-card .mission")]
  if (missions.length > 0 && missions.filter(shown).length !== 3) problems.push(`missions ${missions.filter(shown).length} of 3 on the card`)
  // In a run the runner is wholly on screen, however the screen was turned.
  if (document.querySelector(".hud:not([hidden])")) {
    const at = (document.querySelector<HTMLElement>("canvas.stage")?.dataset.runner ?? "").split(" ").map(Number)
    const [x = -1, top = -1, feet = 1e9] = at
    if (x < 0 || x > W || top < 0 || feet > H) problems.push(`runner   drawn at ${at.join(" ")} on ${W}x${H}`)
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

/** Runs inside the game's frame, on the shelf of animals: how alike the outlines are, 1 being the same. */
function outlines(): { a: string; b: string; alike: number }[] {
  const size = 44
  const shapes = [...document.querySelectorAll(".swatch:not(.page-on)")].map((tile) => {
    const from = tile.querySelector("canvas") as HTMLCanvasElement
    const c = document.createElement("canvas")
    c.width = c.height = size
    const g = c.getContext("2d") as CanvasRenderingContext2D
    g.drawImage(from, 0, 0, size, size)
    const d = g.getImageData(0, 0, size, size).data
    return { name: tile.querySelector(".swatch-name")?.textContent ?? "", ink: Array.from({ length: size * size }, (_, i) => (d[i * 4 + 3] ?? 0) > 100) }
  })
  const out: { a: string; b: string; alike: number }[] = []
  for (const [i, a] of shapes.entries()) {
    for (const b of shapes.slice(i + 1)) {
      let both = 0
      let either = 0
      for (let k = 0; k < a.ink.length; k++) {
        if (a.ink[k] && b.ink[k]) both++
        if (a.ink[k] || b.ink[k]) either++
      }
      out.push({ a: a.name, b: b.name, alike: both / Math.max(1, either) })
    }
  }
  return out.sort((x, y) => y.alike - x.alike)
}
/** Two outlines nearer than this are one animal at arm's length. */
const TOO_ALIKE = 0.86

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
    /** The game again, from this save. */
    const seed = async (save: object) => {
      await host$(`seedSave(${JSON.stringify(save)})`)
      await page.waitForTimeout(400)
      await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    }
    await seed({ v: 1, learned: 7, runs: 2, best: 400, far: 300, stars: 180, done: 4, rank: 1 })
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }

    /** Measure the screen as it is now at every size. */
    const inset = (insets: Insets) =>
      game().evaluate((i: Insets) => {
        for (const side of ["top", "right", "bottom", "left"] as const) document.documentElement.style.setProperty(`--arcade-safe-${side}`, `${i[side]}px`)
      }, insets)
    /** At one size: `screen` in the list of what fits, and a picture. */
    const look = async (screen: string, width: number, height: number, insets: Insets) => {
      const problems = await game().evaluate(measure, { minTarget: MIN_TARGET, insets })
      await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z]+/g, "-")}-${width}x${height}.png`) })
      checked += 1
      console.log(`  ${problems.length === 0 ? "ok  " : "FAIL"}  ${screen.padEnd(16)} ${width}x${height}`)
      for (const p of problems) console.log(`          ${p}`)
      if (problems.length > 0) failures.push(`${screen} at ${width}x${height}: ${problems.length}`)
    }
    const sweep = async (screen: string) => {
      if (process.argv.includes("--wide")) {
        await game().evaluate(() => {
          if (document.getElementById("wide")) return
          const style = document.createElement("style")
          style.id = "wide"
          style.textContent = "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }"
          document.head.append(style)
        })
      }
      for (const [width, height, insets] of SIZES) {
        // The insets first, as a host sends them: the game lays itself out as the size arrives.
        await inset(insets)
        await page.setViewportSize({ width, height })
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
    // Late in the longest run there is: six digits, and four of stars.
    await game().evaluate(() => {
      for (const [where, text] of [[".way-num", "5,000"], [".way-of", "/6,000 m"], [".score-num", "155,000"], [".mult", "×31"], [".stars-num", "1,250"]] as const) (document.querySelector(where) as HTMLElement).textContent = text
    })
    await sweep("run, long score")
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

    // Another child: three prizes no card has drawn yet, and points enough to buy with.
    const won = { v: 2, learned: 7, runs: 14, best: 2600, far: 5000, stars: 160, done: 5, rank: 1, pals: 3, folds: 6, total: 4200, seen: 7, chose: 0 }
    const three = ["animals:frog", "papers:sky", "pals:butterfly"]
    const got = [...three, "trails:confetti", "papers:dots", "form:boat"]
    await host$("set({ balance: 3000 })")
    await page.waitForTimeout(400)
    await seed({ ...won, got, tell: three, fresh: three })
    await game().waitForSelector(".screen.title .new-mark")
    await sweep("title, something new")
    await page.waitForTimeout(400)
    await game().click(".title-row .tile:nth-child(2)")
    await game().waitForSelector(".screen.wardrobe")
    await sweep("wardrobe, on sale")
    await page.keyboard.press("Escape")
    await page.waitForTimeout(400)
    await game().click(".screen.title .play")
    await runTo(".screen.revive .done")
    await page.waitForTimeout(700)
    // Finish pressed while the problem is still on its way does nothing: the answer goes on to the card, and never to a card with no way on.
    await host$("set({ next: 'incorrect' })")
    await game().evaluate(() => {
      for (const button of [".carry", ".done"]) document.querySelector<HTMLButtonElement>(`.screen.revive ${button}`)?.click()
    })
    await page.waitForTimeout(3_000)
    if (await game().evaluate(() => document.querySelector(".result-card .prizes") === null)) throw new Error("carry on, then Finish at once: the run's card never came")
    await sweep("results, prizes")
    await host$("set({ next: 'correct' })")

    // One prize, and a land and a shape among many, as the time runs out in a run.
    await seed({ ...won, got: [...got, "form:hopper", "land:5"], tell: ["animals:frog"], fresh: [] })
    await game().click(".screen.title .play")
    await runTo(".screen.revive .done")
    await page.waitForTimeout(700)
    await game().click(".screen.revive .done")
    await game().waitForSelector(".result-card .prizes")
    await page.waitForTimeout(700)
    await sweep("results, one prize")

    // A child who comes back to many at once, with the gift on the card too: one row of them, the widest names first, and the rest on the cards after.
    const lands = ["land:5", "land:6", "land:7"]
    const many = [...lands, ...three, "papers:marble", "papers:stripes", "animals:raccoon", "animals:penguin", "trails:snow", "trails:bubbles", "pals:dragonlet", "form:hopper"]
    const [wideW, wideH] = SIZES[1] as readonly [number, number, Insets]
    for (const [n, word, rank] of [[5, "five", false], [6, "six", true], [8, "eight", false], [14, "fourteen", true]] as const) {
      const tell = many.slice(0, n)
      // With a rank won by the same run: a tile of its own.
      const missions = rank ? [{ k: "runs", t: 3, p: 2 }, { k: "stars", t: 900, p: 10 }, { k: "folds", t: 9, p: 1 }] : []
      await seed({ ...won, done: rank ? 5 : 3, got: [...new Set([...got, ...tell])], tell, fresh: [], missions })
      await game().click(".screen.title .play")
      await runTo(".screen.revive .done")
      await page.waitForTimeout(700)
      // Four tiles fit all but the narrowest phones: won on a wider one, and turned to every size after.
      await page.setViewportSize({ width: wideW, height: wideH })
      await page.waitForTimeout(250)
      await game().click(".screen.revive .done")
      await game().waitForSelector(".result-card .prizes")
      await game().waitForSelector(".result-card .offer")
      await page.waitForTimeout(700)
      const tiles = await game().evaluate(() => document.querySelectorAll(".result-card .prize").length)
      if (tiles !== 4) failures.push(`results, ${word} prizes: ${tiles} tiles`)
      await sweep(`results, ${word} prizes`)
    }

    // The fullest save there is, page by page, and every animal in one dark paper.
    await seed({ ...fullSave(), rank: 30, runs: 300, pals: 900, folds: 900, tell: [], look: { a: "fox", p: "galaxy", t: "comet", l: "kit" } })
    await page.waitForTimeout(400)
    await game().click(".title-row .tile:nth-child(2)")
    await game().waitForSelector(".screen.wardrobe")
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.waitForTimeout(400)
    const alike = await game().evaluate(outlines)
    console.log(`  outlines nearest: ${alike.slice(0, 3).map((x) => `${x.a} and ${x.b} ${x.alike.toFixed(2)}`).join(", ")}`)
    if (alike.length !== 28) failures.push(`outlines: ${alike.length} pairs of animals on the shelf, not 28`)
    for (const x of alike) if (x.alike > TOO_ALIKE) failures.push(`outlines: the ${x.a} and the ${x.b} are ${x.alike.toFixed(2)} alike`)
    for (let i = 0; i < shelves; i++) {
      await game().click(`.screen.wardrobe [role=tab] >> nth=${i}`)
      await sweep(`wardrobe full ${"abcd"[i]}`)
      if ((await game().evaluate(() => document.querySelectorAll(".page-on").length)) > 0) {
        await game().click(".page-on")
        await sweep(`wardrobe full ${"abcd"[i]} next`)
      }
    }
    // The last page of papers, where the surprises are, at every size: a screen turned goes back to the first.
    await game().click(`.screen.wardrobe [role=tab] >> nth=1`)
    for (const [width, height, insets] of SIZES) {
      await inset(insets)
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(250)
      // The pages go round: on until the last paper is there.
      for (let i = 0; i < 12 && (await game().evaluate(() => document.querySelector(".paper-chip.zigzag") === null)); i++) await game().click(".page-on")
      if (!(await game().evaluate(() => document.querySelector(".paper-chip.zigzag") !== null))) failures.push(`the last page of papers at ${width}x${height} has no last paper`)
      await look("wardrobe papers last", width, height, insets)
    }
    await page.setViewportSize({ width: w0, height: h0 })
    await page.keyboard.press("Escape")

    // A surprise, the longest single word and the longest pal's name on one card.
    const rare = ["papers:tartan", "trails:snow", "pals:dragonlet"]
    await seed({ ...won, got: [...got, ...rare], tell: rare, fresh: [] })
    await game().click(".screen.title .play")
    await runTo(".screen.revive .done")
    await page.waitForTimeout(700)
    await game().click(".screen.revive .done")
    await game().waitForSelector(".result-card .prizes")
    await page.waitForTimeout(700)
    await sweep("results, rare prizes")

    // Each of the newest papers on the runner.
    for (const p of ["tartan", "dunes", "berries", "zigzag"]) {
      await seed({ ...won, got: [...got, `papers:${p}`], tell: [], fresh: [], look: { a: "fox", p, t: "none", l: "none" } })
      await page.waitForTimeout(500)
      await page.screenshot({ path: join(SHOTS, `worn-${p}.png`) })
    }

    await seed({ ...won, got: [...got, "form:hopper", "land:5"], tell: [...three, "form:hopper", "land:5"], fresh: three })
    await game().click(".screen.title .play")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(1500)

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end, prizes")

    await seed({ ...won, got: [...new Set([...got, ...many])], tell: many, fresh: [] })
    await game().click(".screen.title .play")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(1500)
    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end, fourteen prizes")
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
