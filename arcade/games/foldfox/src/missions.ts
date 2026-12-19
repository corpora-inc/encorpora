// Missions: three at a time, short and concrete ("slide under 5 arches in one
// run"). Each finished one is replaced by a new one after the run; every three
// finished raise the fold rank, which multiplies the score and opens animals.

import { BIOME_NAMES } from "./biomes.ts"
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

/** A mission as saved: kind, target, progress kept between runs, finished. */
export type Mission = { k: MissionKind; t: number; p: number; d: boolean }

type Template = {
  readonly kind: MissionKind
  /** Counted within one run (else added up over runs). */
  readonly perRun: boolean
  readonly base: number
  /** How much the target grows per mission finished before. */
  readonly grow: number
  readonly max: number
  /** Rounded to a multiple of this. */
  readonly step: number
  /** Not before this many missions are done. */
  readonly from: number
}

const TEMPLATES: readonly Template[] = [
  { kind: "hops", perRun: true, base: 4, grow: 0.12, max: 40, step: 1, from: 0 },
  { kind: "ducks", perRun: true, base: 4, grow: 0.12, max: 40, step: 1, from: 0 },
  { kind: "stars", perRun: true, base: 60, grow: 0.12, max: 900, step: 10, from: 0 },
  { kind: "distance", perRun: true, base: 400, grow: 0.12, max: 6000, step: 50, from: 0 },
  { kind: "starsTotal", perRun: false, base: 250, grow: 0.15, max: 5000, step: 50, from: 1 },
  { kind: "runs", perRun: false, base: 3, grow: 0.06, max: 10, step: 1, from: 0 },
  { kind: "roof", perRun: true, base: 60, grow: 0.12, max: 900, step: 10, from: 2 },
  { kind: "powers", perRun: true, base: 2, grow: 0.06, max: 8, step: 1, from: 2 },
  { kind: "planesTotal", perRun: false, base: 3, grow: 0.08, max: 20, step: 1, from: 3 },
  { kind: "biome", perRun: true, base: 1, grow: 0.06, max: 4, step: 1, from: 2 },
  { kind: "near", perRun: true, base: 3, grow: 0.1, max: 25, step: 1, from: 4 },
  { kind: "streak", perRun: true, base: 30, grow: 0.1, max: 300, step: 5, from: 3 },
  { kind: "carts", perRun: true, base: 3, grow: 0.08, max: 20, step: 1, from: 5 },
  { kind: "pals", perRun: false, base: 2, grow: 0.05, max: 8, step: 1, from: 1 },
]

const template = (kind: MissionKind): Template => TEMPLATES.find((t) => t.kind === kind) as Template

/** Missions finished for each step of rank. */
export const PER_RANK = 3
export const MAX_RANK = 30

export const multiplierOf = (rank: number): number => 1 + Math.min(rank, MAX_RANK)

/** A new mission for the slot, unlike the others held, sized by how many are done. */
export function newMission(seed: number, done: number, others: readonly Mission[]): Mission {
  const rng = new Rng(seed * 2654435761 + 17)
  const taken = new Set(others.map((m) => m.k))
  const options = TEMPLATES.filter((t) => t.from <= done && !taken.has(t.kind))
  const t = options.length > 0 ? rng.pick(options) : (TEMPLATES[0] as Template)
  let target = t.base * (1 + t.grow * done)
  target = Math.min(t.max, Math.max(t.step, Math.round(target / t.step) * t.step))
  if (t.kind === "biome") target = Math.min(4, 1 + Math.floor(done / 8))
  return { k: t.kind, t: target, p: 0, d: false }
}

export function startingMissions(): Mission[] {
  return [
    { k: "hops", t: 3, p: 0, d: false },
    { k: "stars", t: 50, p: 0, d: false },
    { k: "distance", t: 300, p: 0, d: false },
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
      return counts.biome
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

/** Progress towards the target with this run so far, 0..target. */
export function progressOf(m: Mission, counts: RunCounts, distance: number): number {
  if (m.d) return m.t
  const run = runValue(m.k, counts, distance)
  return Math.min(m.t, template(m.k).perRun ? run : m.p + run)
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
    } else if (!template(m.k).perRun) m.p = Math.min(m.t, m.p + runValue(m.k, counts, distance))
  }
  return out
}

/** Short words for a mission. */
export function missionText(m: Mission): string {
  const n = m.t
  switch (m.k) {
    case "hops":
      return `Jump ${n} hedges in one run`
    case "ducks":
      return `Slide under ${n} arches in one run`
    case "stars":
      return `Grab ${n} stars in one run`
    case "distance":
      return `Run ${n} m in one run`
    case "starsTotal":
      return `Grab ${n} stars`
    case "roof":
      return `Run ${n} m on rooftops in one run`
    case "powers":
      return `Grab ${n} power-ups in one run`
    case "planesTotal":
      return `Fly ${n} paper planes`
    case "biome":
      return `Reach ${BIOME_NAMES[Math.min(n, BIOME_NAMES.length - 1)]} in one run`
    case "near":
      return `Dodge ${n} walls at the last moment in one run`
    case "streak":
      return `Grab ${n} stars in a row`
    case "carts":
      return `Dodge ${n} things rolling at you in one run`
    case "runs":
      return `Play ${n} runs`
    case "pals":
      return `Find ${n} pal pieces`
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
  }
}
