// What is behind the doors: eleven picture sets. No drawing here, only what the
// pictures are, so the rules can choose them.
//
// Three sets are of plain, different things. Eight are made of two features
// (which snail shell, which shape of shell) and a color. Two pictures in one
// deal always differ in a feature, never in color alone, so a child who sees
// colors differently plays the same game. How close the pictures are to each
// other (`near`) is most of what makes a hill hard.

import type { Rng } from "./rng.ts"

export const FOLK = ["mole", "rabbit", "hedgehog", "fox", "badger", "mouse", "frog", "owl", "squirrel", "bear", "duckling", "skunk", "raccoon", "turtle", "bat", "beaver", "robin", "newt", "ladybird", "lamb"] as const
export type Folk = (typeof FOLK)[number]
export const PANTRY = ["carrot", "acorn", "cheese", "pie", "honey", "apple", "pear", "cherries", "corn", "peas", "bread", "radish", "strawberry", "pumpkin", "egg", "cupcake", "leek", "walnut"] as const
export const ATTIC = ["drum", "bell", "kite", "key", "lamp", "umbrella", "boat", "ball", "book", "candle", "top", "horn", "teapot", "boot", "mitten", "star", "crown", "balloon"] as const

export const HAT_FOLK = ["mole", "rabbit", "fox", "bear"] as const
export const HATS = ["top", "straw", "party", "beanie", "crown", "flower", "chef", "bow", "sailor"] as const
export const WINGS = ["round", "tailed", "pointed", "scalloped"] as const
export const WING_MARKS = ["eyes", "bands", "dots", "hearts", "plain"] as const
export const SHELLS = ["round", "tall", "flat"] as const
export const SHELL_MARKS = ["spiral", "stripes", "dots", "zigzag", "checks", "star"] as const
export const CUFFS = ["ribbed", "frilly", "folded"] as const
export const SOCK_MARKS = ["stripes", "dots", "zigzag", "checks", "star", "plain"] as const
export const EYES = ["wide", "happy", "sleepy", "wink", "cross"] as const
export const MOUTHS = ["smile", "open", "flat", "tongue", "wobbly"] as const
export const CAPS = ["dome", "cone", "flat", "bell", "frilled"] as const
export const CAP_MARKS = ["spots", "rings", "plain", "stripes"] as const
export const CUPS = ["round", "tall", "bowl", "fluted"] as const
export const CUP_MARKS = ["dots", "leaf", "stripes", "heart", "plain"] as const
export const KITES = ["diamond", "fish", "bird", "box", "round"] as const
export const KITE_MARKS = ["stripes", "dots", "star", "heart", "plain"] as const

export type SetId = "folk" | "pantry" | "attic" | "hats" | "snails" | "moths" | "socks" | "caps" | "tea" | "moods" | "kites"

export type PicSet = {
  readonly id: SetId
  readonly name: string
  /** Plain things, or the two features. */
  readonly things: readonly string[] | null
  readonly a: readonly string[]
  readonly b: readonly string[]
  readonly tones: number
  /** How a picture is said: for a screen reader. */
  readonly say: (a: string, b: string) => string
}

const plain = (id: SetId, name: string, things: readonly string[]): PicSet => ({ id, name, things, a: things, b: [""], tones: 1, say: (a) => a })

export const SETS: readonly PicSet[] = [
  plain("folk", "Hill Folk", FOLK),
  plain("pantry", "Pantry", PANTRY),
  plain("attic", "Attic", ATTIC),
  { id: "hats", name: "Hat Day", things: null, a: HAT_FOLK, b: HATS, tones: 1, say: (a, b) => `${a}, ${b} hat` },
  { id: "snails", name: "Snails", things: null, a: SHELLS, b: SHELL_MARKS, tones: 5, say: (a, b) => `snail, ${a} shell, ${b}` },
  { id: "moths", name: "Moths", things: null, a: WINGS, b: WING_MARKS, tones: 5, say: (a, b) => `moth, ${a} wings, ${b}` },
  { id: "socks", name: "Odd Socks", things: null, a: CUFFS, b: SOCK_MARKS, tones: 5, say: (a, b) => `sock, ${a} cuff, ${b}` },
  { id: "caps", name: "Toadstools", things: null, a: CAPS, b: CAP_MARKS, tones: 5, say: (a, b) => `toadstool, ${a} cap, ${b}` },
  { id: "tea", name: "Teacups", things: null, a: CUPS, b: CUP_MARKS, tones: 5, say: (a, b) => `teacup, ${a}, ${b}` },
  { id: "moods", name: "Mole Moods", things: null, a: EYES, b: MOUTHS, tones: 1, say: (a, b) => `mole, ${a} eyes, ${b} mouth` },
  { id: "kites", name: "Kites", things: null, a: KITES, b: KITE_MARKS, tones: 5, say: (a, b) => `${a} kite, ${b}` },
]

