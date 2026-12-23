// The save: what a child has done in Dragonjar and what the creatures wear.
// Plain JSON, small, read defensively (a damaged save or one from another
// version never breaks the game), and merged field by field when two devices
// both saved.

import { MATCH_MOST, POWERS, type KeptJar, type PowerKind, TRICKS } from "./sim/game.ts"
import { PER_SET, SETS, setOf, starsIn } from "./sim/goals.ts"
import { JAR_IDS, JARS, type JarId } from "./sim/jars.ts"
import { KINDS } from "./sim/kinds.ts"
import type { Nest } from "./sim/nest.ts"

/** Where a jar is kept: its own name, or "daily" for today's jar. */
export type JarKey = JarId | "daily"
export const JAR_KEYS: readonly JarKey[] = [...JAR_IDS, "daily"]

/** A jar put away in the middle of a run, and what the child had when that run began. */
export type Kept = {
  /** The run's number in this jar: a jar finished since is not brought back by an older save. */
  readonly turn: number
  /** The day, for today's jar; else empty. */
  readonly day: string
  /** Stars and best before the run, and the goal set it shows. */
  readonly stars: number
  readonly best: number
  readonly set: number
  /** The dragon that came along. */
  readonly mate: string
  readonly game: KeptJar
}

/**
 * Version 3. 1 had no kept jars, no dragon friends and one set of goals a jar:
 * what it lacks starts empty, and its three star bits are the first set's. In 1
 * and 2 the Storm Bottle asked for an egg and a dragon in its first set: the
 * stars won then move with their goals (`STORM_MOVED`), and none is lost.
 */
export const SAVE_VERSION = 3

export type SaveData = {
  v: 3
  /** Goals met, per jar, as bits, three to a set. */
  stars: Record<string, number>
  /** Best score, per jar. */
  best: Record<string, number>
  /** Bests from before version 3, when more was paid for luck: kept to be proud of, and never in the way of a new one. */
  oldBest: Record<string, number>
  /** Kinds met (dropped or made), as bits: the Book. */
  met: number
  /** How many of each kind were ever made by merging. */
  made: number[]
  /** Dragons hatched, per jar. */
  dragons: Record<string, number>
  merges: number
  runs: number
  /** Today's jar: the day it was last played, its best, and whether its goal was met. */
  daily: { day: string; best: number; done: boolean }
  /** Days today's goal was met, ever, and the last such day. A missed day takes nothing away. */
  streak: { last: string; days: number }
  /** Skus bought, as the game last heard (the host's record wins where it has one). */
  own: string[]
  /** Items a gift gave. */
  gifts: string[]
  hat: string
  glass: string
  trail: string
  parasol: string
  /** Gifts opened, ever. */
  chests: number
  /** In what order the jars were played, today's among them: the highest is the latest. */
  last: Record<string, number>
  /** What a card has told the child it has: looks, jars, dragons grown. `[TOLD_ALL]` in a save from before this was kept. */
  told: string[]
  /** The jar last played. */
  jar: string
  /** Things shown once (bits). */
  seen: number
  /** The nest: warmth given, eggs hatched. */
  nest: Nest
  /** Jars put away in the middle of a run. */
  kept: Partial<Record<JarKey, Kept>>
  /** Runs finished in each jar. */
  turns: Record<string, number>
  /** The jar whose dragon comes along; "home" when the child chose none; empty when none was ever chosen. */
  mate: string
  /** The child chose who comes along; until then the newest friend does. */
  chose: boolean
  /** Runs each dragon came along. */
  grown: Record<string, number>
  /** A power a gift gave, waiting for the first drop of the next run; else empty. */
  bonus: string
  /** Runs finished since a gift was last opened. */
  sinceGift: number
  /** Short runs in a row: the parasol is kinder after a few. */
  short: number
}

export const emptySave = (): SaveData => ({
  v: SAVE_VERSION,
  stars: {},
  best: {},
  oldBest: {},
  met: 0,
  made: KINDS.map(() => 0),
  dragons: {},
  merges: 0,
  runs: 0,
  daily: { day: "", best: 0, done: false },
  streak: { last: "", days: 0 },
  own: [],
  gifts: [],
  hat: "none",
  glass: "clear",
  trail: "sparkle",
  parasol: "stripes",
  chests: 0,
  last: {},
  told: [],
  jar: "pantry",
  seen: 0,
  nest: { warmth: 0, hatched: 0 },
  kept: {},
  turns: {},
  mate: "",
  chose: false,
  grown: {},
  bonus: "",
  sinceGift: 0,
  short: 0,
})

