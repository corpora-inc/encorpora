// The save: wins by kind of puzzle, seeds, today's puzzles, what is worn and
// chosen, and every puzzle left open. Plain JSON, read defensively (a damaged
// or newer save never breaks the game), merged field by field when two
// devices both saved.

import { KINDS, type Kind, kindKey, tiersOf } from "./core/bank.ts"
import { BY_DAY, VISITORS } from "./core/visitors.ts"
import { DAY_PLANT, PLANTS } from "./core/plants.ts"
import type { GameData, Play } from "./core/play.ts"
import { PATTERNS, type Pattern, SIZES, type Size } from "./core/shape.ts"
import type { Tier } from "./core/teach.ts"

/** Where an open puzzle is kept: one for each size, and today's three. */
export type Slot = "4" | "6" | "9" | "d4" | "d6" | "d9"
export const SLOTS: readonly Slot[] = ["4", "6", "9", "d4", "d6", "d9"]

/** A puzzle left open: what names it, and the board. */
export type Open = { kind: Kind; turn: number; salt: number; date: string; at: number; game: GameData; /** It was put aside once: its turn has passed. */ late?: boolean }
/** What names one puzzle of the child's own walk. */
export const openId = (o: Pick<Open, "kind" | "turn" | "salt" | "date">): string => (o.date ? `${o.date}-${o.kind.size}` : `${o.kind.size}-${o.salt}-${o.turn}`)
/** Puzzles left half done for another kind wait here, the latest first. */
export const ASIDE_MAX = 16
/** What the waiting puzzles may take of the 32 KB the host holds for one game. */
const ASIDE_BYTES = 26_000
/**
 * As many as the host can hold, the first ones first. Sixteen full of notes fit,
 * and today's three as well; and a great many more as they usually are. So one is let go
 * only by the child (`Seam.crowded`), and two devices' lists are kept whole.
 */
export function kept(list: readonly Open[]): Open[] {
  let room = ASIDE_BYTES
  return list.filter((o) => {
    room -= JSON.stringify(o).length + 1
    return room >= 0
  })
}
export const GONE_MAX = 24

export type Prefs = {
  size: Size
  tier: Record<string, Tier>
  pattern: Record<string, Pattern>
  /** Pictures on the small boards. */
  pics: boolean
  /** The lark points out a number that does not belong. Off by default. */
  tell: boolean
  /** Notes fill themselves. */
  auto: boolean
}

export type SaveData = {
  v: 1
  /** This child's own walk through the bank. */
  salt: number
  /** By size, the number of the puzzle to play now: one more when it is won or left for another. */
  turn: Record<string, number>
  wins: Record<string, number>
  /** Wins with no number put in by the lark. */
  solo: number
  seeds: number
  daily: { date: string; done: number; days: number; months: Record<string, number> }
  own: string[]
  gifts: string[]
  eggs: number
  seen: number
  bird: string
  garden: string
  pics: string
  prefs: Prefs
  open: Partial<Record<Slot, Open>>
  aside: Open[]
  /** What has been earned and no card has named yet. */
  unnamed: string[]
  /** Work done toward the next egg, in seeds. */
  toEgg: number
  /** Days of play on which a visitor called, and the last of them. */
  met: { date: string; n: number }
  /** Everyone who has come to live in the garden. Whatever is changed later, they stay. */
  guests: string[]
  /** Clovers, by kind of puzzle: boards tapped through, by hints or by trying keys. */
  clover: Record<string, number>
  /** The last day on which such a board grew its bed. */
  shared: string
  /** How easily one size has been going (`eased`). */
  ease: { size: Size; n: number }
  /** 0 to 4: how much the child has lately leaned on the bird. From 2, puzzles begin with a few squares planted. */
  lean: number
  /** Puzzles that waited and were then won or given up: they do not come back from another device. */
  gone: string[]
}

