// The game itself, on a page with no browser: what a quick child, a held key,
// a tap in the wrong place and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { centerOf, type Grid } from "../../../../parts/grid/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import type { Match } from "../../../../parts/turns/index.ts"
import { deal, RIDDLES, type State } from "../core/board.ts"
import { RIDDLE_STOP, riddleRound, TOUR } from "../core/tour.ts"
import { fullSave } from "../full.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"

type Hook = { fullest: (how: "won" | "lost") => void; start: (stop: number) => void; move: () => void; match: () => Match<State, number>; grid: () => Grid }

/** How often anything was cleared to be drawn again. */
let clears = 0
function open(load?: Promise<LoadResult>, width = 390) {
  const page = fakePage()
  Object.assign((globalThis as unknown as { window: object }).window, { innerWidth: width })
  // Drawing goes nowhere, but every number given to it is a number.
  const wrong: string[] = []
  const g: unknown = new Proxy(() => {}, {
    get: (_, name) => (...args: unknown[]) => {
      if (name === "clearRect") clears += 1
      if (args.some((a) => typeof a === "number" && !Number.isFinite(a))) wrong.push(String(name))
      return { width: 10, addColorStop: () => {} }
    },
    set: () => true,
  })
  FakeElement.prototype.getContext = () => g as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade()
  if (load) fake.arcade.saves.load = () => load
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const hook = () => (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  /** Play on until it is over, or for so many moves of the child's. */
  const play = (moves = 99) => {
    const { match } = { match: hook().match() }
    for (let i = 0; i < 4000 && match.over === null && moves > 0; i++) {
      if (match.mine) {
        const n = match.moves.length
        hook().move()
        if (match.moves.length > n) moves -= 1
      }
      fake.frames(0.1)
    }
    return match
  }
  return { ...fake, page, settle, hook, play, wrong }
}
const later = (change: (s: SaveData) => void) => {
  const save = SAVE.empty()
  change(save)
  return save as unknown as Json
}

test("Play tapped before the save has come goes on with the child's own match, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, stored, hook } = open(new Promise((resolve) => (release = resolve)))
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  release({ ok: true, save: { data: later((s) => {
    s.won = s.won.map((_, i) => (i < 6 ? 1 : 0))
    s.games = 12
    s.coat = "petal"
  }), revision: 0 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.equal(hook().match().state.board.text, "..../..../..../....", "the seventh stop")
  assert.equal(stored<SaveData>()?.coat, "petal")
})

test("the last bird down and time up a moment later: the match is kept", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8]) {
    const { page, of, settle, stored, emit, frames, play, wrong } = open()
    await settle()
    page.one(".play")?.click()
    assert.notEqual(play().over, null)
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(stored<SaveData>()?.games, 1, `${wait} s`)
    assert.equal(of("round.end").length, 1)
    assert.ok(page.one(".end-card"))
    assert.deepEqual(wrong, [])
  }
})

test("time up in the middle: the match is there tomorrow, as it stood", async () => {
  const { page, settle, stored, emit, play } = open()
  await settle()
  page.one(".play")?.click()
  const match = play(3)
  emit("time-up")
  await settle()
  assert.deepEqual(stored<SaveData>()?.going[0]?.match.moves, [...match.moves])
})

test("Enter held from the title starts one match, and moves nothing after it", async () => {
  const { page, of, settle, frames, hook } = open()
  await settle()
  page.press("Enter")
  for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  frames(1)
  for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  assert.equal(of("round.begin").length, 1)
  frames(4)
  for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  assert.equal(hook().match().moves.length, 1, "Pud's, who begins")
})

test("with keys alone: the arrows walk, Enter lands, h asks for a hint and u takes back", async () => {
  const { page, settle, frames, hook } = open()
  await settle()
  page.one(".play")?.click()
  frames(4)
  const match = hook().match()
  for (let tries = 0; tries < 60 && match.moves.length === 1; tries++) {
    page.press(tries % 4 === 3 ? "ArrowDown" : Math.floor(tries / 4) % 2 === 0 ? "ArrowRight" : "ArrowLeft")
    page.press("Enter")
  }
  assert.equal(match.moves.length, 2)
  page.press("u")
  assert.deepEqual([match.moves.length, match.undone], [1, 1])
  frames(0.5)
  page.press("h")
  frames(3)
  assert.equal(match.hints, 1)
})

