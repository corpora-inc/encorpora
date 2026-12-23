#!/usr/bin/env node
// The things a child's hand does, tried in the real page: one click and one
// tap each buy once, also when the purchase redraws the card; a place late in
// the game is the same after the page is opened again; the keyboard reaches
// everything in the scene; a second tap on the title never lands on a choice.
//
//     node tools/play.ts          (after a build; `npm run accept` runs it last)
//
// Leaves a still of each place it goes in .check/play-hands/.

import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")
const SHOTS = join(HERE, ".check", "play-hands")

/** The Pebble Geyser fills by itself in this many seconds at level 1; one splash is 0.06 of it. */
const PEBBLE_SECONDS = 19

/** A place on a late mountain, with everything still to build in the garden and at the geysers. */
const late = (mountain: number, moon = 0) => `(() => {
  const s = window.sparkscale.state()
  s.mountain = ${mountain}; s.moon = ${moon}; s.great = ${moon > 0 ? 6 : 0}; s.scales = ${mountain > 0 ? "3 * 21 ** " + (mountain - 1) : 0}
  s.charms = { soap: 2, paws: 1 }; s.run.toll = 1
  s.run.lv = [40, 30, 25, 12, 1]; s.run.ot = [12, 11, 10, 9, 8]; s.run.gl = [0, 0, 0]; s.run.wl = s.run.wl.map(() => 0)
  for (const id of ["ember", "moss", "sand", "coral", "frost", "storm", "night", "bloom", "golden", "granny"]) s.book[id] = 900
  s.book.golden = 7; s.book.granny = 14
  s.nests = ["golden", "moss"]; s.visitor = { species: "snowball" }; s.crate = true
  window.sparkscale.refresh()
})()`

