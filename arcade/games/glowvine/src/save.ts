// The save: what Bobbin has done and wears. Plain JSON, small, read
// defensively (a save from another version or a damaged one never breaks the
// game), merged field by field when two devices both saved.

import { LEVELS } from "./levels.ts"

/** One level: moon drops ever taken (bits), most berries in one run, best time in ticks (0: never finished), and `g`, 1 once flown to its lantern without a fall. */
export type LevelRecord = { d: number; b: number; t: number; g: number }

/** A level left part way: the pad to go on from, and what was gathered up to there. */
export type Place = { level: number; perch: number; drops: number; berries: number; ticks: number; falls: number; /** Falls from this pad so far, and what the garden did about them (`Sim.helped`). */ stuck?: number; helped?: number[] }

/** An Endless flight still in the air when the page was closed: which it is, how far, and what was in hand. */
export type Flight = { seed: number; places: string[]; ways: string[]; /** Metres flown. */ m: number; berries: number; ticks: number; revives: number; /** The best before it began: what it has to pass. */ best: number }

export type SaveData = {
  v: 2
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
  /** The trail Bobbin leaves. */
  trail: string
  /** Who flies along. */
  friend: string
  /** Nights whose garden was flown to its lantern, and the last of them with the drops taken there. */
  nights: number
  night: { day: string; d: number; done: boolean; /** Where the garden was left. */ at?: Omit<Place, "level"> }
  /** How often Play or Next has been followed: where the tour is. */
  tour: number
  /** Where each level was left, by level. */
  at: Record<string, Place>
  /** Lanterns reached since the last seed pod was opened. */
  pod: number
  /** Items the child has been shown are theirs. */
  known: string[]
  /** 1 for a child whose shelf once said fewer nights for a friend: those numbers stay (`earnOf` in wardrobe.ts). */
  once: number
  /** Until it ends, the flight in Endless: closed in the middle, it is gone on with. */
  flight: Flight | null
  /** The last few flights that have ended, by seed: a save from another device does not bring one back. */
  ended: number[]
}

/**
 * Version 1 had no golden lanterns, trail, nights, place or `known`. All of
 * them start empty, but `known`: a version 1 save knows everything it had
 * (`knowOld` in wardrobe.ts), so nothing old is called new.
 */

/** Friends who have changed their name since: a child who had one flying along still has a friend there. Each comes sooner than the old one did. */
export const RENAMED: Readonly<Record<string, string>> = { rosy: "flit", hum: "hoot", reed: "wobble", ash: "trundle", sunny: "pip", fuzz: "fold", glint: "mizzle", velvet: "whirr", jet: "curl", clover: "bristle", star: "twink" }

export const emptySave = (): SaveData => ({ v: 2, lv: {}, berries: 0, best: 0, runs: 0, own: [], gifts: [], fur: "cream", hat: "sprout", glow: "honey", chests: 0, seen: 0, trail: "dust", friend: "none", nights: 0, night: { day: "", d: 0, done: false }, at: {}, tour: 0, pod: 0, known: [], once: 0, flight: null, ended: [] })

const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const strs = (v: unknown, most = 64) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, most) : [])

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
      save.lv[String(index)] = { d: int(r["d"], 7), b: int(r["b"], 999), t: int(r["t"], 1e7), g: int(r["g"], 1) }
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
  save.trail = str(d["trail"], save.trail)
  const friend = str(d["friend"], save.friend)
  save.friend = RENAMED[friend] ?? friend
  save.nights = int(d["nights"], 1e5)
  const night = d["night"] as Record<string, unknown> | null | undefined
  if (typeof night === "object" && night !== null && typeof night["day"] === "string" && /^\d{4}-\d\d-\d\d$/.test(night["day"])) save.night = { day: night["day"], d: int(night["d"], 7), done: night["done"] === true, ...readGardenPlace(night["at"]) }
  save.tour = int(d["tour"])
  const at = d["at"]
  if (typeof at === "object" && at !== null) {
    // For a day there was one place for all levels.
    for (const place of "level" in at ? [at] : Object.values(at)) {
      const read = readPlace(place)
      if (read) save.at[String(read.level)] = read
    }
  }
  save.pod = int(d["pod"], 1000)
  save.flight = readFlight(d["flight"])
  save.ended = Array.isArray(d["ended"]) ? d["ended"].map((x) => int(x, 1e6)).filter((x) => x > 0).slice(-ENDED) : []
  save.known = strs(d["known"], 200).map((k) => (k.startsWith("friend:") ? `friend:${RENAMED[k.slice(7)] ?? k.slice(7)}` : k))
  // The shelf is open from the first day: whoever has a save from before there was this mark may have seen the older numbers.
  save.once = "once" in d ? int(d["once"], 1) : typeof d["v"] === "number" ? 1 : 0
  return save
}

const ENDED = 8
function readFlight(v: unknown): Flight | null {
  if (typeof v !== "object" || v === null) return null
  const f = v as Record<string, unknown>
  const [seed, places] = [int(f["seed"], 1e6), strs(f["places"], 12)]
  if (seed === 0 || places.length === 0) return null
  return { seed, places, ways: strs(f["ways"], 12), m: int(f["m"], 1e6), berries: int(f["berries"], 1e6), ticks: int(f["ticks"], 1e8), revives: int(f["revives"], 9), best: int(f["best"], 1e7) }
}

/** Tonight's garden has three pads (`tonight.ts`). */
const GARDEN_PADS = 3

function readGardenPlace(v: unknown): { at?: Omit<Place, "level"> } {
  const place = typeof v === "object" && v !== null ? placeFields(v as Record<string, unknown>, GARDEN_PADS) : null
  return place ? { at: place } : {}
}