test("a tap lands a bird once; a double tap does not make two moves; a tap where nobody can land costs nothing", async () => {
  const { page, settle, frames, hook } = open()
  await settle()
  page.one(".play")?.click()
  frames(4)
  const { match, grid } = { match: hook().match(), grid: hook().grid() }
  const canvas = page.one(".stage") as FakeElement
  const no = match.state.board.perches.find((c) => !match.state.moves.includes(c)) as number
  page.tap(canvas, centerOf(grid, no))
  assert.equal(match.moves.length, 1)
  const yes = centerOf(grid, match.state.moves[0] as number)
  page.tap(canvas, yes)
  page.tap(canvas, yes)
  assert.equal(match.moves.length, 2)
})

test("in niches smaller than a finger the first touch shows, a hand asks for the second until it has come once, and that one lands", async () => {
  const { page, settle, frames, hook, stored } = open(undefined, 320)
  await settle()
  hook().start(TOUR.findIndex((s) => s.garden === "great"))
  frames(4)
  const [match, grid] = [hook().match(), hook().grid()]
  for (let i = 0; i < 40 && !match.mine; i++) frames(0.2)
  assert.equal(grid.tight, true)
  const n = match.moves.length
  const canvas = page.one(".stage") as FakeElement
  const at = centerOf(grid, match.state.moves[0] as number)
  page.tap(canvas, at)
  frames(0.6)
  assert.deepEqual([match.moves.length, (stored<SaveData>()?.seen ?? 0) & 2], [n, 0])
  page.tap(canvas, at)
  await settle()
  assert.equal(match.moves.length, n + 1)
  assert.equal((stored<SaveData>()?.seen ?? 0) & 2, 2, "and it is not shown again")
})

test("every garden is drawn and played to its card, and the card leads on", async () => {
  const { page, of, settle, frames, hook, play, wrong } = open(Promise.resolve({ ok: true, save: { data: later((s) => {
    s.won.fill(2)
    s.won[3] = 0
  }), revision: 0 } }))
  await settle()
  for (const stop of [1, 3, ...TOUR.flatMap((s, i) => (TOUR.findIndex((t) => t.garden === s.garden) === i && i > 3 ? [i] : [])), TOUR.length]) {
    hook().start(stop)
    play(stop === 1 || stop === 3 ? 99 : 4)
    frames(6)
    if (stop === 1 || stop === 3) {
      assert.ok(page.one(".match-card"), `stop ${stop}`)
      assert.equal(page.all(".primary").length, 1)
    }
  }
  assert.ok(of("round.begin").length > 12)
  assert.deepEqual(wrong, [])
})

test("when the child has nowhere to land it is shown, and the bird waits until it has been seen", async () => {
  const { settle, frames, hook } = open()
  await settle()
  for (let i = 0; i < 60; i++) {
    hook().start(i % 12)
    const match = hook().match()
    for (let k = 0; k < 900 && match.over === null; k++) {
      if (match.mine) hook().move()
      frames(0.1)
      const s = match.state
      if (!s.passed || s.turn === match.side) continue
      const n = match.moves.length
      frames(1.2)
      assert.equal(match.moves.length, n)
      frames(6)
      assert.ok(match.moves.length > n)
      return
    }
  }
  assert.fail("nobody was passed over in sixty matches")
})

test("the menu, and every page from the title and back", async () => {
  const { page, settle, of } = open()
  await settle()
  for (const id of ["map", "feathers", "looks"]) {
    page.one(`.tile.${id}`)?.click()
    assert.ok(page.one(".topbar"), id)
    for (const cls of [".leaf", ".turn", ".tab"]) page.all(cls).at(-1)?.click()
    page.one(".close-x")?.click()
    assert.ok(page.one(".play"))
  }
  page.one(".play")?.click()
  page.one(".menu-btn")?.click()
  page.all("button").find((b) => b.textContent === "Start again")?.click()
  assert.equal(of("round.begin").length, 2)
  assert.equal(page.all("button").filter((b) => b.textContent === "Start again").length, 0)
})

test("a new look on the card is as small as the other news: its picture is not the shelf's, which grows with its room", async () => {
  const { page, settle, frames, hook, play } = open()
  await settle()
  hook().start(0)
  play()
  frames(6)
  for (const how of ["lost", "won"] as const) {
    hook().fullest(how)
    assert.equal(page.all(".news").length, 3)
    assert.equal(page.all(".told-row").length, how === "lost" ? 1 : 0)
    assert.equal(page.all(".swatch-art").length, 0, how)
  }
})

