// Which deal comes next. Gentle and kind deals come from the proven lists
// (deals.json, written by tools/deals.ts), easiest first and in order, so a
// child meets each once before any comes back. Today's deal is chosen by the
// date alone and is the same for everyone.

import data from "./deals.json" with { type: "json" }
import type { Deal, Mood } from "./game.ts"
import { hashSeed } from "./rng.ts"
import type { VariantId } from "./variants.ts"

type Pools = Record<VariantId, { gentle: readonly number[]; kind: readonly number[] }>
const POOLS = data as Pools

export const poolSize = (v: VariantId, mood: "gentle" | "kind") => POOLS[v][mood].length

/** The `n`th deal a child asks for in this patience and mood (from 0). A wild one is any shuffle, by `chance`. */
export function dealNumber(v: VariantId, mood: Mood, n: number, chance: number): Deal {
  if (mood === "wild") return { variant: v, mood, seed: 1_000_000 + (Math.floor(chance * 0x7fffffff) % 1_000_000_000) }
  const pool = POOLS[v][mood]
  return { variant: v, mood, seed: pool[n % pool.length] as number }
}

/** What each day of the week plays, from Sunday. */
export const WEEK: readonly VariantId[] = ["classic", "classic", "windfall", "classic", "burrows", "cobweb", "three"]

export const dayNumber = (day: string): number => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number]
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}
export const weekday = (day: string): number => (dayNumber(day) + 4) % 7

/** Today's deal: always one proven winnable; classics are kind, the rest gentle. */
export function dailyDeal(day: string): Deal {
  const v = WEEK[weekday(day)] as VariantId
  const mood: Mood = v === "classic" ? "kind" : "gentle"
  const pool = POOLS[v][mood]
  // Days walk through the list in a fixed scrambled order, so none comes back before all have been.
  const stride = [7, 11, 13, 17].find((k) => pool.length % k !== 0) ?? 1
  const at = dayNumber(day) * stride + (hashSeed(v) % pool.length)
  return { variant: v, mood, seed: pool[at % pool.length] as number, day }
}
