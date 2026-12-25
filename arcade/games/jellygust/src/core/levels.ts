// The gardens and their levels. A level is a recipe, always the same: its
// shape, its mist, its sleepers. The jellies on it are dealt anew each time.
// Past the last garden the levels go on under nine skies, made from their number.

import { stream } from "../../../../parts/rng/index.ts"
import { MEASURED } from "./budgets.ts"

export type Level = {
  /** From 0. */
  readonly n: number
  readonly place: number
  /** Six rows of six: "o" is garden, "." is hedge. */
  readonly shape: readonly string[]
  readonly cast: readonly number[]
  readonly mist: readonly number[]
  readonly kites: readonly number[]
  readonly sleepers: readonly { readonly cell: number; readonly deep: boolean }[]
  readonly basket: { readonly kind: number; readonly count: number } | null
  /** Bells, each ringing for its own kind. */
  readonly bells: readonly { readonly cell: number; readonly kind: number }[]
  /** Seed clocks, that only a gust takes. */
  readonly clocks: readonly number[]
  /** The mist is dusk: it comes over one more cell after a swap that lifts none. */
  readonly creeps: boolean
  /** Nothing falls here: everything floats up. */
  readonly floats: boolean
  /** A gust with every so-many-th swap; 0: still air. */
  readonly gust: number
  /** What a gust takes of every jelly matched: its row; its column, for a wind from above; or both. */
  readonly takes: "row" | "column" | "both"
  /** The mist goes a cell along with each gust. */
  readonly drifts: boolean
  /** The bells ask for another kind after every swap. */
  readonly tunes: boolean
  /** After each gust everything falls the other way. */
  readonly tips: boolean
  /** A gust blows from the middle to both sides. */
  readonly parts: boolean
  /** Swaps given (`budgets.ts`, measured). */
  readonly budget: number
  /** Swaps left of those that make two suns, and three: from what a middling child leaves here. */
  readonly suns: readonly [two: number, three: number]
}
export type Place = { readonly id: string; readonly name: string }
export const PLACES: readonly Place[] = [
  { id: "down", name: "Dandelion Down" },
  { id: "hill", name: "Kite Hill" },
  { id: "nap", name: "Nap Terrace" },
  { id: "orchard", name: "Basket Orchard" },
  { id: "wool", name: "Woolly Morning" },
  { id: "bells", name: "Bell Steps" },
  { id: "roof", name: "Weathercock Roof" },
  { id: "dusk", name: "Lantern Dusk" },
  { id: "harbor", name: "Cloud Harbor" },
  { id: "moon", name: "Moon Meadow" },
]
export const EACH = 8
/** Levels with a garden of their own. */
export const LEVELS = PLACES.length * EACH
/** Past them, skies: each has an idea that no garden has, and stays for so many levels. */
export const UNDER = 22
export const BEYOND: readonly Place[] = [
  { id: "chimney", name: "Chimney Hollow" },
  { id: "drift", name: "Wandering Mist" },
  { id: "tune", name: "Changing Bells" },
  { id: "seesaw", name: "Seesaw Isle" },
  { id: "pip", name: "Pip's Corner" },
  { id: "rise", name: "High Kites" },
  { id: "cross", name: "Crosswind Common" },
  { id: "gale", name: "Gale Heights" },
  { id: "part", name: "Parting Winds" },
]
/** Past the last sky they come round again, each time with other jellies. */
export const ROUND = UNDER * BEYOND.length

const SHAPES: Readonly<Record<string, readonly string[]>> = {
  full: ["oooooo", "oooooo", "oooooo", "oooooo", "oooooo", "oooooo"],
  round: [".oooo.", "oooooo", "oooooo", "oooooo", "oooooo", ".oooo."],
  pond: ["oooooo", "oooooo", "oo..oo", "oo..oo", "oooooo", "oooooo"],
  hat: ["..oo..", ".oooo.", "oooooo", "oooooo", "oooooo", "oooooo"],
  cup: ["oo..oo", "oo..oo", "oooooo", "oooooo", "oooooo", "oooooo"],
  steps: ["ooo...", "oooo..", "oooooo", "oooooo", "..oooo", "...ooo"],
  heart: ["oo..oo", "oooooo", "oooooo", "oooooo", ".oooo.", "..oo.."],
  kite: ["..oo..", ".oooo.", "oooooo", "oooooo", ".oooo.", "..oo.."],
  posts: ["oooooo", "o.oo.o", "oooooo", "oooooo", "o.oo.o", "oooooo"],
  gate: ["oooooo", "oooooo", "oooooo", "oooooo", "oo..oo", "oo..oo"],
  waist: ["oooooo", "oooooo", ".oooo.", ".oooo.", "oooooo", "oooooo"],
  wings: ["ooo.oo", "oooooo", "oooooo", "oooooo", "oooooo", "oo.ooo"],
}

