// The one lesson of the road: in the air, press the pad you are not on. It is
// shown by a hand on that pad, never said, in every jump until the first flip,
// and again wherever a gate is still shut.

import { leanCaught, type Sim } from "../sim/sim.ts"
import { groundAt, type Track } from "../sim/track.ts"

export type Pad = "left" | "right"
/** Ticks in the air before the hand comes. */
const LESSON_AIR = 14
/** Seconds in the air a whole turn needs from the first press, and the least a hand already shown stays for. */
const ROOM = 1.2
const LATE = 0.95
/** Metres of air under the wheels that a buggy on its head needs, while it is. */
const CLEAR = 1.7

/** What there is to come down on at `x`: the road, a bridge, a platform where it waits, a seesaw. */
function under(track: Track, x: number): number | null {
  const road = groundAt(track, x)
  if (road !== null) return road
  const plank = track.planks.find((p) => x >= p.ax && x <= p.bx)
  if (plank) return plank.y
  const saw = track.seesaws.find((s) => Math.abs(x - s.px) <= s.half)
  if (saw) return saw.py + saw.half * saw.limit
  const mover = track.movers.find((m) => x >= m.x && x <= m.x + m.width)
  return mover ? mover.y : null
}

/** Seconds until the road as the buggy flies now; 0 where it would not clear the road upside down, or comes down on nothing. */
export function airLeft(sim: Sim): number {
  const ch = sim.chassis
  const g = sim.track.gravity
  if (ch.vx < 6) return 0
  for (let t = 0.05; t < 5; t += 0.05) {
    const ground = under(sim.track, ch.x + ch.vx * t)
    if (ground === null) continue
    const over = ch.y + ch.vy * t - (g * t * t) / 2 - ground
    if (over < 0.8) return t
    if (over < CLEAR && t > 0.25 && t < 0.8) return 0
  }
  return 0
}

/** Where the buggy comes down as it flies now, for the camera to show; `null` where that is on nothing. */
export function landingAt(sim: Sim): { x: number; y: number } | null {
  const ch = sim.chassis
  for (let t = 0; t < 5; t += 0.05) {
    const x = ch.x + ch.vx * t
    const ground = under(sim.track, x)
    if (ground !== null && ch.y + ch.vy * t - (sim.track.gravity * t * t) / 2 - ground < 0.8) return { x, y: ground }
  }
  return null
}

export class Lesson {
  /** The hand is up in this jump. */
  private up = false

  /**
   * The pad to press now, or `null`. `flipped`: the child has made a flip,
   * ever; `gateShut`: one is still needed here. A pedal held since take-off
   * does not lean, so it is never the one that is shown.
   */
  pad(sim: Sim, flipped: boolean, gateShut: boolean): Pad | null {
    if (sim.wheelAir === 0 || sim.status !== "running") this.up = false
    if ((flipped && !gateShut) || sim.status !== "running" || sim.wheelAir <= LESSON_AIR || sim.landing >= 0) return null
    // The flip is made: the hand lifts, and the thumb may.
    if (leanCaught(sim) || Math.abs(sim.airTurn) > 4) return null
    // A hop or a bounce has no time to turn in: there the hand stays away.
    if (sim.leaning === 0) this.up = airLeft(sim) >= (this.up ? LATE : ROOM)
    if (!this.up) return null
    // One way at a time: back, unless that is the thumb that was already down, or the buggy is going over forward.
    return sim.backHeld || (sim.airTurn < -1 && !sim.gasHeld) ? "right" : "left"
  }
}
