// The save: cards brought home, games won, the leaf book, today's deals, what
// is worn, and games in progress so they come back next visit. Plain JSON,
// read defensively (a damaged or newer save never breaks the game), merged
// field by field when two devices both saved.

import { fitSave, keys, type SaveKind, tally } from "../../../parts/save/index.ts"
import { FINDS } from "./core/finds.ts"
import { GUESTS } from "./core/guests.ts"
import { type Climb, foot, ladder, read as readRungs, type Rung, write as writeRungs } from "./core/ladder.ts"
import { Game, type GameData, type Mood, MOODS } from "./core/game.ts"
import { isVariantId, VARIANTS, type VariantId } from "./core/variants.ts"

export type Counts = Record<VariantId, number>

export type Rungs = Record<VariantId, Rung>

export type SaveData = {
  /** 3: more gentle deals, so the rungs moved. 2: a rung in place of how many were dealt; the basket's wins, who has come, and which games are over. */
  v: 3
  /** Cards brought home, ever, won or not. */
  cards: number
  wins: Counts
  played: Counts
  /** Fewest moves to win, by patience (0: never won). */
  best: Counts
  /** Where the child stands among the gentle and the tricky deals of each patience. */
  climb: Record<Climb, Rungs>
  /** Wins in a row of each, and since one was last lost. */
  run: Record<Climb, number>
  /** Wins since a basket was last on offer. */
  since: number
  /** Who has come to see Burr: 0 not yet, 1 has. */
  guests: number[]
  /** The last games to be over, by id; a deal set aside and gone from there, by its id below zero. */
  ended: number[]
  /** The leaf book: 0 not found, 1 pressed, 2 pressed in gold. */
  book: number[]
  /** Today's deals won: the last day, the streak, how many ever, and the recent days for the calendar. */
  days: { date: string; streak: number; total: number; list: string[] }
  own: string[]
  gifts: string[]
  /** What play opened and no card has shown yet, by key. */
  unseen: string[]
  chests: number
  seen: number
  back: string
  table: string
  flourish: string
  hat: string
  /** The patience Play deals most: the one last chosen by hand. */
  game: VariantId
  mood: Mood
  /** Deals of it still to come before Play looks in on another. A loss starts the count again. */
  tour: number
  /** Deals still to come before Play visits each patience again, after a visit that was lost. */
  away: Counts
  /** Deals that waited and had to give way, and nobody has said so yet. */
  swept: number
  resume: GameData | null
  /** Today's deal in progress. */
  today: GameData | null
  /** The deal last left for a new one: undo on the new one's first cards brings it back. */
  aside: GameData | null
  /** Deals in progress that another took the place of (two devices, each with its own): the next to go on when the one in hand is done. */
  waiting: GameData[]
}

/** Deals of the child's own patience between two others that Play deals; and after it was chosen by hand. */
export const TOUR = 2
export const CHOSEN = 5

const rungs = (climb: Climb): Rungs => Object.fromEntries(VARIANTS.map((v) => [v.id, { at: foot(v.id, climb), dealt: "" }])) as Rungs
const counts = (): Counts => Object.fromEntries(VARIANTS.map((v) => [v.id, 0])) as Counts

