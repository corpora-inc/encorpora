// The pool in the hand, on a canvas that only takes notes: how soon it answers
// a finger, how much it draws when nobody touches it, and a key held down.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Board } from "../core/board.ts"
import { Game } from "../core/game.ts"
import { LEVELS, type LevelRef, levelSetup } from "../core/levels.ts"
import { carefulMove } from "../core/players.ts"
import { POOLS, SHAPES } from "../core/shapes.ts"
import { FRAMES, paper } from "./bench.ts"
import { computeLayout } from "./layout.ts"
import { PlayView } from "./play.ts"
import { Sound } from "./sound.ts"
import { Words } from "./words.ts"

test("a held Enter or Space places at most the piece it was pressed for", () => {
  for (const key of ["Enter", " "]) {
    const canvas = { addEventListener: () => {} } as unknown as HTMLCanvasElement
    const hooks = { onMove: () => {}, onOver: () => {}, flyTarget: () => ({ x: 0, y: 0 }), onLanded: () => {}, visitor: () => null }
    const looks = () => ({ pieces: {} as never, pool: {} as never, splash: "bubbles" as const })
    const view = new PlayView(canvas, {} as CanvasRenderingContext2D, new Sound(), hooks, looks, new Words())
    const game = new Game(levelSetup(LEVELS[7] as LevelRef))
    view.game = game
    const press = (repeat: boolean) => view.key({ key, repeat } as KeyboardEvent)
    press(false)
    for (let i = 0; i < 30; i++) press(true)
    assert.equal(game.moves, 0, "picked up, and held")
    press(false)
    for (let i = 0; i < 30; i++) press(true)
    assert.equal(game.moves, 1)
  }
})

test("the first frame after a press shows the piece lifted, and the first after a drop shows it landed", () => {
  const { view, game, canvas, frame } = paper(new Game(levelSetup(LEVELS[7] as LevelRef)))
  for (let i = 0; i < 90; i++) frame()
  let before = frame()
  while (!before.drew) before = frame()
  const m = carefulMove(game)
  assert.ok(m)
  const aim = view.aim(m[0], m[1], m[2], true)
  assert.ok(aim)
  canvas.fire("pointerdown", aim.from.x, aim.from.y)
  const lifted = frame()
  assert.ok(lifted.drew, "drawn on the very next frame")
  assert.ok(lifted.tiles.some((t) => !before.tiles.includes(t)), "and the piece has moved in it")
  for (let i = 1; i <= 12; i++) {
    canvas.fire("pointermove", aim.from.x + ((aim.to.x - aim.from.x) * i) / 12, aim.from.y + ((aim.to.y - aim.from.y) * i) / 12)
    assert.ok(frame().drew, "each move of the finger is drawn on the next frame")
  }
  canvas.fire("pointerup", aim.to.x, aim.to.y)
  assert.equal(game.moves, 1, "placed as the finger lifts, not after a show")
  assert.ok(frame().drew)
})

test("with nobody touching it the pool draws 24 times a second, then 12; with less motion asked for, not at all", () => {
  const { view, frame } = paper(new Game(levelSetup(LEVELS[7] as LevelRef)))
  const second = () => Array.from({ length: 60 }, frame).filter((f) => f.drew).length
  second()
  second()
  const awake = second()
  assert.ok(awake >= 20 && awake <= 25, `${awake}`)
  for (let i = 0; i < 21; i++) second()
  const dozing = second()
  assert.ok(dozing >= 10 && dozing <= 13, `${dozing}`)
  view.calm = true
  second()
  assert.equal(second(), 0)
})

/** A finger's middle stays this far inside the glass and the safe area: less, and a real thumb slips off. */
const THUMB = 8

