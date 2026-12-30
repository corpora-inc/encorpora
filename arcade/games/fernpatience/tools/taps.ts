#!/usr/bin/env node
// One tap does one thing. In the built game, with a real finger: every button
// of every screen is tapped twice, quick and slow, and the second tap must
// find nothing: no spend, no problem, no other screen than the first tap
// opened. Then a save that comes late: whatever is tapped first, what was kept
// is still there. Then time running out with a card in hand.
//
//     node tools/taps.ts          (after npm run build)
//     node tools/taps.ts --quick  only the screens where a second tap could spend, on a phone
//
// Prints one line per thing tried; exits 1 if any fails.

import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")
const SHOTS = join(HERE, ".check", "taps")

type Frame = { evaluate<T>(fn: string): Promise<T>; waitForSelector(s: string, o?: { timeout?: number }): Promise<unknown> }
type Page = {
  goto(url: string): Promise<unknown>
  frames(): Frame[]
  mainFrame(): Frame
  evaluate<T>(fn: string): Promise<T>
  waitForTimeout(ms: number): Promise<void>
  addInitScript(code: string): Promise<void>
  screenshot(o: { path: string }): Promise<unknown>
  mouse: { move(x: number, y: number, o?: { steps?: number }): Promise<void>; down(): Promise<void>; up(): Promise<void>; click(x: number, y: number): Promise<void> }
  touchscreen: { tap(x: number, y: number): Promise<void> }
  close(): Promise<void>
  on(event: "pageerror", f: (e: Error) => void): void
}
type Browser = { newContext(o: unknown): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }>; close(): Promise<void> }

let failed = 0
const say = (ok: boolean, what: string) => {
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${what}`)
  if (!ok) failed++
}

/** What stands on the screen: its name, whether a sheet lies on it, and how the deal stands. */
const WHERE = `(() => {
  const el = document.querySelector(".screen")
  const g = fernpatienceTest.game()
  const sheet = document.querySelector(".sheet")
  return JSON.stringify([el.hidden ? "table" : el.className.split(" ")[1], sheet.hidden ? "" : (sheet.querySelector("h2")?.textContent ?? "sheet"), g ? [g.seed, g.moves] : null, document.querySelector(".segment.on")?.textContent ?? "", document.querySelector(".page h2")?.textContent ?? ""])
})()`

const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(): Promise<Browser> } }
mkdirSync(SHOTS, { recursive: true })
const host = await startDevhost({ gameDir: HERE, port: 0 })
const browser = await chromium.launch()

async function open(w: number, h: number, query: string, before?: string) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true })
  const page = await context.newPage()
  page.on("pageerror", (e) => say(false, `the game threw: ${e.message}`))
  if (before) await page.addInitScript(before)
  // A crowded machine can stall a page as it loads: say so and load it again, never wait for good.
  for (let go = 1; ; go++) {
    await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=1800&balance=3000${query}`)
    if (await page.evaluate<boolean>("Promise.race([window.devhost.connected().then(() => true), new Promise((r) => setTimeout(() => r(false), 15000))])")) break
    if (go === 3) throw new Error(`the game did not connect at ${w}x${h}`)
    console.log(`        ${w}x${h}: not connected after 15 s, loading again`)
  }
  const game = () => page.frames().find((f) => f !== page.mainFrame()) as Frame
  await game().waitForSelector(".play")
  return {
    page,
    ask: <T>(code: string) => game().evaluate<T>(code),
    wait: (ms: number) => page.waitForTimeout(ms),
    until: (s: string) => game().waitForSelector(s, { timeout: 90_000 }),
    asked: () => page.evaluate<number>(`devhost.log().filter((x) => /wallet.spend|problem.ask/.test(JSON.stringify(x.data))).length`),
    close: () => context.close(),
  }
}
type Open = Awaited<ReturnType<typeof open>>

/** How to come to each screen, from the title. */
const WAYS: Readonly<Record<string, (s: Open) => Promise<void>>> = {
  title: async () => {},
  games: (s) => press(s, ".t-games"),
  book: (s) => press(s, ".t-book"),
  looks: (s) => press(s, ".t-style"),
  "a locked game": async (s) => {
    await press(s, ".t-games")
    await press(s, ".game-row.locked")
  },
  "a locked look": async (s) => {
    await press(s, ".t-style")
    await press(s, ".swatch.locked")
  },
  table: (s) => press(s, ".play"),
  menu: async (s) => {
    await press(s, ".play")
    await press(s, "button[aria-label=Menu]")
  },
  stuck: async (s) => {
    await press(s, ".play")
    await s.wait(900)
    await s.ask("fernpatienceTest.stuck()")
    await s.wait(500)
  },
  won: async (s) => {
    await press(s, ".play")
    await s.ask("(fernpatienceTest.pace = 0.01, fernpatienceTest.pilot = 'solver')")
    await s.until(".won-card")
    await s.ask("(fernpatienceTest.pilot = null)")
    await s.wait(700)
  },
}

const spot = (s: Open, selector: string, nth = 0) =>
  s.ask<{ x: number; y: number; name: string } | null>(`(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => e.checkVisibility())[${nth}]
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, name: (el.getAttribute("aria-label") ?? el.textContent).replace(/\\s+/g, " ").slice(0, 40) }
  })()`)
async function press(s: Open, selector: string): Promise<void> {
  for (let i = 0; i < 80 && !(await s.ask<boolean>("fernpatienceTest.settled()")); i++) await s.wait(20)
  const p = await spot(s, selector)
  if (!p) throw new Error(`nothing to press: ${selector}`)
  await s.page.touchscreen.tap(p.x, p.y)
  await s.wait(480)
}

