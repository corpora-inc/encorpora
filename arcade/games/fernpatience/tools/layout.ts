#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (after npm run build)
//     node tools/layout.ts --wide   the same, in a wide font: Linux runners'
//                                   fonts are wider than a Mac's
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees and at each frame size, with
// that device's safe-area insets, measures inside the game's frame:
//
//   * every control lies wholly inside the frame, outside the safe-area
//     insets, and inside every box that clips it;
//   * every control is at least 44 px each way;
//   * no two controls overlap;
//   * every piece of visible text lies inside the frame and inside the
//     control it belongs to, and nothing else is drawn over it;
//   * no button lies over a pile of cards on the table, nor the clock or a
//     button over Burr.
//
// All of it twice: in the dark scheme and in the light one.
//
// Prints each screen at each size, and exits 1 if anything fails. A
// screenshot of each lands in .check/layout/.

import { spawnSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { LOST } from "../src/core/lost.ts"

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
  evaluate<T, A>(fn: (arg: A) => T, arg: A): Promise<T>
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
    // Centred words in a narrow box spill both ways, and only their own width tells.
    if (el.classList.contains("meter-text")) {
      const range = document.createRange()
      range.selectNodeContents(el)
      const words = range.getBoundingClientRect().width
      if (words > rect.width - 4) problems.push(`cut      "${text}": ${px(words)} px of words in ${px(rect.width)}`)
    }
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
      // A sheet laid over the table dims what is under it on purpose.
      if (hit.closest("[data-modal]") && !el.closest("[data-modal]")) continue
      // So does a card over the table, for the table's own small clock.
      if (hit.closest(".screen") && el.closest(".hud")) continue
      problems.push(`covered  "${text}" by ${hit.tagName.toLowerCase()}.${hit.className.toString().split(" ")[0]} at ${px(x)},${px(y)}`)
      break
    }
  }
  // A heading and the badges beside it stand apart.
  for (const h1 of document.querySelectorAll(".bar h1")) {
    const next = h1.nextElementSibling
    if (!next || !shown(h1)) continue
    const words = document.createRange()
    words.selectNodeContents(h1)
    const gap = next.getBoundingClientRect().left - words.getBoundingClientRect().right
    if (gap < 5) problems.push(`tight    "${name(h1)}" and "${name(next)}": ${px(gap)} px apart`)
  }
  // Marks drawn without text (a lock, a shell row, a cost) must stay inside their control too.
  for (const el of document.querySelectorAll("button canvas, button svg, button .price, button .meter, button .tile-note, button .worn")) {
    if (!shown(el)) continue
    const owner = el.closest("button") as Element
    const rect = el.getBoundingClientRect()
    const o = owner.getBoundingClientRect()
    if (rect.top < o.top - 0.5 || rect.bottom > o.bottom + 0.5 || rect.left < o.left - 0.5 || rect.right > o.right + 0.5) {
      problems.push(`spills  ${el.className.toString() || el.tagName.toLowerCase()} out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
    }
  }
  // The cards are drawn, not elements: no button of the table's may lie on a pile.
  if (!modal && stage) {
    const spots = (globalThis as { fernpatienceTest?: { spots?: () => { x: number; y: number; w: number; h: number }[] } }).fernpatienceTest?.spots?.() ?? []
    for (const el of document.querySelectorAll(".hud:not([hidden]) .round, .clock:not([hidden])")) {
      if (document.querySelector(".screen:not([hidden])")) break
      const r = el.getBoundingClientRect()
      for (const p of spots) {
        const w = Math.min(r.right, p.x + p.w) - Math.max(r.left, p.x)
        const h = Math.min(r.bottom, p.y + p.h) - Math.max(r.top, p.y)
        if (w > 1 && h > 1) problems.push(`on cards "${name(el)}" by ${px(w)}x${px(h)}`)
      }
    }
    // Burr is drawn too, and nothing may lie across that face.
    const burr = (globalThis as { fernpatienceTest?: { burr?: () => { x: number; y: number; w: number; h: number } } }).fernpatienceTest?.burr?.()
    if (burr && !document.querySelector(".screen:not([hidden])")) for (const el of document.querySelectorAll(".hud:not([hidden]) .round, .clock:not([hidden]), .finish:not([hidden])")) {
      const r = el.getBoundingClientRect()
      const w = Math.min(r.right, burr.x + burr.w) - Math.max(r.left, burr.x)
      const h = Math.min(r.bottom, burr.y + burr.h) - Math.max(r.top, burr.y)
      if (w > 1 && h > 1) problems.push(`on Burr  "${name(el)}" by ${px(w)}x${px(h)}`)
    }
    for (const p of spots) if (p.x < inset.left - 0.5 || p.y < inset.top - 0.5 || p.x + p.w > W - inset.right + 0.5 || p.y + p.h > H - inset.bottom + 0.5) problems.push(`a pile leaves the frame at ${px(p.x)},${px(p.y)}`)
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
  const walk = async (scheme: "dark" | "light") => {
    const first = SIZES[0] as (typeof SIZES)[number]
    const page = await (await browser.newContext({ viewport: { width: first.w, height: first.h } })).newPage()
    page.on("pageerror", (error) => failures.push(`the game threw: ${error.message}`))
    page.on("console", (message) => {
      if (message.type() === "error") failures.push(`logged: ${message.text().slice(0, 200)}`)
    })
    // The whole frame is the game's, as on the player's page.
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=1800&balance=400&scheme=${scheme}`)
    const connected = () => page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    await connected()
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    const inGame = (code: string) => game().evaluate(new Function(`return ${code}`) as () => unknown)
    /** A new screen takes no press for a moment. */
    const settled = async () => {
      for (let i = 0; i < 100 && !(await inGame("fernpatienceTest.settled()")); i++) await page.waitForTimeout(20)
    }
    const click = async (selector: string) => {
      await settled()
      await game().click(selector, { force: true })
    }
    const insets = (inset: Insets) =>
      game().evaluate((v: Insets) => {
        ;(globalThis as { fernpatienceInsets?: Insets }).fernpatienceInsets = v
        ;(globalThis as { fernpatienceTest?: { relayout?: () => void } }).fernpatienceTest?.relayout?.()
      }, inset)
    const wide = async () => {
      if (process.argv.includes("--wide")) await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    }

    /** Measure the screen as it is now at every size. */
    const sweep = async (screen: string) => {
      for (const size of SIZES) {
        await insets(size.inset)
        await page.setViewportSize({ width: size.w, height: size.h })
        await page.waitForTimeout(260)
        const problems = await game().evaluate(measure, { minTarget: MIN_TARGET, inset: size.inset })
        await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z]+/g, "-")}-${size.w}x${size.h}${scheme === "light" ? "-light" : ""}.png`) })
        checked += 1
        const where = `${`${screen}, ${scheme}`.padEnd(28)} ${`${size.w}x${size.h}`.padEnd(9)}`
        if (problems.length === 0) console.log(`  ok    ${where}`)
        else {
          console.log(`  FAIL  ${where}`)
          for (const p of problems) console.log(`          ${p}`)
          failures.push(`${screen}, ${scheme} at ${size.w}x${size.h}: ${problems.length}`)
        }
      }
      await insets(first.inset)
      await page.setViewportSize({ width: first.w, height: first.h })
      await page.waitForTimeout(150)
    }
    const home = () => game().waitForSelector(".screen.home .play")
    const table = () => game().waitForSelector(".hud:not([hidden])")

    await wide()
    await home()
    await sweep("title")
    await click(".t-games")
    await game().waitForSelector(".screen.games")
    await sweep("games, first visit")
    await page.keyboard.press("Escape")
    await click(".t-style")
    await game().waitForSelector(".screen.style")
    for (const [i, name] of ["cards", "table", "finale", "burr"].entries()) {
      await click(`.segment >> nth=${i}`)
      await sweep(`looks, ${name}`)
    }
    await click(".swatch.locked")
    await game().waitForSelector(".locked-card")
    await sweep("a locked look")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    await home()
    await click(".t-games")
    await click(".game-row.locked")
    await game().waitForSelector(".locked-card")
    await sweep("a locked game")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    await home()
    await click(".t-today")
    await game().waitForSelector(".locked-card")
    await sweep("today, locked")
    await page.keyboard.press("Escape")

    // The first deal, by the title's button.
    await home()
    await click(".play")
    await table()
    await page.waitForTimeout(1200)
    await sweep("table")
    await host$("pause()")
    await sweep("table, paused")
    await host$("resume()")
    // A hint: the cards lit, held as they are; then the paw, and a leaf gone from the lamp.
    await inGame("fernpatienceTest.lit()")
    await page.waitForTimeout(500)
    await host$("pause()")
    await sweep("table, lit")
    await host$("resume()")
    await page.waitForTimeout(700)
    await inGame("fernpatienceTest.lit()")
    await page.waitForTimeout(700)
    await host$("pause()")
    await sweep("table, paw")
    await host$("resume()")
    await click("button[aria-label=Menu]")
    await game().waitForSelector(".sheet:not([hidden])")
    await sweep("menu")
    await page.keyboard.press("Escape")

    // The scent lost, with a leaf left and a way back; then no room for more moves.
    await inGame("(fernpatienceTest.pace = 0.02, fernpatienceTest.pilot = 'solver')")
    await page.waitForTimeout(900)
    await inGame("(fernpatienceTest.pilot = null)")
    await inGame("fernpatienceTest.stuck('lost')")
    await game().waitForSelector(".stuck-card")
    await sweep("stuck, lost")
    await page.keyboard.press("Escape")
    await inGame("fernpatienceTest.stuck('full')")
    await game().waitForSelector(".stuck-card")
    await sweep("stuck, full")
    await page.keyboard.press("Escape")

    // And by play: round and round a lost deal, until Burr speaks up by itself.
    await inGame(`fernpatienceTest.deal({ variant: "classic", mood: "kind", seed: ${LOST.seed} })`)
    await page.waitForTimeout(1400)
    await inGame(`fernpatienceTest.play(${JSON.stringify(LOST.moves)})`)
    await page.waitForTimeout(900)
    for (let i = 0; i < 60 && !(await game().evaluate(() => document.querySelector(".stuck-card") !== null)); i++) {
      await page.keyboard.press("d")
      await page.waitForTimeout(220)
    }
    await game().waitForSelector(".stuck-card", { timeout: 20_000 })
    await sweep("lost, by play")
    await page.keyboard.press("Escape")

    // Nothing left to turn: each answer to Burr's digging.
    await inGame("fernpatienceTest.stuck()")
    await game().waitForSelector(".stuck-card .offer")
    await sweep("stuck, dig on offer")
    await host$(`set({ next: "declined" })`)
    await click(".stuck-card .offer")
    // The card drawn again after "declined", not the one just pressed.
    await page.waitForTimeout(700)
    await game().waitForSelector(".stuck-card .offer")
    await host$(`set({ next: "incorrect" })`)
    await click(".stuck-card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, missed")
    await host$("resume()")
    await game().waitForSelector(".stuck-card:not(:has(.offer))", { timeout: 6_000 })
    await sweep("stuck, no offer")

    // Two deals won with the solver's hand: the second card carries the basket.
    await click(".stuck-card .new-deal")
    for (let i = 0; i < 2; i++) {
      await table()
      await inGame(`(fernpatienceTest.rest = ${i === 0}, fernpatienceTest.pace = 0.02, fernpatienceTest.pilot = 'solver')`)
      if (i === 0) {
        await game().waitForSelector(".finish:not([hidden])", { timeout: 60_000 })
        await inGame("(fernpatienceTest.pilot = null)")
        await sweep("table, finish")
        await click(".finish")
      }
      await game().waitForSelector(".won-card", { timeout: 90_000 })
      await inGame("(fernpatienceTest.pilot = null)")
      await page.waitForTimeout(700)
      if (i === 0) {
        await sweep("won")
        await click(".won-card .next")
      }
    }
    await game().waitForSelector(".won-card .offer")
    await sweep("won, basket")
    await host$(`set({ next: "correct" })`)
    await click(".won-card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, gift")
    await host$("resume()")
    await game().waitForSelector(".won-card:not(:has(.offer))", { timeout: 6_000 })
    await sweep("won, gift")
    await click(".won-card .go-home")

    // A child of many visits.
    await page.evaluate((save: unknown) => (window as unknown as { devhost: { seedSave(d: unknown): void } }).devhost.seedSave(save), {
      v: 1,
      cards: 3120,
      wins: { classic: 118, three: 21, cobweb: 14, windfall: 12, burrows: 20, tangle: 11 },
      played: { classic: 150, three: 40, cobweb: 20, windfall: 20, burrows: 30, tangle: 22 },
      book: Array.from({ length: 48 }, (_, i) => (i % 3 === 0 ? 2 : i % 7 === 0 ? 0 : 1)),
      days: { date: "2026-12-20", streak: 12, total: 40, list: [] },
      game: "three",
      mood: "wild",
    })
    await page.waitForTimeout(500)
    await connected()
    await wide()
    await home()
    await page.waitForTimeout(500)
    await sweep("title, later")
    await click(".t-games")
    await game().waitForSelector(".screen.games")
    await sweep("games, later")
    await page.keyboard.press("Escape")
    await click(".t-today")
    await game().waitForSelector(".screen.today")
    await sweep("today")
    await page.keyboard.press("Escape")
    await click(".t-book")
    for (let i = 0; i < 6; i++) {
      await sweep(`book ${"abcdef"[i]}`)
      if (i === 0) {
        await click(".find >> nth=0")
        await game().waitForSelector(".find-card")
        await sweep("a find")
        await page.keyboard.press("Escape")
      }
      await click(".turn.next")
      await page.waitForTimeout(60)
    }
    await page.keyboard.press("Escape")

    // Every other patience on the table, a little way in.
    for (const [i, id] of ["three", "cobweb", "windfall", "burrows", "tangle"].entries()) {
      await inGame(`fernpatienceTest.deal({ variant: "${id}", mood: "gentle", seed: ${i + 3} })`)
      await page.waitForTimeout(1300)
      await inGame("(fernpatienceTest.pace = 0.02, fernpatienceTest.pilot = 'simple')")
      await page.waitForTimeout(700)
      await inGame("(fernpatienceTest.pilot = null)")
      await page.waitForTimeout(500)
      if (await game().evaluate(() => document.querySelector(".stuck-card") !== null)) await page.keyboard.press("Escape")
      await sweep(`table, ${id}`)
    }

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end")
  }
  try {
    for (const scheme of ["dark", "light"] as const) await walk(scheme)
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
