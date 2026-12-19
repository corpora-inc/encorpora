// The save: shells won, the endless best, the daily pool, the cove, pearls,
// what is worn, and a puzzle in progress so it resumes next visit. Plain
// JSON, read defensively (a damaged or newer save never breaks the game),
// merged field by field when two devices both saved.

import { SPECIES } from "./core/creatures.ts"
import type { GameData } from "./core/game.ts"
import { LEVELS } from "./core/levels.ts"

/** One level: shells (0: never won), fewest moves to win. */
export type LevelRecord = { s: number; m: number }

export type Resume =
  | { mode: "level"; level: number; game: GameData }
  | { mode: "endless"; seed: number; game: GameData }
  | { mode: "daily"; date: string; game: GameData }

export type SaveData = {
  v: 1
  lv: Record<string, LevelRecord>
  /** Endless: the best score and runs played. */
  best: number
  runs: number
  /** Friends freed, by species. */
  cove: number[]
  pearls: number
  /** The daily pool: the last day won (YYYY-MM-DD), its shells, the streak of days, days won ever. */
  daily: { date: string; shells: number; streak: number; days: number }
  own: string[]
  gifts: string[]
  chests: number
  seen: number
  pieces: string
  pool: string
  splash: string
  resume: Resume | null
}

export const START_PEARLS = 3

export const emptySave = (): SaveData => ({
  v: 1,
  lv: {},
  best: 0,
  runs: 0,
  cove: SPECIES.map(() => 0),
  pearls: START_PEARLS,
  daily: { date: "", shells: 0, streak: 0, days: 0 },
  own: [],
  gifts: [],
  chests: 0,
  seen: 0,
  pieces: "seaglass",
  pool: "sandy",
  splash: "bubbles",
  resume: null,
})

const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const strs = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, 64) : [])
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "")

function readResume(v: unknown): Resume | null {
  if (typeof v !== "object" || v === null) return null
  const r = v as Record<string, unknown>
  const game = r["game"]
  if (typeof game !== "object" || game === null) return null
  if (r["mode"] === "level") {
    const level = r["level"]
    if (typeof level !== "number" || !Number.isInteger(level) || level < 1 || level > LEVELS.length) return null
    return { mode: "level", level, game: game as GameData }
  }
  if (r["mode"] === "endless") return { mode: "endless", seed: int(r["seed"], 0xffffffff), game: game as GameData }
  if (r["mode"] === "daily") {
    const d = date(r["date"])
    return d ? { mode: "daily", date: d, game: game as GameData } : null
  }
  return null
}

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  if (typeof data !== "object" || data === null || Array.isArray(data)) return save
  const d = data as Record<string, unknown>
  const lv = d["lv"]
  if (typeof lv === "object" && lv !== null && !Array.isArray(lv)) {
    for (const [key, value] of Object.entries(lv as Record<string, unknown>)) {
      const index = Number(key)
      if (!Number.isInteger(index) || index < 0 || index >= LEVELS.length) continue
      if (typeof value !== "object" || value === null) continue
      const r = value as Record<string, unknown>
      save.lv[String(index)] = { s: int(r["s"], 3), m: int(r["m"], 999) }
    }
  }
  save.best = int(d["best"])
  save.runs = int(d["runs"])
  const cove = d["cove"]
  if (Array.isArray(cove)) save.cove = SPECIES.map((_, i) => int(cove[i], 1e6))
  save.pearls = typeof d["pearls"] === "number" ? int(d["pearls"], 9999) : START_PEARLS
  const daily = d["daily"]
  if (typeof daily === "object" && daily !== null) {
    const x = daily as Record<string, unknown>
    save.daily = { date: date(x["date"]), shells: int(x["shells"], 3), streak: int(x["streak"], 9999), days: int(x["days"], 99999) }
  }
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.chests = int(d["chests"])
  save.seen = int(d["seen"], 2 ** 30)
  save.pieces = str(d["pieces"], save.pieces)
  save.pool = str(d["pool"], save.pool)
  save.splash = str(d["splash"], save.splash)
  save.resume = readResume(d["resume"])
  return save
}

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine, lv: { ...theirs.lv } }
  for (const [key, a] of Object.entries(mine.lv)) {
    const b = theirs.lv[key]
    out.lv[key] = b ? { s: Math.max(a.s, b.s), m: a.m === 0 ? b.m : b.m === 0 ? a.m : Math.min(a.m, b.m) } : { ...a }
  }
  out.best = Math.max(mine.best, theirs.best)
  out.runs = Math.max(mine.runs, theirs.runs)
  out.cove = mine.cove.map((n, i) => Math.max(n, theirs.cove[i] ?? 0))
  out.pearls = Math.max(mine.pearls, theirs.pearls)
  out.daily = mine.daily.date >= theirs.daily.date ? { ...mine.daily, days: Math.max(mine.daily.days, theirs.daily.days) } : { ...theirs.daily, days: Math.max(mine.daily.days, theirs.daily.days) }
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.chests = Math.max(mine.chests, theirs.chests)
  out.seen = mine.seen | theirs.seen
  out.resume = mine.resume ?? theirs.resume
  return out
}

/** A level won: keep the best. Whether the shells went up. */
export function recordWin(save: SaveData, index: number, shells: number, moves: number): { newShells: number; fewer: boolean } {
  const key = String(index)
  const before = save.lv[key] ?? { s: 0, m: 0 }
  const after = { s: Math.max(before.s, shells), m: before.m === 0 ? moves : Math.min(before.m, moves) }
  save.lv[key] = after
  return { newShells: after.s - before.s, fewer: before.m !== 0 && moves < before.m }
}

export const totalShells = (save: SaveData): number => Object.values(save.lv).reduce((n, r) => n + r.s, 0)
export const friendsFound = (save: SaveData): number => save.cove.filter((n) => n > 0).length
export const won = (save: SaveData, index: number) => (save.lv[String(index)]?.s ?? 0) > 0

/** A level is open when it is the first or the one before it is won. */
export const levelOpen = (save: SaveData, index: number) => index === 0 || won(save, index - 1)

/** The level to play next: the first not won, else the last. */
export function nextLevelIndex(save: SaveData): number {
  for (let i = 0; i < LEVELS.length; i++) if (!won(save, i)) return i
  return LEVELS.length - 1
}

/** Endless and the daily pool open once the first world's third level is won. */
export const OPEN_AFTER = 3
export const endlessOpen = (save: SaveData) => won(save, OPEN_AFTER - 1)

/** A local calendar day, as the daily pool's key. */
export function today(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number]
  return today(new Date(y, m - 1, d - 1))
}

/** The daily pool won today: the streak grows if yesterday was won too. */
export function recordDaily(save: SaveData, day: string, shells: number): { first: boolean } {
  const first = save.daily.date !== day
  if (first) {
    const streak = save.daily.date === dayBefore(day) ? save.daily.streak + 1 : 1
    save.daily = { date: day, shells, streak, days: save.daily.days + 1 }
  } else save.daily.shells = Math.max(save.daily.shells, shells)
  return { first }
}
