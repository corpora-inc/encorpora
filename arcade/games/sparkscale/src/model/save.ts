// The save: the place, the mountains, the book and the decor, as plain JSON
// well under the host's 32 KB. Read defensively (a save from another version,
// or a damaged one, never breaks the game and never throws), and merged when
// two devices both saved: the further-along place wins, and the collections
// (dragons met, decor bought, records) keep the best of both.

import { SPECIES } from "./dragons.ts"
import { CHARMS, GEYSERS, leastScales, STATIONS } from "./economy.ts"
import { SCRUBS, SLEEPER_AT, SLEEPER_PARTS } from "./places.ts"
import { emptyCounts, GOAL_KINDS, type Goal, type SessionCounts } from "./goals.ts"
import { found, WINGS } from "./wings.ts"
import { MOST_PEARLS, MOVE_SECONDS, newRun, newState, PACE_LEAST, type Run, type State } from "./state.ts"

/**
 * 1: the first families' saves. 2: the Great Sleeper and the Moon, and prices
 * that keep pace with the mountains. A save from before loads as it is: its
 * levels, pearls and pearls earned stay, so a place already grown far can move
 * on at once, to a mountain on the new prices. 3: some stations need more
 * otters than others; a line from before is given them, so it is no slower
 * than it was left. The goals under way are kept.
 */
export const SAVE_VERSION = 3

export type Decor = { roof: string; lantern: string; pip: string }

export type SaveData = {
  v: number
  /** When the save was written, by the device's clock (ms): away time counts from here. */
  t: number
  /** When it was last written at all: `t` stays behind while pearls earned away wait to be taken. */
  w: number
  state: State
  decor: Decor
  /** Skus bought, as the game last heard (the host's record wins where it has one). */
  own: string[]
  /** Things a child has been shown once (bits). */
  seen: number
}

export const defaultDecor = (): Decor => ({ roof: "cedar", lantern: "paper", pip: "teal" })

export const emptySave = (seed = 1): SaveData => ({ v: SAVE_VERSION, t: 0, w: 0, state: newState(seed), decor: defaultDecor(), own: [], seen: 0 })

const num = (v: unknown, max = MOST_PEARLS) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0)
const int = (v: unknown, max = 1e9) => Math.floor(num(v, max))
const str = (v: unknown, fallback: string) => (typeof v === "string" && /^[a-z0-9-]{0,32}$/.test(v) ? v : fallback)
const strs = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, 64) : [])
const obj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const nums = (v: unknown, length: number, max: number, round: boolean): number[] => {
  const a = Array.isArray(v) ? v : []
  return Array.from({ length }, (_, i) => (round ? int(a[i], max) : num(a[i], max)))
}

/** Levels and crews end here: past any a child can reach, short of where numbers break. */
const MOST_LEVELS = 2000

function readRun(v: unknown, version: number): Run {
  const run = newRun()
  const d = obj(v)
  if (!d) return run
  run.pearls = num(d["pearls"])
  run.earned = Math.max(num(d["earned"]), run.pearls)
  run.lv = nums(d["lv"], STATIONS.length, MOST_LEVELS, true)
  // The Soak Pool is always open.
  run.lv[0] = Math.max(1, run.lv[0] as number)
  // A station opens only after the one before it.
  for (let i = 1; i < run.lv.length; i++) if ((run.lv[i - 1] as number) <= 0) run.lv[i] = 0
  run.ot = nums(d["ot"], STATIONS.length, MOST_LEVELS, true).map((n, i) => ((run.lv[i] as number) > 0 ? Math.min(MOST_LEVELS, n * (version < 3 ? (STATIONS[i] as (typeof STATIONS)[number]).need : 1)) : 0))
  run.bought = nums(d["bought"], STATIONS.length, MOST_LEVELS, true)
  run.gl = nums(d["gl"], GEYSERS.length, MOST_LEVELS, true)
  for (let g = 1; g < run.gl.length; g++) if ((run.gl[g - 1] as number) <= 0) run.gl[g] = 0
  run.gf = nums(d["gf"], GEYSERS.length, 0.999, false)
  run.wl = nums(d["wl"], WINGS.length, MOST_LEVELS, true)
  run.rush = 0
  run.hurry = 0
  run.toll = d["toll"] === undefined ? 1 : Math.max(PACE_LEAST, num(d["toll"], 1e60))
  run.pace = d["pace"] === undefined ? 1 : Math.max(PACE_LEAST, num(d["pace"], 1))
  // Friends of one kind add up since the third version. A mountain begun before keeps its pay as it was, and its prices.
  run.once = version < 3 || d["once"] === true
  // An older save does not say how long: as long as a mountain should take, so the next asks no more and no less for it.
  run.played = d["played"] === undefined ? MOVE_SECONDS : num(d["played"], 1e9)
  return run
}

