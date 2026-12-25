// Goals for a session: three at a time, each a few minutes' reach, each worth
// a gift of pearls. When all three are done, three more come. They are made
// from the place as it is (the next station within reach, the next milestone),
// so there is always a short goal in view. Nothing expires.

import { GEYSERS, nextLevelMilestone, nextOtterMilestone, STATION_TIERS, STATIONS } from "./economy.ts"
import { short } from "./numbers.ts"
import { SCRUBS } from "./places.ts"
import { loosePart, priceOf, rates, roomCount, type State } from "./state.ts"
import { WINGS } from "./wings.ts"

export type SessionCounts = { taps: number; otters: number; levels: number; opened: number; bursts: number; greeted: number; nested: number; earned: number; dragons: number; fireworks: number; wishes: number; scrubs: number; pips: number; sets: number }

export const emptyCounts = (): SessionCounts => ({ taps: 0, otters: 0, levels: 0, opened: 0, bursts: 0, greeted: 0, nested: 0, earned: 0, dragons: 0, fireworks: 0, wishes: 0, scrubs: 0, pips: 0, sets: 1 })

export const GOAL_KINDS = ["splash", "otters", "levels", "earn", "open", "milestone", "crew", "bursts", "greet", "nest", "geyser", "wash", "fireworks", "wish", "scrub", "pip", "look", "garden", "grow"] as const
export type GoalKind = (typeof GOAL_KINDS)[number]

export type Goal = {
  kind: GoalKind
  /** How many (or which level). */
  target: number
  /** The station or geyser it is about, or -1. */
  at: number
  /** Where it stood when it was set: the session count for a counted goal, the level for one that grows something. */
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
  wash: "dragons",
  fireworks: "fireworks",
  wish: "wishes",
  scrub: "scrubs",
  pip: "pips",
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
    case "look":
    case "milestone":
      return { have: Math.min(g.target, s.run.lv[g.at] ?? 0), need: g.target }
    case "crew":
      return { have: Math.min(g.target, s.run.ot[g.at] ?? 0), need: g.target }
    case "garden":
    case "grow":
      return { have: Math.min(g.target, s.run.wl[g.at] ?? 0), need: g.target }
    default:
      return { have: 0, need: 1 }
  }
}

/** The level of what a goal grows, for the goals that do. */
function grown(s: State, kind: GoalKind, at: number): number | null {
  if (kind === "look" || kind === "milestone") return s.run.lv[at] ?? 0
  if (kind === "crew") return s.run.ot[at] ?? 0
  if (kind === "grow") return s.run.wl[at] ?? 0
  return null
}

/** Whether a child has begun on a goal: done something toward it since it was set. */
export function goalBegun(s: State, g: Goal): boolean {
  const level = grown(s, g.kind, g.at)
  return g.done || (level === null ? goalProgress(s, g).have > 0 : level > g.from)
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
      // The picture beside it is of pearls: past the trillions the size's own word needs the room.
      return g.target < 1e15 ? `Earn ${short(g.target)} pearls` : `Earn ${short(g.target).replace("\u00a0", " ")}`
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
    case "wash":
      return `Wash ${short(g.target)} dragons`
    case "fireworks":
      return `Catch ${g.target} fireworks`
    case "wish":
      return "Make a wish"
    case "scrub":
      return "Scrub the sleepy ridge"
    case "pip":
      return "Tap Pip on the roof"
    case "look":
      return `${firstWord(g.at)}: a new look`
    case "garden":
      return `Open the ${(WINGS[g.at] as { name: string }).name}`
    case "grow":
      return `${(WINGS[g.at] as { name: string }).name} to Lv ${g.target}`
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

/** For a new visit: the goals a child has begun go on, and new ones take the place of the rest, so none a child never does is in the way. */
export function renewGoals(s: State): Goal[] {
  const kept = s.goals.filter((g) => goalBegun(s, g))
  if (kept.every((g) => g.done)) return makeGoals(s)
  const kinds = new Set(kept.map((g) => g.kind))
  const refused = new Set(s.goals.filter((g) => !kept.includes(g)).map((g) => g.kind))
  const fresh = makeGoals(s).filter((g) => !kinds.has(g.kind))
  // One just passed over comes again only when there is nothing else.
  fresh.sort((a, b) => Number(refused.has(a.kind)) - Number(refused.has(b.kind)))
  return [...kept, ...fresh].slice(0, 3)
}

/** Three goals for the place as it is. The first session's teach the first steps. */
export function makeGoals(s: State): Goal[] {
  const r = s.run
  const c = s.counts
  const rt = rates(s)
  const income = Math.max(1, rt.average)
  const mk = (kind: GoalKind, target: number, at = -1, rewardSeconds = 90): Goal => {
    const counter = COUNTED[kind]
    return { kind, target, at, from: counter ? c[counter] : (grown(s, kind, at) ?? 0), reward: Math.max(20, Math.round(income * rewardSeconds)), done: false }
  }
  // The very first goals: tap, hire, open.
  if (s.life.goals === 0 && s.mountain === 0 && (r.lv[1] as number) === 0) {
    return [mk("splash", 20, -1, 0), mk("otters", 1, -1, 0), mk("open", 1, 1, 0)]
  }
  const options: Goal[] = []
  // The next thing to open, if a few minutes away.
  const nextStation = r.lv.indexOf(0)
  if (nextStation > 0 && (priceOf(s, { kind: "open", station: nextStation }) ?? Infinity) <= r.pearls + income * 360) options.push(mk("open", 1, nextStation, 60))
  const nextGeyser = r.gl.indexOf(0)
  if (nextGeyser >= 0 && (priceOf(s, { kind: "geyser", geyser: nextGeyser }) ?? Infinity) <= r.pearls + income * 360) options.push(mk("geyser", 1, nextGeyser, 60))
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
  if (rt.flow > 0) options.push(mk("wash", nice(rt.flow * 150), -1, 60))
  options.push(mk("pip", 1, -1, 30))
  // The next look of a station that is near one.
  const nearLook = r.lv.findIndex((lv) => lv > 0 && STATION_TIERS.some((m) => m > lv && m - lv <= 10))
  if (nearLook >= 0) options.push(mk("look", STATION_TIERS.find((m) => m > (r.lv[nearLook] as number)) as number, nearLook))
  // The garden: a place to open that can be paid for soon, or one to grow; a wish, fireworks and the Sleeper when they are about.
  const shut = r.wl.findIndex((lv, w) => lv <= 0 && (priceOf(s, { kind: "wing", wing: w }) ?? Infinity) <= r.pearls + income * 240)
  if (shut >= 0) options.push(mk("garden", 1, shut))
  const open = r.wl.findIndex((lv) => lv > 0 && lv < 45)
  if (open >= 0) options.push(mk("grow", (Math.floor((r.wl[open] as number) / 5) + 1) * 5, open))
  if (s.wish) options.push(mk("wish", 1, -1, 60))
  if (r.wl.some((lv, w) => lv > 0 && WINGS[w]?.kind === "festival")) options.push(mk("fireworks", 3))
  if (loosePart(s) >= 0) options.push(mk("scrub", SCRUBS - s.scrub))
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
