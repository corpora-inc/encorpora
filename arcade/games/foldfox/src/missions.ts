// Missions: three at a time, short and concrete ("slide under 5 arches in one
// run"), each sized to the child's own typical run, so there is always one in
// reach. Each finished one is replaced by a new one after the run; every three
// finished raise the fold rank, which multiplies the score and opens animals.

import { Rng } from "./sim/rng.ts"
import type { RunCounts } from "./sim/world.ts"

export type MissionKind =
  | "hops"
  | "ducks"
  | "stars"
  | "distance"
  | "starsTotal"
  | "roof"
  | "powers"
  | "planesTotal"
  | "biome"
  | "near"
  | "streak"
  | "carts"
  | "runs"
  | "pals"
  | "folds"
  | "smash"
  | "boing"

/**
 * A mission as saved: kind, target, progress kept between runs, finished, how many
 * runs it has been held, and for a one-run mission the best run at it. `b` is
 * how much of the run under way is in `p` already; it is never stored.
 */
export type Mission = { k: MissionKind; t: number; p: number; d: boolean; r?: number; h?: number; b?: number }

/** What sizes a mission: this child's own typical run, and what they have met. */
export type Reach = {
  /** Metres of a typical run lately. */
  readonly typ: number
  /** Missions finished before. */
  readonly done: number
  /** The hopper and the boat are met by folding: how many shapes they know. */
  readonly forms: number
}

type Template = {
  readonly kind: MissionKind
  /** Counted within one run (else added up over runs). */
  readonly perRun: boolean
  /** What a run brings for each 100 m, about. 0: sized by missions done, not by distance. */
  readonly per100: number
  /** Added for each mission done before, where distance does not size it. */
  readonly grow: number
  readonly min: number
  readonly max: number
  /** Rounded to a multiple of this. */
  readonly step: number
  /** Not before this many missions are done. */
  readonly from: number
  /** Not before this many shapes are known. */
  readonly forms?: number
}

/** A mission in one run asks for a little more than a typical run brings; one over runs, for a few runs' worth. */
const STRETCH = [0.85, 1, 1.2] as const
const RUNS_WORTH = [2.5, 3.5, 5] as const

const TEMPLATES: readonly Template[] = [
  { kind: "hops", perRun: true, per100: 1.5, grow: 0, min: 2, max: 40, step: 1, from: 0 },
  { kind: "ducks", perRun: true, per100: 1.2, grow: 0, min: 2, max: 40, step: 1, from: 0 },
  { kind: "stars", perRun: true, per100: 17, grow: 0, min: 20, max: 900, step: 5, from: 0 },
  { kind: "distance", perRun: true, per100: 100, grow: 0, min: 150, max: 6000, step: 50, from: 0 },
  { kind: "folds", perRun: false, per100: 0.2, grow: 0, min: 2, max: 25, step: 1, from: 1 },
  { kind: "starsTotal", perRun: false, per100: 17, grow: 0, min: 60, max: 5000, step: 10, from: 2 },
  { kind: "pals", perRun: false, per100: 0.12, grow: 0, min: 1, max: 10, step: 1, from: 3 },
  { kind: "biome", perRun: true, per100: 0.25, grow: 0, min: 1, max: 9, step: 1, from: 4 },
  { kind: "streak", perRun: true, per100: 0, grow: 0.25, min: 7, max: 20, step: 1, from: 5 },
  { kind: "roof", perRun: true, per100: 9, grow: 0, min: 20, max: 900, step: 10, from: 7 },
  { kind: "smash", perRun: false, per100: 0.25, grow: 0, min: 2, max: 40, step: 1, from: 9, forms: 2 },
  { kind: "powers", perRun: false, per100: 0.2, grow: 0, min: 2, max: 25, step: 1, from: 11 },
  { kind: "carts", perRun: false, per100: 0.35, grow: 0, min: 2, max: 60, step: 1, from: 14 },
  { kind: "boing", perRun: false, per100: 0.2, grow: 0, min: 2, max: 40, step: 1, from: 17, forms: 3 },
  { kind: "planesTotal", perRun: false, per100: 0.12, grow: 0, min: 1, max: 20, step: 1, from: 21 },
  { kind: "near", perRun: false, per100: 0, grow: 0.1, min: 2, max: 12, step: 1, from: 26 },
  { kind: "runs", perRun: false, per100: 0, grow: 0.05, min: 3, max: 8, step: 1, from: 6 },
]

