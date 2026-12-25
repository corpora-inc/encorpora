#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (builds first)
//     node tools/layout.ts --wide   the same, in a wide font: Linux runners'
//                                   fonts are wider than a Mac's
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title, the rivals on
// an open pond and a closed one, the switches, the book of puzzles, a puzzle,
// feats, each shelf of looks, a game in play with the longest line a rival
// says, its menu, held by the host's pause, a game won with a bud, the moment
// after a problem, a game lost, a bend passed and one lost with a second try
// on offer, the end of a run, the end card) and at each frame size, with that
// device's safe-area insets, measures inside the game's frame:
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
import { BOTS } from "../src/core/bots.ts"
import { KINDS } from "../src/core/kinds.ts"
import { CLAIMS, DREW, LINES, LOST, NOTICES, SOLVED, SOLVED_ALONE, WON } from "../src/core/lines.ts"
import { TEXT } from "../src/core/upstream.ts"
import { REASONS } from "../src/core/endings.ts"
import { twentieth } from "../src/career.ts"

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
    if (!own || !shown(el) || el.classList.contains("spoken")) continue
    // The letters themselves: a long word can run out of a box that fits.
    const letters = document.createRange()
    letters.selectNodeContents(el)
    const rect = letters.getBoundingClientRect()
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
  // Marks drawn without text (a lock, a flower row, a picture) must stay inside their control too.
  for (const el of document.querySelectorAll("button canvas, button svg, button .flowers")) {
    if (!shown(el)) continue
    const owner = el.closest("button") as Element
    const rect = el.getBoundingClientRect()
    const o = owner.getBoundingClientRect()
    if (rect.top < o.top - 0.5 || rect.bottom > o.bottom + 0.5 || rect.left < o.left - 0.5 || rect.right > o.right + 0.5) {
      problems.push(`spills  ${el.getAttribute("class") || el.tagName.toLowerCase()} out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
    }
  }
  // Text for listeners only (`.spoken`) is not on screen; a bubble's words must fit its box.
  const bubble = document.querySelector(".bubble")
  if (bubble && shown(bubble)) {
    const b = bubble.getBoundingClientRect()
    for (const el of bubble.querySelectorAll(".who, .chip, .line")) {
      if (!shown(el)) continue
      // The letters: a line's box may be smaller than what is written in it.
      const written = document.createRange()
      written.selectNodeContents(el)
      const r = written.getBoundingClientRect()
      if (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5 || r.left < b.left - 0.5 || r.right > b.right + 0.5) problems.push(`spills  "${(el.textContent ?? "").slice(0, 28)}" out of the bubble by ${px(Math.max(b.top - r.top, r.bottom - b.bottom, b.left - r.left, r.right - b.right))} px`)
    }
  }
  // The rival on a card stands on its top edge, and clear of the headline. It is a picture, so nothing above would see it.
  const face = document.querySelector(".result .card-face")
  const words = document.querySelector(".result .card-words")
  if (face && words && shown(face)) {
    const headline = document.createRange()
    headline.selectNodeContents(words)
    const f = face.getBoundingClientRect()
    const r = headline.getBoundingClientRect()
    // Its feet end at 0.98 of the picture.
    if (f.left < r.right && f.right > r.left && f.top + f.height * 0.98 > r.top + 3 && f.top < r.bottom) problems.push(`covered  the headline "${words.textContent}" by the rival's feet, ${px(f.top + f.height * 0.98 - r.top)} px`)
  }
  return problems
}

/** Runs inside the game's frame: which of these lines run over the name, or out of the bubble. */
function said(all: { name: string; lines: string[] }[]): string[] {
  const bubble = document.querySelector(".bubble") as Element
  const who = document.querySelector(".bubble .who") as HTMLElement
  const line = document.querySelector(".bubble .line") as HTMLElement
  const letters = (el: Element) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getBoundingClientRect()
  }
  const was = [who.textContent, line.textContent]
  const problems: string[] = []
  for (const { name, lines } of all) {
    who.textContent = name
    for (const text of lines) {
      line.textContent = text
      const b = bubble.getBoundingClientRect()
      const l = letters(line)
      const above = [...bubble.querySelectorAll(".who, .chip")].filter((el) => el.checkVisibility()).map(letters)
      const over = Math.max(0, ...above.filter((r) => r.left < l.right && r.right > l.left).map((r) => r.bottom - l.top))
      const out = Math.max(b.top - l.top, l.bottom - b.bottom, b.left - l.left, l.right - b.right)
      // Boxes of letters have some air above and below: 3 px of it may meet.
      if (over > 3 || out > 0.5) problems.push(`${name}: "${text}" ${over > 3 ? `over the name by ${Math.round(over)} px ` : ""}${out > 0.5 ? `out of the bubble by ${Math.round(out)} px` : ""}`)
    }
  }
  who.textContent = was[0] ?? ""
  line.textContent = was[1] ?? ""
  return problems
}

