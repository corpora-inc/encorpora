// The save: blossoms won from each animal, twists won, jars, puzzles, the
// harvest run, the day's puzzle, what is worn, and a game in progress so it
// comes back next visit. Plain JSON, read defensively (a damaged or newer
// save never breaks the game), merged field by field when two devices both saved.

import { ANIMALS, type AnimalId, animalOf } from "./core/animals.ts"
import { Position, type Side } from "./core/board.ts"
import { JARS } from "./core/jars.ts"
import { PACK } from "./core/puzzles.ts"
import { type Boards, rulesFor, TWISTS, type TwistId, twistOf } from "./core/twists.ts"

/** Blossoms an animal gives: a win; a win when it started; a win with no help. */
export const WON = 1
export const WON_SECOND = 2
export const WON_ALONE = 4

export type Tally = { b: number; w: number; l: number; s: number; /** Lost in a row, for `ease`. */ r: number }

/** A game in progress: everything needed to play it again to where it was. */
export type Resume = {
  mode: "game" | "run"
  who: AnimalId
  twist: TwistId
  seed: number
  /** The child's side: 0 starts. */
  side: Side
  moves: number[]
  helped: boolean
  revived: boolean
  /** The losing drop was taken back, once. Absent from older saves. */
  taken?: boolean
  /** Taken back just now: the animal's next answer is its gentlest. */
  kind?: boolean
  /** Losses in a row the animal had eased for when the game began. Absent from older saves. */
  ease?: number
  /** Hints spent, and drops since the last. Absent when there were none. */
  hints?: { used: number; since: number }
  /** Played for the blossom that takes no help. */
  bare?: boolean
  /** The trellises of its day (see `rulesFor`), where that matters. */
  boards?: Boards
}

export type StartChoice = "you" | "turns" | "them"

export type SaveData = {
  v: 1
  animals: Record<AnimalId, Tally>
  /** For each twist, the animals beaten in it, a bit each. */
  twists: Record<TwistId, number>
  /** The same, with no help: a gold ribbon each. Absent from older saves. */
  alone: Record<TwistId, number>
  jars: number[]
  /** The pack: "1" solved. */
  solved: string
  /** Puzzles solved past the pack. */
  more: number
  daily: { date: string; streak: number; days: number }
  /** The harvest run: how far this one has come, its seed, the best, how many played. */
  run: { at: number; seed: number; best: number; runs: number; /** Its last game was lost: it is over, though its card may still be up. */ lost?: boolean }
  lanterns: number
  games: number
  own: string[]
  gifts: string[]
  baskets: number
  /** Games and puzzles finished since the last basket was offered. Absent from older saves. */
  since: number
  /** How the last dozen things ended, the newest last: w a win, l a loss, s shared, p a puzzle solved, q a puzzle Play led to that was left. Play leads by it. Absent from older saves. */
  form: string
  /** Puzzles Play led to that were left: how many, which ones lately, and the day whose puzzle was. Absent from older saves. */
  left: { n: number; puzzles: number[]; day: string }
  /** Ways to play given before their time, on a day that had brought nothing new. */
  early: number
  /** Visits in which something was finished. */
  visits: number
  /** Visits in a row, this one too, that have brought nothing new. */
  quiet: number
  seen: number
  ladybirds: boolean
  start: StartChoice
  fruit: string
  trellis: string
  orchard: string
  resume: Resume | null
  /** A harvest game in progress, put by while another is played. Absent from older saves. */
  held: Resume | null
}

const fromAnimals = <T>(make: () => T) => Object.fromEntries(ANIMALS.map((a) => [a.id, make()])) as Record<AnimalId, T>
const fromTwists = () => Object.fromEntries(TWISTS.map((t) => [t.id, 0])) as Record<TwistId, number>

export const emptySave = (): SaveData => ({
  v: 1,
  animals: fromAnimals(() => ({ b: 0, w: 0, l: 0, s: 0, r: 0 })),
  twists: fromTwists(),
  alone: fromTwists(),
  jars: JARS.map(() => 0),
  solved: "0".repeat(PACK.length),
  more: 0,
  daily: { date: "", streak: 0, days: 0 },
  run: { at: 0, seed: 0, best: 0, runs: 0 },
  lanterns: 0,
  games: 0,
  own: [],
  gifts: [],
  baskets: 0,
  since: 0,
  form: "",
  left: { n: 0, puzzles: [], day: "" },
  early: 0,
  visits: 0,
  quiet: 0,
  seen: 0,
  ladybirds: true,
  start: "turns",
  fruit: "plum",
  trellis: "oak",
  orchard: "morning",
  resume: null,
  held: null,
})

