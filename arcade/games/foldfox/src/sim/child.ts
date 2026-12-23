// Simulated children, for the tests, the career and the game playing itself:
// the autopilot's choices, made a moment late, and now and then not made at
// all, as a child looks away or freezes. They steer by the same moves a finger
// makes and see nothing a player cannot.

import { autopilot } from "./autopilot.ts"
import type { Action } from "./physics.ts"
import { Rng } from "./rng.ts"
import type { World } from "./world.ts"

export type Care = {
  /** How often something in the way is not answered in time. */
  readonly lapse: number
  /** Seconds a choice comes late, and how much that varies. */
  readonly late: number
  readonly vary: number
  /** Seconds to make each swipe of a fold. */
  readonly fold: number
  /** Seconds after which it looks away far more, for a watcher who must see runs end. Left out: never. */
  readonly tires?: number
}

export const CHILDREN = {
  careful: { lapse: 0.03, late: 0.03, vary: 0.03, fold: 0.5 },
  middling: { lapse: 0.1, late: 0.05, vary: 0.05, fold: 0.8 },
  young: { lapse: 0.22, late: 0.07, vary: 0.07, fold: 1.4 },
} as const satisfies Record<string, Care>

/** The two who are newest to it: runs of about sixteen seconds, and of twelve. */
export const NEWEST = {
  beginner: { lapse: 0.45, late: 0.1, vary: 0.1, fold: 1.6 },
  "first steps": { lapse: 0.65, late: 0.12, vary: 0.12, fold: 1.8 },
} as const satisfies Record<string, Care>

/** One child's hands on one run: call every frame with the seconds since the last. */
export function createChild(world: World, care: Care, seed: number): { step(dt: number): void } {
  const rng = new Rng(seed * 7 + 3)
  const seen = new Set<number>()
  let queue: { action: Action; at: number }[] = []
  let t = 0
  let away = -1
  let ready = 0
  return {
    step(dt) {
      t += dt
      const w = world
      if (w.folding || w.teaching) {
        // Nothing moves while it waits: the way shown, after a look at it.
        queue = []
        if (t < ready) return
        if (ready === 0 || t - ready > 0.4) {
          ready = t + care.fold
          return
        }
        const lesson = w.teaching
        w.input(w.folding ? w.folding.want : lesson?.move === "lane" ? (lesson.dir < 0 ? "left" : "right") : lesson?.move === "slide" ? "slide" : "jump")
        ready = t + care.fold
        return
      }
      const r = w.runner
      for (const o of w.track.near(r.z, r.z + w.speed * 1.3)) {
        if (seen.has(o.id) || o.lane !== r.lane) continue
        seen.add(o.id)
        if (o.kind !== "block" && rng.next() < (care.tires !== undefined && t > care.tires ? 0.7 : care.lapse)) away = Math.max(away, t + (o.z - r.z) / w.speed + 0.1)
      }
      const action = autopilot(w)
      if (action && t > away && t > ready) {
        ready = t + care.late + 0.12
        queue.push({ action, at: t + Math.max(0, care.late + (rng.next() * 2 - 1) * care.vary) })
      }
      while (queue.length > 0 && (queue[0] as { at: number }).at <= t) w.input((queue.shift() as { action: Action }).action)
    },
  }
}
