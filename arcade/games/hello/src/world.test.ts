import assert from "node:assert/strict"
import { test } from "node:test"

import { BASKET_Y, MISSES_ALLOWED, newWorld, revive, seeded, step } from "./world.ts"

const world = (overrides: Partial<{ magnet: boolean; wide: boolean; roundSeconds: number }> = {}) =>
  newWorld({ roundSeconds: 30, magnet: false, wide: false, random: seeded(1), ...overrides })

test("a star that reaches the basket is caught", () => {
  const w = world()
  w.untilSpawn = 99
  w.stars.push({ x: 0.5, y: BASKET_Y - 0.01, speed: 0.3 })
  assert.deepEqual(step(w, 0.1), { caught: 1, missed: 0 })
  assert.equal(w.caught, 1)
  assert.equal(w.stars.length, 0)
})

test("a star that falls past the basket is missed", () => {
  const w = world()
  w.untilSpawn = 99
  w.stars.push({ x: 0.05, y: 1.0, speed: 0.3 })
  w.basket = w.target = 0.95
  assert.deepEqual(step(w, 0.2), { caught: 0, missed: 1 })
})

test("three misses end the round, and a revive picks it up again", () => {
  const w = world()
  w.untilSpawn = 99
  w.basket = w.target = 0.95
  for (let i = 0; i < MISSES_ALLOWED; i++) w.stars.push({ x: 0.05, y: 1.0, speed: 0.3 })
  step(w, 0.2)
  assert.equal(w.ending, "missed")
  assert.deepEqual(step(w, 0.2), { caught: 0, missed: 0 })
  revive(w)
  assert.equal(w.ending, null)
  assert.equal(w.missed, 0)
})

test("the round finishes when its seconds are up", () => {
  const w = world({ roundSeconds: 1 })
  for (let i = 0; i < 20; i++) step(w, 0.1)
  assert.ok(w.ending === "finished" || w.ending === "missed")
  assert.ok(w.t >= 1 || w.ending === "missed")
})

test("a magnet pulls a falling star toward the basket", () => {
  const plain = world()
  const pulled = world({ magnet: true })
  for (const w of [plain, pulled]) {
    w.untilSpawn = 99
    w.basket = w.target = 0.8
    w.stars.push({ x: 0.2, y: 0, speed: 0.1 })
    step(w, 0.5)
  }
  assert.ok((pulled.stars[0]?.x ?? 0) > (plain.stars[0]?.x ?? 0))
})

test("the same seed plays the same round", () => {
  const a = world()
  const b = world()
  for (let i = 0; i < 100; i++) {
    step(a, 1 / 60)
    step(b, 1 / 60)
  }
  assert.deepEqual(a.stars, b.stars)
})
