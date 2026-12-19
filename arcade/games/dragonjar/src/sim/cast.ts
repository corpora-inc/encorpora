// Where a dropped piece first lands: a circle swept along a direction until
// it meets a creature, a bumper or a wall. The aim guide draws it; the pilot
// plays by it.

import type { Jar } from "./jars.ts"
import type { Body } from "./physics.ts"

export type Landing = {
  /** Where the piece's centre is when it first touches. */
  readonly x: number
  readonly y: number
  /** The creature it touches first, or null for a wall, the floor or a bumper. */
  readonly body: Body | null
}

/** Sweep a circle of radius r from (x, y) along (dx, dy) (a unit vector). */
export function cast(jar: Jar, bodies: readonly Body[], x: number, y: number, r: number, dx: number, dy: number): Landing {
  let best = Infinity
  let hit: Body | null = null
  const circle = (cx: number, cy: number, reach: number): number => {
    // |p + d t - c| = reach, the smaller root ahead of us.
    const ox = x - cx
    const oy = y - cy
    const b = ox * dx + oy * dy
    const c = ox * ox + oy * oy - reach * reach
    if (c < 0) return 0
    const disc = b * b - c
    if (disc < 0) return Infinity
    const t = -b - Math.sqrt(disc)
    return t >= 0 ? t : Infinity
  }
  for (const body of bodies) {
    if (body.dead) continue
    const t = circle(body.x, body.y, body.r + r)
    if (t < best) {
      best = t
      hit = body
    }
  }
  for (const k of jar.bumpers) {
    const t = circle(k.x, k.y, k.r + r)
    if (t < best) {
      best = t
      hit = null
    }
  }
  for (const p of jar.planes) {
    const along = p.nx * dx + p.ny * dy
    if (along >= -1e-9) continue
    const t = (p.d + r - (p.nx * x + p.ny * y)) / along
    if (t >= 0 && t < best) {
      best = t
      hit = null
    }
  }
  if (best === Infinity) best = 0
  return { x: x + dx * best, y: y + dy * best, body: hit }
}
