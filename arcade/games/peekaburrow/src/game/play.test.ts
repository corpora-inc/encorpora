// The hill on the canvas, driven without one: what a tap or a key does, what
// may cover a picture, and how long a miss stays open.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Game, type Setup } from "../core/game.ts"
import { type Way, WAYS } from "../core/ways.ts"
import { CHEER_WAIT, PlayView, type Stage } from "./play.ts"
import type { Sound } from "./sound.ts"

const quiet = new Proxy({}, { get: () => () => {} }) as Sound
const setupOf = (more: Partial<Setup> = {}): Setup => ({ cells: 12, group: 2, set: "folk", near: 0, twists: {}, hello: 0, seed: 5, lanterns: null, versus: false, ...more })

function hill(more: Partial<Setup> = {}, stage: Partial<Stage> = {}, settle = 1) {
  const canvas = { clientWidth: 390, clientHeight: 844, width: 0, height: 0 } as unknown as HTMLCanvasElement
  const view = new PlayView(canvas, {} as never, quiet, { onTurned() {}, onStir() {}, onDim() {}, onCheer() {} }, () => ({ doors: "painted", hill: "green", welcome: "petals", trip: () => WAYS[0] as Way }))
  const game = new Game(setupOf(more))
  view.interactive = true
  view.setGame(game, { look: "meadow", host: 0, ...stage })
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) view.update(1 / 60)
  }
  run(settle)
  const other = (card: number) => game.closed().find((c) => game.mateOf[c] !== game.mateOf[card]) as number
  const tap = (card: number) => {
    const at = view.doorAt(card)
    return view.touch(at.x, at.y)
  }
  return { view, game, run, other, tap }
}

test("a miss stays long enough for a six-year-old to look, and a tap still closes it at once", () => {
  const { view, game, run, other } = hill()
  view.open(0)
  run(0.4)
  view.open(other(0))
  run(1.6)
  assert.ok(view.missShowing, "still open 1.6 s after the second door")
  run(0.4)
  assert.ok(!view.missShowing, "shut by 2 s")
  view.open(0)
  view.open(other(0))
  run(0.3)
  const next = game.closed().find((c) => c !== 0 && c !== other(0)) as number
  view.open(next)
  assert.ok(!view.missShowing)
  assert.deepEqual(game.open, [next])
})

test("a friend's badge never covers the picture it has opened", () => {
  const { view, run } = hill({ versus: true })
  view.paw = { x: 40, y: 780, card: 4, t: 0, folk: 7 }
  run(1)
  view.open(4)
  run(1)
  const badge = view.badge
  assert.ok(badge)
  const at = view.doorAt(4)
  // The picture stands in an oval in the middle of the doorway.
  const dx = Math.max(0, Math.abs(badge.x - at.x) - badge.r)
  const dy = Math.max(0, Math.abs(badge.y - at.y) - badge.r)
  assert.ok((dx / (view.layout.dw * 0.42)) ** 2 + (dy / (view.layout.dh * 0.42)) ** 2 >= 1, `badge at ${badge.x - at.x}, ${badge.y - at.y}`)
})

test("the teaching hand never lies over an open picture", () => {
  const { view, run, other } = hill()
  const wrong = other(0)
  view.open(0)
  run(0.5)
  view.open(wrong)
  view.hand = 0
  run(0.4)
  assert.equal(view.handShown, false, "during a miss")
  run(2.2)
  assert.equal(view.handShown, true, "once the doors are shut")
})

test("while doors wait to trade places, Enter opens the door that is drawn there", () => {
  let tried = 0
  for (let seed = 1; seed < 60; seed++) {
    const { view, game, run, other } = hill({ seed, twists: { swap: { every: 1, size: 3 } } })
    view.open(0)
    run(0.3)
    view.open(other(0))
    run(0.3)
    for (let cell = 0; cell < 12; cell++) {
      // Whoever is drawn at this cell now.
      const drawn = game.at.findIndex((_, c) => {
        const p = view.doorAt(c)
        const q = view.cellAt(cell)
        return Math.hypot(p.x - q.x, p.y - q.y) < 2
      })
      if (drawn < 0 || game.at[drawn] === cell) continue
      tried += 1
      view.focus = cell
      view.key("Enter")
      assert.deepEqual(game.open, [drawn], `seed ${seed}, cell ${cell}`)
      break
    }
  }
  assert.ok(tried > 20)
})

test("the second tap of a double tap on Play opens no door; a moment later a tap does", () => {
  const { game, run, tap } = hill({ hello: 2.2 }, {}, 0.15)
  assert.equal(tap(0), false)
  assert.deepEqual(game.open, [])
  run(0.6)
  assert.equal(tap(0), true)
})

test("on the very first hill the good morning is seen to its end", () => {
  const { view, game, run, tap } = hill({ hello: 2.2 }, { teach: true }, 1.2)
  tap(0)
  view.key("Enter")
  assert.deepEqual(game.open, [])
  assert.ok(view.opened(5), "every door is still open")
  run(2)
  assert.equal(tap(0), true)
})

