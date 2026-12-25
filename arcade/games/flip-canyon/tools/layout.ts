#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (after npm run build)
//     node tools/layout.ts --wide   in a wide font: a Linux runner's letters
//                                   are wider than a Mac's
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
//     control it belongs to, whole: no name ends in "...".
//
// It walks them three times: a new child; a child after a first session, with
// the wild canyons open; and one who has won everything. Then it taps every
// button twice, quickly, and sees that the second tap does nothing on the
// screen the first one brought; it holds gas on the road to a shut gate and
// sees the hand, and no words, show the way; it looks at the arch half a
// second after the flag; and it holds the six buggies' outlines against each
// other.
//
// Prints each screen at each size, and exits 1 if anything fails. A
// screenshot of each lands in .check/layout/.

import { spawnSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { encodeTape, PHYSICS_VERSION } from "../src/sim/tape.ts"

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
  [768, 700],
  [512, 384],
]

const MIN_TARGET = 44
const SHOTS = join(HERE, ".check", "layout")

type Frame = {
  evaluate<T, A>(fn: (arg: A) => T, arg: A): Promise<T>
  evaluate<T>(fn: () => T): Promise<T>
  waitForSelector(selector: string, options?: { timeout?: number; state?: "visible" | "attached" }): Promise<unknown>
  click(selector: string): Promise<void>
  addStyleTag(options: { content: string }): Promise<unknown>
}
type Page = {
  goto(url: string): Promise<unknown>
  frames(): Frame[]
  mainFrame(): Frame
  setViewportSize(size: { width: number; height: number }): Promise<void>
  mouse: { click(x: number, y: number): Promise<void>; move(x: number, y: number): Promise<void>; down(): Promise<void>; up(): Promise<void> }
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
    // Cut short, or run on past its own box.
    if (getComputedStyle(el).display !== "inline" && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) problems.push(`cut text "${text}" ${el.scrollWidth} in ${el.clientWidth}`)
    const owner = el.closest("button, .pad")
    if (owner && owner !== el) {
      const o = owner.getBoundingClientRect()
      if (rect.left < o.left - 0.5 || rect.top < o.top - 0.5 || rect.right > o.right + 0.5 || rect.bottom > o.bottom + 0.5) {
        problems.push(`spills  "${text}" out of "${name(owner)}" at ${px(rect.left)},${px(rect.top)} to ${px(rect.right)},${px(rect.bottom)}`)
      }
    }
  }
  const [call, note] = [document.querySelector(".hud-call"), document.querySelector(".hud-note")]
  if (call && note && shown(call) && shown(note) && Number(getComputedStyle(call).opacity) > 0 && Number(getComputedStyle(note).opacity) > 0) {
    if (call.getBoundingClientRect().bottom > note.getBoundingClientRect().top + 1) problems.push("the call lies over the note")
  }
  // On a short frame the buggy drives under the name: LOGO_PX in camera.ts.
  const logo = document.querySelector(".screen.home .logo")
  if (logo && H <= 460 && logo.getBoundingClientRect().bottom > 66.5) problems.push(`the name reaches ${px(logo.getBoundingClientRect().bottom)}, and the buggy drives from 66`)
  // A card's own edge is on the screen, whatever is on it.
  for (const el of document.querySelectorAll(".result-card, .menu-card, .garage-hero, .locked-world")) {
    if (!shown(el)) continue
    const r = el.getBoundingClientRect()
    if (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5) problems.push(`card off  ${el.className.toString()} ${px(r.left)},${px(r.top)} to ${px(r.right)},${px(r.bottom)}`)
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

/** A level's record in a save. */
const done = (stars: number) => ({ s: stars, t: 6000, tv: PHYSICS_VERSION })
const levels = (n: number, stars: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, done(stars)]))
/** After a first session, often a few minutes long: the first three levels, and the wild canyons open. */
const FIRST_SESSION = { v: 1, lv: levels(3, 2), hint: 7, stunts: 6 }
/** The longest names there are, and more of them than a card holds. */
const NEWS = ["Bubblegum paint", "Lavender Peaks", "Number 7 sticker", "Berry Meadow paint", "Spring Stairs"]
/** Everything there is: every star, every paint, a long way into the wild canyons. */
const EVERYTHING = { v: 1, lv: levels(24, 3), hint: 7, stunts: 4000, wild: 900, wildStars: 2700, wildLast: 3, car: "mammoth", paint: "wild-30", wheels: "gold", decal: "paw", news: NEWS }

