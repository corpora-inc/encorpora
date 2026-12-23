// The road asks for a flip, and helps: a flip opens a gate, after two misses
// any lean in the air is enough, and after four the bar goes up by itself
// (who gets how far, and for how many stars: fair.test.ts).

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, type LevelRef, trackOf } from "./levels.ts"
import { drive, seeded } from "./sim/driver.ts"
import { BACK, createSim, GAS, type Sim, step, TICK_HZ } from "./sim/sim.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"
import { FINDS, wildLevel } from "./wild.ts"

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

test("gas alone meets a gate from level 4 on, and in every wild canyon, and never opens it at the first try", () => {
  for (const level of [...LEVELS, wildLevel(1), wildLevel(2), wildLevel(3)]) {
    const run = drive(trackOf(level), scout, { flips: false })
    assert.equal((run?.misses ?? 0) > 0, level.number > 3 || level.world > 2, `${level.data.name}`)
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
    step(sim, lean ? GAS | BACK : GAS)
    if (sim.gatesOpen > 0) opened = sim.gateMisses
    sim.events.length = 0
  }
  assert.ok(pressed > 0 && opened >= 0, "it opened, with no flip")
  assert.equal(sim.stats.flips, 0)
})

/** Set down at a flag as after a crash, every gate before it open. */
function atFlag(level: LevelRef, vehicle: Vehicle, flag: number): Sim {
  const track = trackOf(level)
  const sim = createSim(track, vehicle)
  step(sim, GAS)
  sim.checkpoint = flag
  sim.gatesOpen = track.flipGates.filter((g) => g.x <= (track.checkpoints[flag] as { x: number }).x).length
  sim.status = "crashed"
  sim.crashTick = -1000
  step(sim, 0)
  assert.equal(sim.status, "running")
  return sim
}

/** Gas, and in half the jumps some lean or other, until the next flag or the end. */
function goesOn(sim: Sim, seed: number, seconds: number): boolean {
  const random = seeded(seed)
  const from = sim.checkpoint
  let flying = false
  let lean = 0
  let hold = 0
  for (let t = 0; t < seconds * TICK_HZ; t++) {
    if (sim.wheelAir === 0) flying = false
    else if (!flying && sim.wheelAir === 16) {
      flying = true
      hold = random() < 0.5 ? 0 : 12 + Math.round(random() * 60)
      lean = random() < 0.5 ? BACK : GAS
    }
    step(sim, flying ? (hold-- > 0 ? lean : 0) : GAS)
    sim.events.length = 0
    if (sim.status === "finished" || sim.checkpoint > from) return true
  }
  return false
}

test("from every flag, in every buggy, a careless child can always go on", () => {
  const stuck: string[] = []
  for (const level of [...LEVELS, ...Array.from({ length: 24 }, (_, i) => wildLevel(i + 1)), ...FINDS.filter((f) => f.at > 24).map((f) => wildLevel(f.at))]) {
    const flags = trackOf(level).checkpoints.length
    for (const vehicle of level.world < 3 ? VEHICLES : [VEHICLES[level.number % VEHICLES.length] as Vehicle]) {
      for (let flag = 0; flag < flags; flag++) if (!goesOn(atFlag(level, vehicle, flag), flag + 1, 150)) stuck.push(`${level.data.name} flag ${flag + 1} ${vehicle.name}`)
    }
  }
  assert.deepEqual(stuck, [])
})

test("no flag stands between a jump and its gate", () => {
  for (const level of LEVELS) {
    const track = trackOf(level)
    for (const gate of track.flipGates) {
      const jump = Math.max(...track.features.filter((f) => f.kind === "gap" && f.x < gate.x).map((f) => f.x))
      assert.ok(!track.checkpoints.some((c) => c.x > jump && c.x < gate.x), `level ${level.number}`)
    }
  }
})