test("a finger can put every piece in every cell it fits, at every size, without leaving the safe area", () => {
  for (const frame of FRAMES) {
    const [w, h, inset] = frame
    for (const [cols, rows] of [[6, 6], [7, 7], [8, 8], [10, 10]] as const) {
      const game = new Game({ mode: "endless", board: new Board(cols, rows), goals: [], budget: null, pool: POOLS.full, seed: 1 })
      const { view, canvas } = paper(game, frame)
      for (const shape of SHAPES) {
        game.tray = [shape.id, shape.id, shape.id]
        for (let y = 0; y + shape.h <= rows; y++) {
          for (let x = 0; x + shape.w <= cols; x++) {
            const at = `${w}x${h}, ${cols}x${rows}: ${shape.name} at ${x},${y}`
            const aim = view.aim(2, x, y, true)
            assert.ok(aim)
            const { to } = aim
            assert.ok(to.x >= inset.left + THUMB && to.x <= w - inset.right - THUMB && to.y >= inset.top + THUMB && to.y <= h - inset.bottom - THUMB, `${at}: the finger would be at ${to.x},${to.y}`)
            canvas.fire("pointerdown", aim.from.x, aim.from.y)
            canvas.fire("pointermove", (aim.from.x + to.x) / 2, (aim.from.y + to.y) / 2)
            canvas.fire("pointermove", to.x, to.y)
            assert.deepEqual(view.held, { x, y }, at)
            canvas.fire("pointercancel", to.x, to.y)
          }
        }
      }
    }
  }
})

test("a finger dragged down to the edge of the glass drops the piece in the bottom row; the piece always follows the finger down", () => {
  const tried: string[] = []
  for (const frame of FRAMES.filter(([w, h]) => w > h * 1.15)) {
    const [w, h, inset] = frame
    // Only where the pool runs down to the edge: with room under it, a finger that far down has left the pool.
    const { board, cell } = computeLayout(w, h, inset, 6, 6)
    if (h - inset.bottom - (board.y + board.h) > cell / 2) continue
    tried.push(`${w}x${h}`)
    for (const shape of SHAPES) {
      const game = new Game({ mode: "endless", board: new Board(6, 6), goals: [], budget: null, pool: POOLS.full, seed: 1 })
      game.tray = [shape.id, shape.id, shape.id]
      const { view, canvas, moves } = paper(game, frame)
      const aim = view.aim(0, 1, 6 - shape.h, true)
      assert.ok(aim)
      canvas.fire("pointerdown", aim.from.x, aim.from.y)
      let last = -1
      for (let y = 0; y < h - inset.bottom; y++) {
        canvas.fire("pointermove", aim.to.x, y)
        if (!view.held) continue
        assert.ok(view.held.y >= last, `${w}x${h}: ${shape.name} went up as the finger went down`)
        last = view.held.y
      }
      canvas.fire("pointerup", aim.to.x, h - inset.bottom - 1)
      assert.equal(moves[0]?.y, 6 - shape.h, `${w}x${h}: ${shape.name}`)
    }
  }
  for (const size of ["568x276", "667x331", "800x360", "832x384"]) assert.ok(tried.includes(size), size)
})

test("a second finger on the tray, or a key, does not take the piece from the first", () => {
  const { view, canvas, moves, game } = paper(new Game(levelSetup(LEVELS[7] as LevelRef)))
  const m = carefulMove(game)
  assert.ok(m)
  const aim = view.aim(m[0], m[1], m[2], true)
  const other = view.aim((m[0] + 1) % 3, 0, 0, true)
  assert.ok(aim && other)
  canvas.fire("pointerdown", aim.from.x, aim.from.y, 1)
  canvas.fire("pointermove", aim.to.x, aim.to.y, 1)
  const held = view.held
  assert.deepEqual(held, { x: m[1], y: m[2] })
  canvas.fire("pointerdown", other.from.x, other.from.y, 2)
  canvas.fire("pointermove", other.from.x, other.from.y - 60, 2)
  view.key({ key: "1", repeat: false } as KeyboardEvent)
  assert.deepEqual(view.held, held)
  canvas.fire("pointerup", other.from.x, other.from.y - 60, 2)
  assert.equal(moves.length, 0)
  canvas.fire("pointerup", aim.to.x, aim.to.y, 1)
  assert.deepEqual(moves.map((r) => [r.slot, r.x, r.y]), [[...m]])
})
