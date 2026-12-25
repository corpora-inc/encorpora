#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (builds first)
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title, the jars,
// today's jar, the Book, each wardrobe shelf, a run with its HUD, a run held
// by the host's pause, the in-run menu, the full jar with its sweep offer, the
// moment after a problem, the run's card with the gift, the end) and at each
// frame size measures, inside the game's frame:
//
//   * every control lies wholly inside the frame and inside every box that
//     clips it, and is at least 44 px each way; no two controls overlap;
//   * every run of visible text lies inside the frame, inside the box it is
//     written in (not cut off, not spilling out of a chip, a card or a tile),
//     and inside the control it belongs to;
//   * no text is covered by a sibling: no two pieces of text overlap, and no
//     text lies under a control it is not part of.
//
// Text is measured by its own glyph box (a Range), not its element's, so a
// word wider than its tile is caught. CI's fonts run wider than a Mac's, so a
// box must hold its text with room to spare: text may come no nearer than
// SLACK px to the edge of a box that clips it.
//
// Prints each screen at each size, and exits 1 if anything fails. A
// screenshot of each lands in .check/layout/.

import { spawnSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { fullSave } from "../src/full.ts"
import { emptySave } from "../src/save.ts"
import { Game } from "../src/sim/game.ts"
import { JAR_IDS, JARS, jarById } from "../src/sim/jars.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")

/** The game's frame: phones sideways and upright, small and large, a tablet, a laptop. */
export const SIZES: readonly (readonly [number, number])[] = [
  [832, 384],
  [667, 331],
  [568, 276],
  [390, 844],
  [320, 568],
  [768, 1024],
  [1280, 800],
]

const MIN_TARGET = 44
/** Room CI's wider fonts need: text keeps this far from a clipping edge, and words grow by this share. */
const SLACK = { px: 2, grow: 0.06 }
/**
 * Text is measured in a wide font: Linux in CI has no rounded system font and falls back to
 * DejaVu Sans, a fifth wider than the Mac's. Verdana is as wide and is on every Mac.
 */
const WIDE_FONT = `*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; }`
/** Everything won, in every jar: the most a screen has to show. */
const LATE = { ...fullSave(), stars: { pantry: 4095, teacup: 4095, moon: 511, storm: 511, honey: 63, globe: 7 }, best: { pantry: 128_400, teacup: 90_200, moon: 71_000, storm: 65_300, honey: 41_000, globe: 39_900 }, oldBest: { pantry: 1_512_000, teacup: 104_800, moon: 88_300, storm: 80_100, honey: 52_600, globe: 47_700 }, dragons: { pantry: 21, teacup: 9, moon: 12, storm: 4, honey: 3, globe: 2 }, merges: 18_000, streak: { last: "2026-12-20", days: 60 }, told: [] }
/** The Pantry's third star won on another day; its jar, left in the middle, has made a Hoppit since, and no chain. */
const THREE_STARS = (() => {
  const game = new Game({ jar: jarById("pantry"), seed: 3 }).keep()
  const stats = { ...game.stats, score: 240, drops: 30, merges: 9, highest: 4, bestChain: 1 }
  return { ...emptySave(), stars: { pantry: 0b100 }, met: 0b11111, runs: 3, turns: { pantry: 1 }, last: { pantry: 4 }, seen: 3, kept: { pantry: { turn: 1, day: "", stars: 0b100, best: 0, set: 0, mate: "", game: { ...game, stats } } } }
})()
const SHOTS = join(HERE, ".check", "layout")

type Frame = {
  evaluate<T, A>(fn: (arg: A) => T, arg: A): Promise<T>
  evaluate<T>(fn: (() => T) | string): Promise<T>
  waitForSelector(selector: string, options?: { timeout?: number; state?: "visible" | "attached" | "hidden" }): Promise<unknown>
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
  mouse: { click(x: number, y: number): Promise<void> }
  keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void>; press(key: string): Promise<void> }
  on(event: "pageerror", listener: (error: Error) => void): void
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void
}
type Browser = { newContext(options: { viewport: { width: number; height: number } }): Promise<{ newPage(): Promise<Page> }>; close(): Promise<void> }

