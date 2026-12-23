// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, flags, kept, keys, readInt, readObject, type SaveOf, table, tally } from "../../../parts/save/index.ts"
import { FIRST, LARGE, MIDDLE, PICTURES, SMALL, TWO } from "./core/pictures.ts"
import type { Kept } from "./core/round.ts"
import { DEEPEST, readWild, type WildKind, type WildSize, wildId } from "./core/wild.ts"

/** The lesson has been played through. */
export const TAUGHT = 1
/** The pebble has been tried: its button stops beckoning. */
export const PEBBLED = 2
/** A pond of two colors has been planted. */
export const PAIRED = 4
/** What a pebble is for has been shown, and shown again: twice in all. */
export const SHOWN = 8
export const SHOWN_AGAIN = 16
/** A pond with a number asleep has been planted, and one with a number in a ring. */
export const SLEEPY = 32
export const RINGED = 64
/** The first ponds of five: a slip there is never more than a slip. */
export const EARLY = 7

/** Strangers remembered: those the book has room for, and enough to gather by their kinds. */
export const FRIENDS = 40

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
    /** How deep a stranger's pond goes: up with one planted alone and all three lit, down after a hard one. */
    deep: tally(DEEPEST),
    /** Rounds since a basket was last opened (the seam's `keepRests`). */
    rests: tally(99),
    /** Koi given by a right answer once every pad is had. */
    koi: tally(99),
    seen: flags(127),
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
        return { id, cells, slips: n("slips"), guessed: n("guessed"), strokes: n("strokes"), looks: n("looks"), leans: n("leans"), asleep: Math.min(2, n("asleep")), woken: n("woken"), forgiven: n("forgiven"), good: n("good"), cold: n("cold"), tipped: Math.min(1, n("tipped")), early: Math.min(1, n("early")), given: n("given"), aside: Math.min(1, n("aside")) }
      },
    }),
  },
})
export type SaveData = SaveOf<typeof SAVE>

/** A stranger's place on the tour: its size, and how its pond is played. */
type Stranger = { readonly n: WildSize; readonly kind: WildKind }
type Stop = string | Stranger
/**
 * What Play leads to, one after another: the drawn creatures, small ones first
 * and larger ones coming in among them, and a stranger after every fourth. A
 * new way to play comes every ten visits or so, on a small pond first: two
 * kinds of pad, then numbers asleep, then numbers in a ring, then both.
 */
export const TOUR: readonly Stop[] = (() => {
  const ids = (list: readonly { readonly id: string }[]) => list.map((p) => p.id)
  const [small, middle, large] = [ids(SMALL), ids(MIDDLE), ids(LARGE)]
  const drawn = [...ids(FIRST), ...small.splice(0, 5)]
  while (middle.length > 5) drawn.push(...middle.splice(0, 1), ...small.splice(0, 1))
  while (middle.length + large.length + small.length > 0) drawn.push(...large.splice(0, 1), ...small.splice(0, 1), ...middle.splice(0, 1))
  const plain = (n: WildSize): Stranger => ({ n, kind: "plain" })
  const tour: Stop[] = drawn.flatMap((id, i) => (i > 3 && i % 4 === 0 ? [id, plain(i < 14 ? 5 : i < 26 ? 8 : 10)] : [id]))
  // The second kind of pad comes when the first is well known; then one such pond in eight or so, for a long time.
  const two = ids(TWO)
  for (let at = 20; two.length > 0; at += at < 50 ? 9 : 11) {
    while (tour.length < at) tour.push(tour.length % 5 === 0 ? { n: tour.length % 2 === 0 ? 10 : 8, kind: "two" } : plain(tour.length % 3 === 0 ? 8 : 10))
    tour.splice(at, 0, ...two.splice(0, 1))
  }
  // The strangers of one kind of pad learn new manners, each from its place on.
  const comes: readonly { readonly at: number; readonly kind: WildKind; readonly first: WildSize }[] = [{ at: 40, kind: "asleep", first: 5 }, { at: 60, kind: "ring", first: 5 }, { at: 82, kind: "both", first: 8 }]
  const known: WildKind[] = []
  let turn = 0
  return tour.map((stop, i): Stop => {
    if (typeof stop === "string" || stop.kind !== "plain") return stop
    const next = comes[known.length]
    if (next && i >= next.at) {
      known.push(next.kind)
      turn = 0
      return { n: next.first, kind: next.kind }
    }
    if (known.length === 0) return stop
    // The newest one again soon, then all by turns.
    turn += 1
    return { ...stop, kind: turn === 1 ? (known.at(-1) as WildKind) : (["plain", ...known] as const)[turn % (known.length + 1)] as WildKind }
  })
})()
/** After the tour, for ever. */
const AFTER: readonly Stranger[] = [{ n: 10, kind: "plain" }, { n: 8, kind: "asleep" }, { n: 10, kind: "two" }, { n: 10, kind: "ring" }, { n: 8, kind: "plain" }, { n: 10, kind: "both" }, { n: 8, kind: "two" }, { n: 10, kind: "asleep" }, { n: 8, kind: "ring" }, { n: 10, kind: "two" }, { n: 8, kind: "both" }]

const isAside = (s: SaveData, id: string): boolean => s.open.some((k) => k.id === id && k.aside > 0)
/** A stranger not met, and not one put aside. */
export function strangerId(s: SaveData, n: WildSize, kind: WildKind = "plain"): string {
  const two = kind === "two"
  const waiting = new Set(s.open.filter((k) => k.aside > 0).map((k) => readWild(k.id)).filter((w) => w?.two === two).map((w) => w?.seed))
  let seed = (two ? s.twos : s.wilds) + 1
  while (waiting.has(seed)) seed += 1
  return wildId(seed, n, kind, s.deep)
}
/** Whether a pond can be read and touched in the frame there is: its squares are not too small. */
export type Fits = (id: string) => boolean
const anywhere: Fits = () => true
/** The next on the tour: a creature not met and not put aside, or a stranger; and strangers for ever after. One too large for the frame waits for a larger frame, and a stranger comes smaller. */
export function nextId(s: SaveData, fits: Fits = anywhere): string {
  const stranger = ({ n, kind }: Stranger): string => {
    const sizes = ([10, 8, 5] as const).filter((size) => size <= n)
    const id = sizes.map((size) => strangerId(s, size, kind)).find(fits)
    return id ?? strangerId(s, 5, kind)
  }
  let [strangers, twos] = [0, 0]
  for (const stop of TOUR) {
    if (typeof stop === "string") {
      if ((s.met[stop] ?? 0) === 0 && !isAside(s, stop) && fits(stop)) return stop
    } else if (stop.kind === "two") {
      if (s.twos <= twos++) return stranger(stop)
    } else if (s.wilds <= strangers++) return stranger(stop)
  }
  return stranger(AFTER[(s.wilds + s.twos) % AFTER.length] as Stranger)
}
/** What Play does now: the pond last put down, unless it was put aside, or the next. */
export const playId = (s: SaveData, fits: Fits = anywhere): string => s.open.find((k) => k.aside === 0)?.id ?? nextId(s, fits)
export const metCount = (s: SaveData): number => Object.values(s.met).filter((n) => n > 0).length
/** Creatures met, drawn or not, each once: what ponds and pads open by. Meeting one again is not a new friend. */
export const friendCount = (s: SaveData): number => metCount(s) + s.wilds + s.twos
