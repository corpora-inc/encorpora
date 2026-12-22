// The tour: what Play leads to, one stop after another, each a bird in a
// garden. Three are open at a time, so nobody stands before one wall; and when
// every stop is won there is always another wild garden.

import { type GardenId, GARDENS } from "./board.ts"
import { RIVALS, type RivalId } from "./rivals.ts"

export type Stop = { readonly rival: RivalId; readonly garden: GardenId }
const at = (rival: RivalId, ...gardens: GardenId[]): Stop[] => gardens.map((garden) => ({ rival, garden }))

export const TOUR: readonly Stop[] = [
  ...at("pud", "sill", "cradle"),
  ...at("crumb", "sill", "kite"),
  ...at("pud", "court"),
  ...at("crumb", "cradle"),
  ...at("wicket", "sill", "court"),
  ...at("pud", "nests"),
  ...at("crumb", "court"),
  ...at("rosehip", "cradle"),
  ...at("wicket", "pools"),
  ...at("crumb", "walk"),
  ...at("rosehip", "court"),
  ...at("bossun", "sill"),
  ...at("wicket", "nests", "star"),
  ...at("pud", "great"),
  ...at("rosehip", "kite"),
  ...at("bossun", "court"),
  ...at("tansy", "cradle"),
  ...at("crumb", "wild"),
  ...at("bossun", "pools"),
  ...at("rosehip", "nests"),
  ...at("tansy", "court"),
  ...at("wicket", "rose"),
  ...at("quill", "sill"),
  ...at("bossun", "walk"),
  ...at("tansy", "star"),
  ...at("rosehip", "great"),
  ...at("quill", "kite"),
  ...at("bossun", "wild"),
  ...at("tansy", "nests"),
  ...at("quill", "court"),
  ...at("soot", "cradle"),
  ...at("tansy", "rose"),
  ...at("quill", "pools"),
  ...at("soot", "court"),
  ...at("bossun", "great"),
  ...at("quill", "wild"),
  ...at("soot", "nests"),
  ...at("tansy", "great"),
  ...at("quill", "rose"),
  ...at("soot", "star", "walk", "great", "rose", "wild"),
]
export const OPEN_AT_ONCE = 3

/** What each stop came to: 0 not yet won, 1 won, 2 won with no help. */
export type Won = readonly number[]
export const stopsWon = (won: Won): number => won.filter((n) => n > 0).length
export const isOpen = (won: Won, i: number): boolean => i < stopsWon(won) + OPEN_AT_ONCE
const openStops = (won: Won): Stop[] => TOUR.filter((_, i) => isOpen(won, i))
export const birdsMet = (won: Won): RivalId[] => RIVALS.map((r) => r.id).filter((id) => openStops(won).some((s) => s.rival === id))
export const gardensOpen = (won: Won): GardenId[] => GARDENS.map((g) => g.id).filter((id) => openStops(won).some((s) => s.garden === id))

/** Where a match is: a stop of the tour, or past its end (`TOUR.length`), where the wild gardens go on. */
export const stopAt = (i: number, wilds: number): Stop => TOUR[i] ?? { rival: (RIVALS[2 + ((wilds * 5) % (RIVALS.length - 2))] as (typeof RIVALS)[number]).id, garden: "wild" }

/** What Play leads to: the first not won, but one lost at waits while another is tried. */
export function nextStop(won: Won, lostAt: readonly number[]): number {
  let best = TOUR.length
  let cost = Number.POSITIVE_INFINITY
  TOUR.forEach((_, i) => {
    const c = i + 1.5 * (lostAt[i] ?? 0)
    if ((won[i] ?? 0) > 0 || !isOpen(won, i) || c >= cost) return
    best = i
    cost = c
  })
  return best
}
