#!/usr/bin/env node
// What must hold still, and what a hand must not lose, in the built game:
//
//   * the dimming under a card holds while one card gives way to another;
//   * a card drawn again does not play its entrance again;
//   * undo and the draw key let go of a card in hand, and drop no other;
//   * a double tap, quick or slow, is one move;
//   * going on is the menu's main button, and a deal left can be taken back.
//
//     node tools/steady.ts          (after npm run build)
//
// Prints one line per thing; exits 1 if any fails.

import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")

type Point = { x: number; y: number }
type Seen = { home: number; moves: number; last: number | null; seed: number; screen: string; holding: boolean } | null
type Aim = { from: Point; to: Point; move: number } | null
type Frame = { evaluate<T>(fn: string): Promise<T>; waitForSelector(s: string, o?: { timeout?: number }): Promise<unknown>; click(s: string): Promise<void> }
type Cdp = { send(method: string, params: unknown): Promise<unknown> }
type Page = {
  goto(url: string): Promise<unknown>
  frames(): Frame[]
  mainFrame(): Frame
  evaluate<T>(fn: string): Promise<T>
  waitForTimeout(ms: number): Promise<void>
  keyboard: { press(key: string): Promise<void> }
  mouse: { move(x: number, y: number, o?: { steps?: number }): Promise<void>; down(): Promise<void>; up(): Promise<void> }
  context(): { newCDPSession(p: Page): Promise<Cdp>; close(): Promise<void> }
  on(event: "pageerror", f: (e: Error) => void): void
}
type Browser = { newContext(o: unknown): Promise<{ newPage(): Promise<Page> }>; close(): Promise<void> }

