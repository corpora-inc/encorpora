// Today's jar: the same for every child on the same day, with no network.
// The local date picks a jar, a twist and a goal, and seeds the dropper, so
// everyone gets the same creatures in the same order.

import type { Goal } from "./goals.ts"
import type { Twist } from "./game.ts"
import { JAR_IDS, type JarId } from "./jars.ts"
import { hashSeed, Rng } from "./rng.ts"

export type TwistId = "big" | "tiny" | "full" | "floaty" | "bouncy" | "plain" | "heavy" | "slippery" | "pairs" | "rainbow" | "egg" | "crowd"

export const TWISTS: readonly { readonly id: TwistId; readonly name: string; readonly twist: Twist }[] = [
  { id: "big", name: "Big drops", twist: { drops: [1, 4] } },
  { id: "tiny", name: "Tiny drops", twist: { drops: [0, 2] } },
  { id: "full", name: "Half full", twist: { fill: 22 } },
  { id: "floaty", name: "Floaty", twist: { gravity: 0.62 } },
  { id: "bouncy", name: "Bouncy", twist: { bounce: 2.6 } },
  { id: "plain", name: "No magic", twist: { noPowers: true } },
  { id: "heavy", name: "Heavy", twist: { gravity: 1.7, bounce: 0.4 } },
  { id: "slippery", name: "Slippery", twist: { friction: 0.05 } },
  { id: "pairs", name: "Two by two", twist: { pairs: true } },
  { id: "rainbow", name: "Rainbow start", twist: { gift: "rainbow", fill: 10 } },
  { id: "egg", name: "An egg inside", twist: { egg: true } },
  { id: "crowd", name: "Little crowd", twist: { drops: [0, 1], fill: 16 } },
]

export const DAILY_GOALS: readonly Goal[] = [
  { kind: "make", tier: 6 },
  { kind: "make", tier: 7 },
  { kind: "chain", n: 4 },
  { kind: "streak", n: 5 },
  { kind: "score", n: 2500 },
  { kind: "make", tier: 8 },
]

/** Twists under which a clumsy child makes a Wyrmling less than half the time: they ask for a Batling instead. */
const HARD: readonly TwistId[] = ["plain", "full", "floaty", "pairs", "rainbow"]

/** The day's goal, never one the day's twist puts out of a young child's reach. */
export const fair = (twist: TwistId, goal: Goal): Goal => (goal.kind === "make" && goal.tier === 8 && HARD.includes(twist) ? { kind: "make", tier: 7 } : goal)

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

/** Days since a fixed one, by the local calendar. */
const dayNumber = (date: Date): number => Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)

/** A round of twists: every one of them, in an order of its own, before any comes again. */
function round(n: number): number[] {
  const rng = new Rng(hashSeed(`dragonjar twists ${n}`))
  const order = TWISTS.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[order[i], order[j]] = [order[j] as number, order[i] as number]
  }
  return order
}

/** A day's twist: each day another, a dozen days before one returns. */
function twistOf(date: Date): (typeof TWISTS)[number] {
  const day = dayNumber(date)
  const n = Math.floor(day / TWISTS.length)
  const order = round(n)
  // The last of one round never opens the next.
  if (order[0] === round(n - 1).at(-1)) order.push(order.shift() as number)
  return TWISTS[order[day % TWISTS.length] as number] as (typeof TWISTS)[number]
}

const drawJar = (day: string): { seed: number; rng: Rng; jar: number } => {
  const seed = hashSeed(`dragonjar:${day}`)
  const rng = new Rng(seed)
  return { seed, rng, jar: rng.int(0, JAR_IDS.length - 1) }
}

/** The daily jar of a day already named. */
export function dailyOf(day: string): Daily {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number]
  return dailyFor(new Date(y, m - 1, d))
}

export function dailyFor(date: Date): Daily {
  const day = dayKey(date)
  const { seed, rng, jar } = drawJar(day)
  const before = drawJar(dayKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1)))
  // Another jar than the day before drew: the next one along.
  const id = JAR_IDS[jar === before.jar ? (jar + 1) % JAR_IDS.length : jar] as JarId
  const twist = twistOf(date)
  return { day, seed, jar: id, twist, goal: fair(twist.id, DAILY_GOALS[rng.int(0, DAILY_GOALS.length - 1)] as Goal) }
}