/** Runs inside the game's frame: what does not fit. */
function measure(rules: { minTarget: number; slack: number; grow: number }): string[] {
  const W = window.innerWidth
  const H = window.innerHeight
  const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && Number(getComputedStyle(el).opacity) > 0.05
  const name = (el: Element) => {
    const label = el.getAttribute("aria-label") ?? el.textContent?.trim() ?? ""
    return (label || el.className.toString()).replace(/\s+/g, " ").slice(0, 28)
  }
  type Box = { l: number; t: number; r: number; b: number }
  /** The part of the frame an element can show in: the frame, cut by every ancestor that clips. */
  const clipOf = (el: Element): Box => {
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
  const inside = (a: Box, o: Box, pad = 0.5) => a.l >= o.l - pad && a.t >= o.t - pad && a.r <= o.r + pad && a.b <= o.b + pad
  const boxOf = (r: DOMRect): Box => ({ l: r.left, t: r.top, r: r.right, b: r.bottom })
  const overlap = (a: Box, c: Box) => Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1
  const px = (n: number) => Math.round(n)
  const at = (b: Box) => `${px(b.l)},${px(b.t)} to ${px(b.r)},${px(b.b)}`
  const problems: string[] = []

  // Controls.
  const controls = [...document.querySelectorAll("button")].filter(shown)
  for (const el of controls) {
    const rect = boxOf(el.getBoundingClientRect())
    const clip = clipOf(el)
    if (!inside(rect, clip)) problems.push(`clipped  "${name(el)}" at ${at(rect)}, visible box ${at(clip)}`)
    if (rect.r - rect.l < rules.minTarget - 0.5 || rect.b - rect.t < rules.minTarget - 0.5) problems.push(`small    "${name(el)}" ${px(rect.r - rect.l)}x${px(rect.b - rect.t)}`)
  }
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      const a = boxOf((controls[i] as Element).getBoundingClientRect())
      const c = boxOf((controls[j] as Element).getBoundingClientRect())
      if (overlap(a, c)) problems.push(`overlap  "${name(controls[i] as Element)}" and "${name(controls[j] as Element)}"`)
    }
  }

  // Text, by its glyphs.
  type Run = { el: Element; box: Box; text: string }
  const runs: Run[] = []
  for (const el of document.querySelectorAll("body *")) {
    if (!shown(el)) continue
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || (node.textContent ?? "").trim() === "") continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const r = range.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      // A wider font: the run grows about its middle.
      const extra = (r.width * rules.grow) / 2
      const box = { l: r.left - extra, t: r.top, r: r.right + extra, b: r.bottom }
      runs.push({ el, box, text: (node.textContent ?? "").trim().slice(0, 28) })
    }
  }
  for (const run of runs) {
    const { el, box, text } = run
    const clip = clipOf(el)
    const s = rules.slack
    if (!inside(box, { l: clip.l + s, t: clip.t, r: clip.r - s, b: clip.b })) problems.push(`text off "${text}" at ${at(box)}, visible box ${at(clip)}`)
    // Its own element, when that element draws a box (a chip, a pill, a tile).
    const style = getComputedStyle(el)
    const boxed = style.backgroundColor !== "rgba(0, 0, 0, 0)" || style.backgroundImage !== "none" || style.boxShadow !== "none"
    if (boxed && !inside(box, boxOf(el.getBoundingClientRect()), 1)) problems.push(`spills  "${text}" out of its box at ${at(box)}`)
    // The nearest ancestor that draws a box: a chip, a card, a page of the Book.
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const st = getComputedStyle(a)
      if (st.backgroundColor === "rgba(0, 0, 0, 0)" && st.backgroundImage === "none" && st.boxShadow === "none") continue
      if (a.classList.contains("screen") || a.classList.contains("menu") || a.classList.contains("hud")) break
      if (!inside(box, boxOf(a.getBoundingClientRect()), 1)) problems.push(`spills  "${text}" out of "${name(a)}" at ${at(box)}`)
      break
    }
    const owner = el.closest("button")
    if (owner && !inside(box, boxOf(owner.getBoundingClientRect()), 1)) problems.push(`spills  "${text}" out of "${name(owner)}" at ${at(box)}`)
    // Covered: a control it is not part of lies over it.
    for (const c of controls) {
      if (c.contains(el)) continue
      if (overlap(box, boxOf(c.getBoundingClientRect()))) problems.push(`covered  "${text}" by "${name(c)}"`)
    }
  }
  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      const a = runs[i] as Run
      const c = runs[j] as Run
      if (a.el === c.el) continue
      if (overlap(a.box, c.box)) problems.push(`covered  "${a.text}" and "${c.text}" overlap`)
    }
  }
  // Marks drawn without text must stay inside their control too.
  for (const el of document.querySelectorAll("button .lock, button .stars, button canvas, button .earn, button .icon, button .price")) {
    if (!shown(el)) continue
    const owner = el.closest("button") as Element
    const rect = boxOf(el.getBoundingClientRect())
    if (!inside(rect, boxOf(owner.getBoundingClientRect()))) problems.push(`spills  ${el.className.toString() || el.tagName.toLowerCase()} out of "${name(owner)}" at ${at(rect)}`)
  }
  // The way out is always in the same corner, on the first row, level with what stands beside it.
  const close = document.querySelector(".screen .close-x")
  if (close && shown(close)) {
    const c = boxOf(close.getBoundingClientRect())
    const first = boxOf((close.parentElement?.firstElementChild ?? close).getBoundingClientRect())
    if (W - c.r > 40 || c.t > 40) problems.push(`corner   Close is at ${at(c)}, not at the top right`)
    if ((c.t + c.b) / 2 < first.t || (c.t + c.b) / 2 > first.b) problems.push(`row      Close at ${at(c)} has left the row that begins at ${at(first)}`)
  }
  // The title's dragon: nothing lies over any place it flies to.
  const home = document.querySelector(".screen.home")
  const title = home !== null && shown(home)
  const flown = document.querySelector<HTMLElement>("[data-dragon]")?.dataset["dragon"]
  if (title && !flown) problems.push("title    no word of where the dragon flies")
  if (!title && flown) problems.push(`title    its dragon is still about (${flown}), and this is not the title`)
  if (title && flown) {
    const [l = 0, t = 0, r = 0, b = 0] = flown.split(",").map(Number)
    const dragon = { l, t, r, b }
    if (r - l < 40) problems.push(`small    the title's dragon has ${px(r - l)}x${px(b - t)}`)
    if (!inside(dragon, { l: 0, t: 0, r: W, b: H })) problems.push(`off      the title's dragon flies to ${at(dragon)}`)
    for (const run of runs) if (overlap(dragon, run.box)) problems.push(`covered  the title's dragon (${at(dragon)}) by "${run.text}" (${at(run.box)})`)
    for (const c of controls) if (overlap(dragon, boxOf(c.getBoundingClientRect()))) problems.push(`covered  the title's dragon by "${name(c)}"`)
  }
  // The stars on a run's card, in grey: won now, won before and still to win are three different things, in that order.
  const grey = (el: Element) => {
    const style = getComputedStyle(el)
    const colors = [...`${style.backgroundColor} ${style.backgroundImage}`.matchAll(/rgba?\(([^)]+)\)/g)].map((m) => (m[1] ?? "").split(",").map(Number)).filter((c) => c[3] !== 0)
    const light = colors.reduce((sum, [cr = 0, cg = 0, cb = 0, a = 1]) => sum + (0.299 * cr + 0.587 * cg + 0.114 * cb) * a + 28 * (1 - a), 0) / Math.max(1, colors.length)
    return light * Number(style.opacity) + 28 * (1 - Number(style.opacity))
  }
  const greys = (selector: string) => [...document.querySelectorAll(`.result-card .goal-row${selector} > .star`)].filter(shown).map(grey)
  const now = greys(".done")
  const was = greys(".before")
  const open = greys(".open")
  const apart = (a: number[], b: number[], what: string) => {
    if (a.length > 0 && b.length > 0 && Math.min(...a) - Math.max(...b) < 35) problems.push(`stars    ${what}: ${px(Math.min(...a))} and ${px(Math.max(...b))} in grey`)
  }
  apart(now, was, "won now and won before look alike")
  apart(was, open, "won before looks like one still to win")
  apart(now, open, "won now looks like one still to win")
  // A hint points at what it is about, and never lies over its picture.
  for (const hint of document.querySelectorAll(".coach-dot")) {
    if (!shown(hint)) continue
    for (const art of document.querySelectorAll(".power-button canvas")) if (overlap(boxOf(hint.getBoundingClientRect()), boxOf(art.getBoundingClientRect()))) problems.push("covered  the power's picture, by the hint")
  }
  return problems
}

