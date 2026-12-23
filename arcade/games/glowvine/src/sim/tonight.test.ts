import assert from "node:assert/strict"
import { test } from "node:test"

import { waysOf } from "../levels.ts"
import { steady } from "./pilot.ts"
import { Sim, TICK_HZ } from "./sim.ts"
import { dayKey, tonight } from "./tonight.ts"

test("a day is a day on this device", () => {
  assert.equal(dayKey(new Date(2030, 0, 5, 23, 30)), "2030-01-05")
})

test("sixty nights: each can be flown, has three drops and two pads, and none is like another", () => {
  const seen = new Set<string>()
  for (let d = 0; d < 60; d++) {
    const day = dayKey(new Date(2030, 4, 1 + d))
    const world = tonight(day, waysOf(1 + (d % 8)))
    assert.equal(world.drops.length, 3, day)
    assert.equal(world.perches.length, 3, day)
    seen.add(world.anchors.map((a) => a.x.toFixed(1)).join())
    const sim = new Sim(world, { respawn: true })
    const press = steady(1)
    for (let i = 0; i < 120 * TICK_HZ && sim.mode !== "done"; i++) sim.step(press(sim))
    assert.equal(sim.mode, "done", `${day} is flown to its lantern`)
  }
  assert.equal(seen.size, 60)
})

test("the same night is the same garden", () => {
  const a = tonight("2030-07-04")
  const b = tonight("2030-07-04")
  assert.deepEqual(a, b)
  assert.notEqual(a, b)
})
