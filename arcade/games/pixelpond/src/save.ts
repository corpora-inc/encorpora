// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, flags, kept, keys, readInt, readObject, type SaveOf, table, tally } from "../../../parts/save/index.ts"
import { FIRST, LARGE, MIDDLE, PICTURES, SMALL, TWO } from "./core/pictures.ts"
import type { Kept } from "./core/round.ts"
import { WILD_SIZES, type WildSize, wildId } from "./core/wild.ts"

/** The lesson has been played through. */
export const TAUGHT = 1
/** The pebble has been tried: its button stops beckoning. */
export const PEBBLED = 2
/** A pond of two colors has been planted. */
export const PAIRED = 4

/** Strangers the book has room for. */
export const FRIENDS = 14

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** The drawn creatures met, and the most fireflies each was met with. */
    met: table(PICTURES.map((p) => p.id), tally(3)),
    /** Strangers met: the next one is made from this number. */
    wilds: tally(99_999),
    /** Strangers of two colors met, counted by themselves: they are made from numbers of their own. */
    twos: tally(99_999),
    /** The last of them, the newest first: they have a page in the book. */
    friends: keys(FRIENDS),
    rounds: tally(),
    /** Fireflies in all. */
    glow: tally(),
    /** How gently the next pond begins: up after a hard one, down after a good one. */
    ease: tally(4),
    /** Rounds since a basket was last opened (the seam's `keepRests`). */
    rests: tally(99),
    /** Koi given by a right answer once every pad is had. */
    koi: tally(99),
    seen: flags(7),
    /** Opened, and not yet shown on a card. */
    news: keys(40),
    own: keys(),
    gifts: keys(),
    pad: choice("lily"),
    /** Ponds put down half done. */
    open: kept<Kept>({
      max: 4,
      same: (a, b) => a.id === b.id,
      read: (v) => {
        const o = readObject(v)
        const id = o?.["id"]
        const cells = o?.["cells"]
        if (typeof id !== "string" || !/^[a-z0-9]{1,16}$/.test(id) || typeof cells !== "string" || !/^[0-4]{9,100}$/.test(cells)) return null
        const n = (key: string) => readInt(o?.[key], 9999)
        return { id, cells, slips: n("slips"), guessed: n("guessed"), strokes: n("strokes"), looks: n("looks"), leans: n("leans"), given: n("given"), aside: Math.min(1, n("aside")) }
      },
    }),
  },
})
export type SaveData = SaveOf<typeof SAVE>

/**
 * What Play leads to, one after another: the drawn creatures, small ones first
 * and larger ones coming in among them, and a stranger after every fourth: a
 * number is a stranger of that size, and one below zero is of two colors.
 */
type Stop = string | WildSize | -8 | -10
export const TOUR: readonly Stop[] = (() => {
  const ids = (list: readonly { readonly id: string }[]) => list.map((p) => p.id)
  const [small, middle, large] = [ids(SMALL), ids(MIDDLE), ids(LARGE)]
  const drawn = [...ids(FIRST), ...small.splice(0, 5)]
  while (middle.length > 5) drawn.push(...middle.splice(0, 1), ...small.splice(0, 1))
  while (middle.length + large.length + small.length > 0) drawn.push(...large.splice(0, 1), ...small.splice(0, 1), ...middle.splice(0, 1))
  const tour: Stop[] = drawn.flatMap((id, i) => (i > 3 && i % 4 === 0 ? [id, i < 14 ? 5 : i < 26 ? 8 : 10] : [id]))
  // The second kind of pad comes when the first is well known; then one such pond in eight or so, for a long time.
  const two = ids(TWO)
  for (let at = 20; two.length > 0; at += at < 50 ? 9 : 11) {
    while (tour.length < at) tour.push(tour.length % 5 === 0 ? (tour.length % 2 === 0 ? -10 : -8) : tour.length % 3 === 0 ? 8 : 10)
    tour.splice(at, 0, ...two.splice(0, 1))
  }
  return tour
})()

const isAside = (s: SaveData, id: string): boolean => s.open.some((k) => k.id === id && k.aside > 0)
/** A stranger not met, and not one put aside. */
export function strangerId(s: SaveData, n: WildSize, two = false): string {
  let seed = (two ? s.twos : s.wilds) + 1
  while (WILD_SIZES.some((size) => isAside(s, wildId(seed, size, two)))) seed += 1
  return wildId(seed, n, two)
}
/** The next on the tour: a creature not met and not put aside, or a stranger; and strangers for ever after. */
export function nextId(s: SaveData): string {
  let [strangers, twos] = [0, 0]
  for (const stop of TOUR) {
    if (typeof stop === "string") {
      if ((s.met[stop] ?? 0) === 0 && !isAside(s, stop)) return stop
    } else if (stop < 0) {
      if (s.twos <= twos++) return strangerId(s, stop === -8 ? 8 : 10, true)
    } else if (s.wilds <= strangers++) return strangerId(s, stop as WildSize)
  }
  // Four of one color, then one of two.
  const past = s.wilds + s.twos
  return strangerId(s, past % 3 === 0 ? 8 : 10, past % 5 === 4)
}
/** What Play does now: the pond last put down, unless it was put aside, or the next. */
export const playId = (s: SaveData): string => s.open.find((k) => k.aside === 0)?.id ?? nextId(s)
export const metCount = (s: SaveData): number => Object.values(s.met).filter((n) => n > 0).length
/** Creatures met, drawn or not, each once: what ponds and pads open by. Meeting one again is not a new friend. */
export const friendCount = (s: SaveData): number => metCount(s) + s.wilds + s.twos
