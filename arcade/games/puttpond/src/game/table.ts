// Where a hole goes on a screen, and what a finger on it means. A tall frame
// has the hole upright; a wide one lays it on its side, the tee to the left.
// Every hole is the same size, so nothing is ever cut off.

import type { Rect } from "../../../../parts/shell/index.ts"
import { L, type Shot, type Spot, W } from "../core/sim.ts"

export type View = { readonly turned: boolean; /** Pixels to a course unit. */ readonly s: number; readonly x: number; readonly y: number }
export function fitHole(area: Rect): View {
  const upright = Math.min(area.w / W, area.h / L)
  const lying = Math.min(area.w / L, area.h / W)
  const turned = lying > upright
  const s = Math.max(upright, lying)
  return { turned, s, x: area.x + (area.w - (turned ? L : W) * s) / 2, y: area.y + (area.h - (turned ? W : L) * s) / 2 }
}
export const toScreen = (v: View, [x, y]: Spot): Spot => (v.turned ? [v.x + (L - y) * v.s, v.y + x * v.s] : [v.x + x * v.s, v.y + y * v.s])
export const toCourse = (v: View, sx: number, sy: number): Spot => (v.turned ? [(sy - v.y) / v.s, L - (sx - v.x) / v.s] : [(sx - v.x) / v.s, (sy - v.y) / v.s])
/** A turn on the screen, as a turn on the course. */
export const courseAngle = (v: View, angle: number): number => (v.turned ? angle - Math.PI / 2 : angle)
/** What stands upright is drawn turned by this much. */
export const upright = (v: View): number => (v.turned ? -Math.PI / 2 : 0)

/** A pull shorter than this is let go of, and nothing is hit. */
export const LEAST_PULL = 16
/** A pull this long is as hard as it gets: within a thumb's reach on a phone. */
export const longPull = (v: View): number => Math.max(96, Math.min(190, v.s * 42))
/** What a thumb can still do when it began near an edge. */
export const SHORT_PULL = 58
/** How far the finger can go that way before the glass ends. */
export function roomFor(frame: { readonly w: number; readonly h: number }, x: number, y: number, dx: number, dy: number): number {
  const far = Math.sqrt(dx * dx + dy * dy) || 1
  const across = dx === 0 ? Number.POSITIVE_INFINITY : (dx > 0 ? frame.w - x : x) / (Math.abs(dx) / far)
  const down = dy === 0 ? Number.POSITIVE_INFINITY : (dy > 0 ? frame.h - y : y) / (Math.abs(dy) / far)
  return Math.min(across, down) - 6
}
/** Pulled back by `dx`, `dy` pixels: it goes the other way. `null`: hardly pulled. `room`: a finger that began near an edge has less way to go, and is as strong. */
export function pulled(v: View, dx: number, dy: number, room = Number.POSITIVE_INFINITY): Shot | null {
  const far = Math.sqrt(dx * dx + dy * dy)
  if (far < LEAST_PULL) return null
  const share = Math.min(1, (far - LEAST_PULL) / (Math.max(SHORT_PULL, Math.min(longPull(v), room)) - LEAST_PULL))
  return { angle: courseAngle(v, Math.atan2(-dy, -dx)), power: share ** 1.2 }
}
/** While a finger is held still the strength goes up and down, once in this many seconds. */
export const SWING_S = 2.6
export const swing = (held: number): number => {
  const t = (held / SWING_S) % 1
  return t < 0.5 ? t * 2 : 2 - t * 2
}
