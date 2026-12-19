// The save: one small JSON object, read defensively (a save from another
// version or another device never breaks the game), merged when two devices
// both saved, and always well under the kit's 32 KB.

import { type Mission, type MissionKind, startingMissions } from "./missions.ts"
import type { Move } from "./sim/physics.ts"
import { ANIMALS, type AnimalId, PALS, type PalId, PAPERS, type PaperId, SKUS, TRAILS, type TrailId } from "./wardrobe.ts"

export const SAVE_VERSION = 1
/** Gifts held for a paper-plane start, at most. */
export const MAX_HEADS = 3

export type SaveData = {
  v: number
  /** Best score and furthest run, metres. */
  best: number
  far: number
  /** Stars grabbed ever. */
  stars: number
  runs: number
  rank: number
  /** Missions finished ever. */
  done: number
  /** Seed for the next mission. */
  ms: number
  missions: Mission[]
  look: { a: AnimalId; p: PaperId; t: TrailId; l: PalId }
  /** Skus bought, as this game last knew them. */
  own: string[]
  /** Paper-plane starts waiting, from gifts. */
  heads: number
  /** Moves learned (teaching moments done): jump 1, slide 2, lane 4. */
  learned: number
  /** Paper planes flown ever. */
  planes: number
  /** The furthest land reached, as an index that keeps counting past the fifth. */
  biome: number
  /** Pal pieces found ever. */
  pals: number
}

export function emptySave(): SaveData {
  return {
    v: SAVE_VERSION,
    best: 0,
    far: 0,
    stars: 0,
    runs: 0,
    rank: 0,
    done: 0,
    ms: 1,
    missions: startingMissions(),
    look: { a: "fox", p: "own", t: "none", l: "none" },
    own: [],
    heads: 0,
    learned: 0,
    planes: 0,
    biome: 0,
    pals: 0,
  }
}

const MOVE_BITS: Record<Exclude<Move, "ramp">, number> = { jump: 1, slide: 2, lane: 4 }

export function learnedMoves(save: SaveData): Move[] {
  return (Object.entries(MOVE_BITS) as [Move, number][]).filter(([, bit]) => (save.learned & bit) !== 0).map(([m]) => m)
}

export function learn(save: SaveData, move: Move): boolean {
  if (move === "ramp") return false
  const bit = MOVE_BITS[move]
  if ((save.learned & bit) !== 0) return false
  save.learned |= bit
  return true
}

const KINDS: readonly MissionKind[] = ["hops", "ducks", "stars", "distance", "starsTotal", "roof", "powers", "planesTotal", "biome", "near", "streak", "carts", "runs", "pals"]

const int = (v: unknown, lo: number, hi: number, fallback: number): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback
  return Math.max(lo, Math.min(hi, Math.floor(v)))
}

function readMission(v: unknown): Mission | null {
  if (!v || typeof v !== "object") return null
  const o = v as Record<string, unknown>
  if (typeof o.k !== "string" || !KINDS.includes(o.k as MissionKind)) return null
  const t = int(o.t, 1, 1_000_000, 0)
  if (t === 0) return null
  return { k: o.k as MissionKind, t, p: int(o.p, 0, t, 0), d: o.d === true }
}

/** Whatever came back from the host, as a save: unknown fields dropped, numbers clamped. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  if (!data || typeof data !== "object") return save
  const o = data as Record<string, unknown>
  save.best = int(o.best, 0, 1e9, 0)
  save.far = int(o.far, 0, 1e7, 0)
  save.stars = int(o.stars, 0, 1e9, 0)
  save.runs = int(o.runs, 0, 1e7, 0)
  save.rank = int(o.rank, 0, 1000, 0)
  save.done = int(o.done, 0, 1e6, 0)
  save.ms = int(o.ms, 1, 1e9, 1)
  save.heads = int(o.heads, 0, MAX_HEADS, 0)
  save.learned = int(o.learned, 0, 7, 0)
  save.planes = int(o.planes, 0, 1e7, 0)
  save.biome = int(o.biome, 0, 1e5, 0)
  save.pals = int(o.pals, 0, 1e6, 0)
  if (Array.isArray(o.missions)) {
    const list = o.missions.map(readMission).filter((m): m is Mission => m !== null)
    if (list.length === 3) save.missions = list
  }
  if (o.look && typeof o.look === "object") {
    const l = o.look as Record<string, unknown>
    if (ANIMALS.some((a) => a.id === l.a)) save.look.a = l.a as AnimalId
    if (PAPERS.some((p) => p.id === l.p)) save.look.p = l.p as PaperId
    if (TRAILS.some((t) => t.id === l.t)) save.look.t = l.t as TrailId
    if (PALS.some((p) => p.id === l.l)) save.look.l = l.l as PalId
  }
  if (Array.isArray(o.own)) save.own = [...new Set(o.own.filter((s): s is string => typeof s === "string" && SKUS.includes(s)))]
  return save
}

/** The save as stored: a copy, nothing that is not ours. */
export function fitSave(save: SaveData): SaveData {
  return readSave(JSON.parse(JSON.stringify(save)))
}

/**
 * Two saves of one child (another device saved first): the better of each
 * record, every purchase, every move learned. Missions and the look come from
 * whichever has finished more missions (ties: `a`).
 */
export function mergeSaves(a: SaveData, b: SaveData): SaveData {
  const lead = b.done > a.done ? b : a
  return {
    v: SAVE_VERSION,
    best: Math.max(a.best, b.best),
    far: Math.max(a.far, b.far),
    stars: Math.max(a.stars, b.stars),
    runs: Math.max(a.runs, b.runs),
    rank: Math.max(a.rank, b.rank),
    done: Math.max(a.done, b.done),
    ms: Math.max(a.ms, b.ms),
    missions: lead.missions.map((m) => ({ ...m })),
    look: { ...a.look },
    own: [...new Set([...a.own, ...b.own])],
    heads: Math.max(a.heads, b.heads),
    learned: a.learned | b.learned,
    planes: Math.max(a.planes, b.planes),
    biome: Math.max(a.biome, b.biome),
    pals: Math.max(a.pals, b.pals),
  }
}
