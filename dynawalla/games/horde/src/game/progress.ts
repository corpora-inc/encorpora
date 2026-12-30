/**
 * What a child keeps between dives: their best run, everything they have ever
 * slain, and the bonus weapons that total has earned them.
 *
 * Only where there is a save to keep it in (the arcade). The unlocks are not
 * stored: they are read off the lifetime total every time, so two devices that
 * each saved a different run merge to the right answer by taking the larger
 * of every number, and a save from an older build can never claim a weapon its
 * total does not pay for.
 */
import { type Deep, mergeDeep, readDeep } from "./deep.ts"
import type { WeaponKey } from "./loadout.ts"

export type Best = { readonly slain: number; readonly seconds: number; readonly level: number }

export type Progress = {
  readonly v: 1
  /** Runs finished. */
  readonly runs: number
  /** Everything slain, in every run. */
  readonly slain: number
  readonly best: Best
  /** The bonus weapon the child starts with, if they have earned one. */
  readonly start: WeaponKey | null
  /** The arcade's waters, book, divers and wishes. A save from before them has none. */
  readonly deep?: Deep
}

/**
 * The bonus weapons and the lifetime total that earns each. A child starts
 * every dive with SPLINTER and, once they have one, a bonus weapon of their
 * choice. The first comes inside a good first run.
 */
export const BONUS_WEAPONS: readonly { readonly key: WeaponKey; readonly name: string; readonly slain: number }[] = [
  { key: "halo", name: "HALO", slain: 150 },
  { key: "arc", name: "ARC", slain: 500 },
  { key: "pulse", name: "PULSE", slain: 1200 },
  { key: "swarm", name: "SWARM", slain: 2400 },
  { key: "spore", name: "SPORE", slain: 4000 },
  { key: "lance", name: "LANCE", slain: 6500 },
  { key: "comet", name: "COMET", slain: 10_000 },
  { key: "wake", name: "WAKE", slain: 15_000 },
  { key: "splash", name: "SPLASH", slain: 22_000 },
  { key: "chime", name: "CHIME", slain: 32_000 },
]

const NO_BEST: Best = { slain: 0, seconds: 0, level: 0 }

export function freshProgress(): Progress {
  return { v: 1, runs: 0, slain: 0, best: NO_BEST, start: null }
}

const count = (value: unknown, max = 1e9): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(max, Math.floor(value)) : 0

/**
 * Whatever came out of storage, made into a `Progress`. Never throws: a save
 * from another version, a hand-edited one or none at all reads as what can be
 * trusted in it, and the rest starts again from zero.
 */
export function readProgress(data: unknown): Progress {
  if (typeof data !== "object" || data === null) return freshProgress()
  const d = data as Record<string, unknown>
  const best = (typeof d["best"] === "object" && d["best"] !== null ? d["best"] : {}) as Record<string, unknown>
  const p: Progress = {
    ...(d["deep"] === undefined ? {} : { deep: readDeep(d["deep"]) }),
    v: 1,
    runs: count(d["runs"]),
    slain: count(d["slain"]),
    best: { slain: count(best["slain"]), seconds: count(best["seconds"], 86_400), level: count(best["level"], 10_000) },
    start: null,
  }
  const start = d["start"]
  return { ...p, start: typeof start === "string" && unlocked(p).includes(start as WeaponKey) ? (start as WeaponKey) : null }
}

/** The bonus weapons this total has earned, in the order they are earned. */
export function unlocked(p: Progress): WeaponKey[] {
  return BONUS_WEAPONS.filter((w) => p.slain >= w.slain).map((w) => w.key)
}

/** The next bonus weapon and how many more it needs, or `null` when all are earned. */
export function nextUnlock(p: Progress): { name: string; more: number } | null {
  const next = BONUS_WEAPONS.find((w) => p.slain < w.slain)
  return next ? { name: next.name, more: next.slain - p.slain } : null
}

/**
 * Two saves of the same child, from two devices or two sittings: the larger
 * of every number, and `mine`'s choice of weapon.
 */
export function mergeProgress(mine: Progress, theirs: Progress): Progress {
  const deep = mine.deep && theirs.deep ? mergeDeep(mine.deep, theirs.deep) : (mine.deep ?? theirs.deep)
  const merged: Progress = {
    ...(deep ? { deep } : {}),
    v: 1,
    runs: Math.max(mine.runs, theirs.runs),
    slain: Math.max(mine.slain, theirs.slain),
    best: {
      slain: Math.max(mine.best.slain, theirs.best.slain),
      seconds: Math.max(mine.best.seconds, theirs.best.seconds),
      level: Math.max(mine.best.level, theirs.best.level),
    },
    start: mine.start ?? theirs.start,
  }
  return { ...merged, start: merged.start && unlocked(merged).includes(merged.start) ? merged.start : null }
}

export type RunRecord = { readonly slain: number; readonly seconds: number; readonly level: number }

export type RunNews = {
  readonly progress: Progress
  /** Beat the best slain. Not on a first run, where every number is a best. */
  readonly newBest: boolean
  /** Bonus weapons this run earned, by name. */
  readonly earned: readonly string[]
}

/** A run ended: count it, keep any best, and hand the newest weapon over. */
export function recordRun(p: Progress, run: RunRecord): RunNews {
  const before = new Set(unlocked(p))
  const slain = count(run.slain)
  const next: Progress = {
    ...(p.deep ? { deep: p.deep } : {}),
    v: 1,
    runs: p.runs + 1,
    slain: Math.min(1e9, p.slain + slain),
    best: {
      slain: Math.max(p.best.slain, slain),
      seconds: Math.max(p.best.seconds, count(run.seconds, 86_400)),
      level: Math.max(p.best.level, count(run.level, 10_000)),
    },
    start: p.start,
  }
  const fresh = BONUS_WEAPONS.filter((w) => !before.has(w.key) && next.slain >= w.slain)
  const newest = fresh.at(-1)
  return {
    // A weapon just earned is the one the next dive starts with: the reward is
    // felt in the first seconds of the very next run, not found in a menu.
    progress: newest ? { ...next, start: newest.key } : next,
    newBest: p.runs > 0 && slain > p.best.slain,
    earned: fresh.map((w) => w.name),
  }
}

/** The child picked a bonus weapon on the title screen. */
export function chooseStart(p: Progress, key: WeaponKey): Progress {
  return unlocked(p).includes(key) ? { ...p, start: key } : p
}