export const emptySave = (salt = 0): SaveData => ({
  v: 1,
  salt,
  turn: {},
  wins: {},
  solo: 0,
  seeds: 0,
  daily: { date: "", done: 0, days: 0, months: {} },
  own: [],
  gifts: [],
  eggs: 0,
  seen: 0,
  bird: "lark",
  garden: "morning",
  pics: "flowers",
  prefs: { size: 4, tier: {}, pattern: {}, pics: true, tell: false, auto: false },
  open: {},
  aside: [],
  gone: [],
  unnamed: [],
  toEgg: 0,
  met: { date: "", n: 0 },
  guests: [],
  clover: {},
  shared: "",
  ease: { size: 4, n: 0 },
  lean: 0,
})

const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const int = (v: unknown, max = 1e9): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
const word = (v: unknown, fallback: string): string => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
const words = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, 64) : [])
const day = (v: unknown): string => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "")
const isSize = (v: unknown): v is Size => SIZES.includes(v as Size)
const isPattern = (v: unknown): v is Pattern => PATTERNS.includes(v as Pattern)

function readOpen(v: unknown): Open | null {
  const o = obj(v)
  const k = obj(o["kind"])
  const kind = KINDS.find((x) => x.size === k["size"] && x.pattern === k["pattern"] && x.tier === k["tier"])
  const g = obj(o["game"])
  if (!kind || typeof g["v"] !== "string") return null
  return { kind, turn: int(o["turn"]), salt: int(o["salt"], 0xffffffff), date: day(o["date"]), at: int(o["at"], 1e15), game: g as unknown as GameData, ...(o["late"] === true ? { late: true } : {}) }
}

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const d = obj(data)
  const save = emptySave(int(d["salt"], 0xffffffff))
  const turn = obj(d["turn"])
  for (const n of SIZES) if (turn[n] !== undefined) save.turn[n] = int(turn[n])
  const wins = obj(d["wins"])
  for (const p of PLANTS) if (int(wins[p.key]) > 0) save.wins[p.key] = int(wins[p.key], 1e6)
  save.solo = int(d["solo"])
  save.seeds = int(d["seeds"])
  const daily = obj(d["daily"])
  save.daily = { date: day(daily["date"]), done: int(daily["done"], 7), days: int(daily["days"], 99999), months: {} }
  for (const [m, bits] of Object.entries(obj(daily["months"])).sort().slice(-3)) if (/^\d{4}-\d{2}$/.test(m)) save.daily.months[m] = int(bits, 0x7fffffff)
  save.own = words(d["own"])
  save.gifts = words(d["gifts"])
  save.eggs = int(d["eggs"])
  save.seen = int(d["seen"], 2 ** 30)
  save.bird = word(d["bird"], save.bird)
  save.garden = word(d["garden"], save.garden)
  save.pics = word(d["pics"], save.pics)
  const p = obj(d["prefs"])
  const prefs = save.prefs
  if (isSize(p["size"])) prefs.size = p["size"]
  for (const n of SIZES) {
    const pattern = obj(p["pattern"])[n]
    if (isPattern(pattern) && tiersOf(n, pattern).length > 0) prefs.pattern[n] = pattern
    const tier = int(obj(p["tier"])[n], 5)
    if (tier > 0) prefs.tier[n] = tier as Tier
  }
  if (typeof p["pics"] === "boolean") prefs.pics = p["pics"]
  prefs.tell = p["tell"] === true
  prefs.auto = p["auto"] === true
  const open = obj(d["open"])
  for (const slot of SLOTS) {
    const o = readOpen(open[slot])
    if (o && `${o.date ? "d" : ""}${o.kind.size}` === slot) save.open[slot] = o
  }
  if (Array.isArray(d["aside"])) save.aside = kept(d["aside"].map(readOpen).filter((o): o is Open => o !== null))
  save.unnamed = words(d["unnamed"])
  save.toEgg = int(d["toEgg"], 1000)
  const met = obj(d["met"])
  save.met = { date: day(met["date"]), n: int(met["n"], 9999) }
  save.guests = words(d["guests"])
  const clover = obj(d["clover"])
  for (const p of PLANTS) if (int(clover[p.key]) > 0) save.clover[p.key] = int(clover[p.key], 1e6)
  save.shared = day(d["shared"])
  const ease = obj(d["ease"])
  if (isSize(ease["size"])) save.ease = { size: ease["size"], n: int(ease["n"], 9999) }
  save.lean = int(d["lean"], LEAN_MAX)
  save.gone = words(d["gone"]).slice(-GONE_MAX)
  return save
}

