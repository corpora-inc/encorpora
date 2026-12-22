// Today's jar: the same for every child on the same day, with no network.
// The local date picks a jar, a twist and a goal, and seeds the dropper, so
// everyone gets the same creatures in the same order.

import type { Goal } from "./goals.ts"
import type { Twist } from "./game.ts"
import { JAR_IDS, type JarId } from "./jars.ts"
import { hashSeed, Rng } from "./rng.ts"

export type TwistId = "big" | "tiny" | "full" | "floaty" | "bouncy" | "plain"

export const TWISTS: readonly { readonly id: TwistId; readonly name: string; readonly twist: Twist }[] = [
  { id: "big", name: "Big drops", twist: { drops: [1, 4] } },
  { id: "tiny", name: "Tiny drops", twist: { drops: [0, 2] } },
  { id: "full", name: "Half full", twist: { fill: 22 } },
  { id: "floaty", name: "Floaty", twist: { gravity: 0.62 } },
  { id: "bouncy", name: "Bouncy", twist: { bounce: 2.6 } },
  { id: "plain", name: "No magic", twist: { noPowers: true } },
]

export const DAILY_GOALS: readonly Goal[] = [
  { kind: "make", tier: 6 },
  { kind: "make", tier: 7 },
  { kind: "chain", n: 4 },
  { kind: "streak", n: 5 },
  { kind: "score", n: 2500 },
  { kind: "make", tier: 8 },
]

export type Daily = {
  /** The local date, yyyy-mm-dd. */
  readonly day: string
  readonly seed: number
  readonly jar: JarId
  readonly twist: (typeof TWISTS)[number]
  readonly goal: Goal
}

export function dayKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${m}-${d}`
}

/** One day's jar and twist, by its seed alone. */
function draw(day: string): { seed: number; rng: Rng; jar: number; twist: number } {
  const seed = hashSeed(`dragonjar:${day}`)
  const rng = new Rng(seed)
  return { seed, rng, jar: rng.int(0, JAR_IDS.length - 1), twist: rng.int(0, TWISTS.length - 1) }
}

export function dailyFor(date: Date): Daily {
  const day = dayKey(date)
  const { seed, rng, jar, twist } = draw(day)
  const before = draw(dayKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1)))
  // Another jar than the day before drew: the next one along.
  const same = jar === before.jar
  const goal = DAILY_GOALS[rng.int(0, DAILY_GOALS.length - 1)] as Goal
  return { day, seed, jar: JAR_IDS[same ? (jar + 1) % JAR_IDS.length : jar] as JarId, twist: TWISTS[twist] as (typeof TWISTS)[number], goal }
}
