// The save: flowers won from each rival on each pond, puzzles solved, the
// daily one, the furthest bend, feats, looks, and a game in progress so it
// comes back next visit. Plain JSON, read defensively (a damaged or newer
// save never breaks the game), merged field by field when two devices saved.

import { BOTS, type BotId } from "./core/bots.ts"
import { FEATS } from "./core/feats.ts"
import { KINDS, type KindId } from "./core/kinds.ts"
import type { MatchData } from "./core/match.ts"

export type Resume =
  | { mode: "match"; kind: KindId; bot: BotId; game: MatchData }
  | { mode: "up"; seed: number; bend: number; revived: boolean; game: MatchData }

/** The save's shape. 2 added `since`; one written as 1 reads with it at nothing. */
export const SAVE_VERSION = 2

export type SaveData = {
  v: typeof SAVE_VERSION
  /** Flowers by "pond:rival": bit 1 a win, bit 2 with frogs to spare, bit 4 with no hint or take-back. */
  fl: Record<string, number>
  wins: number
  games: number
  /** Wins with no hint and no take-back. */
  clean: number
  /** Puzzles of the book solved, by place. */
  puz: number[]
  /** The daily puzzle: the last day solved (YYYY-MM-DD), the streak, days solved ever. */
  daily: { date: string; streak: number; days: number }
  up: { best: number; runs: number }
  feats: string[]
  own: string[]
  gifts: string[]
  buds: number
  /** Games since the last lotus bud, in thirds: a puzzle is one, a game is three. */
  since: number
  seen: number
  frogs: string
  ponds: string
  crowns: string
  /** Hops must be taken; pads where a frog would be hopped glow. */
  must: boolean
  look: boolean
  /** The pond and rival played last. */
  last: { kind: KindId; bot: BotId } | null
  /** Games lost in a row to each rival, so it may ease a little. */
  ease: Record<string, number>
  resume: Resume | null
  /** Other games left part way, the latest first. */
  parked: Resume[]
  /** The last few games finished, by their place and first moves: another device's older save does not bring one back. */
  ended: string[]
}

/** How many games left part way are kept beside the latest. */
export const PARKED = 6

/** One place for each: a rival on a pond, and one river run. */
export const resumeKey = (r: Resume): string => (r.mode === "up" ? "up" : `${r.kind}:${r.bot}`)

const OPENING_MOVES = 8
/** Which game this is: its place and its first moves. Nothing while it is too young to tell. */
export const gameMark = (key: string, moves: readonly (readonly number[])[]): string | null => (moves.length < OPENING_MOVES ? null : `${key} ${moves.slice(0, OPENING_MOVES).map((m) => m.join(".")).join(" ")}`)

/** A game is over: remember it. */
export function markEnded(save: SaveData, key: string, moves: readonly (readonly number[])[]): void {
  const mark = gameMark(key, moves)
  if (mark) save.ended = [mark, ...save.ended.filter((x) => x !== mark)].slice(0, 12)
}

/** Nothing is lost if this one is let go: no move was made. */
const untouched = (r: Resume) => r.game.m.length === 0 && (r.mode === "match" || r.bend === 1)

/** Keep this game as the latest; one of another rival, or the river, steps aside. */
export function park(save: SaveData, r: Resume): void {
  const key = resumeKey(r)
  const old = save.resume && !untouched(save.resume) ? [save.resume] : []
  save.parked = [...old, ...save.parked].filter((x) => resumeKey(x) !== key).slice(0, PARKED)
  save.resume = r
  // Being played now, so not over: one that happens to begin as a finished one did.
  const mark = gameMark(key, r.game.m)
  if (mark) save.ended = save.ended.filter((x) => x !== mark)
}

/** This game is over: forget it, and the one left before it is the latest again. */
export function unpark(save: SaveData, key: string): void {
  save.parked = save.parked.filter((x) => resumeKey(x) !== key)
  if (!save.resume || resumeKey(save.resume) === key) save.resume = save.parked.shift() ?? null
}

