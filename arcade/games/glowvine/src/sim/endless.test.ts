// Endless: the course grows ahead and is forgotten behind, the same for a
// seed, and every pattern can be flown.

import assert from "node:assert/strict"
import { test } from "node:test"

import { EndlessGrower, emptyWorld, type Pattern, rng } from "./endless.ts"
import { pilot } from "./pilot.ts"
import { Sim, TICK_HZ } from "./sim.ts"

function fly(seed: number, seconds: number, only?: Pattern) {
  const grower = new EndlessGrower(seed, only ? { only } : {})
  const sim = new Sim(emptyWorld(), { respawn: false, grower })
  for (let i = 0; i < seconds * TICK_HZ && sim.mode !== "fallen"; i++) sim.step(pilot(sim))
  return { sim, grower }
}

test("a seed gives the same numbers, another seed others", () => {
  const a = rng(7)
  const b = rng(7)
  const c = rng(8)
  const xs = [a(), a(), a()]
  assert.deepEqual([b(), b(), b()], xs)
  assert.notDeepEqual([c(), c(), c()], xs)
  for (const x of xs) assert.ok(x >= 0 && x < 1)
})

test("the course grows ahead of Bobbin and forgets what is far behind", () => {
  const { sim } = fly(3, 20)
  const anchors = sim.world.anchors
  assert.ok(anchors.length > 0)
  assert.ok((anchors.at(-1)?.x ?? 0) >= sim.x + 60, "grown ahead")
  assert.ok((anchors[0]?.x ?? 0) >= sim.x - 60, "pruned behind")
})

test("the same seed lays the same course", () => {
  const a = fly(11, 8)
  const b = fly(11, 8)
  assert.deepEqual(a.grower.laid, b.grower.laid)
  assert.equal(a.sim.x, b.sim.x)
})

for (const only of ["run", "caps", "puffs", "drift", "thorny", "climb"] as const) {
  test(`the pilot flies far on ${only}`, () => {
    const { sim } = fly(2, 25, only)
    assert.ok(sim.maxX > 250, `reached ${Math.floor(sim.maxX)} m`)
  })
}

test("a mixed course gets harder, and the pilot still flies a long way", () => {
  const { sim, grower } = fly(1, 40)
  assert.ok(sim.maxX > 600, `reached ${Math.floor(sim.maxX)} m`)
  assert.ok(new Set(grower.laid).size >= 4, `patterns ${[...new Set(grower.laid)].join(",")}`)
})
