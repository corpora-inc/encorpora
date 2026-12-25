// The game itself, on a page with no browser: what a quick child, a held key,
// a double tap and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { fakeArcade, type FakeOptions } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { type Player, playGame, PondGame, PONDS } from "../core/ponds.ts"
import { HANDS } from "../sim/trying.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"

type State = { pond: number; turn: 1 | 2; winner: number; moves: number[]; legal: number[]; busy: boolean; lens: number; lesson: boolean; wants: number[]; hint: number }
type Hook = { win: () => void; start: (pond: number) => void; at: (cell: number) => { x: number; y: number; s: number }; state: () => State | null }

/** `drawn`: what the drawing was asked for that is not a number: a hidden fault. */
function open(load?: Promise<LoadResult>, options: FakeOptions = {}, [innerWidth, innerHeight]: readonly [number, number] = [390, 844]) {
  // Chance from a seed: the page deals the same games every time a test runs.
  const rng = new Rng(20261223)
  Math.random = () => rng.next()
  const page = fakePage()
  Object.assign(globalThis.window, { innerWidth, innerHeight })
  const g: unknown = new Proxy(() => {}, {
    get: (_, name) => (...args: unknown[]) => {
      if (name !== "createLinearGradient") for (const a of args) if (typeof a === "number") assert.ok(Number.isFinite(a), `${String(name)}(${args.join()})`)
      return { width: 10, addColorStop: () => {} }
    },
    set: () => true,
  })
  FakeElement.prototype.getContext = () => g as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade(options)
  if (load) {
    // The host's own load answers when `load` does, and holds what it brings.
    const real = fake.arcade.saves.load.bind(fake.arcade.saves)
    fake.arcade.saves.load = async () => {
      fake.answers.load.push(await load)
      return real()
    }
  }
  // One clock: what is measured in the page's time passes with the frames.
  let now = 10_000
  performance.now = () => now
  const frames = (seconds: number) => {
    now += seconds * 1000
    fake.frames(seconds)
  }
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const hook = () => (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  const canvas = page.one("canvas") as FakeElement
  const state = () => hook().state() as State
  /** A finger on a pad. */
  const tap = (cell: number) => page.tap(canvas, hook().at(cell))
  /** Until it is the child's turn, or over. */
  const wait = () => {
    for (let i = 0; i < 200 && state().winner === 0 && (state().turn === 2 || state().busy); i++) frames(0.05)
  }
  return { ...fake, frames, page, settle, title: () => page.one(".hud-title")?.textContent, hook, state, tap, wait }
}
const saved = (more: Partial<SaveData>) => ({ ok: true as const, save: { data: { ...SAVE.empty(), ...more } as unknown as Json, revision: 3 } })

test("Play tapped before the save has come goes to the child's own pond, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, title, stored } = open(new Promise((resolve) => (release = resolve)))
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  release(saved({ wins: [11, 11, 3, 0, 0, 0, 0, 0], shares: [0, 0, 0, 1, 1, 1, 1, 1], lost: { wide: 1 }, pond: 2, hat: "leaf", gifts: ["hat:leaf"] }))
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.equal(title(), "Sinking Pond")
  assert.ok(!stored<SaveData>() || (stored<SaveData>()?.hat === "leaf" && stored<SaveData>()?.wins[2] === 3))
})

test("the winning pad pressed and time up a moment later: the win is kept", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8]) {
    const { page, of, settle, stored, emit, frames, hook } = open()
    await settle()
    page.one(".play")?.click()
    hook().win()
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(stored<SaveData>()?.wins[0], 1, `${wait} s`)
    assert.equal(stored<SaveData>()?.left.length, 0)
    assert.deepEqual(of("round.end").map((c) => c.input), [1])
    assert.ok(page.one(".end-card"))
  }
})

test("a double tap is one move, and the toad answers it once", async () => {
  const { page, settle, frames, state, tap, wait } = open()
  await settle()
  page.one(".play")?.click()
  frames(1)
  tap(4)
  tap(4)
  tap(0)
  assert.deepEqual(state().moves, [4])
  wait()
  assert.equal(state().moves.length, 2)
  assert.equal(state().turn, 1)
})

test("a pad pressed while the toad's tongue is still out is played as it lands; one pressed while it thinks is not", async () => {
  const { page, settle, frames, state, tap } = open()
  await settle()
  page.one(".play")?.click()
  frames(1)
  tap(4)
  frames(0.1)
  tap(state().legal[0] as number)
  for (let i = 0; i < 200 && !state().busy; i++) frames(0.02)
  assert.equal(state().moves.length, 2, "nothing from the tap made while it thought")
  const next = state().legal[1] as number
  tap(next)
  assert.equal(state().moves.length, 2)
  frames(0.3)
  assert.deepEqual([state().moves.length, state().moves[2]], [3, next])
})