/** Where mist lies. */
const PATTERNS: Readonly<Record<string, (x: number, y: number) => boolean>> = {
  middle: (x, y) => x > 1 && x < 4 && y > 1 && y < 5,
  block: (x, y) => x > 0 && x < 5 && y > 1 && y < 5,
  foot: (_, y) => y > 3,
  sides: (x) => x < 1 || x > 4,
  checks: (x, y) => (x + y) % 2 === 0 && y > 0 && y < 5,
  cross: (x, y) => (x === 2 || x === 3) !== (y === 2 || y === 3),
  bands: (_, y) => y === 1 || y === 4,
  corners: (x, y) => (x < 2 || x > 3) && (y < 2 || y > 3),
  slant: (x, y) => Math.abs(x - y) < 2,
}

type Recipe = { readonly shape: string; readonly kinds: number; readonly mist?: string; readonly thick?: number; readonly kites?: number; readonly sleepers?: number; readonly deep?: boolean; readonly basket?: number; readonly bells?: number; readonly clocks?: number; readonly creeps?: boolean; readonly floats?: boolean; readonly takes?: Level["takes"]; readonly drifts?: boolean; readonly tunes?: boolean; readonly tips?: boolean; readonly parts?: boolean; /** The seventh jelly comes. */ readonly pip?: boolean; /** Mist under the kites, sleepers in corners. */ readonly tied?: boolean; readonly gust: number }

/** The first garden, by hand: each thing alone, then with what is known. */
const FIRST: readonly Recipe[] = [
  { shape: "full", kinds: 4, mist: "middle", gust: 0 },
  // High and low: whoever only plays at the foot, where every match shakes the most down, leaves half of it.
  { shape: "round", kinds: 4, mist: "bands", gust: 0 },
  { shape: "full", kinds: 4, mist: "block", gust: 4 },
  { shape: "full", kinds: 4, kites: 1, gust: 4 },
  { shape: "hat", kinds: 4, kites: 1, mist: "middle", gust: 4 },
  { shape: "round", kinds: 4, mist: "corners", sleepers: 4, tied: true, gust: 4 },
  { shape: "pond", kinds: 4, sleepers: 3, mist: "cross", gust: 4 },
  { shape: "heart", kinds: 4, kites: 1, mist: "foot", sleepers: 2, tied: true, gust: 4 },
]

/** Each garden's eight shapes and mists, so that no two of its levels are twins. */
const ORDER = ["full", "pond", "hat", "steps", "posts", "waist", "heart", "wings", "kite", "gate", "cup", "round"] as const
const shapeOf = (place: number, i: number): string => ORDER[(place * 5 + i) % ORDER.length] as string

/**
 * Each garden has one thing that only it has (and the levels past the last):
 * two kites at once, over mist; sleepers in the corners; the basket; mist
 * that lies thick everywhere; bells; seed clocks for the wind; dusk that creeps;
 * wind with every second swap; and on the moon everything floats up.
 */
function recipe(place: number, i: number): Recipe {
  const shape = shapeOf(place, i)
  const base = { shape, kinds: 5, gust: 4 }
  switch (place) {
    case 1:
      return { ...base, kites: 2, tied: true, ...(i === 2 || i === 4 || i === 7 ? {} : { mist: ["sides", "foot", "corners", "bands"][i % 4] as string }), kinds: i < 5 || i === 7 ? 4 : 5 }
    case 2:
      return { ...base, sleepers: 3 + (i >> 2), deep: i % 2 === 1, tied: true, mist: ["corners", "sides", "foot"][i % 3] as string }
    case 3:
      return { ...base, kinds: 6, basket: 6 + (i >> 1), mist: ["corners", "sides", "bands", "cross"][i % 4] as string }
    case 4:
      return { ...base, mist: ["middle", "cross", "block", "slant"][i % 4] as string, thick: 2, ...(i > 3 ? { kites: 1 } : {}) }
    case 5:
      return { ...base, bells: 2 + (i >> 2), mist: ["cross", "sides", "checks", "foot"][i % 4] as string }
    case 6:
      return { ...base, gust: 3, clocks: 3 + (i >> 1), ...(i % 2 === 1 ? { mist: "bands" } : {}) }
    case 7:
      return { ...base, mist: ["block", "cross", "slant", "checks"][i % 4] as string, creeps: true, ...(i > 3 ? { sleepers: 2 } : {}) }
    case 8:
      return { ...base, gust: 2, mist: ["block", "bands", "sides", "slant"][i % 4] as string, thick: i % 2 === 0 ? 1 : 2, sleepers: 4, tied: true, ...(i > 3 ? { deep: true } : {}) }
    default:
      return { ...base, floats: true, gust: 3, kinds: i < 4 ? 5 : 6, ...([{ mist: "block" }, { bells: 4 }, { mist: "foot", clocks: 3 }, { mist: "cross", thick: 2 }][i % 4] as object), ...(i > 3 ? { sleepers: 3, tied: true } : {}) }
  }
}

