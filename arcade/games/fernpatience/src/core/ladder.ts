// Which deal comes next, so that a child who loses meets easier ones and wins
// again, and one who wins climbs. Each patience has two ladders, easiest deal
// first: the gentle list, and for tricky deals the gentle list with the kind
// one after it. A child stands on a rung of each; a win goes up, a loss down,
// and the next deal is the nearest one not yet dealt. When all those near have
// been, the one dealt longest ago comes back.

import { gentleSeeds, kindSeeds } from "./deals.ts"
import type { VariantId } from "./variants.ts"

export type Climb = "gentle" | "kind"
/** Where a child stands, and the rungs already dealt, in order, two characters each. */
export type Rung = { at: number; dealt: string }

/** How far a win goes up and a loss down. Where they balance is how often a child wins: most, or every second one. `near`: how far a new deal is looked for before an old one comes back. */
export const STEPS: Readonly<Record<Climb, { readonly up: number; readonly down: number; readonly near: number }>> = { gentle: { up: 1, down: 5, near: 12 }, kind: { up: 4, down: 5, near: 20 } }

export function ladder(v: VariantId, climb: Climb): readonly number[] {
  return climb === "gentle" ? gentleSeeds(v) : [...gentleSeeds(v), ...kindSeeds(v)]
}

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
  const seeds = ladder(v, climb)
  const dealt = read(rung.dealt, seeds.length)
  const been = new Set(dealt)
  const { near } = STEPS[climb]
  let pick = -1
  // On the way up the next rung is tried first, on the way down the one below is as near.
  for (let d = 0; d <= near && pick < 0; d++) {
    for (const i of [rung.at + d, rung.at - d]) {
      if (i < 0 || i >= seeds.length || been.has(i)) continue
      pick = i
      break
    }
  }
  if (pick < 0) pick = dealt.find((i) => Math.abs(i - rung.at) <= near) ?? Math.min(seeds.length - 1, Math.max(0, rung.at))
  rung.dealt = write([...dealt.filter((i) => i !== pick), pick])
  return seeds[pick] as number
}

/** A deal dealt and never touched goes back to be dealt again. */
export function putBack(v: VariantId, climb: Climb, rung: Rung, seed: number): void {
  const seeds = ladder(v, climb)
  const i = seeds.indexOf(seed)
  rung.dealt = write(read(rung.dealt, seeds.length).filter((x) => x !== i))
}

export function moved(v: VariantId, climb: Climb, rung: Rung, won: boolean): void {
  const { up, down } = STEPS[climb]
  rung.at = Math.max(0, Math.min(ladder(v, climb).length - 1, rung.at + (won ? up : -down)))
}