test("at the Moon Pond a run is not kept by starting again", async () => {
  for (const [run, offered] of [[0, true], [5, false]] as const) {
    const { page, settle } = open(Promise.resolve(midway(7, [0], { run, best: 9 })))
    await settle()
    page.one(".play")?.click()
    page.press("Escape")
    assert.equal(page.one(".sheet")?.textContent.includes("Start again"), offered)
    assert.equal(page.one(".hud-left")?.textContent.includes("Run 5, best 9"), !offered)
  }
})

test("a double tap on Play starts a game and sets nothing down; the next tap does", async () => {
  const { page, of, settle, frames, hook, state, tap } = open()
  await settle()
  const canvas = page.one("canvas") as FakeElement
  // On the water of the title, where the middle pad comes up. The first tap finds out where that is.
  page.tap(canvas, { x: 195, y: 420 })
  const at = hook().at(4)
  page.press("Escape")
  page.one(".sheet")?.querySelectorAll("button").find((b) => b.textContent === "Home")?.click()
  frames(1)
  page.tap(canvas, at)
  frames(0.15)
  page.tap(canvas, at)
  assert.equal(of("round.begin").length, 2)
  assert.deepEqual(state().moves, [])
  frames(0.6)
  tap(4)
  assert.deepEqual(state().moves, [4])
})

test("a thumb still tapping does not press the card that has just come up", async () => {
  const { page, of, settle, frames, hook } = open()
  await settle()
  page.one(".play")?.click()
  hook().win()
  frames(1.55)
  page.tap(page.one("canvas") as FakeElement, { x: 200, y: 400 })
  frames(0.15)
  const again = page.one(".round-card")?.querySelector(".primary") as FakeElement
  assert.ok(again)
  page.tap(again, { x: 200, y: 400 })
  assert.equal(of("round.begin").length, 1, "too soon after the card came")
  frames(1)
  page.tap(again, { x: 200, y: 400 })
  assert.equal(of("round.begin").length, 2, "and a moment later it does")
})

