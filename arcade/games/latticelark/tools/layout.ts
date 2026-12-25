#!/usr/bin/env node
// Every screen fits every frame, and the board can be played with a finger
// where its squares are smaller than one.
//
//     node tools/layout.ts          (after npm run build)
//     node tools/layout.ts --wide   the same, in a wide font: Linux runners'
//                                   fonts are wider than a Mac's
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees, and at each frame size,
// with that device's safe-area insets, measures inside the game's frame:
//
//   * every control lies wholly inside the frame, outside the safe-area
//     insets, and inside every box that clips it;
//   * every control is at least 44 px each way;
//   * no two controls overlap;
//   * every piece of visible text lies inside the frame and inside the
//     control it belongs to, and nothing else is drawn over it.
//
// What it exempts, and why (printed again at the end, with the numbers):
//
//   THE SQUARES OF A BOARD are not controls of 44 px and are not measured as
//   such. Nine squares across a 320 px frame are 35 px at most; no layout can
//   change that. They are one touch surface on the canvas instead, and this
//   script proves the four things that make up for it, with real touches:
//     1. the board is as large as the frame's short side allows (a square is
//        44 px or more wherever nine, six or four of them have the room);
//     2. touching the board never enters anything: it chooses, and a finger
//        that landed wrong slides to the right square before it lifts;
//     3. a touch just over the line of a filled square goes to the empty one
//        beside it, so an empty square answers over 44 px next to a given;
//     4. what does enter a number, the number pad, is well over 44 px.
//
// Prints each screen at each size, and exits 1 if anything fails. A
// screenshot of each lands in .check/layout/.

import { spawnSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { withStudio } from "../../../parts/music/bin/render.ts"
import { ITEMS } from "../src/catalog.ts"
import { dailyPuzzle, slotOf } from "../src/core/daily.ts"
import { answers } from "../src/core/pick.ts"
import { Play } from "../src/core/play.ts"
import { GARDEN_IDS } from "../src/game/themes.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")

type Insets = { top: number; right: number; bottom: number; left: number }
const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

/** The game's frame, with the insets that device gives. 320x524 is a small phone under the host's own bar. */
export const SIZES: readonly { readonly w: number; readonly h: number; readonly inset: Insets }[] = [
  { w: 832, h: 384, inset: { top: 0, right: 47, bottom: 21, left: 47 } },
  { w: 667, h: 331, inset: none },
  { w: 568, h: 276, inset: none },
  { w: 390, h: 844, inset: { top: 47, right: 0, bottom: 34, left: 0 } },
  { w: 320, h: 568, inset: { top: 20, right: 0, bottom: 0, left: 0 } },
  { w: 320, h: 524, inset: none },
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
  evaluate<T>(expression: string): Promise<T>
  goto(url: string): Promise<unknown>
  frames(): Frame[]
  mainFrame(): Frame
  setViewportSize(size: { width: number; height: number }): Promise<void>
  screenshot(options: { path: string }): Promise<unknown>
  waitForTimeout(ms: number): Promise<void>
  evaluate<T, A>(fn: (arg: A) => T, arg: A): Promise<T>
  evaluate<T>(fn: () => T): Promise<T>
  waitForFunction(fn: () => unknown, arg?: unknown, options?: { timeout?: number }): Promise<unknown>
  keyboard: { press(key: string): Promise<void> }
  on(event: "pageerror", listener: (error: Error) => void): void
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void
  context(): { newCDPSession(page: Page): Promise<{ send(method: string, params: object): Promise<unknown> }> }
}
type Browser = { newContext(options: { viewport: { width: number; height: number }; hasTouch: boolean }): Promise<{ newPage(): Promise<Page>; addInitScript(script: string): Promise<void> }>; close(): Promise<void> }