/** Which of the pictures a level stands in: a garden's, or past them a sky's own. */
export const placeOf = (n: number): number => (n < LEVELS ? Math.floor(n / EACH) : PLACES.length + skyOf(n))
/** Which sky a level past the last garden is under; -1 in the gardens. */
export const skyOf = (n: number): number => (n < LEVELS ? -1 : Math.floor((n - LEVELS) / UNDER) % BEYOND.length)

/** What a level under a sky asks for, by its place there: eleven sets, each on two grounds. */
const ASKS: readonly Partial<Recipe>[] = [
  { mist: "block" },
  { sleepers: 4, tied: true },
  { bells: 3, mist: "sides" },
  { clocks: 3 },
  { basket: 7, mist: "corners" },
  { kites: 2, tied: true, mist: "foot" },
  { mist: "cross", thick: 2 },
  { sleepers: 3, deep: true, tied: true, mist: "slant" },
  { bells: 2, sleepers: 2 },
  { clocks: 3, mist: "bands" },
  { basket: 6, sleepers: 3, tied: true },
]
/** Each sky changes how the garden goes, in every level under it. */
function beyond(sky: number, i: number): Recipe {
  const asks = ASKS[(i * 4 + sky) % ASKS.length] as Partial<Recipe>
  const r: Recipe = { shape: ORDER[(sky * 7 + i * 5 + Math.floor(i / 11)) % ORDER.length] as string, kinds: 5, gust: 4, ...asks }
  const { kites: _, ...rooted } = r
  switch (sky) {
    case 0:
      return { ...r, takes: "column" }
    case 1:
      return { ...r, gust: 2, drifts: true, mist: r.mist ?? (i % 2 === 0 ? "middle" : "slant") }
    case 2:
      return { ...r, tunes: true, bells: r.bells ?? 2 }
    case 3:
      return { ...rooted, gust: 2, tips: true, ...(r.kites ? { sleepers: 3 } : {}) }
    case 4:
      return { ...r, pip: true, gust: 3 }
    case 5:
      return { ...r, floats: true, tied: true, kites: 2 - (i % 2), gust: 3 }
    case 6:
      return { ...r, takes: "both" }
    case 8:
      return { ...r, gust: 3, parts: true }
    default:
      // Nothing ever falls down here, so nothing is asked to come down.
      return { ...rooted, gust: 1, kinds: 6, ...(r.kites ? { clocks: 3 } : {}), ...(asks.mist === "block" ? { bells: 2 } : {}) }
  }
}

/** The same, and more of it. */
const more = (r: Recipe): Recipe => ({ ...r, ...(r.mist ? { thick: 2 } : {}), ...(r.sleepers ? { deep: true } : {}), ...(r.basket ? { basket: r.basket + 4 } : {}), ...(r.bells ? { bells: Math.min(4, r.bells + 1) } : {}), ...(r.clocks ? { clocks: Math.min(6, r.clocks + 2) } : {}) })

/** Raise it when a level's ground or the board's rules change: a level half done under another is dealt anew. */
export const RULE = 5