const int = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "")
const strs = (v: unknown, most = 64) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, most) : [])
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Per-jar numbers, only for jars that exist. */
function perJar(v: unknown, max: number): Record<string, number> {
  const o = obj(v)
  const out: Record<string, number> = {}
  for (const id of JAR_IDS) {
    const n = int(o[id], max)
    if (n > 0) out[id] = n
  }
  return out
}

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null)

/** More creatures than any jar holds: a jar with more is not one of ours. */
const MOST_BODIES = 160

/** A kept jar, whole or not at all: half a jar is no jar. */
function readKept(v: unknown): Kept | null {
  const o = obj(v)
  const g = obj(o["game"])
  const st = obj(g["stats"])
  const top = KINDS.length - 1
  if (!Array.isArray(g["bodies"]) || g["bodies"].length > MOST_BODIES || !Array.isArray(g["powers"]) || !Array.isArray(st["made"])) return null
  const bodies: [number, number, number, number][] = []
  for (const b of g["bodies"] as unknown[]) {
    if (!Array.isArray(b)) return null
    const tier = num(b[0], 0, top)
    const x = num(b[1], -1, 20)
    const y = num(b[2], -40, 20)
    const angle = num(b[3], -1e6, 1e6)
    if (tier === null || !Number.isInteger(tier) || x === null || y === null || angle === null) return null
    bodies.push([tier, x, y, angle])
  }
  const known: readonly string[] = [...POWERS, ...TRICKS]
  const highest = num(st["highest"], -1, KINDS.length)
  const made = st["made"] as unknown[]
  return {
    turn: int(o["turn"]),
    day: day(o["day"]),
    stars: int(o["stars"], STAR_BITS),
    best: int(o["best"], 1e8),
    set: int(o["set"], SETS - 1),
    mate: str(o["mate"], ""),
    game: {
      bodies,
      egg: Math.floor(num(g["egg"], -1, bodies.length - 1) ?? -1),
      hatched: g["hatched"] === true,
      rng: int(g["rng"], 2 ** 32 - 1),
      gust: g["gust"] === -1 ? -1 : 1,
      tick: int(g["tick"]),
      now: int(g["now"], top),
      next: int(g["next"], top),
      powers: (g["powers"] as unknown[]).filter((p): p is PowerKind => typeof p === "string" && known.includes(p)).slice(0, 4),
      magic: int(g["magic"], 21),
      streak: int(g["streak"], 1e4),
      match: int(g["match"], 1e4),
      eye: int(g["eye"], MATCH_MOST),
      merged: g["merged"] === true,
      paired: g["paired"] !== false,
      revives: int(g["revives"], 9),
      over: g["over"] === true,
      stats: {
        score: int(st["score"], 1e8),
        drops: int(st["drops"]),
        merges: int(st["merges"]),
        bestChain: int(st["bestChain"]),
        bestStreak: int(st["bestStreak"]),
        bestMatch: int(st["bestMatch"]),
        highest: highest === null ? -1 : Math.floor(highest),
        dragons: int(st["dragons"]),
        powersUsed: int(st["powersUsed"]),
        made: KINDS.map((_, i) => int(made[i])),
      },
    },
  }
}

/** Only jars whose run has not been finished since. */
function live(kept: Partial<Record<JarKey, Kept>>, turns: Record<string, number>): Partial<Record<JarKey, Kept>> {
  const out: Partial<Record<JarKey, Kept>> = {}
  for (const key of JAR_KEYS) {
    const k = kept[key]
    if (k && k.turn === (turns[key] ?? 0)) out[key] = k
  }
  return out
}

/** In `told`: everything the child has now was told, as far as anyone knows. */
export const TOLD_ALL = "all"

/** Where each of the Storm Bottle's goals stood before version 3, and stands now. Two eggs in one run is asked no more: its star is the Wyrmling's. */
const STORM_MOVED = [0, 5, 8, 2, 3, 4, 6, 7, 9, 1, 10, 11] as const
export function stormMoved(stars: number): number {
  let out = 0
  STORM_MOVED.forEach((to, from) => {
    if ((stars >> from) & 1) out |= 1 << to
  })
  // Whoever made an egg or a dragon there made a Wyrmling on the way.
  if ((stars >> 1) & 3) out |= 1 << 1
  return out
}

