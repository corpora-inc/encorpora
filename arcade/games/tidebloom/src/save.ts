// The save: shells won, the endless best, the daily pool, the cove, pearls,
// what is worn, and a puzzle in progress so it resumes next visit. Plain
// JSON, read defensively (a damaged or newer save never breaks the game),
// merged field by field when two devices both saved.

import { baseOf, GLOW, SPECIES } from "./core/creatures.ts"
import { type Treasure, TREASURES, treasuresAt } from "./core/treasures.ts"
import type { GameData, Mode } from "./core/game.ts"
import { firstGoals, nextGoal, readGoal, type RunGoal } from "./core/goals.ts"
import { LEVELS, LEVELS_PER_WORLD } from "./core/levels.ts"

/** One level: shells (0: never won), fewest moves to win. */
export type LevelRecord = { s: number; m: number }

export type LevelResume = { mode: "level"; level: number; game: GameData }

export type Resume =
  | LevelResume
  | { mode: "endless"; seed: number; game: GameData }
  /** `seed` and `par` make that day's pool again whatever today is; a save from before version 2 has neither. */
  | { mode: "daily"; date: string; seed?: number; par?: number; game: GameData }

/** A pool in progress of each kind: starting one never costs another. */
export type Pools = { level: Resume | null; endless: Resume | null; daily: Resume | null }

/**
 * Version 2 keeps a pool in progress of each kind (`pools`, and `last`: the one
 * Continue opens). Version 1 had one, `resume`; `readSave` moves it across.
 */
export type SaveData = {
  v: 2
  lv: Record<string, LevelRecord>
  /** Endless: the best score and runs played. */
  best: number
  runs: number
  /** Friends freed, by species; and how many of each were shimmering. */
  cove: number[]
  glow: number[]
  /** Endless goals: the three now, which of them this run has met (replaced when it ends), how many have been done, the runs each has waited, and how many were swapped unmet. */
  goals: { list: RunGoal[]; met: boolean[]; done: number; age: number[]; swaps: number }
  pearls: number
  /** The daily pool: the last day won (YYYY-MM-DD), its shells, the streak of days, days won ever. */
  daily: { date: string; shells: number; streak: number; days: number }
  own: string[]
  gifts: string[]
  chests: number
  /** Pools won since a clam was last answered: a child of one pool a visit meets one too. */
  clam: number
  seen: number
  pieces: string
  pool: string
  splash: string
  pools: Pools
  last: Mode | null
  /** Other levels left part way, the newest first: the map carries them on. */
  aside: LevelResume[]
  /** Pools of the levels won, all told; those since Play last went elsewhere; and how often it has. Play goes by them (`nextUp`). */
  rounds: number
  since: number
  sides: number
  /** New things no card has shown yet, the oldest first (`News` in `game/desk.ts`). */
  untold: string[]
  /** Treasures the tide left in a visit that had brought nothing else: they come before their time. */
  washed: number
}

export const START_PEARLS = 3

export const emptySave = (): SaveData => ({
  v: 2,
  lv: {},
  best: 0,
  runs: 0,
  cove: SPECIES.map(() => 0),
  glow: SPECIES.map(() => 0),
  goals: { list: firstGoals(), met: [false, false, false], done: 0, age: [0, 0, 0], swaps: 0 },
  pearls: START_PEARLS,
  daily: { date: "", shells: 0, streak: 0, days: 0 },
  own: [],
  gifts: [],
  chests: 0,
  clam: 0,
  seen: 0,
  pieces: "seaglass",
  pool: "sandy",
  splash: "bubbles",
  pools: { level: null, endless: null, daily: null },
  last: null,
  aside: [],
  rounds: 0,
  since: 0,
  sides: 0,
  untold: [],
  washed: 0,
})

