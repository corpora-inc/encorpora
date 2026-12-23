// The save: stars, best times, compact ghosts, owned paints and wheels,
// stickers from chests, what is selected. Plain JSON within the kit's 32 KB.
//
// A save from another device can be newer than ours (the store is refused
// as stale): merge the two, keeping the better of each, and store again.

import { choice, defineSave, field, flags, keys, readObject, type SaveOf, tally } from "../../../parts/save/index.ts"
import { LEVELS } from "./levels.ts"
import { GATE_RISE } from "./sim/sim.ts"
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
  /** Times turned back at a gate before the best run began: its replay needs them. */
  gm?: number
}

export type MidRun = {
  i: number
  g: string
  gv: number
  gc: string
  gb: number
  n: number
  /** Times turned back at a gate before this run began. */
  m: number
}

/** The physics and the roads before these. A run left at a flag then may still stand in the same place now. */
export const BEFORE = PHYSICS_VERSION - 1

/** Where the wild canyons' indexes start (src/wild.ts). */
export const WILD_BASE = 1000

export const SAVE_LIMIT = 32 * 1024
/** Leave room under the limit; ghosts are dropped longest first to fit. */
const SAVE_BUDGET = 30 * 1024

const str = (value: unknown, fallback: string, max = 24) => (typeof value === "string" && value.length <= max ? value : fallback)
const num = (value: unknown, fallback: number, lo: number, hi: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(lo, Math.min(hi, value)) : fallback

const readLevel = (value: unknown): LevelSave | null => {
  const v = readObject(value)
  const stars = num(v?.["s"], 0, 0, 3)
  const ticks = num(v?.["t"], 0, 0, 1e7)
  if (!v || stars <= 0 || ticks <= 0) return null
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
    const misses = Math.round(num(v["gm"], 0, 0, GATE_RISE))
    if (misses > 0) level.gm = misses
  }
  return level
}

/** A time from the current physics beats one from any other; then the faster. The most stars stay. */
const betterLevel = (a: LevelSave, b: LevelSave): LevelSave => {
  const current = (l: LevelSave) => l.tv === PHYSICS_VERSION
  const better = current(a) !== current(b) ? (current(a) ? a : b) : a.t <= b.t ? a : b
  return { ...better, s: Math.max(a.s, b.s) }
}

const levels = field<Record<string, LevelSave>>({
  empty: () => ({}),
  read: (value) => {
    const out: Record<string, LevelSave> = {}
    for (const [key, row] of Object.entries(readObject(value) ?? {})) {
      const index = Number(key)
      const level = Number.isInteger(index) && index >= 0 && index < LEVELS.length ? readLevel(row) : null
      if (level) out[String(index)] = level
    }
    return out
  },
  merge: (a, b) => {
    const out: Record<string, LevelSave> = {}
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const [x, y] = [a[key], b[key]]
      out[key] = x && y ? betterLevel(x, y) : ({ ...(x ?? y) } as LevelSave)
    }
    return out
  },
})

/** What is spent or let go of here and untouched there stays spent (`reconcile`); if both changed it, the more. */
const amount = (most: number) => field<number>({ empty: () => 0, read: (v) => num(v, 0, 0, most), merge: Math.max })

const midRun = field<MidRun | null>({
  empty: () => null,
  read: (value) => {
    const m = readObject(value)
    const i = m?.["i"]
    if (!m || !Number.isSafeInteger(i) || (i as number) < 0 || ((i as number) >= LEVELS.length && (i as number) <= WILD_BASE)) return null
    // One from the roads before these is kept until Play has tried it on the new one (`LevelRun`).
    const gv = m["gv"]
    if ((gv !== PHYSICS_VERSION && gv !== BEFORE) || typeof m["g"] !== "string" || m["g"].length >= 8000 || decodeTape(m["g"]) === null) return null
    return { i: i as number, g: m["g"], gv, gc: str(m["gc"], "scout"), gb: num(m["gb"], 0, 0, 5), n: Math.round(num(m["n"], 1, 1, 999)), m: Math.round(num(m["m"], 0, 0, GATE_RISE)) }
  },
  merge: (mine) => mine,
})

/** Things won, by name, that no card has shown yet. */
const names = field<string[]>({
  ...keys(),
  read: (v) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 40))].slice(0, 40) : []),
})

export const SAVE = defineSave({
  version: 1,
  fields: {
    lv: levels,
    car: choice("scout"),
    paint: choice("tomato"),
    wheels: choice("classic"),
    decal: choice("none"),
    own: keys(64),
    decals: field<string[]>({ empty: () => ["none"], read: (v) => [...new Set(["none", ...keys(64).read(v)])], merge: (a, b) => [...new Set([...a, ...b])] }),
    /** Hints already shown, as bits. */
    hint: flags(),
    /** A start boost won from a chest, waiting for the next level. */
    boost: amount(5),
    /** Stunts landed, ever: flips and perfect landings. Stickers are earned by them. */
    stunts: tally(1e6),
    /** Wild canyons finished. The next one is this plus one. Older saves have none. */
    wild: tally(1e6),
    /** Stars won in the wild canyons, and how many the newest gave. */
    wildStars: tally(3e6),
    wildLast: tally(3),
    /** Times turned back at a flip gate since the last one opened: the help goes on from there, tomorrow too. */
    miss: amount(GATE_RISE),
    /** What was won and not yet shown to the child. */
    news: names,
    /** A run stopped past a checkpoint: its level, its inputs up to the flag, and what drove it. `null`, not `undefined`: the host takes plain JSON only. */
    mid: midRun,
  },
  join: (out, mine, theirs) => {
    const further = theirs.wild > mine.wild || (theirs.wild === mine.wild && theirs.wildStars > mine.wildStars) ? theirs : mine
    out.wild = further.wild
    out.wildLast = further.wildLast
  },
})
export type SaveData = SaveOf<typeof SAVE>

export const emptySave = (): SaveData => SAVE.empty()

/** Read whatever was stored, keeping only what makes sense. Never throws. */
export function readSave(raw: unknown): SaveData {
  const save = SAVE.read(raw)
  // One star each for canyons finished before stars were kept.
  save.wildStars = Math.max(save.wildStars, save.wild)
  save.wildLast = save.wild > 0 ? Math.max(1, save.wildLast) : 0
  if (save.mid && save.mid.i > WILD_BASE + save.wild + 1) save.mid = null
  return save
}

/** The better of two saves: more stars, faster times with their ghosts, everything owned. Ours wins on choices. */
export const mergeSaves = (ours: SaveData, theirs: SaveData): SaveData => SAVE.merge(ours, theirs)

/** Record a finish. Returns whether it was a new best time: faster, or the first under this physics. */
export function recordFinish(
  save: SaveData,
  index: number,
  stars: number,
  ticks: number,
  ghost: { tape: Tape; car: string; paint: string; wheels: string; decal: string; boost: number; misses?: number },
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
      ...(ghost.misses ? { gm: ghost.misses } : {}),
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
    delete level.gm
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