export const setOf = (id: SetId): PicSet => SETS.find((s) => s.id === id) as PicSet
export const sizeOf = (set: PicSet) => set.a.length * set.b.length

/** A picture: which set, which of it, and its color. */
export type Pic = { readonly set: SetId; readonly i: number; readonly tone: number }
export const picKey = (p: Pic) => `${p.set}:${p.i}:${p.tone}`

export function features(p: Pic): { a: number; b: number } {
  const n = setOf(p.set).b.length
  return { a: Math.floor(p.i / n), b: p.i % n }
}
export function sayPic(p: Pic): string {
  const set = setOf(p.set)
  const { a, b } = features(p)
  return set.say(set.a[a] as string, set.b[b] as string)
}

/** The family a matched picture belongs to, when a picture is of one of the hill's folk. */
export function familyOf(p: Pic): number | null {
  if (p.set === "folk") return p.i
  if (p.set === "hats") return FOLK.indexOf(HAT_FOLK[features(p).a] as Folk)
  if (p.set === "moods") return 0
  return null
}

export function shuffle<T>(list: T[], rng: Rng): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(i + 1)
    const t = list[i] as T
    list[i] = list[j] as T
    list[j] = t
  }
  return list
}

/** 0: as unlike as can be. 1: any. 2: many share a feature. 3: near twins, all one color. */
export type Near = 0 | 1 | 2 | 3

/** Outlines too much alike to be told apart as shadows: never two of a row on one hill of them. */
const ALIKE: readonly (readonly string[])[] = [
  ["mole", "badger", "bear", "beaver"],
  ["fox", "raccoon", "owl"],
  ["duckling", "robin"],
  ["egg", "walnut"],
  ["radish", "strawberry", "acorn"],
  ["lamp", "drum"],
]
/** The most kinds a hill of shadows can hold. */
export const shadowKinds = (id: SetId) => {
  const things = setOf(id).things ?? []
  return things.length - ALIKE.reduce((n, row) => n + Math.max(0, row.filter((t) => things.includes(t)).length - 1), 0)
}

/** `count` different pictures of a set, as near to each other as asked. `shadow`: each with an outline of its own. */
export function choose(id: SetId, count: number, near: Near, rng: Rng, shadow = false): Pic[] {
  const set = setOf(id)
  const A = set.a.length
  const B = set.b.length
  if (count > A * B) throw new Error(`${id} has ${A * B} pictures, not ${count}`)
  if (set.things) {
    const all = shuffle(Array.from({ length: A }, (_, i) => i), rng)
    if (shadow) {
      const used = new Set<number>()
      const apart = all.filter((i) => {
        const row = ALIKE.findIndex((r) => r.includes((set.things as readonly string[])[i] as string))
        if (row < 0) return true
        if (used.has(row)) return false
        used.add(row)
        return true
      })
      if (apart.length < count) throw new Error(`${id} has ${apart.length} shadows, not ${count}`)
      return apart.slice(0, count).map((i) => ({ set: id, i, tone: 0 }))
    }
    return all.slice(0, count).map((i) => ({ set: id, i, tone: 0 }))
  }
  const tones = shuffle(Array.from({ length: set.tones }, (_, i) => i), rng)
  const pool = shuffle(Array.from({ length: A * B }, (_, i) => i), rng)
  const out: number[] = []
  if (near === 0) {
    // Spread over both features: each time, the picture whose features are used least.
    const ua = new Array<number>(A).fill(0)
    const ub = new Array<number>(B).fill(0)
    while (out.length < count) {
      let best = -1
      let cost = Number.POSITIVE_INFINITY
      for (const i of pool) {
        if (out.includes(i)) continue
        const c = (ua[Math.floor(i / B)] as number) * 10 + (ub[i % B] as number) * 11
        if (c < cost) {
          cost = c
          best = i
        }
      }
      out.push(best)
      ua[Math.floor(best / B)] = (ua[Math.floor(best / B)] as number) + 1
      ub[best % B] = (ub[best % B] as number) + 1
    }
  } else if (near === 1) out.push(...pool.slice(0, count))
  else {
    // As few values of the first feature as hold them: every picture has near twins.
    const rows = shuffle(Array.from({ length: A }, (_, i) => i), rng).slice(0, Math.min(A, Math.ceil(count / B) + (near === 2 ? 1 : 0)))
    out.push(...pool.filter((i) => rows.includes(Math.floor(i / B))).slice(0, count))
  }
  return out.map((i, n) => {
    const tone = near === 3 ? 0 : near === 2 ? Math.floor(i / B) : near === 1 ? i % B : n
    return { set: id, i, tone: tones[tone % set.tones] as number }
  })
}
