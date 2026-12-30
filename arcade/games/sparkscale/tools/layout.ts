#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (builds first)
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title, the springs
// early and busy on each tab, held by the host's pause, the goals, the
// Dragon Book's two pages, a nest's friends, decor on each shelf, the move
// before and when it can be made, the welcome back with its offer, the
// crate's offer, each problem's moment, the end card) and at each frame size
// measures, inside the game's frame, on the layer on top (a sheet when one is
// open, else the HUD and panel):
//
//   * every control lies wholly inside the frame and inside every box that
//     clips it: nothing to scroll to, nothing cut off;
//   * every control is at least 44 px each way;
//   * no two controls overlap, and nothing covers a control or its text;
//   * every piece of visible text lies inside the frame, inside the control
//     it belongs to, and is not covered.
//
// A card that says one of many lines is measured with every one of them, and
// a card is measured at rest, never part way through opening.
//
// It also asks the scene, which is drawn and not laid out: Pip is all in view
// with a finger's room, no station's number is under 11 px, no two kinds of
// dragon cast the same shadow, and no two splashes running are taken alike.
//
// Prints each screen at each size and exits 1 if anything fails. A screenshot
// of each lands in .check/layout/.

import { spawnSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { linesOf } from "../src/game/lines.ts"
import { LEAST_LABEL, LEAST_TOUCH } from "../src/game/spots.ts"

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
/** The least of two kinds' shadows that is not shared. */
const APART = 0.2
const SHOTS = join(HERE, ".check", "layout")

type Frame = {
  evaluate<T, A>(fn: (arg: A) => T, arg: A): Promise<T>
  evaluate<T>(fn: () => T): Promise<T>
  evaluate<T>(script: string): Promise<T>
  waitForSelector(selector: string, options?: { timeout?: number; state?: "visible" | "attached" }): Promise<unknown>
  click(selector: string, options?: { force?: boolean }): Promise<void>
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
  keyboard: { press(key: string): Promise<void> }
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
  /** Whether what is drawn at the middle of `rect` belongs to `el` (or the control `el` is in). */
  const onTop = (el: Element, rect: DOMRect) => {
    const at = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
    if (!at) return false
    const owner = el.closest("button") ?? el
    return owner.contains(at) || at.contains(owner)
  }
  const px = (n: number) => Math.round(n)
  // Words that take no taps (the pearl count) still must not be covered: hit-test everything but the toasts.
  const probe = document.createElement("style")
  probe.textContent = "body *:not(.toasts):not(.toasts *) { pointer-events: auto !important }"
  document.head.append(probe)
  // The layer a child can touch: an open sheet, or the springs' HUD and panel.
  const sheet = document.querySelector(".sheet:not([hidden])")
  const layer: ParentNode = sheet ?? document
  const inLayer = (el: Element) => sheet !== null || !el.closest(".sheet")
  const problems: string[] = []
  const controls = [...layer.querySelectorAll("button")].filter((el) => shown(el) && inLayer(el))
  for (const el of controls) {
    const rect = el.getBoundingClientRect()
    const clip = box(el)
    if (rect.left < clip.l - 0.5 || rect.top < clip.t - 0.5 || rect.right > clip.r + 0.5 || rect.bottom > clip.b + 0.5) {
      problems.push(`clipped  "${name(el)}" at ${px(rect.left)},${px(rect.top)} ${px(rect.width)}x${px(rect.height)}, visible box ${px(clip.l)},${px(clip.t)} to ${px(clip.r)},${px(clip.b)}`)
    }
    if (rect.width < minTarget - 0.5 || rect.height < minTarget - 0.5) problems.push(`small    "${name(el)}" ${px(rect.width)}x${px(rect.height)}`)
    if (!onTop(el, rect)) problems.push(`covered  "${name(el)}" at ${px(rect.left)},${px(rect.top)}`)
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
  for (const el of layer.querySelectorAll("body *, .sheet *")) {
    if (!inLayer(el) || el.closest(".toasts")) continue
    const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== "")
    if (!own || !shown(el)) continue
    const rect = el.getBoundingClientRect()
    const clip = box(el)
    if (rect.width === 0 || rect.height === 0) continue
    const text = (el.textContent ?? "").trim().slice(0, 28)
    if (rect.left < clip.l - 0.5 || rect.top < clip.t - 0.5 || rect.right > clip.r + 0.5 || rect.bottom > clip.b + 0.5) {
      problems.push(`text off "${text}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
    }
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") problems.push(`text cut "${text}" (${el.scrollWidth} in ${el.clientWidth})`)
    const owner = el.closest("button")
    if (owner && owner !== el) {
      const o = owner.getBoundingClientRect()
      if (rect.left < o.left - 0.5 || rect.top < o.top - 0.5 || rect.right > o.right + 0.5 || rect.bottom > o.bottom + 0.5) {
        problems.push(`spills  "${text}" out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
      }
    }
    if (!onTop(el, rect)) problems.push(`covered  text "${text}" at ${px(rect.left)},${px(rect.top)}`)
  }
  // Marks drawn without text (a picture, an icon, a pearl) stay inside their control too.
  for (const el of layer.querySelectorAll("button canvas, button .icon, button .pearl, button .coin, button .hearts")) {
    if (!shown(el) || !inLayer(el)) continue
    const owner = el.closest("button") as Element
    const rect = el.getBoundingClientRect()
    const o = owner.getBoundingClientRect()
    if (rect.top < o.top - 0.5 || rect.bottom > o.bottom + 0.5 || rect.left < o.left - 0.5 || rect.right > o.right + 0.5) {
      problems.push(`spills  ${el.className.toString() || el.tagName.toLowerCase()} out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
    }
  }
  // The rush badge lies on neither the pearls nor their rate.
  const rush = layer.querySelector(".rush:not([hidden])")
  if (rush && inLayer(rush)) {
    const a = rush.getBoundingClientRect()
    for (const el of layer.querySelectorAll(".purse-num, .purse-rate")) {
      const c = el.getBoundingClientRect()
      const w = Math.min(a.right, c.right) - Math.max(a.left, c.left)
      const h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top)
      if (w > 1 && h > 3) problems.push(`overlap  the rush badge and ${el.className} by ${px(w)}x${px(h)}`)
    }
  }
  // Nor does a button's picture, or the badge on its corner, lie on its words.
  for (const el of layer.querySelectorAll("button.buy")) {
    if (!shown(el) || !inLayer(el)) continue
    const parts = [...el.querySelectorAll(".buy-pic, .buy-many, .buy-word, .buy-price-num, .buy-unit, .buy-gain")].filter((x) => shown(x) && x.getBoundingClientRect().width > 0)
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        const a = (parts[i] as Element).getBoundingClientRect()
        const c = (parts[j] as Element).getBoundingClientRect()
        const w = Math.min(a.right, c.right) - Math.max(a.left, c.left)
        const h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top)
        if (w > 1 && h > 3) problems.push(`overlap  ${(parts[i] as Element).className} and ${(parts[j] as Element).className} on "${name(el)}" by ${px(w)}x${px(h)}`)
      }
    }
  }
  probe.remove()
  return problems
}

/** Runs inside the game's frame: what is wrong with what the scene draws: Pip all in view and big enough to tap, no number too small to read. */
function drawnWrong([label, touch]: readonly [number, number]): string[] {
  type Drawn = { pip: { top: number; bottom: number; left: number; right: number; reach: number }; label: number; rect: { x: number; y: number; w: number; h: number } }
  const d = (window as unknown as { sparkscale: { drawn(): Drawn } }).sparkscale.drawn()
  const out: string[] = []
  const { pip, rect } = d
  if (d.label < label) out.push(`small    a station's number is ${d.label} px`)
  if (pip.reach < touch) out.push(`small    Pip's touch area is ${Math.round(pip.reach)} px`)
  if (pip.top < rect.y || pip.left < rect.x || pip.right > rect.x + rect.w) out.push(`clipped  Pip from ${Math.round(pip.left)},${Math.round(pip.top)}, the scene from ${Math.round(rect.x)},${Math.round(rect.y)}`)
  for (const el of document.querySelectorAll(".hud .purse, .hud .round-btn, .hud .goal-ribbon, .hud .move-bar, .panel")) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && pip.left < r.right && pip.right > r.left && pip.top < r.bottom && pip.bottom > r.top) out.push(`covered  Pip, by ${el.className}`)
  }
  return out
}

/** Runs inside the game's frame: a card still opening is taken to its end, even one the host's pause has stopped part way. */
function settle(): void {
  for (const sheet of document.querySelectorAll(".sheet:not([hidden])")) {
    for (const animation of sheet.getAnimations({ subtree: true })) {
      if (Number.isFinite(Number(animation.effect?.getComputedTiming().endTime))) animation.finish()
    }
  }
}

/** Runs inside the game's frame: puts `text` where a card says its line, and gives back what was there. */
function put([selector, text]: readonly [string, string]): string {
  const el = document.querySelector(selector)
  if (!el) throw new Error(`nothing at ${selector}`)
  const before = el.textContent ?? ""
  el.textContent = text
  return before
}

/** Where a card says something that differs from time to time, and all it can say there. */
type Said = { readonly at: string; readonly lines: readonly string[] }

/**
 * Text is measured in Verdana: wider than the rounded system font here, and
 * near the width of the font CI's Chromium falls back to, so what fits here
 * fits there.
 */
const WIDE_FONT = `(() => {
  const s = document.createElement("style")
  s.textContent = "* { font-family: Verdana, sans-serif !important }"
  document.head.append(s)
})()`

/** A busy place on the eleventh mountain, every garden place found: four stations, two geysers, friends, a visitor, a crate. */
const MID = `(() => {
  const s = window.sparkscale.state()
  s.mountain = 10; s.scales = 3e12; s.run.toll = 1; s.charms = { soap: 1, paws: 1 }
  s.run.wl = [12, 5, 0, 3, 8, 1, 0, 0, 0]
  s.run.lv = [80, 60, 44, 30, 0]; s.run.ot = [48, 40, 33, 26, 0]; s.run.bought = [48, 40, 33, 26, 0]
  s.run.gl = [22, 6, 0]; s.run.pearls = 1e60; s.run.earned = 1e200
  for (const id of ["ember", "moss", "sand", "coral", "frost", "storm", "night", "bloom", "golden", "granny", "moon"]) s.book[id] = 140
  s.run.rush = 1e6
  s.nests = ["golden", ""]; s.visitor = { species: "snowball" }; s.crate = true
  s.life.dragons = 120000; s.life.goals = 7; s.life.visitors = 4
  window.sparkscale.refresh()
})()`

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
    // The whole frame is the game's, as on the player's page.
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900`)
    await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    const hook = (call: string) => game().evaluate(`window.sparkscale.${call}`)

    /** Measure the screen as it is now at every size, and with each line it could say. */
    const sweep = async (screen: string, said?: Said) => {
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(260)
        await game().evaluate(settle)
        const problems = await game().evaluate(measure, MIN_TARGET)
        if (screen === "springs, busy" || screen.startsWith("house")) problems.push(...(await game().evaluate(drawnWrong, [LEAST_LABEL, LEAST_TOUCH] as const)))
        let before: string | null = null
        // The longest last, so it is the one in the screenshot.
        for (const line of [...(said?.lines ?? [])].sort((a, b) => a.length - b.length)) {
          const was = await game().evaluate(put, [said?.at ?? "", line] as const)
          before ??= was
          for (const p of await game().evaluate(measure, MIN_TARGET)) problems.push(`saying "${line}": ${p}`)
        }
        await page.screenshot({ path: join(SHOTS, `${screen.replace(/[^a-z0-9]+/g, "-")}-${width}x${height}.png`) })
        if (said && before !== null) await game().evaluate(put, [said.at, before] as const)
        checked += 1
        const where = `${screen.padEnd(18)} ${`${width}x${height}`.padEnd(9)}`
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

    await game().waitForSelector(".open-btn")
    await game().evaluate(WIDE_FONT)
    await sweep("title")

    await game().click(".open-btn", { force: true })
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(400)
    await sweep("springs, first")

    await game().evaluate(MID)
    await page.waitForTimeout(400)
    await sweep("springs, busy")
    // The bathhouse small, and at its next size: Pip has room on both.
    for (const m of [0, 1]) {
      await game().evaluate(`(() => { window.sparkscale.state().mountain = ${m}; window.sparkscale.refresh() })()`)
      await page.waitForTimeout(300)
      await sweep(`house, mountain ${m + 1}`)
    }
    await game().evaluate(MID)
    // No two kinds of dragon cast the same shadow.
    const alike = (await hook("silhouettes()")) as { a: string; b: string; apart: number }[]
    checked += 1
    for (const p of alike.slice(0, 5)) console.log(`        ${p.a} and ${p.b}: ${Math.round(p.apart * 100)}% apart`)
    if ((alike[0]?.apart ?? 0) < APART) failures.push(`${alike[0]?.a} and ${alike[0]?.b} cast nearly the same shadow`)
    // Twenty splashes on one dragon: no two running taken alike.
    let taken: string[] = []
    for (let tries = 0; tries < 40 && taken.length === 0; tries++) {
      await page.waitForTimeout(150)
      taken = (await hook("splashes(20)")) as string[]
    }
    checked += 1
    console.log(`        splashes: ${taken.join(", ")}`)
    if (taken.some((x, i) => x === null || x === taken[i - 1]) || new Set(taken).size < 12) failures.push("splashes on a dragon are taken alike")
    // A line with nobody held up: its card says so, at its longest.
    await game().evaluate(`(() => { const r = window.sparkscale.state().run; r.ot = [40, 80, 40, 120, 0]; window.sparkscale.refresh(); window.sparkscale.select(1) })()`)
    await page.waitForTimeout(300)
    const says = await game().evaluate(() => (document.querySelector(".card-wait.flows:not([hidden])")?.textContent ?? ""))
    if (!says.startsWith("Smooth line")) failures.push(`a smooth line is not said: "${says}"`)
    await sweep("springs, smooth")
    await hook("select(0)")
    // And one that is held up: the card of the station they wait at says that.
    await game().evaluate(`(() => { const r = window.sparkscale.state().run; r.ot = [40, 80, 4, 120, 0]; window.sparkscale.refresh(); window.sparkscale.select(2) })()`)
    await page.waitForTimeout(300)
    if (!(await game().evaluate(() => (document.querySelector(".card-wait:not(.flows):not([hidden])")?.textContent ?? "").startsWith("Dragons wait")))) failures.push("dragons waiting are not said")
    await sweep("springs, waiting")
    await hook("select(0)")
    // The largest amounts a save can hold, in the purse, the pay, the prices and the goal: whole, and never a run of plusses.
    await game().evaluate(`(() => { const s = window.sparkscale.state(); s.mountain = 90; s.scales = 8.88e302; s.run.pearls = s.run.earned = s.life.earned = 8.88e302; s.goals = [{ kind: "earn", target: 8.88e302, at: -1, from: 0, reward: 8.88e302, done: false }]; window.sparkscale.refresh() })()`)
    await page.waitForTimeout(300)
    const amounts = await game().evaluate(() => document.body.innerText)
    if (!amounts.includes("★") || /[a-z]\+/.test(amounts)) failures.push(`the largest amounts are not told by their stars: ${amounts.slice(0, 200)}`)
    await sweep("springs, greatest")
    await hook("area(1)")
    await sweep("geysers, greatest")
    await hook(`sheet("goals")`)
    await sweep("goals, greatest")
    await hook("close()")
    await hook("area(0)")
    await game().evaluate(MID)
    await hook("area(1)")
    await sweep("geysers")
    await hook("area(2)")
    await sweep("nests")
    await hook("select(1)")
    await sweep("nests, empty")
    await hook(`sheet("nest")`)
    if ((await game().evaluate(() => document.querySelectorAll(".new-help").length)) === 0) failures.push("no friend has a star, though some would help in a new way")
    await sweep("nest friends")
    await hook("close()")
    await hook("area(3)")
    await sweep("garden")
    await hook("select(2)")
    await sweep("garden, closed place")
    await hook("area(0)")
    await host$("pause()")
    await sweep("springs, paused")
    await host$("resume()")

    await hook(`sheet("goals")`)
    await sweep("goals")
    await hook(`sheet("book")`)
    await sweep("book, bathers")
    await game().click(".book-sheet .tab:nth-child(2)", { force: true })
    await sweep("book, visitors")
    await game().click(".book-sheet .tab:nth-child(3)", { force: true })
    await sweep("book, cards")
    await game().click(".book-sheet .tab:nth-child(4)", { force: true })
    await sweep("book, sizes")
    await hook(`card("rainbow-4")`)
    await sweep("a postcard")
    await hook("close()")
    for (const [i, shelf] of ["roof", "lantern", "pip"].entries()) {
      await hook(`sheet("decor")`)
      await page.waitForTimeout(450)
      await game().click(`.shelf-tabs .tab:nth-child(${i + 1})`, { force: true })
      await sweep(`decor, ${shelf}`)
    }
    await hook("close()")

    // Opened upright and then turned: the page of decor is laid out again.
    await page.setViewportSize({ width: 320, height: 568 })
    await page.waitForTimeout(260)
    await hook(`sheet("decor")`)
    await sweep("decor, turned")
    await hook("close()")

    // A new child's decor: nothing earned, every cell at its tallest.
    await hook("fresh()")
    await hook("refresh()")
    for (const [i, shelf] of ["roof", "lantern", "pip"].entries()) {
      await hook(`sheet("decor")`)
      await page.waitForTimeout(450)
      await game().click(`.shelf-tabs .tab:nth-child(${i + 1})`, { force: true })
      await sweep(`decor, new, ${shelf}`)
    }
    await hook("close()")
    await sweep("springs, a new child's")
    await game().evaluate(MID)

    await hook(`sheet("move")`)
    await sweep("move, ready")
    await hook("close()")
    await game().evaluate(`(() => { window.sparkscale.state().run.earned = 1e9; window.sparkscale.sheet("move") })()`)
    await sweep("move, not yet")
    await hook("close()")

    await hook("away(5)")
    await game().waitForSelector(".welcome-card")
    await sweep("welcome back", { at: ".welcome-card h2", lines: linesOf("hello") })
    await host$(`set({ next: "correct" })`)
    await game().click(".welcome-card .boost", { force: true })
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, doubled")
    await host$("resume()")
    await hook("close()")

    await game().evaluate(`(() => { window.sparkscale.state().crate = true; window.sparkscale.sheet("crate") })()`)
    await game().waitForSelector(".crate-card")
    await sweep("crate offer")
    await host$(`set({ next: "correct" })`)
    await game().click(".crate-card .open", { force: true })
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment, crate", { at: ".moment-word > span:last-child", lines: ["+888 Universe\u00a0★12"] })
    await host$("resume()")
    await hook("close()")
    await game().evaluate(`(() => { window.sparkscale.state().crate = true; window.sparkscale.sheet("crate") })()`)
    await host$(`set({ next: "incorrect" })`)
    // A card from the scene takes no taps in its first moments.
    await page.waitForTimeout(450)
    await game().click(".crate-card .open", { force: true })
    await game().waitForSelector(".moment-card.soft")
    await host$("pause()")
    await sweep("moment, shut", { at: ".moment-word > span:last-child", lines: linesOf("shut") })
    await host$("resume()")
    await hook("close()")

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end", { at: ".end-card h2", lines: linesOf("rest") })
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
