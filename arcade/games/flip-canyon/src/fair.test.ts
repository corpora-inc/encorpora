// Thinking pays, on every road, from one start. Eight children of each kind
// drive each level once: careful ones, who flip where a flip fits; careless
// ones, who press something in the air; and hands with no thought in them.
//
// The measure is the stars a start brings, 0 for not getting to the flag.

import assert from "node:assert/strict"
import { test } from "node:test"

import { bestMindless, careful, careless, tally } from "../tools/gates.ts"
import { LEVELS, type LevelRef, trackOf } from "./levels.ts"
import { starsFor } from "./progress.ts"
import { createSim, GAS, GATE_RISE, step, TICK_HZ } from "./sim/sim.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"
import { FINDS, wildLevel } from "./wild.ts"

const scout = VEHICLES[0] as Vehicle

test("on every level, and in the first wild canyons, the careful driver's stars beat the careless one's and the best of no thought", () => {
  const wrong: string[] = []
  for (const level of [...LEVELS, ...Array.from({ length: 8 }, (_, i) => wildLevel(i + 1))]) {
    const good = tally(level, careful, 8)
    const some = tally(level, careless, 8)
    const none = bestMindless(level, 6)
    const say = `${level.world > 2 ? "wild " : ""}${level.number} ${level.data.name}: careful ${good.stars} (${good.finished * 8} of 8), careless ${some.stars}, ${none.name} ${none.stars}`
    if (good.stars < some.stars + 0.5 || good.stars < none.stars + 0.3 || good.finished < 0.8) wrong.push(say)
  }
  assert.deepEqual(wrong, [])
})

test("the first level is kind: a careless child gets to the flag, and one who holds gas and nothing else too", () => {
  const first = LEVELS[0] as LevelRef
  assert.ok(tally(first, careless).finished >= 0.8)
  assert.equal(tally(first, () => () => GAS, 1).finished, 1)
})

test("holding gas gets through every road with a gate, turned back five times at most, for one star", () => {
  for (const level of [...LEVELS, ...[1, 2, 3, 4, 5, 6, ...FINDS.map((f) => f.at)].map((n) => wildLevel(n))]) {
    const track = trackOf(level)
    if (track.flipGates.length === 0) continue
    const sim = createSim(track, scout)
    let back = 0
    let most = 0
    while (sim.status !== "finished" && sim.tick < 180 * TICK_HZ) {
      step(sim, GAS)
      for (const event of sim.events) {
        if (event.kind === "crash" && event.why === "gate") most = Math.max(most, ++back)
        if (event.kind === "gate") {
          assert.equal(event.by, "itself", level.data.name)
          back = 0
        }
      }
      sim.events.length = 0
    }
    assert.equal(sim.status, "finished", `${level.data.name}: at ${sim.chassis.x.toFixed(0)} of ${track.finishX.toFixed(0)} m`)
    assert.ok(most <= 5, `${level.data.name}: turned back ${most} times at one gate`)
    assert.equal(starsFor(level, sim.finishTick), 1, level.data.name)
  }
})

test("a child who was turned back yesterday starts with the help where it was", () => {
  const track = trackOf(LEVELS[3] as LevelRef)
  const sim = createSim(track, scout, { gateMisses: GATE_RISE })
  while (sim.gatesOpen === 0 && sim.tick < 60 * TICK_HZ) {
    step(sim, GAS)
    for (const event of sim.events) assert.ok(!(event.kind === "crash" && event.why === "gate"), "not turned back again")
    sim.events.length = 0
  }
  assert.equal(sim.gatesOpen, 1)
  assert.ok(sim.gateMisses > 0, "and the next gate helps sooner")
})

test("a first flag within ten seconds of the start, and no two flags together", () => {
  for (const level of LEVELS) {
    const track = trackOf(level)
    const sim = createSim(track, scout, { openGates: true })
    while (sim.checkpoint < 0) step(sim, GAS)
    assert.ok(sim.tick <= 10 * TICK_HZ, `level ${level.number}: ${(sim.tick / TICK_HZ).toFixed(1)} s`)
    for (let i = 1; i < track.checkpoints.length; i++) {
      const apart = (track.checkpoints[i] as { x: number }).x - (track.checkpoints[i - 1] as { x: number }).x
      assert.ok(apart > 15, `level ${level.number}: flags ${apart.toFixed(0)} m apart`)
    }
  }
})
