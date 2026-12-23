// What the scene draws, tried without drawing it: Pip has room at every frame
// and on every house, numbers can be read, no two kinds are built alike, and a
// splash is taken in many ways.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SPECIES } from "../model/dragons.ts"
import { Deal, EXITS, MANNERS, reactionPose, REACTIONS, SPLASHES } from "./reactions.ts"
import { PIP_SHAPE, SHAPES } from "./shapes.ts"
import { deckTop, dragonSize, labelPx, LEAST_LABEL, LEAST_TOUCH, PIP_TALL, pipReach, pipSize, pipSpot, stationSize, toastSpot } from "./spots.ts"

/** The scene's part of each frame: what the pearls and the panel leave (measured in the page). */
const SCENES = [
  { x: 0, y: 52, w: 480, h: 332 },
  { x: 0, y: 52, w: 395, h: 279 },
  { x: 0, y: 52, w: 306, h: 224 },
  { x: 0, y: 116, w: 390, h: 480 },
  { x: 0, y: 116, w: 320, h: 204 },
  { x: 0, y: 134, w: 768, h: 620 },
  { x: 0, y: 72, w: 880, h: 728 },
]

test("Pip stands whole in the scene, on every house, with a finger's room; toasts stand below it and above the deck", () => {
  for (const r of SCENES) {
    for (let grand = 0; grand <= 10; grand++) {
      const p = pipSpot(r, grand)
      const s = pipSize(r)
      assert.ok(p.y - s * PIP_TALL >= r.y, `${r.w}x${r.h}, house ${grand}: ${p.y - s * PIP_TALL} above ${r.y}`)
      assert.ok(p.x - s / 2 >= r.x && p.x + s / 2 <= r.x + r.w)
      assert.ok(pipReach(r) * 2 >= LEAST_TOUCH)
      assert.ok(toastSpot(r, grand) > p.y && toastSpot(r, grand) < deckTop(r))
    }
    assert.ok(labelPx(stationSize(r)) >= LEAST_LABEL)
    assert.ok(dragonSize(r) > 0)
  }
})

test("every kind of dragon, and Pip, is built its own way, and has a way of its own to take a splash", () => {
  const built = new Map<string, string>()
  for (const [id, shape] of [...SPECIES.map((sp) => [sp.id, SHAPES[sp.id]] as const), ["pip", PIP_SHAPE] as const]) {
    assert.ok(shape, `${id} has no shape of its own`)
    const key = [shape.plan, shape.horns, shape.ears, shape.tail, shape.back].join()
    assert.equal(built.get(key), undefined, `${id} is built like ${built.get(key)}`)
    built.set(key, id)
    if (id !== "pip") assert.ok(REACTIONS.includes(MANNERS[id] as (typeof REACTIONS)[number]), id)
  }
  assert.ok(new Set(SPECIES.map((sp) => SHAPES[sp.id]?.plan)).size >= 7)
  // The four a child meets first are not one plan.
  assert.ok(new Set(["ember", "moss", "sand", "coral", "golden", "granny", "snowball"].map((id) => SHAPES[id]?.plan)).size >= 5)
})

test("a splash is taken in a dozen ways and more, all seen before one comes again, and each comes to rest", () => {
  assert.ok(REACTIONS.length >= 12 && EXITS.length >= 12 && SPLASHES.length >= 6)
  const deal = new Deal(REACTIONS, 7, "test")
  let last = ""
  for (let round = 0; round < 40; round++) {
    const what = round % 5 === 0 ? deal.take("sneeze") : deal.next()
    assert.notEqual(what, last, "the same twice running")
    last = what
  }
  const fresh = new Deal(REACTIONS, 9, "test")
  assert.equal(new Set(REACTIONS.map(() => fresh.next())).size, REACTIONS.length)
  for (const what of REACTIONS) {
    for (let k = 0; k <= 1; k += 0.05) {
      const p = reactionPose(what, k)
      assert.ok(p.squash > 0.3 && p.squash < 1.5 && Math.abs(p.dx) < 0.3 && p.dy <= 0 && p.dy > -0.5, `${what} at ${k}`)
    }
    const end = reactionPose(what, 1)
    assert.ok(Math.abs(end.dx) < 0.02 && Math.abs(end.dy) < 0.02 && Math.abs(Math.sin(end.turn)) < 0.07, `${what} ends where it began`)
  }
})
