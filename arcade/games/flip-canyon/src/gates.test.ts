// The road asks for a flip, and helps: gas alone opens no gate, a flip opens
// it, and after two misses any lean in the air is enough.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, trackOf } from "./levels.ts"
import { drive } from "./sim/driver.ts"
import { BACK, createSim, GAS, step, TICK_HZ } from "./sim/sim.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"
import { wildLevel } from "./wild.ts"

const scout = VEHICLES[0] as Vehicle

test("from level 4 on every road has a flip gate, with a flag before it to go back to", () => {
  for (const level of LEVELS) {
    const track = trackOf(level)
    assert.equal(track.flipGates.length, level.number < 4 ? 0 : 1, `level ${level.number}`)
    for (const gate of track.flipGates) {
      const back = Math.max(...track.checkpoints.filter((c) => c.x < gate.x).map((c) => c.x))
      assert.ok(gate.x - back < 170, `level ${level.number}: ${(gate.x - back).toFixed(0)} m to drive again`)
    }
  }
})

test("gas alone finishes the first three levels and none after, nor any wild canyon; it is turned back, never crashed", () => {
  for (const level of [...LEVELS, wildLevel(1), wildLevel(2), wildLevel(3)]) {
    const run = drive(trackOf(level), scout, { flips: false })
    assert.equal(run !== null, level.number < 4 && level.world < 3, `${level.data.name}`)
  }
})

test("a careful driver finishes every level, and one who presses anything in the air does too", () => {
  for (const level of LEVELS) {
    const track = trackOf(level)
    assert.ok([1, 2, 3, 4].some((seed) => drive(track, scout, { flips: true, error: 0.06, seed })), `careful, level ${level.number}`)
    assert.ok([1, 2, 3, 4, 5, 6].some((seed) => drive(track, scout, { flips: false, fumbles: true, seed })), `careless, level ${level.number}`)
  }
})

test("after two misses the gate opens for a short lean", () => {
  const track = trackOf(LEVELS[4] as (typeof LEVELS)[number])
  const sim = createSim(track, scout)
  let opened = -1
  let pressed = 0
  for (let t = 0; t < 90 * TICK_HZ && opened < 0; t++) {
    const lean = sim.gateMisses >= 2 && sim.wheelAir > 20 && pressed < 16
    if (lean) pressed++
    step(sim, lean ? BACK : GAS)
    if (sim.gatesOpen > 0) opened = sim.gateMisses
    sim.events.length = 0
  }
  assert.ok(pressed > 0 && opened >= 0, "it opened, with no flip")
  assert.equal(sim.stats.flips, 0)
})