/** Levels kept part way beside the last one. */
export const ASIDE_MOST = 5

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
    if (!d) return null
    const known = typeof r["seed"] === "number" && typeof r["par"] === "number"
    return { mode: "daily", date: d, ...(known ? { seed: int(r["seed"], 0xffffffff), par: int(r["par"], 999) } : {}), game: game as GameData }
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
  const glow = d["glow"]
  if (Array.isArray(glow)) save.glow = SPECIES.map((_, i) => int(glow[i], 1e6))
  const goals = d["goals"]
  if (typeof goals === "object" && goals !== null) {
    const g = goals as Record<string, unknown>
    const list = Array.isArray(g["list"]) ? g["list"].map(readGoal) : []
    const met = Array.isArray(g["met"]) ? [0, 1, 2].map((i) => (g["met"] as unknown[])[i] === true) : [false, false, false]
    if (list.length === 3 && list.every((x) => x !== null)) {
      const age = Array.isArray(g["age"]) ? g["age"] : []
      save.goals = { list: list as RunGoal[], met, done: int(g["done"], 1e6), age: [0, 1, 2].map((i) => int(age[i], 99)), swaps: int(g["swaps"], 1e6) }
    }
  }
  save.pearls = typeof d["pearls"] === "number" ? int(d["pearls"], 9999) : START_PEARLS
  const daily = d["daily"]
  if (typeof daily === "object" && daily !== null) {
    const x = daily as Record<string, unknown>
    save.daily = { date: date(x["date"]), shells: int(x["shells"], 3), streak: int(x["streak"], 9999), days: int(x["days"], 99999) }
  }
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.chests = int(d["chests"])
  save.clam = int(d["clam"], 99)
  save.seen = int(d["seen"], 2 ** 30)
  save.pieces = str(d["pieces"], save.pieces)
  save.pool = str(d["pool"], save.pool)
  save.splash = str(d["splash"], save.splash)
  const pools = d["pools"]
  // Version 1 kept one pool in progress, of any kind.
  const kept = typeof pools === "object" && pools !== null ? Object.values(pools as Record<string, unknown>) : [d["resume"]]
  for (const one of kept) {
    const resume = readResume(one)
    if (!resume) continue
    save.pools[resume.mode] = resume
    save.last = resume.mode
  }
  const aside = d["aside"]
  if (Array.isArray(aside)) save.aside = aside.map(readResume).filter((r): r is LevelResume => r?.mode === "level").slice(0, ASIDE_MOST)
  save.rounds = int(d["rounds"])
  save.since = int(d["since"], 99)
  save.sides = int(d["sides"])
  save.washed = int(d["washed"], WASHED_MOST)
  save.untold = strs(d["untold"])
  const last = d["last"]
  if (last === "level" || last === "endless" || last === "daily") save.last = save.pools[last] ? last : null
  return save
}

/** A copy that shares nothing. */
export const copySave = (save: SaveData): SaveData => JSON.parse(JSON.stringify(save)) as SaveData

/**
 * Two saves of one child, `mine` in play and `theirs` from the host. `base` is
 * the last save the two had in common: with it, only what `mine` did since is
 * laid over `theirs`, so what a visit has not touched (the look worn, pearls
 * spent, a pool in progress) is exactly as it was kept. Without it, the better
 * of each and the choices of `mine`.
 */