/** Every star of a jar. */
const STAR_BITS = 2 ** (PER_SET * SETS) - 1

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  const d = obj(data)
  save.stars = perJar(d["stars"], STAR_BITS)
  const old = d["v"] !== SAVE_VERSION
  if (old && save.stars["storm"]) save.stars["storm"] = stormMoved(save.stars["storm"])
  // Bests made before aiming was what paid are kept, and the child plays against new ones.
  const luck = d["oldBest"] === undefined
  save.best = luck ? {} : perJar(d["best"], 1e8)
  save.oldBest = perJar(d[luck ? "best" : "oldBest"], 1e8)
  save.met = int(d["met"], 2 ** KINDS.length - 1)
  const made = Array.isArray(d["made"]) ? (d["made"] as unknown[]) : []
  save.made = KINDS.map((_, i) => int(made[i]))
  save.dragons = perJar(d["dragons"], 1e6)
  save.merges = int(d["merges"])
  save.runs = int(d["runs"])
  const daily = obj(d["daily"])
  save.daily = { day: day(daily["day"]), best: luck ? 0 : int(daily["best"], 1e8), done: daily["done"] === true }
  const streak = obj(d["streak"])
  save.streak = { last: day(streak["last"]), days: int(streak["days"], 1e5) }
  save.own = strs(d["own"])
  save.gifts = strs(d["gifts"])
  save.hat = str(d["hat"], save.hat)
  save.glass = str(d["glass"], save.glass)
  save.trail = str(d["trail"], save.trail)
  save.parasol = str(d["parasol"], save.parasol)
  save.chests = int(d["chests"])
  save.jar = str(d["jar"], save.jar)
  const last = obj(d["last"])
  for (const key of JAR_KEYS) {
    const n = int(last[key])
    if (n > 0) save.last[key] = n
  }
  save.told = Array.isArray(d["told"]) ? strs(d["told"], 300) : Object.keys(d).length > 0 ? [TOLD_ALL] : []
  save.seen = int(d["seen"], 2 ** 30)
  const nest = obj(d["nest"])
  save.nest = { warmth: int(nest["warmth"]), hatched: int(nest["hatched"], 1e6) }
  const turns = obj(d["turns"])
  for (const key of JAR_KEYS) {
    const n = int(turns[key])
    if (n > 0) save.turns[key] = n
  }
  const kept = obj(d["kept"])
  const found: Partial<Record<JarKey, Kept>> = {}
  for (const key of JAR_KEYS) {
    const k = readKept(kept[key])
    if (!k) continue
    // A run begun under the old counting has no best to beat.
    const now = luck ? { ...k, best: 0 } : k
    found[key] = old && key === "storm" ? { ...now, stars: stormMoved(k.stars), set: setOf(stormMoved(k.stars)) } : now
  }
  save.kept = live(found, save.turns)
  save.mate = d["mate"] === "home" || JAR_IDS.includes(d["mate"] as JarId) ? (d["mate"] as string) : ""
  save.chose = d["chose"] === true || (old && save.mate !== "")
  save.bonus = (POWERS as readonly unknown[]).includes(d["bonus"]) ? (d["bonus"] as string) : ""
  save.grown = perJar(d["grown"], 1e6)
  save.sinceGift = int(d["sinceGift"], 99)
  save.short = int(d["short"], 9)
  return save
}