let failed = 0
const say = (ok: boolean, what: string) => {
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${what}`)
  if (!ok) failed++
}

/** Every frame: how dark the screen lies over the table, and how the find stands. Runs in the game. */
const RECORD = `(() => {
  const out = (globalThis.steady = [])
  const step = () => {
    if (globalThis.steady !== out) return
    const el = document.querySelector(".screen")
    const css = getComputedStyle(el)
    const alpha = Number(/rgba\\(.*,\\s*([\\d.]+)\\)/.exec(css.backgroundColor)?.[1] ?? (css.backgroundColor.startsWith("rgb(") ? 1 : 0))
    const art = document.querySelector(".won-card .pressed-art")
    out.push({ name: el.className, dim: el.hidden ? 0 : alpha * Number(css.opacity), art: art ? getComputedStyle(art).opacity + " " + getComputedStyle(art).transform + " " + Math.round(art.getBoundingClientRect().y) : null })
    requestAnimationFrame(step)
  }
  step()
})()`
type Shot = { name: string; dim: number; art: string | null }

const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(): Promise<Browser> } }
const host = await startDevhost({ gameDir: HERE, port: 0 })
const browser = await chromium.launch()
try {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage()
  page.on("pageerror", (e) => say(false, `the game threw: ${e.message}`))
  await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=1800`)
  await page.evaluate("window.devhost.connected()")
  const game = () => page.frames().find((f) => f !== page.mainFrame()) as Frame
  const ask = <T>(code: string) => game().evaluate<T>(code)
  /** A new screen takes no press for a moment. */
  const press = async (selector: string) => {
    for (let i = 0; i < 100 && !(await ask<boolean>("fernpatienceTest.settled()")); i++) await page.waitForTimeout(20)
    await game().click(selector)
  }
  const seen = () => ask<Seen>("fernpatienceTest.game()")
  const wait = (ms: number) => page.waitForTimeout(ms)
  const next = (outcome: string) => page.evaluate(`window.devhost.set({ next: "${outcome}" })`)
  const deal = async (seed = 116) => {
    await ask(`fernpatienceTest.deal({ variant: "classic", mood: "gentle", seed: ${seed} })`)
    await wait(1500)
  }
  await game().waitForSelector(".play")

  // The dimming, through a missed dig.
  await deal()
  await ask("fernpatienceTest.stuck()")
  await wait(500)
  for (const outcome of ["declined", "incorrect"]) {
    await next(outcome)
    await ask(RECORD)
    await press(".stuck-card .offer")
    await wait(outcome === "declined" ? 700 : 2600)
    const shots = await ask<Shot[]>("globalThis.steady")
    await ask("(globalThis.steady = null)")
    const least = Math.min(...shots.map((s) => s.dim))
    const full = Math.max(...shots.map((s) => s.dim))
    say(shots.length > 5 && least > full * 0.95, `a dig ${outcome}: the dimming holds (${least.toFixed(2)} of ${full.toFixed(2)} at the least, ${shots.length} frames)`)
  }

  // The find on the card, through a basket declined and one that cannot be asked.
  await press(".stuck-card .new-deal")
  for (let i = 0; i < 2; i++) {
    await ask("(fernpatienceTest.pace = 0.02, fernpatienceTest.pilot = 'solver')")
    await game().waitForSelector(".won-card", { timeout: 120_000 })
    await ask("(fernpatienceTest.pilot = null)")
    await wait(900)
    if (i === 0) await press(".won-card .next")
  }
  for (const outcome of ["declined", "unavailable"]) {
    await next(outcome)
    await ask(RECORD)
    await press(".won-card .offer")
    await wait(900)
    const shots = await ask<Shot[]>("globalThis.steady")
    await ask("(globalThis.steady = null)")
    const arts = new Set(shots.map((s) => s.art))
    say(shots.length > 5 && arts.size === 1, `a basket ${outcome}: the find stands still (${arts.size} poses in ${shots.length} frames)`)
  }

  const cdp = await page.context().newCDPSession(page)
  const finger = (type: string, p?: Point) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] })
  const tap = async (p: Point) => {
    await finger("touchStart", p)
    await finger("touchEnd")
  }
  const ready = async () => {
    for (let i = 0; i < 400; i++) {
      const a = await ask<Aim>("fernpatienceTest.aim()")
      if (a) return a
      await wait(25)
    }
    throw new Error("no move to aim at")
  }
  /** The next move by the solver that is a card, turning the stock until there is one. */
  const card = async () => {
    let a = await ready()
    while (a.move < 0) {
      await tap(a.from)
      await wait(300)
      a = await ready()
    }
    return a
  }

  // Undo and draw with a card in hand.
  for (const key of ["z", "d"]) {
    let strayed = 0
    let stillHeld = 0
    await deal()
    await tap((await card()).from)
    await wait(300)
    for (let i = 0; i < 10; i++) {
      const a = await card()
      await page.mouse.move(a.from.x, a.from.y)
      await page.mouse.down()
      await page.mouse.move(a.from.x + 25, a.from.y + 25, { steps: 3 })
      await page.keyboard.press(key)
      const mid = await seen()
      if (mid?.holding) stillHeld++
      await page.mouse.move(a.to.x, a.to.y, { steps: 4 })
      await page.mouse.up()
      const end = await seen()
      if (end?.moves !== mid?.moves) strayed++
      await wait(300)
      const b = await ready()
      await finger("touchStart", b.from)
      if (b.move >= 0) await finger("touchMove", b.to)
      await finger("touchEnd")
      await wait(300)
    }
    say(strayed === 0 && stillHeld === 0, `${key.toUpperCase()} with a card in hand lets go of it (still held ${stillHeld}, another move made ${strayed}, of 10)`)
  }

  // Double taps, quick and slow; and two taps meant as two.
  for (const gap of [120, 250, 320, 345]) {
    let extra = 0
    const gaps: number[] = []
    await deal()
    for (let i = 0; i < 12; i++) {
      const a = await card()
      const n = (await seen())?.moves ?? 0
      await ask(`(globalThis.second = 0, addEventListener("pointerdown", (e) => (globalThis.second = e.timeStamp), { capture: true }))`)
      await tap(a.from)
      const first = await ask<number>("globalThis.second")
      await wait(Math.max(0, gap - 15))
      await tap(a.from)
      const real = (await ask<number>("globalThis.second")) - first
      // This machine may be slower than the hand it plays.
      if (real < 410) gaps.push(real)
      if (((await seen())?.moves ?? 0) - n > 1 && real < 410) extra++
      await wait(500)
    }
    say(extra === 0 && gaps.length > 0, `a double tap about ${gap} ms apart is one move (${extra} of ${gaps.length} made another; ${Math.round(Math.min(...gaps))} to ${Math.round(Math.max(...gaps))} ms)`)
  }

  // The menu.
  await deal()
  for (let i = 0; i < 4; i++) {
    const a = await ready()
    await finger("touchStart", a.from)
    if (a.move >= 0) await finger("touchMove", a.to)
    await finger("touchEnd")
    await wait(200)
  }
  const kept = await seen()
  await press("button[aria-label=Menu]")
  await wait(300)
  await press(".menu-card .primary")
  await wait(300)
  const on = await seen()
  say(on?.seed === kept?.seed && on?.moves === kept?.moves, "the menu's main button goes on with the deal")
  for (const [what, button] of [["a new deal", ".menu-card .new-deal"], ["starting again", ".menu-card .start-again"]] as const) {
    const was = await seen()
    if (await ask<boolean>("document.querySelector('.sheet').hidden")) await press("button[aria-label=Menu]")
    await wait(300)
    if (!(await ask<boolean>(`document.querySelector("${button}") !== null`))) {
      say(false, `${what}: no such button`)
      continue
    }
    await press(button)
    await wait(1500)
    const fresh = await seen()
    const open = await ask<boolean>("!document.querySelector('button[aria-label=Undo]').disabled")
    if (open) await press("button[aria-label=Undo]")
    await wait(500)
    const back = await seen()
    say(fresh?.moves === 0 && open && back?.seed === was?.seed && back?.moves === was?.moves && back?.home === was?.home, `${what} can be taken back (${was?.moves} moves, then ${fresh?.moves}, then ${back?.moves})`)
  }
} finally {
  await browser.close()
  await host.close()
}
console.log(failed === 0 ? "steady: nothing moved that should not." : `steady: ${failed} failed.`)
if (failed > 0) process.exit(1)
