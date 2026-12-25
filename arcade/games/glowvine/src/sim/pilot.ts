// A simple player: the swing behind the title screen, and the load the
// stress check times. It holds when a bloom ahead is in reach and Bobbin is
// falling, and lets go on the rise, as a child learns to.

import { atan2, cos, sin } from "./exact.ts"
import { dropAhead, flight, HIT, missOf, momentOf } from "./aim.ts"
import { rng } from "./endless.ts"
import { type Sim, TICK_HZ } from "./sim.ts"
import type { Anchor } from "./world.ts"

/** What a player goes by: the sim itself, or a guess at where Bobbin will be in a moment. */
export type Seen = Pick<Sim, "mode" | "x" | "y" | "vx" | "vy" | "airTime" | "anchor"> & { reachable(): Anchor | null }

export type PilotStyle = { readonly releaseMin: number; readonly releaseMax: number; readonly grabBelow: number }

export const PILOT: PilotStyle = { releaseMin: 22, releaseMax: 50, grabBelow: 1.5 }

/** Seconds on one vine before anybody has had enough. */
const TOO_LONG = 6

export function pilot(sim: Seen, style: PilotStyle = PILOT): boolean {
  switch (sim.mode) {
    case "perch":
      return true
    case "air": {
      const a = sim.reachable()
      if (!a) return false
      if (a.x < sim.x + 0.5) return sim.y < 3
      return sim.vy < style.grabBelow || sim.y < 4
    }
    case "swing": {
      const a = sim.anchor
      if (!a) return false
      // Swinging in place too long (caught a bloom behind): let go on the next rise forward.
      if (sim.airTime > 3.5 && sim.x > a.x && sim.vx > 2 && sim.vy > 0) return false
      // Round and round, and never a rise to let go on: let go anywhere forward.
      if (sim.airTime > TOO_LONG && sim.vx > 3 && sim.y > a.y - 9) return false
      if (sim.x < a.x + 0.5 || sim.vx <= 0) return true
      const deg = (atan2(sim.vy, sim.vx) * 180) / Math.PI
      return !(deg >= style.releaseMin && deg <= style.releaseMax)
    }
    default:
      return false
  }
}

/** Ticks a child stays on one vine for the sake of a drop. */
const PATIENCE = Math.round(TICK_HZ * 4.5)

/** Ticks to feel a catch: a quarter of a second and a bit. */
const FELT = Math.round(TICK_HZ * 0.28)

/** Where the swing will have carried Bobbin in `s` seconds: turned on round the bloom at the speed of now. */
function ahead(sim: Sim, s: number): Seen {
  const a = sim.anchor
  if (!a || s <= 0) return sim
  const rx = sim.x - a.x
  const ry = sim.y - a.y
  const turn = ((rx * sim.vy - ry * sim.vx) / Math.max(1, rx * rx + ry * ry)) * s
  const c = cos(turn)
  const n = sin(turn)
  return { mode: sim.mode, anchor: a, airTime: sim.airTime, x: a.x + rx * c - ry * n, y: a.y + rx * n + ry * c, vx: sim.vx * c - sim.vy * n, vy: sim.vx * n + sim.vy * c, reachable: () => sim.reachable() }
}

/**
 * A player with a person's timing: the pilot's choices `lateS` seconds late,
 * a new idea each swing of when to let go, and a guess, `sees` (0: none, 1:
 * just right), at how far the swing goes on in that time. `eye`: how often,
 * 0 to 1, a moon drop ahead is seen and flown for: held on to the vine until
 * the flight would meet it, a swing or two at most.
 */