/** The game left part way there, if there is one. */
export const leftAt = (save: SaveData, key: string): Resume | null => [save.resume, ...save.parked].find((r) => r !== null && resumeKey(r) === key && !untouched(r)) ?? null

export const emptySave = (): SaveData => ({
  v: SAVE_VERSION,
  fl: {},
  wins: 0,
  games: 0,
  clean: 0,
  puz: [],
  daily: { date: "", streak: 0, days: 0 },
  up: { best: 0, runs: 0 },
  feats: [],
  own: [],
  gifts: [],
  buds: 0,
  since: 0,
  seen: 0,
  frogs: "leaf",
  ponds: "morning",
  crowns: "gold",
  must: true,
  look: true,
  last: null,
  ease: {},
  resume: null,
  parked: [],
  ended: [],
})

/** How many puzzles the book holds. */
export const BOOK_SIZE = 64

type Loose = Record<string, unknown>
const record = (v: unknown): Loose | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Loose) : null)
const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const strs = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, 64) : [])
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "")
const kindId = (v: unknown): KindId | null => KINDS.find((k) => k.id === v)?.id ?? null
const botId = (v: unknown): BotId | null => BOTS.find((b) => b.id === v)?.id ?? null

/** Games part way with one to a place, and none in the place of the latest. */
function distinct(latest: Resume | null, list: readonly (Resume | null)[]): Resume[] {
  const taken = new Set(latest ? [resumeKey(latest)] : [])
  const out: Resume[] = []
  for (const r of list) {
    if (!r || taken.has(resumeKey(r))) continue
    taken.add(resumeKey(r))
    out.push(r)
  }
  return out.slice(0, PARKED)
}

function readResume(v: unknown): Resume | null {
  const r = record(v)
  const game = record(r?.["game"])
  if (!r || !game || !Array.isArray(game["m"])) return null
  if (r["mode"] === "match") {
    const kind = kindId(r["kind"])
    const bot = botId(r["bot"])
    return kind && bot ? { mode: "match", kind, bot, game: game as unknown as MatchData } : null
  }
  if (r["mode"] === "up") {
    const bend = int(r["bend"], 9999)
    return bend > 0 ? { mode: "up", seed: int(r["seed"], 0xffffffff), bend, revived: r["revived"] === true, game: game as unknown as MatchData } : null
  }
  return null
}

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  const d = record(data)
  if (!d) return save
  for (const [key, value] of Object.entries(record(d["fl"]) ?? {})) {
    const [kind, bot] = key.split(":")
    if (kindId(kind) && botId(bot)) save.fl[key] = int(value, 7)
  }
  save.wins = int(d["wins"])
  save.games = int(d["games"])
  save.clean = int(d["clean"])
  if (Array.isArray(d["puz"])) save.puz = [...new Set((d["puz"] as unknown[]).filter((x): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0 && x < BOOK_SIZE))].sort((a, b) => a - b)
  const daily = record(d["daily"])
  if (daily) save.daily = { date: date(daily["date"]), streak: int(daily["streak"], 9999), days: int(daily["days"], 99999) }
  const up = record(d["up"])
  if (up) save.up = { best: int(up["best"], 9999), runs: int(up["runs"]) }
  save.feats = strs(d["feats"]).filter((f) => FEATS.some((x) => x.id === f))
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.buds = int(d["buds"])
  save.since = int(d["since"], 99)
  save.seen = int(d["seen"], 2 ** 30)
  save.frogs = str(d["frogs"], save.frogs)
  save.ponds = str(d["ponds"], save.ponds)
  save.crowns = str(d["crowns"], save.crowns)
  save.must = d["must"] !== false
  save.look = d["look"] !== false
  const last = record(d["last"])
  const kind = kindId(last?.["kind"])
  const bot = botId(last?.["bot"])
  if (kind && bot) save.last = { kind, bot }
  for (const [key, value] of Object.entries(record(d["ease"]) ?? {})) if (botId(key)) save.ease[key] = int(value, 9)
  save.resume = readResume(d["resume"])
  if (Array.isArray(d["ended"])) save.ended = d["ended"].filter((x): x is string => typeof x === "string" && x.length < 200).slice(0, 12)
  if (Array.isArray(d["parked"])) save.parked = distinct(save.resume, d["parked"].map(readResume))
  return save
}