/** Two saves of one child (another device saved first): the better of each, the choices of `mine`. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const out: SaveData = { ...mine, salt: theirs.salt || mine.salt, turn: {}, wins: {}, open: {}, aside: [], gone: [...new Set([...mine.gone, ...theirs.gone])].slice(-GONE_MAX) }
  for (const n of SIZES) out.turn[n] = Math.max(mine.turn[n] ?? 0, theirs.turn[n] ?? 0)
  for (const key of new Set([...Object.keys(mine.wins), ...Object.keys(theirs.wins)])) out.wins[key] = Math.max(mine.wins[key] ?? 0, theirs.wins[key] ?? 0)
  out.solo = Math.max(mine.solo, theirs.solo)
  out.seeds = Math.max(mine.seeds, theirs.seeds)
  const a = mine.daily
  const b = theirs.daily
  const months: Record<string, number> = { ...b.months }
  for (const [m, bits] of Object.entries(a.months)) months[m] = (months[m] ?? 0) | bits
  const later = a.date > b.date ? a : b
  out.daily = { date: later.date, done: a.date === b.date ? a.done | b.done : later.done, days: Math.max(a.days, b.days), months }
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.gifts = [...new Set([...mine.gifts, ...theirs.gifts])]
  out.eggs = Math.max(mine.eggs, theirs.eggs)
  out.seen = mine.seen | theirs.seen
  out.unnamed = [...new Set([...mine.unnamed, ...theirs.unnamed])]
  out.toEgg = Math.max(mine.toEgg, theirs.toEgg)
  out.guests = [...new Set([...mine.guests, ...theirs.guests])]
  out.clover = {}
  for (const key of new Set([...Object.keys(mine.clover), ...Object.keys(theirs.clover)])) out.clover[key] = Math.max(mine.clover[key] ?? 0, theirs.clover[key] ?? 0)
  out.shared = mine.shared > theirs.shared ? mine.shared : theirs.shared
  out.lean = Math.max(mine.lean, theirs.lean)
  out.met = { date: mine.met.date > theirs.met.date ? mine.met.date : theirs.met.date, n: Math.max(mine.met.n, theirs.met.n) }
  for (const slot of SLOTS) {
    // The later of the two, unless a newer puzzle has been started or it has since been won.
    const list = [mine.open[slot], theirs.open[slot]].filter((o): o is Open => o !== undefined && (o.date || o.late ? !out.gone.includes(openId(o)) : o.turn === (out.turn[o.kind.size] ?? 0)))
    const latest = list.sort((x, y) => y.at - x.at)[0]
    if (latest && !(latest.date && latest.date === out.daily.date && out.daily.done & (1 << SIZES.indexOf(latest.kind.size)))) out.open[slot] = latest
  }
  const here = new Set(Object.values(out.open).map(openId))
  for (const o of [...mine.aside, ...theirs.aside].sort((x, y) => y.at - x.at)) {
    if (here.has(openId(o)) || out.gone.includes(openId(o))) continue
    here.add(openId(o))
    out.aside.push(o)
  }
  out.aside = kept(out.aside)
  return out
}

export const winsOf = (save: SaveData, key: string): number => save.wins[key] ?? 0
export const totalWins = (save: SaveData): number => Object.entries(save.wins).reduce((n, [k, w]) => n + (k === DAY_PLANT ? 0 : w), 0)
export const bloomsFound = (save: SaveData): number => PLANTS.filter((p) => winsOf(save, p.key) > 0).length

/** Seeds a win brings: more for a larger and a deeper puzzle, one more for a pattern, one more for finding every number. */
export function seedsFor(kind: Kind, solo: boolean, daily: boolean): number {
  const base = kind.size === 4 ? kind.tier : kind.size === 6 ? kind.tier + 1 : kind.tier * 2 + 1
  return base + (kind.pattern === "plain" ? 0 : 1) + (solo ? 1 : 0) + (daily ? 2 : 0)
}

