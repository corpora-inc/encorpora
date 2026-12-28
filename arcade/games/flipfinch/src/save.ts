// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, flags, kept, keys, readInt, readObject, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { losses, type MatchData, readMatch } from "../../../parts/turns/index.ts"
import { RIDDLES } from "./core/board.ts"
import { FEATS } from "./core/feats.ts"
import { RIVALS } from "./core/rivals.ts"
import { birdsMet, farOpen, gardensOpen, RIDDLE_STOP, stopsWon, TOUR } from "./core/tour.ts"

/** A match in progress: the stop it is, which wild garden it was, and its moves. */
export type Going = { readonly stop: number; readonly wilds: number; readonly round: number; readonly match: MatchData<number> }
export const going = kept<Going>({
  max: 4,
  same: (a, b) => a.stop === b.stop,
  read: (v) => {
    const o = readObject(v)
    const match = readMatch<number>(o?.["match"], 64)
    return o && match ? { stop: readInt(o["stop"], RIDDLE_STOP), wilds: readInt(o["wilds"]), round: readInt(o["round"]), match } : null
  },
})
/** Times a feather is found until it is gold. */
export const GOLD = 5

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** The best marks of each stop, 0 to 3. */
    won: tallies(TOUR.length, 3),
    /** Losses at each stop, so that Play tries another. */
    lostAt: tallies(TOUR.length, 99),
    /** Losses to each bird not yet won back: it eases (arcade/parts/turns). */
    lost: losses(RIVALS.map((r) => r.id)),
    feats: tallies(FEATS.length, 99),
    games: tally(),
    wins: tally(),
    /** Wild gardens won past the end of the tour. */
    wilds: tally(),
    /** The best marks of each riddle. */
    riddles: tallies(RIDDLES.length, 3),
    /** Matches sat down to with each bird: it has something else to say each time. */
    met: tallies(RIVALS.length, 9_999),
    going,
    /** New, and not yet shown on a card. */
    news: keys(),
    rests: tally(99),
    seen: flags(),
    own: keys(),
    gifts: keys(),
    coat: choice("marigold"),
    lattice: choice("walnut"),
    garden: choice("noon"),
  },
})
export type SaveData = SaveOf<typeof SAVE>

export const featsFound = (s: SaveData): number => s.feats.filter((n) => n > 0).length
export const goldFeats = (s: SaveData): number => s.feats.filter((n) => n >= GOLD).length
/** What opens and is found by play, by key: compare before and after. The looks are the wardrobe's. */
export const openKeys = (s: SaveData): string[] => [
  ...birdsMet(s.won).map((id) => `bird:${id}`),
  ...[...gardensOpen(s.won), ...farOpen(s.won, s.wilds)].map((id) => `place:${id}`),
  ...FEATS.flatMap((f, i) => [...((s.feats[i] ?? 0) > 0 ? [`feat:${f.id}`] : []), ...((s.feats[i] ?? 0) >= GOLD ? [`gold:${f.id}`] : [])]),
]
export const toursDone = (s: SaveData): boolean => stopsWon(s.won) >= TOUR.length