/** Runs inside the game's frame: how much of the ring round the frog the lamp means can be seen, 0 to 1. */
function litShare(): number {
  const at = (globalThis as unknown as { hopcrownTest: { lit(): { x: number; y: number; rx: number; ry: number } | null } }).hopcrownTest.lit()
  const canvas = document.querySelector(".stage") as HTMLCanvasElement
  const g = canvas.getContext("2d")
  if (!at || !g) return 0
  const scale = canvas.width / canvas.clientWidth
  let seen = 0
  const around = 72
  for (let i = 0; i < around; i++) {
    const a = (i / around) * Math.PI * 2
    // It beats: look a little way in and out.
    for (let k = 0.92; k < 1.16; k += 0.02) {
      const [r = 0, green = 0, b = 0] = g.getImageData(Math.round((at.x + Math.cos(a) * at.rx * k) * scale), Math.round((at.y + Math.sin(a) * at.ry * k) * scale), 1, 1).data
      if (r > 235 && green > 200 && green < 245 && b < 120) {
        seen += 1
        break
      }
    }
  }
  return seen / around
}

/** Runs inside the game's frame: a notice in play keeps its words in its box, its box in the frame, and both off the pond and the buttons. */
function noticed(arg: { texts: string[]; inset: Insets }): string[] {
  const test = (globalThis as unknown as { hopcrownTest: { say(text: string, picture: string | null): void; pad(i: number): { x: number; y: number }; pondWide(): number; pads(): number } }).hopcrownTest
  const toast = document.querySelector(".toast") as HTMLElement
  const problems: string[] = []
  const words = document.createRange()
  for (const text of arg.texts) {
    test.say(text, "repeat")
    toast.style.transition = "none"
    const b = toast.getBoundingClientRect()
    words.selectNodeContents(toast.querySelector("span:last-child") as Element)
    const w = words.getBoundingClientRect()
    if (w.left < b.left + 3 || w.right > b.right - 3 || w.top < b.top + 1 || w.bottom > b.bottom - 1) problems.push(`"${text}" out of its box: ${[w.left, w.top, w.right, w.bottom].map(Math.round)} in ${[b.left, b.top, b.right, b.bottom].map(Math.round)}`)
    if (b.left < arg.inset.left || b.top < arg.inset.top || b.right > innerWidth - arg.inset.right || b.bottom > innerHeight - arg.inset.bottom) problems.push(`"${text}" out of the frame`)
    for (let i = 0; i < test.pads(); i++) {
      const p = test.pad(i)
      if (p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom) {
        problems.push(`"${text}" over pad ${i}`)
        break
      }
    }
    for (const button of document.querySelectorAll(".tools button, .clock")) {
      const r = button.getBoundingClientRect()
      if (r.width > 0 && getComputedStyle(button).visibility !== "hidden" && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) problems.push(`"${text}" over ${button.getAttribute("aria-label") ?? "the clock"}`)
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
    const connected = () => page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 30_000 })
    await connected()
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    const wide = async () => {
      if (process.argv.includes("--wide")) await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    }
    await wide()
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    /** Call one of the game's hooks for scripts. */
    const hook = (call: string) => game().evaluate((c: string) => {
      const [name, ...args] = JSON.parse(c) as [string, ...unknown[]]
      const t = (globalThis as unknown as { hopcrownTest: Record<string, unknown> }).hopcrownTest
      if (typeof t[name] === "function") (t[name] as (...a: unknown[]) => unknown)(...args)
      else t[name] = args[0]
    }, call)
    const call = (...parts: unknown[]) => hook(JSON.stringify(parts))
    const click = async (selector: string) => {
      // A screen that has just come takes no press (src/game/guard.ts).
      await page.waitForTimeout(500)
      await game().click(selector, { force: true })
    }
    const insets = (inset: Insets) =>
      game().evaluate((v: Insets) => {
        ;(globalThis as { hopcrownInsets?: Insets }).hopcrownInsets = v
        ;(globalThis as { hopcrownTest?: { relayout?: () => void } }).hopcrownTest?.relayout?.()
      }, inset)

    /** Measure the screen as it is now at every size. */
    const sweep = async (screen: string) => {
      for (const size of SIZES) {
        await insets(size.inset)
        await page.setViewportSize({ width: size.w, height: size.h })
        await page.waitForTimeout(300)
        const problems = await game().evaluate(measure, { minTarget: MIN_TARGET, inset: size.inset })
        await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z0-9]+/g, "-")}-${size.w}x${size.h}.png`) })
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
    /** Press it, and hear it. Returns the pond the sound belonged to. */
    const sounds = async (selector: string) => {
      const listen = () => game().evaluate(() => (globalThis as unknown as { hopcrownTest: { heard(): string[] } }).hopcrownTest.heard())
      await page.waitForTimeout(500)
      await listen()
      await game().click(selector, { force: true })
      const heard = await listen()
      if (heard.length === 0) failures.push(`${selector} makes no sound`)
      await page.waitForTimeout(80)
      return heard[0]?.split(" ")[1] ?? ""
    }
    const card = (selector = ".result .card") => game().waitForSelector(selector, { timeout: 120_000 })
    /** Play to the end of the game now on the pond, fast. */
    const playOut = async (how: "careful" | "lose") => {
      await call("quick", true)
      await call("pilot", how)
      await card()
      await call("pilot", null)
      await call("quick", false)
      await page.waitForTimeout(300)
    }

    await game().waitForSelector(".screen.home .play")
    await sweep("title")

    // A save of about the twentieth session.
    await host$(`seedSave(${JSON.stringify(twentieth())})`)
    await page.waitForTimeout(400)
    await connected()
    await game().waitForSelector(".screen.home .play")
    await wide()
    await insets(first.inset)
    await sweep("title, later")

    for (const tile of ["puzzles", "looks", "feats"]) {
      await sounds(`.tile.${tile}`)
      await sounds(".close-x")
    }
    // A pond worn brings its own tune with it at once.
    await sounds(".tile.looks")
    await sounds(".screen.looks [role=tab] >> nth=1")
    await click(".look >> nth=0")
    if ((await sounds(".close-x")) !== "morning") failures.push("the pond worn is not the pond heard")
    await sounds(".tile.looks")
    await click(".look >> nth=1")
    await sounds(".close-x")

    await sounds(".tile.rivals")
    await sweep("rivals")
    await click(".tab >> nth=8")
    await sweep("rivals, last pond")
    await click(".tool.gear")
    await game().waitForSelector(".sheet:not([hidden])")
    await sweep("switches")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")

    await click(".tile.puzzles")
    await sweep("puzzles")
    await click(".puzzle >> nth=3")
    await game().waitForSelector(".hud:not([hidden])")
    await sweep("puzzle")
    // The lamp's first answer is a frog: a second later the ring round it is still there, whole, over the frog and not under it.
    await click(".hud .hint-btn")
    for (const size of SIZES) {
      await insets(size.inset)
      await page.setViewportSize({ width: size.w, height: size.h })
      await page.waitForTimeout(1000)
      const share = await game().evaluate(litShare)
      await page.screenshot({ path: join(SHOTS, `lamp-on-a-frog-${size.w}x${size.h}.png`) })
      checked += 1
      console.log(`  ${share > 0.9 ? "ok   " : "FAIL "} lamp on a frog     ${size.w}x${size.h}: ${Math.round(share * 100)}% of its ring in sight`)
      if (share <= 0.9) failures.push(`the lamp's ring at ${size.w}x${size.h}: ${Math.round(share * 100)}% in sight`)
    }
    await insets(first.inset)
    await page.setViewportSize({ width: first.w, height: first.h })
    await call("pilot", "careful")
    await card()
    await call("pilot", null)
    await sweep("puzzle solved")
    await click(".card .secondary")

    await page.keyboard.press("Escape")
    await click(".tile.feats")
    for (let i = 0; i < 3; i++) {
      await sweep(`feats ${i + 1}`)
      if (i < 2) await click(".next-page")
    }
    await page.keyboard.press("Escape")

    await click(".tile.looks")
    for (const [i, shelf] of ["frogs", "ponds", "crowns"].entries()) {
      await click(`.screen.looks [role=tab] >> nth=${i}`)
      await sweep(`looks ${shelf}`)
      await click(".look >> nth=-1")
      await sweep(`looks ${shelf} far`)
    }
    await page.keyboard.press("Escape")

    await call("play", "classic", "mossback")
    await page.waitForTimeout(500)
    await sweep("play")
    // The longest line any rival says, in the narrowest bubble.
    const longest = Object.values(LINES).flatMap((m) => Object.values(m).flat()).sort((a, b) => b.length - a.length)[0] as string
    await host$("pause()")
    await game().evaluate((text: string) => {
      const line = document.querySelector(".line")
      if (line) line.textContent = text
    }, longest)
    await sweep("play, long line")
    const texts = [...Object.values(NOTICES), ...Object.values(TEXT), ...KINDS.map((k) => k.rule)]
    for (const size of SIZES) {
      await insets(size.inset)
      await page.setViewportSize({ width: size.w, height: size.h })
      await page.waitForTimeout(300)
      const problems = [...new Set(await game().evaluate(noticed, { texts, inset: size.inset }))]
      await page.waitForTimeout(100)
      await page.screenshot({ path: join(SHOTS, `notice-${size.w}x${size.h}.png`) })
      checked += 1
      console.log(`  ${problems.length > 0 ? "FAIL" : "ok  "}  every notice        ${size.w}x${size.h}`)
      for (const p of problems) failures.push(`a notice at ${size.w}x${size.h}: ${p}`)
    }
    await game().evaluate(() => document.querySelector(".toast")?.classList.remove("on"))
    await insets(first.inset)
    await page.setViewportSize({ width: first.w, height: first.h })
    // Every line of every rival, at every size: the walk's stills show only one.
    const all = BOTS.map((b) => ({ name: b.name, lines: [...Object.values(LINES[b.id]).flat(), ...CLAIMS.filter((c) => c.bot === b.id).flatMap((c) => c.lines)] }))
    for (const size of SIZES) {
      await insets(size.inset)
      await page.setViewportSize({ width: size.w, height: size.h })
      await page.waitForTimeout(300)
      const problems = await game().evaluate(said, all)
      checked += 1
      console.log(`  ${problems.length === 0 ? "ok   " : "FAIL "} every line         ${size.w}x${size.h}`)
      for (const p of problems.slice(0, 8)) console.log(`          ${p}`)
      if (problems.length > 0) failures.push(`rivals' lines at ${size.w}x${size.h}: ${problems.length} of ${all.reduce((n, x) => n + x.lines.length, 0)}`)
    }
    await insets(first.inset)
    await page.setViewportSize({ width: first.w, height: first.h })
    await host$("resume()")
    await click(".hud .menu-btn")
    await game().waitForSelector(".sheet:not([hidden])")
    await sweep("menu")
    await page.keyboard.press("Escape")
    // With moves made, Again asks first.
    await call("pilot", "careless")
    for (let i = 0; i < 100 && (await game().evaluate(() => ((globalThis as unknown as { hopcrownTest: { state(): { moves: number } } }).hopcrownTest.state().moves))) < 3; i++) await page.waitForTimeout(100)
    await call("pilot", null)
    await click(".hud .menu-btn")
    await click(".sheet-row .secondary >> nth=0")
    await game().waitForSelector(".sheet .over")
    await sweep("start over")
    await page.keyboard.press("Escape")

    // Won, with new flowers; then twice more, for the bud.
    for (let i = 0; i < 3; i++) {
      await call("set", ".......r...m.....mm.mMm.........", "classic", "tumble")
      await playOut("careful")
      if (i === 0) await sweep("won")
    }
    await card(".card .offer")
    await sweep("card with a bud")
    await host$(`set({ next: "correct" })`)
    await click(".card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, gift")
    await host$("resume()")
    await card()
    await sweep("card, after")
    await call("set", "rrrrrRrr................m.......", "classic", "moonfin")
    await playOut("lose")
    await sweep("lost")
    // Three more, for a bud that is missed.
    for (let i = 0; i < 2; i++) {
      await call("set", "rrrrrRrr................m.......", "classic", "moonfin")
      await playOut("lose")
    }
    await card(".card .offer")
    await host$(`set({ next: "incorrect" })`)
    await click(".card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, missed")
    await host$("resume()")
    await card()
    // No pad left to hop to, with frogs still on the pond.
    await call("set", "r..m....r.R.r.rm..", "little", "mossback")
    await card()
    await page.waitForTimeout(300)
    await sweep("stuck")

    await call("run", 3, 5)
    await page.waitForTimeout(400)
    await sweep("bend")
    await call("run", 3, 1)
    await playOut("careful")
    await sweep("bend over")
    await call("run", 3, 26)
    await playOut("lose")
    await sweep("bend lost")

    // A pond and a rival open on one card, with a feat; and a second game lost to one rival, with somebody else next.
    await host$(`seedSave(${JSON.stringify({ ...twentieth(), unshown: ["pond:puddle", "rival:mossback", "feat:three-crowns", "look:frogs:pinocchio"] })})`)
    await page.waitForTimeout(400)
    await connected()
    await game().waitForSelector(".screen.home .play")
    await wide()
    await call("set", ".......r...m.....mm.mMm.........", "classic", "zizz")
    await playOut("careful")
    // How it ended is in sight over the card: the pond is at least half as wide as the frame, held upright.
    for (const size of SIZES.filter((s) => s.w < 420)) {
      await insets(size.inset)
      await page.setViewportSize({ width: size.w, height: size.h })
      await page.waitForTimeout(300)
      const wide = await game().evaluate(() => (globalThis as unknown as { hopcrownTest: { pondWide(): number } }).hopcrownTest.pondWide())
      checked += 1
      console.log(`  ${wide >= size.w * 0.5 ? "ok   " : "FAIL "} pond over the card ${size.w}x${size.h}: ${Math.round(wide)} px wide`)
      if (wide < size.w * 0.5) failures.push(`the pond over a full card at ${size.w}x${size.h}: ${Math.round(wide)} px`)
    }
    await insets(first.inset)
    await page.setViewportSize({ width: first.w, height: first.h })
    await sweep("won, two open")
    // The card is dealt one headline and one reason: every one of them is tried on it, at its fullest.
    const reasons = Object.values(REASONS).flatMap((r) => [...r.won, ...r.lost]).map((t) => t.replace("@", "Moonfin"))
    const headlines = [...WON, ...LOST, ...DREW, ...SOLVED, ...SOLVED_ALONE]
    for (const size of SIZES) {
      await insets(size.inset)
      await page.setViewportSize({ width: size.w, height: size.h })
      await page.waitForTimeout(250)
      const problems = new Set<string>()
      for (let i = 0; i < Math.max(headlines.length, reasons.length); i++) {
        await game().evaluate((arg: { words: string; why: string }) => {
          const put = (q: string, text: string) => {
            const el = document.querySelector(q)
            if (el) el.textContent = text
          }
          put(".result .card-words", arg.words)
          put(".result .why > span", arg.why)
        }, { words: headlines[i % headlines.length] as string, why: reasons[i % reasons.length] as string })
        for (const p of await game().evaluate(measure, { minTarget: MIN_TARGET, inset: size.inset })) problems.add(p)
      }
      checked += 1
      console.log(`  ${problems.size > 0 ? "FAIL" : "ok  "}  every headline      ${size.w}x${size.h}`)
      for (const p of problems) failures.push(`a headline at ${size.w}x${size.h}: ${p}`)
    }
    await insets(first.inset)
    await page.setViewportSize({ width: first.w, height: first.h })
    for (let i = 0; i < 2; i++) {
      await call("set", "rrrrrRrr................m.......", "classic", "tumble")
      await playOut("lose")
    }
    await sweep("lost twice")

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end")
  } finally {
    await browser.close()
    await host.close()
  }
  console.log(failures.length === 0 ? `layout: ${checked} screens and sizes, all fit.` : `layout: ${failures.length} failures over ${checked} screens and sizes.`)
  if (failures.length > 0) {
    for (const f of failures.slice(0, 40)) console.log(`  ${f}`)
    process.exit(1)
  }
}

main().catch((error: unknown) => {
  console.error("[layout] failed", error)
  process.exit(1)
})