/** Milliseconds a screen that has just come takes no tap, and then some. */
const SETTLED = 600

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
    const [w0, h0] = SIZES[3] as readonly [number, number]
    const page = await (await browser.newContext({ viewport: { width: w0, height: h0 } })).newPage()
    page.on("pageerror", (error) => failures.push(`the game threw: ${error.message}`))
    page.on("console", (message) => {
      if (message.type() === "error") failures.push(`logged: ${message.text().slice(0, 200)}`)
    })
    // The whole frame is the game's, as on the player's page; motion is calm so a still frame is measured.
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900`)
    await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    /** The pilot plays for the script: "full" fills the jar to its line at once and overflows it. */
    const autopilot = (style: string | null) => game().evaluate((v: string | null) => ((globalThis as { dragonjarAutopilot?: unknown }).dragonjarAutopilot = v ?? undefined), style)

    /** Cards that come up in the middle of play sleep until the taps stop: wait as a child would. */
    const awake = () => game().waitForSelector(".screen:not([data-waking]):not([data-offer-waking])", { timeout: 5_000, state: "attached" })
    /** Measure the screen as it is now at every size. */
    const sweep = async (screen: string) => {
      await game().evaluate((css: string) => {
        if (document.getElementById("wide-font")) return
        const style = document.createElement("style")
        style.id = "wide-font"
        style.textContent = css
        document.head.append(style)
      }, WIDE_FONT)
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(250)
        const problems = await game().evaluate(measure, { minTarget: MIN_TARGET, slack: SLACK.px, grow: SLACK.grow })
        await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z]+/g, "-")}-${width}x${height}.png`) })
        checked += 1
        const where = `${screen.padEnd(16)} ${`${width}x${height}`.padEnd(9)}`
        if (problems.length === 0) console.log(`  ok    ${where}`)
        else {
          console.log(`  FAIL  ${where}`)
          for (const p of [...new Set(problems)]) console.log(`          ${p}`)
          failures.push(`${screen} at ${width}x${height}: ${problems.length}`)
        }
      }
      await page.setViewportSize({ width: w0, height: h0 })
      await page.waitForTimeout(200)
    }
    /** Escape, and the moment a new screen takes no tap. */
    const back = async () => {
      await page.keyboard.press("Escape")
      await page.waitForTimeout(SETTLED)
    }
    /** The jar overflows now, through the game's own hook: nothing waits on play, so a slow machine cannot time it out. */
    const overflow = async () => {
      await autopilot("full")
      await game().waitForSelector(".screen.revive, .screen.summary", { timeout: 15_000 })
    }

    await game().waitForSelector(".screen.home .play")
    await sweep("title")

    await game().click(".home-row .tile:nth-child(1)")
    await game().waitForSelector(".screen.jars")
    await sweep("jars")
    await back()

    await game().click(".home-row .tile:nth-child(2)")
    await game().waitForSelector(".screen.daily")
    await sweep("today")
    await back()

    await game().click(".home-row .tile:nth-child(3)")
    await game().waitForSelector(".screen.book")
    await sweep("book")
    await back()

    await game().click(".home-row .tile:nth-child(4)")
    await game().waitForSelector(".screen.wardrobe")
    const shelves = await game().evaluate(() => document.querySelectorAll(".screen.wardrobe [role=tab]").length)
    for (let i = 0; i < shelves; i++) {
      await game().click(`.screen.wardrobe [role=tab] >> nth=${i}`)
      const label = await game().evaluate((n: number) => document.querySelectorAll(".screen.wardrobe [role=tab]")[n]?.textContent?.trim() ?? String(n), i)
      await sweep(`wardrobe ${label.toLowerCase()}`)
    }
    await back()

    // A run: the careful pilot plays a while so the jar has creatures and the HUD numbers.
    await game().click(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await autopilot("careful")
    await page.waitForTimeout(6000)
    await autopilot(null)
    await page.waitForTimeout(3600)
    await sweep("run")
    // The first power a child wins, with its hint: after a drop of its own, which ends the hint about aiming.
    await page.mouse.click(w0 / 2, h0 / 2)
    await page.waitForTimeout(SETTLED)
    await autopilot("power")
    await game().waitForSelector(".power-button.ready")
    await sweep("first power")
    await host$("pause()")
    await sweep("run, paused")
    await host$("resume()")
    // What is called for a chain that was aimed, for one that luck set off, and for a row of matches: held by the host's pause while it is measured.
    for (const call of ["aimed", "lucky", "row"]) {
      await autopilot(call)
      await game().waitForSelector(".call-plate .call-more")
      await page.waitForTimeout(250)
      await host$("pause()")
      await sweep(`call, ${call}`)
      await host$("resume()")
      await page.waitForTimeout(1800)
    }
    // What the screen says is won is in the save a moment after the child stops: many a page is closed on the best chain.
    await host$("pause()")
    await page.waitForTimeout(300)
    await host$("resume()")
    await autopilot("careful")
    await page.waitForTimeout(2200)
    await autopilot(null)
    await page.waitForTimeout(2600)
    const says = await game().evaluate(() => Number((document.querySelector(".hud-num")?.textContent ?? "").replace(/\D/g, "")))
    const save = (await host$("save()")) as { data?: { kept?: Record<string, { game?: { stats?: { score?: number } } } | null> } } | null
    const scores = Object.values(save?.data?.kept ?? {}).map((k) => k?.game?.stats?.score)
    checked += 1
    const same = says > 0 && scores.includes(says)
    console.log(`  ${same ? "ok  " : "FAIL"}  the screen says ${says}, and the save has ${scores.join(", ")}`)
    if (!same) failures.push("what the screen says is won was not in the save")
    await game().click(".hud-menu")
    await game().waitForSelector(".menu:not([hidden])")
    await sweep("menu")
    await back()

    // The jar overflows: the sweep offer. Declined: back to the same card.
    await overflow()
    await game().waitForSelector(".revive-card .offer")
    await sweep("full jar")
    await awake()
    await host$(`set({ next: "declined" })`)
    // The card that comes back looks just like the one that asked: mark the old one, and wait for the new.
    await game().evaluate(() => document.querySelector(".revive-card")?.setAttribute("data-asked", ""))
    await game().click(".revive-card .offer")
    await game().waitForSelector(".revive-card:not([data-asked]) .offer", { timeout: 5_000 })
    await awake()
    // Right: the moment, held by the host's pause while it is measured, then the run goes on.
    await host$(`set({ next: "correct" })`)
    // The offer, and the way on in the same breath: the way on does nothing while the problem is on its way.
    const heldOn = await game().evaluate(() => {
      const card = document.querySelector(".revive-card")
      card?.querySelector<HTMLButtonElement>(".offer")?.click()
      card?.querySelector<HTMLButtonElement>(".secondary")?.click()
      return card !== null && card.isConnected
    })
    if (!heldOn) failures.push("a problem is on its way: the button beside it still answered")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment")
    await host$("resume()")
    await game().waitForSelector(".hud:not([hidden])", { timeout: 5_000 })

    // Runs until a card carries the gift.
    for (let i = 0; i < 4; i++) {
      await overflow()
      if (await game().evaluate(() => document.querySelector(".screen.revive") !== null)) {
        await awake()
        await game().click(".revive-card .secondary, .revive-card .primary")
      }
      await game().waitForSelector(".screen.summary .result-card")
      if (await game().evaluate(() => document.querySelector(".result-card .offer") !== null)) break
      await awake()
      await game().click(".result-card .again")
      await game().waitForSelector(".hud:not([hidden])")
    }
    await game().waitForSelector(".result-card .offer")
    await sweep("card, gift offer")
    await awake()
    await host$(`set({ next: "correct" })`)
    await game().click(".result-card .offer")
    await game().waitForSelector(".moment-card")
    await game().waitForSelector(".screen.summary .result-card .reward", { timeout: 5_000 })
    await sweep("card, gift")

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end")

    // A child some weeks in: the later pages, everything open, and a second tap on every button that leads somewhere.
    await host$(`seedSave(${JSON.stringify(LATE)})`)
    await game().waitForSelector(".screen.home .play")
    await page.waitForTimeout(1500)
    const tile = (n: number) => `.home-row .tile:nth-child(${n})`
    const enter = async (selector: string, screen: string) => {
      await page.waitForTimeout(SETTLED)
      await game().click(selector)
      await game().waitForSelector(screen)
    }
    await sweep("title, late")
    // Each jar's own dragon on the title: a child with all the jars open, who has played this one longest ago.
    for (const [i, jar] of JAR_IDS.entries()) {
      await host$(`seedSave(${JSON.stringify({ ...LATE, kept: {}, last: { ...Object.fromEntries(JAR_IDS.map((id, n) => [id, n + 10])), [jar]: 1, daily: 30 }, stars: Object.fromEntries(JAR_IDS.map((id) => [id, 4095])) })})`)
      await game().waitForSelector(`.screen.home .play[aria-label="Play ${JARS[i]?.name}"]`)
      await page.waitForTimeout(700)
      await sweep(`title, ${jar}`)
    }
    await host$(`seedSave(${JSON.stringify(LATE)})`)
    await game().waitForSelector(`.screen.home .play:not([aria-label="Play ${JARS.at(-1)?.name}"])`)
    await page.waitForTimeout(1500)
    await enter(tile(1), ".screen.jars")
    await sweep("jars, late")
    await back()
    await enter(tile(3), ".screen.book")
    await sweep("book, late")
    await enter("button.page", ".screen.roost")
    await sweep("dragon at home")
    await back()
    await back()
    await enter(tile(4), ".screen.wardrobe")
    for (let shelf = 0; shelf < shelves; shelf++) {
      await game().click(`.screen.wardrobe [role=tab] >> nth=${shelf}`)
      for (let at = 2; await game().evaluate(() => document.querySelector(".turn.on:not(:disabled)") !== null); at++) {
        await game().click(".turn.on")
        await sweep(`wardrobe ${"abcd"[shelf]} page ${"abcd"[at - 1]}`)
      }
    }
    await back()

    // Two taps 120 ms apart, as children do: the second does nothing, wherever the first led.
    const twice = async (selector: string, lands: string, begins: boolean) => {
      await page.waitForTimeout(SETTLED)
      const box = await game().evaluate((s: string) => {
        const r = document.querySelector(s)?.getBoundingClientRect()
        return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null
      }, selector)
      if (!box) throw new Error(`no ${selector} to tap twice`)
      for (let i = 0; i < 2; i++) {
        await page.mouse.click(box.x, box.y)
        await page.waitForTimeout(120)
      }
      await page.waitForTimeout(500)
      const { screen, open } = { screen: await game().evaluate(() => (document.querySelector<HTMLElement>(".screen")?.hidden ? "play" : (document.querySelector(".screen")?.classList[1] ?? ""))), open: (await host$("state().round.open")) === true }
      checked += 1
      const good = screen === lands && open === begins
      console.log(`  ${good ? "ok  " : "FAIL"}  two taps on ${selector}: ${screen}${open ? ", a round open" : ""}`)
      if (!good) failures.push(`two taps on ${selector} led to ${screen}${open ? " and began a round" : ""}, not ${lands}`)
    }
    for (const [n, screen] of [[1, "jars"], [2, "daily"], [3, "book"], [4, "wardrobe"]] as const) {
      await twice(tile(n), screen, false)
      if (screen === "book") {
        await twice("button.page", "roost", false)
        await twice(".close-x", "book", false)
      }
      await twice(".close-x", "home", false)
    }
    await twice(".screen.home .play", "play", true)
    await twice(".hud-menu", "play", true)
    await twice(".menu-row .round:nth-child(1)", "home", false)
    await twice(".screen.home .play", "play", true)
    await twice(".hud-menu", "play", true)
    await twice(".menu-row .round:nth-child(2)", "jars", false)
    await twice(".jar-card", "play", true)
    await overflow()
    await awake()
    await twice(".revive-card .secondary", "summary", false)
    await sweep("card, late")
    await twice(".result-actions .round", "home", false)

    // A star won now, one won before, and one still to win, on one card: a jar left in the middle, that has just made its first Hoppit.
    await host$(`seedSave(${JSON.stringify(THREE_STARS)})`)
    await game().waitForSelector('.screen.home .play[aria-label="Play Pantry Jar"] ~ .home-jar .kept')
    await page.waitForTimeout(1500)
    await game().click(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await overflow()
    if (await game().evaluate(() => document.querySelector(".screen.revive") !== null)) {
      await awake()
      await game().click(".revive-card .secondary, .revive-card .primary")
    }
    await game().waitForSelector(".screen.summary .result-card")
    const looks = await game().evaluate(() => [...document.querySelectorAll(".result-card .goal-row")].map((el) => ["done", "before", "open"].find((c) => el.classList.contains(c)) ?? "?").join(" "))
    if (looks !== "done open before") failures.push(`the card of three stars shows "${looks}"`)
    await sweep("card, three stars")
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