/** The goals under way and what has been done toward them; anything odd in them, and a visit begins with new ones. */
function readGoals(s: State, st: Record<string, unknown>): void {
  s.goals = []
  const list = Array.isArray(st["goals"]) ? st["goals"].map(obj) : []
  const counts = obj(st["counts"])
  if (list.length === 0 || list.length > 3 || !counts) return
  const goals: Goal[] = []
  for (const g of list) {
    const kind = g ? GOAL_KINDS.find((k) => k === g["kind"]) : undefined
    const at = g && typeof g["at"] === "number" && Number.isInteger(g["at"]) ? g["at"] : -2
    const places = kind === "open" || kind === "milestone" || kind === "crew" || kind === "look" ? STATIONS.length : kind === "geyser" ? GEYSERS.length : kind === "garden" || kind === "grow" ? WINGS.length : 0
    if (!g || !kind || (places > 0 ? at < 0 || at >= places : at !== -1)) return
    goals.push({ kind, at, target: Math.max(1, num(g["target"])), from: num(g["from"]), reward: num(g["reward"]), done: g["done"] === true })
  }
  s.goals = goals
  for (const k of Object.keys(s.counts) as (keyof SessionCounts)[]) s.counts[k] = num(counts[k])
  s.counts.sets = Math.max(1, int(counts["sets"], 99))
}

