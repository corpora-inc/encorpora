// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, flags, keys, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { LEVELS } from "./core/rules.ts"

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** The best of each level, 0 to 3. */
    stars: tallies(LEVELS, 3),
    rounds: tally(),
    /** Rounds since a box was last opened (the seam's `keepRests`). */
    rests: tally(99),
    seen: flags(),
    own: keys(),
    gifts: keys(),
    lamp: choice("plain"),
  },
})
export type SaveData = SaveOf<typeof SAVE>

export const totalStars = (s: SaveData): number => s.stars.reduce((a, b) => a + b, 0)
export const levelOpen = (s: SaveData, i: number): boolean => i === 0 || (s.stars[i - 1] ?? 0) > 0
/** The first level not yet passed; then the first short of a star. */
export function nextLevel(s: SaveData): number {
  const fresh = s.stars.indexOf(0)
  const short = s.stars.findIndex((n) => n < 3)
  return fresh >= 0 ? fresh : short >= 0 ? short : LEVELS - 1
}
