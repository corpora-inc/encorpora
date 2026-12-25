// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, type Field, field, flags, keys, readInt, readInts, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { choicesFor, piecesDue } from "./core/fort.ts"
import { tricksIn } from "./core/tricks.ts"
import { YARD_COUNT, YARDS } from "./core/yards.ts"

/** Numbers by yard that go down as well as up. */
const standing = (max: number): Field<number[]> => field({ empty: () => new Array<number>(YARD_COUNT).fill(0), read: (v) => readInts(v, YARD_COUNT, max), merge: (mine) => mine })

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** Wins and rounds in each yard. */
    wins: tallies(YARD_COUNT, 9999),
    rounds: tallies(YARD_COUNT, 9999),
    /** Rounds not won there and not yet won back: the rivals go easier. */
    lost: standing(9),
    hits: tally(),
    /** All the snow ever gathered: the fort is built from it. */
    snow: tally(),
    /** Pieces that stand. */
    fort: keys(),
    /** Baubles on the tree. */
    tricks: flags(),
    /** Rivals met. */
    met: keys(),
    yard: field<number>({ empty: () => 0, read: (v) => readInt(v, YARD_COUNT - 1), merge: (mine) => mine }),
    /** What has come and no card has told of yet: "yard:3", "look:hat:holly", "trick:duck". */
    news: field<string[]>({ empty: () => [], read: (v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)).slice(0, 60) : []), merge: (mine) => mine }),
    /** Rounds since a parcel was last opened (the seam's `keepRests`). */
    rests: tally(99),
    seen: flags(),
    own: keys(),
    gifts: keys(),
    shape: choice("bear"),
    hat: choice("none"),
    ball: choice("plain"),
  },
})
export type SaveData = SaveOf<typeof SAVE>

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
export const totalWins = (s: SaveData): number => sum(s.wins)
export const totalRounds = (s: SaveData): number => sum(s.rounds)
export const trickCount = (s: SaveData): number => tricksIn(s.tricks).length
export const yardOpen = (s: SaveData, i: number): boolean => i === 0 || (i < YARD_COUNT && totalRounds(s) >= (YARDS[i]?.after ?? 0) && YARDS.slice(0, i).every((y, k) => (s.wins[k] ?? 0) >= y.wins))
/** The last yard that is open. */
export const front = (s: SaveData): number => {
  let i = 0
  while (yardOpen(s, i + 1)) i += 1
  return i
}
/** Wins still wanted before the next yard opens; 0 when all are. */
export const winsToGo = (s: SaveData): number => {
  const i = front(s)
  return i === YARD_COUNT - 1 ? 0 : Math.max(0, (YARDS[i]?.wins ?? 0) - (s.wins[i] ?? 0))
}
/** How far a yard goes easier: by what was lost there, and by how things go in the others, so that a child who is losing does not have to lose in each of them. */
export const easeIn = (s: SaveData, yard: number): number => {
  const others = [...YARDS.keys()].filter((i) => i !== yard && (s.rounds[i] ?? 0) > 0)
  return (s.lost[yard] ?? 0) + (others.length === 0 ? 0 : (1.5 * sum(others.map((i) => s.lost[i] ?? 0))) / others.length)
}
/** Where Play goes, and the main button of every card: the newest yard, till its wins are in; a child who is stuck there goes visiting, and comes back when things look up. Then round all of them, the least played first. */
export function playYard(s: SaveData): number {
  const f = front(s)
  if ((s.rounds[f] ?? 0) === 0) return f
  if ((s.wins[f] ?? 0) < (YARDS[f]?.wins ?? 0) && (f === 0 || (s.lost[f] ?? 0) < 3 || s.yard !== f)) return f
  const open = [...YARDS.keys()].filter((i) => yardOpen(s, i))
  const others = open.filter((i) => i !== s.yard)
  return [...(others.length > 0 ? others : open)].sort((a, b) => (s.rounds[a] ?? 0) - (s.rounds[b] ?? 0) || a - b)[0] ?? 0
}
/** A piece can be built now, and these are the two. */
export const toBuild = (s: SaveData) => (piecesDue(s.snow) > s.fort.length ? choicesFor(s.fort) : [])
