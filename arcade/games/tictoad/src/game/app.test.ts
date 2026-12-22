// The game itself, on a page with no browser: what a quick child, a held key,
// a double tap and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { fakeArcade, type FakeOptions } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { PONDS } from "../core/ponds.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"

type State = { pond: number; turn: 1 | 2; winner: number; moves: number[]; legal: number[]; busy: boolean; lens: number }
type Hook = { win: () => void; start: (pond: number) => void; at: (cell: number) => { x: number; y: number }; state: () => State | null }

/** `drawn`: what the drawing was asked for that is not a number: a hidden fault. */
function open(load?: Promise<LoadResult>, options: FakeOptions = {}) {
  const page = fakePage()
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
  release(saved({ wins: [11, 11, 3, 0, 0, 0, 0, 0], pond: 2, hat: "leaf", gifts: ["hat:leaf"], lost: { sinking: 1, big: 1 } }))
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.equal(title(), "Wide Pond")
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
    assert.equal(stored<SaveData>()?.game, null)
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
