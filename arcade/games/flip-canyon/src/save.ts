// The save: stars, best times, compact ghosts, owned paints and wheels,
// stickers from chests, what is selected. Plain JSON within the kit's 32 KB.
//
// A save from another device can be newer than ours (the store is refused
// as stale): merge the two, keeping the better of each, and store again.

import { LEVELS } from "./levels.ts"
import { decodeTape, encodeTape, PHYSICS_VERSION, type Tape } from "./sim/tape.ts"

export type LevelSave = {
  /** Stars, 0 to 3. */
  s: number
  /** Best time in ticks (120 a second). */
  t: number
  /** The physics the best time was driven under. A time from other physics is beaten by any finish. */
  tv?: number
  /** The best run's tape, its physics version, and how it looked. */
  g?: string
  gv?: number
  gc?: string
  gp?: string
  gw?: string
  gd?: string
  gb?: number
}

export type SaveData = {
  v: 1
  lv: Record<string, LevelSave>
  car: string
  paint: string
  wheels: string
  decal: string
  own: string[]
  decals: string[]
  /** Hints already shown, as bits. */
  hint: number
  /** A start boost won from a chest, waiting for the next level. */
  boost: number
  /** Stunts landed, ever: flips and perfect landings. Stickers are earned by them. */
  stunts: number
  /** Wild canyons finished. The next one is this plus one. Older saves have none. */
  wild: number
  /** Stars won in the wild canyons, and how many the newest gave. */
  wildStars: number
  wildLast: number
  /** A run stopped past a checkpoint: its level, its inputs up to the flag, and what drove it. */
  mid?: MidRun
}

export type MidRun = { i: number; g: string; gv: number; gc: string; gb: number; n: number }

/** Where the wild canyons' indexes start (src/wild.ts). */
export const WILD_BASE = 1000

export const SAVE_LIMIT = 32 * 1024
/** Leave room under the limit; ghosts are dropped longest first to fit. */
const SAVE_BUDGET = 30 * 1024

export function emptySave(): SaveData {
  return { v: 1, lv: {}, car: "scout", paint: "tomato", wheels: "classic", decal: "none", own: [], decals: ["none"], hint: 0, boost: 0, stunts: 0, wild: 0, wildStars: 0, wildLast: 0 }
}

const str = (value: unknown, fallback: string, max = 24) => (typeof value === "string" && value.length <= max ? value : fallback)
const num = (value: unknown, fallback: number, lo: number, hi: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(lo, Math.min(hi, value)) : fallback
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((x): x is string => typeof x === "string" && x.length <= 32).slice(0, 64) : [])

/** Read whatever was stored, keeping only what makes sense. Never throws. */
export function readSave(raw: unknown): SaveData {
  const save = emptySave()
  if (typeof raw !== "object" || raw === null) return save
  const data = raw as Record<string, unknown>
  const levels = data["lv"]
  if (typeof levels === "object" && levels !== null) {
    for (const [key, value] of Object.entries(levels as Record<string, unknown>)) {
      const index = Number(key)
      if (!Number.isInteger(index) || index < 0 || index >= LEVELS.length) continue
      if (typeof value !== "object" || value === null) continue
      const v = value as Record<string, unknown>
      const stars = num(v["s"], 0, 0, 3)
      const ticks = num(v["t"], 0, 0, 1e7)
      if (stars <= 0 || ticks <= 0) continue
      const level: LevelSave = { s: Math.round(stars), t: Math.round(ticks) }
      // Saves from before times kept their version: the ghost's version stands for it.
      const version = Number.isSafeInteger(v["tv"]) ? v["tv"] : Number.isSafeInteger(v["gv"]) ? v["gv"] : undefined
      if (typeof version === "number") level.tv = version
      if (typeof v["g"] === "string" && v["gv"] === PHYSICS_VERSION && decodeTape(v["g"]) !== null) {
        level.g = v["g"]
        level.gv = PHYSICS_VERSION
        level.gc = str(v["gc"], "scout")
        level.gp = str(v["gp"], "tomato")
        level.gw = str(v["gw"], "classic")
        level.gd = str(v["gd"], "none")
        level.gb = num(v["gb"], 0, 0, 5)
      }
      save.lv[String(index)] = level
    }
  }
  save.car = str(data["car"], save.car)
  save.paint = str(data["paint"], save.paint)
  save.wheels = str(data["wheels"], save.wheels)
  save.decal = str(data["decal"], save.decal)
  save.own = [...new Set(strings(data["own"]))]
  save.decals = [...new Set(["none", ...strings(data["decals"])])]
  save.hint = Math.round(num(data["hint"], 0, 0, 1 << 20))
  save.boost = num(data["boost"], 0, 0, 5)
  save.stunts = Math.round(num(data["stunts"], 0, 0, 1e6))
  save.wild = Math.round(num(data["wild"], 0, 0, 1e6))
  // One star each for canyons finished before stars were kept.
  save.wildStars = Math.round(num(data["wildStars"], save.wild, save.wild, 3e6))
  save.wildLast = save.wild > 0 ? Math.round(num(data["wildLast"], 1, 1, 3)) : 0
  const mid = data["mid"]
  if (typeof mid === "object" && mid !== null) {
    const m = mid as Record<string, unknown>
    const i = m["i"]
    const known = Number.isSafeInteger(i) && (i as number) >= 0 && ((i as number) < LEVELS.length || ((i as number) > WILD_BASE && (i as number) <= WILD_BASE + save.wild + 1))
    if (known && m["gv"] === PHYSICS_VERSION && typeof m["g"] === "string" && m["g"].length < 8000 && decodeTape(m["g"]) !== null) {
      save.mid = { i: i as number, g: m["g"], gv: PHYSICS_VERSION, gc: str(m["gc"], "scout"), gb: num(m["gb"], 0, 0, 5), n: Math.round(num(m["n"], 1, 1, 999)) }
    }
  }
  return save
}

