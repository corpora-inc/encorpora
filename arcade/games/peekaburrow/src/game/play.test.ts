// The hill on the canvas, driven without one: what a tap or a key does, what
// may cover a picture, and how long a miss stays open.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Game, type Setup } from "../core/game.ts"
import { PlayView } from "./play.ts"
import type { Sound } from "./sound.ts"

const quiet = new Proxy({}, { get: () => () => {} }) as Sound
const setupOf = (more: Partial<Setup> = {}): Setup => ({ cells: 12, group: 2, set: "folk", near: 0, twists: {}, hello: 0, seed: 5, lanterns: null, versus: false, ...more })

function hill(more: Partial<Setup> = {}) {
  const canvas = { clientWidth: 390, clientHeight: 844, width: 0, height: 0 } as unknown as HTMLCanvasElement
  const view = new PlayView(canvas, {} as never, quiet, { onTurned() {}, onStir() {}, onDim() {} }, () => ({ doors: "painted", hill: "green", welcome: "petals" }))
  const game = new Game(setupOf(more))
  view.interactive = true
  view.setGame(game, { look: "meadow", host: 0 })
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) view.update(1 / 60)
  }
  run(1)
  const other = (card: number) => game.closed().find((c) => game.mateOf[c] !== game.mateOf[card]) as number
  return { view, game, run, other }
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
