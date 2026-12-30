// The save: the child's career. Plain JSON, small, read defensively (a save
// from another version or a damaged one never breaks the game), merged field
// by field when two devices both saved.

import { ARENA_ORDER, type ArenaId } from "./sim/arenas.ts"
import { RIVAL_ORDER } from "./sim/cast.ts"
import { PERKS, type Perk } from "./sim/sim.ts"

/** `duel`: one rival alone, who becomes a friend when beaten. `cup`: the Jam Cup, rung after rung, no end. */
export type ModeId = "scramble" | "buddies" | "boss" | "splash" | "daily" | "duel" | "cup"
export const MODE_ORDER: readonly ModeId[] = ["scramble", "buddies", "boss", "splash", "daily", "duel", "cup"]
/** Who can become a friend, by bit in `friends`: the rivals in order, then Big Wob. */
export const FRIEND_ORDER = ["gobbo", "fizz", "bonko", "clank", "zigzag", "gloop", "snoot", "wob"] as const
export type FriendId = (typeof FRIEND_ORDER)[number]

export type RivalRecord = { beats: number; lost: number; met: number }

/** 2 added friends, duels, the cup and a round left part-way; a save of version 1 has none of them yet. */
export type SaveData = {
  v: 2
  /** Rounds finished (the first round counts). */
  rounds: number
  wins: number
  stars: number
  /** How the child has been doing, 0 to 1000: the quiet difficulty reads it. */
  skill: number
  streak: number
  bestStreak: number
  rivals: Record<string, RivalRecord>
  /** Per rival: bit a (arena index) beaten there; bit 8 + a, won the round there with it in. */
  book: Record<string, number>
  trophies: number
  /** Per arena: rounds, wins, best score. */
  arenas: Record<string, { r: number; w: number; best: number }>
  modes: Record<string, { r: number; w: number }>
  totals: { bonks: number; pins: number; golds: number; steals: number; splashed: number; best: number }
  /** The daily challenge: the day it was last played, the best score that day, the days played. */
  daily: { day: string; best: number; days: string[] }
  /** The last choices. */
  mode: string
  arena: string
  perk: string
  /** Skus bought, as the game last heard (the host's record wins where it has one). */
  own: string[]
  /** Items a crate gave. */
  gifts: string[]
  coat: string
  tray: string
  topper: string
  crates: number
  /** Rounds since the last crate was offered. */
  sinceCrate: number
  /** The rival that beat the child last: a rematch. */
  nemesis: string
  /** Things shown once (bits). */
  seen: number
  /** Rivals beaten in their duel: friends for good (bits, FRIEND_ORDER). */
  friends: number
  /** Per rival: duels lost so far, and the round count at the last one. */
  duels: Record<string, { t: number; at: number }>
  /** The Jam Cup: rungs won, and tries lost on the next. */
  cup: number
  cupTry: number
  /** A round left part-way, to come back to (see game/held.ts), or null. */
  held: unknown
}

export const emptySave = (): SaveData => ({
  v: 2,
  rounds: 0,
  wins: 0,
  stars: 0,
  skill: 400,
  streak: 0,
  bestStreak: 0,
  rivals: {},
  book: {},
  trophies: 0,
  arenas: {},
  modes: {},
  totals: { bonks: 0, pins: 0, golds: 0, steals: 0, splashed: 0, best: 0 },
  daily: { day: "", best: 0, days: [] },
  mode: "scramble",
  arena: "green",
  perk: "sticky",
  own: [],
  gifts: [],
  coat: "sunny",
  tray: "plate",
  topper: "cherry",
  crates: 0,
  sinceCrate: 0,
  nemesis: "",
  seen: 0,
  friends: 0,
  duels: {},
  cup: 0,
  cupTry: 0,
  held: null,
})

