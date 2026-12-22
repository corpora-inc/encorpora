// The save: daisies won, the village, the picture book, friends beaten, the
// longest walk, today's hill, errands, the gardens, looks, and every game left
// in progress so it comes back. How it is read and merged: arcade/parts/save.

import { dayBefore, dayKey } from "../../../parts/rng/index.ts"
import { book, bookAdd, bookCount as inBook, bookHas as metInBook, choice, defineSave, field, flags, kept, keys, playedToday, readDay, readId, readInt, readInts, readObject, record, type SaveOf, streak, table, tallies, tally } from "../../../parts/save/index.ts"
import { type Errand, firstErrands, nextErrand, type Open, readErrand } from "./core/errands.ts"
import { FRIENDS, friendById, YARDS, type YardId } from "./core/friends.ts"
import type { GameData } from "./core/game.ts"
import { HILLS, LANTERNS, NEAR_WORLDS, PER_WORLD } from "./core/hills.ts"
import { emptyGarden, PLACES, THINGS } from "./core/garden.ts"
import type { MindData } from "./core/mind.ts"
import { FOLK, type SetId, SETS, sizeOf } from "./core/pictures.ts"

/** What is being played, enough to deal it again. */
export type Ref =
  | { mode: "hill"; index: number; moon: boolean; seed: number }
  | { mode: "walk"; seed: number; stage: number; pairs: number; lanterns: number; /** The best before this walk set out. */ was: number }
  | { mode: "daily"; date: string }
  | { mode: "friend"; who: string; yard: YardId; seed: number; first: 0 | 1 }
export type Resume = { ref: Ref; game: GameData; mind: MindData | null }
/** Games left in progress: the newest first, one of each. */
export const KEPT = 6
/** Two that would be the same game to a child: this hill, the walk, today's, a match with this friend. */
export function sameGame(a: Ref, b: Ref): boolean {
  if (a.mode === "hill") return b.mode === "hill" && a.index === b.index && a.moon === b.moon
  if (a.mode === "friend") return b.mode === "friend" && a.who === b.who && a.yard === b.yard
  if (a.mode === "daily") return b.mode === "daily" && a.date === b.date
  return b.mode === "walk"
}

function readRef(v: unknown): Ref | null {
  const r = readObject(v)
  if (!r) return null
  const seed = readInt(r["seed"], 0xffffffff)
  if (r["mode"] === "hill") {
    const index = r["index"]
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= HILLS.length) return null
    return { mode: "hill", index, moon: r["moon"] === true, seed }
  }
  if (r["mode"] === "walk") return { mode: "walk", seed, stage: readInt(r["stage"], 9999), pairs: readInt(r["pairs"], 1e6), lanterns: Math.max(1, readInt(r["lanterns"], LANTERNS)), was: readInt(r["was"], 1e6) }
  if (r["mode"] === "daily") {
    const date = readDay(r["date"])
    return date ? { mode: "daily", date } : null
  }
  if (r["mode"] === "friend") {
    const who = readId(r["who"], "")
    const yard = YARDS.find((y) => y.id === r["yard"])
    if (!friendById(who) || !yard) return null
    return { mode: "friend", who, yard: yard.id, seed, first: r["first"] === 1 ? 1 : 0 }
  }
  return null
}
const games = kept<Resume>({
  max: KEPT,
  same: (a, b) => sameGame(a.ref, b.ref),
  read: (v) => {
    const r = readObject(v)
    const ref = readRef(r?.["ref"])
    const game = readObject(r?.["game"])
    return ref && game ? { ref, game: game as unknown as GameData, mind: readObject(r?.["mind"]) as unknown as MindData | null } : null
  },
})
export const keptGame = (s: SaveData, like: Ref): Resume | null => s.kept.find((k) => sameGame(k.ref, like)) ?? null
/** What to go on with: the newest, but never another day's hill. */
export const newestGame = (s: SaveData, day = today()): Resume | null => s.kept.find((k) => k.ref.mode !== "daily" || k.ref.date === day) ?? null
export function keepGame(s: SaveData, resume: Resume): void {
  s.kept = games.put(s.kept, resume)
}
export function forgetGame(s: SaveData, ref: Ref): void {
  s.kept = s.kept.filter((k) => !sameGame(k.ref, ref))
}

