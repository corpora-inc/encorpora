// A simulated child who can drive: holds gas, and in each jump picks one lean
// (which way, how long) that should land, then lets go a little early or late.
// Star times and the endless canyon's proofs come from it, and so does the
// simulated career: what it can do, a child who has learned to flip can do.

import { BACK, cloneSim, createSim, GAS, gateReady, type Input, leanCaught, type Sim, type SimOptions, step, TICK_HZ } from "./sim.ts"
import { Recorder, type Tape } from "./tape.ts"
import type { Track } from "./track.ts"
import type { Vehicle } from "./vehicles.ts"

export type Drive = { readonly tape: Tape; readonly ticks: number; readonly crashes: number; readonly flips: number; readonly perfects: number; /** Times turned back at a gate, as the next run takes them on. */ readonly misses: number }

/** How long after the wheels leave the ground the driver leans (ticks): a child's reaction. */
export const REACTION = 16
/** Back turns the buggy over; gas kept down lands it driving. */
const PLANS: readonly Lean[] = [BACK, GAS].flatMap((lean) => [
  ...[36, 54, 72, 90, 108, 126].map((hold) => ({ lean, hold, again: false })),
  // A second flip, with room on either side: the first that can be made is made only just.
  ...[168, 195, 225].map((hold) => ({ lean, hold, again: true })),
])

export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** What a hand does in a jump: which pedal, for how long, and whether it goes for a second flip. */
export type Lean = { readonly lean: Input; readonly hold: number; readonly again: boolean }
/** One press is one flip, however long it is held: for a second, let go for a tick and press again. */
export const press = (sim: Sim, plan: Pick<Lean, "lean" | "again">): Input => (plan.again && leanCaught(sim) ? 0 : plan.lean)

/** What this leads to, in metres gained, a little after landing. */
function judge(from: Sim, plan: Lean): number {
  const sim = cloneSim(from)
  let landed = 0
  let k = 0
  for (; k < 600 && landed < 70; k++) {
    const flying = landed === 0 && sim.wheelAir > 0
    if (!flying) landed++
    step(sim, flying ? (k < plan.hold ? press(sim, plan) : 0) : GAS)
    sim.events.length = 0
    if (sim.status === "crashed") return Number.NEGATIVE_INFINITY
    if (sim.status === "finished") break
  }
  // With a shut gate in sight, a flip is worth more than a few metres.
  const gate = from.track.flipGates[from.gatesOpen]
  const key = gate && !gateReady(from) && gate.x - from.chassis.x < 130 && (sim.gateFlip || sim.gatesOpen > from.gatesOpen) ? 100 : 0
  return key + sim.chassis.x + sim.chassis.vx * 0.3 + (sim.boost / TICK_HZ) * 9 - (k / TICK_HZ) * 21
}

const SAIL: Lean = { lean: 0, hold: 0, again: false }
/** The lean that gets furthest from here; `null` when none beats sailing straight. */
export function pickLean(sim: Sim): Lean | null {
  let best = judge(sim, SAIL)
  let pick: Lean | null = null
  for (const plan of PLANS) {
    const score = judge(sim, plan)
    if (score > best) {
      best = score
      pick = plan
    }
  }
  return pick
}

/** One child's hands: which pedals are down now. Asked once a tick, with the run as it stands. */
export type Hands = (sim: Sim) => Input

export type Ways = {
  /** Leans where a lean gets further; `false` holds gas and no more. */
  readonly flips: boolean
  /** How far off the timing is, in seconds (0: exact). */
  readonly error?: number
  /** How often a jump is let go by (0 to 1). */
  readonly skip?: number
  /** Presses anything in the air, and does not look where it leads. */
  readonly fumbles?: boolean
}

