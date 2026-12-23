import assert from "node:assert/strict"
import { test } from "node:test"

import { waysOf } from "../levels.ts"
import { learner, steady } from "./pilot.ts"
import { Sim, TICK_HZ } from "./sim.ts"
import { dayKey, SPECIALS, specialOf, tonight } from "./tonight.ts"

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

test("each special garden is flown by a child who watches, on twelve nights, by a learner too, and is unlike the others", () => {
  for (const special of SPECIALS) {
    for (let d = 0; d < 12; d++) {
      const day = dayKey(new Date(2031, 2, 1 + d))
      for (const press of [steady(2), learner(3)]) {
        const sim = new Sim(tonight(day, waysOf(1 + (d % 8)), special), { respawn: true })
        for (let i = 0; i < 180 * TICK_HZ && sim.mode !== "done"; i++) sim.step(press(sim))
        assert.equal(sim.mode, "done", `${special.name}, ${day}`)
      }
    }
  }
  const nights = Array.from({ length: 40 }, (_, n) => specialOf(n)?.id ?? null)
  assert.deepEqual(nights.slice(0, 6), [null, null, null, null, null, null])
  assert.equal(new Set(nights.filter((x) => x !== null)).size, SPECIALS.length)
})
