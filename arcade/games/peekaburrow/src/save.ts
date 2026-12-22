// The save: daisies won, the village, the picture book, friends beaten, the
// longest walk, today's hill, errands, the gardens, looks, and every game left
// in progress so it comes back. Plain JSON, read defensively (a damaged or newer
// save never breaks the game), merged field by field when two devices saved.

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
export const keptGame = (s: SaveData, like: Ref): Resume | null => s.kept.find((k) => sameGame(k.ref, like)) ?? null
/** What to go on with: the newest, but never another day's hill. */
export const newestGame = (s: SaveData, day = today()): Resume | null => s.kept.find((k) => k.ref.mode !== "daily" || k.ref.date === day) ?? null
export function keepGame(s: SaveData, r: Resume): void {
  s.kept = [r, ...s.kept.filter((k) => !sameGame(k.ref, r.ref))].slice(0, KEPT)
}
export function forgetGame(s: SaveData, ref: Ref): void {
  s.kept = s.kept.filter((k) => !sameGame(k.ref, ref))
}

export type SaveData = {
  v: 1
  /** Daisies by hill (0 to 3), by day and by moonlight. */
  day: number[]
  moon: number[]
  /** Pairs matched, by family. */
  village: number[]
  /** Pictures met, a bit each, by set: hexadecimal. */
  book: Record<string, string>
  friends: Record<string, { w: number; l: number; y: number }>
  walk: { best: number; walks: number }
  daily: { date: string; daisies: number; streak: number; days: number }
  errands: Errand[]
  errandsDone: number
  flowers: number
  /** What stands in each garden (core/garden.ts), and how many things have been looked at. */
  garden: number[]
  things: number
  pairs: number
  own: string[]
  gifts: string[]
  parcels: number
  seen: number
  doors: string
  hill: string
  welcome: string
  kept: Resume[]
}

export const emptySave = (): SaveData => ({
  v: 1,
  day: HILLS.map(() => 0),
  moon: HILLS.map(() => 0),
  village: FOLK.map(() => 0),
  book: {},
  friends: {},
  walk: { best: 0, walks: 0 },
  daily: { date: "", daisies: 0, streak: 0, days: 0 },
  errands: firstErrands(),
  errandsDone: 0,
  flowers: 0,
  garden: emptyGarden(),
  things: 0,
  pairs: 0,
  own: [],
  gifts: [],
  parcels: 0,
  seen: 0,
  doors: "painted",
  hill: "green",
  welcome: "petals",
  kept: [],
})

const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const strs = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, 64) : [])
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "")
const obj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const ints = (v: unknown, length: number, max: number) => Array.from({ length }, (_, i) => (Array.isArray(v) ? int(v[i], max) : 0))

function readRef(v: unknown): Ref | null {
  const r = obj(v)
  if (!r) return null
  const seed = int(r["seed"], 0xffffffff)
  if (r["mode"] === "hill") {
    const index = r["index"]
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= HILLS.length) return null
    return { mode: "hill", index, moon: r["moon"] === true, seed }
  }
  if (r["mode"] === "walk") return { mode: "walk", seed, stage: int(r["stage"], 9999), pairs: int(r["pairs"], 1e6), lanterns: Math.max(1, int(r["lanterns"], LANTERNS)), was: int(r["was"], 1e6) }
  if (r["mode"] === "daily") {
    const d = date(r["date"])
    return d ? { mode: "daily", date: d } : null
  }
  if (r["mode"] === "friend") {
    const who = str(r["who"], "")
    const yard = YARDS.find((y) => y.id === r["yard"])
    if (!friendById(who) || !yard) return null
    return { mode: "friend", who, yard: yard.id, seed, first: r["first"] === 1 ? 1 : 0 }
  }
  return null
}

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  const d = obj(data)
  if (!d) return save
  save.day = ints(d["day"], HILLS.length, 3)
  save.moon = ints(d["moon"], HILLS.length, 3)
  save.village = ints(d["village"], FOLK.length, 1e6)
  const book = obj(d["book"])
  if (book) for (const s of SETS) if (typeof book[s.id] === "string" && /^[0-9a-f]{1,16}$/.test(book[s.id] as string)) save.book[s.id] = book[s.id] as string
  const friends = obj(d["friends"])
  if (friends)
    for (const f of FRIENDS) {
      const r = obj(friends[f.id])
      if (r) save.friends[f.id] = { w: int(r["w"], 1e6), l: int(r["l"], 1e6), y: int(r["y"], 7) }
    }
  const walk = obj(d["walk"])
  if (walk) save.walk = { best: int(walk["best"], 1e6), walks: int(walk["walks"], 1e6) }
  const daily = obj(d["daily"])
  if (daily) save.daily = { date: date(daily["date"]), daisies: int(daily["daisies"], 3), streak: int(daily["streak"], 9999), days: int(daily["days"], 99999) }
  if (Array.isArray(d["errands"])) {
    const list = d["errands"].map(readErrand)
    if (list.length === 3 && list.every((e) => e !== null)) save.errands = list as Errand[]
  }
  save.errandsDone = int(d["errandsDone"], 1e6)
  save.flowers = int(d["flowers"], 1e6)
  const garden = ints(d["garden"], FOLK.length * PLACES, THINGS.length)
  save.garden = garden.map((n, i) => (garden.indexOf(n) === i ? n : 0))
  save.things = int(d["things"], THINGS.length)
  save.pairs = int(d["pairs"])
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.parcels = int(d["parcels"], 1e6)
  save.seen = int(d["seen"], 2 ** 30)
  save.doors = str(d["doors"], save.doors)
  save.hill = str(d["hill"], save.hill)
  save.welcome = str(d["welcome"], save.welcome)
  for (const v of Array.isArray(d["kept"]) ? d["kept"].slice(0, KEPT).reverse() : []) {
    const r = obj(v)
    const ref = r ? readRef(r["ref"]) : null
    const game = r ? obj(r["game"]) : null
    if (r && ref && game) keepGame(save, { ref, game: game as unknown as GameData, mind: (obj(r["mind"]) as unknown as MindData | null) ?? null })
  }
  return save
}