const SAVE = defineSave({
  version: 1,
  fields: {
    /** Daisies by hill (0 to 3), by day and by moonlight. */
    day: tallies(HILLS.length, 3),
    moon: tallies(HILLS.length, 3),
    /** Pairs matched, by family. */
    village: tallies(FOLK.length, 1e6),
    /** Pictures met, by set. */
    book: book(SETS.map((x) => x.id)),
    friends: table(FRIENDS.map((f) => f.id), record({ w: tally(1e6), l: tally(1e6), y: flags(7) })),
    walk: record({ best: tally(1e6), walks: tally(1e6) }),
    daily: streak(3, "daisies"),
    errands: field<Errand[]>({
      empty: firstErrands,
      read: (v) => {
        const list = Array.isArray(v) ? v.map(readErrand) : []
        return list.length === 3 && list.every((e) => e !== null) ? (list as Errand[]) : firstErrands()
      },
      merge: (mine) => mine,
    }),
    errandsDone: tally(1e6),
    flowers: tally(1e6),
    /** What stands in each garden (core/garden.ts): a choice, so mine, unless this device has set nothing out. */
    garden: field<number[]>({
      empty: emptyGarden,
      read: (v) => readInts(v, FOLK.length * PLACES, THINGS.length).map((n, i, all) => (all.indexOf(n) === i ? n : 0)),
      merge: (mine, theirs) => (mine.some((n) => n > 0) ? mine : theirs),
    }),
    /** How many things have been looked at. */
    things: tally(THINGS.length),
    pairs: tally(),
    own: keys(),
    gifts: keys(),
    parcels: tally(1e6),
    seen: flags(),
    doors: choice("painted"),
    hill: choice("green"),
    welcome: choice("petals"),
    kept: games,
  },
  // The errands of whoever has done more of them.
  join: (out, mine, theirs) => {
    if (theirs.errandsDone > mine.errandsDone) out.errands = theirs.errands
  },
})
export type SaveData = SaveOf<typeof SAVE>
export { SAVE }
export const { empty: emptySave, read: readSave, merge: mergeSaves } = SAVE

// ─── Reading it ──────────────────────────────────────────────────────────────

const sum = (list: readonly number[]) => list.reduce((n, x) => n + x, 0)
export const totalDaisies = (s: SaveData) => sum(s.day) + sum(s.moon)
export const familiesIn = (s: SaveData) => s.village.filter((n) => n > 0).length
export const totalWins = (s: SaveData) => Object.values(s.friends).reduce((n, f) => n + f.w, 0)

const NEAR = NEAR_WORLDS * PER_WORLD
/** A hill is open when the one before it is done; a world by moonlight, once its last hill is done by day; the far worlds, past the last near hill by moonlight. */
export function hillOpen(s: SaveData, index: number, moon: boolean): boolean {
  if (!moon && index === NEAR) return (s.moon[NEAR - 1] ?? 0) > 0
  if (!moon) return index === 0 || (s.day[index - 1] ?? 0) > 0
  const world = Math.floor(index / PER_WORLD)
  if ((s.day[world * PER_WORLD + PER_WORLD - 1] ?? 0) === 0) return false
  return index % PER_WORLD === 0 || (s.moon[index - 1] ?? 0) > 0
}
export const moonOpen = (s: SaveData, world: number) => hillOpen(s, world * PER_WORLD, true)

/** The hill to play next: the first not done, by day; then by moonlight; then the same in the far worlds; then any short of a daisy. */
export function nextHill(s: SaveData): { index: number; moon: boolean } {
  for (const [from, to] of [[0, NEAR], [NEAR, HILLS.length]] as const) {
    const day = s.day.slice(from, to).indexOf(0)
    if (day >= 0) return { index: from + day, moon: false }
    const moon = s.moon.slice(from, to).indexOf(0)
    if (moon >= 0) return { index: from + moon, moon: true }
  }
  const short = s.moon.findIndex((n) => n < 3)
  return { index: short >= 0 ? short : HILLS.length - 1, moon: true }
}

/** Hills done to open friends, today's hill, and the lantern walk. */
export const OPENS = { friends: 2, daily: 4, walk: 6 } as const
export const opened = (s: SaveData, what: keyof typeof OPENS) => (s.day[OPENS[what] - 1] ?? 0) > 0
export const errandsOpen = (s: SaveData): Open => ({ friends: opened(s, "friends"), walk: opened(s, "walk"), walkBest: s.walk.best })
/** A friend knocks once the one before has been beaten. */
export const friendOpen = (s: SaveData, i: number) => i === 0 || (s.friends[FRIENDS[i - 1]?.id ?? ""]?.w ?? 0) > 0

export const bookHas = (s: SaveData, set: SetId, i: number): boolean => metInBook(s.book, set, i)
export const bookCount = (s: SaveData, set: SetId): number => inBook(s.book, set)
export const bookTotal = SETS.reduce((n, s) => n + sizeOf(s), 0)
export const bookFound = (s: SaveData) => SETS.reduce((n, x) => n + bookCount(s, x.id), 0)
/** A picture met. True the first time. */
export const addToBook = (s: SaveData, set: SetId, i: number): boolean => bookAdd(s.book, set, i)

/** Errands met make way for the next. */
export function turnErrands(s: SaveData): number {
  let turned = 0
  s.errands.forEach((e, i) => {
    if (e.have < e.need) return
    s.errands[i] = nextErrand(s.errandsDone + i, s.errands.filter((_, j) => j !== i), errandsOpen(s))
    turned += 1
  })
  return turned
}

/** Today's hill's key. */
export const today = dayKey
/** Today's hill done: the streak grows if yesterday's was too. */
export const recordDaily = (s: SaveData, day: string, daisies: number): { first: boolean } => ({ first: playedToday(s.daily, day, dayBefore(day), daisies, "daisies") })