const template = (kind: MissionKind): Template => TEMPLATES.find((t) => t.kind === kind) as Template
export const MISSION_KINDS: readonly MissionKind[] = TEMPLATES.map((t) => t.kind)

/** Missions finished for each step of rank. */
export const PER_RANK = 3
export const MAX_RANK = 30

export const multiplierOf = (rank: number): number => 1 + Math.min(rank, MAX_RANK)

/**
 * A new mission for the slot: unlike the others held and the one it follows,
 * sized to this child's own runs. A kind just met comes first.
 */
export function newMission(seed: number, reach: Reach, others: readonly Mission[], after: MissionKind | null = null): Mission {
  const rng = new Rng(seed * 2654435761 + 17)
  const taken = new Set<MissionKind>(others.map((m) => m.k))
  if (after) taken.add(after)
  const options = TEMPLATES.filter((t) => t.from <= reach.done && (t.forms ?? 0) <= reach.forms && !taken.has(t.kind))
  const fresh = options.filter((t) => t.from > 0 && reach.done - t.from < PER_RANK)
  const t = rng.pick(fresh.length > 0 ? fresh : options.length > 0 ? options : [TEMPLATES[0] as Template])
  const want = t.per100 > 0 ? (t.per100 * reach.typ * rng.pick(t.perRun ? STRETCH : RUNS_WORTH)) / 100 : t.min + t.grow * reach.done
  return { k: t.kind, t: Math.min(t.max, Math.max(t.min, Math.round(want / t.step) * t.step)), p: 0, d: false }
}

/** Runs a mission is held before it asks a little less, each time. */
const TIRES = 5

/**
 * After a run that did not finish it: a mission held long comes down towards
 * the child. One nowhere near done in ten runs is not for them now:
 * true, and it gives way to another.
 */
export function tire(m: Mission): boolean {
  if (m.d) return false
  m.r = (m.r ?? 0) + 1
  if (m.r % TIRES !== 0) return false
  const t = template(m.k)
  m.t = Math.max(t.min, m.p + 1, Math.round((m.t * 0.75) / t.step) * t.step)
  return m.r >= TIRES * 2 && Math.max(m.p, m.h ?? 0) < m.t * 0.5
}

export function startingMissions(): Mission[] {
  return [
    { k: "hops", t: 3, p: 0, d: false },
    { k: "stars", t: 30, p: 0, d: false },
    { k: "folds", t: 2, p: 0, d: false },
  ]
}

/** The run's own count for a mission. */
function runValue(kind: MissionKind, counts: RunCounts, distance: number): number {
  switch (kind) {
    case "hops":
      return counts.hops
    case "ducks":
      return counts.ducks
    case "stars":
    case "starsTotal":
      return counts.stars
    case "distance":
      return Math.floor(distance)
    case "roof":
      return Math.floor(counts.roof)
    case "powers":
      return counts.powers
    case "planesTotal":
      return counts.planes
    case "biome":
      return counts.gates
    case "folds":
      return counts.folds
    case "smash":
      return counts.smashes
    case "boing":
      return counts.boings
    case "near":
      return counts.near
    case "streak":
      return counts.bestStreak
    case "carts":
      return counts.carts
    case "runs":
      return 0
    case "pals":
      return counts.pals
  }
}

/** The big number of a run: metres, as the missions, the crown and the lands count them; and, with a mission for metres in hand, how many it asks for. */
export function wayShown(missions: readonly Mission[], distance: number): { readonly metres: number; readonly of: number | null } {
  return { metres: Math.floor(distance), of: missions.find((m) => m.k === "distance" && !m.d)?.t ?? null }
}

