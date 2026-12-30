#!/usr/bin/env node
// A real hand on the built game: whole deals played by dragging every card
// with a finger and with a mouse, at a small phone, a phone on its side and a
// laptop. Each drag must make exactly the move it was aimed at, in the frame
// it was let go. Then the things hands do: taps in a burst, a double tap, a
// flick, a drop in the wrong place, a pause with a card in hand, a reload and
// time running out mid-deal.
//
//     node tools/hand.ts          (after npm run build)
//
// Prints one line per thing tried; exits 1 if any fails.

import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import pools from "../src/core/deals.json" with { type: "json" }

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")

type Point = { x: number; y: number }
type Seen = { home: number; moves: number; last: number | null; seed: number; won: boolean; screen: string; line: number | null; stuck: boolean; thinking: boolean; holding: boolean } | null
type Frame = { evaluate<T>(fn: string): Promise<T>; waitForSelector(s: string, o?: { timeout?: number }): Promise<unknown>; click(s: string): Promise<void> }
type Cdp = { send(method: string, params: unknown): Promise<unknown> }
type Page = {
  goto(url: string): Promise<unknown>
  frames(): Frame[]
  mainFrame(): Frame
  evaluate<T>(fn: string): Promise<T>
  waitForTimeout(ms: number): Promise<void>
  mouse: { move(x: number, y: number, o?: { steps?: number }): Promise<void>; down(): Promise<void>; up(): Promise<void> }
  screenshot(o: { path: string }): Promise<unknown>
  context(): { newCDPSession(p: Page): Promise<Cdp>; close(): Promise<void> }
  on(event: "pageerror", f: (e: Error) => void): void
  on(event: "console", f: (m: { type(): string; text(): string }) => void): void
}
type Browser = { newContext(o: unknown): Promise<{ newPage(): Promise<Page> }>; close(): Promise<void> }

const failures: string[] = []
const say = (ok: boolean, what: string) => {
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${what}`)
  if (!ok) failures.push(what)
}

const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(): Promise<Browser> } }
const host = await startDevhost({ gameDir: HERE, port: 0 })
const browser = await chromium.launch()

async function open(w: number, h: number, touch: boolean, query = "") {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, deviceScaleFactor: 2 })).newPage()
  page.on("pageerror", (e) => say(false, `the game threw: ${e.message}`))
  page.on("console", (m) => {
    if (m.type() === "error") say(false, `logged: ${m.text().slice(0, 160)}`)
  })
  // A crowded machine can stall a page as it loads: say so and load it again, never wait for good.
  for (let go = 1; ; go++) {
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=1800${query}`)
    if (await page.evaluate<boolean>("Promise.race([window.devhost.connected().then(() => true), new Promise((r) => setTimeout(() => r(false), 30000))])")) break
    if (go === 3) throw new Error(`the game did not connect at ${w}x${h}`)
    console.log(`        ${w}x${h}: not connected after 30 s, loading again`)
  }
  const game = () => page.frames().find((f) => f !== page.mainFrame()) as Frame
  await game().waitForSelector(".play")
  /** A new screen takes no press for a moment: a hand that means it waits that long. */
  const press = async (selector: string) => {
    for (let i = 0; i < 100 && !(await game().evaluate<boolean>("fernpatienceTest.settled()")); i++) await page.waitForTimeout(20)
    await game().click(selector)
  }
  const cdp = await page.context().newCDPSession(page)
  const finger = (type: string, p?: Point) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] })
  const down = (p: Point) => (touch ? finger("touchStart", p) : page.mouse.move(p.x, p.y).then(() => page.mouse.down()))
  const to = (p: Point) => (touch ? finger("touchMove", p) : page.mouse.move(p.x, p.y))
  const up = () => (touch ? finger("touchEnd") : page.mouse.up())
  const seen = () => game().evaluate<Seen>("fernpatienceTest.game()")
  const aim = () => game().evaluate<{ from: Point; to: Point; move: number } | null>("fernpatienceTest.aim()")
  const ready = async () => {
    for (let i = 0; i < 400; i++) {
      const a = await aim()
      if (a) return a
      await page.waitForTimeout(25)
    }
    throw new Error("no move to aim at")
  }
  /** A deal put on the table, and the moment a new screen takes no press gone by. */
  const deal = async (variant: string, seed: number) => {
    await game().evaluate(`fernpatienceTest.deal({ variant: "${variant}", mood: "gentle", seed: ${seed} })`)
    for (let i = 0; i < 100 && !(await game().evaluate<boolean>("fernpatienceTest.settled()")); i++) await page.waitForTimeout(20)
  }
  return { page, game, press, down, to, up, seen, ready, deal }
}

