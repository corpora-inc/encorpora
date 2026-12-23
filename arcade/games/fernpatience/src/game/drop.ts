// Where a card let go would land. The place it lies over decides; how fast it
// was moving counts only where it lies over nothing much, so a quick, exact
// drop is never carried past its column, and a flick from afar still arrives.

export type Goal = {
  readonly to: number
  readonly x: number
  /** A column may be hit anywhere along it, and a little under it. */
  readonly top: number
  readonly foot: number
}

export type Drop = {
  /** The lead card's corner, and its size. */
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly gap: number
  /** The finger. */
  readonly fx: number
  readonly fy: number
  /** Speed, in pixels a second. */
  readonly vx: number
  readonly vy: number
}

/** Under this much of a card, a goal is only brushed. */
const BRUSH = 0.1
/** From this much, there is no doubt which goal is meant. */
const SURE = 0.35
/** A throw, and how many seconds of its way count. */
const THROW = 700
const AHEAD = 0.09

function covered(d: Drop, x: number, y: number, goals: readonly Goal[], finger: boolean): { to: number; part: number } {
  let to = -1
  let part = BRUSH
  for (const g of goals) {
    const ox = Math.min(x + d.w, g.x + d.w + d.gap) - Math.max(x, g.x - d.gap)
    const oy = Math.min(y + d.h, g.foot) - Math.max(y, g.top - d.h * 0.1)
    const under = finger && d.fx > g.x - d.gap / 2 && d.fx < g.x + d.w + d.gap / 2 && d.fy > g.top - 8 && d.fy < g.foot
    const p = (ox > 0 && oy > 0 ? (ox * oy) / (d.w * d.h) : 0) + (under ? SURE : 0)
    if (p > part) {
      part = p
      to = g.to
    }
  }
  return { to, part }
}

/** The goal a drop goes to now, or -1. */
export function dropGoal(d: Drop, goals: readonly Goal[]): number {
  const here = covered(d, d.x, d.y, goals, true)
  if (here.part >= SURE || Math.hypot(d.vx, d.vy) <= THROW) return here.to
  const there = covered(d, d.x + d.vx * AHEAD, d.y + d.vy * AHEAD, goals, false)
  return there.to >= 0 ? there.to : here.to
}
