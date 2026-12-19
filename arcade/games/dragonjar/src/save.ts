// The save: what a child has done in Dragonjar and what the creatures wear.
// Plain JSON, small, read defensively (a damaged save or one from another
// version never breaks the game), and merged field by field when two devices
// both saved.

import { dayBefore } from "./sim/daily.ts"
import { JAR_IDS, JARS, type JarId } from "./sim/jars.ts"
import { KINDS } from "./sim/kinds.ts"
import type { Nest } from "./sim/nest.ts"

export type SaveData = {
  v: 1
  /** Goals met, per jar, as bits. */
  stars: Record<string, number>
  /** Best score, per jar. */
  best: Record<string, number>
  /** Kinds met (dropped or made), as bits: the Book. */
  met: number
  /** How many of each kind were ever made by merging. */
  made: number[]
  /** Dragons hatched, per jar. */
  dragons: Record<string, number>
  merges: number
  runs: number
  /** Today's jar: the day it was last played, its best, and whether its goal was met. */
  daily: { day: string; best: number; done: boolean }
  /** Days in a row with today's goal met, and the last such day. */
  streak: { last: string; days: number }
  /** Skus bought, as the game last heard (the host's record wins where it has one). */
  own: string[]
  /** Items a gift gave. */
  gifts: string[]
  hat: string
  glass: string
  trail: string
  /** Gifts opened, ever. */
  chests: number
  /** The jar last played. */
  jar: string
  /** Things shown once (bits). */
  seen: number
  /** The nest: warmth given, eggs hatched. */
  nest: Nest
}

export const emptySave = (): SaveData => ({
  v: 1,
  stars: {},
  best: {},
  met: 0,
  made: KINDS.map(() => 0),
  dragons: {},
  merges: 0,
  runs: 0,
  daily: { day: "", best: 0, done: false },
  streak: { last: "", days: 0 },
  own: [],
  gifts: [],
  hat: "none",
  glass: "clear",
  trail: "sparkle",
  chests: 0,
  jar: "pantry",
  seen: 0,
  nest: { warmth: 0, hatched: 0 },
})

const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "")
const strs = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, 64) : [])
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Per-jar numbers, only for jars that exist. */
function perJar(v: unknown, max: number): Record<string, number> {
  const o = obj(v)
  const out: Record<string, number> = {}
  for (const id of JAR_IDS) {
    const n = int(o[id], max)
    if (n > 0) out[id] = n
  }
  return out
}

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  const d = obj(data)
  save.stars = perJar(d["stars"], 7)
  save.best = perJar(d["best"], 1e8)
  save.met = int(d["met"], 2 ** KINDS.length - 1)
  const made = Array.isArray(d["made"]) ? (d["made"] as unknown[]) : []
  save.made = KINDS.map((_, i) => int(made[i]))
  save.dragons = perJar(d["dragons"], 1e6)
  save.merges = int(d["merges"])
  save.runs = int(d["runs"])
  const daily = obj(d["daily"])
  save.daily = { day: day(daily["day"]), best: int(daily["best"], 1e8), done: daily["done"] === true }
  const streak = obj(d["streak"])
  save.streak = { last: day(streak["last"]), days: int(streak["days"], 1e5) }
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.hat = str(d["hat"], save.hat)
  save.glass = str(d["glass"], save.glass)
  save.trail = str(d["trail"], save.trail)
  save.chests = int(d["chests"])
  save.jar = str(d["jar"], save.jar)
  save.seen = int(d["seen"], 2 ** 30)
  const nest = obj(d["nest"])
  save.nest = { warmth: int(nest["warmth"]), hatched: int(nest["hatched"], 1e6) }
  return save
}

function maxPerJar(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...b }
  for (const [k, v] of Object.entries(a)) out[k] = Math.max(v, b[k] ?? 0)
  return out
}

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine }
  const stars: Record<string, number> = { ...theirs.stars }
  for (const [k, v] of Object.entries(mine.stars)) stars[k] = v | (theirs.stars[k] ?? 0)
  out.stars = stars
  out.best = maxPerJar(mine.best, theirs.best)
  out.met = mine.met | theirs.met
  out.made = mine.made.map((n, i) => Math.max(n, theirs.made[i] ?? 0))
  out.dragons = maxPerJar(mine.dragons, theirs.dragons)
  out.merges = Math.max(mine.merges, theirs.merges)
  out.runs = Math.max(mine.runs, theirs.runs)
  if (mine.daily.day === theirs.daily.day) out.daily = { day: mine.daily.day, best: Math.max(mine.daily.best, theirs.daily.best), done: mine.daily.done || theirs.daily.done }
  else out.daily = { ...(mine.daily.day > theirs.daily.day ? mine.daily : theirs.daily) }
  if (mine.streak.last === theirs.streak.last) out.streak = { last: mine.streak.last, days: Math.max(mine.streak.days, theirs.streak.days) }
  else out.streak = { ...(mine.streak.last > theirs.streak.last ? mine.streak : theirs.streak) }
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.chests = Math.max(mine.chests, theirs.chests)
  out.seen = mine.seen | theirs.seen
  out.nest = { warmth: Math.max(mine.nest.warmth, theirs.nest.warmth), hatched: Math.max(mine.nest.hatched, theirs.nest.hatched) }
  return out
}

export function bitCount(n: number): number {
  let c = 0
  for (let v = n; v > 0; v >>>= 1) c += v & 1
  return c
}

export const starsOf = (save: SaveData, jar: JarId) => save.stars[jar] ?? 0
export const totalStars = (save: SaveData) => JAR_IDS.reduce((n, id) => n + bitCount(starsOf(save, id)), 0)
export const totalDragons = (save: SaveData) => JAR_IDS.reduce((n, id) => n + (save.dragons[id] ?? 0), 0)
/** Kinds met, and each jar's dragon hatched: the Book's pages filled. */
export const bookCount = (save: SaveData) => bitCount(save.met) + JAR_IDS.filter((id) => (save.dragons[id] ?? 0) > 0).length
export const BOOK_SIZE = KINDS.length + JAR_IDS.length

export function jarOpen(save: SaveData, jar: JarId): boolean {
  const def = JARS.find((j) => j.id === jar)
  return def !== undefined && totalStars(save) >= def.opensAt
}

/** Today's goal met: the streak of days grows (or starts again after a gap). */
export function recordDaily(save: SaveData, today: string, score: number, goalMet: boolean): { firstToday: boolean } {
  if (save.daily.day !== today) save.daily = { day: today, best: 0, done: false }
  save.daily.best = Math.max(save.daily.best, score)
  const firstToday = goalMet && !save.daily.done
  if (firstToday) {
    save.daily.done = true
    save.streak = { last: today, days: save.streak.last === dayBefore(today) ? save.streak.days + 1 : 1 }
  }
  return { firstToday }
}

/** The streak as it stands today: a missed day ends it. */
export function streakDays(save: SaveData, today: string): number {
  return save.streak.last === today || save.streak.last === dayBefore(today) ? save.streak.days : 0
}
