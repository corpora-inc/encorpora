// A simulated child who can drive: holds gas, and in each jump picks one lean
// (which way, how long) that should land, then lets go a little early or late.
// Star times and the endless canyon's proofs come from it, and so does the
// simulated career: what it can do, a child who has learned to flip can do.

import { BACK, cloneSim, createSim, GAS, type Sim, step, TICK_HZ } from "./sim.ts"
import { Recorder, type Tape } from "./tape.ts"
import type { Track } from "./track.ts"
import type { Vehicle } from "./vehicles.ts"

export type Drive = { readonly tape: Tape; readonly ticks: number; readonly crashes: number; readonly flips: number; readonly perfects: number }

/** How long after the wheels leave the ground the driver leans (ticks): a child's reaction. */
const REACTION = 16
const HOLDS = [36, 54, 72, 90, 108, 126, 150, 180, 220]

export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** What a lean of `hold` ticks leads to, in metres gained, a little after landing. */
function judge(from: Sim, lean: number, hold: number): number {
  const sim = cloneSim(from)
  let landed = 0
  let k = 0
  for (; k < 600 && landed < 70; k++) {
    const flying = landed === 0 && sim.wheelAir > 0
    if (!flying) landed++
    step(sim, flying ? (k < hold ? lean : 0) : GAS)
    sim.events.length = 0
    if (sim.status === "crashed") return Number.NEGATIVE_INFINITY
    if (sim.status === "finished") break
  }
  return sim.chassis.x + sim.chassis.vx * 0.3 + (sim.boost / TICK_HZ) * 9 - (k / TICK_HZ) * 21
}

/**
 * Drive a level. `error` is how far off the timing is, in seconds (0: exact);
 * `flips` false only holds gas; `skip` is how often a jump is let go by (0 to 1). `null` when a crash sends the run back to the start.
 */
export function drive(track: Track, vehicle: Vehicle, options: { readonly flips: boolean; readonly error?: number; readonly seed?: number; readonly skip?: number }): Drive | null {
  const random = seeded(options.seed ?? 1)
  const sim = createSim(track, vehicle)
  const recorder = new Recorder()
  let flying = false
  let lean = 0
  let hold = 0
  for (let t = 0; t < 120 * TICK_HZ; t++) {
    let input = GAS
    if (options.flips) {
      if (sim.wheelAir === 0) flying = false
      else if (!flying && sim.wheelAir === REACTION && sim.status === "running") {
        flying = true
        hold = 0
        const skipped = random() < (options.skip ?? 0)
        let best = judge(sim, 0, 0)
        for (const way of skipped ? [] : [BACK, GAS]) {
          for (const h of HOLDS) {
            const score = judge(sim, way, h)
            if (score > best) {
              best = score
              lean = way
              hold = h
            }
          }
        }
        if (hold > 0) hold = Math.max(1, Math.round(hold + (random() + random() - 1) * 1.5 * (options.error ?? 0) * TICK_HZ))
      }
      if (flying) {
        input = hold > 0 ? lean : 0
        hold -= 1
      }
    }
    recorder.push(input)
    step(sim, input)
    sim.events.length = 0
    if (sim.status === "finished") return { tape: recorder.tape, ticks: sim.finishTick, crashes: sim.stats.crashes, flips: sim.stats.flips, perfects: sim.stats.perfects }
    if (sim.status === "crashed" && sim.checkpoint < 0) return null
  }
  return null
}
