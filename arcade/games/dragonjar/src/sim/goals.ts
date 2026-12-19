// Three goals a jar, a star each. A goal is met the moment it happens in a
// run, and kept for good. Stars open the next jars.

import type { Stats } from "./game.ts"
import type { JarId } from "./jars.ts"
import { DRAGON, nameOf } from "./kinds.ts"

export type Goal =
  | { readonly kind: "make"; readonly tier: number }
  | { readonly kind: "score"; readonly n: number }
  | { readonly kind: "chain"; readonly n: number }
  | { readonly kind: "streak"; readonly n: number }

export const GOALS: Readonly<Record<JarId, readonly [Goal, Goal, Goal]>> = {
  pantry: [
    { kind: "make", tier: 4 },
    { kind: "chain", n: 3 },
    { kind: "make", tier: 7 },
  ],
  teacup: [
    { kind: "streak", n: 4 },
    { kind: "make", tier: 6 },
    { kind: "score", n: 3000 },
  ],
  moon: [
    { kind: "chain", n: 4 },
    { kind: "make", tier: 8 },
    { kind: "score", n: 3500 },
  ],
  storm: [
    { kind: "streak", n: 6 },
    { kind: "make", tier: 9 },
    { kind: "make", tier: DRAGON },
  ],
}

export function met(goal: Goal, stats: Stats): boolean {
  switch (goal.kind) {
    case "make":
      return stats.highest >= goal.tier
    case "score":
      return stats.score >= goal.n
    case "chain":
      return stats.bestChain >= goal.n
    case "streak":
      return stats.bestStreak >= goal.n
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

/** A short line for a goal. */
export function goalText(goal: Goal, format: (n: number) => string = String): string {
  switch (goal.kind) {
    case "make":
      return goal.tier >= DRAGON ? "Hatch a dragon" : `Make a ${nameOf(goal.tier)}`
    case "score":
      return `Score ${format(goal.n)}`
    case "chain":
      return `Chain of ${goal.n}`
    case "streak":
      return `Streak of ${goal.n}`
  }
}

/** The creature a goal asks for, if it asks for one (the dragon is DRAGON). */
export function goalTier(goal: Goal): number | null {
  return goal.kind === "make" ? goal.tier : null
}
