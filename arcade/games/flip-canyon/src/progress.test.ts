import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, type LevelRef } from "./levels.ts"
import { levelAfter, levelOpen, nextLevel, nextVehicle, type Records, starsFor, totalStars, vehicleOpen, WORLD_STARS, worldOpen } from "./progress.ts"
import { TICK_HZ } from "./sim/sim.ts"
import { VEHICLES } from "./sim/vehicles.ts"

const at = (n: number) => LEVELS[n - 1] as LevelRef
const finished = (levels: number[], stars = 1): Records => Object.fromEntries(levels.map((n) => [n - 1, { stars, ticks: 3000 }]))

test("stars come from the time against the level's targets", () => {
  const level = at(1)
  const [three, two] = level.data.stars
  assert.equal(starsFor(level, three * TICK_HZ), 3)
  assert.equal(starsFor(level, three * TICK_HZ + 1), 2)
  assert.equal(starsFor(level, two * TICK_HZ + 1), 1)
})

test("the first level is open; a finish opens the next", () => {
  assert.equal(levelOpen({}, at(1)), true)
  assert.equal(levelOpen({}, at(2)), false)
  assert.equal(levelOpen(finished([1]), at(2)), true)
  assert.equal(levelAfter(finished([1]), at(1))?.number, 2)
})

test("one hard level never stops a child: either of the two before opens a level", () => {
  assert.equal(levelOpen(finished([1, 2]), at(4)), true, "skipping level 3")
  assert.equal(levelOpen(finished([1]), at(4)), false)
})

test("a world opens with one star per earlier level, never needing perfection", () => {
  const allOfWorldOne = finished([1, 2, 3, 4, 5, 6, 7, 8])
  assert.equal(totalStars(allOfWorldOne), 8)
  assert.equal(WORLD_STARS[1], 8)
  assert.equal(worldOpen(allOfWorldOne, 1), true)
  assert.equal(levelOpen(allOfWorldOne, at(9)), true)
  // Seven levels at three stars also opens it: a skipped level is no wall.
  assert.equal(worldOpen(finished([1, 2, 3, 4, 5, 6, 7], 3), 1), true)
  assert.equal(worldOpen(finished([1, 2, 3, 4, 5, 6, 7]), 1), false)
})

test("buggies unlock with stars, the first is free", () => {
  assert.equal(vehicleOpen({}, VEHICLES[0] as (typeof VEHICLES)[number]), true)
  const unlocks = VEHICLES.map((v) => v.unlock)
  assert.deepEqual(unlocks, [...unlocks].sort((a, b) => a - b))
  assert.ok((unlocks.at(-1) as number) <= 72, "every buggy is reachable")
  assert.equal(nextVehicle({})?.id, VEHICLES[1]?.id)
})

test("Play goes to the first unfinished open level, then to stars still missing", () => {
  assert.equal(nextLevel({}).number, 1)
  assert.equal(nextLevel(finished([1, 2])).number, 3)
  const all = Object.fromEntries(LEVELS.map((l) => [l.index, { stars: 3, ticks: 1 }]))
  all[4] = { stars: 2, ticks: 1 }
  assert.equal(nextLevel(all).number, 5)
})
