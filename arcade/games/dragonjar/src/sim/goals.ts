// Goals, a star each, in sets of three. A jar shows one set at a time; when
// its three stars are won the next set comes out, each harder than the last.
// A goal is met the moment it happens in a run, and kept for good. Stars open
// the next jars.

import type { Stats } from "./game.ts"
import type { JarId } from "./jars.ts"
import { DRAGON, nameOf } from "./kinds.ts"

export type Goal =
  | { readonly kind: "make"; readonly tier: number }
  | { readonly kind: "many"; readonly tier: number; readonly n: number }
  | { readonly kind: "score"; readonly n: number }
  | { readonly kind: "chain"; readonly n: number }
  | { readonly kind: "streak"; readonly n: number }
  | { readonly kind: "match"; readonly n: number }
  | { readonly kind: "dragons"; readonly n: number }

/** Goals in a set, and sets in a jar. */
export const PER_SET = 3
export const SETS = 4

const make = (tier: number): Goal => ({ kind: "make", tier })
const many = (tier: number, n: number): Goal => ({ kind: "many", tier, n })
const score = (n: number): Goal => ({ kind: "score", n })
const chain = (n: number): Goal => ({ kind: "chain", n })
const streak = (n: number): Goal => ({ kind: "streak", n })
const match = (n: number): Goal => ({ kind: "match", n })
const dragons = (n: number): Goal => ({ kind: "dragons", n })

/** Every jar's goals, set after set. A star is kept by its goal's place here: move one, and move the stars won with it (`stormMoved` in save.ts). */
export const GOALS: Readonly<Record<JarId, readonly Goal[]>> = {
  pantry: [make(4), chain(3), make(7), match(4), make(8), chain(6), many(7, 3), score(9000), make(9), chain(10), make(DRAGON), score(18000)],
  teacup: [streak(4), make(6), score(3000), chain(5), make(8), match(5), many(6, 6), streak(9), make(9), score(12000), chain(9), make(DRAGON)],
  moon: [chain(4), make(8), score(3500), match(5), many(6, 6), chain(7), make(9), streak(10), score(11000), many(8, 3), chain(11), make(DRAGON)],
  storm: [streak(6), make(8), chain(6), many(7, 3), score(8000), make(9), match(7), many(8, 3), make(DRAGON), chain(9), score(18000), dragons(2)],
  honey: [make(7), match(5), chain(5), make(8), score(6000), streak(9), many(7, 4), make(9), match(8), score(14000), chain(9), make(DRAGON)],
  globe: [chain(5), make(8), streak(7), match(6), many(7, 3), score(7000), make(9), chain(9), many(8, 3), make(DRAGON), score(16000), dragons(2)],
}

export const goalsOf = (jar: JarId, set: number): readonly Goal[] => GOALS[jar].slice(set * PER_SET, (set + 1) * PER_SET)

/** The set a jar is on: the first with a star still to win (the last, once all are won). */
export function setOf(stars: number): number {
  for (let set = 0; set < SETS; set++) if (((stars >> (set * PER_SET)) & 7) !== 7) return set
  return SETS - 1
}

/** One set's stars, as three bits. */
export const starsIn = (stars: number, set: number): number => (stars >> (set * PER_SET)) & 7

export function met(goal: Goal, stats: Stats): boolean {
  switch (goal.kind) {
    case "make":
      return stats.highest >= goal.tier
    case "many":
      return (stats.made[goal.tier] ?? 0) >= goal.n
    case "score":
      return stats.score >= goal.n
    case "chain":
      return stats.bestChain >= goal.n
    case "streak":
      return stats.bestStreak >= goal.n
    case "match":
      return stats.bestMatch >= goal.n
    case "dragons":
      return stats.dragons >= goal.n
  }
}

/** Goals met now, as bits. */
export function metBits(goals: readonly Goal[], stats: Stats): number {
  let bits = 0
  goals.forEach((g, i) => {
    if (met(g, stats)) bits |= 1 << i
  })
  return bits
}

/** How a run's card shows goal `i`: won by this run, won on another day, or still to win. */
export const goalLook = (have: number, now: number, i: number): "done" | "before" | "open" => ((now >> i) & 1 ? "done" : (have >> i) & 1 ? "before" : "open")

/** A short line for a goal. */
export function goalText(goal: Goal, format: (n: number) => string = String): string {
  switch (goal.kind) {
    case "make":
      return goal.tier >= DRAGON ? "Hatch a dragon" : `Make a ${nameOf(goal.tier)}`
    case "many":
      return `Make ${goal.n} ${nameOf(goal.tier)}s`
    case "score":
      return `Score ${format(goal.n)}`
    case "chain":
      return `Chain of ${goal.n}`
    case "streak":
      return `Streak of ${goal.n}`
    case "match":
      return `${goal.n} matches in a row`
    case "dragons":
      return `Hatch ${goal.n} dragons`
  }
}

/** The number a goal's picture carries, or null when the picture says it all. */
export function goalCount(goal: Goal): number | null {
  return goal.kind === "make" ? null : goal.n
}