/** The first win of a day of play: a visitor calls. */
export function called(save: SaveData, date: string): void {
  if (save.met.date === date) return
  let n = save.met.n + 1
  // Whom seeds have brought already does not call again: the next one does.
  while (n < BY_DAY && (VISITORS[n - 1]?.seeds ?? 0) <= save.seeds) n++
  save.met = { date, n }
}

export const LEAN_MAX = 4
/** A puzzle won with a good deal of help, or given up for another, asks for a gentler one; a puzzle won alone, for less of that. Nothing is said about it. */
export function leaned(save: SaveData, helped: number, squares: number): void {
  if (helped >= Math.max(3, squares * 0.2)) save.lean = Math.min(LEAN_MAX, save.lean + 1)
  else if (helped === 0) save.lean = Math.max(0, save.lean - 1)
}
/** How many squares the bird plants before the start of the next puzzle, of `open` empty ones. */
export const plantedFor = (save: SaveData, open: number): number => (save.lean < 2 ? 0 : Math.round(open * 0.14 * (save.lean - 1)))

/** The share of a win's seeds that are the child's: all, where the bird told nothing; and at least one seed always. */
export const shareOf = (play: Pick<Play, "helped" | "own">): number => (play.helped > 0 ? play.own : 1)
/** What a board brings in seeds. One that was only tapped through brings a clover instead (`plantClover`). */
export const paid = (kind: Kind, play: Pick<Play, "helped" | "own" | "worked">, daily: boolean): number => (play.worked ? Math.max(1, Math.round(seedsFor(kind, play.helped === 0, daily) * shareOf(play))) : 0)

/** Seconds a square, by size, under which a board went quickly. */
export const QUICK: Readonly<Record<Size, number>> = { 4: 6, 6: 6, 9: 10 }
/** This much ease, and Next leads on. */
export const EASY = 4
/** After a win: how easily this size goes. A clean board (no help, nothing wrong) is one, a quick clean one two. A slip or two changes nothing; a board that was hard work begins the count again, and so does having been led on. */
export function eased(save: SaveData, kind: Kind, play: Pick<Play, "helped" | "wrongs" | "seconds" | "open" | "planted" | "firstTry">): void {
  const so = save.ease.size === kind.size && save.ease.n < EASY ? save.ease.n : 0
  const clean = play.helped === 0 && play.wrongs === 0 && play.planted === 0 && play.firstTry === 1
  const quick = play.seconds <= QUICK[kind.size] * play.open
  const hard = play.helped >= 3 || play.wrongs >= 3 || play.planted > 0
  save.ease = { size: kind.size, n: hard ? 0 : so + (clean ? (quick ? 2 : 1) : 0) }
}

/**
 * A board that was tapped through, by hints or by trying keys, faster than it
 * could be looked at. It leaves something to see and keep all the same: a clover
 * in that kind's bed. The first such board of a day of play grows the bed as
 * well, and brings a seed; doing it over and over is worth no more than a row
 * of clovers. One of today's marks its day, as any finished one does.
 */
export function plantClover(save: SaveData, kind: Kind, date: string, daily = ""): { readonly grew: boolean; readonly firstToday: boolean } {
  const firstToday = markDay(save, kind, daily)
  const key = kindKey(kind)
  save.clover[key] = (save.clover[key] ?? 0) + 1
  if (save.shared === date) return { grew: false, firstToday }
  save.shared = date
  save.wins[key] = winsOf(save, key) + 1
  save.seeds += 1
  return { grew: true, firstToday }
}

/** One of today's is finished: its flower on the calendar, and the day counted once. True for the first of the day. */
function markDay(save: SaveData, kind: Kind, date: string): boolean {
  if (!date) return false
  const first = save.daily.date !== date
  if (first) {
    save.daily = { date, done: 0, days: save.daily.days + 1, months: { ...save.daily.months } }
    save.wins[DAY_PLANT] = winsOf(save, DAY_PLANT) + 1
    const month = date.slice(0, 7)
    save.daily.months[month] = (save.daily.months[month] ?? 0) | (1 << (Number(date.slice(8)) - 1))
    for (const m of Object.keys(save.daily.months).sort().slice(0, -3)) delete save.daily.months[m]
  }
  save.daily.done |= 1 << SIZES.indexOf(kind.size)
  return first
}

