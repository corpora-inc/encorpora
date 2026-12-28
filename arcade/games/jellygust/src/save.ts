// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, flags, kept, keys, readInt, readObject, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { PAIRS } from "./core/board.ts"
import { LEVELS, RULE } from "./core/levels.ts"

/** A level in the middle: the seed and the swaps are the whole of it. */
export type Left = { readonly rule: number; readonly n: number; readonly seed: number; readonly extra: number; readonly swaps: readonly number[] }
export const left = kept<Left>({
  // More than a child leaves half done: none is ever pushed out unsaid.
  max: 12,
  same: (a, b) => a.n === b.n,
  read: (v) => {
    const o = readObject(v)
    const swaps = o?.["swaps"]
    if (!o || !Array.isArray(swaps) || swaps.length > 200 || o["rule"] !== RULE) return null
    return { rule: RULE, n: readInt(o["n"], 1e6), seed: readInt(o["seed"], 2 ** 31), extra: readInt(o["extra"], 99), swaps: swaps.map((s) => readInt(s, PAIRS.length - 1)) }
  },
})

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** The best of each level, 0 to 3. */
    suns: tallies(LEVELS, 3),
    /** Levels finished past the last garden. */
    far: tally(),
    seeds: tally(),
    rounds: tally(),
    /** The longest chain. */
    chain: tally(99),
    /** Levels run out of wind, less those finished since: each makes the next a little easier. */
    lost: tally(4),
    /** Rounds since a basket was last opened (the seam's `keepRests`). */
    rests: tally(99),
    seen: flags(),
    own: keys(),
    gifts: keys(),
    kite: choice("diamond"),
    left,
    /** New, and not shown on a card yet. */
    news: keys(60),
  },
})
export type SaveData = SaveOf<typeof SAVE>

export const totalSuns = (s: SaveData): number => s.suns.reduce((a, b) => a + b, 0)
export const levelOpen = (s: SaveData, n: number): boolean => n === 0 || (n < LEVELS ? (s.suns[n - 1] ?? 0) > 0 : (s.suns[LEVELS - 1] ?? 0) > 0 && n <= LEVELS + s.far)
/** What Play leads to: the first level not finished, and past the last garden always another. */
export function nextLevel(s: SaveData): number {
  const fresh = s.suns.indexOf(0)
  return fresh >= 0 ? fresh : LEVELS + s.far
}
/** Swaps added to a level for a child who has been running out. */
export const easeOf = (s: SaveData): number => s.lost * 2
