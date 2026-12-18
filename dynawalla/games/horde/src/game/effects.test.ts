import assert from "node:assert/strict"
import { test } from "node:test"

import { tier } from "../core/tiers.ts"
import { bloomScale, clusterDeaths, type Death, fxBudget, shareBudget } from "./effects.ts"

const death = (x: number, y: number, r = 1, g = 0, b = 0): Death => ({ x, y, r, g, b, radius: 12 })

test("the budget follows the tier the governor holds", () => {
  const [low, mid, ultra] = (["low", "mid", "ultra"] as const).map((name) => fxBudget(tier(name)))
  assert.ok(low && mid && ultra)
  assert.ok(low.perFrame < mid.perFrame && mid.perFrame < ultra.perFrame)
  assert.ok(low.live < mid.live && mid.live < ultra.live)
  for (const b of [low, mid, ultra]) assert.ok(b.reserve > 0 && b.reserve < b.perFrame)
})

test("deaths in one patch of water are one bloom, at their centre, in their mean colour", () => {
  const blooms = clusterDeaths([death(10, 10, 1, 0, 0), death(30, 50, 0, 1, 0), death(1000, 1000)])
  assert.equal(blooms.length, 2)
  assert.deepEqual(blooms[0], { x: 20, y: 30, r: 0.5, g: 0.5, b: 0, count: 2, radius: 12 })
  assert.equal(blooms[1]?.count, 1)
})

test("a pack's share grows with its size, slower than its count, within what is left", () => {
  const blooms = [
    ...clusterDeaths(Array.from({ length: 16 }, (_, k) => death(10 + k, 10))),
    ...clusterDeaths([death(1000, 1000)]),
  ]
  const shares = shareBudget(blooms, 100)
  assert.ok((shares[0] ?? 0) > (shares[1] ?? 0))
  assert.ok((shares[0] ?? 0) < 16 * (shares[1] ?? 0))
  assert.ok(shares.reduce((a, s) => a + s, 0) <= 100)
})

test("a small budget is never overspent, whatever the floors", () => {
  const blooms = clusterDeaths(Array.from({ length: 30 }, (_, k) => death(k * 400, 0)))
  for (const left of [0, 1, 7, 50, 119]) {
    const shares = shareBudget(blooms, left)
    assert.ok(shares.reduce((a, s) => a + s, 0) <= left, `left ${left}`)
    assert.ok(shares.every((s) => s >= 0))
  }
})

test("a bigger pack's bloom is larger and faster, within bounds", () => {
  const one = bloomScale(1)
  const pack = bloomScale(25)
  assert.ok(pack.size > one.size && pack.speed > one.speed && pack.ring > one.ring)
  assert.ok(bloomScale(10_000).size <= 2.6 && bloomScale(10_000).speed <= 2.2)
})