const higher = (a: readonly number[], b: readonly number[]) => a.map((n, i) => Math.max(n, b[i] ?? 0))

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine }
  out.day = higher(mine.day, theirs.day)
  out.moon = higher(mine.moon, theirs.moon)
  out.village = higher(mine.village, theirs.village)
  out.book = {}
  for (const s of SETS) {
    const bits = BigInt(`0x${mine.book[s.id] ?? "0"}`) | BigInt(`0x${theirs.book[s.id] ?? "0"}`)
    if (bits > 0n) out.book[s.id] = bits.toString(16)
  }
  out.friends = {}
  for (const f of FRIENDS) {
    const a = mine.friends[f.id]
    const b = theirs.friends[f.id]
    if (a || b) out.friends[f.id] = { w: Math.max(a?.w ?? 0, b?.w ?? 0), l: Math.max(a?.l ?? 0, b?.l ?? 0), y: (a?.y ?? 0) | (b?.y ?? 0) }
  }
  out.walk = { best: Math.max(mine.walk.best, theirs.walk.best), walks: Math.max(mine.walk.walks, theirs.walk.walks) }
  const days = Math.max(mine.daily.days, theirs.daily.days)
  const later = mine.daily.date >= theirs.daily.date ? mine.daily : theirs.daily
  out.daily = { ...later, days }
  if (mine.daily.date === theirs.daily.date) {
    out.daily.daisies = Math.max(mine.daily.daisies, theirs.daily.daisies)
    out.daily.streak = Math.max(mine.daily.streak, theirs.daily.streak)
  }
  out.errands = mine.errandsDone >= theirs.errandsDone ? mine.errands : theirs.errands
  out.errandsDone = Math.max(mine.errandsDone, theirs.errandsDone)
  out.flowers = Math.max(mine.flowers, theirs.flowers)
  out.pairs = Math.max(mine.pairs, theirs.pairs)
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.parcels = Math.max(mine.parcels, theirs.parcels)
  out.seen = mine.seen | theirs.seen
  out.things = Math.max(mine.things, theirs.things)
  // A garden is a choice: mine, unless this device has set nothing out.
  out.garden = mine.garden.some((n) => n > 0) ? mine.garden : theirs.garden
  out.kept = theirs.kept
  for (const k of [...mine.kept].reverse()) {
    out.kept = [...out.kept]
    keepGame(out, k)
  }
  return out
}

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

export function bookHas(s: SaveData, set: SetId, i: number): boolean {
  return ((BigInt(`0x${s.book[set] ?? "0"}`) >> BigInt(i)) & 1n) === 1n
}
export function bookCount(s: SaveData, set: SetId): number {
  let n = 0
  for (let b = BigInt(`0x${s.book[set] ?? "0"}`); b > 0n; b >>= 1n) if ((b & 1n) === 1n) n += 1
  return n
}
export const bookTotal = SETS.reduce((n, s) => n + sizeOf(s), 0)
export const bookFound = (s: SaveData) => SETS.reduce((n, x) => n + bookCount(s, x.id), 0)
/** A picture met. True the first time. */
export function addToBook(s: SaveData, set: SetId, i: number): boolean {
  if (bookHas(s, set, i)) return false
  s.book[set] = (BigInt(`0x${s.book[set] ?? "0"}`) | (1n << BigInt(i))).toString(16)
  return true
}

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

/** A local calendar day, as today's hill's key. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}
export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number]
  return today(new Date(y, m - 1, d - 1))
}
/** Today's hill done: the streak grows if yesterday's was too. */
export function recordDaily(s: SaveData, day: string, daisies: number): { first: boolean } {
  const first = s.daily.date !== day
  if (first) s.daily = { date: day, daisies, streak: s.daily.date === dayBefore(day) ? s.daily.streak + 1 : 1, days: s.daily.days + 1 }
  else s.daily.daisies = Math.max(s.daily.daisies, daisies)
  return { first }
}
