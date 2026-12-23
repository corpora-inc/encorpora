// Children who go by the eye alone. They guess how far the swing goes on while
// the hand answers, and guess wrong; they know nothing of the game's own sums
// (`momentOf`), and are as late when they aim as when they do not. The proofs
// that looking pays (src/fair.test.ts) stand on these.

import { dropAhead, flight, missOf } from "../src/sim/aim.ts"
import { rng } from "../src/sim/endless.ts"
import { PILOT, type PilotStyle, pilot, type Seen } from "../src/sim/pilot.ts"
import { DROP_REACH, type Sim, TICK_HZ } from "../src/sim/sim.ts"

const GUESS = DROP_REACH * 0.8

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
  const c = Math.cos(turn)
  const n = Math.sin(turn)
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
      const s = ahead(sim, guess)
      return !(s.vx > 0 && missOf(flight(s, sim.world), drop) < GUESS)
    }
    if (sim.mode === "air") {
      // On the way to one: no catching a vine short of it.
      const drop = sim.world.drops.find((d) => !d.taken && !d.owned && !passed.has(d.index) && d.x > sim.x && d.x < sim.x + 10)
      if (drop && sim.y > 3 && missOf(flight({ x: sim.x, y: sim.y, vx: sim.vx, vy: sim.vy }, sim.world), drop) < GUESS) return false
    }
    return null
  }
  return (sim) => {
    if (sim.mode === "swing" && !wasSwinging) {
      style = swing(r)
      guess = lateS * (sees[0] + r() * (sees[1] - sees[0]))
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
    said.push(wants(sim) ?? pilot(wasSwinging ? ahead(sim, guess) : sim, style))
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

/** A quick, careful child: an eighth of a second late, sees nearly every drop, and lets go on the first rise, in short swings. */
export function quick(seed: number, eye = 0): (sim: Sim) => boolean {
  return person(seed, 1 / 8, [0.8, 1.1], (r) => {
    const from = 4 + r() * 10
    return { releaseMin: from, releaseMax: from + 26 + r() * 10, grabBelow: 2 + r() * 4 }
  }, eye)
}

/** As quick, and never on one vine for a whole swing: let go of by three quarters of a second, come what may. */
export function swift(seed: number, eye = 0): (sim: Sim) => boolean {
  const hand = quick(seed, eye)
  let on = 0
  return (sim) => {
    on = sim.mode === "swing" ? on + 1 : 0
    const press = hand(sim)
    return on < TICK_HZ * 0.75 && press
  }
}