/** Progress towards the target with this run so far, 0..target. */
export function progressOf(m: Mission, counts: RunCounts, distance: number): number {
  if (m.d) return m.t
  const run = runValue(m.k, counts, distance)
  return Math.min(m.t, template(m.k).perRun ? run : m.p + run - (m.b ?? 0))
}

/** A mission's progress as a run's card shows it: a one-run mission by that run, the others as kept. */
export function shownAfterRun(m: Mission, counts: RunCounts, distance: number): number {
  if (m.d) return m.t
  return template(m.k).perRun ? Math.min(m.t, runValue(m.k, counts, distance)) : Math.min(m.t, m.p)
}

/** Missions finished by the run so far, newly: each is marked done once. */
export function checkLive(missions: Mission[], counts: RunCounts, distance: number): Mission[] {
  const out: Mission[] = []
  for (const m of missions) {
    if (m.d || m.k === "runs") continue
    if (progressOf(m, counts, distance) >= m.t) {
      m.d = true
      out.push(m)
    }
  }
  return out
}

/** Keep what the run has added so far to a mission counted over runs. Asking again adds only what is new. */
export function bankMission(m: Mission, counts: RunCounts, distance: number): void {
  if (m.d || m.k === "runs" || template(m.k).perRun) return
  const now = runValue(m.k, counts, distance)
  m.p = Math.min(m.t, m.p + now - (m.b ?? 0))
  m.b = now
}

/** At a run's end: keep progress over runs, finish what is finished. Returns the newly finished. */
export function endRun(missions: Mission[], counts: RunCounts, distance: number): Mission[] {
  const out = checkLive(missions, counts, distance)
  for (const m of missions) {
    if (m.d) continue
    if (m.k === "runs") {
      m.p += 1
      if (m.p >= m.t) {
        m.d = true
        out.push(m)
      }
    } else if (template(m.k).perRun) m.h = Math.max(m.h ?? 0, runValue(m.k, counts, distance))
    else bankMission(m, counts, distance)
    delete m.b
  }
  return out
}

/** Short words for a mission. The card shows its sign and its count beside them. */
export function missionText(m: Mission): string {
  const n = m.t
  const s = n === 1 ? "" : "s"
  switch (m.k) {
    case "hops":
      return `Jump ${n} hedge${s} in one run`
    case "ducks":
      return `Slide under ${n} arch${n === 1 ? "" : "es"} in one run`
    case "stars":
      return `Grab ${n} stars in one run`
    case "distance":
      return `Run ${n} m in one run`
    case "starsTotal":
      return `Grab ${n} stars`
    case "roof":
      return `Run ${n} m on rooftops in one run`
    case "powers":
      return `Grab ${n} power-up${s}`
    case "planesTotal":
      return `Fly ${n} paper plane${s}`
    case "biome":
      return `Run through ${n} gate${s} in one run`
    case "near":
      return `Slip past ${n} wall${s} just in time`
    case "streak":
      return `Grab ${n} stars without a gap`
    case "carts":
      return `Dodge ${n} rolling thing${s}`
    case "runs":
      return `Play ${n} run${s}`
    case "pals":
      return `Find ${n} pal piece${s}`
    case "folds":
      return `Fold ${n} sheet${s} of paper`
    case "smash":
      return `Sail through ${n} thing${s} as a boat`
    case "boing":
      return `Bounce off ${n} thing${s} as a hopper`
  }
}

/** The icon class for a mission. */
export function missionIcon(kind: MissionKind): string {
  switch (kind) {
    case "hops":
      return "i-jump"
    case "ducks":
      return "i-slide"
    case "stars":
    case "starsTotal":
    case "streak":
      return "i-star"
    case "distance":
    case "runs":
      return "i-run"
    case "roof":
      return "i-roof"
    case "powers":
    case "planesTotal":
      return "i-plane"
    case "biome":
      return "i-map"
    case "near":
    case "carts":
      return "i-dodge"
    case "pals":
      return "i-pal"
    case "folds":
      return "i-sheet"
    case "smash":
      return "i-boat"
    case "boing":
      return "i-hopper"
  }
}
