// A simulated child who can drive: holds gas, and in each jump picks one lean
// (which way, how long) that should land, then lets go a little early or late.
// Star times and the endless canyon's proofs come from it, and so does the
// simulated career: what it can do, a child who has learned to flip can do.

import { BACK, cloneSim, createSim, GAS, gateReady, type Sim, step, TICK_HZ } from "./sim.ts"
import { Recorder, type Tape } from "./tape.ts"
import type { Track } from "./track.ts"
import type { Vehicle } from "./vehicles.ts"

export type Drive = { readonly tape: Tape; readonly ticks: number; readonly crashes: number; readonly flips: number; readonly perfects: number }

/** How long after the wheels leave the ground the driver leans (ticks): a child's reaction. */
export const REACTION = 16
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
  // With a shut gate in sight, a flip is worth more than a few metres.
  const gate = from.track.flipGates[from.gatesOpen]
  const key = gate && !gateReady(from) && gate.x - from.chassis.x < 130 && (sim.gateFlip || sim.gatesOpen > from.gatesOpen) ? 100 : 0
  return key + sim.chassis.x + sim.chassis.vx * 0.3 + (sim.boost / TICK_HZ) * 9 - (k / TICK_HZ) * 21
}

/** The lean that gets furthest from here, and how many ticks to hold it; `null` when none beats sailing straight. */
export function pickLean(sim: Sim): { readonly lean: number; readonly hold: number } | null {
  let best = judge(sim, 0, 0)
  let pick: { lean: number; hold: number } | null = null
  for (const lean of [BACK, GAS]) {
    for (const hold of HOLDS) {
      const score = judge(sim, lean, hold)
      if (score > best) {
        best = score
        pick = { lean, hold }
      }
    }
  }
  return pick
}

/**
 * Drive a level. `error` is how far off the timing is, in seconds (0: exact);
 * `flips` false only holds gas; `fumbles` presses anything in the air; `skip` is how often a jump is let go by (0 to 1). `null` when a crash sends the run back to the start.
 */
export function drive(track: Track, vehicle: Vehicle, options: { readonly flips: boolean; readonly error?: number; readonly seed?: number; readonly skip?: number; readonly fumbles?: boolean; readonly openGates?: boolean }): Drive | null {
  const random = seeded(options.seed ?? 1)
  const sim = createSim(track, vehicle, { openGates: options.openGates ?? false })
  const recorder = new Recorder()
  let flying = false
  let lean = 0
  let hold = 0
  for (let t = 0; t < 120 * TICK_HZ; t++) {
    let input = GAS
    if (options.fumbles) {
      // A child who presses something, or nothing, in the air, and does not look where it leads.
      if (sim.wheelAir === 0) flying = false
      else if (!flying && sim.wheelAir === REACTION && sim.status === "running") {
        flying = true
        hold = random() < 0.5 ? 0 : Math.round((0.1 + random() * 0.5) * TICK_HZ)
        lean = random() < 0.5 ? BACK : GAS
      }
      if (flying) {
        input = hold > 0 ? lean : 0
        hold -= 1
      }
    } else if (options.flips) {
      if (sim.wheelAir === 0) flying = false
      else if (!flying && sim.wheelAir === REACTION && sim.status === "running") {
        flying = true
        const pick = random() < (options.skip ?? 0) ? null : pickLean(sim)
        lean = pick?.lean ?? 0
        hold = pick?.hold ?? 0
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