/** How many of the puzzles left lately are remembered, so that others come first. */
export const LEFT = 12
/** How many endings `form` holds. */
export const FORM = 12
export const ended = (save: SaveData, how: "w" | "l" | "s" | "p" | "q"): void => {
  save.form = (save.form + how).slice(-FORM)
}

type Loose = Record<string, unknown>
const obj = (v: unknown): Loose => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Loose) : {})
const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const strs = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, 64) : [])
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "")

function readResume(v: unknown): Resume | null {
  const r = obj(v)
  const mode = r["mode"]
  const who = typeof r["who"] === "string" ? animalOf(r["who"]) : null
  const twist = typeof r["twist"] === "string" ? twistOf(r["twist"]) : null
  const moves = r["moves"]
  if ((mode !== "game" && mode !== "run") || !who || !twist || !Array.isArray(moves) || moves.length > 200) return null
  const seed = int(r["seed"], 0x7fffffff)
  const ease = int(r["ease"], 299)
  const hints = obj(r["hints"])
  const used = int(hints["used"], 99)
  if (!moves.every((m): m is number => Number.isInteger(m))) return null
  const boards: Boards = r["boards"] === 2 ? 2 : 1
  const p = Position.replay(rulesFor(twist.id, seed, boards), moves)
  if (!p || p.result !== -1) return null
  return { mode, who: who.id, twist: twist.id, seed, side: r["side"] === 1 ? 1 : 0, moves, helped: r["helped"] === true, revived: r["revived"] === true, ...(r["taken"] === true ? { taken: true } : {}), ...(r["taken"] === true && r["kind"] === true ? { kind: true } : {}), ...(ease > 0 ? { ease } : {}), ...(used > 0 ? { hints: { used, since: int(hints["since"], 99) } } : {}), ...(r["bare"] === true ? { bare: true } : {}), ...(twist.id === "wide" || twist.id === "mix" ? { boards } : {}) }
}

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  const d = obj(data)
  const animals = obj(d["animals"])
  for (const a of ANIMALS) {
    const t = obj(animals[a.id])
    save.animals[a.id] = { b: int(t["b"], 7), w: int(t["w"]), l: int(t["l"]), s: int(t["s"]), r: int(t["r"], 99) }
  }
  const twists = obj(d["twists"])
  for (const t of TWISTS) save.twists[t.id] = int(twists[t.id], (1 << ANIMALS.length) - 1)
  const alone = obj(d["alone"])
  // No gold one without the ribbon itself.
  for (const t of TWISTS) save.alone[t.id] = int(alone[t.id], (1 << ANIMALS.length) - 1) & save.twists[t.id]
  const jars = d["jars"]
  if (Array.isArray(jars)) save.jars = JARS.map((_, i) => int(jars[i], 1e6))
  const solved = d["solved"]
  if (typeof solved === "string") save.solved = PACK.map((_, i) => (solved[i] === "1" ? "1" : "0")).join("")
  save.more = int(d["more"], 1e6)
  const daily = obj(d["daily"])
  save.daily = { date: date(daily["date"]), streak: int(daily["streak"], 9999), days: int(daily["days"], 99999) }
  const run = obj(d["run"])
  save.run = { at: int(run["at"], 9999), seed: int(run["seed"], 0x7fffffff), best: int(run["best"], 9999), runs: int(run["runs"]), ...(run["lost"] === true ? { lost: true } : {}) }
  save.lanterns = int(d["lanterns"], 9999)
  save.games = int(d["games"])
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.baskets = int(d["baskets"])
  save.since = int(d["since"], 99)
  save.form = typeof d["form"] === "string" && /^[wlspq]*$/.test(d["form"]) ? d["form"].slice(-FORM) : ""
  const left = obj(d["left"])
  const puzzles = left["puzzles"]
  save.left = { n: int(left["n"], 1e6), puzzles: Array.isArray(puzzles) ? puzzles.map((x) => int(x, 1e7)).slice(-LEFT) : [], day: date(left["day"]) }
  save.early = int(d["early"], TWISTS.length)
  save.quiet = int(d["quiet"], 1e6)
  save.visits = int(d["visits"], 1e6)
  save.seen = int(d["seen"], 2 ** 30)
  save.ladybirds = d["ladybirds"] !== false
  save.start = d["start"] === "you" || d["start"] === "them" ? d["start"] : "turns"
  save.fruit = str(d["fruit"], save.fruit)
  save.trellis = str(d["trellis"], save.trellis)
  save.orchard = str(d["orchard"], save.orchard)
  save.resume = readResume(d["resume"])
  const held = readResume(d["held"])
  save.held = held?.mode === "run" ? held : null
  return save
}

