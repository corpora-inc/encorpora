// Where Bobbin would fly, let go of now: for the dotted line that teaches a
// child to aim at a moon drop, and for the simulated children who aim.

import { DRAFT_LIFT, DRAFT_TOP, DROP_REACH, GRAVITY, MOON_GRAVITY, SWEET_MAX_DEG, SWEET_MIN_DEG, SWEET_MIN_SPEED, SWEET_PUSH } from "./sim.ts"
import type { Drop, World } from "./world.ts"

export type Moving = { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number }

const STEP = 1 / 40
/** A drop this far past the bloom, or less, can be flown to from it. */
const NEAR = 11.5

/** The flight from a release now, a point every fortieth of a second, until it is low or `seconds` have gone. */
export function flight(from: Moving, world: Pick<World, "zones">, seconds = 1.6): { x: number; y: number }[] {
  let { x, y, vx, vy } = from
  const speed = Math.hypot(vx, vy)
  const deg = (Math.atan2(vy, vx) * 180) / Math.PI
  if (vx > 0 && speed >= SWEET_MIN_SPEED && deg >= SWEET_MIN_DEG && deg <= SWEET_MAX_DEG) {
    vx += (vx / speed) * SWEET_PUSH
    vy += (vy / speed) * SWEET_PUSH
  }
  const out: { x: number; y: number }[] = []
  for (let t = 0; t < seconds && y > 1; t += STEP) {
    let gravity = GRAVITY
    for (const z of world.zones) {
      const dx = (x - z.x) / z.rx
      const dy = (y - z.y) / z.ry
      if (z.kind === "moon" ? dx * dx + dy * dy < 1 : Math.abs(dx) < 1 && Math.abs(dy) < 1) {
        if (z.kind === "moon") gravity = GRAVITY * MOON_GRAVITY
        else if (vy < DRAFT_TOP) gravity = GRAVITY - DRAFT_LIFT
      }
    }
    vy -= gravity * STEP
    x += vx * STEP
    y += vy * STEP
    out.push({ x, y })
  }
  return out
}

/** How near the flight comes to the drop, in metres. */
export function missOf(path: readonly { readonly x: number; readonly y: number }[], drop: Pick<Drop, "x" | "y">): number {
  let best = Number.POSITIVE_INFINITY
  for (const p of path) best = Math.min(best, Math.hypot(p.x - drop.x, p.y - drop.y))
  return best
}

/** The moon drop to fly for from the bloom at `bloom`: the first ahead that is not taken, if it is near enough. */
export function dropAhead(world: Pick<World, "drops">, bloom: number): Drop | null {
  let best: Drop | null = null
  for (const d of world.drops) if (!d.taken && !d.owned && d.x > bloom + 1 && d.x < bloom + NEAR && (!best || d.x < best.x)) best = d
  return best
}

export const HIT = DROP_REACH * 0.8
