// The tour: what Play leads to, one stop after another, each a bird in a
// garden. Three are open at a time, so nobody stands before one wall; and when
// every stop is won there is always another wild garden.

import { stream } from "../../../../parts/rng/index.ts"
import { type GardenId, GARDENS, RIDDLES } from "./board.ts"
import { RIVALS, type RivalId } from "./rivals.ts"

export type Stop = { readonly rival: RivalId; readonly garden: GardenId }
const at = (rival: RivalId, ...gardens: GardenId[]): Stop[] => gardens.map((garden) => ({ rival, garden }))

export const TOUR: readonly Stop[] = [
  ...at("pud", "sill", "cradle"),
  ...at("crumb", "sill", "kite"),
  ...at("pud", "court"),
  ...at("crumb", "cradle"),
  ...at("wicket", "sill", "court"),
  ...at("pud", "pools"),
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
  ...at("tansy", "glass"),
  ...at("bossun", "bridge"),
  ...at("tansy", "star"),
  ...at("rosehip", "great"),
  ...at("quill", "kite"),
  ...at("bossun", "wild"),
  ...at("tansy", "nests"),
  ...at("quill", "court"),
  ...at("rosehip", "full"),
  ...at("soot", "cradle"),
  ...at("tansy", "rose"),
  ...at("quill", "pools"),
  ...at("soot", "court"),
  ...at("bossun", "great"),
  ...at("quill", "wild"),
  ...at("soot", "nests"),
  ...at("tansy", "crown"),
  ...at("tansy", "great"),
  ...at("quill", "rose"),
  ...at("soot", "star", "walk", "great", "rose", "wild"),
]
export const OPEN_AT_ONCE = 3

/** What each stop came to: 0 not yet won, then a mark each for winning, for winning with no help, and for winning by a quarter of the tower. */
export type Won = readonly number[]
export const stopsWon = (won: Won): number => won.filter((n) => n > 0).length
export const isOpen = (won: Won, i: number): boolean => i < stopsWon(won) + OPEN_AT_ONCE
const openStops = (won: Won): Stop[] => TOUR.filter((_, i) => isOpen(won, i))
export const birdsMet = (won: Won): RivalId[] => RIVALS.map((r) => r.id).filter((id) => openStops(won).some((s) => s.rival === id))
export const gardensOpen = (won: Won): GardenId[] => GARDENS.map((g) => g.id).filter((id) => openStops(won).some((s) => s.garden === id))

/** The stop where riddles are, after the tour and the wild gardens. */
export const RIDDLE_STOP = TOUR.length + 1
const FIRST_RIDDLE = 27
const RIDDLE_EVERY = 9
/** The riddle Play leads to after so many matches, won or lost: one in nine, once a child knows the game. `null`: a match. */
export const riddleAt = (games: number): number | null => (games >= FIRST_RIDDLE && (games - FIRST_RIDDLE) % RIDDLE_EVERY === 0 ? (games - FIRST_RIDDLE) / RIDDLE_EVERY : null)
/** How many have been set so far; past the last they come round again. */
export const riddlesMet = (games: number): number => (games <= FIRST_RIDDLE ? 0 : Math.min(RIDDLES.length, Math.floor((games - FIRST_RIDDLE - 1) / RIDDLE_EVERY) + 1))
export const riddleRound = (n: number): number => FIRST_RIDDLE + n * RIDDLE_EVERY

/** Who sets it: the eight in turn, but only one the child has met. */
const riddler = (n: number, met: readonly RivalId[]): RivalId => {
  const { id } = RIVALS[n % RIVALS.length] as (typeof RIVALS)[number]
  return met.includes(id) ? id : (met[n % met.length] ?? "pud")
}

/** Gardens past the end of the tour, and how many wins out there open each: a new one every few visits, to the hundredth. */
export const FAR: readonly { readonly garden: GardenId; readonly wins: number }[] = (["wheel", "sieve", "eggs", "steps", "pair", "wings", "crowd", "sun", "arrow", "market", "moon", "palace"] as const).map((garden, i) => ({ garden, wins: i * 8 }))
export const farOpen = (won: Won, wilds: number): GardenId[] => (stopsWon(won) < TOUR.length ? [] : FAR.filter((f) => wilds >= f.wins).map((f) => f.garden))

/**
 * Where a match is: a stop of the tour, or past its end (`TOUR.length`), where
 * it goes on. Out there the newest garden comes until it has been won in, and
 * then any of them, or one nobody has seen; the bird is the next one round,
 * won or lost. `wilds`: wins out there; `round`: matches in all; `won`: what
 * has been, so that a riddle is set by a bird the child knows.
 */
export function stopAt(i: number, wilds: number, round: number, won: Won = TOUR.map(() => 1)): Stop {
  const stop = TOUR[i]
  if (stop) return stop
  if (i === RIDDLE_STOP) return { rival: riddler(riddleAt(round) ?? 0, birdsMet(won)), garden: "riddle" }
  const rival = (RIVALS[2 + (round % (RIVALS.length - 2))] as (typeof RIVALS)[number]).id
  const open = FAR.filter((f) => wilds >= f.wins)
  const newest = open.at(-1)
  if (newest && newest.wins === wilds) return { rival, garden: newest.garden }
  const rng = stream(round, "far")
  return { rival, garden: rng.chance(0.4) || open.length === 0 ? "wild" : rng.pick(open).garden }
}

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