const played = (t: Tally) => t.w + t.l + t.s

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine }
  out.animals = fromAnimals(() => ({ b: 0, w: 0, l: 0, s: 0, r: 0 }))
  for (const { id } of ANIMALS) {
    const a = mine.animals[id]
    const b = theirs.animals[id]
    out.animals[id] = { b: a.b | b.b, w: Math.max(a.w, b.w), l: Math.max(a.l, b.l), s: Math.max(a.s, b.s), r: played(a) >= played(b) ? a.r : b.r }
  }
  out.twists = fromTwists()
  for (const { id } of TWISTS) out.twists[id] = mine.twists[id] | theirs.twists[id]
  out.alone = fromTwists()
  for (const { id } of TWISTS) out.alone[id] = mine.alone[id] | theirs.alone[id]
  out.jars = mine.jars.map((n, i) => Math.max(n, theirs.jars[i] ?? 0))
  out.solved = [...mine.solved].map((x, i) => (x === "1" || theirs.solved[i] === "1" ? "1" : "0")).join("")
  out.more = Math.max(mine.more, theirs.more)
  const days = Math.max(mine.daily.days, theirs.daily.days)
  out.daily = mine.daily.date >= theirs.daily.date ? { ...mine.daily, days } : { ...theirs.daily, days }
  // A run that has ended since is not brought back by the older save.
  const further = mine.run.runs !== theirs.run.runs ? (mine.run.runs > theirs.run.runs ? mine.run : theirs.run) : mine.run.at !== theirs.run.at ? (mine.run.at > theirs.run.at ? mine.run : theirs.run) : mine.run.seed !== 0 ? mine.run : theirs.run
  out.run = { at: further.at, seed: further.seed, best: Math.max(mine.run.best, theirs.run.best), runs: Math.max(mine.run.runs, theirs.run.runs), ...(further.lost ? { lost: true } : {}) }
  out.lanterns = Math.max(mine.lanterns, theirs.lanterns)
  out.games = Math.max(mine.games, theirs.games)
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.baskets = Math.max(mine.baskets, theirs.baskets)
  out.seen = mine.seen | theirs.seen
  out.left = mine.left.n >= theirs.left.n ? mine.left : theirs.left
  out.early = Math.max(mine.early, theirs.early)
  // The same visit on both: something new on either ends the run of quiet ones.
  out.quiet = mine.visits === theirs.visits ? Math.min(mine.quiet, theirs.quiet) : mine.visits > theirs.visits ? mine.quiet : theirs.quiet
  out.visits = Math.max(mine.visits, theirs.visits)
  out.form = mine.games >= theirs.games ? mine.form : theirs.form
  // Nor is a game finished since: the other save's is taken only if it has not fallen behind.
  const behind = theirs.games < mine.games
  out.resume = mine.resume ?? (behind ? null : theirs.resume)
  out.held = mine.held ?? (behind ? null : theirs.held)
  return out
}

const CHOICES = ["ladybirds", "start", "fruit", "trellis", "orchard"] as const

/** The save loaded at the start of a visit: what was chosen last time stands, but for what was chosen while it loaded. */
export function takeUp(sinceStart: SaveData, loaded: SaveData): SaveData {
  const out = mergeSaves(sinceStart, loaded)
  const fresh = emptySave()
  const keep = <K extends (typeof CHOICES)[number]>(key: K) => {
    if (sinceStart[key] === fresh[key]) out[key] = loaded[key]
  }
  for (const key of CHOICES) keep(key)
  out.since = Math.min(99, sinceStart.since + loaded.since)
  out.form = (loaded.form + sinceStart.form).slice(-FORM)
  // Lost since the visit began: counted on from last time. Won or shared: begun again.
  for (const { id } of ANIMALS) {
    const now = sinceStart.animals[id]
    out.animals[id].r = now.w + now.s > 0 ? now.r : Math.min(99, loaded.animals[id].r + now.r)
  }
  return out
}