function maxPerJar(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...b }
  for (const [k, v] of Object.entries(a)) out[k] = Math.max(v, b[k] ?? 0)
  return out
}

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine }
  const stars: Record<string, number> = { ...theirs.stars }
  for (const [k, v] of Object.entries(mine.stars)) stars[k] = v | (theirs.stars[k] ?? 0)
  out.stars = stars
  out.best = maxPerJar(mine.best, theirs.best)
  out.oldBest = maxPerJar(mine.oldBest, theirs.oldBest)
  out.met = mine.met | theirs.met
  out.made = mine.made.map((n, i) => Math.max(n, theirs.made[i] ?? 0))
  out.dragons = maxPerJar(mine.dragons, theirs.dragons)
  out.merges = Math.max(mine.merges, theirs.merges)
  out.runs = Math.max(mine.runs, theirs.runs)
  if (mine.daily.day === theirs.daily.day) out.daily = { day: mine.daily.day, best: Math.max(mine.daily.best, theirs.daily.best), done: mine.daily.done || theirs.daily.done }
  else out.daily = { ...(mine.daily.day > theirs.daily.day ? mine.daily : theirs.daily) }
  out.streak = { last: [mine.streak.last, theirs.streak.last].sort().at(-1) ?? "", days: Math.max(mine.streak.days, theirs.streak.days) }
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.chests = Math.max(mine.chests, theirs.chests)
  out.seen = mine.seen | theirs.seen
  out.nest = { warmth: Math.max(mine.nest.warmth, theirs.nest.warmth), hatched: Math.max(mine.nest.hatched, theirs.nest.hatched) }
  out.turns = maxPerJar(mine.turns, theirs.turns)
  out.last = maxPerJar(mine.last, theirs.last)
  out.told = [...new Set([...mine.told, ...theirs.told])]
  // The same run on both: the one further on.
  const kept: Partial<Record<JarKey, Kept>> = {}
  const a = live(mine.kept, out.turns)
  const b = live(theirs.kept, out.turns)
  for (const key of JAR_KEYS) {
    const [x, y] = [a[key], b[key]]
    const best = x && y ? (y.game.tick > x.game.tick ? y : x) : (x ?? y)
    if (best) kept[key] = best
  }
  out.kept = kept
  out.mate = mine.mate || theirs.mate
  out.chose = mine.chose || theirs.chose
  // The save that opened more gifts knows best; the same gifts on both, and one has spent the power: it is spent.
  out.bonus = mine.chests !== theirs.chests ? (mine.chests > theirs.chests ? mine : theirs).bonus : mine.bonus === theirs.bonus ? mine.bonus : ""
  out.grown = maxPerJar(mine.grown, theirs.grown)
  return out
}

export function bitCount(n: number): number {
  let c = 0
  for (let v = n; v > 0; v >>>= 1) c += v & 1
  return c
}

export const starsOf = (save: SaveData, jar: JarId) => save.stars[jar] ?? 0
export const totalStars = (save: SaveData) => JAR_IDS.reduce((n, id) => n + bitCount(starsOf(save, id)), 0)
export const totalDragons = (save: SaveData) => JAR_IDS.reduce((n, id) => n + (save.dragons[id] ?? 0), 0)
/** Kinds met, and each jar's dragon hatched: the Book's pages filled. */
export const bookCount = (save: SaveData) => bitCount(save.met) + JAR_IDS.filter((id) => (save.dragons[id] ?? 0) > 0).length
export const BOOK_SIZE = KINDS.length + JAR_IDS.length

export function jarOpen(save: SaveData, jar: JarId): boolean {
  const def = JARS.find((j) => j.id === jar)
  return def !== undefined && totalStars(save) >= def.opensAt
}

/** Today's goal met: one more day, whenever the last one was. */
export function recordDaily(save: SaveData, today: string, score: number, goalMet: boolean): { firstToday: boolean } {
  if (save.daily.day !== today) save.daily = { day: today, best: 0, done: false }
  save.daily.best = Math.max(save.daily.best, score)
  const firstToday = goalMet && !save.daily.done
  if (firstToday) {
    save.daily.done = true
    save.streak = { last: today, days: save.streak.days + 1 }
  }
  return { firstToday }
}

/** Merges ever made, those in jars left waiting among them: a child of short visits is on the way to the next look all the time. */
export const totalMerges = (save: SaveData): number => JAR_KEYS.reduce((n, key) => n + (save.kept[key]?.game.stats.merges ?? 0), save.merges)

/** Days today's goal was met, ever. */
export const daysMet = (save: SaveData): number => save.streak.days

/** The set of goals a jar shows now, and its stars in it. */
export const goalSet = (save: SaveData, jar: JarId): number => setOf(starsOf(save, jar))
export const setStars = (save: SaveData, jar: JarId): number => starsIn(starsOf(save, jar), goalSet(save, jar))

/** A run this short was a hard one; this many in a row and the parasol is kinder. */
export const SHORT_RUN = 110
export function easeOf(save: SaveData): number {
  return Math.min(1, Math.max(0, save.short - 1) / 3)
}

/** The jar kept under a key, if its run can still be carried on. A daily jar is carried on only as its own day's: name the day. */
export function keptJar(save: SaveData, key: JarKey, day = ""): Kept | null {
  const kept = save.kept[key]
  if (!kept || kept.turn !== (save.turns[key] ?? 0)) return null
  if (key === "daily" && kept.day !== day) return null
  return kept
}

/** The day of a daily jar left in the middle, today's or an earlier one; or null. */
export function keptDaily(save: SaveData): string | null {
  const day = save.kept.daily?.day ?? ""
  return day !== "" && keptJar(save, "daily", day) ? day : null
}