const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const strs = (v: unknown, max = 64) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, max) : [])
const rec = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  const d = rec(data)
  if (Object.keys(d).length === 0) return save
  save.rounds = int(d["rounds"])
  save.wins = int(d["wins"])
  save.stars = int(d["stars"])
  save.skill = d["skill"] === undefined ? save.skill : int(d["skill"], 1000)
  save.streak = int(d["streak"])
  save.bestStreak = int(d["bestStreak"])
  for (const id of RIVAL_ORDER) {
    const r = rec(rec(d["rivals"])[id])
    if (Object.keys(r).length > 0) save.rivals[id] = { beats: int(r["beats"]), lost: int(r["lost"]), met: int(r["met"]) }
    const b = int(rec(d["book"])[id], 0xffff)
    if (b) save.book[id] = b
  }
  save.trophies = int(d["trophies"], 2 ** 30)
  for (const id of ARENA_ORDER) {
    const a = rec(rec(d["arenas"])[id])
    if (Object.keys(a).length > 0) save.arenas[id] = { r: int(a["r"]), w: int(a["w"]), best: int(a["best"], 9999) }
  }
  for (const id of MODE_ORDER) {
    const m = rec(rec(d["modes"])[id])
    if (Object.keys(m).length > 0) save.modes[id] = { r: int(m["r"]), w: int(m["w"]) }
  }
  const t = rec(d["totals"])
  save.totals = { bonks: int(t["bonks"]), pins: int(t["pins"]), golds: int(t["golds"]), steals: int(t["steals"]), splashed: int(t["splashed"]), best: int(t["best"], 9999) }
  const daily = rec(d["daily"])
  save.daily = {
    day: typeof daily["day"] === "string" && DAY.test(daily["day"]) ? daily["day"] : "",
    best: int(daily["best"], 9999),
    days: Array.isArray(daily["days"]) ? [...new Set(daily["days"].filter((x): x is string => typeof x === "string" && DAY.test(x)))].sort().slice(-30) : [],
  }
  save.mode = MODE_ORDER.includes(d["mode"] as ModeId) ? (d["mode"] as string) : save.mode
  save.arena = ARENA_ORDER.includes(d["arena"] as ArenaId) ? (d["arena"] as string) : save.arena
  save.perk = PERKS.includes(d["perk"] as Perk) ? (d["perk"] as string) : save.perk
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.coat = str(d["coat"], save.coat)
  save.tray = str(d["tray"], save.tray)
  save.topper = str(d["topper"], save.topper)
  save.crates = int(d["crates"])
  save.sinceCrate = int(d["sinceCrate"], 99)
  save.nemesis = RIVAL_ORDER.includes(d["nemesis"] as never) ? (d["nemesis"] as string) : ""
  save.seen = int(d["seen"], 2 ** 30)
  save.friends = int(d["friends"], 2 ** FRIEND_ORDER.length - 1)
  for (const id of FRIEND_ORDER) {
    const r = rec(rec(d["duels"])[id])
    if (Object.keys(r).length > 0) save.duels[id] = { t: int(r["t"], 999), at: int(r["at"]) }
  }
  save.cup = int(d["cup"], 1e6)
  save.cupTry = int(d["cupTry"], 999)
  save.held = Object.keys(rec(d["held"])).length > 0 ? d["held"] : null
  return save
}

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine }
  const max = (a: number, b: number) => Math.max(a, b)
  out.rounds = max(mine.rounds, theirs.rounds)
  out.wins = max(mine.wins, theirs.wins)
  out.stars = max(mine.stars, theirs.stars)
  out.skill = mine.rounds >= theirs.rounds ? mine.skill : theirs.skill
  out.bestStreak = max(mine.bestStreak, theirs.bestStreak)
  out.rivals = { ...theirs.rivals }
  for (const [id, r] of Object.entries(mine.rivals)) {
    const o = theirs.rivals[id]
    out.rivals[id] = o ? { beats: max(r.beats, o.beats), lost: max(r.lost, o.lost), met: max(r.met, o.met) } : { ...r }
  }
  out.book = { ...theirs.book }
  for (const [id, b] of Object.entries(mine.book)) out.book[id] = b | (theirs.book[id] ?? 0)
  out.trophies = mine.trophies | theirs.trophies
  out.arenas = { ...theirs.arenas }
  for (const [id, a] of Object.entries(mine.arenas)) {
    const o = theirs.arenas[id]
    out.arenas[id] = o ? { r: max(a.r, o.r), w: max(a.w, o.w), best: max(a.best, o.best) } : { ...a }
  }
  out.modes = { ...theirs.modes }
  for (const [id, m] of Object.entries(mine.modes)) {
    const o = theirs.modes[id]
    out.modes[id] = o ? { r: max(m.r, o.r), w: max(m.w, o.w) } : { ...m }
  }
  const t = mine.totals
  const u = theirs.totals
  out.totals = { bonks: max(t.bonks, u.bonks), pins: max(t.pins, u.pins), golds: max(t.golds, u.golds), steals: max(t.steals, u.steals), splashed: max(t.splashed, u.splashed), best: max(t.best, u.best) }
  const days = [...new Set([...mine.daily.days, ...theirs.daily.days])].sort().slice(-30)
  const day = mine.daily.day >= theirs.daily.day ? mine.daily.day : theirs.daily.day
  const best = mine.daily.day === theirs.daily.day ? max(mine.daily.best, theirs.daily.best) : day === mine.daily.day ? mine.daily.best : theirs.daily.best
  out.daily = { day, best, days }
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.crates = max(mine.crates, theirs.crates)
  out.seen = mine.seen | theirs.seen
  out.friends = mine.friends | theirs.friends
  out.duels = { ...theirs.duels }
  for (const [id, r] of Object.entries(mine.duels)) {
    const o = theirs.duels[id]
    out.duels[id] = o ? { t: max(r.t, o.t), at: max(r.at, o.at) } : { ...r }
  }
  out.cup = max(mine.cup, theirs.cup)
  out.cupTry = mine.cup === theirs.cup ? max(mine.cupTry, theirs.cupTry) : mine.cup > theirs.cup ? mine.cupTry : theirs.cupTry
  // A round left part-way belongs to the save it was part of: never one already finished elsewhere.
  out.held = mine.held ?? (theirs.rounds >= mine.rounds ? theirs.held : null)
  return out
}