// ─── Counting ────────────────────────────────────────────────────────────────

const bits = (n: number) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1)
export const blossoms = (save: SaveData): number => ANIMALS.reduce((n, a) => n + bits(save.animals[a.id].b), 0)
export const ALL_BLOSSOMS = ANIMALS.length * 3
export const beaten = (save: SaveData): number => ANIMALS.filter((a) => (save.animals[a.id].b & WON) !== 0).length
export const jarsFilled = (save: SaveData): number => save.jars.filter((n) => n > 0).length
export const packSolved = (save: SaveData): number => [...save.solved].filter((c) => c === "1").length
export const puzzlesSolved = (save: SaveData): number => packSolved(save) + save.more
export const twistWins = (save: SaveData, id: TwistId): number => ANIMALS.filter((_, i) => (save.twists[id] & (1 << i)) !== 0).length

/** A ribbon for each animal beaten in each twist. */
export const ribbons = (save: SaveData): number => TWISTS.reduce((n, t) => n + (t.id === "classic" ? 0 : twistWins(save, t.id)), 0)
/** Gold ribbons: the same wins with no hint, no undo and no ladybirds. */
export const goldRibbons = (save: SaveData): number => TWISTS.reduce((n, t) => n + (t.id === "classic" ? 0 : ANIMALS.filter((_, i) => (save.alone[t.id] & (1 << i)) !== 0).length), 0)
export const ALL_RIBBONS = ANIMALS.length * (TWISTS.length - 1)
/** A jar filled this many times gets a gold lid. */
export const GOLD_LID = 10
export const goldLids = (save: SaveData): number => save.jars.filter((n) => n >= GOLD_LID).length

/** An animal is met when the one before it is beaten. */
export const met = (save: SaveData, index: number) => index === 0 || (save.animals[(ANIMALS[index - 1] as { id: AnimalId }).id].b & WON) !== 0
/** Everything finished, however it was come to and however it ended. */
export const stepsOf = (save: SaveData): number => save.games + puzzlesSolved(save) + save.daily.days + save.left.n
/** Open by animals beaten, or given early (`early`), in the order they come. */
export const twistOpen = (save: SaveData, id: TwistId) => beaten(save) >= (twistOf(id)?.opens ?? 0) || (TWISTS.findIndex((t) => t.id === id) <= save.early)
export const RUN_OPENS = 3
export const runOpen = (save: SaveData) => beaten(save) >= RUN_OPENS

export const BASKET = 24
/** A basket of puzzles opens when half the one before it is solved. */
export const basketOpen = (save: SaveData, basket: number) => basket === 0 || [...save.solved.slice((basket - 1) * BASKET, basket * BASKET)].filter((c) => c === "1").length >= BASKET / 2

/** The animal to play next: the first not beaten, then the first with a blossom to give, then the last. */
export function nextAnimal(save: SaveData): AnimalId {
  return (ANIMALS.find((a) => (save.animals[a.id].b & WON) === 0) ?? ANIMALS.find((a) => save.animals[a.id].b !== 7) ?? (ANIMALS.at(-1) as { id: AnimalId })).id
}

/** The next puzzle not solved in the pack that is open, or the next past it. */
export function nextPuzzle(save: SaveData): number {
  for (let i = 0; i < PACK.length; i++) if (save.solved[i] !== "1" && basketOpen(save, Math.floor(i / BASKET))) return i
  return PACK.length + save.more
}

export function markSolved(save: SaveData, index: number): boolean {
  if (index >= PACK.length) {
    if (index !== PACK.length + save.more) return false
    save.more += 1
    return true
  }
  if (save.solved[index] === "1") return false
  save.solved = `${save.solved.slice(0, index)}1${save.solved.slice(index + 1)}`
  return true
}

/** A local calendar day, as the daily puzzle's key. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}

export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number]
  return today(new Date(y, m - 1, d - 1))
}

/** The day's puzzle solved: the streak grows if yesterday's was too. */
export function recordDaily(save: SaveData, day: string): boolean {
  if (save.daily.date === day) return false
  const streak = save.daily.date === dayBefore(day) ? save.daily.streak + 1 : 1
  save.daily = { date: day, streak, days: save.daily.days + 1 }
  return true
}