test("a double tap on the door that missed does not begin the next turn with it", () => {
  const { view, game, run, other, tap } = hill()
  tap(0)
  run(0.5)
  const wrong = other(0)
  tap(wrong)
  run(0.15)
  tap(wrong)
  view.focus = game.at[wrong] as number
  view.key("Enter")
  assert.deepEqual(game.open, [])
  assert.ok(view.missShowing)
  run(0.5)
  tap(wrong)
  assert.deepEqual(game.open, [wrong], "after that it is meant")
})

/** A hill where a trade is due and not yet shown. */
function trading() {
  for (let seed = 1; seed < 60; seed++) {
    const h = hill({ seed, twists: { swap: { every: 1, size: 2 } } })
    h.view.open(0)
    h.run(0.3)
    h.view.open(h.other(0))
    h.run(0.2)
    if (h.view.unshown) return h
  }
  throw new Error("no hill traded")
}

test("turning the phone while doors wait to trade places loses none of the walk", () => {
  const { view, game, run } = trading()
  const before = game.at.map((_, c) => view.cellOf(c))
  view.resize(1, { top: 0, right: 0, bottom: 0, left: 0 })
  assert.deepEqual(game.at.map((_, c) => view.cellOf(c)), before, "each stands where it stood")
  run(2.3)
  assert.ok(view.walking, "and then they walk")
  view.resize(1, { top: 0, right: 0, bottom: 0, left: 0 })
  assert.ok(view.walking, "turned in the middle of it, they walk on")
  run(1.5)
  assert.deepEqual(game.at.map((_, c) => view.cellOf(c)), game.at)
})

test("a hill left before doors were seen to trade comes back with them where they were, and then they walk", () => {
  const { view, game } = trading()
  const shown = view.unshown as number[]
  const back = new Game(game.setup)
  assert.ok(back.restore(game.toData()))
  const again = hill({}, {}, 0)
  again.view.setGame(back, { look: "meadow", host: 0, shown, again: 2 })
  assert.deepEqual(back.at.map((_, c) => again.view.cellOf(c)), back.at.map((_, c) => shown.indexOf(c)))
  assert.equal(again.tap(back.closed()[0] as number), false, "no door opens before that")
  again.run(1)
  assert.ok(again.view.walking)
  again.run(1.3)
  assert.deepEqual(back.at.map((_, c) => again.view.cellOf(c)), back.at)
  assert.ok(back.closed().every((c) => again.view.opened(c)), "then every door opens, to look again")
  again.run(3)
  assert.ok(back.closed().every((c) => !again.view.opened(c)))
})

test("a full hill has its moment: every home cheers in turn, then all at once, before it is over", () => {
  for (const cells of [6, 36]) {
    const told: number[] = []
    const canvas = { clientWidth: 390, clientHeight: 844, width: 0, height: 0 } as unknown as HTMLCanvasElement
    const view = new PlayView(canvas, {} as never, quiet, { onTurned() {}, onStir() {}, onDim() {}, onCheer: (i) => told.push(i) }, () => ({ doors: "painted", hill: "green", welcome: "petals", trip: () => WAYS[0] as Way }))
    const game = new Game(setupOf({ cells, set: "folk" }))
    view.setGame(game, { look: "meadow", host: 0 })
    for (let c = 0; c < cells; c++) view.open(c)
    assert.equal(game.over, "done")
    const seconds = view.celebrate()
    assert.ok(seconds > 2 && seconds < 3.7, `${cells} doors: ${seconds}`)
    for (let t = 0; t < seconds; t += 1 / 60) view.update(1 / 60)
    assert.deepEqual(told, Array.from({ length: cells / 2 + 1 }, (_, i) => i))
  }
})

test("it is the homes that cheer, whichever door each pair chose to live behind", () => {
  const { view, game } = hill({ cells: 6 })
  for (const [a, b] of [[0, 1], [3, 2], [5, 4]] as const) {
    view.open(a)
    view.open(b)
  }
  assert.equal(game.over, "done")
  assert.deepEqual([...view.homes()].sort(), [1, 2, 4], "the second door opened is the one they live behind")
})

test("however a family goes home, it is home before the homes cheer, and the card does not wait longer for it", () => {
  for (const way of WAYS) {
    const canvas = { clientWidth: 390, clientHeight: 844, width: 0, height: 0 } as unknown as HTMLCanvasElement
    const view = new PlayView(canvas, {} as never, quiet, { onTurned() {}, onStir() {}, onDim() {}, onCheer() {} }, () => ({ doors: "painted", hill: "green", welcome: "petals", trip: () => way }))
    view.setGame(new Game(setupOf()), { look: "meadow", host: 0 })
    view.open(0)
    view.open(1)
    for (let t = 0; t < CHEER_WAIT; t += 1 / 60) view.update(1 / 60)
    assert.ok(view.settled, way.name)
  }
})