/** Whatever came back from the host, as a save. Anything unreadable is dropped, never thrown on. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  const d = obj(data)
  if (!d) return save
  save.t = num(d["t"], 8.64e15)
  save.w = num(d["w"], 8.64e15) || save.t
  save.seen = int(d["seen"], 2 ** 30)
  save.own = strs(d["own"])
  const decor = obj(d["decor"])
  if (decor) save.decor = { roof: str(decor["roof"], "cedar"), lantern: str(decor["lantern"], "paper"), pip: str(decor["pip"], "teal") }
  const st = obj(d["state"])
  if (!st) return save
  const s = save.state
  s.run = readRun(st["run"], typeof d["v"] === "number" ? d["v"] : 0)
  s.mountain = int(st["mountain"], 100000)
  // Scales are what the mountains gave and are never lost: no cap a child can reach
  // (a cap of 1e15 once took them back after the twelfth), and never fewer than
  // the moves made must have brought.
  const least = leastScales(s.mountain)
  s.scales = Math.max(least, Math.min(least * 1e9 + 1e9, Math.floor(num(st["scales"]))))
  const charms = obj(st["charms"])
  if (charms) for (const c of CHARMS) if (int(charms[c.id], 99) > 0) s.charms[c.id] = int(charms[c.id], 99)
  const book = obj(st["book"])
  if (book) for (const sp of SPECIES) if (num(book[sp.id]) > 0) s.book[sp.id] = num(book[sp.id])
  s.nests = (Array.isArray(st["nests"]) ? (st["nests"] as unknown[]) : []).slice(0, 12).map((n) => {
    const id = str(n, "")
    return SPECIES.some((sp) => sp.id === id) && (s.book[id] ?? 0) >= 1 ? id : ""
  })
  // A friend lives in one nest at a time.
  s.nests = s.nests.map((id, i) => (id !== "" && s.nests.indexOf(id) !== i ? "" : id))
  const life = obj(st["life"])
  if (life) {
    s.life.earned = num(life["earned"])
    s.life.dragons = num(life["dragons"])
    s.life.goals = int(life["goals"])
    s.life.visitors = int(life["visitors"])
    s.life.crates = int(life["crates"])
    s.life.eruptions = int(life["eruptions"])
    s.life.best = num(life["best"])
  }
  const visitor = obj(st["visitor"])
  const vid = visitor ? str(visitor["species"], "") : ""
  s.visitor = SPECIES.some((sp) => sp.id === vid && sp.rare) ? { species: vid } : null
  s.visitorIn = Math.min(600, num(st["visitorIn"], 600)) || 60
  // A garden place is open only where it has been found.
  s.run.wl = s.run.wl.map((lv, w) => (found(WINGS[w] as (typeof WINGS)[number], s.mountain) ? lv : 0))
  s.festival = 0
  s.fireworks = 0
  s.festivalIn = Math.min(600, num(st["festivalIn"], 600)) || 60
  s.wish = st["wish"] === true
  s.wishIn = Math.min(600, num(st["wishIn"], 600)) || 60
  s.crate = st["crate"] === true
  s.crateIn = Math.min(600, num(st["crateIn"], 600)) || 120
  s.great = Math.min(int(st["great"]), Math.max(0, Math.min(SLEEPER_PARTS.length, s.mountain - SLEEPER_AT + 1)))
  s.scrub = int(st["scrub"], SCRUBS - 1)
  // The Moon is the move after the Sleeper woke: on a mountain already reached, or the next.
  const moon = int(st["moon"], 100001)
  s.moon = s.great >= SLEEPER_PARTS.length ? (moon > SLEEPER_AT && moon <= s.mountain + 1 ? moon : s.mountain + 1) : 0
  s.seed = (int(st["seed"], 4294967295) >>> 0) || 1
  readGoals(s, st)
  return save
}

/** The save as the host keeps it: a deep copy, numbers rounded so it stays small. */
export function writeSave(save: SaveData, now: number, written = now): SaveData {
  const copy = JSON.parse(JSON.stringify(save)) as SaveData
  copy.v = SAVE_VERSION
  copy.t = now
  copy.w = Math.max(now, written)
  const s = copy.state
  // Goals all done are not kept: a visit begins with new ones.
  if (s.goals.every((g) => g.done)) {
    s.goals = []
    s.counts = emptyCounts()
  }
  s.run.rush = 0
  s.run.hurry = 0
  for (const [k, v] of Object.entries(s.book)) s.book[k] = v < 1000 ? Math.round(v * 100) / 100 : Math.round(v)
  s.run.gf = s.run.gf.map((f) => Math.round(f * 1000) / 1000)
  return copy
}

/** Whether `a` is further along than `b`: mountains first, then pearls ever earned. Two numbers, not one sum: a sum would lose the pearls in its rounding. */
export const further = (a: SaveData, b: SaveData): boolean => (a.state.mountain !== b.state.mountain ? a.state.mountain > b.state.mountain : a.state.life.earned > b.state.life.earned)

/** Two saves of one child (another device saved first): the further place, with both collections. */
export function mergeSaves(mine: SaveData, theirs: SaveData): SaveData {
  const lead = further(theirs, mine) ? theirs : mine
  const out: SaveData = JSON.parse(JSON.stringify(lead)) as SaveData
  const a = mine.state
  const b = theirs.state
  for (const sp of SPECIES) {
    const v = Math.max(a.book[sp.id] ?? 0, b.book[sp.id] ?? 0)
    if (v > 0) out.state.book[sp.id] = v
  }
  // Scales and charms come with the place that leads: one move gives one charm.
  const la = a.life
  const lb = b.life
  out.state.life = {
    earned: Math.max(la.earned, lb.earned),
    dragons: Math.max(la.dragons, lb.dragons),
    goals: Math.max(la.goals, lb.goals),
    visitors: Math.max(la.visitors, lb.visitors),
    crates: Math.max(la.crates, lb.crates),
    eruptions: Math.max(la.eruptions, lb.eruptions),
    best: Math.max(la.best, lb.best),
  }
  out.own = [...new Set([...mine.own, ...theirs.own])]
  out.seen = mine.seen | theirs.seen
  out.decor = { ...mine.decor }
  out.t = Math.max(mine.t, theirs.t)
  out.w = Math.max(mine.w, theirs.w)
  return out
}
