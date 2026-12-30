// Which deal comes next, so that a child who loses meets easier ones and wins
// again, and one who wins climbs. The ladder of a patience has the easiest deal
// first: the gentle list with the kind one after it. A child climbs it twice:
// slowly from its foot for gentle deals, and in long steps from the first kind
// one for tricky deals. A win goes up, a loss down, and the next deal is the
// nearest one not yet dealt. When all those near have been, it is looked for
// further off, easier ones first; and one dealt before comes back only after
// `REST` others.

import { gentleSeeds, kindSeeds } from "./deals.ts"
import type { VariantId } from "./variants.ts"

export type Climb = "gentle" | "kind"
/** Where a child stands, and the rungs already dealt, in order, two characters each. */
export type Rung = { at: number; dealt: string }

/** How far a win goes up and a loss down. Where they balance is how often a child wins: most, or every second one. `near`: how far a new deal is looked for before anything else is, and `over`: how far of that is upward. */
export const STEPS: Readonly<Record<Climb, { readonly up: number; readonly down: number; readonly near: number; readonly over: number }>> = { gentle: { up: 1, down: 5, near: 12, over: 12 }, kind: { up: 4, down: 7, near: 20, over: 8 } }
/** Deals between one and its coming back. */
export const REST = 60
/** Past `near`: how much nearer an old deal has to be to come before a new one; and a rung below counts for less than one above. */
const OLD = 30
const BELOW = 0.1

export const ladder = (v: VariantId): readonly number[] => [...gentleSeeds(v), ...kindSeeds(v)]

/** Where a climb begins: the easiest gentle deal; the easiest kind one. */
export const foot = (v: VariantId, climb: Climb): number => (climb === "gentle" ? 0 : gentleSeeds(v).length)

export const write = (rungs: readonly number[]): string => rungs.map((i) => i.toString(36).padStart(2, "0")).join("")
export function read(text: unknown, size: number): number[] {
  if (typeof text !== "string") return []
  const out: number[] = []
  for (let i = 0; i + 1 < text.length; i += 2) {
    const n = Number.parseInt(text.slice(i, i + 2), 36)
    if (Number.isInteger(n) && n >= 0 && n < size && !out.includes(n)) out.push(n)
  }
  return out
}

/** The next deal's seed; the rung remembers it. */
export function nextSeed(v: VariantId, climb: Climb, rung: Rung): number {
  const seeds = ladder(v)
  const dealt = read(rung.dealt, seeds.length)
  const been = new Set(dealt)
  const { near, over } = STEPS[climb]
  let pick = -1
  // On the way up the next rung is tried first, on the way down the one below is as near.
  for (let d = 0; d <= near && pick < 0; d++) {
    for (const i of [rung.at + d, rung.at - d]) {
      if (i < 0 || i >= seeds.length || i > rung.at + over || been.has(i)) continue
      pick = i
      break
    }
  }
  if (pick < 0) {
    const late = new Set(dealt.slice(-REST))
    let least = Number.POSITIVE_INFINITY
    // Never further up than it must be: the first `REST` and one are always enough for one more.
    const top = Math.max(rung.at + over, REST)
    for (const i of seeds.keys()) {
      if (late.has(i) || i > top) continue
      const cost = (i > rung.at ? i - rung.at : (rung.at - i) * BELOW) + (been.has(i) ? OLD : 0)
      if (cost < least) {
        least = cost
        pick = i
      }
    }
  }
  rung.dealt = write([...dealt.filter((i) => i !== pick), pick])
  return seeds[pick] as number
}

/** A deal dealt and never touched goes back to be dealt again. */
export function putBack(v: VariantId, rung: Rung, seed: number): void {
  const seeds = ladder(v)
  const i = seeds.indexOf(seed)
  rung.dealt = write(read(rung.dealt, seeds.length).filter((x) => x !== i))
}

export function moved(v: VariantId, climb: Climb, rung: Rung, won: boolean): void {
  const { up, down } = STEPS[climb]
  rung.at = Math.max(0, Math.min(ladder(v).length - 1, rung.at + (won ? up : -down)))
}
