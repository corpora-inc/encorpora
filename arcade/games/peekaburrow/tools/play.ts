#!/usr/bin/env node
// What a child does between the hills, in the real frame: every way out of
// the menu, games left and come back to, and the cards.
//
//     node tools/play.ts            (builds first)
//
// tools/layout.ts asks whether each screen fits; this asks whether each does
// what it says. Prints each check, and exits 1 if anything fails.

import { spawnSync } from "node:child_process"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { emptySave } from "../src/save.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")

type Frame = {
  evaluate<T>(fn: string): Promise<T>
  waitForSelector(selector: string, options?: { timeout?: number }): Promise<unknown>
  click(selector: string, options?: { force?: boolean }): Promise<void>
}
type Page = {
  goto(url: string): Promise<unknown>
  frames(): Frame[]
  mainFrame(): Frame
  waitForTimeout(ms: number): Promise<void>
  evaluate<T>(fn: string): Promise<T>
  waitForFunction(fn: string, arg?: unknown, options?: { timeout?: number }): Promise<unknown>
  on(event: "pageerror", listener: (error: Error) => void): void
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void
}
type Browser = { newContext(options: { viewport: { width: number; height: number } }): Promise<{ newPage(): Promise<Page> }>; close(): Promise<void> }

async function main(): Promise<void> {
  const built = spawnSync("npm", ["run", "build"], { cwd: HERE, encoding: "utf8" })
  if (built.status !== 0) throw new Error(`the build failed:\n${built.stdout}\n${built.stderr}`)
  const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(): Promise<Browser> } }
  const host = await startDevhost({ gameDir: HERE, port: 0 })
  const browser = await chromium.launch()
  let failed = 0
  const check = (name: string, ok: boolean, more = "") => {
    if (!ok) failed += 1
    console.log(`  ${ok ? "ok  " : "FAIL"}  ${name}${ok || !more ? "" : `: ${more}`}`)
  }
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
    page.on("pageerror", (error) => check("no error", false, error.message))
    page.on("console", (message) => {
      if (message.type() === "error") check("nothing logged", false, message.text().slice(0, 200))
    })
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=3000&balance=700`)
    const connected = async () => {
      await page.waitForFunction("window.devhost?.state()?.connected === true", null, { timeout: 20_000 })
      await page.waitForTimeout(700)
    }
    const game = () => page.frames().find((f) => f !== page.mainFrame()) as Frame
    const T = (code: string) => game().evaluate<unknown>(`void (() => { const T = window.peekaburrowTest; ${code} })()`)
    const has = (selector: string) => game().evaluate<boolean>(`!!document.querySelector(${JSON.stringify(selector)})`)
    const text = (selector: string) => game().evaluate<string>(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ""`)
    const done = () => game().evaluate<string>("JSON.stringify(window.peekaburrowTest.peek()?.done ?? null)")
    const found = () => game().evaluate<number>("(window.peekaburrowTest.peek()?.done ?? []).filter(Boolean).length / 2")
    const click = (selector: string) => game().click(selector, { force: true })
    const seed = async () => {
      const s = emptySave()
      s.day.fill(2, 0, 20)
      s.friends = { dabble: { w: 2, l: 0, y: 1 } }
      s.seen = 3
      await page.evaluate(`window.devhost.seedSave(${JSON.stringify(s)})`)
      await page.waitForTimeout(300)
      await connected()
    }
    /** Play until `pairs` are found, then stop. */
    const some = async (pairs: number) => {
      await T("T.pilot = 'perfect'; T.pace = 0.05")
      for (let i = 0; i < 400 && (await found()) < pairs; i++) await page.waitForTimeout(30)
      await T("T.pilot = null")
      await page.waitForTimeout(1200)
    }
    const menu = async (nth: number) => {
      await click(".menu-btn")
      await game().waitForSelector(".sheet:not([hidden]) .menu")
      await click(`.menu button >> nth=${nth}`)
      await page.waitForTimeout(300)
    }

    await connected()
    await seed()
    for (const [name, go, screen] of [["a hill", "T.hill(5)", ".screen.hills"], ["a match", "T.friend('dabble', 'small')", ".screen.friends"], ["a walk", "T.walk()", ".screen.home"]] as const) {
      await T(go)
      await page.waitForTimeout(500)
      await menu(2)
      check(`the menu closes on the way out of ${name}`, (await has(screen)) && !(await has(".sheet:not([hidden])")))
    }
    await T("T.hill(5)")
    await page.waitForTimeout(500)
    await menu(1)
    check("starting again closes the menu, and a hill is there", !(await has(".sheet:not([hidden])")) && (await has(".hud:not([hidden])")))

    // A hill left half done, another played, the page gone and back.
    await seed()
    await T("T.hill(7)")
    await some(3)
    const half = await done()
    await menu(2)
    await T("T.hill(3)")
    await some(1)
    await menu(2)
    await click(".close-x")
    await T("T.walk()")
    await some(4)
    // Some have just finished a hill of the walk, some are half way: both must hold.
    const walked = Number.parseInt(await text(".hud-left"), 10)
    await T("T.hill(2)")
    await page.waitForTimeout(600)
    await page.evaluate("window.devhost.reload()")
    await page.waitForTimeout(300)
    await connected()
    check("the walk's reach is kept as its best", (await text(".tile.walk")).includes(String(walked)), await text(".tile.walk"))
    await click(".tile.walk")
    await page.waitForTimeout(700)
    check("the walk is there to go on with", walked > 0 && (await text(".hud-left")).startsWith(`${walked} `), await text(".hud-left"))
    await menu(2)
    await click(".tile.hills")
    await game().waitForSelector(".hill-door")
    await click(".tab >> nth=0")
    check("a half-done hill is marked on its door", await has(".hill-door:nth-child(7) .half"))
    await click(".hill-door >> nth=6")
    await page.waitForTimeout(700)
    check("the half-done hill is there to go on with", (await done()) === half, await done())

    // One control for each thing on a card.
    await T("T.friend('dabble', 'small'); T.pilot = 'young'; T.pace = 0.04")
    await game().waitForSelector(".card.match", { timeout: 90_000 })
    await T("T.pilot = null")
    await page.waitForTimeout(900)
    check("a match's card offers a rematch once", (await game().evaluate<number>("document.querySelectorAll('.card-actions button').length")) === 2)

    // A parcel declined: the card is still there, untouched.
    await page.evaluate("window.devhost.set({ next: 'declined' })")
    for (let i = 0; i < 5; i++) {
      await T("T.hill(1); T.pilot = 'perfect'; T.pace = 0.04")
      await page.waitForTimeout(300)
      await game().waitForSelector(".card.hill", { timeout: 60_000 })
      if (await has(".card .offer")) break
    }
    await T("T.pilot = null")
    await page.waitForTimeout(1200)
    await game().evaluate("void (document.querySelector('.card.hill').dataset.same = 'yes')")
    await click(".card .offer")
    await page.waitForTimeout(1200)
    check("a declined parcel leaves the card as it was", (await has(".card.hill[data-same=yes]")) && (await has(".card .offer")))
  } finally {
    await browser.close()
    await host.close()
  }
  console.log(failed === 0 ? "play: all as it should be." : `play: ${failed} failed.`)
  if (failed > 0) process.exit(1)
}

main().catch((error: unknown) => {
  console.error("[play] failed", error)
  process.exit(1)
})