type Hand = Awaited<ReturnType<typeof open>>

async function drag(h: Hand, a: { from: Point; to: Point }, steps: number): Promise<void> {
  await h.down(a.from)
  for (let i = 1; i <= steps; i++) await h.to({ x: a.from.x + ((a.to.x - a.from.x) * i) / steps, y: a.from.y + ((a.to.y - a.from.y) * i) / steps })
  await h.up()
}

try {
  for (const [w, h, touch, variant, seed] of [
    [320, 568, true, "classic", 116],
    [832, 384, true, "burrows", pools.burrows.gentle[0] as number],
    [1440, 900, false, "classic", 136],
  ] as const) {
    const hand = await open(w, h, touch)
    await hand.deal(variant, seed)
    let missed = 0
    let made = 0
    // Straight into play: the deal is still landing when the first card is taken.
    for (let i = 0; i < 260; i++) {
      const before = await hand.seen()
      if (!before || before.won || before.screen !== "play") break
      if (await hand.game().evaluate<boolean>("document.querySelector('.finish:not([hidden])') !== null")) break
      const a = await hand.ready()
      if (a.move < 0) {
        await hand.down(a.from)
        await hand.up()
      } else await drag(hand, a, 4)
      const after = await hand.seen()
      if (after && after.moves === before.moves + 1 && after.last === a.move) made++
      else {
        missed++
        console.log(`        move ${a.move} from ${Math.round(a.from.x)},${Math.round(a.from.y)} to ${Math.round(a.to.x)},${Math.round(a.to.y)}: made ${after?.last}, ${after?.moves} moves`)
        if (missed > 5) break
      }
    }
    const end = await hand.seen()
    say(missed === 0 && made > 20, `${w}x${h} ${touch ? "finger" : "mouse"}, ${variant}: ${made} moves by hand, ${missed} missed, ${end?.home} cards home`)
    if (await hand.game().evaluate<boolean>("document.querySelector('.finish:not([hidden])') !== null")) {
      await hand.press(".finish")
      await hand.game().waitForSelector(".won-card", { timeout: 40_000 })
      say(true, `${w}x${h}: the finish brings the rest home and the card comes`)
    }
    await hand.page.context().close()
  }

  // A careless hand: takes a card anywhere on it and lets go anywhere over its place, a third of a card off, high or low.
  {
    const hand = await open(320, 568, true)
    await hand.deal("classic", pools.classic.gentle[2] as number)
    const width = await hand.game().evaluate<number>("fernpatienceTest.spots()[0].w")
    let made = 0
    let missed = 0
    let roll = 7
    const off = (reach: number) => {
      roll = (roll * 16807) % 2147483647
      return ((roll / 2147483647) * 2 - 1) * reach
    }
    for (let i = 0; i < 260 && missed < 6; i++) {
      const before = await hand.seen()
      if (!before || before.won || before.screen !== "play") break
      if (await hand.game().evaluate<boolean>("document.querySelector('.finish:not([hidden])') !== null")) break
      const a = await hand.ready()
      if (a.move < 0) {
        await hand.down({ x: a.from.x + off(width * 0.4), y: a.from.y + off(width * 0.4) })
        await hand.up()
      } else await drag(hand, { from: { x: a.from.x + off(width * 0.35), y: a.from.y + off(6) }, to: { x: a.to.x + off(width * 0.35), y: a.to.y + off(width * 0.35) } }, 3 + (i % 6))
      const after = await hand.seen()
      if (after && after.moves === before.moves + 1 && after.last === a.move) made++
      else {
        missed++
        console.log(`        careless move ${a.move}: made ${after?.last}, ${after?.moves} moves (${before.moves} before)`)
      }
    }
    say(missed === 0 && made > 20, `320x568 careless finger: ${made} moves by hand, ${missed} missed`)
    await hand.page.context().close()
  }

  // The things hands do.
  const hand = await open(390, 844, true)
  await hand.deal("classic", 116)
  const stock = await hand.game().evaluate<Point>("(() => { const s = fernpatienceTest.spots()[7]; return { x: s.x + s.w / 2, y: s.y + s.h / 2 } })()")
  for (let i = 0; i < 10; i++) {
    await hand.down(stock)
    await hand.up()
  }
  say((await hand.seen())?.moves === 10, "ten taps on the stock as fast as they come make ten turns")
  for (let i = 0; i < 10; i++) await hand.press("button[aria-label=Undo]")
  say((await hand.seen())?.moves === 0, "ten undos take them back")

  let a = await hand.ready()
  while (a.move < 0) {
    await hand.down(a.from)
    await hand.up()
    a = await hand.ready()
  }
  let n = (await hand.seen())?.moves ?? 0
  await hand.down(a.from)
  await hand.to({ x: a.from.x + 30, y: a.from.y + 20 })
  await hand.to({ x: 195, y: 790 })
  await hand.up()
  let s = await hand.seen()
  say(s?.moves === n && s.holding === false, "a card let go over nothing glides back")

  await hand.down(a.from)
  await hand.to({ x: a.from.x + 30, y: a.from.y + 20 })
  await hand.page.evaluate("window.devhost.pause()")
  await hand.page.waitForTimeout(120)
  s = await hand.seen()
  say(s?.holding === false && s.moves === n, "a pause with a card in hand lets go of it")
  await hand.up()
  await hand.page.evaluate("window.devhost.resume()")
  await hand.page.waitForTimeout(120)

  a = await hand.ready()
  await hand.down(a.from)
  // A flick: a quarter of the way, fast, and let go.
  const part = { x: a.from.x + (a.to.x - a.from.x) * 0.55, y: a.from.y + (a.to.y - a.from.y) * 0.55 }
  await hand.to({ x: a.from.x + (a.to.x - a.from.x) * 0.2, y: a.from.y + (a.to.y - a.from.y) * 0.2 })
  await hand.to(part)
  await hand.up()
  s = await hand.seen()
  console.log(`        a flick made ${s?.moves === n + 1 ? "its move" : "no move"} (either is fair: how fast this machine sends a touch decides)`)
  n = s?.moves ?? 0

  a = await hand.ready()
  while (a.move < 0) {
    await hand.down(a.from)
    await hand.up()
    a = await hand.ready()
  }
  n = (await hand.seen())?.moves ?? 0
  await hand.down(a.from)
  await hand.up()
  await hand.down(a.from)
  await hand.up()
  s = await hand.seen()
  say((s?.moves ?? 0) - n === 1, "a double tap is one move, never the card underneath")

  const before = await hand.seen()
  await hand.page.waitForTimeout(400)
  await hand.page.evaluate("window.devhost.reload()")
  await hand.page.waitForTimeout(400)
  await hand.page.evaluate("window.devhost.connected()")
  await hand.game().waitForSelector(".play")
  await hand.page.waitForTimeout(400)
  await hand.press(".play")
  s = await hand.seen()
  say(s?.moves === before?.moves && s?.seed === before?.seed && s?.home === before?.home, "a reload brings the same deal back, move for move")

  await hand.page.evaluate("window.devhost.timeUp()")
  await hand.game().waitForSelector(".end-card")
  await hand.page.evaluate("window.devhost.reload()")
  await hand.page.waitForTimeout(400)
  await hand.page.evaluate("window.devhost.connected()")
  await hand.game().waitForSelector(".play")
  await hand.page.waitForTimeout(400)
  await hand.press(".play")
  say((await hand.seen())?.moves === before?.moves, "time running out keeps the deal for the next visit")
} finally {
  await browser.close()
  await host.close()
}
console.log(failures.length === 0 ? "hand: every move landed." : `hand: ${failures.length} failed.`)
if (failures.length > 0) process.exit(1)