/** A level on one of the grounds it could have. Which it has is searched for and measured (`tools/budgets.ts`): one where thinking pays. */
export function makeLevel(n: number, ground: number, budget = 24, suns: readonly [number, number] = [3, 7]): Level {
  // Past the last sky a level comes round again with the same swaps, on the same ground: only the jellies are others.
  const like = likeOf(n)
  const rng = stream(like + ground * 1000, "jellygust level")
  const sky = skyOf(like)
  const base = n < EACH ? (FIRST[n] as Recipe) : n < LEVELS ? recipe(Math.floor(n / EACH), n % EACH) : beyond(sky, (like - LEVELS) % UNDER)
  // Another ground may be another shape too, past the levels made by hand, and every second one asks for more.
  const r = n < EACH ? base : { ...(ground % 2 === 1 ? more(base) : base), shape: ORDER[(ORDER.indexOf(base.shape as (typeof ORDER)[number]) + (ground >> 2) * 5) % ORDER.length] as string }
  const kinds = r.kinds
  const shape = [...(SHAPES[r.shape] as readonly string[]).join("")]
  const spots = rng.shuffle(shape.flatMap((c, i) => (c === "o" ? [i] : [])))
  const taken: number[] = []
  const take = (count: number, may: (c: number, got: readonly number[]) => boolean): number[] => {
    const got: number[] = []
    for (const c of spots) {
      if (got.length === count) break
      if (!taken.includes(c) && may(c, got)) got.push(c)
    }
    taken.push(...got)
    return got
  }
  const step = r.floats ? -6 : 6
  const way = (c: number) => {
    let d = 0
    for (let k = c + step; k >= 0 && k < 36 && shape[k] === "o"; k += step) d += 1
    return d
  }
  // Kites begin far from home, with some way to go, and each in a column of its own.
  const kites = take(r.kites ?? 0, (c, got) => (r.floats ? c >= 18 : c < 18) && way(c) > 1 && way(c) < (n < EACH || r.tied ? 4 : 3) && got.every((k) => k % 6 !== c % 6))
  // Those that ask for a place: a corner, or a nook by the hedge.
  const open = (c: number) => [c % 6 > 0 ? c - 1 : -1, c % 6 < 5 ? c + 1 : -1, c - 6, c + 6].filter((k) => k >= 0 && k < 36 && shape[k] === "o").length
  // Sleepers lie apart, so that none is shut in by the others.
  const beds = take(r.sleepers ?? 0, (c, got) => (n >= EACH || c > 5) && (!r.tied || open(c) < 4) && open(c) > 1 && got.every((b) => Math.abs((b % 6) - (c % 6)) + Math.abs(Math.floor(b / 6) - Math.floor(c / 6)) > 1))
  const apart = (c: number, got: readonly number[]) => open(c) > 2 && [...got, ...taken].every((b) => Math.abs((b % 6) - (c % 6)) + Math.abs(Math.floor(b / 6) - Math.floor(c / 6)) > 1)
  const bells = take(r.bells ?? 0, apart)
  const clocks = take(r.clocks ?? 0, (c, got) => apart(c, got) && got.every((k) => Math.floor(k / 6) !== Math.floor(c / 6)))
  // Up to the orchard there are five to know. From there on all six come, or one stays at home. Pip takes another's place.
  const all = [0, 1, 2, 3, 4, 5]
  const six = kinds === 6 ? all : kinds === 4 || n < 24 ? all.slice(0, kinds) : all.filter((k) => k !== like % 6)
  const cast = r.pip ? [...six.filter((_, i) => i !== like % six.length), 6] : six
  const pattern = r.mist === undefined ? null : (PATTERNS[r.mist] as (x: number, y: number) => boolean)
  const home = (k: number, i: number) => k % 6 === i % 6 && (r.floats ? i < k : k < i)
  return {
    n,
    place: placeOf(n),
    shape,
    cast,
    // On Kite Hill it lies in the kites' way, so that what helps is in their column.
    mist: shape.map((c, i) => (c !== "o" || beds.includes(i) || bells.includes(i) || clocks.includes(i) ? 0 : r.tied && kites.some((k) => home(k, i)) ? 1 : pattern?.(i % 6, Math.floor(i / 6)) ? (r.thick ?? 1) : 0)),
    kites,
    sleepers: beds.map((cell) => ({ cell, deep: r.deep ?? false })),
    basket: r.basket === undefined ? null : { kind: cast[rng.int(cast.length)] as number, count: r.basket },
    bells: bells.map((cell, i) => ({ cell, kind: cast[(i + n) % cast.length] as number })),
    clocks,
    creeps: r.creeps ?? false,
    floats: r.floats ?? false,
    gust: r.gust,
    takes: r.takes ?? "row",
    drifts: r.drifts ?? false,
    tunes: r.tunes ?? false,
    tips: r.tips ?? false,
    parts: r.parts ?? false,
    budget,
    suns,
  }
}
/** The one of the first round that a level past the last sky is like. */
const likeOf = (n: number): number => (n < LEVELS ? n : LEVELS + ((n - LEVELS) % ROUND))

/** What a level is to a child. Where things lie is left out: two with only that between them are one level. */
export const lookOf = (l: Level): string => JSON.stringify([l.shape, l.mist, l.kites.length, l.sleepers.length, l.sleepers.some((s) => s.deep), l.basket?.count, l.bells.length, l.clocks.length, l.gust, l.floats, l.creeps, l.takes, l.drifts, l.tunes, l.tips, l.parts, l.cast.includes(6)])

const made = new Map<number, Level>()
export function levelOf(n: number): Level {
  const had = made.get(n)
  if (had) return had
  const [ground, budget, two, three] = MEASURED[likeOf(n)] ?? [0, 24, 3, 7]
  const level = makeLevel(n, ground, budget, [two, three])
  made.set(n, level)
  return level
}
