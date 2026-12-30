#!/usr/bin/env node
// What a child does between the hills, in the real frame: every way out of
// the menu, games left and come back to, and the cards.
//
//     node tools/play.ts            (builds first)
//
// tools/layout.ts asks whether each screen fits; this asks whether each does
// what it says. Prints each check, and exits 1 if anything fails.

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { emptySave } from "../src/save.ts"

const at = { w: 390, h: 844, inset: { top: 0, right: 0, bottom: 0, left: 0 } }

await walkGame({ dir: new URL("..", import.meta.url), name: "play", query: "remaining=3000&balance=700", at }, async (w) => {
  /** A finger on the hill, down and up. */
  const finger = (x: number, y: number) =>
    w.read(`["pointerdown", "pointerup"].forEach((kind) => document.querySelector("canvas.stage").dispatchEvent(new PointerEvent(kind, { clientX: ${x}, clientY: ${y}, pointerId: 1, pointerType: "touch", isPrimary: true, bubbles: true })))`)
  const done = () => w.read<string>("JSON.stringify(arcadeTest.peek()?.done ?? null)")
  const found = () => w.read<number>("(arcadeTest.peek()?.done ?? []).filter(Boolean).length / 2")
  const seed = () => {
    const s = emptySave()
    s.day.fill(2, 0, 20)
    s.friends = { dabble: { w: 2, l: 0, y: 1, run: 0 } }
    s.seen = 3
    return w.seed(s)
  }
  /** Play until `pairs` are found, then stop. */
  const some = async (pairs: number) => {
    await w.test("T.pilot = 'perfect'; T.pace = 0.05")
    for (let i = 0; i < 400 && (await found()) < pairs; i++) await w.rest(30)
    await w.test("T.pilot = null")
    await w.rest(1200)
  }
  const menu = async (nth: number) => {
    await w.tap(".menu-btn")
    await w.see(".sheet:not([hidden]) .menu")
    await w.tap(`.menu button >> nth=${nth}`)
    await w.rest(300)
  }

  await seed()
  for (const [name, go, screen] of [["a hill", "T.hill(5)", ".screen.hills"], ["a match", "T.friend('dabble', 'small')", ".screen.friends"], ["a walk", "T.walk()", ".screen.home"]] as const) {
    await w.test(go)
    await w.rest(500)
    await menu(2)
    w.check(`the menu closes on the way out of ${name}`, (await w.has(screen)) && !(await w.has(".sheet:not([hidden])")))
  }
  await w.test("T.hill(5)")
  await w.rest(500)
  await menu(1)
  w.check("starting again closes the menu, and a hill is there", !(await w.has(".sheet:not([hidden])")) && (await w.has(".hud:not([hidden])")))

  // A hill left half done, another played, the page gone and back.
  await seed()
  await w.test("T.hill(7)")
  await some(3)
  const half = await done()
  await menu(2)
  await w.test("T.hill(3)")
  await some(1)
  await menu(2)
  await w.tap(".close-x")
  await w.test("T.walk()")
  await some(4)
  // Some have just finished a hill of the walk, some are half way: both must hold.
  const walked = Number.parseInt(await w.text(".hud-left"), 10)
  await w.test("T.hill(2)")
  await w.rest(600)
  await w.reload()
  w.check("the walk's reach is kept as its best", (await w.text(".tile.walk")).includes(String(walked)), await w.text(".tile.walk"))
  await w.tap(".tile.walk")
  await w.rest(700)
  w.check("the walk is there to go on with", walked > 0 && (await w.text(".hud-left")).startsWith(`${walked} `), await w.text(".hud-left"))
  await menu(2)
  await w.tap(".tile.hills")
  await w.see(".hill-door")
  await w.tap(".tab >> nth=0")
  w.check("a half-done hill is marked on its door", await w.has(".hill-door:nth-child(7) .half"))
  await w.tap(".hill-door >> nth=6")
  await w.rest(700)
  w.check("the half-done hill is there to go on with", (await done()) === half, await done())

  // Another day: every door opens to be looked at again, and a first look then costs nothing.
  await seed()
  await w.test("T.hill(12)")
  await w.rest(700)
  const pairs = await w.read<number[][]>("Object.values(arcadeTest.peek().mates.reduce((g, m, c) => ((g[m] ??= []).push(c), g), {}))")
  const knock = async (card: number) => {
    const at = await w.read<{ x: number; y: number }>(`arcadeTest.peek().at[${card}]`)
    await finger(at.x, at.y)
    await w.rest(260)
  }
  for (let k = 0; k < 6; k++) await knock((pairs[k] as number[])[0] as number)
  await w.rest(300)
  await w.host("timeUp()")
  await w.rest(500)
  await w.reload()
  await w.tap(".play")
  await w.rest(900)
  w.check("another day, the doors open again to be looked at", (await w.read<number>("arcadeTest.peek().opened.filter(Boolean).length")) === 16)
  await w.rest(2600)
  await knock((pairs[0] as number[])[1] as number)
  await knock((pairs[7] as number[])[0] as number)
  w.check("and a door seen on that other day costs no petal", (await w.text(".hud-score")) === "" && (await w.read<string>("document.querySelector('.hud-score').getAttribute('aria-label')")) === "3 daisies" && (await w.read<number>("arcadeTest.peek().slips")) === 0)

  // A double tap on Play is one tap.
  await w.host("clearSave()")
  await w.reload()
  await finger(195, 380)
  await finger(195, 380)
  await w.rest(300)
  w.check("a double tap on the title starts the hill and opens no door", (await w.has(".hud:not([hidden])")) && (await w.read<number>("arcadeTest.peek().open.length")) === 0)
  await seed()

  // From an empty plot straight to play.
  await w.host("clearSave()")
  await w.reload()
  await w.tap(".tile.village")
  await w.see(".plot")
  await w.tap(".plot >> nth=4")
  await w.tap(".visit-play")
  await w.rest(500)
  w.check("an empty plot leads to play", (await w.has(".hud:not([hidden])")) && !(await w.has(".sheet:not([hidden])")))
  await seed()

  // One control for each thing on a card.
  // By someone who forgets nothing, so the match is over in a few turns: every miss is held open to be looked at.
  await w.test("T.friend('dabble', 'small'); T.pilot = 'perfect'; T.pace = 0.04")
  await w.see(".card.match", 90)
  await w.test("T.pilot = null")
  await w.rest(900)
  w.check("a match's card offers a rematch once", (await w.read<number>("[...document.querySelectorAll('.card-actions button')].filter((b) => /Rematch|Play again/.test(b.getAttribute('aria-label') ?? b.textContent)).length")) === 1)

  // A parcel declined: the card is still there, untouched.
  await w.host("set({ next: 'declined' })")
  for (let i = 0; i < 5; i++) {
    await w.test("T.hill(1); T.pilot = 'perfect'; T.pace = 0.04")
    await w.rest(300)
    await w.see(".card.hill", 60)
    if (await w.has(".card .offer")) break
  }
  await w.test("T.pilot = null")
  await w.rest(1200)
  await w.read("void (document.querySelector('.card.hill').dataset.same = 'yes')")
  await w.tap(".card .offer")
  await w.rest(1200)
  w.check("a declined parcel leaves the card as it was", (await w.has(".card.hill[data-same=yes]")) && (await w.has(".card .offer")))
})