async function main(): Promise<void> {
  mkdirSync(SHOTS, { recursive: true })
  const { chromium } = await import(PLAYWRIGHT)
  const host = await startDevhost({ gameDir: HERE, port: 0 })
  const browser = await chromium.launch()
  const wrong: string[] = []
  const check = (ok: boolean, what: string) => {
    console.log(`  ${ok ? "ok  " : "FAIL"}  ${what}`)
    if (!ok) wrong.push(what)
  }
  try {
    for (const [width, height] of [
      [390, 844],
      [1280, 800],
    ] as const) {
      const touch = width < 1000
      const by = touch ? "tap" : "click"
      const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch })).newPage()
      page.on("pageerror", (error: Error) => wrong.push(`the game threw: ${error.message}`))
      page.on("console", (m: { type(): string; text(): string }) => {
        if (m.type() === "error") wrong.push(`logged: ${m.text().slice(0, 160)}`)
      })
      await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900`)
      const game = async () => {
        await page.waitForFunction("window.devhost?.state().connected === true", null, { timeout: 20_000 })
        const f = page.frames().find((x: unknown) => x !== page.mainFrame())
        await f.waitForSelector(".open-btn")
        return f
      }
      let f = await game()
      const still = (name: string) => page.screenshot({ path: join(SHOTS, `${name}-${width}.png`) })
      const press = async (selector: string) => {
        const b = await (await f.$(selector)).boundingBox()
        const x = b.x + b.width / 2
        const y = b.y + b.height / 2
        if (touch) await page.touchscreen.tap(x, y)
        else await page.mouse.click(x, y)
      }
      const state = () => f.evaluate("(() => { const r = window.sparkscale.state().run; return { gl: [...r.gl], wl: [...r.wl], lv: [...r.lv], ot: [...r.ot] } })()")
      /** Pearls for exactly this many of what the card sells, and no more coming in. */
      const purse = (pearls: string) => f.evaluate(`(() => { const s = window.sparkscale.state(); s.run.pearls = ${pearls} })()`)

      await still("title")
      await press(".open-btn")
      await page.waitForTimeout(400)
      await still("first")

      await f.evaluate(late(4))
      const scale = await f.evaluate("window.sparkscale.price({ kind: 'geyser', geyser: 0 })")
      await f.evaluate("window.sparkscale.area(1)")
      await page.waitForTimeout(700)
      await purse(String(scale * 1.5))
      await press(".buy")
      await page.waitForTimeout(1500)
      check((await state()).gl[0] === 1, `one ${by} on Build builds one geyser (level ${(await state()).gl[0]})`)
      await still("geysers")
      await f.evaluate("window.sparkscale.area(3)")
      await page.waitForTimeout(700)
      await purse(String((await f.evaluate("window.sparkscale.price({ kind: 'wing', wing: 0 })")) * 1.5))
      await press(".buy")
      await page.waitForTimeout(1500)
      check((await state()).wl[0] === 1, `one ${by} on Open opens one garden place (level ${(await state()).wl[0]})`)
      await still("garden")
      await f.evaluate("window.sparkscale.area(0)")
      await page.waitForTimeout(500)
      await purse(String((await f.evaluate("window.sparkscale.price({ kind: 'level', station: 0 })")) * 4))
      // A full purse buys a bundle: still one purchase for one press.
      const bought = () => f.evaluate("window.sparkscale.seam.visit.bought")
      const before = await bought()
      await press(".buy")
      await page.waitForTimeout(1200)
      check((await bought()) === before + 1, `one ${by} on Level up is one purchase (${(await bought()) - before})`)
      await still("baths")

      // The keyboard: the visitor greeted with arrows and Space.
      await page.keyboard.press("ArrowLeft")
      const seen = new Set<string>()
      for (const key of ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowDown", "ArrowRight", "ArrowDown", "ArrowUp", "ArrowRight"]) {
        seen.add(String(await f.evaluate("window.sparkscale.cursor()")))
        await page.keyboard.press(key)
      }
      check(seen.size >= 4, `the arrow keys reach the scene (${[...seen].join(", ")})`)
      await f.evaluate("window.sparkscale.point('visitor')")
      await page.keyboard.press("Space")
      await page.waitForTimeout(300)
      check((await f.evaluate("window.sparkscale.state().visitor")) === null, "Space greets the visitor the ring is on")
      await still("greeted")
      await f.evaluate("window.sparkscale.close()")

      // Keys held down: one press, one act; and a card that opens does not hear them.
      await f.evaluate("(() => { const s = window.sparkscale.state(); s.run.gl = [1, 0, 0]; s.run.gf = [0, 0, 0]; s.life.eruptions = 0; window.sparkscale.refresh(); window.sparkscale.area(1) })()")
      await page.waitForTimeout(600)
      await f.evaluate("window.sparkscale.point('geyser')")
      const hold = async (key: string, times: number) => {
        for (let i = 0; i < times; i++) {
          await page.keyboard.down(key)
          await page.waitForTimeout(25)
        }
        await page.keyboard.up(key)
      }
      const fill = await f.evaluate("window.sparkscale.state().run.gf[0]")
      const began = Date.now()
      await hold("Space", 40)
      const burst = await f.evaluate("[window.sparkscale.state().life.eruptions, window.sparkscale.state().run.gf[0]]")
      check(burst[0] === 0 && burst[1] - fill < 0.06 * 1.5 + (Date.now() - began) / 1000 / PEBBLE_SECONDS, `Space held on a geyser is one splash (${burst[0]} bursts, ${Math.round((burst[1] - fill) * 100)}% fuller)`)
      await f.evaluate("window.sparkscale.area(0)")
      await f.evaluate("(() => { window.sparkscale.state().run.earned = 1e60 })()")
      const mountain = await f.evaluate("window.sparkscale.state().mountain")
      await f.focus(".move-bar")
      await hold("Enter", 30)
      check((await f.evaluate("window.sparkscale.state().mountain")) === mountain && (await f.$(".move-card")) !== null, "Enter held on the move opens its card and goes no further")
      await f.evaluate("window.sparkscale.close()")
      if (!touch) {
        // A mouse held on a buy button goes on buying, also just after a click elsewhere.
        await page.mouse.click(300, 600)
        await purse("1e60")
        const b = await (await f.$(".buy")).boundingBox()
        const had = await f.evaluate("window.sparkscale.seam.visit.bought")
        await page.mouse.move(b.x + 40, b.y + 20)
        await page.mouse.down()
        await page.waitForTimeout(1800)
        await page.mouse.up()
        const after = await f.evaluate("window.sparkscale.seam.visit.bought")
        await page.waitForTimeout(500)
        const still2 = await f.evaluate("window.sparkscale.seam.visit.bought")
        check(after - had >= 4 && still2 === after, `a mouse held on a button buys again and stops when lifted (${after - had}, then ${still2 - after})`)
      }
      // A double tap on each button opens its card and leaves it open.
      for (const [button, card] of [
        [".move-bar", ".move-card"],
        [".goal-ribbon", ".goal-list"],
        [".round-btn[aria-label='Dragon Book']", ".book-sheet"],
        [".round-btn[aria-label='Decor']", ".item-grid"],
      ] as const) {
        await press(button)
        await page.waitForTimeout(90)
        const b = await (await f.$(button)).boundingBox()
        if (touch) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
        else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { clickCount: 2 })
        await page.waitForTimeout(500)
        check((await f.$(card)) !== null, `a double ${by} on ${button} leaves its card open`)
        await f.evaluate("window.sparkscale.close()")
      }
      // A real press on the crate opens its card, and the same press chooses nothing on it.
      await f.evaluate("(() => { window.sparkscale.state().crate = true })()")
      await page.waitForTimeout(400)
      const crate = await f.evaluate("window.sparkscale.where('crate')")
      if (touch) await page.touchscreen.tap(crate.x, crate.y)
      else await page.mouse.click(crate.x, crate.y)
      await page.waitForTimeout(500)
      check((await f.$(".crate-card")) !== null && (await page.evaluate("window.devhost.state().paused.length")) === 0, `one ${by} on the crate opens its card and nothing more`)
      await still("crate")
      await f.evaluate("window.sparkscale.close()")

      // The Sleeper, scrubbed.
      await f.evaluate(late(16))
      await f.evaluate("window.sparkscale.area(1)")
      await page.waitForTimeout(900)
      await still("sleeper")
      await f.evaluate("window.sparkscale.point('sleeper')")
      for (let i = 0; i < 15; i++) await page.keyboard.press("Space")
      check((await f.evaluate("window.sparkscale.state().great")) === 1, "fifteen splashes scrub one part of the Sleeper")
      await page.waitForTimeout(500)
      await still("sleeper-part")

      // Far on, the page opened again: the same scales, the same pay.
      await f.evaluate(late(30, 23))
      await f.evaluate("window.sparkscale.area(0)")
      await page.waitForTimeout(1200)
      await still("late")
      const was = await f.evaluate("[window.sparkscale.state().scales, window.sparkscale.state().run.lv.join()]")
      await f.evaluate("window.sparkscale.seam.store(true)")
      await page.waitForTimeout(600)
      await page.evaluate("window.devhost.reload()")
      await page.waitForTimeout(1500)
      f = await game()
      await page.waitForTimeout(400)
      const is = await f.evaluate("[window.sparkscale.state().scales, window.sparkscale.state().run.lv.join()]")
      check(JSON.stringify(is) === JSON.stringify(was), `opened again on the thirtieth mountain, nothing is lost (${was[0]} scales, then ${is[0]})`)
      await still("title-late")

      // Back after hours away: a second tap on the title does not choose for the child.
      await page.evaluate("(() => { const s = window.devhost.save(); const d = structuredClone(s.data ?? s); d.t = Date.now() - 4 * 3600e3; window.devhost.seedSave(d) })()")
      await page.waitForTimeout(1500)
      f = await game()
      for (const y of [0.62, 0.65, 0.68]) {
        if (touch) await page.touchscreen.tap(width / 2, height * y)
        else await page.mouse.click(width / 2, height * y)
      }
      await page.waitForTimeout(600)
      const paused = await page.evaluate("window.devhost.state().paused.length")
      check(paused === 0 && (await f.$(".welcome-card")) !== null, "quick taps on the title leave the welcome card for the child to read")
      await still("welcome")
      await f.evaluate("window.sparkscale.close()")
      for (const [name, call] of [
        ["cards", "sheet('book')"],
        ["move", "sheet('move')"],
      ] as const) {
        if (name === "move") await f.evaluate("(() => { window.sparkscale.state().run.earned = 1e288 })()")
        await f.evaluate(`window.sparkscale.${call}`)
        await page.waitForTimeout(450)
        if (name === "cards") await f.click(".book-sheet .tab:nth-child(3)", { force: true })
        await page.waitForTimeout(500)
        await still(name)
        await f.evaluate("window.sparkscale.close()")
      }
      await f.evaluate("window.sparkscale.card('golden-2')")
      await page.waitForTimeout(300)
      await still("postcard")
      await page.evaluate("window.devhost.timeUp()")
      await page.waitForTimeout(400)
      await still("end")
      await page.context().close()
    }
  } finally {
    await browser.close()
    await host.close()
  }
  console.log(wrong.length === 0 ? "play: every hand is heard once." : `play: ${wrong.length} wrong:\n${wrong.map((w) => `  ${w}`).join("\n")}`)
  if (wrong.length > 0) process.exit(1)
}

main().catch((error: unknown) => {
  console.error("[play] failed", error)
  process.exit(1)
})
