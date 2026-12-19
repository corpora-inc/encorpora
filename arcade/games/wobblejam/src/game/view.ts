// How the arena maps to the screen: a three-quarter view (the floor tilted
// away, towers standing up), turned a quarter on an upright screen so the
// arena's long side runs along the screen's long side, zoomed so a critter
// reads well on a phone, and a camera that follows the child.

import type { Arena } from "../sim/arenas.ts"

/** How much the floor is foreshortened: 1 is straight down, 0 edge on. */
export const TILT = 0.64

export type View = {
  /** CSS pixels. */
  readonly width: number
  readonly height: number
  /** CSS pixels per metre. */
  readonly scale: number
  /** The world turned a quarter (an upright screen). */
  readonly turned: boolean
  /** The camera's world point at the middle of the play area. */
  readonly cx: number
  readonly cy: number
  /** The play area's middle on screen (the HUD takes a strip at the top). */
  readonly ox: number
  readonly oy: number
}

/** World (x, y) as view axes (a across, b down the screen), before the tilt. */
export function toAxes(turned: boolean, x: number, y: number): [number, number] {
  return turned ? [y, -x] : [x, y]
}

/** A direction on screen (right, down) as a direction in the world. */
export function screenToWorldDir(turned: boolean, sx: number, sy: number): [number, number] {
  return turned ? [-sy, sx] : [sx, sy]
}

/** A world point (and a height) on screen. */
export function project(v: View, x: number, y: number, z = 0): [number, number] {
  const [a, b] = toAxes(v.turned, x - v.cx, y - v.cy)
  return [v.ox + a * v.scale, v.oy + b * v.scale * TILT - z * v.scale * 0.92]
}

/** The arena's extent along the view axes. */
export function arenaAxes(arena: Arena, turned: boolean): { across: number; down: number } {
  return turned ? { across: arena.d, down: arena.w } : { across: arena.w, down: arena.d }
}

export type Frame = { readonly width: number; readonly height: number; readonly top: number; readonly bottom: number; readonly left: number; readonly right: number }

/**
 * How far the camera may zoom on a frame: out to the overview (`scale`, the
 * zoom the title uses) and in close enough that the child's critter and the
 * one it is facing fill a phone (`near`).
 */
export function zoomRange(arena: Arena, frame: Frame): { scale: number; near: number; turned: boolean } {
  const { scale, turned } = zoomFor(arena, frame)
  const w = frame.width - frame.left - frame.right
  const h = frame.height - frame.top - frame.bottom
  const near = Math.max(scale, Math.min(72, Math.min(w, h / TILT) / 6.4))
  return { scale, near, turned }
}

/**
 * The zoom that frames the child and the critters that matter (`points`, in
 * the world), with room round them, between the range's two ends.
 */
export function framing(range: { scale: number; near: number; turned: boolean }, frame: Frame, points: readonly (readonly [number, number])[]): number {
  if (points.length === 0) return range.scale
  let a0 = Number.POSITIVE_INFINITY
  let a1 = Number.NEGATIVE_INFINITY
  let b0 = Number.POSITIVE_INFINITY
  let b1 = Number.NEGATIVE_INFINITY
  for (const [x, y] of points) {
    const [a, b] = toAxes(range.turned, x, y)
    a0 = Math.min(a0, a)
    a1 = Math.max(a1, a)
    b0 = Math.min(b0, b)
    b1 = Math.max(b1, b)
  }
  const w = frame.width - frame.left - frame.right
  const h = frame.height - frame.top - frame.bottom
  const want = Math.min(w / (a1 - a0 + 4.2), h / ((b1 - b0 + 4.6) * TILT + 3.2))
  return Math.max(range.scale, Math.min(range.near, want))
}

/**
 * The zoom for a frame: enough arena in view to see what is coming, a
 * critter never smaller than a fingertip, never so big that the arena
 * shrinks to a corner on a large screen.
 */
export function zoomFor(arena: Arena, frame: Frame): { scale: number; turned: boolean } {
  const w = frame.width - frame.left - frame.right
  const h = frame.height - frame.top - frame.bottom
  const turned = h > w * 1.08
  const { across, down } = arenaAxes(arena, turned)
  // Fit most of the arena, then clamp: at least 13 m across the short side.
  const fit = Math.min(w / (across + 1.5), h / ((down + 2.5) * TILT + 2.2))
  const readable = Math.min(w, h / TILT) / 10.5
  const scale = Math.max(22, Math.min(64, Math.max(fit, Math.min(readable, 44))))
  return { scale, turned }
}

/** The camera: follow a point, keep the arena's edge from leaving more than a margin of empty screen. */
export function follow(arena: Arena, frame: Frame, scale: number, turned: boolean, fx: number, fy: number, lift = 0, reach = 0): View {
  const w = frame.width - frame.left - frame.right
  const h = frame.height - frame.top - frame.bottom
  const ox = frame.left + w / 2
  // The focus sits a little low, more so under a tall tower, so the tower stays in view.
  const oy = frame.top + h / 2 + scale * 0.6 + Math.min(lift, h * 0.18)
  const { across, down } = arenaAxes(arena, turned)
  const [fa, fb] = toAxes(turned, fx, fy)
  const halfA = w / 2 / scale
  const halfB = h / 2 / (scale * TILT)
  // How far past the edge the camera may look: more at the far edge, where towers stand up toward the HUD.
  const clampAxis = (value: number, half: number, extent: number, near: number, far: number) => {
    const lo = -(extent / 2 + far - half)
    const hi = extent / 2 + near - half
    return lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, value))
  }
  // `reach`: extra room past every edge, to watch a splash out in the water.
  const a = clampAxis(fa, halfA, across, 0.8 + reach, 0.8 + reach)
  const b = clampAxis(fb, halfB, down, 1.4 + reach, 1.4 + reach + Math.min(4, 140 / scale))
  // Back from view axes to world.
  const [cx, cy] = turned ? [-b, a] : [a, b]
  return { width: frame.width, height: frame.height, scale, turned, cx, cy, ox, oy }
}
