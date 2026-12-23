// Where Bobbin would fly, let go of now: for the dotted line that teaches a
// child to aim at a moon drop, and for the simulated children who aim.

import { DT, type Sim, DRAFT_LIFT, DRAFT_TOP, DROP_REACH, GRAVITY, MOON_GRAVITY, SWEET_MAX_DEG, SWEET_MIN_DEG, SWEET_MIN_SPEED, SWEET_PUSH } from "./sim.ts"
import type { Drop, World } from "./world.ts"

export type Moving = { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number }

const STEP = 1 / 40
/** A drop this far past the bloom, or less, can be flown to from it. */
const NEAR = 14.5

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

export const HIT = DROP_REACH * 0.9

/** When to let go for the drop ahead. */
export type Moment = {
  /** World time (`Sim.t`): the sign to let go begins, and ends. */
  readonly from: number
  readonly to: number
  /** The very middle of the true moment. */
  readonly best: number
  /** The flight from the middle of it, up to the drop. */
  readonly path: readonly { readonly x: number; readonly y: number }[]
  readonly drop: number
}

/** A child lets go about this long after the sign. */
export const REACTION = 0.25
/** The sign is never shorter than this. */
export const SIGN = 0.36
/** The least of true moments worth a sign. */
const LEAST = 0.09
const LOOK = 2.2

/**
 * Swing on in thought, holding, and find when letting go flies to the drop.
 * The sim is left as it was. The sign begins early enough that a child who
 * answers it a quarter of a second later answers it in time.
 */
export function momentOf(sim: Sim, least = LEAST): Moment | null {
  if (sim.mode !== "swing" || !sim.anchor) return null
  const drop = dropAhead(sim.world, sim.anchor.x)
  if (!drop) return null
  const near = Math.max(HIT, sim.call * 0.92)
  const kept = sim.snapshot()
  const at = { x: drop.x, y: drop.y }
  const start = sim.t
  let first = -1
  let last = -1
  let middle: Moving | null = null
  const seen: Moving[] = []
  const stride = 3
  for (let i = 0; i < LOOK / DT; i++) {
    sim.step(true)
    // A puff gone, a snapdragon's throw, a bramble: no swing to let go of.
    if ((sim.mode as string) !== "swing") break
    if (i % stride !== 0) continue
    const now: Moving = { x: sim.x, y: sim.y, vx: sim.vx, vy: sim.vy }
    if (now.vx > 0 && now.vy > (at.y < 7 ? -9 : -1) && missOf(flight(now, sim.world), at) < near) {
      if (first < 0) first = i
      last = i
      seen.push(now)
    } else if (first >= 0) {
      // One that will be over before a child could answer is no use: look on for the next swing's.
      if ((last - first + stride) * DT >= least && last * DT > REACTION + 0.06) break
      first = -1
      seen.length = 0
    }
  }
  if (first >= 0 && (last - first + stride) * DT >= least && last * DT > REACTION + 0.06) middle = seen[seen.length >> 1] as Moving
  const world = sim.world
  sim.restore(kept)
  sim.events.length = 0
  if (!middle) return null
  const a = start + (first + 1) * DT
  const b = start + (last + stride) * DT
  // Long enough: the sign is the moment itself. Too short: it comes before, so that a child's answer falls in the middle.
  const from = Math.max(start, b - a >= SIGN ? a : Math.min(a, (a + b) / 2 - REACTION))
  const path = flight(middle, world, 1.5)
  let meet = 0
  for (let i = 1; i < path.length; i++) if (Math.hypot((path[i] as Moving).x - at.x, (path[i] as Moving).y - at.y) < Math.hypot((path[meet] as Moving).x - at.x, (path[meet] as Moving).y - at.y)) meet = i
  return { best: (a + b) / 2, from, to: Math.max(b, from + SIGN), path: path.slice(0, meet + 1), drop: drop.index }
}