function readPlace(v: unknown): Place | null {
  if (typeof v !== "object" || v === null) return null
  const p = v as Record<string, unknown>
  const level = int(p["level"], 1e4)
  const place = placeFields(p, LEVELS[level]?.data.perches.length ?? 0)
  return place && { level, ...place }
}

function placeFields(p: Record<string, unknown>, pads: number): Omit<Place, "level"> | null {
  const perch = int(p["perch"], 1e4)
  if (perch >= pads) return null
  return { perch, drops: int(p["drops"], 7), berries: int(p["berries"], 999), ticks: int(p["ticks"], 1e7), falls: int(p["falls"], 1e4), stuck: int(p["stuck"], 1e4), helped: Array.isArray(p["helped"]) ? p["helped"].filter((x): x is number => typeof x === "number" && Number.isFinite(x) && Math.abs(x) < 1e4).slice(0, 40) : [] }
}

/** A drop is the child's the moment it is taken, whether or not the level is ever finished. */
export function keepDrop(save: SaveData, index: number, drop: number): boolean {
  const key = String(index)
  const rec = save.lv[key] ?? { d: 0, b: 0, t: 0, g: 0 }
  if ((rec.d >> drop) & 1) return false
  save.lv[key] = { ...rec, d: rec.d | (1 << drop) }
  return true
}

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine, lv: { ...theirs.lv } }
  for (const [key, a] of Object.entries(mine.lv)) {
    const b = theirs.lv[key]
    out.lv[key] = b ? { d: a.d | b.d, b: Math.max(a.b, b.b), t: a.t === 0 ? b.t : b.t === 0 ? a.t : Math.min(a.t, b.t), g: a.g | b.g } : { ...a }
  }
  out.berries = Math.max(mine.berries, theirs.berries)
  out.best = Math.max(mine.best, theirs.best)
  out.runs = Math.max(mine.runs, theirs.runs)
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.chests = Math.max(mine.chests, theirs.chests)
  out.seen = mine.seen | theirs.seen
  out.nights = Math.max(mine.nights, theirs.nights)
  if (theirs.night.day > mine.night.day) out.night = { ...theirs.night }
  else if (theirs.night.day === mine.night.day) out.night = { day: mine.night.day, d: mine.night.d | theirs.night.d, done: mine.night.done || theirs.night.done, ...(mine.night.at ? { at: mine.night.at } : theirs.night.at ? { at: theirs.night.at } : {}) }
  out.tour = Math.max(mine.tour, theirs.tour)
  out.known = [...new Set([...mine.known, ...theirs.known])]
  out.pod = Math.max(mine.pod, theirs.pod)
  out.once = Math.max(mine.once, theirs.once)
  out.ended = [...new Set([...theirs.ended, ...mine.ended])].slice(-ENDED)
  if (out.flight && out.ended.includes(out.flight.seed)) out.flight = null
  // A place in a level is where this child last was here; one from elsewhere only when there is none.
  out.at = { ...theirs.at, ...mine.at }
  return out
}

/** A finished level: keep the best of each. Whether anything got better. */
export function recordFinish(save: SaveData, index: number, drops: number, berries: number, ticks: number, falls = 1): { better: boolean; newDrops: number; bestTime: boolean; gold: boolean } {
  const key = String(index)
  const before = save.lv[key] ?? { d: 0, b: 0, t: 0, g: 0 }
  const after = { d: before.d | drops, b: Math.max(before.b, berries), t: before.t === 0 ? ticks : Math.min(before.t, ticks), g: before.g | (falls === 0 ? 1 : 0) }
  save.lv[key] = after
  const newDrops = bitCount(after.d) - bitCount(before.d)
  return { better: newDrops > 0 || after.b > before.b || after.t < before.t || before.t === 0, newDrops, bestTime: before.t !== 0 && ticks < before.t, gold: after.g > before.g }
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

/** Golden lanterns: levels flown without a fall. */
export const totalGold = (save: SaveData): number => Object.values(save.lv).filter((r) => r.g > 0).length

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
/** Tonight's garden opens after the first world. */
export const TONIGHT_AFTER = 5
export const tonightOpen = (save: SaveData) => finished(save, TONIGHT_AFTER - 1)

/** What Play, and the bright button of every card, leads to. */
export type Next = { readonly play: "level"; readonly index: number } | { readonly play: "night" } | { readonly play: "endless" }

/** While there are new levels, one turn in this many goes somewhere else. */
const ASIDE_EVERY = 4

/**
 * The tour: `save.tour` counts the turns, from visit to visit. New levels,
 * and after every third something else that is open: tonight's garden if it
 * has not been flown today, else Endless. When every level is done: the
 * garden of the day, then by turns a level with something still to find,
 * each in its turn, and Endless. A flight still in the air comes before all.
 */
export function nextPlay(save: SaveData, day: string): Next {
  if (save.flight) return { play: "endless" }
  const index = nextLevelIndex(save)
  const turn = save.tour
  const garden = tonightOpen(save) && (save.night.day !== day || !save.night.done)
  if (!finished(save, index)) {
    if (turn % ASIDE_EVERY === ASIDE_EVERY - 1) {
      if (garden) return { play: "night" }
      if (endlessOpen(save)) return { play: "endless" }
    }
    return { play: "level", index }
  }
  if (garden) return { play: "night" }
  if (turn % 2 === 1) return { play: "endless" }
  const left = LEVELS.map((l) => l.index).filter((i) => save.lv[String(i)]?.d !== 7 || save.lv[String(i)]?.g !== 1)
  const from = left.length > 0 ? left : LEVELS.map((l) => l.index)
  return { play: "level", index: from[(turn >> 1) % from.length] as number }
}