/** Which screen is in front. */
const front = () => {
  const menu = document.querySelector(".menu")
  if (menu && !menu.hasAttribute("hidden")) return "menu"
  const screen = document.querySelector(".screen")
  return !screen || screen.hasAttribute("hidden") ? "play" : (screen.className.split(" ")[1] ?? "")
}

/** How unlike the two most alike buggies are, as outlines 48 px wide: the part of both that only one of them fills. */
function likest(): { pair: string; apart: number } {
  const W = 48
  const H = 32
  const cars = [...document.querySelectorAll(".shelf.cars .car")].map((car) => {
    const small = document.createElement("canvas")
    small.width = W
    small.height = H
    const g = small.getContext("2d") as CanvasRenderingContext2D
    g.drawImage(car.querySelector("canvas") as HTMLCanvasElement, 0, 0, W, H)
    const data = g.getImageData(0, 0, W, H).data
    return { name: car.querySelector(".car-name")?.textContent ?? "", filled: Array.from({ length: W * H }, (_, i) => (data[i * 4 + 3] as number) > 110) }
  })
  let least = { pair: "none", apart: 1 }
  cars.forEach((a, i) => {
    for (const b of cars.slice(i + 1)) {
      let one = 0
      let any = 0
      for (let k = 0; k < W * H; k++) {
        if (a.filled[k] !== b.filled[k]) one++
        if (a.filled[k] || b.filled[k]) any++
      }
      if (one / any < least.apart) least = { pair: `${a.name} and ${b.name}`, apart: one / any }
    }
  })
  return least
}
/** Of the two most alike, this much of the outline must differ. */
const APART = 0.2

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

    const arrive = async () => {
      await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
      await page.waitForTimeout(700)
      await game().waitForSelector(".screen.home .play")
      if (process.argv.includes("--wide")) await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
    }
    /** Come back as a child with this save. */
    const seed = async (save: unknown) => {
      await host$(`seedSave(${JSON.stringify(save)})`)
      await page.waitForTimeout(400)
      await arrive()
    }
    const pause = () => page.waitForTimeout(500)
    const check = (what: string, ok: boolean, more = "") => {
      checked += 1
      console.log(`  ${ok ? "ok   " : "FAIL "} ${what}${more ? `: ${more}` : ""}`)
      if (!ok) failures.push(what)
    }
    const tap = async (selector: string) => {
      await pause()
      await game().click(selector)
    }

    /** Title, the three worlds, each shelf and each page of it. */
    const menus = async (who: string) => {
      await sweep(`title, ${who}`)
      await tap(".home-row .tile:nth-child(1)")
      await game().waitForSelector(".screen.map")
      for (const [i, world] of ["canyon", "peaks", "moon"].entries()) {
        await tap(`.screen.map [role=tab] >> nth=${i}`)
        await sweep(`levels ${world}, ${who}`)
      }
      await page.keyboard.press("Escape")
      await tap(".home-row .tile:nth-child(2)")
      await game().waitForSelector(".screen.garage")
      for (const [i, shelf] of ["buggy", "paint", "wheels", "stickers"].entries()) {
        await tap(`.screen.garage [role=tab] >> nth=${i}`)
        if (shelf === "buggy") {
          const { pair, apart } = await game().evaluate(likest)
          check(`six buggies, six outlines, ${who}`, apart >= APART, `${pair}, the most alike, differ in ${Math.round(apart * 100)}%`)
        }
        await sweep(`garage ${shelf}, ${who}`)
      }
      await page.keyboard.press("Escape")
      await pause()
    }

    /** At this size, press `selector` twice as a child does, and see which screen is in front. */
    const twice = async (where: string, selector: string, expected: string) => {
      await pause()
      const at = await game().evaluate((sel: string) => {
        const r = (document.querySelector(sel) as Element).getBoundingClientRect()
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
      }, selector)
      await page.mouse.click(at.x, at.y)
      await page.waitForTimeout(130)
      await page.mouse.click(at.x, at.y)
      await page.waitForTimeout(250)
      const now = await game().evaluate(front)
      check(`two taps, ${where}`, now === expected, now === expected ? "" : `${now} is in front, not ${expected}`)
      return now === expected
    }

    await arrive()
    await menus("new")

    await tap(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(400)
    // How many frames are drawn from a press to the pad lit under it.
    await game().evaluate(() => {
      const lit = window as unknown as { padFrames: number }
      lit.padFrames = -1
      window.addEventListener(
        "pointerdown",
        () => {
          let frames = 0
          const look = () => {
            frames += 1
            if (document.querySelector(".pad.left")?.classList.contains("held")) lit.padFrames = frames
            else if (frames < 30) requestAnimationFrame(look)
          }
          requestAnimationFrame(look)
        },
        { once: true, capture: true },
      )
    })
    await page.mouse.move(w0 * 0.25, h0 * 0.6)
    await page.mouse.down()
    await page.waitForTimeout(600)
    await page.mouse.up()
    const frames = await game().evaluate(() => (window as unknown as { padFrames: number }).padFrames)
    check("the pad lights in the next drawn frame after a press", frames === 1, `frame ${frames}`)
    await sweep("run")
    await host$("pause()")
    await sweep("run, paused")
    // The longest call there is, with a note under it: held still by the pause.
    await game().evaluate(() => {
      const call = document.querySelector(".hud-call") as HTMLElement
      const note = document.querySelector(".hud-note") as HTMLElement
      call.textContent = "Quadruple front flip, right on the dot!"
      note.textContent = "New starting spot"
      call.classList.add("big")
      call.style.opacity = note.style.opacity = "1"
      call.style.transform = ""
    })
    await sweep("run, longest call")
    await host$("resume()")
    await game().click(".hud-menu")
    await game().waitForSelector(".menu:not([hidden])")
    await sweep("menu")
    await page.keyboard.press("Escape")

    // The minute warning, so the results card carries the more-time offer.
    await host$("warn(60)")
    await page.setViewportSize({ width: 384, height: 788 })
    await page.keyboard.down("ArrowRight")
    // The flag: the arch, the buggy and what is thrown up, all in one picture half a second after.
    let there = false
    for (let i = 0; i < 1200 && !there; i++) {
      await page.waitForTimeout(50)
      there = await game().evaluate(() => /translateX\(100/.test(document.querySelector<HTMLElement>(".hud-me")?.style.transform ?? ""))
    }
    if (!there) failures.push("the flag was never reached")
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(SHOTS, "flag-384x788.png") })
    await game().waitForSelector(".result-card .offer", { timeout: 60_000 })
    await page.keyboard.up("ArrowRight")
    await sweep("results, offer")
    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end")

    await seed(FIRST_SESSION)
    await menus("first session")
    for (const [width, height] of [[568, 276], [832, 340], [320, 524], [384, 788], [1280, 756]] as const) {
      await page.setViewportSize({ width, height })
      const at = `${width}x${height}`
      await twice(`Levels on the title, ${at}`, ".home-row .tile:nth-child(1)", "map")
      await twice(`a world on the map, ${at}`, ".screen.map .tab:nth-child(2)", "map")
      await twice(`the cross on the map, ${at}`, ".screen.map .close-x", "home")
      await twice(`Garage on the title, ${at}`, ".home-row .tile:nth-child(2)", "garage")
      await twice(`a shelf in the garage, ${at}`, ".screen.garage .tab:nth-child(2)", "garage")
      await twice(`the cross in the garage, ${at}`, ".screen.garage .close-x", "home")
      await twice(`Play, ${at}`, ".screen.home .play", "play")
      await twice(`the menu's button, ${at}`, ".hud-menu", "menu")
      await twice(`the menu's cross, ${at}`, ".menu .close-x", "play")
      await twice(`the menu's button again, ${at}`, ".hud-menu", "menu")
      await twice(`Levels in the menu, ${at}`, ".menu .secondary", "map")
      await twice(`a level on the map, ${at}`, ".screen.map .card", "play")
      await page.keyboard.press("Escape")
      await twice(`Restart in the menu, ${at}`, ".menu .primary", "play")
      await page.keyboard.press("Escape")
      await twice(`Levels in the menu once more, ${at}`, ".menu .secondary", "map")
      await page.keyboard.press("Escape")
      await twice(`Wild on the title, ${at}`, ".home-row .tile:nth-child(3)", "play")
      await page.keyboard.press("Escape")
      await tap(".menu .secondary")
      await page.keyboard.press("Escape")
    }

    // A session with no pointer at all.
    await page.setViewportSize({ width: 1280, height: 756 })
    await seed(FIRST_SESSION)
    const press = async (key: string) => {
      await pause()
      await page.keyboard.press(key)
      await page.waitForTimeout(250)
    }
    /** Tab until the focus is on this. */
    const tabTo = async (selector: string) => {
      for (let i = 0; i < 40; i++) {
        if (await game().evaluate((sel: string) => document.activeElement?.matches(sel) ?? false, selector)) return
        await page.keyboard.press("Tab")
      }
      check(`the Tab key reaches ${selector}`, false)
    }
    const inFront = async (what: string, expected: string) => {
      const now = await game().evaluate(front)
      check(`by keyboard: ${what}`, now === expected, now === expected ? "" : `${now} is in front`)
    }
    await tabTo(".home-row .tile:nth-child(2)")
    await press("Enter")
    await inFront("the garage", "garage")
    await tabTo(".shelf.cars .car:nth-child(2)")
    await press("Enter")
    check("by keyboard: another buggy", await game().evaluate(() => document.querySelector(".shelf.cars .car:nth-child(2)")?.classList.contains("on") ?? false))
    await tabTo(".screen.garage .tab:nth-child(2)")
    await press("Enter")
    await tabTo(".shelf.swatches .swatch:nth-child(2)")
    await press("Enter")
    await press("Escape")
    await inFront("back to the title", "home")
    await tabTo(".home-row .tile:nth-child(1)")
    await press("Enter")
    await inFront("the map", "map")
    await tabTo(".screen.map .card:nth-child(1)")
    await press("Enter")
    await inFront("a level", "play")
    await press("Escape")
    await inFront("the menu", "menu")
    await tabTo(".menu .primary")
    await press("Enter")
    await inFront("the level again", "play")
    await page.keyboard.down("ArrowRight")
    await game().waitForSelector(".result-card", { timeout: 60_000 })
    await page.keyboard.up("ArrowRight")
    await page.waitForTimeout(1200)
    await inFront("the flag, and the card", "results")
    await press("Enter")
    await inFront("the next level", "play")
    await press("Escape")
    await tabTo(".menu .secondary")
    await press("Enter")
    await press("Escape")
    await inFront("the title at the end", "home")

    // A run kept on the old road, whose flag is not on this one: the sign at the start.
    await page.setViewportSize({ width: w0, height: h0 })
    await seed({ ...FIRST_SESSION, mid: { i: 4, g: encodeTape([400, 1]), gv: PHYSICS_VERSION - 1, gc: "scout", gb: 0, n: 1 } })
    await tap(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await sweep("run, new road")

    // The road to the first gate, with a thumb that only holds gas.
    for (const [width, height] of [[384, 788], [568, 276]] as const) {
      await page.setViewportSize({ width, height })
      await seed({ ...FIRST_SESSION, hint: 1, miss: 1 })
      await tap(".screen.home .play")
      await page.mouse.move(width * 0.75, height * 0.7)
      await page.mouse.down()
      const said = new Set<string>()
      let shown = 0
      let wrong = 0
      for (let i = 0; i < 300 && shown < 60; i++) {
        await page.waitForTimeout(100)
        const now = await game().evaluate(() => {
          const hud = document.querySelector(".hud") as HTMLElement
          const note = document.querySelector(".hud-note") as HTMLElement
          return { left: hud.classList.contains("show-left"), right: hud.classList.contains("show-right"), airborne: hud.classList.contains("airborne"), note: Number(note.style.opacity) > 0 ? (note.textContent ?? "") : "" }
        })
        if (now.note) said.add(now.note)
        if (now.right && now.airborne) wrong += 1
        if (now.left) {
          shown += 1
          if (shown % 3 === 0) await page.screenshot({ path: join(SHOTS, `hand-${shown}-${width}x${height}.png`) })
        }
      }
      await page.mouse.up()
      check(`the hand shows the left pad to a thumb on the right one, ${width}x${height}`, shown > 0 && wrong === 0, `${shown} looks, ${wrong} at the pad already down`)
      check(`and nothing is said of flipping, ${width}x${height}`, ![...said].some((line) => /flip|press|hold|let go/i.test(line)), [...said].join(" / "))
    }
    await page.setViewportSize({ width: w0, height: h0 })

    await seed(EVERYTHING)
    await menus("everything")
    // The results card at its fullest, with news and an offer: level 1's, which gas alone finishes in twenty seconds.
    // The map opens on the world last looked at, so the canyon is chosen first.
    await tap(".home-row .tile:nth-child(1)")
    await tap(".screen.map [role=tab] >> nth=0")
    await tap(".screen.map .card")
    check("the first card of the first world is level 1", await game().evaluate(() => document.querySelector(".hud-name")?.textContent === "1"))
    await host$("warn(60)")
    await page.keyboard.down("ArrowRight")
    await game().waitForSelector(".result-card .offer", { timeout: 60_000 })
    await page.keyboard.up("ArrowRight")
    await sweep("results, news and offer")
    // The answer stands in the offer's place: nothing a thumb is on its way to moves.
    const nextAt = async () => {
      const at: string[] = []
      for (const [width, height] of [[832, 340], [568, 276], [384, 788], [320, 524]] as const) {
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(250)
        at.push(`${width}x${height} ${await game().evaluate(() => { const r = document.querySelector(".result-actions .primary")?.getBoundingClientRect(); return r ? `${Math.round(r.left)},${Math.round(r.top)}` : "none" })}`)
      }
      return at.join("; ")
    }
    const beforeAnswer = await nextAt()
    await host$('set({ next: "incorrect" })')
    await game().click(".result-card .offer")
    await game().waitForSelector(".offer-result", { timeout: 10_000 })
    const afterAnswer = await nextAt()
    check("Next stays where it was when the offer is answered", beforeAnswer === afterAnswer, `before ${beforeAnswer}, after ${afterAnswer}`)
    await sweep("results, answered")
    await host$('set({ next: "correct" })')
    await page.setViewportSize({ width: 568, height: 276 })
    await twice("Levels on the results, 568x276", ".result-actions .round", "map")
    await page.setViewportSize({ width: w0, height: h0 })

    await seed(EVERYTHING)
    await tap(".screen.home .play")
    // Until the host has the round: a time-up sent while the game's begin is on
    // its way is refused and logged by the kit, whatever the game does (src/game/timeup.test.ts).
    await page.waitForFunction(() => (window as unknown as { devhost: { state(): { round: { open: boolean } } } }).devhost.state().round.open, null, { timeout: 10_000 })
    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end, news")
    // As full as it gets: the longest farewell, every count, and the longest name of a road.
    await game().evaluate(() => {
      const main = document.querySelector(".end-card .result-main") as HTMLElement
      ;(main.querySelector(".end-title") as HTMLElement).textContent = "Tracks all over the canyon!"
      for (const p of main.querySelectorAll("p")) p.remove()
      for (const text of ["12 levels finished", "+24 \u2605", "36 flips", "48 clean landings"]) main.append(Object.assign(document.createElement("p"), { textContent: text }))
      ;(document.querySelector(".end-next strong") as HTMLElement).textContent = "Whistling Lookout \u00b7 Wild canyon 12345"
    })
    await sweep("end, fullest")
  } finally {
    await browser.close()
    await host.close()
  }
  console.log(failures.length === 0 ? `layout: ${checked} screens and sizes, all fit.` : `layout: ${failures.length} of ${checked} do not fit.`)
  for (const f of failures) console.log(`  ${f}`)
  if (failures.length > 0) process.exit(1)
}

main().catch((error: unknown) => {
  console.error("[layout] failed", error)
  process.exit(1)
})