const union = <T>(a: readonly T[], b: readonly T[]): T[] => [...new Set([...a, ...b])]

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine, fl: { ...theirs.fl } }
  for (const [key, bits] of Object.entries(mine.fl)) out.fl[key] = (out.fl[key] ?? 0) | bits
  out.wins = Math.max(mine.wins, theirs.wins)
  out.games = Math.max(mine.games, theirs.games)
  out.clean = Math.max(mine.clean, theirs.clean)
  out.puz = union(mine.puz, theirs.puz).sort((a, b) => a - b)
  const later = mine.daily.date >= theirs.daily.date ? mine.daily : theirs.daily
  out.daily = { ...later, days: Math.max(mine.daily.days, theirs.daily.days) }
  out.up = { best: Math.max(mine.up.best, theirs.up.best), runs: Math.max(mine.up.runs, theirs.up.runs) }
  out.feats = union(mine.feats, theirs.feats)
  out.own = union(mine.own, theirs.own)
  out.gifts = union(mine.gifts, theirs.gifts)
  out.buds = Math.max(mine.buds, theirs.buds)
  out.since = Math.max(mine.since, theirs.since)
  out.seen = mine.seen | theirs.seen
  out.last = mine.last ?? theirs.last
  out.ended = union(mine.ended, theirs.ended).slice(0, 12)
  // A game finished on either device is finished.
  const going = (x: Resume | null): x is Resume => x !== null && !out.ended.includes(gameMark(resumeKey(x), x.game.m) ?? "")
  const left = [mine.resume, theirs.resume, ...mine.parked, ...theirs.parked].filter(going)
  out.resume = (going(mine.resume) ? mine.resume : left[0]) ?? null
  out.parked = distinct(out.resume, [...mine.parked, theirs.resume, ...theirs.parked].filter(going))
  return out
}

/** Before the first load answers nothing has been chosen: take the looks and switches of the save. */
export function adopt(blank: SaveData, theirs: SaveData): SaveData {
  const out = mergeSaves(blank, theirs)
  out.frogs = theirs.frogs
  out.ponds = theirs.ponds
  out.crowns = theirs.crowns
  out.must = theirs.must
  out.look = theirs.look
  out.ease = { ...theirs.ease }
  return out
}

export const flowerKey = (kind: KindId, bot: BotId) => `${kind}:${bot}`
const bitCount = (v: number) => (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1)
export const flowersOf = (save: SaveData, kind: KindId, bot: BotId): number => save.fl[flowerKey(kind, bot)] ?? 0
export const flowers = (save: SaveData): number => Object.values(save.fl).reduce((n, bits) => n + bitCount(bits), 0)
export const ALL_FLOWERS = KINDS.length * BOTS.length * 3
export const beaten = (save: SaveData, bot: BotId): boolean => KINDS.some((k) => (flowersOf(save, k.id, bot) & 1) !== 0)
export const kindOpen = (save: SaveData, kind: KindId): boolean => {
  const k = KINDS.find((x) => x.id === kind)
  return k !== undefined && (save.wins >= k.opens || save.games >= k.or)
}

/** A local calendar day, as the daily puzzle's key. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}

export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number]
  return today(new Date(y, m - 1, d - 1))
}

/** The daily puzzle solved: the streak grows if yesterday's was too. */
export function recordDaily(save: SaveData, day: string): boolean {
  if (save.daily.date === day) return false
  const streak = save.daily.date === dayBefore(day) ? save.daily.streak + 1 : 1
  save.daily = { date: day, streak, days: save.daily.days + 1 }
  return true
}
