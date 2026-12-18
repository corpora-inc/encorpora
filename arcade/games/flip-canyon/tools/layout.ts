#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (after npm run build)
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title, the levels map,
// the garage and each of its shelves, a run with its HUD and pads, a run held
// by the host's pause, the in-level menu, the results card with an offer, the
// end card) and at each frame size measures, inside the game's frame:
//
//   * every control (a button, a pad) lies wholly inside the frame and inside
//     every box that clips it: nothing to scroll to, nothing cut off;
//   * every control is at least 44 px each way;
//   * no two controls overlap;
//   * every piece of visible text lies inside the frame, and inside the
//     control it belongs to.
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

/** The game's own frame, after the host's bar: phones sideways, phones upright, a laptop, a tablet. */
export const SIZES: readonly (readonly [number, number])[] = [
  [832, 340],
  [667, 331],
  [568, 276],
  [384, 788],
  [320, 524],
  [1280, 756],
  [768, 980],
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

/** Runs inside the game's frame: what does not fit. */
function measure(minTarget: number): string[] {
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
  const controls = [...document.querySelectorAll("button, .pad")].filter(shown)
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
    const owner = el.closest("button, .pad")
    if (owner && owner !== el) {
      const o = owner.getBoundingClientRect()
      if (rect.left < o.left - 0.5 || rect.top < o.top - 0.5 || rect.right > o.right + 0.5 || rect.bottom > o.bottom + 0.5) {
        problems.push(`spills  "${text}" out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
      }
    }
  }
  // Marks drawn without text (a lock, a star row) must stay inside their control too.
  for (const el of document.querySelectorAll("button .lock, button .stars, button canvas, button .need")) {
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
    const [w0, h0] = SIZES[0] as readonly [number, number]
    const page = await (await browser.newContext({ viewport: { width: w0, height: h0 } })).newPage()
    page.on("pageerror", (error) => failures.push(`the game threw: ${error.message}`))
    page.on("console", (message) => {
      if (message.type() === "error") failures.push(`logged: ${message.text().slice(0, 200)}`)
    })
    // The whole frame is the game's, as on the player's page: the sizes above are already what the host leaves.
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900`)
    await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)

    /** Measure the screen as it is now at every size. */
    const sweep = async (screen: string) => {
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(250)
        const problems = await game().evaluate(measure, MIN_TARGET)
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

    await game().waitForSelector(".screen.home .play")
    await sweep("title")

    await game().click(".home-row .tile:nth-child(1)")
    await game().waitForSelector(".screen.map")
    await sweep("levels")
    await page.keyboard.press("Escape")

    await game().click(".home-row .tile:nth-child(2)")
    await game().waitForSelector(".screen.garage")
    const shelves = await game().evaluate(() => document.querySelectorAll(".screen.garage [role=tab]").length)
    if (shelves === 0) await sweep("garage")
    for (let i = 0; i < shelves; i++) {
      await game().click(`.screen.garage [role=tab] >> nth=${i}`)
      const label = await game().evaluate((n: number) => document.querySelectorAll(".screen.garage [role=tab]")[n]?.textContent?.trim() ?? String(n), i)
      await sweep(`garage ${label.toLowerCase()}`)
    }
    await page.keyboard.press("Escape")

    await game().click(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(400)
    await sweep("run")
    await host$("pause()")
    await sweep("run, paused")
    await host$("resume()")
    await game().click(".hud-menu")
    await game().waitForSelector(".menu:not([hidden])")
    await sweep("menu")
    await page.keyboard.press("Escape")

    // The minute warning, so the results card carries the more-time offer.
    await host$("warn(60)")
    await page.keyboard.down("ArrowRight")
    await game().waitForSelector(".result-card .offer", { timeout: 60_000 })
    await page.keyboard.up("ArrowRight")
    await sweep("results, offer")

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
