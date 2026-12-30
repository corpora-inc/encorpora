// Today's three: a small, a middle and a large puzzle made from the date, the
// same for everyone on that day. What they ask turns with the week.

import { entries, type Kind, kindKey } from "./bank.ts"
import { hashSeed } from "./rng.ts"
import { deal, type Puzzle } from "./scramble.ts"
import { type Pattern, SIZES, type Size } from "./shape.ts"
import type { Tier } from "./teach.ts"

type Ask = readonly [Pattern, Tier]
/** Sunday first: small, middle, large. */
const WEEK: readonly (readonly [Ask, Ask, Ask])[] = [
  [["cross", 2], ["patch", 3], ["panes", 3]],
  [["plain", 1], ["plain", 1], ["plain", 2]],
  [["plain", 1], ["plain", 2], ["plain", 3]],
  [["cross", 1], ["cross", 2], ["cross", 2]],
  [["plain", 1], ["plain", 3], ["plain", 4]],
  [["patch", 1], ["patch", 2], ["patch", 2]],
  [["patch", 2], ["cross", 3], ["plain", 5]],
]

export type DailySlot = 0 | 1 | 2

export function dayNumber(date: string): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number]
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}

export const dailyKinds = (date: string): readonly Kind[] => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number]
  const week = WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] as (typeof WEEK)[number]
  return SIZES.map((size, i) => {
    const [pattern, tier] = week[i] as Ask
    const kind: Kind = { size, pattern, tier }
    if (entries(kind).length === 0) throw new Error(`the week asks for ${kindKey(kind)}, which the bank lacks`)
    return kind
  })
}

export function dailyPuzzle(date: string, slot: DailySlot): Puzzle {
  const kind = dailyKinds(date)[slot] as Kind
  // One walk through the bank for everyone; the scramble comes from the date.
  return deal(kind, dayNumber(date), hashSeed("latticelark every day"))
}

export const slotOf = (size: Size): DailySlot => SIZES.indexOf(size) as DailySlot
