// Goals for a session: three at a time, each a few minutes' reach, each worth
// a gift of pearls. When all three are done, three more come. They are made
// from the place as it is (the next station within reach, the next milestone),
// so there is always a short goal in view. Nothing expires.

import { GEYSERS, nextLevelMilestone, nextOtterMilestone, STATIONS } from "./economy.ts"
import { short } from "./numbers.ts"
import { rates, roomCount, type State } from "./state.ts"

export type SessionCounts = { taps: number; otters: number; levels: number; opened: number; bursts: number; greeted: number; nested: number; earned: number; dragons: number; sets: number }

export const emptyCounts = (): SessionCounts => ({ taps: 0, otters: 0, levels: 0, opened: 0, bursts: 0, greeted: 0, nested: 0, earned: 0, dragons: 0, sets: 1 })

export type GoalKind = "splash" | "otters" | "levels" | "earn" | "open" | "milestone" | "crew" | "bursts" | "greet" | "nest" | "geyser"

export type Goal = {
  kind: GoalKind
  /** How many (or which level). */
  target: number
  /** The station or geyser it is about, or -1. */
  at: number
  /** The session count when it was set, for counted goals. */
  from: number
  /** Its gift in pearls, set when the goal is made. */
  reward: number
  done: boolean
}

const COUNTED: Partial<Record<GoalKind, keyof SessionCounts>> = {
  splash: "taps",
  otters: "otters",
  levels: "levels",
  earn: "earned",
  bursts: "bursts",
  greet: "greeted",
  nest: "nested",
}

/** How far along a goal is, 0..1, and the numbers to show. */
export function goalProgress(s: State, g: Goal): { have: number; need: number } {
  const counter = COUNTED[g.kind]
  if (counter) return { have: Math.min(g.target, Math.max(0, s.counts[counter] - g.from)), need: g.target }
  switch (g.kind) {
    case "open":
      return { have: (s.run.lv[g.at] ?? 0) > 0 ? 1 : 0, need: 1 }
    case "geyser":
      return { have: (s.run.gl[g.at] ?? 0) > 0 ? 1 : 0, need: 1 }
    case "milestone":
      return { have: Math.min(g.target, s.run.lv[g.at] ?? 0), need: g.target }
    case "crew":
      return { have: Math.min(g.target, s.run.ot[g.at] ?? 0), need: g.target }
    default:
      return { have: 0, need: 1 }
  }
}

export function goalDone(s: State, g: Goal): boolean {
  const p = goalProgress(s, g)
  return p.have >= p.need
}

const firstWord = (station: number): string => ((STATIONS[station] as { name: string }).name.split(" ")[0] as string)

/** A goal in a few words. */
export function goalText(g: Goal): string {
  switch (g.kind) {
    case "splash":
      return `Splash ${g.target} times`
    case "otters":
      return g.target === 1 ? "Hire an otter" : `Hire ${g.target} otters`
    case "levels":
      return `Level up ${g.target} times`
    case "earn":
      return `Earn ${short(g.target)} pearls`
    case "open":
      return `Open the ${(STATIONS[g.at] as { name: string }).name}`
    case "geyser":
      return `Build the ${(GEYSERS[g.at] as { name: string }).name}`
    case "milestone":
      return `${firstWord(g.at)} to Lv ${g.target}`
    case "crew":
      return `${g.target} otters at ${firstWord(g.at)}`
    case "bursts":
      return `See ${g.target} geyser bursts`
    case "greet":
      return "Greet a visitor"
    case "nest":
      return "Give a friend a nest"
  }
}

/** A round number near n, so a goal reads well: 1, 2, 5, 10, 20, 50… */
export function nice(n: number): number {
  if (n <= 1) return 1
  const p = 10 ** Math.floor(Math.log10(n))
  for (const m of [1, 2, 5, 10]) if (n <= m * p) return m * p
  return 10 * p
}

/** Sets of goals a session gives: three goals each. */
export const GOAL_SETS = 3

/** Three goals for the place as it is. The first session's teach the first steps. */
export function makeGoals(s: State): Goal[] {
  const r = s.run
  const c = s.counts
  const rt = rates(s)
  const income = Math.max(1, rt.average)
  const mk = (kind: GoalKind, target: number, at = -1, rewardSeconds = 90): Goal => {
    const counter = COUNTED[kind]
    return { kind, target, at, from: counter ? c[counter] : 0, reward: Math.max(20, Math.round(income * rewardSeconds)), done: false }
  }
  // The very first goals: tap, hire, open.
  if (s.life.goals === 0 && s.mountain === 0 && (r.lv[1] as number) === 0) {
    return [mk("splash", 20, -1, 0), mk("otters", 1, -1, 0), mk("open", 1, 1, 0)]
  }
  const options: Goal[] = []
  // The next thing to open, if a few minutes away.
  const nextStation = r.lv.indexOf(0)
  if (nextStation > 0 && (STATIONS[nextStation] as { open: number }).open <= r.pearls + income * 360) options.push(mk("open", 1, nextStation, 60))
  const nextGeyser = r.gl.indexOf(0)
  if (nextGeyser >= 0 && (nextGeyser === 0 || (r.gl[nextGeyser - 1] as number) > 0) && (GEYSERS[nextGeyser] as { open: number }).open <= r.pearls + income * 360) options.push(mk("geyser", 1, nextGeyser, 60))
  // The nearest level milestone among the open stations.
  let best = -1
  let gap = Number.POSITIVE_INFINITY
  for (let i = 0; i < r.lv.length; i++) {
    const lv = r.lv[i] as number
    if (lv <= 0) continue
    const d = nextLevelMilestone(lv) - lv
    if (d < gap) {
      gap = d
      best = i
    }
  }
  if (best >= 0 && gap <= 12) options.push(mk("milestone", nextLevelMilestone(r.lv[best] as number), best))
  // The slowest station's next crew milestone.
  if (rt.slowest >= 0) {
    const ot = r.ot[rt.slowest] as number
    const next = nextOtterMilestone(ot)
    if (next - ot <= 6) options.push(mk("crew", next, rt.slowest))
  }
  options.push(mk("otters", s.mountain === 0 && s.life.goals < 6 ? 3 : 5))
  options.push(mk("levels", s.life.goals < 6 ? 5 : 10))
  options.push(mk("earn", nice(income * 240), -1, 60))
  if (r.gl.some((lv) => lv > 0)) options.push(mk("bursts", 5))
  options.push(mk("greet", 1, -1, 60))
  if (roomCount(s) > 0 && s.nests.some((n) => n === "") && Object.keys(s.book).length > 0) options.push(mk("nest", 1, -1, 60))
  options.push(mk("splash", 50, -1, 45))
  // Three different kinds, chosen by the place's own dice, nearest first.
  const out: Goal[] = []
  const seen = new Set<GoalKind>()
  const first = options.slice(0, 2)
  for (const g of first) {
    if (out.length < 2 && !seen.has(g.kind)) {
      out.push(g)
      seen.add(g.kind)
    }
  }
  let seed = (s.seed ^ (s.life.goals * 2654435761)) >>> 0
  while (out.length < 3) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const g = options[seed % options.length] as Goal
    if (seen.has(g.kind)) {
      if (seen.size >= new Set(options.map((o) => o.kind)).size) break
      continue
    }
    out.push(g)
    seen.add(g.kind)
  }
  return out
}