/** The better of two saves: more stars, faster times with their ghosts, everything owned. Ours wins on choices. */
export function mergeSaves(ours: SaveData, theirs: SaveData): SaveData {
  const merged: SaveData = { ...ours, lv: {}, own: [...new Set([...ours.own, ...theirs.own])], decals: [...new Set([...ours.decals, ...theirs.decals])] }
  const keys = new Set([...Object.keys(ours.lv), ...Object.keys(theirs.lv)])
  for (const key of keys) {
    const a = ours.lv[key]
    const b = theirs.lv[key]
    if (!a || !b) {
      merged.lv[key] = { ...(a ?? b) } as LevelSave
      continue
    }
    // A time from the current physics beats one from any other; then the faster.
    const current = (l: LevelSave) => l.tv === PHYSICS_VERSION
    const better = current(a) !== current(b) ? (current(a) ? a : b) : a.t <= b.t ? a : b
    merged.lv[key] = { ...better, s: Math.max(a.s, b.s) }
  }
  merged.hint = ours.hint | theirs.hint
  merged.boost = Math.max(ours.boost, theirs.boost)
  merged.stunts = Math.max(ours.stunts, theirs.stunts)
  const further = theirs.wild > ours.wild || (theirs.wild === ours.wild && theirs.wildStars > ours.wildStars) ? theirs : ours
  merged.wild = further.wild
  merged.wildLast = further.wildLast
  merged.wildStars = Math.max(ours.wildStars, theirs.wildStars)
  return merged
}

/** Record a finish. Returns whether it was a new best time: faster, or the first under this physics. */
export function recordFinish(
  save: SaveData,
  index: number,
  stars: number,
  ticks: number,
  ghost: { tape: Tape; car: string; paint: string; wheels: string; decal: string; boost: number },
): boolean {
  const key = String(index)
  const old = save.lv[key]
  const best = !old || old.tv !== PHYSICS_VERSION || ticks < old.t
  if (best) {
    save.lv[key] = {
      s: Math.max(stars, old?.s ?? 0),
      t: ticks,
      tv: PHYSICS_VERSION,
      g: encodeTape(ghost.tape),
      gv: PHYSICS_VERSION,
      gc: ghost.car,
      gp: ghost.paint,
      gw: ghost.wheels,
      gd: ghost.decal,
      gb: ghost.boost,
    }
  } else if (old) {
    old.s = Math.max(old.s, stars)
  }
  return best
}

/** Fit under the budget by dropping the longest ghosts first; stars and times always stay. */
export function fitSave(save: SaveData): SaveData {
  let text = JSON.stringify(save)
  if (text.length <= SAVE_BUDGET) return save
  const copy: SaveData = { ...save, lv: Object.fromEntries(Object.entries(save.lv).map(([k, v]) => [k, { ...v }])) }
  const withGhosts = Object.values(copy.lv)
    .filter((level) => level.g)
    .sort((a, b) => (b.g?.length ?? 0) - (a.g?.length ?? 0))
  for (const level of withGhosts) {
    delete level.g
    delete level.gv
    delete level.gc
    delete level.gp
    delete level.gw
    delete level.gd
    delete level.gb
    text = JSON.stringify(copy)
    if (text.length <= SAVE_BUDGET) break
  }
  return copy
}

export function recordsOf(save: SaveData): Record<number, { stars: number; ticks: number }> {
  const records: Record<number, { stars: number; ticks: number }> = {}
  for (const [key, level] of Object.entries(save.lv)) records[Number(key)] = { stars: level.s, ticks: level.t }
  return records
}
