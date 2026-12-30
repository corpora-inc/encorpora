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
  | { mode: "up"; seed: number; bend: number; game: MatchData }

/** The save's shape. 2 added `since`; 3 `been`, `trail`, `unshown` and `up.lost`. An older one reads with them at nothing, but for the ponds its flowers and last game show it has been on. */
export const SAVE_VERSION = 3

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
  /** `lost`: times in a row the first bend not yet passed was lost, so it may ease. */
  up: { best: number; runs: number; lost: number }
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
  /** Ponds played on at least once. */
  been: string[]
  /** The last games against rivals, the latest first: "pond:rival:w", or l or d, and f after it when that rival had not been beaten yet. */
  trail: string[]
  /** What has opened or been won and no card has shown yet, the oldest first: "pond:dash", "rival:nibble", "look:frogs:lemon", "feat:double". */
  unshown: string[]
  /** Games lost in a row to each rival, so it may ease a little. */
  ease: Record<string, number>
  resume: Resume | null
  /** Other games left part way, the latest first. */
  parked: Resume[]
  /** The last few games finished, by their numbers: another device's older save does not bring one back. */
  ended: number[]
}

/** How many games left part way are kept beside the latest. */
export const PARKED = 6

/** One place for each: a rival on a pond, and one river run. */
export const resumeKey = (r: Resume): string => (r.mode === "up" ? "up" : `${r.kind}:${r.bot}`)

/** How many finished games are remembered. */
const ENDED = 24
/** How many games back the way is remembered. */
export const TRAIL = 12
/** The most that waits to be shown: more than there is to find in a week. */
const UNSHOWN = 48

/** A game is over: remember it. */
export function markEnded(save: SaveData, id: number): void {
  if (id > 0) save.ended = [id, ...save.ended.filter((x) => x !== id)].slice(0, ENDED)
}

/** Nothing is lost if this one is let go: no move was made. */
const untouched = (r: Resume) => r.game.m.length === 0 && (r.mode === "match" || r.bend === 1)

/** Keep this game as the latest; one of another rival, or the river, steps aside. */
export function park(save: SaveData, r: Resume): void {
  const key = resumeKey(r)
  const old = save.resume && !untouched(save.resume) ? [save.resume] : []
  save.parked = [...old, ...save.parked].filter((x) => resumeKey(x) !== key).slice(0, PARKED)
  save.resume = r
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
  up: { best: 0, runs: 0, lost: 0 },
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
  been: [],
  trail: [],
  unshown: [],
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

/** One game of the trail. */
export type Step = { readonly kind: KindId; readonly bot: BotId; readonly how: "w" | "l" | "d"; /** The rival had not been beaten before it. */ readonly first: boolean }

export function readStep(text: string): Step | null {
  const [k, b, end] = text.split(":")
  const kind = kindId(k)
  const bot = botId(b)
  const how = end?.[0]
  return kind && bot && (how === "w" || how === "l" || how === "d") ? { kind, bot, how, first: end?.[1] === "f" } : null
}

/** A game against a rival is over: the pond has been played on, and the trail has it. */
export function markStep(save: SaveData, s: Step): void {
  if (!save.been.includes(s.kind)) save.been = [...save.been, s.kind]
  save.trail = [`${s.kind}:${s.bot}:${s.how}${s.first ? "f" : ""}`, ...save.trail].slice(0, TRAIL)
}

/** Wait for a card, each once. */
export function tell(save: SaveData, keys: readonly string[]): void {
  save.unshown = [...save.unshown, ...keys.filter((k) => !save.unshown.includes(k))].slice(-UNSHOWN)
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
    return bend > 0 ? { mode: "up", seed: int(r["seed"], 0xffffffff), bend, game: game as unknown as MatchData } : null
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
  if (up) save.up = { best: int(up["best"], 9999), runs: int(up["runs"]), lost: int(up["lost"], 99) }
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
  if (Array.isArray(d["been"])) save.been = strs(d["been"]).filter((k) => kindId(k))
  else save.been = [...new Set([...Object.keys(save.fl).map((k) => k.split(":")[0] as string), ...(save.last ? [save.last.kind] : [])])]
  if (Array.isArray(d["trail"])) save.trail = (d["trail"] as unknown[]).filter((x): x is string => typeof x === "string" && readStep(x) !== null).slice(0, TRAIL)
  save.unshown = strs(d["unshown"]).slice(0, UNSHOWN)
  for (const [key, value] of Object.entries(record(d["ease"]) ?? {})) if (botId(key)) save.ease[key] = int(value, 9)
  save.resume = readResume(d["resume"])
  if (Array.isArray(d["ended"])) save.ended = d["ended"].filter((x): x is number => Number.isSafeInteger(x) && (x as number) > 0).slice(0, ENDED)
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
  const further = mine.up.best === theirs.up.best ? Math.max(mine.up.lost, theirs.up.lost) : (mine.up.best > theirs.up.best ? mine : theirs).up.lost
  out.up = { best: Math.max(mine.up.best, theirs.up.best), runs: Math.max(mine.up.runs, theirs.up.runs), lost: further }
  out.feats = union(mine.feats, theirs.feats)
  out.own = union(mine.own, theirs.own)
  out.gifts = union(mine.gifts, theirs.gifts)
  out.buds = Math.max(mine.buds, theirs.buds)
  out.since = Math.max(mine.since, theirs.since)
  out.seen = mine.seen | theirs.seen
  out.last = mine.last ?? theirs.last
  out.been = union(mine.been, theirs.been)
  out.trail = mine.trail.length > 0 ? mine.trail : theirs.trail
  out.unshown = union(mine.unshown, theirs.unshown).slice(-UNSHOWN)
  out.ended = union(mine.ended, theirs.ended).sort((a, b) => b - a).slice(0, ENDED)
  // A game finished on either device is finished.
  const going = (x: Resume | null): x is Resume => x !== null && !out.ended.includes(x.game.i ?? 0)
  const left = [mine.resume, theirs.resume, ...mine.parked, ...theirs.parked].filter(going)
  out.resume = (going(mine.resume) ? mine.resume : left[0]) ?? null
  out.parked = distinct(out.resume, [...mine.parked, theirs.resume, ...theirs.parked].filter(going))
  return out
}

/** These say one thing together: which games are under way, and which are over. */
const GOING = ["resume", "parked", "ended"] as const

/**
 * The child's two saves, and the last one both had (the empty one, before a
 * first load). What only one of them has changed since is as that one has it;
 * what both have is merged. So a look, a switch or a losing run is never lost
 * to a default nobody chose.
 */
export function joinSaves(base: SaveData, mine: SaveData, theirs: SaveData): SaveData {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const out = mergeSaves(mine, theirs)
  const settle = (keys: readonly (keyof SaveData)[]) => {
    const still = (s: SaveData) => keys.every((k) => same(s[k], base[k]))
    const from = still(mine) ? theirs : still(theirs) ? mine : null
    if (from) for (const k of keys) Object.assign(out, { [k]: from[k] })
  }
  for (const k of Object.keys(out) as (keyof SaveData)[]) if (k !== "v" && !(GOING as readonly string[]).includes(k)) settle([k])
  settle(GOING)
  return JSON.parse(JSON.stringify(out)) as SaveData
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