/** A child who drives: gas on the ground, and in the air what `ways` says. */
export function childHands(ways: Ways, random: () => number): Hands {
  let flying = false
  let plan = SAIL
  let left = 0
  return (sim) => {
    if (!ways.flips && !ways.fumbles) return GAS
    if (sim.wheelAir === 0) flying = false
    else if (!flying && sim.wheelAir === REACTION && sim.status === "running") {
      flying = true
      if (ways.fumbles) {
        left = random() < 0.5 ? 0 : Math.round((0.1 + random() * 0.5) * TICK_HZ)
        plan = { lean: random() < 0.5 ? BACK : GAS, hold: left, again: false }
      } else {
        plan = (random() < (ways.skip ?? 0) ? null : pickLean(sim)) ?? SAIL
        left = plan.hold
        if (left > 0) left = Math.max(1, Math.round(left + (random() + random() - 1) * 1.5 * (ways.error ?? 0) * TICK_HZ))
      }
    }
    if (!flying) return GAS
    return left-- > 0 ? press(sim, plan) : 0
  }
}

/** A pedal pattern that goes on and on, begun anywhere in it: `period` ticks long. */
const beat = (period: number, at: (t: number) => Input) => (random: () => number): Hands => {
  let t = Math.floor(random() * period)
  return () => at(t++ % period)
}
/** Hands with no thought in them: what flipping has to beat. */
export const MINDLESS: Readonly<Record<string, (random: () => number) => Hands>> = {
  "holds gas": () => () => GAS,
  "lets go every two seconds": beat(240, (t) => (t < 15 ? 0 : GAS)),
  "taps gas fast": beat(36, (t) => (t < 20 ? GAS : 0)),
  "holds gas, taps back": beat(90, (t) => (t < 45 ? GAS : GAS | BACK)),
  "holds gas, back a second on and a second off": beat(240, (t) => (t < 120 ? GAS : GAS | BACK)),
  "holds gas, back a second and a half on and off": beat(360, (t) => (t < 180 ? GAS : GAS | BACK)),
  "holds gas, back two seconds on and off": beat(480, (t) => (t < 240 ? GAS : GAS | BACK)),
  "holds gas, back three seconds on and off": beat(720, (t) => (t < 360 ? GAS : GAS | BACK)),
  "holds gas, back in every jump to the ground": (random) => {
    let late = 0
    return (sim) => {
      if (sim.wheelAir === 1) late = 14 + Math.floor(random() * 30)
      return sim.wheelAir > late && sim.wheelAir > 1 ? GAS | BACK : GAS
    }
  },
  "one pedal, then the other": beat(120, (t) => (t < 90 ? GAS : BACK)),
  "presses anything": (random) => {
    let t = 0
    let until = 0
    let input: Input = GAS
    return () => {
      if (t >= until) {
        input = random() < 0.6 ? GAS : random() < 0.6 ? BACK : 0
        until = t + 12 + Math.floor(random() * 60)
      }
      t++
      return input
    }
  },
}

/**
 * A small child's thumb: gas down for about `on` seconds, up for about a third
 * of one, never quite the same twice. Not on the list above, where flipping is
 * to beat every hand: these children are driving, and are to get there.
 */
export const bursts = (on: number) => (random: () => number): Hands => {
  let left = 0
  let down = false
  return () => {
    if (left-- <= 0) {
      down = !down
      left = Math.round((down ? on * (0.6 + 0.8 * random()) : 0.35 * (0.5 + random())) * TICK_HZ)
    }
    return down ? GAS : 0
  }
}

/** Drive a level for two minutes at most. `null`: a crash sent the run back to the start, or time was up. */
export function driveWith(track: Track, vehicle: Vehicle, hands: Hands, options: SimOptions = {}): Drive | null {
  const sim = createSim(track, vehicle, options)
  const recorder = new Recorder()
  for (let t = 0; t < 120 * TICK_HZ; t++) {
    const input = hands(sim)
    recorder.push(input)
    step(sim, input)
    sim.events.length = 0
    if (sim.status === "finished") return { tape: recorder.tape, ticks: sim.finishTick, crashes: sim.stats.crashes, flips: sim.stats.flips, perfects: sim.stats.perfects, misses: sim.gateMisses }
    if (sim.status === "crashed" && sim.checkpoint < 0) return null
  }
  return null
}

/** The same, for a child who drives one of `ways`. */
export const drive = (track: Track, vehicle: Vehicle, options: Ways & { readonly seed?: number; readonly openGates?: boolean }): Drive | null =>
  driveWith(track, vehicle, childHands(options, seeded(options.seed ?? 1)), { openGates: options.openGates ?? false })
