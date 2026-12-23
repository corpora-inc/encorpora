// A runner that plays itself: behind the title screen, and under the
// acceptance check's stress load. Simple rules, cheap enough for every frame:
// jump hedges, slide arches, pick the lane with the longest way ahead, drift
// to stars.

import { type Action, airTime, BLOCK_H, blockSurface, HALF_D, laneX, STEP } from "./physics.ts"
import type { World } from "./world.ts"

const LOOK = 90

/** Metres of running in a lane before something there must be gone round. */
function freeRun(w: World, lane: number): number {
  const r = w.runner
  let best = LOOK
  for (const o of w.track.near(r.z - HALF_D, r.z + LOOK)) {
    if (o.lane !== lane || o.broken) continue
    const ahead = o.z - (r.z + HALF_D)
    if (o.kind === "wall" || o.kind === "cart") {
      if (o.z + o.len < r.z - HALF_D) continue
      best = Math.min(best, Math.max(0, ahead))
    } else if (o.kind === "block") {
      if (o.z + o.len < r.z) continue
      // Up its ramp from in front: fine. Beside it, below its top, or at a bare front: a wall.
      if (ahead >= 0 && o.ramp > 0) continue
      const surface = ahead >= 0 ? BLOCK_H : blockSurface(o, r.z)
      if (surface <= r.y + STEP) continue
      best = Math.min(best, Math.max(0, ahead))
    }
  }
  return best
}

/** Whether the runner can move into a lane now: nothing solid alongside. */
function canEnter(w: World, lane: number): boolean {
  const r = w.runner
  for (const o of w.track.near(r.z - 1.5, r.z + w.speed * 0.25 + 1.5)) {
    if (o.lane !== lane || o.broken) continue
    if (o.kind === "wall" || o.kind === "cart") return false
    if (o.kind === "block" && blockSurface(o, Math.max(o.z, r.z)) > r.y + STEP) return false
  }
  return true
}

function lowOrHigh(w: World, lane: number, ahead: number): boolean {
  const r = w.runner
  for (const o of w.track.near(r.z, r.z + ahead)) if (o.lane === lane && (o.kind === "hedge" || o.kind === "arch") && o.z > r.z) return true
  return false
}

export function autopilot(w: World, chaseStars = true): Action | null {
  if (w.folding) return w.folding.want
  const r = w.runner
  const speed = w.speed
  if (w.flying) {
    // Follow the sky's stars.
    for (const s of w.track.stars) {
      if (s.z < r.z + 4 || s.taken) continue
      if (s.z > r.z + 30) break
      if (s.lane !== r.lane && r.x === laneX(r.lane)) return s.lane < r.lane ? "left" : "right"
      break
    }
    return null
  }
  // Hedges and arches in this lane (or the one it is moving to): jump and slide.
  let soon = false
  for (const o of w.track.near(r.z - HALF_D, r.z + speed + 4)) {
    if (o.lane !== r.lane || o.broken) continue
    const d = o.z - (r.z + HALF_D)
    if (d < -o.len) continue
    if ((o.kind === "hedge" || o.kind === "arch") && d < speed * 0.8) soon = true
    if (o.kind === "hedge" && r.y < 0.9) {
      const at = (speed * airTime(speed)) / 2 - 0.9
      // In the air already: press anyway, the world holds it until landing.
      if ((r.grounded || r.vy < 0) && d <= at && d > -0.5) return "jump"
    } else if (o.kind === "arch") {
      if (d <= 2.2 && r.slide === 0 && !r.slideOnLand) return "slide"
    }
  }

  if (r.x !== laneX(r.lane)) return null

  // The lane with the longest way ahead, when this one is closing.
  const here = freeRun(w, r.lane)
  if (here < speed * 1.4 + 6) {
    let pick: { dir: -1 | 1; run: number } | null = null
    for (const dir of [-1, 1] as const) {
      const lane = r.lane + dir
      if (lane < 0 || lane > 2 || !canEnter(w, lane)) continue
      let run = freeRun(w, lane)
      // Through to the far lane if this one is no better.
      const far = lane + dir
      if (far >= 0 && far <= 2 && run < here + 4) run = Math.max(run, freeRun(w, far) - 4)
      if (!pick || run > pick.run) pick = { dir, run }
    }
    if (pick && pick.run > here + 2) return pick.dir === -1 ? "left" : "right"
    return null
  }

  // Not off a roof, and not into a lane with a hedge or arch close ahead.
  if (!chaseStars || !r.grounded || soon || r.y > 0.5) return null
  // Nothing in the way: drift towards stars beside.
  for (const s of w.track.stars) {
    if (s.z < r.z + 6 || s.taken) continue
    if (s.z > r.z + 24) break
    if (s.lane === r.lane) return null
    const dir = s.lane < r.lane ? -1 : 1
    const lane = r.lane + dir
    if (canEnter(w, lane) && freeRun(w, lane) > speed * 2 && Math.abs(s.y - (r.y + 0.9)) < 1 && !lowOrHigh(w, lane, speed * 1.2)) return dir === -1 ? "left" : "right"
    return null
  }
  return null
}