export function mergeSaves(mine: SaveData, theirs: SaveData, base?: SaveData): SaveData {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const choose = <T>(m: T, t: T, b: T | undefined): T => (base && same(m, b) ? t : m)
  const sum = (m: number, t: number, b: number | undefined, max: number) => (base ? Math.max(0, Math.min(max, t + m - (b ?? 0))) : Math.max(m, t))
  const out: SaveData = { ...mine, lv: { ...theirs.lv } }
  for (const [key, a] of Object.entries(mine.lv)) {
    const b = theirs.lv[key]
    out.lv[key] = b ? { s: Math.max(a.s, b.s), m: a.m === 0 ? b.m : b.m === 0 ? a.m : Math.min(a.m, b.m) } : { ...a }
  }
  out.best = Math.max(mine.best, theirs.best)
  out.runs = sum(mine.runs, theirs.runs, base?.runs, 1e9)
  out.cove = mine.cove.map((n, i) => sum(n, theirs.cove[i] ?? 0, base?.cove[i], 1e6))
  out.glow = mine.glow.map((n, i) => sum(n, theirs.glow[i] ?? 0, base?.glow[i], 1e6))
  out.goals = base && same(mine.goals, base.goals) ? theirs.goals : mine.goals.done >= theirs.goals.done ? mine.goals : theirs.goals
  out.pearls = sum(mine.pearls, theirs.pearls, base?.pearls, 9999)
  const newer = mine.daily.date >= theirs.daily.date ? mine.daily : theirs.daily
  // The same day won on both devices is one day.
  const twice = base && mine.daily.date === theirs.daily.date && mine.daily.days > base.daily.days && theirs.daily.days > base.daily.days ? 1 : 0
  out.daily = { ...newer, days: sum(mine.daily.days, theirs.daily.days, base?.daily.days, 99999) - twice }
  if (mine.daily.date === theirs.daily.date) out.daily.shells = Math.max(mine.daily.shells, theirs.daily.shells)
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.chests = sum(mine.chests, theirs.chests, base?.chests, 1e9)
  out.clam = base ? choose(mine.clam, theirs.clam, base.clam) : Math.max(mine.clam, theirs.clam)
  out.seen = mine.seen | theirs.seen
  out.rounds = sum(mine.rounds, theirs.rounds, base?.rounds, 1e9)
  out.since = base ? choose(mine.since, theirs.since, base.since) : Math.max(mine.since, theirs.since)
  out.sides = sum(mine.sides, theirs.sides, base?.sides, 1e9)
  // Two devices were each given the same next treasure, not two.
  out.washed = Math.max(mine.washed, theirs.washed)
  // What either has shown is shown.
  const shown = (base?.untold ?? []).filter((x) => !mine.untold.includes(x) || !theirs.untold.includes(x))
  out.untold = [...new Set([...theirs.untold, ...mine.untold])].filter((x) => !shown.includes(x))
  // One the tide gave on either device stays, though a friend was put back on the other; and one that both together bring is still to be told.
  const most = Math.max(treasuresOf(mine).length, treasuresOf(theirs).length)
  if (out.washed > (base?.washed ?? 0)) out.washed = Math.min(WASHED_MOST, out.washed + Math.max(0, most - treasuresOf(out).length))
  for (const t of treasuresOf(out).slice(most)) if (!out.untold.includes(`treasure:${t.key}`)) out.untold.push(`treasure:${t.key}`)
  out.pieces = choose(mine.pieces, theirs.pieces, base?.pieces)
  out.pool = choose(mine.pool, theirs.pool, base?.pool)
  out.splash = choose(mine.splash, theirs.splash, base?.splash)
  const pool = (mode: Mode) => (base ? choose(mine.pools[mode], theirs.pools[mode], base.pools[mode]) : (mine.pools[mode] ?? theirs.pools[mode]))
  out.pools = { level: pool("level"), endless: pool("endless"), daily: pool("daily") }
  const last = base ? choose(mine.last, theirs.last, base.last) : (mine.last ?? theirs.last)
  out.last = last && out.pools[last] ? last : null
  // Every level part way on either side waits, once each, the newest here first. One this visit finished or let go stays gone.
  const gone = new Set((base ? [base.pools.level, ...base.aside] : []).flatMap((r) => (r?.mode === "level" ? [r.level] : [])))
  for (const r of [mine.pools.level, ...mine.aside]) if (r?.mode === "level") gone.delete(r.level)
  const seen = new Set<number>(out.pools.level?.mode === "level" ? [out.pools.level.level] : [])
  out.aside = []
  for (const r of [mine.pools.level, ...mine.aside, theirs.pools.level, ...theirs.aside]) {
    if (r?.mode !== "level" || seen.has(r.level) || gone.has(r.level)) continue
    seen.add(r.level)
    out.aside.push(r)
  }
  out.aside = out.aside.slice(0, ASIDE_MOST)
  return out
}

/**
 * The pool Continue opens. A level part way, or what was left last if it was
 * played in this visit (`here`). A new visit goes on with the pools: a run or a
 * day's pool from before waits behind its own button.
 */
export function waiting(save: SaveData, here: ReadonlySet<Mode>): Resume | null {
  const last = save.last !== null && (save.last === "level" || here.has(save.last)) ? save.pools[save.last] : null
  return last ?? save.pools.level
}

