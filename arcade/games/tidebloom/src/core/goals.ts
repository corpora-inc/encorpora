// Endless goals: three at a time, each a thing to do in one run ("wake 5
// friends", "reach swell ×6"). One done pays pearls and, when the run ends,
// a new one takes its place, a little harder as more are done. They give a
// long run a shape, and a child a reason to try a different way of playing.

import type { Game } from "./game.ts"
import { hashSeed, Rng } from "./rng.ts"

export type GoalKey = "friends" | "swell" | "score" | "lines" | "multi" | "kelp" | "barnacles" | "pearls" | "stars"

/** One goal: what, how many, in one run. */
export type RunGoal = { readonly key: GoalKey; readonly need: number }

/** Each goal's needs, easiest first; the step rises with goals done. */
const LADDER: Record<GoalKey, readonly number[]> = {
  friends: [3, 5, 8, 12, 16],
  swell: [3, 4, 5, 6, 8],
  score: [500, 1000, 2500, 5000, 10000],
  lines: [8, 15, 25, 40, 60],
  multi: [2, 2, 3, 3, 4],
  kelp: [2, 4, 8, 12, 16],
  barnacles: [3, 6, 10, 15, 20],
  pearls: [1, 2, 4, 6, 8],
  stars: [2, 3, 5, 8, 12],
}

/** Goals that need the deeper tide (kelp and barnacles drift in later) come once a few are done. */
const FROM: Record<GoalKey, number> = { friends: 0, swell: 0, score: 0, lines: 0, multi: 0, stars: 0, pearls: 1, barnacles: 3, kelp: 6 }

export const GOAL_KEYS = Object.keys(LADDER) as GoalKey[]

/** Pearls for one goal done. */
export const GOAL_PEARLS = 2

export function goalProgress(game: Game, key: GoalKey): number {
  switch (key) {
    case "friends":
      return game.freed
    case "swell":
      return game.topSwell
    case "score":
      return game.score
    case "lines":
      return game.lines
    case "multi":
      return game.bestLines
    case "kelp":
      return game.kelp
    case "barnacles":
      return game.crusts
    case "pearls":
      return game.pearls
    case "stars":
      return game.stars
  }
}

/** The words on a goal: short, for a chip. */
export function goalText(goal: RunGoal): string {
  const n = goal.need
  switch (goal.key) {
    case "friends":
      return `Wake ${n} friends`
    case "swell":
      return `Swell ×${n}`
    case "score":
      return `Score ${n.toLocaleString("en-US")}`
    case "lines":
      return `Splash ${n} lines`
    case "multi":
      return `${n} lines at once`
    case "kelp":
      return `Cut ${n} kelp`
    case "barnacles":
      return `Wash ${n} barnacles`
    case "pearls":
      return n === 1 ? "Find a pearl" : `Find ${n} pearls`
    case "stars":
      return `Open ${n} sea stars`
  }
}

/** The goal for a slot after `done` goals have been done and `swaps` passed over: a key not among `others`, a step for how far along. */
export function nextGoal(done: number, others: readonly RunGoal[], swaps = 0): RunGoal {
  const rng = new Rng(hashSeed(swaps > 0 ? `tidebloom:goal:${done}:${swaps}` : `tidebloom:goal:${done}`))
  const open = GOAL_KEYS.filter((k) => FROM[k] <= done && !others.some((g) => g.key === k))
  const key = rng.pick(open.length > 0 ? open : GOAL_KEYS)
  const ladder = LADDER[key]
  const step = Math.min(ladder.length - 1, Math.floor(done / 4) + (rng.next() < 0.3 ? 1 : 0))
  return { key, need: ladder[step] as number }
}

/** The first three: gentle, and each a different way to play. */
export function firstGoals(): RunGoal[] {
  return [
    { key: "friends", need: 3 },
    { key: "swell", need: 3 },
    { key: "lines", need: 8 },
  ]
}

/** A goal read back from a save; null if it is not one. */
export function readGoal(v: unknown): RunGoal | null {
  if (typeof v !== "object" || v === null) return null
  const r = v as Record<string, unknown>
  const key = r["key"]
  const need = r["need"]
  if (typeof key !== "string" || !(GOAL_KEYS as string[]).includes(key)) return null
  if (typeof need !== "number" || !Number.isInteger(need) || need < 1 || need > 1e6) return null
  return { key: key as GoalKey, need }
}
