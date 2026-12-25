import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS } from "../levels.ts"
import { looking, momentOf, STEPS_AT_ONCE } from "./aim.ts"
import { learner } from "./pilot.ts"
import { callOf, Sim, TICK_HZ } from "./sim.ts"
import { buildWorld } from "./world.ts"

const levels = LEVELS.filter((_, i) => i % 4 === 1)
const whole = (sim: Sim) => JSON.stringify([sim.snapshot(), sim.helped, sim.world.caps, sim.world.thorns, sim.world.drops, sim.world.berries, sim.falls, sim.stuck])

/** Fly as a learner; `look` at every tenth of a second on a vine. */
function fly(level: (typeof LEVELS)[number], seed: number, look: (sim: Sim) => void): Sim {
  const sim = new Sim(buildWorld(level.data), { respawn: true, call: callOf(4) })
  const press = learner(seed, 0.8)
  for (let t = 0; t < 40 * TICK_HZ && sim.mode !== "done"; t++) {
    if (sim.mode === "swing" && t % 12 === 0) look(sim)
    sim.step(press(sim))
  }
  return sim
}

test("a look ahead leaves nothing behind: no mushroom, no sleeping bramble, no fall", () => {
  let looks = 0
  for (const level of levels) {
    const flown = fly(level, 3, () => {})
    const looked = fly(level, 3, (sim) => {
      // As a child who has fallen here twice: the next fall would grow a mushroom.
      const stuck = sim.stuck
      sim.stuck = 2
      const before = whole(sim)
      momentOf(sim)
      assert.equal(whole(sim), before, level.data.name)
      sim.stuck = stuck
      looks += 1
    })
    assert.equal(whole(looked), whole(flown), level.data.name)
  }
  assert.ok(looks > 100, `${looks}`)
})

test("a look ahead takes its time over frames: a slice of it is short, the child flies on meanwhile, and it finds the same", () => {
  let found = 0
  let most = 0
  for (const level of levels) {
    fly(level, 5, (sim) => {
      const kept = sim.snapshot()
      const at = sim.anchor
      const once = momentOf(sim)
      const step = sim.step.bind(sim)
      let steps = 0
      sim.step = (hold) => {
        steps += 1
        step(hold)
      }
      const look = looking(sim)
      for (;;) {
        steps = 0
        const next = look.next()
        most = Math.max(most, steps)
        if (next.done) {
          // Compared only where the vine is still held: else the look is let go of.
          assert.deepEqual(next.value, once, level.data.name)
          if (once) found += 1
          break
        }
        // Two ticks of the child's own between slices, holding.
        step(true)
        step(true)
        if (sim.anchor !== at || sim.mode !== "swing") break
      }
      sim.step = step
      sim.restore(kept)
      sim.events.length = 0
    })
  }
  assert.ok(found > 40, `${found}`)
  assert.ok(most < STEPS_AT_ONCE + 500, `${most} steps in one slice`)
})
