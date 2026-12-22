// The keyboard in a pool, with no canvas: a key held down is one press.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Game } from "../core/game.ts"
import { LEVELS, type LevelRef, levelSetup } from "../core/levels.ts"
import { PlayView } from "./play.ts"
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
