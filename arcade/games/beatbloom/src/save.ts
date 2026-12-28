// What is kept from one visit to the next (arcade/parts/save): every tune, and
// what has come up in the garden.

import { book, defineSave, flags, kept, keys, readInt, readInts, readObject, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { BACK, BEDS, COLS, DRUMS, isPacked, pack, type Pot, ROWS } from "./core/bed.ts"
import { DANCES } from "./core/dance.ts"
import { BEATS } from "./core/harmony.ts"
import { windOf } from "./core/winds.ts"

/** The shelf takes this many pots. The one played longest ago goes to the cellar by itself when another comes. */
export const POTS = 11
/** Pots a garden makes by itself, on the shelf and in the cellar, before one must be composted for a new one. */
export const MOST = 30
/** What a save holds: three devices' full gardens, joined, and room to go on at once (seam.ts, `canPot`). */
export const HELD = MOST * 3 + 10
/** Old rakings in the basket: 24 pots' worth of them. */
export const BASKET = 96

export function readPot(v: unknown): Pot | null {
  const o = readObject(v)
  if (!o || typeof o["id"] !== "number" || !Number.isSafeInteger(o["id"]) || o["id"] < 0) return null
  const [rows, drums] = [2 ** ROWS - 1, 2 ** DRUMS - 1]
  const list = Array.isArray(o["raked"]) ? o["raked"] : []
  // Before, there was one raking, as sixteen numbers.
  const raked = list.length === COLS * 2 && list.every((n) => typeof n === "number") ? [pack({ tune: readInts(list.slice(0, COLS), COLS, rows), drums: readInts(list.slice(COLS), COLS, drums) })] : list.filter(isPacked).slice(0, BACK)
  return {
    id: o["id"],
    bed: readInt(o["bed"], BEDS.length - 1),
    tune: readInts(o["tune"], COLS, rows),
    drums: readInts(o["drums"], COLS, drums),
    seed: readInt(o["seed"], 2),
    ground: readInt(o["ground"], 2),
    water: o["water"] === undefined ? 1 : readInt(o["water"], 2),
    wind: windOf(String(o["wind"])).id,
    ways: readInts(o["ways"], BEDS.length, 8),
    raked,
    away: o["away"] === true,
  }
}
/** The newest first: the one Play goes back to. */
export const pots = kept<Pot>({ max: HELD, same: (a, b) => a.id === b.id, read: readPot })

/** A raking that has left its pot: its bed, and then the tune as `pack` writes it. The last to leave is first. */
export const readBlown = (v: unknown): string | null => (typeof v === "string" && /^[0-4]$/.test(v.slice(0, 1)) && isPacked(v.slice(1)) ? v : null)
export const blown = kept<string>({ max: BASKET, same: (a, b) => a === b, read: readBlown })

export const SAVE = defineSave({
  version: 1,
  fields: {
    pots,
    /** Rounds of the light over a bed newly changed (core/grow.ts). */
    grown: tally(),
    /** Visits in which something was planted (`overnight`). */
    nights: tally(99),
    /** Things a right answer brought up before their time. */
    gifts: tally(99),
    /** Things that have come up since a packet was last opened (the seam's `keepRests`). */
    rests: tally(99),
    /** The basket: rakings too old for their own pot's way back. */
    blown,
    /** Moths that came because a child planted their tune, and out of a packet (core/moths.ts). */
    called: tally(),
    brought: tally(),
    /** What has come up and has not been tried: its tool has a bud on it. */
    fresh: keys(),
    /** The dances each dancer has found, a bit each. */
    dances: book(BEDS.map((b) => b.id)),
    /** Chords heard, and grooves, by bed: a bit for each (core/harmony.ts). */
    chords: book(BEDS.map((b) => b.id)),
    beats: book(BEDS.map((b) => b.id)),
    /** What each dancer has on: 0 the last hat given, 1 none, else that hat and two. */
    worn: tallies(BEDS.length, 1e6),
    /** Who has sung in which bed: by bed, a bit for each guest. */
    duets: book(BEDS.map((b) => b.id)),
    /** The guest at every bed: 0 nobody, else its bed and one. */
    guest: tally(BEDS.length),
    seen: flags(),
    own: keys(),
  },
})
export type SaveData = SaveOf<typeof SAVE>

const page = (book: Readonly<Record<string, string>>, bed: number, most: number): number => Number.parseInt(book[BEDS[bed]?.id ?? ""] ?? "0", 16) & (2 ** most - 1)
export const dancesOf = (s: SaveData, bed: number): number => page(s.dances, bed, DANCES.length)
export const chordBits = (s: SaveData, bed: number): number => page(s.chords, bed, 20)
export const beatBits = (s: SaveData, bed: number): number => page(s.beats, bed, BEATS.length)
export const duetsOf = (s: SaveData, bed: number): number => page(s.duets, bed, BEDS.length)