export const emptySave = (): SaveData => ({
  v: 3,
  cards: 0,
  wins: counts(),
  played: counts(),
  best: counts(),
  climb: { gentle: rungs("gentle"), kind: rungs("kind") },
  run: { gentle: 0, kind: 0 },
  since: 0,
  guests: GUESTS.map(() => 0),
  ended: [],
  book: FINDS.map(() => 0),
  days: { date: "", streak: 0, total: 0, list: [] },
  own: [],
  gifts: [],
  unseen: [],
  chests: 0,
  seen: 0,
  back: "fern",
  table: "moss",
  flourish: "leaves",
  hat: "none",
  game: "classic",
  mood: "gentle",
  tour: TOUR,
  away: counts(),
  swept: 0,
  resume: null,
  today: null,
  aside: null,
  waiting: [],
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

/** Games over that are remembered: far more than two devices could disagree about. */
const KEEP_ENDED = 24

/** Gentle deals there were at version 2. The kind ones came after them, as they do now. */
const GENTLE_2: Counts = { classic: 80, three: 30, cobweb: 40, windfall: 40, burrows: 40, tangle: 20 }

function readClimb(v: unknown, climb: Climb, version: number): Rungs {
  const from = record(v)
  const out = rungs(climb)
  for (const x of VARIANTS) {
    const r = record(from[x.id])
    const size = ladder(x.id).length
    // A rung of version 2: as far up the gentle deals as it was, or the same kind deal.
    const now = foot(x.id, "kind")
    const was = GENTLE_2[x.id]
    const rung = (i: number) => (version > 2 ? i : i < was ? Math.floor((i * now) / was) : i + now - was)
    if (typeof r["at"] === "number") out[x.id] = { at: Math.min(size - 1, rung(int(r["at"], size - 1))), dealt: writeRungs(readRungs(r["dealt"], size).map(rung).filter((i) => i < size)) }
  }
  return out
}

/** The first saves counted the deals of each list, which came in order. */
function climbFromCount(v: unknown, climb: Climb): Rungs {
  const n = readCounts(v)
  const out = rungs(climb)
  for (const x of VARIANTS) {
    const from = foot(x.id, climb)
    const size = (climb === "gentle" ? foot(x.id, "kind") : ladder(x.id).length) - from
    const been = Math.min(size, n[x.id])
    // Not where the count stands, which only ever grew, but where a child who struggled there can win again.
    out[x.id] = { at: from + Math.min(been, Math.floor(size / 4)), dealt: writeRungs(Array.from({ length: been }, (_, i) => from + i)) }
  }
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
  if (d["climb"] === undefined) {
    const dealt = record(d["dealt"])
    save.climb = { gentle: climbFromCount(dealt["gentle"], "gentle"), kind: climbFromCount(dealt["kind"], "kind") }
    // The basket forgot its count at the end of every visit: a child with wins is not made to start again.
    save.since = Math.min(1, totalWins(save))
  } else {
    const climb = record(d["climb"])
    save.climb = { gentle: readClimb(climb["gentle"], "gentle", int(d["v"])), kind: readClimb(climb["kind"], "kind", int(d["v"])) }
    save.since = int(d["since"], 99)
  }
  const run = record(d["run"])
  save.run = { gentle: int(run["gentle"], 999), kind: int(run["kind"], 999) }
  const guests = d["guests"]
  if (Array.isArray(guests)) save.guests = GUESTS.map((_, i) => int(guests[i], 1))
  if (Array.isArray(d["ended"])) save.ended = [...new Set(d["ended"].filter((n): n is number => typeof n === "number" && Number.isSafeInteger(n) && n !== 0))].slice(-KEEP_ENDED)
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
  save.unseen = strs(d["unseen"])
  save.chests = int(d["chests"])
  save.seen = int(d["seen"], 2 ** 30)
  save.back = str(d["back"], save.back)
  save.table = str(d["table"], save.table)
  save.flourish = str(d["flourish"], save.flourish)
  save.hat = str(d["hat"], save.hat)
  if (isVariantId(d["game"])) save.game = d["game"]
  if (MOODS.includes(d["mood"] as Mood)) save.mood = d["mood"] as Mood
  if (typeof d["tour"] === "number") save.tour = int(d["tour"], CHOSEN)
  const away = readCounts(d["away"])
  for (const v of VARIANTS) save.away[v.id] = Math.min(99, away[v.id])
  save.swept = int(d["swept"], 99)
  save.resume = readGame(d["resume"])
  save.today = readGame(d["today"])
  save.aside = readGame(d["aside"])
  if (Array.isArray(d["waiting"])) for (const g of d["waiting"].slice(0, KEEP_WAITING)) wait(save, readGame(g))
  return save
}

const most = (a: Counts, b: Counts): Counts => Object.fromEntries(VARIANTS.map((v) => [v.id, Math.max(a[v.id], b[v.id])])) as Counts
const fewest = (a: Counts, b: Counts): Counts => Object.fromEntries(VARIANTS.map((v) => [v.id, a[v.id] === 0 ? b[v.id] : b[v.id] === 0 ? a[v.id] : Math.min(a[v.id], b[v.id])])) as Counts

/** What a child picks: kept as this device has it, unless nothing was picked here. */
export const CHOICES = ["back", "table", "flourish", "hat", "game", "mood"] as const
export type Choice = (typeof CHOICES)[number]

/** A game is over: remembered, so no older save brings it back. */
export function markOver(save: SaveData, id: number): void {
  if (id !== 0) save.ended = [...save.ended.filter((n) => n !== id), id].slice(-KEEP_ENDED)
}

const KEEP_WAITING = 12
/** Text of moves kept in all for deals that wait: the whole save has to fit the host's 32 KB. */
const WAITING_TEXT = 8000

/** A deal in progress waits its turn, once. One with no move made has nothing to lose. False where it is too long to wait here. */
export function wait(save: Pick<SaveData, "waiting" | "ended" | "swept">, g: GameData | null): boolean {
  if (!g || g.p === "" || (g.i && (save.ended.includes(g.i) || save.waiting.some((w) => w.i === g.i)))) return true
  if (g.p.length > WAITING_TEXT) return false
  // With no room for all, the one that has waited longest gives way, never the one just left; and Burr will say so.
  const queue = [...save.waiting, g]
  while (queue.length > KEEP_WAITING || queue.reduce((n, w) => n + w.p.length, 0) > WAITING_TEXT) {
    queue.shift()
    save.swept++
  }
  save.waiting = queue
  return true
}

/** Both devices' rungs dealt; the child stands where the one that has dealt more says. */
function mergeRungs(a: Rungs, b: Rungs): Rungs {
  return Object.fromEntries(
    VARIANTS.map((v) => {
      const [far, near] = a[v.id].dealt.length >= b[v.id].dealt.length ? [a[v.id], b[v.id]] : [b[v.id], a[v.id]]
      const been = readRungs(far.dealt, 36 * 36)
      return [v.id, { at: far.at, dealt: writeRungs([...readRungs(near.dealt, 36 * 36).filter((i) => !been.includes(i)), ...been]) }]
    }),
  ) as Rungs
}

/**
 * Two saves of one child (another device saved first, or this one was played
 * before its save came): the better of each. `chose` names the choices made
 * here; the rest are theirs. A game in progress is never lost: where both have
 * one, the other waits its turn, and a deal set aside stays where it was.
 */
export function mergeSaves(mine: SaveData, theirs: SaveData, chose: ReadonlySet<Choice> = new Set(CHOICES)): SaveData {
  const later = mine.days.date >= theirs.days.date ? mine.days : theirs.days
  const ended = [...new Set([...theirs.ended, ...mine.ended])].slice(-KEEP_ENDED)
  const alive = (g: GameData | null, way = 1) => (g && !(g.i && ended.includes(way * g.i)) ? g : null)
  const pick = <K extends Choice>(k: K): SaveData[K] => (chose.has(k) ? mine[k] : theirs[k])
  const there = alive(theirs.resume)
  const here = alive(mine.resume)
  const untouched = here !== null && here.p === ""
  const one = here !== null && there !== null && here.i !== undefined && here.i === there.i
  const both = here !== null && there !== null && !one
  // One game kept twice: the later one, by how often it was taken back, then by its moves.
  const further = one && (there.u > here.u || (there.u === here.u && there.p.length > here.p.length)) ? there : here
  const resume = both && untouched ? there : (further ?? there)
  const queue: Pick<SaveData, "waiting" | "ended" | "swept"> = { waiting: [], ended, swept: Math.max(mine.swept, theirs.swept) }
  for (const g of [...mine.waiting, ...theirs.waiting, both && !untouched ? there : null]) if (g && !(g.i && g.i === resume?.i)) wait(queue, g)
  return {
    v: 3,
    cards: Math.max(mine.cards, theirs.cards),
    wins: most(mine.wins, theirs.wins),
    played: most(mine.played, theirs.played),
    best: fewest(mine.best, theirs.best),
    climb: { gentle: mergeRungs(mine.climb.gentle, theirs.climb.gentle), kind: mergeRungs(mine.climb.kind, theirs.climb.kind) },
    run: { gentle: Math.max(mine.run.gentle, theirs.run.gentle), kind: Math.max(mine.run.kind, theirs.run.kind) },
    since: Math.max(mine.since, theirs.since),
    guests: mine.guests.map((n, i) => Math.max(n, theirs.guests[i] ?? 0)),
    ended,
    book: mine.book.map((n, i) => Math.max(n, theirs.book[i] ?? 0)),
    days: {
      date: later.date,
      streak: later.streak,
      total: Math.max(mine.days.total, theirs.days.total),
      list: [...new Set([...mine.days.list, ...theirs.days.list])].sort().slice(-KEEP_DAYS),
    },
    own: [...new Set([...mine.own, ...theirs.own])],
    gifts: [...new Set([...mine.gifts, ...theirs.gifts])],
    // What was opened here; the other device has shown its own, or will.
    unseen: mine.unseen,
    chests: Math.max(mine.chests, theirs.chests),
    seen: mine.seen | theirs.seen,
    back: pick("back"),
    table: pick("table"),
    flourish: pick("flourish"),
    hat: pick("hat"),
    game: pick("game"),
    mood: pick("mood"),
    tour: Math.max(mine.tour, theirs.tour),
    away: most(mine.away, theirs.away),
    swept: queue.swept,
    resume,
    today: alive(mine.today) ?? alive(theirs.today),
    aside: alive(mine.aside, -1) ?? alive(theirs.aside, -1),
    waiting: queue.waiting,
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The same, with the last save both had in hand: whatever one of them has not
 * touched since follows the other, so a losing run, a basket spent and a deal
 * finished stay so. Only what both have changed is settled as above.
 */
export function joinSaves(base: SaveData, mine: SaveData, theirs: SaveData, chose: ReadonlySet<Choice> = new Set()): SaveData {
  const out = mergeSaves(mine, theirs)
  const settle = <K extends keyof SaveData>(k: K) => {
    if (chose.has(k as Choice)) out[k] = mine[k]
    else if (same(mine[k], base[k])) out[k] = theirs[k]
    else if (same(theirs[k], base[k])) out[k] = mine[k]
  }
  const { join: grown } = tally()
  const { join: listed } = keys()
  const count = (a: number, b: number, c: number) => grown?.(a, b, c) ?? Math.max(b, c)
  const list = (a: string[], b: string[], c: string[]) => listed?.(a, b, c) ?? [...new Set([...b, ...c])]
  out.run = { gentle: count(base.run.gentle, mine.run.gentle, theirs.run.gentle), kind: count(base.run.kind, mine.run.kind, theirs.run.kind) }
  out.since = count(base.since, mine.since, theirs.since)
  out.unseen = list(base.unseen, mine.unseen, theirs.unseen)
  const { waiting, resume, swept } = out
  const both = !same(mine.resume, base.resume) && !same(theirs.resume, base.resume) && !same(mine.resume, theirs.resume)
  for (const k of Object.keys(out) as (keyof SaveData)[]) if (k !== "v") settle(k)
  // Two deals in hand: one of them waits.
  if (both) Object.assign(out, { waiting, resume, swept })
  return out
}

/** What the host is given: with several endless games in it, the ones least missed are left out, so the rest is always kept. */
export const fitted = (save: SaveData): SaveData =>
  fitSave(save, (s) => {
    // First the deal the child gave up: only an undo would have brought it back.
    if (s.aside) s.aside = null
    else if (s.waiting.length > 0) {
      s.waiting.shift()
      s.swept++
    } else return false
    return true
  })

/** The save as the shared part sees it: what the tests hold it to (`saveFaults`). */
export const SAVE: SaveKind<SaveData> = { empty: emptySave, read: readSave, merge: (mine, theirs) => mergeSaves(mine, theirs), join: (base, mine, theirs) => joinSaves(base, mine, theirs) }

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
