// A simple player: the swing behind the title screen, and the load the
// stress check times. It holds when a bloom ahead is in reach and Bobbin is
// falling, and lets go on the rise, as a child learns to.

import type { Sim } from "./sim.ts"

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
      if (sim.x < a.x + 0.5 || sim.vx <= 0) return true
      const deg = (Math.atan2(sim.vy, sim.vx) * 180) / Math.PI
      return !(deg >= style.releaseMin && deg <= style.releaseMax)
    }
    default:
      return false
  }
}
