// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, type Field, field, flags, keys, readInt, readInts, readObject, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { losses, type MatchData, readMatch } from "../../../parts/turns/index.ts"
import type { Side } from "./core/board.ts"
import { FLIES, fliesFor, mothsFor, POND_COUNT, PondGame, PONDS } from "./core/ponds.ts"

/** A game left in the middle: the pond, who began, and the match (arcade/parts/turns). */
export type Kept = { readonly pond: number; readonly first: Side; readonly match: MatchData<number> }

/** Numbers by pond that go down as well as up: this device's stand. */
const standing = (max: number): Field<number[]> => field({ empty: () => new Array<number>(POND_COUNT).fill(0), read: (v) => readInts(v, POND_COUNT, max), merge: (mine) => mine })

const keptGame = field<Kept | null>({
  empty: () => null,
  read: (v) => {
    const o = readObject(v)
    const match = readMatch<number>(o?.["match"], 100)
    if (!o || !match || match.moves.length === 0) return null
    const kept: Kept = { pond: readInt(o["pond"], POND_COUNT - 1), first: o["first"] === 2 ? 2 : 1, match }
    return PondGame.from(kept.pond, kept.first, 0, match)?.match.over === null ? kept : null
  },
  merge: (mine) => mine,
})

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** Wins at each pond: its fireflies come from these. */
    wins: tallies(POND_COUNT, 9999),
    /** Games finished, however they ended. */
    games: tally(),
    /** Losses to each toad not yet won back: it grows sleepier. */
    lost: losses(PONDS.map((p) => p.id)),
    /** 1: that toad starts next. Whoever won lets the other begin. */
    led: standing(1),
    /** Where the child last played. */
    pond: field<number>({ empty: () => 0, read: (v) => readInt(v, POND_COUNT - 1), merge: (mine) => mine }),
    /** Painted pebbles found. */
    pebbles: flags(),
    /** Games in a row not lost at the Moon Pond, and the most. */
    run: field<number>({ empty: () => 0, read: (v) => readInt(v, 9999), merge: (mine) => mine }),
    best: tally(9999),
    game: keptGame,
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
export const fliesAt = (s: SaveData, pond: number): number => fliesFor(s.wins[pond] ?? 0)
export const mothsAt = (s: SaveData, pond: number): number => mothsFor(s.wins[pond] ?? 0)
export const totalFlies = (s: SaveData): number => sum(s.wins.map(fliesFor))
export const pebbleCount = (s: SaveData): number => s.pebbles.toString(2).replaceAll("0", "").length
export const pondOpen = (s: SaveData, pond: number): boolean => totalFlies(s) >= (PONDS[pond]?.opens ?? Number.POSITIVE_INFINITY)
/** The next pond to open, or -1. */
export const nextPond = (s: SaveData): number => PONDS.findIndex((_, i) => !pondOpen(s, i))
export const lostTo = (s: SaveData, pond: number): number => s.lost[PONDS[pond]?.id ?? ""] ?? 0
/** Where Play goes: a new pond first, else the last one played, until its lantern is full. */
export function playPond(s: SaveData): number {
  const fresh = PONDS.findIndex((_, i) => pondOpen(s, i) && s.wins[i] === 0 && lostTo(s, i) === 0)
  if (fresh > 0) return fresh
  const here = pondOpen(s, s.pond) ? s.pond : 0
  if (fliesAt(s, here) < FLIES && lostTo(s, here) < 3) return here
  // Full, or losing there: another, the one whose lantern has least in it.
  const lit = (i: number) => fliesAt(s, i) + mothsAt(s, i)
  const others = [...PONDS.keys()].filter((i) => i !== here && pondOpen(s, i)).sort((a, b) => lit(a) - lit(b))
  return others[0] ?? here
}
