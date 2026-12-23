// The game playing itself (`settings.pilot`), like a child who has begun to
// flip: gas on the ground, a lean in some of the jumps, its timing a little
// off. It says which pedals to hold; the game takes them as from a finger.

import { pickLean, REACTION } from "../sim/driver.ts"
import { GAS, type Sim } from "../sim/sim.ts"

export type Pilot = { pedals(sim: Sim): number }

/** How often it lets a jump go by without a lean. */
const SKIP = 0.4
/** How far off its timing is, in ticks. */
const OFF = 12

export function createPilot(random: () => number = Math.random): Pilot {
  let flying = false
  let lean = 0
  let until = 0
  return {
    pedals(sim) {
      if (sim.wheelAir === 0 || sim.status !== "running") {
        flying = false
        return GAS
      }
      if (!flying && sim.wheelAir >= REACTION) {
        flying = true
        const pick = random() < SKIP ? null : pickLean(sim)
        lean = pick?.lean ?? 0
        until = sim.tick + (pick?.hold ?? 0) + (random() * 2 - 1) * OFF
      }
      if (!flying) return GAS
      return sim.tick < until ? lean : 0
    },
  }
}
