#!/usr/bin/env node
// A picture of every screen, at the sizes and in the schemes asked for, for a
// person to look at. No judging: tools/layout.ts does that.
//
//     node tools/tour.ts [out] [WxH[:dark],...] [stop,stop,...]     (after npm run build)

import { mkdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { twentieth } from "../src/career.ts"
import type { SaveData } from "../src/save.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")
const out = resolve(HERE, ".check", process.argv[2] ?? "tour")
const sizes = (process.argv[3] ?? "390x844").split(",").map((s) => {
  const [wh, scheme] = s.split(":")
  const [w, h] = (wh as string).split("x").map(Number) as [number, number]
  return { w, h, dark: scheme === "dark" }
})
const only = process.argv[4]?.split(",") ?? null

const { chromium } = await import(PLAYWRIGHT)
mkdirSync(out, { recursive: true })
const host = await startDevhost({ gameDir: HERE, port: 0 })
const browser = await chromium.launch()
try {
  for (const { w, h, dark } of sizes) {
    const phone = Math.min(w, h) < 500
    const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1 })).newPage()
    page.on("pageerror", (e: Error) => console.log(`threw: ${e.message}`))
    page.on("console", (m: { type(): string; text(): string }) => {
      if (m.type() === "error") console.log(`logged: ${m.text().slice(0, 300)}`)
    })
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900&scheme=${dark ? "dark" : "light"}`)
    const connected = () => page.waitForFunction(() => (window as never as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 30_000 })
    await connected()
    const game = () => page.frames().find((f: unknown) => f !== page.mainFrame())
    const hostDo = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`))
    const tag = `${w}x${h}${dark ? "-dark" : ""}`
    const shot = async (name: string, wait = 500) => {
      await page.waitForTimeout(wait)
      await page.screenshot({ path: join(out, `${tag}-${name}.png`) })
    }
    const run = (f: (arg: never) => unknown, arg?: unknown) => game().evaluate(f, arg)
    const click = async (s: string) => {
      await page.waitForTimeout(500)
      await game().click(s, { force: true })
    }
    const want = (n: string) => only === null || only.includes(n)
    const seed = async (save: SaveData) => {
      await hostDo(`seedSave(${JSON.stringify(save)})`)
      await page.waitForTimeout(400)
      await connected()
      await game().waitForSelector(".home .play")
    }
    // Asked from here: the game's policy forbids the page to evaluate a string.
    const until = async (js: string, ms = 60_000) => {
      const end = Date.now() + ms
      while (!(await game().evaluate(js))) {
        if (Date.now() > end) throw new Error(`waited too long for ${js}`)
        await page.waitForTimeout(30)
      }
    }

    await game().waitForSelector(".home .play")
    if (want("home")) await shot("01-home", 900)
    if (want("first")) {
      await click(".play")
      await shot("02-first", 1700)
    }
    await seed(twentieth())
    if (want("home20")) await shot("03-home20", 700)
    if (want("rivals")) {
      await click(".tile.rivals")
      await shot("04-rivals")
      await click(".tab >> nth=5")
      await shot("05-rivals-locked", 300)
      await click(".tool.gear")
      await shot("06-rules", 300)
      await page.keyboard.press("Escape")
      await page.keyboard.press("Escape")
    }
    if (want("puzzles")) {
      await click(".tile.puzzles")
      await shot("07-puzzles")
      await click(".puzzle >> nth=4")
      await shot("08-puzzle", 900)
      await click(".hint-btn")
      await shot("09-puzzle-hint", 900)
      await click(".menu-btn")
      await click(".sheet .secondary >> nth=-1")
    }
    if (want("feats")) {
      await click(".tile.feats")
      await shot("10-feats")
      await page.keyboard.press("Escape")
    }
    if (want("looks")) {
      await click(".tile.looks")
      await shot("11-looks-frogs")
      await click(".look >> nth=10")
      await shot("12-looks-far", 250)
      await click(".tab >> nth=1")
      await shot("13-looks-ponds", 350)
      await click(".tab >> nth=2")
      await shot("14-looks-crowns", 350)
      await page.keyboard.press("Escape")
    }
    if (want("play")) {
      await run(() => (globalThis as never as { hopcrownTest: { play(k: string, b: string): void } }).hopcrownTest.play("classic", "mossback"))
      await shot("15-play", 1100)
      // A board with a long hop waiting, a crown on each side and frogs on both logs.
      await run(() => (globalThis as never as { hopcrownTest: { set(p: string, k: string, b: string): void } }).hopcrownTest.set("rr..r..rr...R.r......r.mm..mmMmm", "classic", "tumble"))
      await page.waitForTimeout(1000)
      await shot("16-mid", 10)
      const at = await run(() => {
        const t = (globalThis as never as { hopcrownTest: { moves(): { from: number }[]; pad(i: number): { x: number; y: number } } }).hopcrownTest
        return t.pad((t.moves()[0] as { from: number }).from)
      })
      await page.mouse.click(at.x, at.y)
      await shot("17-picked", 250)
      await run(() => {
        const t = (globalThis as never as { hopcrownTest: { pilot: string } }).hopcrownTest
        t.pilot = "careful"
      })
      await until("hopcrownTest.state().busy")
      await run(() => {
        ;(globalThis as never as { hopcrownTest: { pilot: null } }).hopcrownTest.pilot = null
      })
      for (let i = 0; i < 4; i++) await shot(`18-hop${i}`, 120)
      await click(".menu-btn")
      await shot("19-menu", 300)
      await page.keyboard.press("Escape")
    }
    if (want("won")) {
      await run(() => {
        const t = (globalThis as never as { hopcrownTest: { set(p: string, k: string, b: string): void; pilot: string } }).hopcrownTest
        t.set(".......r...m.....mm.mMm.........", "classic", "nibble")
        t.pilot = "careful"
      })
      await until("hopcrownTest.state().ending", 90_000)
      await shot("20-song", 700)
      await game().waitForSelector(".result .card", { timeout: 90_000 })
      await shot("21-won", 1000)
      await run(() => {
        const t = (globalThis as never as { hopcrownTest: { set(p: string, k: string, b: string): void; pilot: string } }).hopcrownTest
        t.set("rrrrrRrr................m.......", "classic", "zizz")
        t.pilot = "lose"
      })
      await game().waitForSelector(".result .card", { timeout: 90_000 })
      await shot("22-lost", 900)
      await run(() => {
        ;(globalThis as never as { hopcrownTest: { pilot: null } }).hopcrownTest.pilot = null
      })
    }
    if (want("up")) {
      await run(() => {
        const t = (globalThis as never as { hopcrownTest: { run(s: number, b: number): void } }).hopcrownTest
        t.run(3, 6)
      })
      await shot("23-bend", 900)
      await run(() => {
        const t = (globalThis as never as { hopcrownTest: { pilot: string; quick: boolean } }).hopcrownTest
        t.pilot = "lose"
        t.quick = true
      })
      await game().waitForSelector(".result .card", { timeout: 90_000 })
      await shot("24-bend-lost", 900)
      await run(() => {
        const t = (globalThis as never as { hopcrownTest: { pilot: null; quick: boolean } }).hopcrownTest
        t.pilot = null
        t.quick = false
      })
      await hostDo(`set({ next: "correct" })`)
      const offer = await game().$(".card .offer")
      if (offer) {
        await click(".card .offer")
        await shot("25-moment", 500)
        await page.waitForTimeout(1500)
        await shot("26-again", 400)
      }
    }
    if (want("end")) {
      await hostDo("timeUp()")
      await shot("27-end", 600)
    }
    await page.close()
    console.log(tag)
  }
} finally {
  await browser.close()
  await host.close()
}
