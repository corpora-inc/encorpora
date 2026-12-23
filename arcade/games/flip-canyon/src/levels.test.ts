// Every level is data, valid, and proven: a recorded run finishes it and
// another earns three stars, replayed here through the same physics.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, LEVELS_PER_WORLD, trackOf, validateWorld, WORLDS } from "./levels.ts"
import replays from "./levels/replays.json" with { type: "json" }
import { starsFor } from "./progress.ts"
import { TICK_HZ } from "./sim/sim.ts"
import { decodeTape, PHYSICS_VERSION, runTape } from "./sim/tape.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"

const kept = replays as Record<string, { physics: number; finish: string; three: string } | undefined>
const scout = VEHICLES[0] as Vehicle

test("three worlds of eight levels, each with its own look", () => {
  assert.equal(WORLDS.length, 3)
  for (const world of WORLDS) assert.equal(world.levels.length, LEVELS_PER_WORLD)
  assert.equal(new Set(WORLDS.map((w) => w.look)).size, 3)
  assert.equal(LEVELS.length, 24)
  assert.equal(new Set(LEVELS.map((l) => l.data.name)).size, 24, "every level has its own name")
})

test("bad level data is refused with a reason", () => {
  assert.throws(() => validateWorld({ id: "canyon", name: "x", look: "canyon", gravity: 1, levels: [{ name: "a", stars: [10, 20], track: [["flat", 4]] }] }, "t"), /finish/)
  assert.throws(() => validateWorld({ id: "canyon", name: "x", look: "canyon", gravity: 1, levels: [{ name: "a", stars: [20, 10], track: [["finish"]] }] }, "t"), /stars/)
  assert.throws(() => validateWorld({ id: "canyon", name: "x", look: "canyon", gravity: 1, levels: [{ name: "a", stars: [10, 20], track: [["wiggle", 4], ["finish"]] }] }, "t"))
})

for (const level of LEVELS) {
  test(`level ${level.number}, ${level.data.name}: a recorded run finishes it, another earns three stars`, () => {
    const replay = kept[String(level.index)]
    assert.ok(replay, "has replays (run `npm run solve`)")
    assert.equal(replay.physics, PHYSICS_VERSION, "replays recorded with this physics")
    const track = trackOf(level)
    const finish = decodeTape(replay.finish)
    const three = decodeTape(replay.three)
    assert.ok(finish && three)
    const a = runTape(track, scout, finish)
    assert.equal(a.status, "finished", "the finishing run finishes")
    const b = runTape(track, scout, three)
    assert.equal(b.status, "finished", "the three-star run finishes")
    assert.equal(starsFor(level, b.ticks), 3, `three stars: ${(b.ticks / TICK_HZ).toFixed(2)} s against ${level.data.stars[0]} s`)
    // A quarter of a minute to three quarters: two or three roads to a round of two minutes.
    const seconds = a.ticks / TICK_HZ
    assert.ok(seconds >= 14 && seconds <= 45, `the finishing run takes ${seconds.toFixed(1)} s`)
  })
}

test("level 1 is won by holding gas, with a big jump in the first five seconds", async () => {
  const { createSim, step, GAS } = await import("./sim/sim.ts")
  const sim = createSim(trackOf(LEVELS[0] as (typeof LEVELS)[number]), scout)
  let firstJump = -1
  for (let t = 0; t < 60 * TICK_HZ && sim.status !== "finished"; t++) {
    step(sim, GAS)
    for (const e of sim.events) if (e.kind === "land" && e.air > 0.6 && firstJump < 0) firstJump = sim.tick
    sim.events.length = 0
  }
  assert.equal(sim.status, "finished")
  assert.equal(sim.stats.crashes, 0)
  assert.ok(firstJump > 0 && firstJump <= 5.5 * TICK_HZ, `first big landing at ${(firstJump / TICK_HZ).toFixed(2)} s`)
})

test("every buggy is a real buggy: with the flip gates open, holding gas, each finishes every level, with a respawn or two at most", async () => {
  const { createSim, step, GAS } = await import("./sim/sim.ts")
  for (const vehicle of VEHICLES) {
    for (const level of LEVELS) {
      const sim = createSim(trackOf(level), vehicle, { openGates: true })
      let crashes = 0
      for (let t = 0; t < 90 * TICK_HZ && sim.status !== "finished"; t++) {
        step(sim, GAS)
        for (const event of sim.events) if (event.kind === "crash") crashes += 1
        sim.events.length = 0
        if (sim.status === "crashed" && sim.checkpoint < 0) break
      }
      const what = `${vehicle.name} on level ${level.number}`
      assert.equal(sim.status, "finished", what)
      assert.ok(crashes <= 2, `${what}: ${crashes} crashes`)
    }
  }
})

test("two stars and three stars are two seconds apart or more", () => {
  for (const level of LEVELS) assert.ok((level.data.stars[1] as number) - (level.data.stars[0] as number) >= 2, `level ${level.number}: ${level.data.stars}`)
})
