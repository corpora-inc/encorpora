// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, flags, keys, kept, readDay, readInt, readObject, type SaveOf, streak, tallies, tally } from "../../../parts/save/index.ts"
import { GARDENS, GROWN_HOLES, ROUND } from "./core/gardens.ts"
import { L, W } from "./core/sim.ts"

/** A hole left half played, and the round it is in. Places are tenths of a course unit. */
export type Left = {
  /** The hole on the way, or -1: the day's. */
  readonly n: number
  readonly day: string
  readonly x: number
  readonly y: number
  readonly strokes: number
  /** Carried by the snail; rides on a frog. */
  readonly nudged: boolean
  readonly hops: number
  /** Lanterns lit and small cups filled, a bit each. */
  readonly did: number
  /** Where the child's log lies, from 1; 0: nowhere. */
  readonly log: number
  /** Blooms won at the holes of this round before it. */
  readonly blooms: readonly number[]
}
export const left = kept<Left>({
  max: 24,
  // One for each hole, and one for the day.
  same: (a, b) => a.n === b.n,
  read: (v) => {
    const o = readObject(v)
    if (!o) return null
    const day = readDay(o["day"])
    const n = o["n"] === -1 ? -1 : readInt(o["n"])
    if (n < 0 && day === "") return null
    const blooms = Array.isArray(o["blooms"]) ? o["blooms"].slice(0, ROUND - 1).map((c) => readInt(c, 3)) : []
    return { n, day, x: readInt(o["x"], W * 10), y: readInt(o["y"], L * 10), strokes: readInt(o["strokes"], 999), nudged: o["nudged"] === true, hops: readInt(o["hops"], 99), did: readInt(o["did"], 63), log: readInt(o["log"], 3), blooms }
  },
})

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** Holes done along the way: the next one is this many in. */
    way: tally(),
    /** The most blooms kept at each hole of the gardens, 0 to 3. */
    blooms: tallies(GROWN_HOLES, 3),
    holes: tally(),
    rounds: tally(),
    /** Blooms in all, holes done in one stroke, and rides on a frog. */
    allBlooms: tally(),
    aces: tally(),
    hops: tally(),
    /** How much kinder the cup is, 0 to 3. */
    ease: tally(3),
    day: streak(3),
    left,
    /** Rounds since a basket was last opened (the seam's `keepRests`). */
    rests: tally(99),
    /** What a card has shown: plants, looks and gardens. The rest is still to be told. */
    told: keys(),
    seen: flags(),
    own: keys(),
    gifts: keys(),
    acorn: choice("plain"),
    shell: choice("amber"),
  },
})
export type SaveData = SaveOf<typeof SAVE>

/** Gardens a child may choose from: every one they have come to. */
export const gardensOpen = (s: SaveData): number => Math.min(GARDENS.length, Math.floor(s.way / 9) + 1)
export const leftAt = (s: SaveData, n: number, day: string): Left | undefined => s.left.find((l) => l.n === n && (n >= 0 || l.day === day))
