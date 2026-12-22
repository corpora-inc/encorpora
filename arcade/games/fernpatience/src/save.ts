// The save: cards brought home, games won, the leaf book, today's deals, what
// is worn, and games in progress so they come back next visit. Plain JSON,
// read defensively (a damaged or newer save never breaks the game), merged
// field by field when two devices both saved.

import { FINDS } from "./core/finds.ts"
import { Game, type GameData, type Mood, MOODS } from "./core/game.ts"
import { isVariantId, VARIANTS, type VariantId } from "./core/variants.ts"

export type Counts = Record<VariantId, number>

export type SaveData = {
  v: 1
  /** Cards brought home, ever, won or not. */
  cards: number
  wins: Counts
  played: Counts
  /** Fewest moves to win, by patience (0: never won). */
  best: Counts
  /** How many gentle and kind deals of each patience have been dealt. */
  dealt: { gentle: Counts; kind: Counts }
  /** The leaf book: 0 not found, 1 pressed, 2 pressed in gold. */
  book: number[]
  /** Today's deals won: the last day, the streak, how many ever, and the recent days for the calendar. */
  days: { date: string; streak: number; total: number; list: string[] }
  own: string[]
  gifts: string[]
  chests: number
  seen: number
  back: string
  table: string
  flourish: string
  hat: string
  game: VariantId
  mood: Mood
  resume: GameData | null
  /** Today's deal in progress. */
  today: GameData | null
  /** The deal last left for a new one: undo on the new one's first cards brings it back. */
  aside: GameData | null
}

const counts = (): Counts => Object.fromEntries(VARIANTS.map((v) => [v.id, 0])) as Counts

export const emptySave = (): SaveData => ({
  v: 1,
  cards: 0,
  wins: counts(),
  played: counts(),
  best: counts(),
  dealt: { gentle: counts(), kind: counts() },
  book: FINDS.map(() => 0),
  days: { date: "", streak: 0, total: 0, list: [] },
  own: [],
  gifts: [],
  chests: 0,
  seen: 0,
  back: "fern",
  table: "moss",
  flourish: "leaves",
  hat: "none",
  game: "classic",
  mood: "gentle",
  resume: null,
  today: null,
  aside: null,
})

/** Days kept for the calendar. */
const KEEP_DAYS = 70

const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const strs = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, 64) : [])
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)
const record = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

function readCounts(v: unknown): Counts {
  const from = record(v)
  const out = counts()
  for (const x of VARIANTS) out[x.id] = int(from[x.id], 1e7)
  return out
}

/** A game in progress: replayed once here, so one that cannot be is dropped now. */
function readGame(v: unknown): GameData | null {
  return v === null || v === undefined ? null : (Game.from(v)?.toData() ?? null)
}

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  const d = record(data)
  save.cards = int(d["cards"])
  save.wins = readCounts(d["wins"])
  save.played = readCounts(d["played"])
  save.best = readCounts(d["best"])
  const dealt = record(d["dealt"])
  save.dealt = { gentle: readCounts(dealt["gentle"]), kind: readCounts(dealt["kind"]) }
  const book = d["book"]
  if (Array.isArray(book)) save.book = FINDS.map((_, i) => int(book[i], 2))
  const days = record(d["days"])
  const list = days["list"]
  save.days = {
    date: isDate(days["date"]) ? days["date"] : "",
    streak: int(days["streak"], 99_999),
    total: int(days["total"], 99_999),
    list: Array.isArray(list) ? [...new Set(list.filter(isDate))].sort().slice(-KEEP_DAYS) : [],
  }
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.chests = int(d["chests"])
  save.seen = int(d["seen"], 2 ** 30)
  save.back = str(d["back"], save.back)
  save.table = str(d["table"], save.table)
  save.flourish = str(d["flourish"], save.flourish)
  save.hat = str(d["hat"], save.hat)
  if (isVariantId(d["game"])) save.game = d["game"]
  if (MOODS.includes(d["mood"] as Mood)) save.mood = d["mood"] as Mood
  save.resume = readGame(d["resume"])
  save.today = readGame(d["today"])
  save.aside = readGame(d["aside"])
  return save
}

