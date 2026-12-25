// The game itself, on a page with no browser: what a quick child, a held key,
// a tap in the wrong place and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { centerOf, type Grid } from "../../../../parts/grid/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import type { Match } from "../../../../parts/turns/index.ts"
import { deal, riddleAnswer, type State } from "../core/board.ts"
import { RIDDLE_STOP, riddleRound, TOUR } from "../core/tour.ts"
import { fullSave } from "../full.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"
import { FOUND } from "./voices.ts"

type Hook = { at: () => number; ready: () => boolean; fullest: (how: "won" | "lost") => void; start: (stop: number, round?: number) => void; move: () => void; match: () => Match<State, number>; grid: () => Grid }

/** How often anything was cleared to be drawn again. */
let clears = 0
function open(load?: Promise<LoadResult>, width = 390) {
  const page = fakePage()
  Object.assign((globalThis as unknown as { window: object }).window, { innerWidth: width })
  // Drawing goes nowhere, but every number given to it is a number.
  const wrong: string[] = []
  /** The name of everything that was drawn, in order. */
  const drawn: string[] = []
  const g: unknown = new Proxy(() => {}, {
    get: (_, name) => (...args: unknown[]) => {
      if (name === "clearRect") clears += 1
      drawn.push(String(name))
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
  return { ...fake, page, settle, hook, play, wrong, drawn }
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
const riddled = (n: number, more: (s: SaveData) => void = () => {}) => open(Promise.resolve({ ok: true, save: { data: later((s) => {
  s.games = riddleRound(n)
  s.won[0] = 1
  more(s)
}), revision: 0 } }))
test("a riddle comes after so many matches; a place that is not the answer is shown, undone and shut, with nothing lost; and the shut places outlast Start again, the Towers page and the visit", async () => {
  const { page, of, settle, frames, hook, stored } = riddled(2)
  await settle()
  page.one(".play")?.click()
  frames(4)
  const first = hook().match()
  assert.deepEqual([first.state.cells, first.mine], [deal("riddle", 2).cells, true])
  page.press("h")
  frames(0.3)
  assert.equal(first.hints, 0, "no hint: it would be the answer")
  const canvas = page.one(".stage") as FakeElement
  const wrong = first.state.moves.find((m) => m !== riddleAnswer(2)) as number
  page.tap(canvas, centerOf(hook().grid(), wrong))
  assert.equal(first.moves.length, 1)
  frames(8)
  const shut = (m: Match<State, number>) => deal("riddle", 2).moves.filter((x) => !m.state.moves.includes(x))
  assert.equal(page.one(".match-card"), null, "no match is lost")
  assert.deepEqual([hook().match().state.cells, shut(hook().match())], [deal("riddle", 2).cells, [wrong]])
  assert.equal(of("round.begin").length, 1)
  page.press("Escape")
  page.all("button").find((b) => b.textContent === "Start again")?.click()
  frames(4)
  assert.deepEqual(shut(hook().match()), [wrong], "started again")
  page.press("Escape")
  page.all("button").find((b) => b.textContent === "Home")?.click()
  page.one(".play")?.click()
  frames(4)
  assert.deepEqual(shut(hook().match()), [wrong], "from the title")
  await settle()
  const next = open(Promise.resolve({ ok: true, save: { data: stored<Json>() as Json, revision: 0 } }))
  await next.settle()
  next.page.one(".play")?.click()
  next.frames(4)
  assert.deepEqual(shut(next.hook().match()), [wrong], "tomorrow")
})
test("the answer to a riddle is said at once and stored at once, and what follows cannot be lost, whatever the child does", async () => {
  for (const n of [0, 5, 13, 15]) {
    const { page, settle, frames, hook, stored } = riddled(n)
    await settle()
    page.one(".play")?.click()
    frames(4)
    const match = hook().match()
    const canvas = page.one(".stage") as FakeElement
    page.tap(canvas, centerOf(hook().grid(), riddleAnswer(n)))
    if (match.moves.length === 0) page.tap(canvas, centerOf(hook().grid(), riddleAnswer(n)))
    await settle()
    assert.deepEqual([stored<SaveData>()?.riddles[n], stored<SaveData>()?.games], [3, riddleRound(n) + 1], "before the birds have turned")
    assert.ok(Object.values(FOUND).flat().includes(page.one(".bubble")?.textContent ?? ""))
    for (let i = 0; i < 200 && !page.one(".match-card"); i++) {
      page.tap(canvas, centerOf(hook().grid(), match.state.moves[0] ?? 0))
      page.press("u")
      frames(0.25)
    }
    assert.match(page.one(".match-card")?.className ?? "", /\bwon\b/)
    assert.equal(match.over, match.side)
    assert.match(page.one(".told-row")?.textContent ?? "", /You found the place at once/)
    assert.equal(stored<SaveData>()?.games, riddleRound(n) + 1, "counted once")
  }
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
test("a press on a lit place is answered in the next frame that is drawn, before the finger lifts", async () => {
  // No lesson: its hand would have shown the same line already.
  const { page, settle, frames, hook, drawn } = open(Promise.resolve({ ok: true, save: { data: later((x) => {
    x.seen = 3
  }), revision: 0 } }))
  await settle()
  page.one(".play")?.click()
  frames(5)
  const [match, grid] = [hook().match(), hook().grid()]
  assert.equal(match.mine, true)
  const canvas = page.one(".stage") as FakeElement
  const cell = match.state.moves[0] as number
  // The preview draws a line to each bird that would turn: strokes that were not there the frame before.
  const strokes = () => {
    const from = drawn.length
    frames(1 / 60)
    return drawn.slice(from).join().split("beginPath,moveTo,lineTo,stroke").length
  }
  const before = strokes()
  let pressed = 0
  page.tap(canvas, centerOf(grid, cell), () => {
    pressed = strokes()
  })
  assert.ok(pressed > before, `${before} lines before, ${pressed} in the frame after the press`)
  assert.equal(match.moves.length, 2, "and it lands as the finger lifts")
})
test("a whole session with keys alone: a match, a hint, a take-back, the menu, a page, a riddle missed and found, and home", async () => {
  const { page, of, settle, frames, hook } = riddled(4, (s) => {
    s.going = [{ stop: 0, wilds: 0, round: 0, match: { seed: 5, side: 1, ease: 0, moves: [], undone: 0, hints: 0 } }]
    s.seen = 3
  })
  await settle()
  const key = (k: string) => {
    page.press(k)
    frames(0.05)
  }
  /** As a child who has looked at the screen that came: a quicker press falls (parts/input, `Settle`). */
  const seen = () => new Promise((resolve) => setTimeout(resolve, 500))
  /** With the arrows to this niche, and Enter. */
  const land = (cell: number) => {
    const at = () => hook().at()
    const { w } = hook().match().state.board
    for (let i = 0; i < 40 && at() !== cell; i++) {
      const [dx, dy] = [(cell % w) - (at() % w), Math.floor(cell / w) - Math.floor(at() / w)]
      key(dy > 0 ? "ArrowDown" : dy < 0 ? "ArrowUp" : dx > 0 ? "ArrowRight" : "ArrowLeft")
    }
    assert.equal(at(), cell, "the arrows reach it")
    const n = hook().match().moves.length
    for (let i = 0; i < 2 && hook().match().moves.length === n; i++) key("Enter")
    assert.equal(hook().match().moves.length, n + 1)
  }
  const wait = () => {
    for (let i = 0; i < 80 && hook().match().over === null && !(hook().match().mine && hook().ready()); i++) frames(0.1)
  }
  key("Enter")
  frames(1)
  assert.equal(of("round.begin").length, 1)
  wait()
  key("h")
  frames(3)
  assert.equal(hook().match().hints, 1)
  land(hook().match().state.moves[0] as number)
  key("u")
  assert.equal(hook().match().undone, 1)
  key("Escape")
  assert.ok(page.one(".sheet-card"))
  await seen()
  key("Enter")
  frames(0.5)
  assert.equal(page.one(".sheet")?.hidden, true, "Keep going comes first")
  while (hook().match().over === null) {
    wait()
    if (hook().match().over === null) land(hook().match().state.moves[0] as number)
  }
  frames(8)
  assert.ok(page.one(".match-card"))
  assert.match(page.focused?.className ?? "", /primary/)
  await seen()
  // Back to the title, and to a page and back.
  page.press("Escape")
  if (!page.one(".play")) page.all("button").find((b) => b.getAttribute("aria-label") === "Home")?.click()
  frames(0.5)
  ;(page.one(".tile.feathers") as FakeElement).focus()
  await seen()
  key("Enter")
  assert.ok(page.one(".feathers-grid"))
  await seen()
  key("Escape")
  assert.ok(page.one(".play"))
  // The next is a riddle: a wrong place, and then the answer.
  hook().start(RIDDLE_STOP, riddleRound(4))
  frames(4)
  const answer = riddleAnswer(4)
  land(hook().match().state.moves.find((m) => m !== answer) as number)
  frames(8)
  assert.equal(hook().match().moves.length, 0)
  land(answer)
  for (let i = 0; i < 100 && !page.one(".match-card"); i++) frames(0.3)
  assert.match(page.one(".match-card")?.className ?? "", /\bwon\b/)
  await seen()
  key("Enter")
  frames(1)
  assert.equal(page.one(".match-card"), null, "and Enter leads on")
})
