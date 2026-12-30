// Thinking pays, on every road, from one start. Children of each kind
// drive each level once: careful ones, who flip where a flip fits; learning
// ones, who try now and then; careless ones, who press something in the air;
// and hands with no thought in them.
//
// The measure is the stars a start brings, 0 for not getting to the flag.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careful, careless, learner, tally } from "../tools/gates.ts"
import { LEVELS, type LevelRef, trackOf } from "./levels.ts"
import { starsFor } from "./progress.ts"
import { bursts, driveWith, MINDLESS, seeded } from "./sim/driver.ts"
import { BACK, createSim, GAS, GATE_RISE, step, TICK_HZ } from "./sim/sim.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"
import { FINDS, wildLevel } from "./wild.ts"

const scout = VEHICLES[0] as Vehicle

/** Stars a start, and stars a minute: a start that comes to nothing has taken about twenty seconds, and each card six. */
function pay(level: LevelRef, hands: Parameters<typeof tally>[1], tries: number): { start: number; minute: number } {
  let stars = 0
  let seconds = 0
  for (let i = 1; i <= tries; i++) {
    const run = driveWith(trackOf(level), scout, hands(seeded(i)))
    if (run) stars += starsFor(level, run.ticks)
    seconds += (run ? run.ticks / TICK_HZ : 20) + 6
  }
  return { start: stars / tries, minute: (60 * stars) / seconds }
}

const ROADS = [...LEVELS, ...Array.from({ length: 8 }, (_, i) => wildLevel(i + 1))]
const nameOf = (level: LevelRef) => `${level.world > 2 ? "wild " : ""}${level.number} ${level.data.name}`

/**
 * A learning child tries a flip in one jump in three, the timing well off. That
 * is the child every hand with no thought must stay under. (One who presses
 * just anything in the air cannot be the mark: gas alone gets to every flag for
 * one star, so that nobody is stuck, and that child does no better.)
 */
test("a learning child does better than every hand with no thought, a start and a minute; a careful one better than all", () => {
  const wrong: string[] = []
  const all = { careful: 0, learning: 0, idle: 0 }
  for (const level of ROADS) {
    const good = pay(level, careful, 8)
    const some = pay(level, learner, 16)
    let best = 0
    for (const [name, hands] of Object.entries(MINDLESS)) {
      // In the first three levels a flip in every jump is what the hand on the pad teaches: that child is following, not idle.
      if (name.endsWith("to the ground") && level.world < 3 && level.number <= 3) continue
      const none = pay(level, hands, name === "holds gas" ? 1 : 12)
      best = Math.max(best, none.start)
      if (none.start > some.start || none.minute > some.minute) wrong.push(`${nameOf(level)}: ${name} ${none.start.toFixed(2)} a start, ${none.minute.toFixed(1)} a minute; learning ${some.start.toFixed(2)}, ${some.minute.toFixed(1)}`)
      if (good.start < none.start + 0.3 || good.minute < none.minute * 1.2) wrong.push(`${nameOf(level)}: careful ${good.start.toFixed(2)}, ${name} ${none.start.toFixed(2)}`)
    }
    if (good.start <= some.start || tally(level, careless, 8).stars > some.start) wrong.push(`${nameOf(level)}: careful ${good.start.toFixed(2)}, learning ${some.start.toFixed(2)}`)
    all.careful += good.start
    all.learning += some.start
    all.idle += best
  }
  assert.deepEqual(wrong, [])
  const each = (n: number) => n / ROADS.length
  assert.ok(each(all.learning) > each(all.idle) + 0.3 && each(all.careful) > each(all.learning) + 0.6, JSON.stringify(all))
})

test("both pedals held get everywhere that gas does, in every buggy", () => {
  for (const level of [...LEVELS, ...FINDS.map((f) => wildLevel(f.at))]) {
    for (const vehicle of VEHICLES) {
      const [gas, both] = [GAS, GAS | BACK].map((input) => {
        const sim = createSim(trackOf(level), vehicle, { openGates: true })
        while (sim.status !== "finished" && sim.tick < 100 * TICK_HZ) step(sim, input)
        return sim
      })
      assert.equal(both?.status, "finished", `${nameOf(level)}, ${vehicle.name}`)
      assert.ok((both?.stats.crashes ?? 9) <= (gas?.stats.crashes ?? 0) + 1, `${nameOf(level)}, ${vehicle.name}`)
    }
  }
})

test("the first level is kind: a careless child gets to the flag, and one who holds gas and nothing else too", () => {
  const first = LEVELS[0] as LevelRef
  assert.ok(tally(first, careless).finished >= 0.8)
  assert.equal(tally(first, () => () => GAS, 1).finished, 1)
})

test("a thumb that presses gas in bursts, long or short, gets to every flag and never lands on its roof", () => {
  const wrong: string[] = []
  for (const level of ROADS) {
    for (const on of [3, 2, 1, 0.4]) {
      for (let seed = 1; seed <= 5; seed++) {
        const run = driveWith(trackOf(level), scout, bursts(on)(seeded(seed)))
        if (!run || run.crashes > 0) wrong.push(`${nameOf(level)}, ${on} s, child ${seed}: ${run ? `${run.crashes} crashes` : "no flag"}`)
      }
    }
  }
  assert.deepEqual(wrong, [])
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
