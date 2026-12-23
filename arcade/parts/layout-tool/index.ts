// Every screen fits every frame, and every button does what it says: the
// scaffold of a game's `tools/layout.ts` and `tools/play.ts`. The built game
// is mounted in the development host, as AMP mounts it, in the check's
// Chromium; the game's script walks its screens and calls `sweep` on each.
//
//     await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "balance=700" }, async (w) => {
//       await w.see(".screen.home .play")
//       await w.sweep("title, first")
//       await w.tap(".screen.home .play")
//       ...
//     })
//
// At each size a sweep asks (./measure.ts): is every control inside the
// frame, the safe area and whatever clips it, at least 44 px each way, and
// clear of the others; is every word inside the frame and its button, with
// nothing over it; is what is drawn to be touched clear too. A screenshot of
// each goes to .check/<name>/. Exits 1 if anything fails, or if the game
// throws or logs an error.
//
// Flags: --wide  everything in a wide font: a Linux runner's fonts are wider
//                than a Mac's.
//
// The game gives the script its ways in on `globalThis.arcadeTest`: `relayout()`
// (size everything again), `touch()` (what is drawn to be touched), and
// whatever else its own script calls (`w.test`).

import { spawnSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../devhost/src/server.ts"
import { SETTLE_MS } from "../input/index.ts"
import { type Insets, measure } from "./measure.ts"

const PLAYWRIGHT = fileURLToPath(new URL("../../check/node_modules/playwright/index.mjs", import.meta.url))
const MIN_TARGET = 44
const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

export type Size = { readonly w: number; readonly h: number; readonly inset: Insets }
/** The game's frame, with the insets that device gives: phones on their side and upright, small and large, tablets, laptops. */
export const SIZES: readonly Size[] = [
  { w: 832, h: 384, inset: { top: 0, right: 47, bottom: 21, left: 47 } },
  { w: 667, h: 331, inset: none },
  { w: 568, h: 276, inset: none },
  { w: 390, h: 844, inset: { top: 47, right: 0, bottom: 34, left: 0 } },
  { w: 320, h: 568, inset: { top: 20, right: 0, bottom: 0, left: 0 } },
  { w: 768, h: 1024, inset: { top: 24, right: 0, bottom: 20, left: 0 } },
  { w: 1024, h: 768, inset: { top: 24, right: 0, bottom: 20, left: 0 } },
  { w: 1280, h: 800, inset: none },
  { w: 1366, h: 768, inset: none },
  { w: 1440, h: 900, inset: none },
]

type Frame = {
  evaluate<T, A>(fn: string | ((arg: A) => T), arg?: A): Promise<T>
  waitForSelector(selector: string, options?: { timeout?: number }): Promise<unknown>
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
  evaluate<T>(fn: string): Promise<T>
  waitForFunction(fn: string, arg?: unknown, options?: { timeout?: number }): Promise<unknown>
  keyboard: { press(key: string): Promise<void> }
  on(event: "pageerror", listener: (error: Error) => void): void
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void
}
type Browser = { newContext(options: { viewport: { width: number; height: number } }): Promise<{ newPage(): Promise<Page> }>; close(): Promise<void> }

export type WalkOptions = {
  /** The game's directory. */
  readonly dir: URL
  /** For its lines and its screenshots: "layout". */
  readonly name: string
  /** The development host's dials: "remaining=3000&balance=700". */
  readonly query?: string
  readonly sizes?: readonly Size[]
  /** The frame while the script walks between sweeps: the first size if left out. */
  readonly at?: Size
  readonly marks?: string
  readonly loose?: string
}

export type Walk = {
  /** Measure the screen as it is now, at every size. */
  sweep(screen: string): Promise<void>
  /** One thing the game should do. */
  check(what: string, ok: boolean, more?: string): void
  tap(selector: string): Promise<void>
  /** Wait for it: `seconds`, 10 if left out. */
  see(selector: string, seconds?: number): Promise<void>
  rest(ms: number): Promise<void>
  key(name: string): Promise<void>
  /** In the game: an expression, its value returned. */
  read<T>(expression: string): Promise<T>
  has(selector: string): Promise<boolean>
  text(selector: string): Promise<string>
  /** In the game: statements, with `T` the game's `arcadeTest`. */
  test(code: string): Promise<void>
  /** A call on the development host: "pause()", "set({ next: 'correct' })". */
  host(call: string): Promise<void>
  /** Come back as a child with this save. */
  seed(save: unknown): Promise<void>
  /** The page goes away and comes back, with the save it kept. */
  reload(): Promise<void>
}

export async function walkGame(options: WalkOptions, script: (walk: Walk) => Promise<void>): Promise<void> {
  const dir = fileURLToPath(options.dir)
  const { name, sizes = SIZES } = options
  const home = options.at ?? (sizes[0] as Size)
  const built = spawnSync("npm", ["run", "build"], { cwd: dir, encoding: "utf8" })
  if (built.status !== 0) throw new Error(`the build failed:\n${built.stdout}\n${built.stderr}`)
  const shots = join(dir, ".check", name)
  mkdirSync(shots, { recursive: true })

  const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(): Promise<Browser> } }
  const host = await startDevhost({ gameDir: dir, port: 0 })
  const browser = await chromium.launch()
  const failures: string[] = []
  let done = 0
  try {
    const page = await (await browser.newContext({ viewport: { width: home.w, height: home.h } })).newPage()
    page.on("pageerror", (error) => failures.push(`the game threw: ${error.message}`))
    page.on("console", (message) => {
      if (message.type() === "error") failures.push(`logged: ${message.text().slice(0, 200)}`)
    })
    const game = () => {
      const frame = page.frames().find((f) => f !== page.mainFrame())
      if (!frame) throw new Error("no game frame")
      return frame
    }
    const place = async (size: Size, settle: number) => {
      await page.setViewportSize({ width: size.w, height: size.h })
      await page.waitForTimeout(120)
      await game().evaluate((inset: Insets) => {
        const g = globalThis as { arcadeInsets?: Insets; arcadeTest?: { relayout?: () => void } }
        g.arcadeInsets = inset
        g.arcadeTest?.relayout?.()
      }, size.inset)
      await page.waitForTimeout(settle)
    }
    const arrive = async () => {
      await page.waitForFunction("window.devhost?.state()?.connected === true", null, { timeout: 30_000 })
      await page.waitForTimeout(900)
      if (process.argv.includes("--wide")) await game().addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" })
      await place(home, 100)
    }
    const walk: Walk = {
      sweep: async (screen) => {
        for (const size of sizes) {
          await place(size, 230)
          const problems = await game().evaluate(measure, { inset: size.inset, minTarget: MIN_TARGET, marks: options.marks ?? "", loose: options.loose ?? "" })
          await page.screenshot({ path: join(shots, `${screen.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${size.w}x${size.h}.png`) })
          done += 1
          console.log(`  ${problems.length === 0 ? "ok  " : "FAIL"}  ${screen.padEnd(20)} ${size.w}x${size.h}`)
          for (const p of problems) console.log(`          ${p}`)
          if (problems.length > 0) failures.push(`${screen} at ${size.w}x${size.h}: ${problems.length}`)
        }
        await place(home, 100)
      },
      check: (what, ok, more = "") => {
        done += 1
        console.log(`  ${ok ? "ok  " : "FAIL"}  ${what}${ok || !more ? "" : `: ${more}`}`)
        if (!ok) failures.push(what)
      },
      tap: async (selector) => {
        // As a child who has seen the screen: a quicker second tap in one place falls (../input, `Settle`).
        await page.waitForTimeout(SETTLE_MS)
        await game().click(selector, { force: true })
      },
      see: async (selector, seconds = 10) => {
        await game().waitForSelector(selector, { timeout: seconds * 1000 })
      },
      rest: (ms) => page.waitForTimeout(ms),
      key: (key) => page.keyboard.press(key),
      read: (expression) => game().evaluate(expression),
      has: (selector) => game().evaluate(`!!document.querySelector(${JSON.stringify(selector)})`),
      text: (selector) => game().evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ""`),
      test: (code) => game().evaluate(`void (() => { const T = globalThis.arcadeTest; ${code} })()`),
      host: (call) => page.evaluate(`void window.devhost.${call}`),
      seed: async (save) => {
        await page.evaluate(`void window.devhost.seedSave(${JSON.stringify(save)})`)
        await page.waitForTimeout(400)
        await arrive()
      },
      reload: async () => {
        await page.evaluate("void window.devhost.reload()")
        await page.waitForTimeout(400)
        await arrive()
      },
    }
    // The whole frame is the game's, as on the player's page.
    await page.goto(`${host.url}?layout=frame&viewport=fill${options.query ? `&${options.query}` : ""}`)
    await arrive()
    await script(walk)
  } catch (error) {
    failures.push(`stopped: ${error instanceof Error ? error.message : String(error)}`)
    console.error(`[${name}] stopped`, error)
  } finally {
    await browser.close()
    await host.close()
  }
  console.log(failures.length === 0 ? `${name}: ${done} looked at, all as it should be.` : `${name}: ${failures.length} wrong, of ${done} looked at.`)
  for (const f of failures) console.log(`  ${f}`)
  if (failures.length > 0) process.exitCode = 1
}