export type Won = { readonly seeds: number; readonly wins: number; readonly firstToday: boolean }

/** `own`: the share of the squares the child filled. Seeds follow it, and never fall under one. */
export function recordWin(save: SaveData, kind: Kind, solo: boolean, date: string, own = 1): Won {
  const key = kindKey(kind)
  save.wins[key] = winsOf(save, key) + 1
  if (solo) save.solo += 1
  // Today's own seeds come once: played again, it is a puzzle like any other.
  const again = date !== "" && save.daily.date === date && (save.daily.done & (1 << SIZES.indexOf(kind.size))) !== 0
  const seeds = Math.max(1, Math.round(seedsFor(kind, solo, date !== "" && !again) * own))
  save.seeds += seeds
  const firstToday = markDay(save, kind, date)
  return { seeds, wins: save.wins[key] as number, firstToday }
}

export const doneToday = (save: SaveData, date: string): number => (save.daily.date === date ? save.daily.done : 0)

/** The puzzle Play starts for a size: the child's own choice, or the gentlest. */
export function kindFor(save: SaveData, size: Size, open: (p: Pattern) => boolean): Kind {
  const wish = save.prefs.pattern[size] ?? "plain"
  const pattern = open(wish) && tiersOf(size, wish).length > 0 ? wish : "plain"
  const tiers = tiersOf(size, pattern)
  const tier = save.prefs.tier[size] ?? 1
  return { size, pattern, tier: tiers.includes(tier) ? tier : ([...tiers].reverse().find((t) => t <= tier) ?? (tiers[0] as Tier)) }
}

/** After three wins of a kind on its own, something a little further on that the child has not tried. */
export const READY = 3
export function stepUp(save: SaveData, kind: Kind): Kind | null {
  if (winsOf(save, kindKey(kind)) < READY) return null
  const tiers = tiersOf(kind.size, kind.pattern)
  const harder = tiers.find((t) => t > kind.tier)
  const up: Kind | null = harder ? { ...kind, tier: harder } : kind.size === 9 ? null : { size: kind.size === 4 ? 6 : 9, pattern: "plain", tier: 1 }
  return up && winsOf(save, kindKey(up)) === 0 ? up : null
}

/**
 * Where Next leads a child who only ever taps Next. Most often the same again
 * (null). When a size goes easily (`eased`: two quick clean boards, or four clean ones),
 * the next size, whatever else is still unseen at this one; or on
 * the largest board the next strength; so an old hand is not kept on small
 * boards. For the rest: after three wins, a pattern newly open; after five, the next
 * strength; after eight, with no help lately, the next size; and every third
 * win, the kind at this size they have won least. Never while they lean on the
 * bird. The kind they come from stays a tap away.
 */
export function leadOn(save: SaveData, kind: Kind, open: (p: Pattern) => boolean): Kind | null {
  const wins = winsOf(save, kindKey(kind))
  if (save.lean >= 2) return null
  if (save.ease.size === kind.size && save.ease.n >= EASY) {
    if (kind.size < 9) return { size: kind.size === 4 ? 6 : 9, pattern: "plain", tier: 1 }
    const harder = tiersOf(9, kind.pattern).find((t) => t > kind.tier)
    if (harder) return { ...kind, tier: harder }
  }
  if (wins < READY) return null
  const here = KINDS.filter((k) => k.size === kind.size && open(k.pattern))
  const met = (k: Kind) => winsOf(save, kindKey(k))
  const fresh = here.find((k) => k.pattern !== kind.pattern && here.filter((x) => x.pattern === k.pattern).every((x) => met(x) === 0))
  if (fresh) return fresh
  const up = stepUp(save, kind)
  if (up && up.size === kind.size && wins >= 5) return up
  if (up && up.size !== kind.size && wins >= 8 && save.lean === 0) return up
  if (wins % 3 !== 0) return null
  const top = Math.max(...here.filter((k) => met(k) > 0).map((k) => k.tier))
  const least = here.filter((k) => k.tier <= top).sort((a, b) => met(a) - met(b))[0]
  return least && met(least) < wins ? least : null
}

/** A local calendar day. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}