function person(seed: number, lateS: number, sees: readonly [number, number], swing: (r: () => number) => PilotStyle, eye = 0): (sim: Sim) => boolean {
  const r = rng(seed)
  const late = Math.round(TICK_HZ * lateS)
  const said: boolean[] = []
  let style: PilotStyle = PILOT
  let guess = 0
  /** World time to let go at for a drop, and when to look for one again. */
  let goAt = -1
  let lookAt = 0
  /** How far off the hand is that lets go for a drop, at most, in seconds. */
  const loose = lateS * 0.4
  let wasSwinging = false
  let swinging = 0
  const passed = new Set<number>()
  const looked = new Set<number>()
  const wants = (sim: Sim): boolean | null => {
    if (eye === 0) return null
    if (sim.mode === "swing" && sim.anchor) {
      const drop = dropAhead(sim.world, sim.anchor.x)
      if (!drop || passed.has(drop.index)) return null
      // A snapdragon throws the way of the drop: hold on and be thrown.
      if (sim.anchor.kind === "fling") return true
      if (swinging > PATIENCE) {
        passed.add(drop.index)
        return null
      }
      if (goAt < 0 && sim.t >= lookAt) {
        // The eye runs ahead along the swing to where letting go meets the drop; the hand is a little early or late.
        const moment = momentOf(sim, 0.02, false)
        lookAt = sim.t + 0.5
        if (moment) goAt = moment.best + (r() + r() - 1) * loose
      }
      // No way to it yet: another swing, while there is patience, if this is the bloom to go from.
      if (goAt < 0) return drop.x - sim.anchor.x < 10 ? true : null
      return sim.t < goAt
    }
    goAt = -1
    lookAt = 0
    if (sim.mode === "air") {
      // On the way to one: no catching a vine short of it.
      const drop = sim.world.drops.find((d) => !d.taken && !d.owned && !passed.has(d.index) && d.x > sim.x && d.x < sim.x + 10)
      if (drop && sim.y > 3 && missOf(flight({ x: sim.x, y: sim.y, vx: sim.vx, vy: sim.vy }, sim.world), drop) < HIT) return false
      // Not flying past it: the bloom just before a drop is the one to catch.
      const next = sim.reachable()
      const coming = sim.world.drops.find((d) => !d.taken && !d.owned && !passed.has(d.index) && d.x > sim.x + 1)
      if (next && coming && sim.airTime > 0.15 && next.x > sim.x - 1 && next.x < coming.x - 1 && next.x > coming.x - 10) return true
    }
    return null
  }
  return (sim) => {
    if (sim.mode === "swing" && !wasSwinging) {
      style = swing(r)
      guess = lateS * (sees[0] + r() * (sees[1] - sees[0]))
      goAt = -1
      lookAt = sim.t + 0.1
      swinging = 0
      const drop = sim.anchor ? dropAhead(sim.world, sim.anchor.x) : null
      if (drop && !looked.has(drop.index)) {
        looked.add(drop.index)
        if (r() >= eye) passed.add(drop.index)
      }
    }
    // Having let go, the hand is up; what it meant to do on the vine is past.
    if (sim.mode !== "swing" && wasSwinging) said.fill(false)
    wasSwinging = sim.mode === "swing"
    swinging += 1
    const aimed = wants(sim)
    // Aiming is looking ahead: not late, only a little off.
    if (aimed !== null && wasSwinging && swinging >= FELT) {
      said.fill(aimed)
      return aimed
    }
    said.push(aimed ?? pilot(wasSwinging ? ahead(sim, guess) : sim, style))
    if (said.length > late + 1) said.shift()
    // Nobody lets go of a vine before they have felt it catch.
    if (wasSwinging && swinging < FELT) return true
    return said.length > late ? (said[0] as boolean) : false
  }
}

/** A child who plays well: a sixth of a second late, letting go a little early or late each swing. */
export function steady(seed: number, eye = 0): (sim: Sim) => boolean {
  return person(seed, 1 / 6, [0.6, 1.15], (r) => {
    const from = 12 + r() * 18
    return { releaseMin: from, releaseMax: from + 18 + r() * 14, grabBelow: -1 + r() * 3.5 }
  }, eye)
}

/** A child still learning: a quarter of a second late, and unsure when to let go. */
export function learner(seed: number, eye = 0): (sim: Sim) => boolean {
  return person(seed, 0.25, [0.3, 1.2], (r) => {
    const from = 5 + r() * 35
    return { releaseMin: from, releaseMax: from + 12 + r() * 25, grabBelow: -3 + r() * 6 }
  }, eye)
}

/** A young child, five or six: a third of a second late, lets go at any time at all, sometimes far too soon. */
export function young(seed: number, eye = 0): (sim: Sim) => boolean {
  return person(seed, 0.33, [0, 1.2], (r) => {
    const from = r() * 40
    return { releaseMin: from, releaseMax: from + 15 + r() * 40, grabBelow: -4 + r() * 8 }
  }, eye)
}

/** Nobody watching at all: taps of about `on` seconds, one about every `every`, as even as a hand is. */
export function tapper(on: number, every: number, seed = 1): (sim: Sim) => boolean {
  const r = rng(seed)
  let held = 0
  let up = 0
  return () => {
    if (held <= 0 && up <= 0) {
      held = Math.max(1, Math.round(on * TICK_HZ * (0.85 + r() * 0.3)))
      up = Math.max(1, Math.round((every - on) * TICK_HZ * (0.85 + r() * 0.3)))
    }
    if (held > 0) {
      held -= 1
      return true
    }
    up -= 1
    return false
  }
}
