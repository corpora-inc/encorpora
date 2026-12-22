// The gardens and their levels. A level is a recipe, always the same: its
// shape, its mist, its sleepers. The jellies on it are dealt anew each time.
// Past the last garden the levels go on, made from their number.

import { type Rng, stream } from "../../../../parts/rng/index.ts"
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
const NAMES = Object.keys(SHAPES)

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
const SPREAD = ["block", "foot", "checks", "cross", "bands", "slant"]
/** Where it may lie double: not in the corners, where little comes. */
const WOOL = ["middle", "cross", "block", "slant"]

type Recipe = { readonly shape: string; readonly kinds: number; readonly mist?: string; readonly thick?: number; readonly kites?: number; readonly sleepers?: number; readonly deep?: boolean; readonly basket?: number; readonly gust: number }

/** The first garden, by hand: each thing alone, then with what is known. */
const FIRST: readonly Recipe[] = [
  { shape: "full", kinds: 4, mist: "middle", gust: 0 },
  { shape: "round", kinds: 4, mist: "foot", gust: 0 },
  { shape: "full", kinds: 4, mist: "block", gust: 4 },
  { shape: "full", kinds: 4, kites: 1, gust: 4 },
  { shape: "hat", kinds: 4, kites: 1, mist: "middle", gust: 4 },
  { shape: "full", kinds: 4, sleepers: 5, gust: 4 },
  { shape: "pond", kinds: 4, sleepers: 3, mist: "cross", gust: 4 },
  { shape: "heart", kinds: 4, kites: 1, sleepers: 4, gust: 4 },
]

function recipe(place: number, i: number, rng: Rng): Recipe {
  const shape = NAMES[i === 0 ? 0 : 1 + rng.int(NAMES.length - 1)] as string
  const mist = SPREAD[rng.int(SPREAD.length)] as string
  const base = { shape, kinds: 5, gust: 4 }
  const third = i % 3
  const which = rng.int(WOOL.length)
  switch (place) {
    case 1:
      return { ...base, kinds: i < 3 ? 4 : 5, kites: 1 + (i % 2), mist: i % 2 === 1 ? "middle" : "block" }
    case 2:
      return { ...base, sleepers: 5 + (i >> 2), ...(third === 1 ? { kites: 1 } : third === 2 ? { mist: "middle" } : {}) }
    case 3:
      return { ...base, basket: 12 + i * 2, ...(third === 1 ? { sleepers: 2 } : third === 2 ? { kites: 1 } : {}) }
    case 4:
      return { ...base, mist: i < 2 ? "middle" : (WOOL[which] as string), thick: 2, ...(i === 7 ? { kites: 1 } : {}) }
    case 5:
      return { ...base, sleepers: 4 + (i >> 2), deep: true, ...(i % 2 === 1 ? { basket: 10 } : {}) }
    case 6:
      return { ...base, gust: 2, ...(i % 2 === 0 ? { kites: 1, mist: "middle" } : { mist }), ...(i > 4 ? { sleepers: 2 } : {}) }
    case 7:
      return { ...base, kinds: 6, ...(i % 2 === 0 ? { mist } : { basket: 12 }), ...(i > 3 ? { sleepers: 2 } : {}) }
    case 8:
      return { ...base, kinds: i % 2 === 0 ? 5 : 6, gust: 2, kites: 1, sleepers: 4, deep: i > 3 }
    default:
      return { ...base, kinds: third === 0 ? 5 : 6, gust: 2 + rng.int(3), ...[{ mist: WOOL[which] as string, thick: 2 }, { kites: 2, mist: "middle" }, { sleepers: 5, deep: true }, { basket: 16, kites: 1 }][i % 4], ...(i === 4 || i === 5 || i === 7 ? { sleepers: 2 } : {}) }
  }
}

export const placeOf = (n: number): number => (n < LEVELS ? Math.floor(n / EACH) : Math.floor(n / 4) % PLACES.length)

/** Recipes drawn again because the first drawing took a careless child too long (tools/budgets.ts). */
const AGAIN: Readonly<Record<number, number>> = { 11: 1, 13: 1, 15: 1, 34: 1, 36: 1, 37: 1, 60: 1, 97: 1 }

const made = new Map<number, Level>()
export function levelOf(n: number): Level {
  const had = made.get(n)
  if (had) return had
  // Which recipe, and then where its things lie.
  const like = n < LEVELS ? n : LEVELS + ((n - LEVELS) % ROUND)
  const which = stream(like + 1000 * (AGAIN[like] ?? 0), "jellygust recipe")
  const rng = stream(n + 1000 * (AGAIN[like] ?? 0), "jellygust level")
  const r = n < EACH ? (FIRST[n] as Recipe) : n < LEVELS ? recipe(Math.floor(n / EACH), n % EACH, which) : recipe(3 + which.int(7), 1 + which.int(EACH - 1), which)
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
  const kites = take(r.kites ?? 0, (c, got) => c < 18 && way(c) > 1 && way(c) < 4 && got.every((k) => k % 6 !== c % 6))
  // Sleepers lie apart, so that none is shut in by the others.
  const beds = take(r.sleepers ?? 0, (c, got) => c > 5 && got.every((b) => Math.abs((b % 6) - (c % 6)) + Math.abs(Math.floor(b / 6) - Math.floor(c / 6)) > 1))
  // Up to the orchard there are five to know. From there on all six come, or one stays at home.
  const all = [0, 1, 2, 3, 4, 5]
  const cast = r.kinds === 6 ? all : n < 24 ? all.slice(0, r.kinds) : all.filter((k) => k !== n % 6)
  const pattern = r.mist === undefined ? null : (PATTERNS[r.mist] as (x: number, y: number) => boolean)
  const level: Level = {
    n,
    place: placeOf(n),
    shape,
    cast,
    mist: shape.map((c, i) => (c === "o" && !beds.includes(i) && pattern?.(i % 6, Math.floor(i / 6)) ? (r.thick ?? 1) : 0)),
    kites,
    sleepers: beds.map((cell) => ({ cell, deep: r.deep ?? false })),
    basket: r.basket === undefined ? null : { kind: cast[rng.int(cast.length)] as number, count: r.basket },
    gust: r.gust,
    budget: BUDGETS[like] ?? 24,
  }
  made.set(n, level)
  return level
}