const most = (a: Counts, b: Counts): Counts => Object.fromEntries(VARIANTS.map((v) => [v.id, Math.max(a[v.id], b[v.id])])) as Counts
const fewest = (a: Counts, b: Counts): Counts => Object.fromEntries(VARIANTS.map((v) => [v.id, a[v.id] === 0 ? b[v.id] : b[v.id] === 0 ? a[v.id] : Math.min(a[v.id], b[v.id])])) as Counts

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const later = mine.days.date >= theirs.days.date ? mine.days : theirs.days
  return {
    ...mine,
    cards: Math.max(mine.cards, theirs.cards),
    wins: most(mine.wins, theirs.wins),
    played: most(mine.played, theirs.played),
    best: fewest(mine.best, theirs.best),
    dealt: { gentle: most(mine.dealt.gentle, theirs.dealt.gentle), kind: most(mine.dealt.kind, theirs.dealt.kind) },
    book: mine.book.map((n, i) => Math.max(n, theirs.book[i] ?? 0)),
    days: {
      date: later.date,
      streak: later.streak,
      total: Math.max(mine.days.total, theirs.days.total),
      list: [...new Set([...mine.days.list, ...theirs.days.list])].sort().slice(-KEEP_DAYS),
    },
    own: [...new Set([...mine.own, ...theirs.own])],
    gifts: [...new Set([...mine.gifts, ...theirs.gifts])],
    chests: Math.max(mine.chests, theirs.chests),
    seen: mine.seen | theirs.seen,
    resume: mine.resume ?? theirs.resume,
    today: mine.today ?? theirs.today,
    aside: mine.aside ?? theirs.aside,
  }
}

export const totalWins = (save: SaveData): number => VARIANTS.reduce((n, v) => n + save.wins[v.id], 0)
export const totalPlayed = (save: SaveData): number => VARIANTS.reduce((n, v) => n + save.played[v.id], 0)
export const findsFound = (save: SaveData): number => save.book.filter((n) => n > 0).length
export const goldFound = (save: SaveData): number => save.book.filter((n) => n > 1).length

/** A local calendar day, as the key of today's deal. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}

export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number]
  return today(new Date(y, m - 1, d - 1))
}

/** Today's deal won: the streak grows if yesterday's was won too. */
export function recordDay(save: SaveData, day: string): boolean {
  if (save.days.date === day || save.days.list.includes(day)) return false
  const streak = save.days.date === dayBefore(day) ? save.days.streak + 1 : 1
  save.days = { date: day, streak, total: save.days.total + 1, list: [...save.days.list, day].sort().slice(-KEEP_DAYS) }
  return true
}

export type Pressed = { readonly id: number; readonly gold: boolean }

/**
 * A game won presses one find into the book: a new one while there are any,
 * then the ones there turn to gold. A wild deal won turns one to gold as well.
 */
export function pressFinds(save: SaveData, mood: Mood, chance: () => number): Pressed[] {
  const out: Pressed[] = []
  const pick = (list: number[]) => list[Math.min(list.length - 1, Math.floor(chance() * list.length))] as number
  const missing = save.book.flatMap((n, i) => (n === 0 ? [i] : []))
  if (missing.length > 0) {
    // The pages fill roughly from the front: a new find is one of the next twelve.
    const id = pick(missing.slice(0, 12))
    save.book[id] = 1
    out.push({ id, gold: false })
  }
  if (missing.length === 0 || mood === "wild") {
    const plain = save.book.flatMap((n, i) => (n === 1 && !out.some((p) => p.id === i) ? [i] : []))
    if (plain.length > 0) {
      const id = pick(plain)
      save.book[id] = 2
      out.push({ id, gold: true })
    }
  }
  return out
}
