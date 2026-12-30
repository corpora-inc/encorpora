// The deals there are. Gentle and kind ones come from the proven lists
// (deals.json, written by tools/deals.ts), easiest first; which of them a child
// meets next is `ladder.ts`. Today's deal is chosen by the date alone and is
// the same for everyone.

import data from "./deals.json" with { type: "json" }
import type { Deal } from "./game.ts"
import { hashSeed } from "./rng.ts"
import type { VariantId } from "./variants.ts"

type Pools = Record<VariantId, { gentle: readonly number[]; kind: readonly number[] }>
const POOLS = data as Pools

export const poolSize = (v: VariantId, mood: "gentle" | "kind") => POOLS[v][mood].length

export const gentleSeeds = (v: VariantId): readonly number[] => POOLS[v].gentle
export const kindSeeds = (v: VariantId): readonly number[] => POOLS[v].kind

/** A wild deal: any shuffle at all, by `chance`. */
export const wildSeed = (chance: number): number => 1_000_000 + (Math.floor(chance * 0x7fffffff) % 1_000_000_000)

/** What each day of the week plays, from Sunday. */
export const WEEK: readonly VariantId[] = ["classic", "classic", "windfall", "classic", "burrows", "cobweb", "three"]

export const dayNumber = (day: string): number => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number]
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}
export const weekday = (day: string): number => (dayNumber(day) + 4) % 7

/** How many of Fern Path's easiest kind deals take turns with the gentle ones as today's. */
const DAILY_KIND = 60

/** Today's deal: always one proven winnable; most a child can win, some of Fern Path's trickier. */
export function dailyDeal(day: string): Deal {
  const v = WEEK[weekday(day)] as VariantId
  const gentle = POOLS[v].gentle
  const all = v === "classic" ? [...gentle, ...POOLS[v].kind.slice(0, DAILY_KIND)] : gentle
  // A patience has its own day of the week: in a list of so many sevens it would see only a seventh of them.
  const pool = all.length % 7 === 0 ? all.slice(0, -1) : all
  // Days walk through the list in a fixed scrambled order, so none comes back before all have been.
  const stride = [11, 13, 17, 19].find((k) => pool.length % k !== 0) ?? 1
  const at = (dayNumber(day) * stride + (hashSeed(v) % pool.length)) % pool.length
  return { variant: v, mood: at < gentle.length ? "gentle" : "kind", seed: pool[at] as number, day }
}
