// The pool in the hand, on a canvas that only takes notes: how soon it answers
// a finger, how much it draws when nobody touches it, and a key held down.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Game } from "../core/game.ts"
import { LEVELS, type LevelRef, levelSetup } from "../core/levels.ts"
import { carefulMove } from "../core/players.ts"
import { PlayView } from "./play.ts"
import { PIECE_SKINS, POOL_SKINS } from "./skins.ts"
import { Sound } from "./sound.ts"
import { Words } from "./words.ts"

test("a held Enter or Space places at most the piece it was pressed for", () => {
  for (const key of ["Enter", " "]) {
    const canvas = { addEventListener: () => {} } as unknown as HTMLCanvasElement
    const hooks = { onMove: () => {}, onOver: () => {}, flyTarget: () => ({ x: 0, y: 0 }), onLanded: () => {}, visitor: () => null }
    const looks = () => ({ pieces: {} as never, pool: {} as never, splash: "bubbles" as const })
    const view = new PlayView(canvas, {} as CanvasRenderingContext2D, new Sound(() => null, () => false), hooks, looks, new Words())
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

/** A canvas and its context that write down each call. */
function paper() {
  const calls: { name: string; args: unknown[] }[] = []
  const make = (keep: boolean) => {
    const listeners = new Map<string, (e: unknown) => void>()
    const context: unknown = new Proxy({} as Record<string, unknown>, {
      get: (target, name: string) => {
        if (name in target) return target[name]
        return (...args: unknown[]) => {
          if (keep) calls.push({ name, args })
          if (name === "measureText") return { width: 10 }
          return name.startsWith("create") ? { addColorStop: () => {} } : undefined
        }
      },
      set: (target, name: string, value) => {
        target[name] = value
        return true
      },
    })
    return {
      width: 0,
      height: 0,
      getContext: () => context,
      addEventListener: (type: string, f: (e: unknown) => void) => listeners.set(type, f),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
      setPointerCapture: () => {},
      fire: (type: string, x: number, y: number) => listeners.get(type)?.({ pointerId: 1, pointerType: "touch", button: 0, clientX: x, clientY: y, preventDefault: () => {} }),
    }
  }
  ;(globalThis as { document?: unknown }).document = { createElement: () => make(false) }
  const canvas = make(true)
  const hooks = { onMove: () => {}, onOver: () => {}, flyTarget: () => ({ x: 0, y: 0 }), onLanded: () => {}, visitor: () => null }
  const looks = () => ({ pieces: PIECE_SKINS[0] as (typeof PIECE_SKINS)[number], pool: POOL_SKINS[0] as (typeof POOL_SKINS)[number], splash: "bubbles" as const })
  const view = new PlayView(canvas as unknown as HTMLCanvasElement, canvas.getContext() as CanvasRenderingContext2D, new Sound(() => null, () => false), hooks, looks, new Words())
  const game = new Game(levelSetup(LEVELS[7] as LevelRef))
  view.setGame(game, "shallows")
  view.resize(390, 844, 1, { top: 47, right: 0, bottom: 34, left: 0 })
  /** One turn of the game's loop; whether it drew, and where each small picture went. */
  const frame = () => {
    calls.length = 0
    view.update(1 / 60)
    view.tick()
    view.draw()
    return { drew: calls.length > 0, tiles: calls.filter((c) => c.name === "drawImage" && c.args.length === 5).map((c) => c.args.slice(1).map((n) => Math.round(Number(n))).join()) }
  }
  return { view, game, canvas, frame }
}

test("the first frame after a press shows the piece lifted, and the first after a drop shows it landed", () => {
  const { view, game, canvas, frame } = paper()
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
  const { view, frame } = paper()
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
