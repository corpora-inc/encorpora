// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, flags, keys, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { GARDENS, PAIRS_AT, PEPPER_AT } from "./core/gardens.ts"
import { KNOTS } from "./core/knots.ts"
import { PACES } from "./core/run.ts"

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** Dumplings ever, runs ever. */
    eaten: tally(),
    runs: tally(),
    /** Times each shape was drawn for the guest who wished for it. */
    knots: tallies(KNOTS.length, 9999),
    /** The longest wyrm of each garden, and with peppers. */
    best: tallies(GARDENS.length, 999),
    hotBest: tallies(GARDENS.length, 999),
    plays: tallies(GARDENS.length, 99999),
    /** The garden played last: Play goes on from there. */
    last: choice("none"),
    heat: choice("mild"),
    /** How quick the wyrm is for this child, 0 to 8. It goes down again too. */
    pace: tally(PACES),
    /** Runs since a pot was last opened (the seam's `keepRests`). */
    rests: tally(99),
    seen: flags(),
    /** Opened, and not yet shown on a card. */
    news: keys(),
    own: keys(),
    gifts: keys(),
    noodle: choice("udon"),
    hat: choice("none"),
    bowl: choice("clay"),
  },
})
export type SaveData = SaveOf<typeof SAVE>

/** Bits of `seen`. */
export const SEEN = { steer: 1 } as const

export const wishesMet = (s: SaveData): number => s.knots.reduce((a, b) => a + b, 0)
export const guestsMet = (s: SaveData): number => s.knots.filter((n) => n > 0).length
export const gardenOpen = (s: SaveData, i: number): boolean => s.runs >= (GARDENS[i]?.opens ?? Number.POSITIVE_INFINITY) && s.eaten >= (GARDENS[i]?.eats ?? 0)
export const pepperOpen = (s: SaveData): boolean => s.runs >= PEPPER_AT
export const pairsOpen = (s: SaveData): boolean => s.runs >= PAIRS_AT
export const isHot = (s: SaveData): boolean => pepperOpen(s) && s.heat === "hot"
/** Where Play leads: a garden never played; else the one after the last, round and round. */
export function nextGarden(s: SaveData): number {
  const open = GARDENS.map((_, i) => i).filter((i) => gardenOpen(s, i))
  const fresh = open.find((i) => s.plays[i] === 0)
  if (fresh !== undefined) return fresh
  const last = GARDENS.findIndex((g) => g.id === s.last)
  return open.find((i) => i > last) ?? 0
}
/** Who is at the rim: a guest not met yet, if one has come, wishes first; then those met least. Where several have not been met they take turns, run by run, so one hard shape never keeps the others away. */
export function wishList(s: SaveData): number[] {
  const come = KNOTS.map((_, i) => i).filter((i) => s.runs >= (KNOTS[i] as (typeof KNOTS)[number]).comes)
  const met = come.filter((i) => (s.knots[i] ?? 0) > 0).sort((a, b) => (s.knots[a] ?? 0) - (s.knots[b] ?? 0) || a - b)
  const fresh = come.filter((i) => s.knots[i] === 0)
  return fresh.length === 0 ? met : [fresh[s.runs % fresh.length] as number, ...met]
}
