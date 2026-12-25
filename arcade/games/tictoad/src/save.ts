// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, type Field, field, flags, kept, keys, readInt, readInts, readObject, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { losses, type MatchData, readMatch } from "../../../parts/turns/index.ts"
import type { Side } from "./core/board.ts"
import { DRY, FLIES, fliesFor, MOON_BOARDS, mothsFor, POND_COUNT, PondGame, PONDS } from "./core/ponds.ts"

/** A game left in the middle: the pond, who began, and the match (arcade/parts/turns). */
export type Kept = { readonly pond: number; readonly first: Side; readonly match: MatchData<number> }

/** Numbers by pond that go down as well as up: this device's stand. */
const standing = (max: number): Field<number[]> => field({ empty: () => new Array<number>(POND_COUNT).fill(0), read: (v) => readInts(v, POND_COUNT, max), merge: (mine) => mine })

/** One for each pond: looking in on another takes nothing away. */
export const GAMES = kept<Kept>({
  max: POND_COUNT,
  same: (a, b) => a.pond === b.pond,
  read: (v) => {
    const o = readObject(v)
    const match = readMatch<number>(o?.["match"], 100)
    if (!o || !match || match.moves.length === 0) return null
    const one: Kept = { pond: readInt(o["pond"], POND_COUNT - 1), first: o["first"] === 2 ? 2 : 1, match }
    return PondGame.from(one.pond, one.first, 0, match)?.match.over === null ? one : null
  },
})

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** Wins at each pond: its fireflies come from these. */
    wins: tallies(POND_COUNT, 9999),
    /** Games shared at each pond: two are worth a win to its lantern. */
    shares: tallies(POND_COUNT, 9999),
    /** Shared one after another: a child and a toad who are stuck. */
    ties: standing(99),
    /** Games finished, however they ended. */
    games: tally(),
    /** Losses to each toad not yet won back: it grows sleepier. */
    lost: losses(PONDS.map((p) => p.id)),
    /** Games running without a win, wherever. */
    dry: field<number>({ empty: () => 0, read: (v) => readInt(v, 9999), merge: (mine) => mine }),
    /** 1: that toad starts next. Whoever won lets the other begin. */
    led: standing(1),
    /** Where the child last played. */
    pond: field<number>({ empty: () => 0, read: (v) => readInt(v, POND_COUNT - 1), merge: (mine) => mine }),
    /** Painted pebbles found. */
    pebbles: flags(),
    /** Games in a row not lost at the Moon Pond, and the most. */
    run: field<number>({ empty: () => 0, read: (v) => readInt(v, 9999), merge: (mine) => mine }),
    best: tally(9999),
    /** Games left in the middle, the last played first. */
    left: GAMES,
    /** Boards met at the Moon Pond, a bit each: a new one is shown before it is played. */
    moons: flags(),
    /** Ways of winning found at each pond, a bit each (core/pebbles.ts). */
    ways: field<number[]>({ empty: () => new Array<number>(POND_COUNT).fill(0), read: (v) => readInts(v, POND_COUNT, 4095), merge: (a, b) => a.map((x, i) => x | (b[i] ?? 0)) }),
    /** The Moon Pond's boards as they are dealt: the last one played, then those still to come. */
    deal: field<number[]>({ empty: () => [], read: (v) => (Array.isArray(v) ? [...new Set(v.map((x) => readInt(x, MOON_BOARDS.length - 1)))] : []), merge: (mine) => mine }),
    /** What has come and no card has told of yet: "pond:3", "look:hat:bow". */
    news: field<string[]>({ empty: () => [], read: (v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)).slice(0, 60) : []), merge: (mine) => mine }),
    /** Games since a basket was last opened (the seam's `keepRests`). */
    rests: tally(99),
    seen: flags(),
    own: keys(),
    gifts: keys(),
    bloom: choice("water"),
    hat: choice("none"),
  },
})
export type SaveData = SaveOf<typeof SAVE>

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
export const totalWins = (s: SaveData): number => sum(s.wins)
/** How far a pond's lantern has come. */
export const stepsAt = (s: SaveData, pond: number): number => (s.wins[pond] ?? 0) + Math.floor((s.shares[pond] ?? 0) / 2)
export const fliesAt = (s: SaveData, pond: number): number => fliesFor(stepsAt(s, pond))
export const mothsAt = (s: SaveData, pond: number): number => mothsFor(stepsAt(s, pond))
export const totalFlies = (s: SaveData): number => sum([...PONDS.keys()].map((i) => fliesAt(s, i)))
export const pebbleCount = (s: SaveData): number => s.pebbles.toString(2).replaceAll("0", "").length
export const pondOpen = (s: SaveData, pond: number): boolean => totalFlies(s) >= (PONDS[pond]?.opens ?? Number.POSITIVE_INFINITY)
/** The next pond to open, or -1. */
export const nextPond = (s: SaveData): number => PONDS.findIndex((_, i) => !pondOpen(s, i))
export const lostTo = (s: SaveData, pond: number): number => s.lost[PONDS[pond]?.id ?? ""] ?? 0
const played = (s: SaveData, i: number): boolean => (s.wins[i] ?? 0) + (s.shares[i] ?? 0) + lostTo(s, i) > 0
/**
 * Where Play goes, and the main button of every card: a new pond first; else
 * the one last played, until its lantern is full, or its toad has won three, or
 * two games there in a row were shared. Then the one with least in its lantern.
 */
export function playPond(s: SaveData): number {
  // Two visits without a win: home, where the toad is asleep, until there is one.
  if (s.dry >= DRY) return 0
  const fresh = PONDS.findIndex((_, i) => pondOpen(s, i) && !played(s, i))
  if (fresh >= 0) return fresh
  const here = pondOpen(s, s.pond) ? s.pond : 0
  if (fliesAt(s, here) < FLIES && lostTo(s, here) < 3 && (s.ties[here] ?? 0) < 2) return here
  const lit = (i: number) => fliesAt(s, i) + mothsAt(s, i)
  const others = [...PONDS.keys()].filter((i) => i !== here && pondOpen(s, i)).sort((a, b) => lit(a) - lit(b))
  return others[0] ?? here
}