/** A level left part way, if this one was. */
export function levelWaiting(save: SaveData, level: number): LevelResume | null {
  const last = save.pools.level
  if (last?.mode === "level" && last.level === level) return last
  return save.aside.find((r) => r.level === level) ?? null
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
export const glowsFound = (save: SaveData): number => save.glow.filter((n) => n > 0).length

/** A friend freed: its count, and the shimmering count when it shimmered. */
export function addFriend(save: SaveData, id: number): void {
  const base = baseOf(id)
  if (base < 0 || base >= save.cove.length) return
  save.cove[base] = (save.cove[base] ?? 0) + 1
  if (id >= GLOW) save.glow[base] = (save.glow[base] ?? 0) + 1
}

/** An endless goal met in this run: true the first time. */
export function meetGoal(save: SaveData, slot: number): boolean {
  if (slot < 0 || slot > 2 || save.goals.met[slot]) return false
  save.goals.met[slot] = true
  save.goals.done += 1
  return true
}

/** Runs a goal may wait unmet before another takes its place. */
export const GOAL_WAITS = 3

/** A run ended: each goal it met makes way for the next, and one that has waited long enough for a different one. */
export function turnGoals(save: SaveData): number {
  let turned = 0
  const goals = save.goals
  for (let i = 0; i < 3; i++) {
    const old = goals.list[i] as RunGoal
    if (!goals.met[i]) {
      goals.age[i] = (goals.age[i] ?? 0) + 1
      if ((goals.age[i] as number) < GOAL_WAITS) continue
      goals.swaps += 1
    }
    // Not the one just here, nor either of those beside it.
    goals.list[i] = nextGoal(goals.done + i, [...goals.list.filter((_, j) => j !== i), old], goals.swaps)
    goals.met[i] = false
    goals.age[i] = 0
    turned += 1
  }
  return turned
}

export const won = (save: SaveData, index: number) => (save.lv[String(index)]?.s ?? 0) > 0

/** A level is open when it is the first or the one before it is won. */
export const levelOpen = (save: SaveData, index: number) => index === 0 || won(save, index - 1)

/** Endless and the daily pool open once the first world's third level is won. */
export const OPEN_AFTER = 3
export const endlessOpen = (save: SaveData) => won(save, OPEN_AFTER - 1)

/** Play goes elsewhere after this many pools of the levels at least. */
export const TOUR = 3

/** Places from one turn elsewhere to the next. */
const PLACES_APART = 3

export type NextUp = { readonly kind: "level"; readonly index: number } | { readonly kind: "endless" } | { readonly kind: "daily" }

/**
 * Where Play goes: a tour. The next pools not won yet, and now and then the
 * day's pool or the open sea, in turn: the one when the two have just opened, the
 * other when the first place is done, and so on at the end of every third place
 * after it. More often, and a child who only taps Play sees far fewer new pools. `day`: today's pool, once it has
 * been found. With every pool won the turn comes after every three, and the
 * tour goes on through all of them, dealt anew: those still short of three
 * shells first, never the same one over and over.
 */
export function nextUp(save: SaveData, day: string | null = null): NextUp {
  const index = nextPool(save)
  // The last place whose end is a turn, if it was finished since the last one: a visit that began with a level has not lost it.
  const end = index - (index % (PLACES_APART * LEVELS_PER_WORLD)) + LEVELS_PER_WORLD
  const finished = [end, end - PLACES_APART * LEVELS_PER_WORLD].some((at) => at > 0 && at <= index && at > index - save.since)
  const due = endlessOpen(save) && save.since >= TOUR && (save.sides === 0 || won(save, index) || finished)
  if (due) return save.sides % 2 === 0 && day !== null && day > save.daily.date ? { kind: "daily" } : { kind: "endless" }
  return { kind: "level", index }
}

/** The first pool not won; then one after another from all over the sea. */
export function nextPool(save: SaveData): number {
  const fresh = LEVELS.findIndex((_, i) => !won(save, i))
  if (fresh >= 0) return fresh
  const order = ROUND.map((_, k) => ROUND[(save.rounds * STRIDE + k) % ROUND.length] as number)
  return order.find((i) => (save.lv[String(i)]?.s ?? 0) < 3) ?? (order[0] as number)
}
/** All but the pools that teach. */
const ROUND: readonly number[] = LEVELS.filter((l) => l.data.teach !== true).map((l) => l.index)
/** From one place to another: it shares no factor with the number of pools, so it comes to them all. */
const STRIDE = 27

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

/** Friends freed ever, of every kind: what the cove's treasures come by. */
export const friendsFreed = (save: SaveData): number => save.cove.reduce((n, c) => n + c, 0)

/** So many treasures at most come by visits, not by friends, and only before friends have brought this many: more, and a long career would run out of them sooner. */
export const WASHED_MOST = 3
export const WASHED_EARLY = 4
/** The treasures in the cove: by friends freed, and those the tide left. */
export const treasuresOf = (save: SaveData): readonly Treasure[] => TREASURES.slice(0, treasuresAt(friendsFreed(save)).length + save.washed)

/** A friend put back to sleep (an undo). */
export function dropFriend(save: SaveData, id: number): void {
  const base = baseOf(id)
  if (base < 0 || base >= save.cove.length) return
  save.cove[base] = Math.max(0, (save.cove[base] ?? 0) - 1)
  if (id >= GLOW) save.glow[base] = Math.max(0, (save.glow[base] ?? 0) - 1)
}

/** A day's pool won, once a day. An older day's pool, kept and finished late, counts only if no later one was won since. */
export function recordDaily(save: SaveData, day: string, shells: number): { first: boolean } {
  const first = day > save.daily.date
  if (first) {
    const streak = save.daily.date === dayBefore(day) ? save.daily.streak + 1 : 1
    save.daily = { date: day, shells, streak, days: save.daily.days + 1 }
  } else if (day === save.daily.date) save.daily.shells = Math.max(save.daily.shells, shells)
  return { first }
}
