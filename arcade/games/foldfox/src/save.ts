// The save: one small JSON object, read defensively (a save from another
// version or another device never breaks the game), merged when two devices
// both saved, and always well under the kit's 32 KB.

import { type Mission, type MissionKind, MISSION_KINDS, startingMissions } from "./missions.ts"
import type { Move } from "./sim/physics.ts"
import type { SaveKind } from "../../../parts/save/index.ts"
import { ANIMALS, type AnimalId, earnedBefore, FORMS_AT, LANDS_AT, PALS, type PalId, PAPERS, type PaperId, PRIZE_KEYS, SHELF_BIT, SKUS, TRAILS, type TrailId } from "./wardrobe.ts"

export const SAVE_VERSION = 2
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
  /** Runs in a row that found nothing new: a surprise is due after some. */
  quiet: number
  /** And the seconds run in them. */
  still: number
  /** Metres run ever, and sheets folded ever. */
  total: number
  folds: number
  /** Metres of a typical run lately: sizes the missions. */
  typ: number
  /** Quiet help after short runs, 0 to 1. */
  ease: number
  /** Lands run in, one bit each, and the one the last run began in (-1: none yet). */
  seen: number
  from: number
  /** Prizes play has opened, by name, oldest first: once opened, always kept. */
  got: string[]
  /** Those no card has drawn for the child yet, and pieces they have not looked at on the shelf. */
  tell: string[]
  fresh: string[]
  /** Shelves the child has chosen from, one bit each. On the others the newest piece is worn. */
  chose: number
}

/** A new child starts with some help; good runs take it away. */
const NEW_EASE = 0.6
/** Lands there are, for the bits of `seen`. */
const LAND_COUNT = 8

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
    quiet: 0,
    still: 0,
    total: 0,
    folds: 0,
    typ: 200,
    ease: NEW_EASE,
    seen: 1,
    from: -1,
    got: [],
    tell: [],
    fresh: [],
    chose: 0,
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

const KINDS = MISSION_KINDS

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
  return { k: o.k as MissionKind, t, p: int(o.p, 0, t, 0), d: o.d === true, ...(typeof o.r === "number" ? { r: int(o.r, 0, 1000, 0) } : {}), ...(typeof o.h === "number" ? { h: int(o.h, 0, 1_000_000, 0) } : {}) }
}

const names = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string" && PRIZE_KEYS.has(k)))] : [])

/** Prizes had, and those a newer game gave that this page does not know: they are kept, so that a page left open takes nothing from a child. */
const NAME = /^[a-z]{2,12}:[a-z0-9-]{1,24}$/
const STRANGERS = 60
function owned(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  let strangers = 0
  // Every prize this page knows, in their order; and of the others no more than a newer game could mean.
  return [...new Set(v.filter((k): k is string => typeof k === "string" && NAME.test(k)))].filter((k) => PRIZE_KEYS.has(k) || ++strangers <= STRANGERS)
}