test("a landing taken back takes back what was said of it", async () => {
  const { page, settle, frames, hook } = open()
  await settle()
  page.one(".play")?.click()
  frames(4)
  const bubble = page.one(".bubble") as FakeElement
  for (let i = 0; i < 60; i++) {
    hook().move()
    if (bubble.className.includes("on")) break
    frames(4)
    if (hook().match().over !== null) hook().start(0)
  }
  assert.match(bubble.className, /\bon\b/)
  page.press("u")
  assert.doesNotMatch(bubble.className, /\bon\b/)
})
test("time up before anything is done still stores: a match gone on with is there as it was", async () => {
  const save = later((s) => {
    s.going = fullSave().going
    s.games = 5
  })
  const { page, settle, stored, emit, frames } = open(Promise.resolve({ ok: true, save: { data: save, revision: 0 } }))
  await settle()
  page.one(".play")?.click()
  frames(0.2)
  emit("time-up")
  await settle()
  assert.deepEqual(stored<SaveData>()?.going, fullSave().going)
})
test("a riddle comes after so many matches, asks once, and Again is the same one", async () => {
  const { page, settle, frames, hook } = open(Promise.resolve({ ok: true, save: { data: later((s) => {
    s.games = riddleRound(2)
    s.won[0] = 1
  }), revision: 0 } }))
  await settle()
  page.one(".play")?.click()
  frames(1)
  const first = hook().match()
  assert.equal(first.state.board.text, deal("riddle", 2).board.text)
  assert.equal(first.mine, true)
  page.press("h")
  frames(2)
  assert.equal(first.hints, 0, "no hint: it would be the answer")
  const canvas = page.one(".stage") as FakeElement
  for (let i = 0; i < 400 && first.over === null; i++) {
    // Not the answer: the first other place, and then whatever is lit.
    if (first.mine) page.tap(canvas, centerOf(hook().grid(), first.state.moves.find((m) => m !== RIDDLES[2]?.[3]) as number))
    frames(0.5)
  }
  frames(6)
  assert.ok(page.one(".match-card"))
  assert.notEqual(first.over, first.side)
  assert.ok(page.one(".told-row"))
  const tried = first.moves[0] as number
  page.one(".primary")?.click()
  frames(1)
  const again = hook().match()
  assert.deepEqual(again.state.cells, deal("riddle", 2).cells)
  assert.deepEqual(deal("riddle", 2).moves.filter((m) => !again.state.moves.includes(m)), [tried], "the place that was tried is shut")
})
test("the pages breathe: the bird that is next, the finch, the look that is on; and not with reduced motion", async () => {
  for (const reducedMotion of [false, true]) {
    const { page, settle, frames, arcade } = open()
    ;(arcade.settings as { reducedMotion: boolean }).reducedMotion = reducedMotion
    await settle()
    for (const id of ["map", "feathers", "looks"]) {
      page.one(`.tile.${id}`)?.click()
      const drawn = clears
      frames(0.5)
      assert.equal(clears > drawn, !reducedMotion, `${id}, ${reducedMotion}`)
      page.one(".close-x")?.click()
    }
  }
})
test("in a large tower the lamp waits and fills; touched before it is full it counts birds, and spends nothing", async () => {
  const { page, settle, frames, hook } = open()
  await settle()
  hook().start(TOUR.findIndex((s) => s.garden === "great"))
  const match = hook().match()
  const lamp = page.one(".hint") as FakeElement
  const label = () => lamp.getAttribute("aria-label")
  for (let i = 0; i < 4000 && match.over === null; i++) {
    frames(0.1)
    if (!match.mine || lamp.disabled) continue
    const left = match.state.board.perches.length - match.state.counts[0] - match.state.counts[1]
    if (left > 10) {
      assert.match(lamp.className, /waiting/)
      assert.equal(label(), "Show how many would turn")
      lamp.click()
      frames(0.1)
      assert.equal(match.hints, 0)
    } else if (left > 4 && match.state.moves.length > 1) {
      assert.match(lamp.className, /ready/)
      assert.equal(label(), "Show me good places")
      lamp.click()
      frames(3)
      assert.equal(match.hints, 1)
      return
    }
    hook().move()
  }
  assert.fail("it was never lit")
})
test("the menu of a riddle says what a riddle asks, and not how the bird plays when it plays its own way", async () => {
  const { page, settle, frames, hook } = open()
  await settle()
  hook().start(RIDDLE_STOP)
  frames(1)
  page.one(".menu-btn")?.click()
  assert.match(page.one(".menu-who")?.textContent ?? "", /one landing wins/)
})
