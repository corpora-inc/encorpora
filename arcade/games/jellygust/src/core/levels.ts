// The gardens and their levels. A level is a recipe, always the same: its
// shape, its mist, its sleepers. The jellies on it are dealt anew each time.
// Past the last garden the levels go on, made from their number.

import { stream } from "../../../../parts/rng/index.ts"
import { BUDGETS } from "./budgets.ts"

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
  /** Swaps given (`budgets.ts`, measured). */
  readonly budget: number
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
/** Past them, so many recipes come round, each time on another board. */
export const ROUND = 40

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

type Recipe = { readonly shape: string; readonly kinds: number; readonly mist?: string; readonly thick?: number; readonly kites?: number; readonly sleepers?: number; readonly deep?: boolean; readonly basket?: number; readonly bells?: number; readonly clocks?: number; readonly creeps?: boolean; readonly floats?: boolean; /** Mist under the kites, sleepers in corners. */ readonly tied?: boolean; readonly gust: number }

/** The first garden, by hand: each thing alone, then with what is known. */
const FIRST: readonly Recipe[] = [
  { shape: "full", kinds: 4, mist: "middle", gust: 0 },
  { shape: "round", kinds: 4, mist: "foot", gust: 0 },
  { shape: "full", kinds: 4, mist: "block", gust: 4 },
  { shape: "full", kinds: 4, kites: 1, gust: 4 },
  { shape: "hat", kinds: 4, kites: 1, mist: "middle", gust: 4 },
  { shape: "round", kinds: 4, sleepers: 4, tied: true, gust: 4 },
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

export const placeOf = (n: number): number => (n < LEVELS ? Math.floor(n / EACH) : Math.floor(n / 4) % PLACES.length)

const LONG = new Set([12, 40, 73, 92, 107, 109])
/** Raise it when a level's ground or the board's rules change: a level half done under another is dealt anew. */
export const RULE = 3

const made = new Map<number, Level>()
export function levelOf(n: number): Level {
  const had = made.get(n)
  if (had) return had
  // Past the last garden a level comes round again with the same swaps, on the same ground: only the jellies are others.
  const like = n < LEVELS ? n : LEVELS + ((n - LEVELS) % ROUND)
  const rng = stream(like, "jellygust level")
  // Past the last garden: the later gardens' things, each on a shape it did not have at home.
  const far = like - LEVELS
  const r = n < EACH ? (FIRST[n] as Recipe) : n < LEVELS ? recipe(Math.floor(n / EACH), n % EACH) : { ...recipe(1 + (far % 9), (far * 3 + 1) % EACH), shape: shapeOf(far % 9, far + 6) }
  // Six that ran too long keep to four kinds.
  const kinds = LONG.has(like) ? 4 : r.kinds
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
  const way = (c: number) => {
    let d = 0
    for (let k = c + 6; k < 36 && shape[k] === "o"; k += 6) d += 1
    return d
  }
  // Kites begin high, with some way to come, and each in a column of its own.
  const kites = take(r.kites ?? 0, (c, got) => c < 18 && way(c) > 1 && way(c) < (n < EACH || r.tied ? 4 : 3) && got.every((k) => k % 6 !== c % 6))
  // Those that ask for a place: a corner, or a nook by the hedge.
  const open = (c: number) => [c % 6 > 0 ? c - 1 : -1, c % 6 < 5 ? c + 1 : -1, c - 6, c + 6].filter((k) => k >= 0 && k < 36 && shape[k] === "o").length
  // Sleepers lie apart, so that none is shut in by the others.
  const beds = take(r.sleepers ?? 0, (c, got) => (n >= EACH || c > 5) && (!r.tied || open(c) < 4) && open(c) > 1 && got.every((b) => Math.abs((b % 6) - (c % 6)) + Math.abs(Math.floor(b / 6) - Math.floor(c / 6)) > 1))
  const apart = (c: number, got: readonly number[]) => open(c) > 2 && [...got, ...taken].every((b) => Math.abs((b % 6) - (c % 6)) + Math.abs(Math.floor(b / 6) - Math.floor(c / 6)) > 1)
  const bells = take(r.bells ?? 0, apart)
  const clocks = take(r.clocks ?? 0, (c, got) => apart(c, got) && got.every((k) => Math.floor(k / 6) !== Math.floor(c / 6)))
  // Up to the orchard there are five to know. From there on all six come, or one stays at home.
  const all = [0, 1, 2, 3, 4, 5]
  const cast = kinds === 6 ? all : kinds === 4 || n < 24 ? all.slice(0, kinds) : all.filter((k) => k !== (n < LEVELS ? n : like) % 6)
  const pattern = r.mist === undefined ? null : (PATTERNS[r.mist] as (x: number, y: number) => boolean)
  const level: Level = {
    n,
    place: placeOf(n),
    shape,
    cast,
    // On Kite Hill it lies under the kites, so that what helps is in their column.
    mist: shape.map((c, i) => (c !== "o" || beds.includes(i) || bells.includes(i) || clocks.includes(i) ? 0 : r.tied && kites.some((k) => k % 6 === i % 6 && k < i) ? 1 : pattern?.(i % 6, Math.floor(i / 6)) ? (r.thick ?? 1) : 0)),
    kites,
    sleepers: beds.map((cell) => ({ cell, deep: r.deep ?? false })),
    basket: r.basket === undefined ? null : { kind: cast[rng.int(cast.length)] as number, count: r.basket },
    bells: bells.map((cell, i) => ({ cell, kind: cast[(i + n) % cast.length] as number })),
    clocks,
    creeps: r.creeps ?? false,
    floats: r.floats ?? false,
    gust: r.gust,
    budget: BUDGETS[like] ?? 24,
  }
  made.set(n, level)
  return level
}