test("Enter held from the title starts one game, plays nothing and passes no card", async () => {
  const { page, of, settle, frames, hook, state } = open()
  await settle()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter")
  held()
  assert.equal(state().moves.length, 0)
  hook().win()
  frames(2)
  held()
  assert.ok(page.one(".round-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})

test("a game left for the title is there again, with its toad's answer", async () => {
  const { page, settle, frames, state, tap, wait, title } = open()
  await settle()
  page.one(".play")?.click()
  frames(1)
  tap(4)
  wait()
  const { moves } = state()
  page.press("Escape")
  const home = page.one(".sheet")?.querySelectorAll("button").find((b) => b.textContent === "Home")
  home?.click()
  assert.ok(page.one(".play"))
  page.one(".play")?.click()
  assert.equal(title(), "Home Pond")
  assert.deepEqual(state().moves, moves)
})

test("every pond is played by finger to its end, in motion and without, and every number drawn is one", async () => {
  for (const reducedMotion of [false, true])
    for (const [i, p] of PONDS.entries()) {
      const { page, settle, frames, hook, state, tap, wait } = open(undefined, { settings: { reducedMotion } })
      await settle()
      hook().start(i)
      if (i > 0) {
        assert.ok(state().lesson, `${p.id}: its rule is shown`)
        frames(2)
        page.one(".sheet")?.querySelector(".primary")?.click()
      }
      frames(1)
      for (let k = 0; k < 90 && state().winner === 0; k++) {
        wait()
        if (state().winner !== 0) break
        frames(0.5)
        const cell = state().legal[(k * 7) % state().legal.length] as number
        if (p.rules.nine && state().lens < 0) {
          tap(cell)
          frames(0.5)
        }
        const before = state().moves.length
        tap(cell)
        assert.ok(state().moves.length > before, `${p.id}: a pad that can be played was pressed, and nothing came of it`)
      }
      assert.notEqual(state().winner, 0, p.id)
      frames(2.5)
      assert.ok(page.one(".round-card"), p.id)
    }
})

test("every page opens and closes, and a look is worn", async () => {
  const { page, settle, stored } = open(Promise.resolve(saved({ gifts: ["hat:crown"], games: 30, wins: [12, 12, 12, 12, 12, 1, 0, 0] })))
  await settle()
  for (const [tile, screen] of [[".ponds", ".levels"], [".pebbles", ".pages"], [".looks", ".look-grid"]] as const) {
    page.one(tile)?.click()
    assert.ok(page.one(screen), screen)
    page.press("Escape")
    assert.ok(page.one(".play"))
  }
  page.one(".looks")?.click()
  page.all(".tab")[1]?.click()
  page.all(".look").find((l) => l.textContent.includes("Crown"))?.click()
  await settle()
  assert.equal(stored<SaveData>()?.hat, "crown")
})

test("the game plays itself when the check asks", async () => {
  const { settle, frames, of } = open(undefined, { settings: { pilot: true } })
  await settle()
  frames(90)
  assert.ok(of("round.end").length >= 3, String(of("round.end").length))
})

/** A save with one game in the middle at a pond, everything met. */
const midway = (pond: number, moves: number[], more: Partial<SaveData> = {}) => saved({ games: 10, seen: 1023, moons: 127, pond, wins: PONDS.map(() => 1), left: [{ pond, first: 1, match: { seed: 7, side: 0, ease: 0, moves, undone: 0, hints: 0 } }], ...more })

test("the toad's eyes are on every pad where it could win, a finger's width from any other, at 320 wide", async () => {
  // Every way for two snails and one gap to stand, the child to play.
  const seen = new Map<number, { x: number; y: number }>()
  for (const [moves, wants] of [
    [[4, 0, 5, 3], [6]], [[1, 0, 5, 6], [3]], [[1, 3, 5, 6], [0]], [[0, 2, 3, 8], [5]], [[0, 5, 3, 8], [2]], [[0, 2, 3, 5], [8]], [[0, 7, 3, 8], [6]], [[3, 0, 8, 2], [1]], [[0, 1, 3, 7], [4]], [[0, 1, 3, 4], [7]], [[1, 0, 7, 4, 3, 2], [6, 8]],
  ] as const) {
    const { page, settle, frames, state, hook } = open(Promise.resolve(midway(0, [...moves])), {}, [320, 568])
    await settle()
    page.one(".play")?.click()
    assert.deepEqual(state().wants, [], "not before it has looked")
    frames(1)
    assert.deepEqual(state().wants, wants)
    for (const c of wants) seen.set(c, hook().at(c))
    frames(9)
    assert.deepEqual(state().wants, wants, "a sleepy toad keeps looking")
  }
  assert.equal(seen.size, 9)
  for (const [a, p] of seen) for (const [b, q] of seen) if (a !== b) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 44, `${a} and ${b}`)
})

test("a bright toad looks, and then hides it: watching is worth more than waiting", async () => {
  const { page, settle, frames, state } = open(Promise.resolve(midway(0, [4, 0, 5, 3], { wins: [11, 1, 1, 1, 1, 1, 1, 1] })))
  await settle()
  page.one(".play")?.click()
  frames(1)
  assert.deepEqual(state().wants, [6])
  frames(3)
  assert.deepEqual(state().wants, [])
})

test("waiting brings no hand, but to a child who keeps losing here, and then twice", async () => {
  for (const [lost, comes] of [[0, false], [3, true]] as const) {
    const { page, settle, frames, state, tap, wait } = open(Promise.resolve(midway(4, [12, 0], { lost: { big: lost } })))
    await settle()
    page.one(".play")?.click()
    let hands = 0
    for (let k = 0; k < 5 && state().winner === 0; k++) {
      frames(8)
      assert.equal(state().hint, -1)
      frames(12)
      if (state().hint >= 0) hands += 1
      tap(state().legal[k * 3] as number)
      wait()
    }
    assert.equal(hands, comes ? 2 : 0, `${lost} lost`)
  }
})

test("a basket missed says what is so, on the page, and one opened gives its look though time runs out", async () => {
  for (const outcome of ["incorrect", "correct"] as const) {
    const { page, settle, frames, hook, answers, stored, emit } = open(Promise.resolve(saved({ rests: 9, seen: 1023, games: 6 })))
    await settle()
    page.one(".play")?.click()
    hook().win()
    frames(3)
    answers.ask.push({ outcome, secondsAdded: 0 })
    page.one(".offer")?.click()
    await settle()
    const card = page.one(".moment-card") as FakeElement
    if (outcome === "incorrect") {
      assert.match(card.textContent, /Another will come by/)
      frames(3)
      assert.ok(page.one(".round-card"))
      assert.equal(page.one(".offer"), null, "it is gone, as was said")
      for (let k = 0; k < 4; k++) {
        page.one(".round-card")?.querySelector(".primary")?.click()
        page.one(".sheet")?.querySelector(".primary")?.click()
        frames(1)
        hook().win()
        frames(3)
      }
      assert.ok(page.one(".offer"), "and another came by")
    } else {
      emit("time-up")
      await settle()
      assert.equal(stored<SaveData>()?.gifts.length, 1)
      assert.ok(page.one(".end-card"))
    }
  }
})

test("time runs out before the card: what came is told by the next one", async () => {
  const { page, settle, frames, hook, emit, stored } = open()
  await settle()
  page.one(".play")?.click()
  hook().win()
  frames(0.5)
  emit("time-up")
  await settle()
  const kept = stored<SaveData>() as SaveData
  assert.ok(kept.news.includes("pond:1"))
  const next = open(Promise.resolve(saved({ ...kept, seen: 1023 })))
  await next.settle()
  next.page.one(".play")?.click()
  next.hook().win()
  next.frames(3)
  assert.match(next.page.one(".news")?.textContent ?? "", /Dragonfly Pond/)
})

test("the card tells as much as a phone has room for, and keeps the rest for the next", async () => {
  const news = ["trick:4", "pebble:corner", "guest:hedgehog", "pond:7"]
  for (const [size, wins, told] of [[[568, 276], 1, 2], [[320, 568], 14, 2], [[768, 1024], 1, 3]] as const) {
    const { page, settle, frames, hook, stored } = open(Promise.resolve(saved({ seen: 1023, games: 20, wins: [wins, 1, 1, 1, 1, 1, 1, 1], pebbles: 4095, news })), {}, size)
    await settle()
    hook().start(0)
    hook().win()
    frames(3)
    assert.equal(page.all(".new-thing").length, told, size.join())
    await settle()
    // A silver moth takes one of the places, and is not in the list.
    assert.equal(stored<SaveData>()?.news[0], news[wins === 14 ? told - 1 : told], "the next one waits")
  }
})

test("the longest lines and the fullest cards can be asked for, as tools/layout.ts does", async () => {
  const { page, settle, frames, hook } = open(Promise.resolve(saved({ seen: 1023, games: 20, wins: PONDS.map(() => 1), shares: [2, 0, 0, 0, 0, 0, 0, 0], ties: [1, 0, 0, 0, 0, 0, 0, 0], rests: 9, news: ["trick:4", "pebble:corner"], left: [{ pond: 0, first: 1, match: { seed: 1, side: 0, ease: 0, moves: [0, 1, 2, 4, 3, 5, 7, 6], undone: 0, hints: 0 } }] })))
  await settle()
  const T = hook() as unknown as { wordy: () => void; press: (cell: number) => void }
  T.wordy()
  hook().start(0)
  T.press(8)
  frames(3)
  for (const part of [".even", ".half", ".offer", ".new-thing"]) assert.ok(page.one(part), part)
  assert.equal(page.one(".card-side")?.querySelectorAll("button").length, 4)
  assert.equal(page.one(".card-title")?.textContent, "You both held on")
})

test("a full lantern's trick is seen on the row and again on the card, where it can be tapped, in motion and without", async () => {
  type Trick = { spin: number; stand: number; card: { spin: number; stand: number } | null }
  for (const reducedMotion of [false, true]) {
    const { page, settle, frames, hook } = open(Promise.resolve(saved({ seen: 1023, games: 20, pebbles: 4095, wins: [10, 1, 1, 1, 1, 1, 1, 1] })), { settings: { reducedMotion } })
    await settle()
    const trick = () => (hook() as unknown as { trick: () => Trick }).trick()
    const going = (t: { spin: number; stand: number } | null) => t !== null && (reducedMotion ? t.stand > 0 : t.spin < 1)
    hook().start(0)
    hook().win()
    frames(0.6)
    assert.ok(going(trick()), "on the row, before any card")
    frames(1.2)
    assert.ok(page.one(".round-card"))
    const button = page.one(".trick") as FakeElement
    assert.match(button.textContent, /New trick! Tap Dollop/)
    frames(3)
    assert.ok(!going(trick().card))
    button.click()
    frames(0.1)
    assert.ok(going(trick().card), "tapped, it does it again")
  }
})

test("a lost Nine Ponds is not covered by the lens when the phone is turned", async () => {
  // A game the toad wins, kept as it stood before its last move.
  const lost = Array.from({ length: 200 }, (_, seed) => playGame(PondGame.open(6, 1, 2, { seed, ease: 0 }), HANDS["first free"] as Player)).find((m) => m.board.winner === 2) as PondGame
  const { page, settle, frames, hook, state, wait } = open(Promise.resolve(saved({ seen: 1023, games: 20, pond: 6, wins: PONDS.map(() => 2), left: [{ pond: 6, first: 1, match: { ...lost.match.data(), moves: lost.match.moves.slice(0, -1) } }] })))
  await settle()
  hook().start(6)
  wait()
  assert.equal(state().winner, 2)
  assert.equal(state().turn, 1)
  Object.assign(globalThis.window, { innerWidth: 568, innerHeight: 276 })
  ;(hook() as unknown as { relayout: () => void }).relayout()
  assert.equal(state().lens, -1)
  frames(3)
  assert.ok(page.one(".fact"))
})

test("every card shows its board and says one thing that was so in its game", async () => {
  for (const [i] of PONDS.entries()) {
    const { page, settle, frames, hook, stored } = open(Promise.resolve(saved({ seen: 1023, moons: 127, games: 20, wins: PONDS.map(() => 2) })))
    await settle()
    hook().start(i)
    hook().win()
    frames(3)
    assert.ok(page.one(".board-art"))
    assert.ok((page.one(".fact")?.textContent.length ?? 0) > 5)
    assert.ok(page.one(".first-here"), "a way not yet won at this pond")
    await settle()
    assert.notEqual(stored<SaveData>()?.ways[i], 0)
  }
})

test("visitors who have not come are there as shapes", async () => {
  const { page, settle } = open()
  await settle()
  page.one(".pebbles")?.click()
  page.all(".tab")[1]?.click()
  assert.equal(page.all(".not-yet").length, 18)
  assert.equal(page.all(".blank").length, 0)
})

test("with reduced motion the toad's move is held to be seen", async () => {
  const { page, settle, frames, state, tap } = open(undefined, { settings: { reducedMotion: true } })
  await settle()
  page.one(".play")?.click()
  frames(1)
  tap(4)
  let held = 0
  for (let i = 0; i < 200 && state().turn === 2 || state().busy; i++) {
    frames(0.05)
    if (state().busy) held += 0.05
  }
  assert.ok(held >= 0.45, String(held))
})

test("on nine ponds the arrows stay where a blossom may go, and a window that grows needs no lens", async () => {
  const { page, settle, frames, state, hook, wait } = open(Promise.resolve(midway(6, [40, 36])))
  await settle()
  page.one(".play")?.click()
  wait()
  frames(0.5)
  assert.equal(state().lens, 0, "the board to play in is drawn large")
  for (const key of ["ArrowLeft", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp", "ArrowUp"]) {
    page.press(key)
    assert.equal(state().lens, 0, key)
  }
  Object.assign(globalThis.window, { innerWidth: 1280, innerHeight: 900 })
  ;(hook() as unknown as { relayout: () => void }).relayout()
  assert.equal(state().lens, -1)
})

test("a whole session by the keys alone: a game won, its trick, its basket, a page, a look, and the next pond", async () => {
  const { page, settle, frames, hook, state, wait, answers, of, stored } = open(Promise.resolve(saved({ seen: 1023, games: 20, pebbles: 4095, rests: 9, wins: [10, 1, 1, 1, 1, 1, 1, 1], pond: 0 })))
  await settle()
  const focused = () => globalThis.document.activeElement as unknown as FakeElement | null
  const go = () => {
    page.press("Enter")
    frames(0.8)
  }
  /** Tab to a button, as a child without a pointer does. */
  const to = (selector: string) => {
    const el = page.one(selector) as FakeElement
    assert.ok(el, selector)
    el.focus()
    assert.equal(focused(), el, selector)
    go()
  }
  assert.match(focused()?.className ?? "", /play/)
  go()
  assert.equal(state().pond, 0)
  // A pad by the arrows.
  page.press("ArrowLeft")
  page.press("Enter")
  assert.deepEqual(state().moves, [3])
  wait()
  hook().win()
  frames(5)
  assert.ok(page.one(".round-card"))
  to(".trick")
  answers.ask.push({ outcome: "correct", secondsAdded: 0 })
  to(".offer")
  await settle()
  frames(3)
  assert.ok(page.one(".round-card"), "back at the card by itself")
  assert.equal(stored<SaveData>()?.gifts.length, 1)
  page.press("Escape")
  const home = page.one(".card-actions")?.querySelectorAll("button")[0] as FakeElement
  if (page.one(".round-card")) {
    home.focus()
    go()
  }
  to(".tile.looks")
  assert.ok(page.one(".look-grid"))
  page.press("Escape")
  frames(0.8)
  to(".play")
  assert.equal(of("round.begin").length, 2)
})
