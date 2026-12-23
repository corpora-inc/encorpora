// Proof that a stretch of track can be run: a breadth-first search over the
// runner's real physics, choosing a move (or none) at fixed moments. A child's
// hands are not that precise, so the moments are spaced (a tenth of a second
// or more) and the tests run it twice, the second with the moments shifted by
// half a step: a pattern that needs a perfectly timed press fails one of them.

import { type Action, act, cloneRunner, laneX, type Near, newRunner, type Runner, speedAt, step, TICK } from "./physics.ts"

export type SolveOptions = {
  readonly near: Near
  readonly from: number
  readonly to: number
  /** Lanes the runner may start in; all three by default. */
  readonly lanes?: readonly number[]
  /** Seconds between moments of choice. */
  readonly step?: number
  /** Ticks to run before the first choice (shifts the grid). */
  readonly offsetTicks?: number
  /** At most this many states are carried from one moment to the next. */
  readonly width?: number
  /** The track's own ease. */
  readonly ease?: number
}

export type SolveResult = {
  readonly ok: boolean
  /** How far the furthest surviving runner got. */
  readonly reached: number
  /** For a failure: the lanes it started from that could not get through. */
  readonly states: number
}

const ACTIONS: readonly (Action | null)[] = [null, "left", "right", "jump", "slide"]

const key = (r: Runner) =>
  `${r.lane}|${Math.round(r.x * 4)}|${Math.round(r.y * 10)}|${Math.round(r.vy)}|${r.grounded ? 1 : 0}|${Math.round(r.slide * 10)}|${r.slideOnLand ? 1 : 0}`

/** Moves worth trying from a state: a lane change once settled in a lane, a slide when not already sliding. */
function worth(r: Runner, action: Action | null): boolean {
  if (action === "left" || action === "right") return r.x === laneX(r.lane)
  if (action === "slide") return r.slide === 0 && !r.slideOnLand
  return true
}

/** Run ticks; false if it crashed. */
function advance(r: Runner, near: Near, ticks: number, ease: number): boolean {
  for (let i = 0; i < ticks; i++) {
    const hit = step(r, near, TICK, speedAt(r.z, ease))
    if (hit.crash) return false
  }
  return true
}

export function solve(options: SolveOptions): SolveResult {
  const ticks = Math.max(1, Math.round((options.step ?? 0.1) / TICK))
  const width = options.width ?? 600
  const ease = options.ease ?? 0
  let states: Runner[] = []
  for (const lane of options.lanes ?? [0, 1, 2]) {
    const r = newRunner(options.from, lane)
    if (options.offsetTicks && !advance(r, options.near, options.offsetTicks, ease)) continue
    states.push(r)
  }
  let reached = options.from
  let most = states.length
  while (states.length > 0) {
    const z = (states[0] as Runner).z
    reached = Math.max(reached, z)
    if (z >= options.to) return { ok: true, reached, states: most }
    const next = new Map<string, Runner>()
    for (const s of states) {
      for (const action of ACTIONS) {
        if (!worth(s, action)) continue
        const r = cloneRunner(s)
        if (action && !act(r, action, speedAt(r.z, ease))) continue
        if (!advance(r, options.near, ticks, ease)) continue
        const k = key(r)
        if (!next.has(k)) next.set(k, r)
      }
    }
    states = [...next.values()]
    if (states.length > width) states = states.slice(0, width)
    most = Math.max(most, states.length)
  }
  return { ok: false, reached, states: most }
}
