#!/usr/bin/env node
// Plays the built game as a child does, with real touches, drags and keys,
// and checks what the host sees: a game won by taps, one by drags, one by
// keys alone; a pause in the middle of a hop; every outcome of a problem; a
// reload in the middle of a game; time running out in the middle of one.
//
//     node tools/play.ts        (after npm run build)

import assert from "node:assert/strict"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { twentieth } from "../src/career.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const { chromium } = await import(join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs"))

type State = { screen: string; turn: number | null; over: { winner: number } | null; moves: number; busy: boolean; thinking: boolean; ending: boolean; mode: string | null }
type Pt = { x: number; y: number }

const host = await startDevhost({ gameDir: HERE, port: 0 })
const browser = await chromium.launch()
const errors: string[] = []
const said = (text: string) => console.log(`  ok    ${text}`)
try {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage()
  page.on("pageerror", (e: Error) => errors.push(e.message))
  page.on("console", (m: { type(): string; text(): string }) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 300))
  })
  await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900`)
  const connected = async () => {
    await page.waitForFunction(() => (window as never as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 30_000 })
  }
  await connected()
  const game = () => page.frames().find((f: unknown) => f !== page.mainFrame())
  const hostDo = (call: string) => page.evaluate(new Function(`return window.devhost.${call}`))
  const inGame = (js: string) => game().evaluate(js)
  const state = (): Promise<State> => inGame("hopcrownTest.state()")
  // Asked from here: the game's policy forbids the page to evaluate a string.
  const until = async (js: string, ms = 60_000) => {
    const end = Date.now() + ms
    while (!(await inGame(js))) {
      if (Date.now() > end) throw new Error(`waited too long for ${js}`)
      await page.waitForTimeout(25)
    }
  }
  /** The very card on the screen now, marked, to tell whether it was drawn again. */
  const mark = () => inGame("void (document.querySelector('.result .card').dataset.mark = 'same')")
  const marked = () => inGame("document.querySelector('.result .card')?.dataset.mark === 'same'")
  const pad = (i: number): Promise<Pt> => inGame(`hopcrownTest.pad(${i})`)
  const log = async (): Promise<string> => JSON.stringify(await hostDo("log()"))
  const times = (text: string, what: string) => text.split(what).length - 1
  await game().waitForSelector(".home .play")

  /** The child's move, made by hand: touch the frog, touch each place it stops to ask. */
  const move = async (how: "tap" | "drag" | "keys") => {
    const m = (await inGame(`(() => { const m = hopcrownTest.moves(); const a = m[Math.floor(Math.random() * m.length)]; return a ? { from: a.from, path: a.path } : null })()`)) as { from: number; path: number[] } | null
    if (!m) return
    const before = (await state()).moves
    const a = await pad(m.from)
    if (how === "drag") {
      const b = await pad(m.path[0] as number)
      await page.mouse.move(a.x, a.y)
      await page.mouse.down()
      await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 })
      await page.mouse.move(b.x, b.y, { steps: 4 })
      await page.mouse.up()
    } else if (how === "tap") {
      await page.touchscreen.tap(a.x, a.y)
      const b = await pad(m.path[m.path.length - 1] as number)
      await page.touchscreen.tap(b.x, b.y)
    }
    // A fork asks again: go on along the path.
    for (const p of m.path.slice(how === "drag" ? 1 : 0)) {
      if ((await state()).moves !== before) break
      const b = await pad(p)
      await page.waitForTimeout(450)
      if ((await state()).moves !== before) break
      await page.touchscreen.tap(b.x, b.y)
    }
    assert.notEqual((await state()).moves, before, `${how}: ${m.from} to ${m.path}`)
  }
  const playGame = async (how: "tap" | "drag", most = 400) => {
    for (let i = 0; i < most; i++) {
      await until("(() => { const s = hopcrownTest.state(); return s.screen !== 'play' || s.ending || (s.turn === 1 && hopcrownTest.moves().length > 0) })()")
      const s = await state()
      if (s.screen !== "play" || s.ending) return
      await move(how)
    }
  }

  // The first game, from the title, by touch.
  await page.touchscreen.tap(195, 420)
  await until("hopcrownTest.state().screen === 'play'")
  assert.equal(times(await log(), '"round.begin"') > 0, true)
  await inGame("hopcrownTest.quick = true")
  await playGame("tap")
  await game().waitForSelector(".result .card")
  said("a first game to its end, by touch")

  await inGame("hopcrownTest.play('little', 'dabble')")
  await playGame("drag")
  await game().waitForSelector(".result .card")
  said("a game by dragging")
  await inGame("hopcrownTest.quick = false")

  // Keys alone: Enter on the card, arrows and Enter on the pond.
  await inGame("hopcrownTest.play('little', 'dabble')")
  await until("hopcrownTest.moves().length > 0")
  const start = (await state()).moves
  for (let i = 0; i < 40 && (await state()).moves < start + 2; i++) {
    await page.keyboard.press("n")
    await page.keyboard.press("Enter")
    await page.keyboard.press("ArrowUp")
    await page.keyboard.press("Enter")
    await page.waitForTimeout(150)
  }
  assert.ok((await state()).moves >= start + 2, "keys made a move and the rival answered")
  said("moves by keys alone")

  // Paused in the middle of a hop: nothing moves; then it goes on.
  await inGame("hopcrownTest.set('.......r...m.....mm.mMm.........', 'classic', 'moonfin'); hopcrownTest.pilot = 'careful'")
  await until("hopcrownTest.state().busy")
  await hostDo("pause()")
  await page.waitForTimeout(150)
  const a = await page.screenshot()
  await page.waitForTimeout(900)
  assert.deepEqual(await page.screenshot(), a, "a still picture while paused")
  await hostDo("resume()")
  await until("hopcrownTest.state().ending || hopcrownTest.state().screen === 'result'", 90_000)
  await inGame("hopcrownTest.pilot = null")
  said("held in the middle of a hop, then on")

  // Every outcome of a problem, for both offers.
  const lose = async () => {
    await inGame("hopcrownTest.quick = true; hopcrownTest.pilot = 'lose'")
    await game().waitForSelector(".result .card", { timeout: 90_000 })
    await inGame("hopcrownTest.quick = false; hopcrownTest.pilot = null")
  }
  for (const outcome of ["declined", "unavailable", "incorrect", "correct"]) {
    await inGame("hopcrownTest.run(5, 26)")
    await lose()
    await game().waitForSelector(".card .offer")
    await hostDo(`set({ next: "${outcome}" })`)
    await mark()
    await game().click(".card .offer", { force: true })
    if (outcome === "correct" || outcome === "incorrect") await game().waitForSelector(".moment-card")
    await page.waitForTimeout(2200)
    const s = await state()
    const open = await game().$$eval(".screen:not([hidden]) button:not(:disabled)", (l: Element[]) => l.length)
    if (outcome === "correct") assert.equal(s.screen, "play")
    else {
      assert.equal(s.screen, "result")
      assert.ok(open > 0)
      assert.equal(await game().$$eval(".run-end", (l: Element[]) => l.length), outcome === "incorrect" ? 1 : 0)
      assert.equal(await game().$$eval(".card .offer", (l: Element[]) => l.length), outcome === "incorrect" ? 0 : 1, `${outcome}: the offer`)
      if (outcome !== "incorrect") assert.ok(await marked(), `${outcome}: the card was not drawn again`)
    }
    said(`a second try, ${outcome}`)
  }
  for (const outcome of ["declined", "unavailable", "incorrect", "correct"]) {
    let offered = false
    for (let i = 0; i < 4 && !offered; i++) {
      if (await game().$(".card .offer:has-text('bud')")) offered = true
      else {
        await inGame("hopcrownTest.set('rrrrrRrr................m.......', 'classic', 'zizz')")
        await lose()
      }
    }
    assert.ok(await game().$(".card .offer"), "a bud on the card")
    await hostDo(`set({ next: "${outcome}" })`)
    await mark()
    await game().click(".card .offer", { force: true })
    if (outcome === "correct" || outcome === "incorrect") {
      await game().waitForSelector(".moment-card")
      // A tap skips it.
      await game().click(".moment-card", { force: true })
    }
    await page.waitForTimeout(400)
    assert.equal((await state()).screen, "result")
    assert.equal(await game().$$eval(".card .offer", (l: Element[]) => l.length), outcome === "correct" || outcome === "incorrect" ? 0 : 1, `${outcome}: the bud`)
    if (outcome === "declined" || outcome === "unavailable") assert.ok(await marked(), `${outcome}: the card was not drawn again`)
    if (outcome === "correct") assert.ok(await game().$(".card .new"), "the new look is on the card")
    said(`a lotus bud, ${outcome}`)
  }

  // A twentieth session's save, a game part way, a reload: it is all there.
  await hostDo(`seedSave(${JSON.stringify(twentieth())})`)
  await page.waitForTimeout(500)
  await connected()
  await game().waitForSelector(".home .play")
  await inGame("hopcrownTest.play('leaps', 'zizz')")
  for (let i = 0; i < 3; i++) {
    await until("hopcrownTest.state().turn === 1 && hopcrownTest.moves().length > 0")
    await move("tap")
  }
  await until("hopcrownTest.state().turn === 1 && hopcrownTest.moves().length > 0")
  const kept = (await state()).moves
  await page.waitForTimeout(400)
  await hostDo("reload()")
  await page.waitForTimeout(500)
  await connected()
  await game().waitForSelector(".home .play")
  await until("document.querySelector('.play-label').textContent === 'Continue'")
  await game().click(".home .play", { force: true })
  assert.equal((await state()).moves, kept)
  said("a game part way comes back after a reload")

  // Another rival, then home by the menu: both games are still there.
  await inGame("hopcrownTest.play('classic', 'dozer')")
  await until("hopcrownTest.state().turn === 1 && hopcrownTest.moves().length > 0")
  await move("tap")
  await game().click(".menu-btn", { force: true })
  await game().click(".sheet .secondary:has-text('Home')", { force: true })
  await game().waitForSelector(".home .play")
  assert.equal(await inGame("document.querySelector('.sheet').hidden"), true)
  await game().click(".tile.rivals", { force: true })
  await game().click(".tab >> nth=3", { force: true })
  await game().click(".rival:has(.left)", { force: true })
  assert.equal((await state()).moves, kept)
  said("two games part way, and the first one comes back from its rival")

  // The menu open while the last hop lands: it does not stay over the card.
  await inGame("hopcrownTest.set('.................r...m..........', 'classic', 'dabble')")
  await until("hopcrownTest.moves().length > 0")
  await inGame("hopcrownTest.pilot = 'careful'")
  await until("hopcrownTest.state().busy")
  await inGame("hopcrownTest.pilot = null; document.querySelector('.menu-btn').click()")
  await game().waitForSelector(".result .card")
  assert.equal(await inGame("document.querySelector('.sheet').hidden"), true)
  said("no menu left over the card")

  await inGame("hopcrownTest.play('leaps', 'zizz')")
  await until("hopcrownTest.moves().length > 0")
  await move("tap")
  await page.waitForTimeout(300)

  // Time runs out in the middle of it.
  await hostDo("timeUp()")
  await game().waitForSelector(".end-card")
  const text = await log()
  assert.equal(times(text, '"round.begin"') > 0, true)
  const save = JSON.stringify(await hostDo("save()"))
  assert.ok(save.includes('"leaps"'), "the game is in the save")
  said("time up in the middle: the round ends, the game is kept")
  assert.deepEqual(errors, [])
  console.log("play: all of it went as it should.")
} finally {
  await browser.close()
  await host.close()
}
