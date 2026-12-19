// A simple player: the swing behind the title screen, and the load the
// stress check times. It holds when a bloom ahead is in reach and Bobbin is
// falling, and lets go on the rise, as a child learns to.

import { rng } from "./endless.ts"
import { type Sim, TICK_HZ } from "./sim.ts"

export type PilotStyle = { readonly releaseMin: number; readonly releaseMax: number; readonly grabBelow: number }

export const PILOT: PilotStyle = { releaseMin: 22, releaseMax: 50, grabBelow: 1.5 }

export function pilot(sim: Sim, style: PilotStyle = PILOT): boolean {
  switch (sim.mode) {
    case "perch":
      return true
    case "air": {
      const a = sim.target()
      if (!a) return false
      if (a.x < sim.x + 0.5) return sim.y < 3
      return sim.vy < style.grabBelow || sim.y < 4
    }
    case "swing": {
      const a = sim.anchor
      if (!a) return false
      // Swinging in place too long (caught a bloom behind): let go on the next rise forward.
      if (sim.airTime > 3.5 && sim.x > a.x && sim.vx > 2 && sim.vy > 0) return false
      if (sim.x < a.x + 0.5 || sim.vx <= 0) return true
      const deg = (Math.atan2(sim.vy, sim.vx) * 180) / Math.PI
      return !(deg >= style.releaseMin && deg <= style.releaseMax)
    }
    default:
      return false
  }
}

/** A player with a person's timing: the pilot's choices `lateS` seconds late, and a new idea each swing of when to let go. */
function person(seed: number, lateS: number, swing: (r: () => number) => PilotStyle): (sim: Sim) => boolean {
  const r = rng(seed)
  const late = Math.round(TICK_HZ * lateS)
  const said: boolean[] = []
  let style: PilotStyle = PILOT
  let wasSwinging = false
  return (sim) => {
    if (sim.mode === "swing" && !wasSwinging) style = swing(r)
    wasSwinging = sim.mode === "swing"
    said.push(pilot(sim, style))
    if (said.length > late + 1) said.shift()
    return said.length > late ? (said[0] as boolean) : false
  }
}

/** A child who plays well: a sixth of a second late, letting go a little early or late each swing. */
export function steady(seed: number): (sim: Sim) => boolean {
  return person(seed, 1 / 6, (r) => {
    const from = 12 + r() * 18
    return { releaseMin: from, releaseMax: from + 18 + r() * 14, grabBelow: -1 + r() * 3.5 }
  })
}

/** A child still learning: a quarter of a second late, and unsure when to let go. */
export function learner(seed: number): (sim: Sim) => boolean {
  return person(seed, 0.25, (r) => {
    const from = 5 + r() * 35
    return { releaseMin: from, releaseMax: from + 12 + r() * 25, grabBelow: -3 + r() * 6 }
  })
}