/** Whatever came back from the host, as a save: unknown fields dropped, numbers clamped. */
export function readSave(data: unknown): SaveData {
  const save = emptySave()
  if (!data || typeof data !== "object") return save
  const o = data as Record<string, unknown>
  const old = int(o.v, 0, 1e6, 1) < 2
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
  save.total = int(o.total, 0, 1e9, 0)
  save.folds = int(o.folds, 0, 1e7, 0)
  save.typ = int(o.typ, 50, 20_000, 200)
  save.ease = typeof o.ease === "number" && Number.isFinite(o.ease) ? Math.max(0, Math.min(1, o.ease)) : NEW_EASE
  save.seen = int(o.seen, 0, 2 ** LAND_COUNT - 1, 0) | 1
  save.from = int(o.from, -1, LAND_COUNT - 1, -1)
  save.got = owned(o.got)
  save.tell = names(o.tell)
  save.fresh = names(o.fresh).filter((k) => !k.startsWith("land:") && !k.startsWith("form:"))
  if (old && save.runs > 0) {
    // From the first version: what was earned is kept, and what it did not count is taken from what it did.
    save.got = earnedBefore(save)
    save.total = Math.max(save.far, Math.round(save.stars * 6))
    save.folds = save.planes
    save.typ = Math.max(120, Math.min(1500, Math.round(save.far * 0.5)))
    save.ease = save.far < 400 ? NEW_EASE : 0
    save.seen = 2 ** (Math.min(4, save.biome) + 1) - 1
  }
  save.quiet = int(o.quiet, 0, 1e6, 0)
  save.still = int(o.still, 0, 1e6, 0)
  if (Array.isArray(o.missions)) {
    const list = o.missions.map(readMission).filter((m): m is Mission => m !== null)
    // A row of stars now means one with no gaps: the first version's long counts are no longer in reach.
    if (list.length === 3) save.missions = list.map((m) => (old && m.k === "streak" ? { ...m, t: Math.min(m.t, 12) } : m))
  }
  if (o.look && typeof o.look === "object") {
    const l = o.look as Record<string, unknown>
    if (ANIMALS.some((a) => a.id === l.a)) save.look.a = l.a as AnimalId
    if (PAPERS.some((p) => p.id === l.p)) save.look.p = l.p as PaperId
    if (TRAILS.some((t) => t.id === l.t)) save.look.t = l.t as TrailId
    if (PALS.some((p) => p.id === l.l)) save.look.l = l.l as PalId
  }
  if (Array.isArray(o.own)) save.own = [...new Set(o.own.filter((s): s is string => typeof s === "string" && SKUS.includes(s)))]
  const fresh = emptySave().look
  save.chose = o.chose === undefined ? (save.look.a !== fresh.a ? SHELF_BIT.animals : 0) | (save.look.p !== fresh.p ? SHELF_BIT.papers : 0) | (save.look.t !== fresh.t ? SHELF_BIT.trails : 0) | (save.look.l !== fresh.l ? SHELF_BIT.pals : 0) : int(o.chose, 0, 15, 0)
  if (!Array.isArray(o.tell)) {
    // From before prizes were kept by name: the lands and shapes already open are not news.
    for (const { land, total } of LANDS_AT) if (save.total >= total) save.got.push(`land:${land}`)
    for (const { form, folds } of FORMS_AT) if (folds > 0 && save.folds >= folds) save.got.push(`form:${form}`)
    save.got = [...new Set(save.got)]
  }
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
    quiet: Math.max(a.quiet, b.quiet),
    still: Math.max(a.still, b.still),
    total: Math.max(a.total, b.total),
    folds: Math.max(a.folds, b.folds),
    typ: lead.typ,
    ease: lead.ease,
    seen: a.seen | b.seen,
    from: lead.from,
    got: [...new Set([...a.got, ...b.got])],
    tell: [...new Set([...a.tell, ...b.tell])],
    fresh: [...new Set([...a.fresh, ...b.fresh])],
    chose: a.chose | b.chose,
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Two saves of one child, with the last one both had. What one has not touched
 * since is as the other left it; what both have added to is added together; and
 * of what cannot be added, the better, or the one further along in missions.
 */
export function joinSaves(base: SaveData, mine: SaveData, theirs: SaveData): SaveData {
  const lead = mine.done - base.done > theirs.done - base.done && mine.done > theirs.done ? mine : theirs
  const both = mergeSaves(theirs, mine)
  for (const k of ["stars", "runs", "quiet", "still", "pals", "total", "folds", "planes", "done"] as const) both[k] = Math.max(0, theirs[k] + mine[k] - base[k])
  // The wait for a surprise begins again with each thing new: once it has, on either, there is nothing to add up. The longer wait stands.
  if ([mine, theirs].some((s) => s.quiet < base.quiet || s.still < base.still || s.got.some((k) => !base.got.includes(k)))) for (const k of ["quiet", "still"] as const) both[k] = Math.max(mine[k], theirs[k])
  both.heads = Math.max(0, Math.min(MAX_HEADS, theirs.heads + mine.heads - base.heads))
  for (const k of ["typ", "ease", "from"] as const) both[k] = lead[k]
  both.missions = lead.missions.map((m) => ({ ...m }))
  // Struck off by either is struck off.
  for (const k of ["tell", "fresh"] as const) both[k] = both[k].filter((x) => !base[k].includes(x) || (mine[k].includes(x) && theirs[k].includes(x)))
  const out = { ...both }
  for (const k of Object.keys(out) as (keyof SaveData)[]) {
    if (k === "v") continue
    if (same(mine[k], base[k])) Object.assign(out, { [k]: structuredClone(theirs[k]) })
    else if (same(theirs[k], base[k])) Object.assign(out, { [k]: structuredClone(mine[k]) })
  }
  if (!same(mine.look, base.look) && !same(theirs.look, base.look)) {
    const worn = <K extends keyof SaveData["look"]>(k: K): SaveData["look"][K] => (mine.look[k] === base.look[k] ? theirs.look[k] : mine.look[k])
    out.look = { a: worn("a"), p: worn("p"), t: worn("t"), l: worn("l") }
  }
  return out
}

/** The save as the arcade's own tests take it. */
export const SAVE: SaveKind<SaveData> = { empty: emptySave, read: readSave, merge: mergeSaves, join: joinSaves }