/** Runs inside the game's frame: what does not fit. */
function measure(arg: { minTarget: number; inset: Insets }): string[] {
  const { minTarget, inset } = arg
  const W = window.innerWidth
  const H = window.innerHeight
  const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const name = (el: Element) => {
    const label = el.getAttribute("aria-label") ?? el.textContent?.trim() ?? ""
    return (label || el.getAttribute("class") || el.tagName).replace(/\s+/g, " ").slice(0, 28)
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
    // Text must fit what it stands in: its button, or its card, or its pill.
    const owner = el.closest("button, .card, .sheet-card, .badge, .fact, .chip-new, .date, .earn, .price")
    if (owner && owner !== el) {
      const o = owner.getBoundingClientRect()
      if (rect.left < o.left - 0.5 || rect.top < o.top - 0.5 || rect.right > o.right + 0.5 || rect.bottom > o.bottom + 0.5) {
        problems.push(`spills  "${text}" out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
      }
    }
    // Its letters, and not only its box, stand clear of the sides of the card or the pill it is in.
    const holder = el.closest(".option, .bar-title, .badge, .earn, .price, .seg-btn, .earlier-day, .going")
    if (holder) {
      const words = document.createRange()
      words.selectNodeContents(el)
      const w = words.getBoundingClientRect()
      const o = holder.getBoundingClientRect()
      if (w.left < o.left + 2 || w.right > o.right - 2) problems.push(`tight    "${text}" ${px(w.left)} to ${px(w.right)} in "${name(holder)}" ${px(o.left)} to ${px(o.right)}`)
    }
    // Covered: whatever is on top at the text's middle and near its ends must be the text, inside it, or what holds it.
    const y = rect.top + rect.height / 2
    for (const x of [rect.left + Math.min(4, rect.width / 2), rect.left + rect.width / 2, rect.right - Math.min(4, rect.width / 2)]) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue
      const hit = document.elementFromPoint(x, y)
      if (!hit || hit === stage || hit === el || el.contains(hit) || hit.contains(el)) continue
      if (hit.closest("[data-modal]") && !el.closest("[data-modal]")) continue
      problems.push(`covered  "${text}" by ${hit.tagName.toLowerCase()}.${hit.getAttribute("class")?.split(" ")[0]} at ${px(x)},${px(y)}`)
      break
    }
  }
  // Pictures and marks must stay inside their control too.
  for (const el of document.querySelectorAll("button canvas, button svg, button .earn, button .price, button .buds")) {
    if (!shown(el)) continue
    const owner = el.closest("button") as Element
    const rect = el.getBoundingClientRect()
    const o = owner.getBoundingClientRect()
    if (rect.top < o.top - 0.5 || rect.bottom > o.bottom + 0.5 || rect.left < o.left - 0.5 || rect.right > o.right + 0.5) {
      problems.push(`spills  ${el.getAttribute("class") ?? el.tagName.toLowerCase()} out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
    }
  }
  return problems
}

type Board = { x: number; y: number; cell: number; n: number }
type State = { screen: string; chosen: number; hand: number; left: number; val: number[]; note: number[]; givens: number[]; solution: number[]; egg: boolean; hint: number }

async function main(): Promise<void> {
  const built = spawnSync("npm", ["run", "build"], { cwd: HERE, encoding: "utf8" })
  if (built.status !== 0) throw new Error(`the build failed:\n${built.stdout}\n${built.stderr}`)

  mkdirSync(SHOTS, { recursive: true })
  const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(): Promise<Browser> } }
  const host = await startDevhost({ gameDir: HERE, port: 0 })
  const browser = await chromium.launch()
  const failures: string[] = []
  const exempt: string[] = []
  let checked = 0
  try {
    const first = SIZES[0] as (typeof SIZES)[number]
    const context = await browser.newContext({ viewport: { width: first.w, height: first.h }, hasTouch: true })
    await context.addInitScript("globalThis.latticelarkCheck = true")
    const page = await context.newPage()
    // Said at once as well: a script that stops half way still says why.
    const trouble = (what: string) => {
      failures.push(what)
      console.log(`  FAIL  ${what}`)
    }
    page.on("pageerror", (error) => trouble(`the game threw: ${error.message}`))
    page.on("console", (message) => {
      if (message.type() === "error") trouble(`logged: ${message.text().slice(0, 200)}`)
    })
    // The whole frame is the game's, as on the player's page.
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=9000`)
    const connected = () => page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 30_000 })
    await connected()
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    const dressed = async () => {
      if (process.argv.includes("--wide")) await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    }
    await dressed()
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    const test$ = <T>(call: string) => game().evaluate(new Function(`return globalThis.latticelarkTest.${call}`) as () => T)
    const click = (selector: string) => game().click(selector, { force: true })
    const see = (selector: string, timeout = 30_000) => game().waitForSelector(selector, { timeout })
    const insets = (inset: Insets) =>
      game().evaluate((v: Insets) => {
        const g = globalThis as { latticelarkInsets?: Insets; latticelarkTest?: { relayout(): void } }
        g.latticelarkInsets = v
        g.latticelarkTest?.relayout()
      }, inset)
    const frameAt = async (size: (typeof SIZES)[number]) => {
      await page.setViewportSize({ width: size.w, height: size.h })
      await insets(size.inset)
      await page.waitForTimeout(260)
    }
    const report = (where: string, problems: readonly string[]) => {
      checked += 1
      if (problems.length === 0) console.log(`  ok    ${where}`)
      else {
        console.log(`  FAIL  ${where}`)
        for (const p of problems) console.log(`          ${p}`)
        failures.push(`${where}: ${problems.length}`)
      }
    }

    /**
     * The longest there is: every name of a shelf on one of its cards or another, and the
     * largest count in every pill. Written over what is shown, measured, and gone with the screen.
     */
    const longest = async (screen: string, names: readonly string[]) => {
      for (const size of SIZES) {
        await frameAt(size)
        const problems: string[] = []
        for (let turn = 0; turn < Math.max(1, names.length); turn += 3) {
          await game().evaluate((arg: { names: readonly string[]; turn: number }) => {
            const { names, turn } = arg
            const last = (q: string, text: string) => {
              for (const el of document.querySelectorAll(q)) (el.querySelector("span:last-child") ?? el).textContent = text
            }
            if (names.length > 0) for (const [i, el] of [...document.querySelectorAll(".patterns .option-name, .goods .option-name")].entries()) el.textContent = names[(i + turn) % names.length] as string
            last(".screen.garden .bar-title", "30 of 30 beds")
            last(".bar .badge", "99,999")
            last(".month .badge", "9,999")
            last(".price", "9,999")
            last(".earn", "1,275")
            ;(globalThis as unknown as { latticelarkTest: { relayout(): void } }).latticelarkTest.relayout()
          }, { names, turn })
          problems.push(...(await game().evaluate(measure, { minTarget: MIN_TARGET, inset: size.inset })))
        }
        await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z0-9]+/g, "-")}-longest-${size.w}x${size.h}.png`) })
        report(`${`${screen}, longest`.padEnd(20)} ${`${size.w}x${size.h}`.padEnd(9)}`, [...new Set(problems)])
      }
      await frameAt(first)
    }
    const shelf = (name: string) => ITEMS.filter((i) => i.shelf === name).map((i) => i.name)

    /** Measure the screen as it is now at every size. */
    const sweep = async (screen: string) => {
      for (const size of SIZES) {
        await frameAt(size)
        const problems = await game().evaluate(measure, { minTarget: MIN_TARGET, inset: size.inset })
        await page.waitForTimeout(20)
        // The card after a puzzle never lies on the board it is about.
        const card = await game().evaluate(() => {
          const r = document.querySelector(".card.won, .end-card")?.getBoundingClientRect()
          return r ? { x: r.left, y: r.top, right: r.right, bottom: r.bottom } : null
        })
        if (card) {
          const b = await test$<Board>("board()")
          const side = b.cell * b.n
          const over = Math.min(Math.min(card.right, b.x + side) - Math.max(card.x, b.x), Math.min(card.bottom, b.y + side) - Math.max(card.y, b.y))
          if (over > 1) problems.push(`card     covers ${over.toFixed(0)} px of the board`)
        }
        // Wherever the bird may stand on this shelf, it stands on no words.
        problems.push(
          ...(await game().evaluate(() => {
            const boxes = (globalThis as unknown as { latticelarkTest: { perches(): { x: number; y: number; w: number; h: number }[] } }).latticelarkTest.perches()
            const out: string[] = []
            if (boxes.length === 0) return out
            const walk = document.createTreeWalker(document.querySelector(".screen") as Element, NodeFilter.SHOW_TEXT)
            for (let t = walk.nextNode(); t; t = walk.nextNode()) {
              if (!t.textContent?.trim() || !t.parentElement?.checkVisibility()) continue
              const range = document.createRange()
              range.selectNodeContents(t)
              const r = range.getBoundingClientRect()
              for (const b of boxes) if (Math.min(r.right, b.x + b.w) - Math.max(r.left, b.x) > 1 && Math.min(r.bottom, b.y + b.h) - Math.max(r.top, b.y) > 1) out.push(`bird     stands on "${t.textContent.trim().slice(0, 28)}" at ${Math.round(b.x + b.w / 2)},${Math.round(b.y + b.h)}`)
            }
            return [...new Set(out)]
          })),
        )
        await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z0-9]+/g, "-")}-${size.w}x${size.h}.png`) })
        report(`${screen.padEnd(20)} ${`${size.w}x${size.h}`.padEnd(9)}`, problems)
      }
      await frameAt(first)
    }

    const cdp = await page.context().newCDPSession(page)
    const touch = async (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) => {
      await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] })
    }

    /** The squares: not measured as controls, but played, with a finger, at every size. */
    const squares = async (n: number) => {
      await test$(`start(${n}, "plain", 1)`)
      for (const size of SIZES) {
        await frameAt(size)
        const problems: string[] = []
        const b = await test$<Board>("board()")
        const at = (c: number, dx = 0, dy = 0) => [b.x + ((c % n) + 0.5) * b.cell + dx, b.y + (Math.floor(c / n) + 0.5) * b.cell + dy] as const
        let s = await test$<State>("state()")
        const free = s.val.map((v) => v === 0)
        const short = Math.min(size.w - size.inset.left - size.inset.right, size.h - size.inset.top - size.inset.bottom)
        // 1. As large as the frame allows. A short phone under the host's bar gives a little width up to the keys.
        const share = (b.cell * n) / short
        if (b.cell < MIN_TARGET && share < (size.h < 548 && size.h > size.w ? 0.88 : 0.93)) problems.push(`squares  ${b.cell.toFixed(1)} px, and the board takes only ${(share * 100).toFixed(0)}% of the short side`)
        // 2. Down on a wrong square, slide, up on the right one: it is chosen, and nothing has gone in.
        const target = s.val.findIndex((v, c) => v === 0 && c % n > 0 && Math.floor(c / n) > 0)
        await touch("touchStart", ...at(target - 1 - n))
        await touch("touchMove", ...at(target - 1, 0, 0))
        await touch("touchMove", ...at(target))
        await touch("touchEnd")
        await page.waitForTimeout(40)
        const before = s.val.join()
        s = await test$<State>("state()")
        if (s.chosen !== target) problems.push(`slide    chose ${s.chosen}, not ${target}`)
        if (s.val.join() !== before) problems.push("slide    something went in")
        // 3. Just over the line, in a given: the empty square beside it answers.
        const beside = s.val.findIndex((v, c) => v === 0 && c % n < n - 1 && !free[c + 1])
        if (beside >= 0) {
          // It may be the square just chosen, and a second touch would let it go.
          await page.keyboard.press("Escape")
          const over = Math.min(b.cell * 0.2, 7)
          await touch("touchStart", ...at(beside, b.cell / 2 + over))
          await touch("touchEnd")
          await page.waitForTimeout(40)
          s = await test$<State>("state()")
          if (s.chosen !== beside) problems.push(`near     a touch ${over.toFixed(1)} px over the line chose ${s.chosen}, not the empty ${beside}`)
        }
        const reach = answers(b.cell, 1)
        if (n === 9 && size.w === 320 && size.h >= 548 && reach < MIN_TARGET) problems.push(`near     an empty square beside a given answers over ${reach.toFixed(1)} px`)
        // 4. The keys.
        const key = await game().evaluate(() => {
          const r = [...document.querySelectorAll(".key")].map((k) => k.getBoundingClientRect())
          return [Math.min(...r.map((k) => k.width)), Math.min(...r.map((k) => k.height))] as const
        })
        if (key[0] < 46 || key[1] < 46) problems.push(`keys     ${key[0].toFixed(0)}x${key[1].toFixed(0)}`)
        if (b.cell < MIN_TARGET) exempt.push(`${n}x${n} at ${`${size.w}x${size.h}`.padEnd(8)} squares of ${b.cell.toFixed(1)} px (${(share * 100).toFixed(0)}% of the short side), ${reach.toFixed(1)} px beside a given; keys ${key[0].toFixed(0)}x${key[1].toFixed(0)}`)
        report(`${`squares ${n}x${n}, touched`.padEnd(20)} ${`${size.w}x${size.h}`.padEnd(9)}`, problems)
        // Leave nothing chosen for the next size.
        await page.keyboard.press("Escape")
      }
      await frameAt(first)
    }

    await see(".screen.home .play")
    await sweep("title")
    await click(".choose-tile")
    await see(".screen.choose")
    await sweep("choose")
    await click('[data-size="9"]')
    await sweep("choose 9x9")
    await page.keyboard.press("Escape")
    await click(".today-tile")
    await see(".screen.today")
    await sweep("today")
    await page.keyboard.press("Escape")
    await click(".garden-tile")
    await see(".screen.garden")
    await sweep("garden, bare")
    await click(".bed >> nth=20")
    await see(".plant-page")
    await sweep("a bed, shut")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")

    for (const n of [4, 6, 9]) await squares(n)

    await test$('start(4, "plain", 1)')
    await sweep("play 4x4")
    await test$('start(6, "patch", 2)')
    await sweep("play 6x6 patches")
    await test$('start(9, "panes", 4)')
    await sweep("play 9x9 windows")
    // Whatever the bird says stays inside its bubble.
    for (const size of SIZES) {
      await frameAt(size)
      const out = await game().evaluate(() => {
        const t = (globalThis as unknown as { latticelarkTest: { lines(): string[]; hintLines(): string[]; say(text: string): void } }).latticelarkTest
        return [...t.lines(), ...t.hintLines()].filter((line) => {
          t.say(line)
          const box = (document.querySelector(".bubble") as HTMLElement).clientHeight
          return (document.querySelector(".bubble .words") as HTMLElement).offsetHeight > box
        })
      })
      report(`${"every line said".padEnd(20)} ${`${size.w}x${size.h}`.padEnd(9)}`, out.map((l) => `bubble   "${l}" is taller than its bubble`))
    }
    await frameAt(first)
    /** The bulb has said where. Once more for why; and then the child puts it in, or the bird writes its notes. */
    const putHinted = async () => {
      await click(".tool.hint")
      const s = await test$<State>("state()")
      if (s.chosen >= 0 && !s.val[s.chosen]) await click(`[data-digit="${s.solution[s.chosen]}"]`)
      else await click(".tool.hint")
    }
    // The longest hint: a step that rules numbers out, in both its stages.
    await test$('start(9, "plain", 4)')
    for (let i = 0; i < 200; i++) {
      await click(".tool.hint")
      const words = await game().evaluate(() => document.querySelector(".bubble")?.textContent ?? "")
      if (/share| and .*go in/.test(words)) break
      await putHinted()
      // Solved without one: another puzzle.
      if ((await test$<State & { left: number }>("state()")).left < 6) await test$('start(9, "plain", 4)')
    }
    await sweep("hint, where")
    await click(".tool.hint")
    await sweep("hint, why")
    // Over to the child: a number's place shown, and the bird does not put it in.
    await test$('start(6, "plain", 1)')
    for (let i = 0; i < 3; i++) await click(".tool.hint")
    await sweep("hint, your turn")
    // Whole boards by the bulb. The first of the day grows its bed; the next leaves a clover.
    for (const name of ["won, together", "won, a clover"]) {
      await test$('start(4, "plain", 1)')
      for (let i = 0; i < 40 && (await test$<State>("state()")).screen === "play" && (await test$<State>("state()")).left > 0; i++) {
        await click(".tool.hint")
        await putHinted()
      }
      await see(".card.won")
      if (!(await game().evaluate(() => document.querySelector(".card.won .clover-pic") !== null))) trouble(`${name}: the card shows nothing to keep`)
      await sweep(name)
    }
    await test$('start(9, "plain", 1)')
    await click(".menu-btn")
    await see(".sheet-card.menu")
    await sweep("menu 9x9")
    await page.keyboard.press("Escape")
    await test$('start(6, "plain", 1)')
    await click(".menu-btn")
    await sweep("menu 6x6")
    await page.keyboard.press("Escape")
    await host$("pause()")
    await sweep("play, paused")
    await host$("resume()")

    // Won, twice over, until an egg lies on the card with a new thing beside it.
    for (let i = 0; i < 4; i++) {
      await test$('start(6, "plain", 2)')
      await page.waitForTimeout(150)
      await test$("fill(0)")
      await see(".card.won")
      if (await game().evaluate(() => document.querySelector(".card .offer") !== null && document.querySelector(".chips") !== null)) break
    }
    await page.waitForTimeout(400)
    await see(".card .offer")
    await sweep("won, egg")
    for (const outcome of ["declined", "correct"] as const) {
      await host$(`set({ next: "${outcome}" })`)
      if (outcome === "declined") await game().evaluate(() => document.querySelector(".card.won")?.setAttribute("data-same", ""))
      await click(".card .offer")
      if (outcome === "declined") {
        await page.waitForTimeout(500)
        await see(".card .offer")
        if (!(await game().evaluate(() => document.querySelector(".card.won")?.hasAttribute("data-same")))) failures.push("declined: the card was built again")
        await sweep("won, declined")
        continue
      }
      await see(".moment-card")
      await host$("pause()")
      await sweep("moment, hatched")
      await host$("resume()")
    }
    await see(".card.won .chips")
    await sweep("won, hatched")

    // From the press to the first changed picture: two frames at most, on a square and on a key.
    await test$('start(6, "plain", 1)')
    await page.waitForTimeout(1500)
    const late = await game().evaluate(async () => {
      const t = (globalThis as unknown as { latticelarkTest: { board(): Board; state(): State } }).latticelarkTest
      const stage = document.querySelector("canvas.stage, .stage canvas, canvas") as HTMLCanvasElement
      const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()))
      const small = document.createElement("canvas")
      small.width = 24
      small.height = 24
      const g = small.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D
      const out: string[] = []
      const b = t.board()
      const box = stage.getBoundingClientRect()
      const scale = stage.width / box.width
      const free = t.state().val.flatMap((v, c) => (v ? [] : [c]))
      for (const [what, c] of [["square", free[0]], ["square", free[free.length - 1]], ["key", free[free.length - 1]]] as [string, number][]) {
        const x = b.x + (c % b.n) * b.cell
        const y = b.y + Math.floor(c / b.n) * b.cell
        const look = () => {
          g.drawImage(stage, (x - box.left) * scale, (y - box.top) * scale, b.cell * scale, b.cell * scale, 0, 0, 24, 24)
          return g.getImageData(0, 0, 24, 24).data
        }
        const apart = (p: Uint8ClampedArray, q: Uint8ClampedArray) => p.reduce((n, v, i) => n + (Math.abs(v - (q[i] as number)) > 24 ? 1 : 0), 0)
        for (let i = 0; i < 40; i++) await frame()
        const before = look()
        await frame()
        const still = apart(before, look())
        if (what === "square") {
          const at = { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x + b.cell / 2, clientY: y + b.cell / 2, button: 0, buttons: 1 }
          stage.dispatchEvent(new PointerEvent("pointerdown", at))
          stage.dispatchEvent(new PointerEvent("pointerup", { ...at, buttons: 0 }))
        } else window.dispatchEvent(new KeyboardEvent("keydown", { key: String(t.state().solution[c]), code: `Digit${t.state().solution[c]}`, bubbles: true }))
        let frames = 1
        for (; frames < 12; frames++) {
          await frame()
          if (apart(before, look()) > still + 20) break
        }
        out.push(`${what} ${frames}`)
      }
      return out
    })
    report(`press to picture     ${late.join(", ")} frames`, late.filter((l) => Number(l.split(" ")[1]) > 2).map((l) => `late     ${l} frames`))

    // One whole visit by the keyboard alone: from the title to a puzzle, solved, its card, the next one, and home again.
    await page.keyboard.press("Escape")
    await page.evaluate(() => {
      ;(window as unknown as { devhost: { seedSave(data: unknown): void } }).devhost.seedSave({ v: 1, salt: 9, wins: { "4-plain-1": 1 }, seeds: 1, seen: 1 })
    })
    await page.waitForTimeout(600)
    await connected()
    await see(".screen.home .play")
    await dressed()
    await page.waitForTimeout(700)
    await game().evaluate(() => window.focus())
    const tabTo = async (selector: string) => {
      for (let i = 0; i < 30; i++) {
        if (await game().evaluate((q: string) => document.activeElement?.matches(q) === true, selector)) return true
        await page.keyboard.press("Tab")
      }
      trouble(`by keyboard: Tab does not reach ${selector}`)
      return false
    }
    if (await tabTo(".play")) await page.keyboard.press("Enter")
    await page.waitForTimeout(500)
    const byKeys: string[] = []
    for (const round of [1, 2]) {
      let s = await test$<State>("state()")
      if (s.screen !== "play") byKeys.push(`keyboard round ${round} did not begin`)
      const n = Math.sqrt(s.val.length)
      await page.keyboard.press("ArrowUp")
      for (let i = 0; i < 400 && s.left > 0; i++) {
        s = await test$<State>("state()")
        const goal = s.val.indexOf(0)
        if (goal < 0) break
        if (s.chosen === goal) await page.keyboard.press(String(s.solution[goal]))
        else await page.keyboard.press(Math.floor(s.chosen / n) !== Math.floor(goal / n) ? "ArrowDown" : "ArrowRight")
      }
      await see(".card.won")
      await page.waitForTimeout(500)
      if (round === 1 && (await tabTo(".card .next"))) await page.keyboard.press("Enter")
      await page.waitForTimeout(500)
    }
    if (await tabTo(".card .home, .card .to-garden, .card button[aria-label='Home']")) await page.keyboard.press("Enter")
    await page.waitForTimeout(500)
    if ((await test$<State>("state()")).screen !== "home") byKeys.push("keyboard does not leave the card for the title")
    // And round the shelves: the Nest looked through (something is put on there below), a bed opened in the Garden, one of Today's begun.
    const press = async (selector: string, wait = 500) => {
      if (await tabTo(selector)) await page.keyboard.press("Enter")
      await page.waitForTimeout(wait)
    }
    const shows = (selector: string) => game().evaluate((q: string) => [...document.querySelectorAll(q)].some((e) => e.checkVisibility()), selector)
    await press(".nest-tile")
    await press(".seg-btn:nth-child(3)")
    if (!(await shows(".screen.nest [data-item='flowers']"))) byKeys.push("keyboard: no pictures shown in the Nest")
    await page.keyboard.press("Escape")
    await page.waitForTimeout(500)
    await press(".garden-tile")
    await press(".bed")
    if (!(await shows(".plant-page"))) byKeys.push("keyboard: no bed opened in the Garden")
    await page.keyboard.press("Escape")
    await page.waitForTimeout(300)
    await page.keyboard.press("Escape")
    await page.waitForTimeout(500)
    await press(".today-tile")
    await press(".day-card")
    const daily = await test$<State>("state()")
    if (daily.screen !== "play") byKeys.push("keyboard: none of Today's begun")
    await page.keyboard.press("ArrowUp")
    if ((await test$<State>("state()")).chosen < 0) byKeys.push("keyboard: no square chosen in Today's")
    report("one visit by keyboard alone", byKeys)

    // Something hatched over what the child has chosen: offered on the card, not put on.
    await page.evaluate(() => {
      ;(window as unknown as { devhost: { seedSave(data: unknown): void } }).devhost.seedSave({ v: 1, salt: 9, wins: { "6-plain-1": 5 }, seeds: 10, seen: 1, gifts: ["bird:wren", "pics:fruit", "garden:orchard"], bird: "wren", garden: "orchard", pics: "fruit", toEgg: 8 })
    })
    await page.waitForTimeout(600)
    await connected()
    await see(".screen.home .play")
    await dressed()
    await test$('start(6, "plain", 1)')
    await host$('set({ next: "correct" })')
    // A press the moment the card comes, before it can be seen, opens no problem; one after does.
    const problemsAsked = () => page.evaluate<number>("devhost.log().filter((x) => /problem.ask/.test(JSON.stringify(x.data))).length")
    const askedBefore = await problemsAsked()
    await game().evaluate(() => {
      const early = new MutationObserver(() => {
        const offer = document.querySelector<HTMLButtonElement>(".card .offer")
        if (!offer) return
        early.disconnect()
        offer.click()
      })
      early.observe(document.body, { childList: true, subtree: true })
    })
    await test$("fill(0)")
    await see(".card .offer")
    await page.waitForTimeout(700)
    if ((await problemsAsked()) !== askedBefore) failures.push("won: a press on a card not yet seen opened a problem")
    await click(".card .offer")
    await see(".moment-card")
    await see(".card.won .chip-wear")
    await sweep("won, a gift offered")

    // Three days ago and the two before: one of Today's begun on each, and not finished.
    const begunOn = (back: number, size: 4 | 6 | 9) => {
      const on = new Date(Date.now() - back * 86_400_000)
      const date = `${on.getFullYear()}-${String(on.getMonth() + 1).padStart(2, "0")}-${String(on.getDate()).padStart(2, "0")}`
      const d = dailyPuzzle(date, slotOf(size))
      const p = new Play(d.shape, d.givens, d.solution)
      for (let i = 0; i < 3; i++) p.put(p.val.indexOf(0), d.solution[p.val.indexOf(0)] as number)
      return { kind: d.kind, turn: 0, salt: 0, date, at: 1, late: true, game: p.toData() }
    }
    // Seventeen wait: Today shows the way to every one, each opens, and before another is begun the child says which may go.
    const crowd = Array.from({ length: 17 }, (_, i) => begunOn(i + 3, i % 2 ? 9 : 6)).map((o, i) => ({ ...o, at: 100 - i }))
    await page.evaluate((waiting: unknown) => {
      ;(window as unknown as { devhost: { seedSave(data: unknown): void } }).devhost.seedSave({ v: 1, salt: 9, wins: { "6-plain-1": 5, "9-plain-1": 2 }, seeds: 10, seen: 1, aside: waiting })
    }, crowd)
    await page.waitForTimeout(600)
    await connected()
    await see(".screen.home .play")
    await dressed()
    await page.waitForTimeout(600)
    await click(".today-tile")
    await see(".screen.today")
    await sweep("today, seventeen")
    const waitButtons = () => game().evaluate(() => document.querySelectorAll("[data-waiting]").length)
    await click(":is(.all-waiting, .bar-waiting) >> visible=true")
    await see("[data-waiting]")
    if ((await waitButtons()) !== 17) trouble(`${await waitButtons()} of 17 waiting puzzles can be reached`)
    await sweep("waiting")
    await click("[data-waiting] >> nth=16")
    await page.waitForTimeout(400)
    const oldest = await test$<State>("state()")
    if (oldest.screen !== "play" || oldest.val.filter((v) => v !== 0).length !== oldest.givens.filter((v) => v !== 0).length + 3) trouble("the oldest waiting puzzle did not open with its three squares")
    await test$('start(4, "plain", 1)')
    await see(".sheet-card.full [data-waiting]")
    await sweep("which may go")
    // One touch loses nothing: it asks, and what is kept is there still.
    const waited = () => test$<number>("waiting()")
    const before = await waited()
    await click("[data-waiting] >> nth=3")
    await see(".sheet-card.let-go")
    await sweep("let this one go")
    await page.waitForTimeout(400)
    await click(".sheet-card .keep")
    await see(".sheet-card.full [data-waiting]")
    if ((await waited()) !== before) trouble("a puzzle was lost at one touch")
    await page.waitForTimeout(400)
    await click("[data-waiting] >> nth=3")
    await page.waitForTimeout(500)
    await click(".sheet-card .go-away")
    await page.waitForTimeout(400)
    const begunNow = await test$<State>("state()")
    if (begunNow.screen !== "play" || begunNow.val.length !== 16) trouble("letting one go did not begin the new puzzle")

    // A twentieth session, seeded: full shelves, a garden in every stage.
    const month = new Date().toISOString().slice(0, 7)
    const aside = [begunOn(3, 9), begunOn(4, 6), begunOn(5, 9)]
    await page.evaluate(({ m, waiting }: { m: string; waiting: unknown }) => {
      const wins: Record<string, number> = { "4-plain-1": 31, "4-cross-2": 13, "6-plain-1": 12, "6-plain-2": 14, "6-plain-3": 5, "6-cross-3": 4, "6-patch-1": 2, "9-plain-1": 12, "9-plain-2": 4, "9-plain-5": 1, day: 28 }
      ;(window as unknown as { devhost: { seedSave(data: unknown): void } }).devhost.seedSave({ v: 1, salt: 9, wins, solo: 60, seeds: 12345, daily: { date: "", done: 0, days: 128, months: { [m]: 0x3fffffff } }, own: [], gifts: [], eggs: 9, seen: 1, bird: "finch", garden: "orchard", pics: "bugs", prefs: { size: 6, tier: { 6: 2 }, pattern: { 6: "cross" }, pics: true, tell: true, auto: true }, open: {}, aside: waiting, toEgg: 8 })
    }, { m: month, waiting: aside })
    await page.waitForTimeout(600)
    await connected()
    await see(".screen.home .play")
    await dressed()
    await page.waitForTimeout(600)
    await sweep("title, later")
    await click(".choose-tile")
    await sweep("choose, later")
    await longest("choose, later", shelf("pattern"))
    await page.keyboard.press("Escape")
    await click(".today-tile")
    await sweep("today, later")
    await longest("today, later", [])
    await page.keyboard.press("Escape")
    await click(".garden-tile")
    await see(".screen.garden")
    await sweep("garden, later")
    await longest("garden, later", [])
    await click(".bed.s4")
    await see(".plant-page")
    await sweep("a golden bed")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    await click(".nest-tile")
    await see(".screen.nest")
    for (const i of [0, 1, 2]) {
      await click(`.seg-btn >> nth=${i}`)
      await sweep(`nest ${["birds", "gardens", "pictures"][i]}`)
      await longest(`nest ${["birds", "gardens", "pictures"][i]}`, shelf(["bird", "garden", "pics"][i] as string))
    }
    // By keyboard alone, other pictures than those worn are put on.
    const worn = () => game().evaluate(() => document.querySelector(".screen.nest [data-item][aria-pressed='true']")?.getAttribute("data-item") ?? "")
    const wornBefore = await worn()
    if (await tabTo("[data-item][aria-pressed='false']:not(.shut)")) {
      const wants = await game().evaluate(() => document.activeElement?.getAttribute("data-item") ?? "")
      await page.keyboard.press("Enter")
      await page.waitForTimeout(400)
      report("pictures put on by keyboard", wants !== "" && wants !== wornBefore && (await worn()) === wants ? [] : [`wore ${wornBefore}, chose ${wants}, wears ${await worn()}`])
    }
    await page.keyboard.press("Escape")
    await test$("today(9)")
    await sweep("today's 9x9")
    for (let i = 0; i < 3; i++) {
      await test$('start(9, "plain", 4)')
      await test$("fill(0)")
      await see(".card.won")
    }
    await see(".card .offer")
    await host$('set({ next: "incorrect" })')
    await page.waitForTimeout(700)
    await click(".card .offer")
    await see(".moment-card")
    await host$("pause()")
    await sweep("moment, asleep")
    await host$("resume()")
    await see(".card.won")
    await sweep("won, after a miss")
    await click(".card .next")
    await page.waitForTimeout(200)
    await host$("timeUp()")
    await see(".end-card")
    await sweep("end")
  } finally {
    await browser.close()
    await host.close()
  }
  // Every garden as loud as the next, and as a child hears it: played whole, through the engine's own mix.
  const loud: number[] = []
  await withStudio(async (render) => {
    const file = "parts/music/scores/latticelark.ts"
    for (const [which, id] of GARDEN_IDS.entries()) {
      const { analysis } = await render({ file, which, state: "thinking", seconds: 40, seed: 1, actions: [{ at: 0, set: { intensity: 0.5, progress: 0.5 } }, { at: 20, to: "won" }] })
      const lufs = analysis.lufs ?? -99
      loud.push(lufs)
      checked += 1
      const wrong = lufs < -26 || lufs > -14 || analysis.peakDb > -1
      console.log(`  ${wrong ? "FAIL" : "ok  "}  ${`music, ${id}`.padEnd(20)} ${lufs} LUFS, peak ${analysis.peakDb} dB`)
      if (wrong) failures.push(`music, ${id}: ${lufs} LUFS`)
    }
  })
  if (Math.max(...loud) - Math.min(...loud) > 3) failures.push(`music: the gardens are ${(Math.max(...loud) - Math.min(...loud)).toFixed(1)} LU apart`)
  if (exempt.length > 0) {
    console.log("\nexempt from 44 px, because the frame's short side is not that long: the squares of the board.")
    console.log("They are one touch surface, played above with a real finger: it chooses and never enters, a wrong landing slides right, and an empty square reaches into a given.")
    for (const line of exempt) console.log(`  ${line}`)
  }
  console.log(failures.length === 0 ? `layout: ${checked} screens and sizes, all fit.` : `layout: ${failures.length} of ${checked} do not fit.`)
  for (const failure of failures) console.log(`  ${failure}`)
  if (failures.length > 0) process.exit(1)
}

main().catch((error: unknown) => {
  console.error("[layout] failed", error)
  process.exit(1)
})
