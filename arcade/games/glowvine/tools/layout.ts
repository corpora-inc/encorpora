#!/usr/bin/env node
// Every screen fits every frame: a phone held either way, a tablet, a laptop.
//
//     node tools/layout.ts          (after npm run build)
//
// Mounts the built game in the development host, as AMP mounts it, in the
// check's Chromium. Walks the screens a child sees (the title, the levels map,
// the wardrobe and each of its shelves, a run with its HUD, a run held by the
// host's pause, the in-run menu, the results card with the seed pod offer,
// the moment after a problem, the endless revive card, the endless summary,
// the end card) and at each frame size measures, inside the game's frame:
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
import { fullSave } from "../src/full.ts"
import { SPECIALS } from "../src/sim/tonight.ts"
import { ITEMS } from "../src/wardrobe.ts"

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
/** What to see in a picture of each special garden. */
const SHOWS: Readonly<Record<string, string>> = { moonfall: "moon", berries: "still", dragons: "fling", clocks: "puff", breezes: "draft", rings: "hoop", dance: "drift", drums: "cap", road: "hoop", bounce: "cap", fountains: "draft", moondragons: "fling" }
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
  evaluate<T, A>(fn: (arg: A) => T, arg: A): Promise<T>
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
  const controls = [...document.querySelectorAll("button")].filter(shown)
  for (const el of controls) {
    const rect = el.getBoundingClientRect()
    const clip = box(el)
    // The wardrobe's shelf is a list to scroll: what lies below its foot is not cut off, only further down.
    if (el.closest(".shelf") && rect.bottom > clip.b && rect.left >= clip.l - 0.5 && rect.right <= clip.r + 0.5) continue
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
    if (el.closest(".shelf") && rect.bottom > clip.b) continue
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
  // Marks drawn without text (a lock, a star row) must stay inside their control too.
  for (const el of document.querySelectorAll("button .lock, button .drops, button canvas, button .earn, button .icon")) {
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
    // The whole frame is the game's, as on the player's page.
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900`)
    await page.waitForFunction(() => (window as unknown as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 20_000 })
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    const host$ = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`) as () => unknown)
    /** The pilot flies for the script: a level reaches its end without a person. */
    const autopilot = (on: boolean) => game().evaluate((v: boolean) => ((globalThis as { glowvineAutopilot?: boolean }).glowvineAutopilot = v), on)

    /** Something the walk does, and what must come of it. */
    const expect = (what: string, so: boolean) => {
      checked += 1
      console.log(`  ${so ? "ok   " : "FAIL "} ${what}`)
      if (!so) failures.push(what)
    }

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

    await game().click(".home-row .tile:nth-child(4)")
    await game().waitForSelector(".screen.wardrobe")
    const shelves = await game().evaluate(() => document.querySelectorAll(".screen.wardrobe [role=tab]").length)
    for (let i = 0; i < shelves; i++) {
      await game().click(`.screen.wardrobe [role=tab] >> nth=${i}`)
      const label = await game().evaluate((n: number) => document.querySelectorAll(".screen.wardrobe [role=tab]")[n]?.textContent?.trim() ?? String(n), i)
      await sweep(`wardrobe ${label.toLowerCase()}`)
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
    // Escape, then the key for flying: the flight goes on, nothing begun again.
    await autopilot(true)
    await page.keyboard.press("Escape")
    await page.waitForTimeout(2500)
    const far = () => game().evaluate(() => Number(document.querySelector(".hud-berries .hud-num")?.textContent))
    const before = await far()
    const rounds = () => page.evaluate(() => (window as unknown as { devhost: { state(): { round: { begun: number } } } }).devhost.state().round.begun)
    const begun = await rounds()
    await page.keyboard.press("Escape")
    await game().waitForSelector(".menu:not([hidden])")
    await page.keyboard.press("Space")
    await page.waitForTimeout(300)
    expect("the menu, Escape then Space: the flight goes on", (await game().evaluate(() => document.querySelector(".menu")?.hasAttribute("hidden") === true)) && (await rounds()) === begun && (await far()) >= before && before > 0)

    // Three levels flown by the pilot, so the third results card carries the seed pod.
    for (let i = 0; i < 3; i++) {
      await game().waitForSelector(".screen.results .result-card", { timeout: 60_000 })
      if (i < 2) {
        await page.waitForTimeout(900)
        await page.keyboard.press("Space")
        await game().waitForSelector(".hud:not([hidden])")
      }
    }
    await autopilot(false)
    await game().waitForSelector(".result-card .offer")
    await sweep("results, offer")
    // At every size Bobbin's lantern stands clear of the card.
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(1500)
      const clear = await game().evaluate(() => {
        const card = document.querySelector(".result-card")?.getBoundingClientRect()
        const at = (document.querySelector("canvas.stage") as HTMLCanvasElement).dataset["lantern"] ?? ""
        const [x, y, r] = at.split(",").map(Number) as [number, number, number]
        if (!card) return false
        const w = r * 0.8
        return x - w > 0 && y - r > 0 && (x + w < card.left || x - w > card.right || y + r < card.top || y - r > card.bottom)
      })
      expect(`the lantern stands clear of the card at ${width}x${height}`, clear)
      await page.screenshot({ path: join(SHOTS, `lantern-and-card-${width}x${height}.png`) })
    }
    await page.setViewportSize({ width: w0, height: h0 })
    await page.waitForTimeout(300)

    // A problem answered: the moment after it, held by the host's pause while measured.
    await host$(`set({ next: "correct" })`)
    await game().click(".result-card .offer")
    await game().waitForSelector(".moment-card")
    await host$("pause()")
    await sweep("moment")
    await host$("resume()")
    await game().waitForSelector(".screen.results .result-card", { timeout: 5_000 })
    await page.waitForTimeout(600)
    await sweep("results, gift")

    // Endless: let go early, fall into the mist, and the revive card.
    await game().click(".result-card .round")
    await game().waitForSelector(".screen.map")
    // Four quick taps on the arrow turn four pages.
    await page.waitForTimeout(700)
    for (let i = 0; i < 4; i++) {
      await game().click(".step.on-right")
      await page.waitForTimeout(200)
    }
    expect("four quick taps move four worlds", (await game().evaluate(() => document.querySelector(".world-name")?.textContent)) === "Snapdragon Dell")
    for (let i = 0; i < 4; i++) await game().click(".step.on-left")
    // A level flown again: the drops the child has are pale in the sky and ringed at the top.
    await game().click(".grid .card >> nth=0")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(500)
    expect("a drop already had is marked", (await game().evaluate(() => document.querySelectorAll(".hud .moon.had").length)) > 0)
    await sweep("level again")
    await page.keyboard.press("Escape")
    await game().click(".menu .secondary >> nth=1")
    await game().waitForSelector(".screen.map")
    await page.keyboard.press("Escape")
    await game().waitForSelector(".tile.endless:not([disabled])")
    await game().click(".tile.endless")
    await game().waitForSelector(".hud:not([hidden])")
    await page.keyboard.down("Space")
    await page.waitForTimeout(120)
    await page.keyboard.up("Space")
    await game().waitForSelector(".revive-card", { timeout: 20_000 })
    await sweep("revive")
    await host$(`set({ next: "declined" })`)
    // The offer, and the way on in the same breath: the way on does nothing while the problem is on its way.
    const heldOn = await game().evaluate(() => {
      const card = document.querySelector(".revive-card")
      card?.querySelector<HTMLButtonElement>(".offer")?.click()
      card?.querySelector<HTMLButtonElement>(".secondary")?.click()
      return card !== null && card.isConnected
    })
    if (!heldOn) failures.push("a problem is on its way: the button beside it still answered")
    await game().waitForSelector(".screen.summary .result-card", { timeout: 10_000 })
    await sweep("summary")
    expect("a first flight is told no record", !(await game().evaluate(() => document.body.textContent ?? "")).includes("New best"))

    // A new child's first flights: the way to a moon drop, coming and there, held by the host's pause to be looked at.
    await host$("clearSave()")
    await host$("reload()")
    await page.waitForTimeout(2500)
    await page.setViewportSize({ width: 390, height: 844 })
    await game().waitForSelector(".screen.home .play")
    await game().evaluate(() => ((globalThis as { glowvineAutopilot?: number }).glowvineAutopilot = 3))
    await game().click(".screen.home .play")
    const line = (what: string) =>
      game().evaluate(
        (want: string) =>
          new Promise<boolean>((done) => {
            const until = performance.now() + 45_000
            const look = () => {
              if ((document.querySelector("canvas.stage") as HTMLCanvasElement).dataset["aim"] === want) done(true)
              else if (performance.now() > until || (want !== "" && document.querySelector(".result-card"))) done(false)
              else requestAnimationFrame(look)
            }
            look()
          }),
        what,
      )
    // Three drops' worth, a level after a level: a sign that passes, or a lantern reached, is no picture.
    let shot = 0
    for (let tries = 0; tries < 12 && shot < 3; tries++) {
      if (await game().evaluate(() => document.querySelector(".result-card") !== null)) {
        await page.waitForTimeout(900)
        await page.keyboard.press("Space")
        await game().waitForSelector(".hud:not([hidden])")
      }
      let whole = true
      for (const [what, name] of [
        ["soon", "coming"],
        ["now", "gold"],
      ] as const) {
        whole = await line(what)
        if (!whole) break
        await host$("pause()")
        await page.screenshot({ path: join(SHOTS, `aim-${shot + 1}-${name}-390x844.png`) })
        await host$("resume()")
      }
      if (whole) shot += 1
      await line("")
    }
    expect("the way to a moon drop, coming and gold, three times", shot === 3)
    await autopilot(false)
    await page.setViewportSize({ width: w0, height: h0 })

    // A child some weeks in: everything had, and a friend that flies along.
    await page.evaluate((text: string) => void (window as unknown as { devhost: { seedSave(data: unknown): void } }).devhost.seedSave(JSON.parse(text)), JSON.stringify(fullSave()))
    await page.waitForTimeout(2500)
    await game().waitForSelector(".screen.home .play")
    await sweep("full title")
    await game().click(".home-row .tile:nth-child(4)")
    await game().waitForSelector(".screen.wardrobe")
    await game().click(".screen.wardrobe [role=tab] >> nth=4")
    await sweep("full friends")
    await page.keyboard.press("Escape")
    await autopilot(true)
    await game().click(".screen.home .play")
    await game().waitForSelector(".hud:not([hidden])")
    await page.waitForTimeout(1800)
    await sweep("flying together")
    await autopilot(false)

    // The gardens with a rule of their own, each on its night, flown a little way.
    for (const [i, special] of SPECIALS.entries()) {
      const save = { ...fullSave(), nights: 6 + i * 3, night: { day: "", d: 0, done: false }, friend: ITEMS.findLast((x) => x.shelf === "friend" && x.earn !== null && "nights" in x.earn && x.earn.nights <= 6 + i * 3)?.id ?? "none" }
      await page.setViewportSize(i % 2 ? { width: 832, height: 384 } : { width: 390, height: 844 })
      await page.evaluate((text: string) => void (window as unknown as { devhost: { seedSave(data: unknown): void } }).devhost.seedSave(JSON.parse(text)), JSON.stringify(save))
      await page.waitForTimeout(2500)
      await game().waitForSelector(".screen.home .tile.night")
      await autopilot(true)
      await game().click(".screen.home .tile.night")
      await game().waitForSelector(".hud:not([hidden])")
      await page.waitForTimeout(4000)
      // Not before what makes the garden special is on the screen.
      const shown = await game().evaluate(
        (kind: string) =>
          new Promise<boolean>((done) => {
            const until = performance.now() + 40_000
            const look = () => {
              if ((document.querySelector("canvas.stage") as HTMLCanvasElement).dataset["near"]?.split(" ").includes(kind)) done(true)
              else if (performance.now() > until || document.querySelector(".result-card")) done(false)
              else requestAnimationFrame(look)
            }
            look()
          }),
        SHOWS[special.id] as string,
      )
      expect(`${special.name} shows its ${SHOWS[special.id]}`, shown)
      await page.screenshot({ path: join(SHOTS, `garden-${special.id}.png`) })
      await autopilot(false)
    }
    await page.setViewportSize({ width: w0, height: h0 })

    await host$("timeUp()")
    await game().waitForSelector(".end-card")
    await sweep("end")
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