try {
  for (const [w, h] of [[390, 844], [1280, 800]] as const) {
    for (const [name, way] of Object.entries(WAYS)) {
      // On a laptop, the screens whose buttons stand elsewhere than on a phone.
      if (process.argv.includes("--quick") && (w > 1000 || !["title", "a locked game", "won"].includes(name))) continue
      if (w > 1000 && !["title", "a locked look", "menu", "won"].includes(name)) continue
      const wrong: string[] = []
      let tried = 0
      const began = Date.now()
      const s0 = await open(w, h, "")
      await way(s0)
      const top = "(document.querySelector('.sheet:not([hidden])') ? '.sheet button' : '.screen:not([hidden]) button, .hud:not([hidden]) button')"
      const selector = await s0.ask<string>(top)
      // Of many alike (finds, swatches, rows), the first few stand for all.
      const count = Math.min(9, await s0.ask<number>(`[...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => e.checkVisibility() && !e.disabled).length`))
      await s0.close()
      for (let i = 0; i < count; i++) {
        const seen: string[] = []
        const asks: number[] = []
        let label = ""
        const once = async (taps: number): Promise<void> => {
          const s = await open(w, h, "")
          await way(s)
          const p = await spot(s, `:is(${selector}):not(:disabled)`, i)
          if (!p) throw new Error(`${name}: button ${i} is not there`)
          label = p.name
          await s.page.touchscreen.tap(p.x, p.y)
          if (taps === 2) {
            await s.wait(110)
            await s.page.touchscreen.tap(p.x, p.y)
          }
          await s.wait(250)
          seen[taps - 1] = await s.ask<string>(WHERE)
          asks[taps - 1] = await s.asked()
          await s.close()
        }
        await Promise.all([once(1), once(2)])
        // Turning a page twice, and Undo and Hint twice, are two wishes.
        if (/page|Undo|Hint/i.test(label)) continue
        tried++
        // A wild or new deal differs each time only by its seed, which is by the save alone: the same.
        if (seen[0] !== seen[1] || asks[0] !== asks[1]) wrong.push(`"${label}": ${seen[0]} then ${seen[1]}, asked ${asks.join(" then ")}`)
      }
      say(wrong.length === 0 && tried > 0, `${w}x${h} ${name}: ${tried} buttons tapped twice, one thing each (${Math.round((Date.now() - began) / 1000)} s)${wrong.length ? `\n        ${wrong.join("\n        ")}` : ""}`)
    }
  }

  // A save that takes its time.
  const kept = { v: 1, cards: 900, wins: { classic: 12 }, played: { classic: 20 }, dealt: { gentle: { classic: 14 }, kind: { classic: 3 } }, back: "toadstool", table: "autumn", hat: "mushroom", mood: "kind", game: "cobweb", resume: { v: "cobweb", m: "gentle", s: 1, p: ".", u: 0 } }
  const slow = `(() => {
    if (window === window.top) {
      if (!sessionStorage.getItem("seeded")) localStorage.setItem("arcade-devhost:save:fernpatience", ${JSON.stringify(JSON.stringify({ data: kept, revision: 3 }))})
      sessionStorage.setItem("seeded", "1")
      return
    }
    const post = MessagePort.prototype.postMessage
    MessagePort.prototype.postMessage = function (m, ...rest) {
      if (JSON.stringify(m).includes("save.load")) setTimeout(() => post.call(this, m, ...rest), 1500)
      else post.call(this, m, ...rest)
    }
  })()`
  for (const first of [".play", ".home-art", ".t-games", ".t-style"]) {
    const s = await open(390, 844, "", slow)
    const p = await spot(s, first)
    if (!p) throw new Error(first)
    await s.page.touchscreen.tap(p.x, p.y)
    await s.wait(600)
    if (first === ".play") await s.page.screenshot({ path: join(SHOTS, "waiting.png") })
    const early = await s.ask<string>(WHERE)
    await s.wait(2000)
    const now = await s.ask<string>(WHERE)
    const save = await s.page.evaluate<{ data: { back: string; table: string; hat: string; mood: string; resume: { v: string } | null; cards: number } }>("devhost.save()")
    const d = save.data
    say(early.includes('"home"') && !now.includes('"home"') && d.back === "toadstool" && d.table === "autumn" && d.hat === "mushroom" && d.mood === "kind" && d.resume?.v === "cobweb" && d.cards >= 900, `${first} tapped before the save came: it waits, then ${now.slice(0, 40)}, and all that was kept is there`)
    await s.close()
  }

  // Time runs out with a card in hand.
  const s = await open(390, 844, "")
  await s.ask(`fernpatienceTest.deal({ variant: "classic", mood: "gentle", seed: 116 })`)
  await s.wait(1700)
  await s.page.mouse.move(195, 200)
  const from = await s.ask<{ x: number; y: number; w: number; h: number }>("fernpatienceTest.spots()[2]")
  await s.page.mouse.move(from.x + from.w / 2, from.y + from.h / 2)
  await s.page.mouse.down()
  await s.page.mouse.move(from.x + 90, from.y + 160, { steps: 4 })
  await s.wait(60)
  await s.page.evaluate("devhost.timeUp()")
  await s.wait(400)
  await s.page.screenshot({ path: join(SHOTS, "time-up.png") })
  say(await s.ask<boolean>("!fernpatienceTest.astray()"), "time up with a card in hand: it lies where it belongs")
  await s.close()
} finally {
  await browser.close()
  await host.close()
}
console.log(failed === 0 ? "taps: one tap, one thing." : `taps: ${failed} failed.`)
if (failed > 0) process.exit(1)
