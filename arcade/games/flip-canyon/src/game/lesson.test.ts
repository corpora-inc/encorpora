// The first lesson, and the gate's: shown by a hand on the left pad,
// and true. Whoever does just what the hand shows, flips.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, type LevelRef, trackOf } from "../levels.ts"
import { BACK, createSim, GAS, GATE_HELP, type Sim, step, TICK_HZ } from "../sim/sim.ts"
import { Guide } from "../sim/guide.ts"
import { VEHICLES, type Vehicle } from "../sim/vehicles.ts"
import { FINDS, wildLevel } from "../wild.ts"
import { Lesson } from "./lesson.ts"

const scout = VEHICLES[0] as Vehicle

test("with gas held, only the left pad is shown, in every jump until a flip", () => {
  for (const level of LEVELS.slice(0, 3)) {
    const sim = createSim(trackOf(level), scout)
    const lesson = new Lesson()
    const after = new Lesson()
    let jumps = 0
    let shown = false
    while (sim.status !== "finished") {
      step(sim, GAS)
      const pad = lesson.pad(sim, false, false)
      assert.notEqual(pad, "right", `level ${level.number}: the pad that is already down`)
      if (pad === "left") shown = true
      for (const event of sim.events) {
        if (event.kind !== "land") continue
        // Off a ramp into a long flight; off a spring onto a ledge there is no room.
        if (event.air > 1.5) {
          jumps++
          assert.ok(shown, `level ${level.number}, jump ${jumps}`)
        }
        shown = false
      }
      assert.equal(after.pad(sim, true, false), null, "after the first flip, no more")
      sim.events.length = 0
    }
    assert.ok(jumps >= 2, `level ${level.number}: ${jumps} jumps`)
  }
})

test("with the left pad held since take-off, the hand still shows it: pressed again, it flips", () => {
  const sim = createSim(trackOf(LEVELS[0] as LevelRef), scout)
  while (sim.wheelAir < 3) step(sim, sim.chassis.x > 40 ? GAS | BACK : GAS)
  let shown = ""
  const lesson = new Lesson()
  for (let t = 0; t < 40; t++) {
    step(sim, BACK)
    shown ||= lesson.pad(sim, false, false) ?? ""
  }
  assert.equal(shown, "left")
  assert.equal(sim.leaning, 0)
  step(sim, 0)
  step(sim, BACK)
  assert.equal(sim.leaning, 1)
})

/** Gas, and whatever pad the hand shows, a thumb's delay behind it. */
function followed(sim: Sim, delay: number): number {
  const seen: number[] = []
  const lesson = new Lesson()
  while (sim.status === "running" || sim.status === "ready") {
    seen.push(lesson.pad(sim, false, true) === "left" ? BACK : 0)
    step(sim, GAS | (seen[seen.length - 1 - delay] ?? 0))
    sim.events.length = 0
    if (sim.stats.flips > 0 || sim.tick > 60 * TICK_HZ) break
  }
  return sim.stats.flips
}

test("a child who does just what the hand shows flips in the first level's first jump", () => {
  for (const vehicle of VEHICLES) {
    for (const delay of [0, 12, 24]) {
      const sim = createSim(trackOf(LEVELS[0] as LevelRef), vehicle)
      assert.ok(followed(sim, delay) > 0, `${vehicle.name}, ${delay} ticks late: ${sim.status} at ${sim.chassis.x.toFixed(0)}`)
    }
  }
})

test("turned back at any gate, the other buggy shows a flip that opens it", () => {
  const roads = [...LEVELS.filter((l) => trackOf(l).flipGates.length > 0), ...[1, 2, 3, 4, 5, 6, ...FINDS.map((f) => f.at)].map((n) => wildLevel(n))]
  const failed: string[] = []
  for (const level of roads) {
    const vehicle = VEHICLES[level.number % VEHICLES.length] as Vehicle
    const sim = createSim(trackOf(level), vehicle)
    for (let t = 0; t < 120 * TICK_HZ && !(sim.gateMisses > 0 && sim.status === "running"); t++) {
      step(sim, GAS)
      sim.events.length = 0
    }
    const guide = new Guide(sim)
    guide.think(200_000)
    const from = sim.gatesOpen
    for (let t = 0; t < 30 * TICK_HZ && !guide.done && guide.sim.gatesOpen === from; t++) guide.step()
    if (!guide.ready || guide.sim.gatesOpen === from || guide.sim.gateMisses >= GATE_HELP) failed.push(`${level.data.name}, ${vehicle.name}: ready ${guide.ready}, ${guide.sim.status}`)
  }
  assert.deepEqual(failed, [])
})
