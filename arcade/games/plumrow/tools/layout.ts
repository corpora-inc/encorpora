#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (after npm run build)
//     node tools/layout.ts --wide   the same, in a wide font: Linux runners'
//                                   fonts are wider than a Mac's
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title, the animals and
// an animal's card, the puzzles, the cellar, the looks, a game taught, under
// way and in each twist, held by the host's pause, its menu, a puzzle, a game
// lost with the second chance, the moment after a problem in each outcome, the
// game carried on, a game won with its news and the picnic basket, the end)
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
  { w: 1024, h: 768, inset: none },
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
      // A sheet laid over the trellis dims what is under it on purpose.
      if (hit.closest("[data-modal]") && !el.closest("[data-modal]")) continue
      problems.push(`covered  "${text}" by ${hit.tagName.toLowerCase()}.${hit.className.toString().split(" ")[0]} at ${px(x)},${px(y)}`)
      break
    }
  }
  // Marks drawn without text (a lock, a price, its blossoms) must stay inside their control too.
  for (const el of document.querySelectorAll("button canvas, button .earn, button .price, button .blossoms")) {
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
    if (process.argv.includes("--wide")) {
      await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    }
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    type Test = {
      pilot?: string | null
      begin?: (who: string, twist: string, moves: number[], side: number, seed?: number) => void
      puzzle?: (index: number) => void
      state?: () => { screen: string }
    }
    const test = <A>(fn: (t: Test, arg: A) => void, arg: A) => game().evaluate(new Function("a", `(${fn.toString()})(globalThis.plumrowTest, a)`) as (arg: A) => void, arg)
    /** A game against `who`, these columns already played, the child to move. */
    const begin = (who: string, twist: string, columns: string) => test((t, a: { who: string; twist: string; moves: number[] }) => t.begin?.(a.who, a.twist, a.moves, a.moves.length % 2), { who, twist, moves: [...columns].map(Number) })
    const press = (key: string) => page.keyboard.press(key)
    const click = (selector: string) => game().click(selector, { force: true })
    const insets = (inset: Insets) =>
      game().evaluate((v: Insets) => {
        ;(globalThis as { plumrowInsets?: Insets }).plumrowInsets = v
        ;(globalThis as { plumrowTest?: { relayout?: () => void } }).plumrowTest?.relayout?.()
      }, inset)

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

    await game().waitForSelector(".screen.home .play")
    await sweep("title")

    await click(".path-tile")
    await game().waitForSelector(".screen.path")
    await sweep("animals")
    await click(".card >> nth=0")
    await game().waitForSelector(".sheet-card.animal")
    await sweep("animal, first")
    await press("Escape")
    await press("Escape")

    // The first game, taught by a hand.
    await click(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(500)
    await sweep("game, first")
    await host$("pause()")
    await sweep("game, paused")
    await host$("resume()")
    await click(".hud .menu")
    await game().waitForSelector(".sheet-card.menu")
    await sweep("menu")
    await press("Escape")

    for (const twist of ["cones", "pull", "wild", "wide", "mix"]) {
      await begin("bristlenub", twist, "332245")
      await page.waitForTimeout(700)
      await sweep(`game, ${twist}`)
    }

    // A game lost: the second chance, missed, then on another taken.
    for (const next of ["incorrect", "correct"] as const) {
      await begin("russetail", "classic", "50516264")
      await page.waitForTimeout(500)
      await press("6")
      await game().waitForSelector(".result-card.lost", { timeout: 30_000 })
      if (next === "incorrect") await sweep("lost, chance")
      await host$(`set({ next: "${next}" })`)
      await click(".offer.second")
      await game().waitForSelector(".moment-card")
      await host$("pause()")
      await sweep(next === "correct" ? "moment, chance" : "moment, missed")
      await host$("resume()")
      if (next === "incorrect") {
        await game().waitForSelector(".result-card.lost", { timeout: 5_000 })
        await sweep("lost, after")
      } else {
        await game().waitForSelector(".hud:not([hidden])", { timeout: 5_000 })
        await page.waitForTimeout(500)
        await sweep("game, again")
      }
    }

    // Games won: every kind of news, then the picnic basket.
    let basket = false
    for (const [i, who] of ["nodkin", "pipwick", "mumble"].entries()) {
      await begin(who, "classic", "051526")
      await page.waitForTimeout(400)
      await press("4")
      await game().waitForSelector(".result-card.won", { timeout: 30_000 })
      await sweep(["won, first", "won, second", "won, third"][i] as string)
      if (await game().evaluate(() => document.querySelector(".offer.basket") !== null)) {
        basket = true
        await click(".offer.basket")
        await game().waitForSelector(".moment-card")
        await host$("pause()")
        await sweep("moment, gift")
        await host$("resume()")
        await game().waitForSelector(".result-card.won", { timeout: 5_000 })
        await sweep("won, gift")
      }
    }
    if (!basket) failures.push("no picnic basket in three games")

    // A puzzle, and its card.
    await test((t) => t.puzzle?.(30), null)
    await page.waitForTimeout(700)
    await sweep("puzzle")
    await test((t) => {
      t.pilot = "careful"
    }, null)
    await game().waitForSelector(".result-card.solved", { timeout: 30_000 })
    await test((t) => {
      t.pilot = null
    }, null)
    await sweep("puzzle, solved")
    await click(".result-card .round")
    await game().waitForSelector(".screen.puzzles")
    await sweep("puzzles")
    await press("Escape")

    // Now that there is something in them: the title, the animals, the cellar, the looks.
    await game().waitForSelector(".screen.home .play")
    await sweep("title, later")
    await click(".path-tile")
    await game().waitForSelector(".screen.path")
    await sweep("animals, later")
    await click(".card >> nth=2")
    await game().waitForSelector(".sheet-card.animal")
    await sweep("animal, later")
    await press("Escape")
    await press("Escape")
    await click(".jars-tile")
    await game().waitForSelector(".screen.jars")
    await click(".jar.full >> nth=0")
    await sweep("cellar")
    await press("Escape")
    await click(".looks-tile")
    for (let i = 0; i < 3; i++) {
      await click(`.screen.looks [role=tab] >> nth=${i}`)
      await sweep(["looks, fruit", "looks, trellis", "looks, orchard"][i] as string)
    }
    await press("Escape")
    await click(".run-tile")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(500)
    await sweep("harvest run")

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
