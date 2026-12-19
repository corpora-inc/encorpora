// The save: what Bobbin has done and wears. Plain JSON, small, read
// defensively (a save from another version or a damaged one never breaks the
// game), merged field by field when two devices both saved.

import { LEVELS } from "./levels.ts"

/** One level: moon drops ever taken (bits), most berries in one run, best time in ticks (0: never finished). */
export type LevelRecord = { d: number; b: number; t: number }

export type SaveData = {
  v: 1
  lv: Record<string, LevelRecord>
  /** Berries gathered, ever. */
  berries: number
  /** Endless: the furthest, in metres, and runs flown. */
  best: number
  runs: number
  /** Skus bought, as the game last heard (the host's record wins where it has one). */
  own: string[]
  /** Items a chest gave. */
  gifts: string[]
  fur: string
  hat: string
  glow: string
  /** Chests opened, ever. */
  chests: number
  /** Things a child has been shown once (bits). */
  seen: number
}

export const emptySave = (): SaveData => ({ v: 1, lv: {}, berries: 0, best: 0, runs: 0, own: [], gifts: [], fur: "cream", hat: "sprout", glow: "honey", chests: 0, seen: 0 })

const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const strs = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, 64) : [])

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
      save.lv[String(index)] = { d: int(r["d"], 7), b: int(r["b"], 999), t: int(r["t"], 1e7) }
    }
  }
  save.berries = int(d["berries"])
  save.best = int(d["best"], 1e7)
  save.runs = int(d["runs"])
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.fur = str(d["fur"], save.fur)
  save.hat = str(d["hat"], save.hat)
  save.glow = str(d["glow"], save.glow)
  save.chests = int(d["chests"])
  save.seen = int(d["seen"], 2 ** 30)
  return save
}

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine, lv: { ...theirs.lv } }
  for (const [key, a] of Object.entries(mine.lv)) {
    const b = theirs.lv[key]
    out.lv[key] = b ? { d: a.d | b.d, b: Math.max(a.b, b.b), t: a.t === 0 ? b.t : b.t === 0 ? a.t : Math.min(a.t, b.t) } : { ...a }
  }
  out.berries = Math.max(mine.berries, theirs.berries)
  out.best = Math.max(mine.best, theirs.best)
  out.runs = Math.max(mine.runs, theirs.runs)
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.chests = Math.max(mine.chests, theirs.chests)
  out.seen = mine.seen | theirs.seen
  return out
}

/** A finished level: keep the best of each. Whether anything got better. */
export function recordFinish(save: SaveData, index: number, drops: number, berries: number, ticks: number): { better: boolean; newDrops: number; bestTime: boolean } {
  const key = String(index)
  const before = save.lv[key] ?? { d: 0, b: 0, t: 0 }
  const after = { d: before.d | drops, b: Math.max(before.b, berries), t: before.t === 0 ? ticks : Math.min(before.t, ticks) }
  save.lv[key] = after
  const newDrops = bitCount(after.d) - bitCount(before.d)
  return { better: newDrops > 0 || after.b > before.b || after.t < before.t || before.t === 0, newDrops, bestTime: before.t !== 0 && ticks < before.t }
}

export function bitCount(n: number): number {
  let c = 0
  for (let v = n; v > 0; v >>= 1) c += v & 1
  return c
}

/** Moon drops taken across every level. */
export function totalDrops(save: SaveData): number {
  let n = 0
  for (const r of Object.values(save.lv)) n += bitCount(r.d)
  return n
}

export const finished = (save: SaveData, index: number) => (save.lv[String(index)]?.t ?? 0) > 0

/** A level is open when it is the first or the one before it is finished. */
export const levelOpen = (save: SaveData, index: number) => index === 0 || finished(save, index - 1)

/** The level to play next: the first not finished, else the last. */
export function nextLevelIndex(save: SaveData): number {
  for (let i = 0; i < LEVELS.length; i++) if (!finished(save, i)) return i
  return LEVELS.length - 1
}

/** Endless opens once the first three levels are done: the swing is learned. */
export const ENDLESS_AFTER = 3
export const endlessOpen = (save: SaveData) => finished(save, ENDLESS_AFTER - 1)
