// The level set: three worlds of eight, read from levels/*.json. Adding a
// level is adding an entry to a world's file and recording its replays
// (README: "Add a level").

import canyon from "./levels/canyon.json" with { type: "json" }
import frost from "./levels/frost.json" with { type: "json" }
import moon from "./levels/moon.json" with { type: "json" }
import { buildTrack, type LevelData, type Piece, type Track, type WorldData } from "./sim/track.ts"

export type LevelRef = {
  /** 0-based across all worlds. */
  readonly index: number
  /** 1-based, as a child sees it. */
  readonly number: number
  readonly world: number
  /** 0-based within its world. */
  readonly slot: number
  readonly data: LevelData
  readonly worldData: WorldData
  /** A wild canyon in a place of its own: which colours (`PLACES` in game/theme.ts). */
  readonly place?: string
}

const PIECE_ARITY: Record<Piece[0], [number, number]> = {
  flat: [1, 2],
  up: [2, 3],
  down: [2, 3],
  curve: [3, 4],
  hill: [2, 3],
  dip: [2, 3],
  bumps: [3, 4],
  kicker: [3, 3],
  gap: [2, 3],
  loop: [1, 1],
  bridge: [1, 2],
  ferry: [3, 3],
  lift: [3, 3],
  seesaw: [1, 1],
  spring: [2, 2],
  boost: [1, 1],
  checkpoint: [0, 0],
  flipgate: [0, 0],
  finish: [0, 0],
}

/** Check a world file's shape, so a typo in a level is a clear error, not a strange track. */
export function validateWorld(raw: unknown, file: string): WorldData {
  const fail = (why: string): never => {
    throw new Error(`levels/${file}: ${why}`)
  }
  if (typeof raw !== "object" || raw === null) fail("not an object")
  const world = raw as Record<string, unknown>
  if (typeof world["id"] !== "string" || typeof world["name"] !== "string") fail("id and name are required")
  if (!["canyon", "frost", "moon"].includes(world["look"] as string)) fail("look is canyon, frost or moon")
  if (typeof world["gravity"] !== "number") fail("gravity is a number")
  if (!Array.isArray(world["levels"])) fail("levels is a list")
  ;(world["levels"] as unknown[]).forEach((rawLevel, i) => {
    const level = rawLevel as Record<string, unknown>
    const where = `level ${i + 1}`
    if (typeof level["name"] !== "string" || level["name"] === "") fail(`${where}: a name`)
    const stars = level["stars"]
    if (!Array.isArray(stars) || stars.length !== 2 || !stars.every((s) => typeof s === "number") || (stars[0] as number) >= (stars[1] as number)) {
      fail(`${where}: stars is [three-star seconds, two-star seconds], the first smaller`)
    }
    if (!Array.isArray(level["track"])) fail(`${where}: track is a list of pieces`)
    let finishes = 0
    for (const piece of level["track"] as unknown[]) {
      if (!Array.isArray(piece) || typeof piece[0] !== "string" || !(piece[0] in PIECE_ARITY)) fail(`${where}: unknown piece ${JSON.stringify(piece)}`)
      const kind = (piece as unknown[])[0] as Piece[0]
      const args = (piece as unknown[]).slice(1)
      const numbers = args.filter((a) => typeof a === "number").length
      const [lo, hi] = PIECE_ARITY[kind]
      if (numbers < lo || numbers > hi) fail(`${where}: ${kind} takes ${lo === hi ? lo : `${lo} to ${hi}`} numbers: ${JSON.stringify(piece)}`)
      if (kind === "finish") finishes += 1
    }
    if (finishes !== 1) fail(`${where}: exactly one finish`)
  })
  return raw as WorldData
}

export const WORLDS: readonly WorldData[] = [validateWorld(canyon, "canyon.json"), validateWorld(frost, "frost.json"), validateWorld(moon, "moon.json")]

export const LEVELS: readonly LevelRef[] = WORLDS.flatMap((worldData, world) =>
  worldData.levels.map((data, slot) => ({ index: 0, number: 0, world, slot, data, worldData })),
).map((level, index) => ({ ...level, index, number: index + 1 }))

export const LEVELS_PER_WORLD = 8

const tracks = new Map<number, Track>()

export function trackOf(level: LevelRef): Track {
  let track = tracks.get(level.index)
  if (!track) {
    track = buildTrack(level.data, level.worldData)
    tracks.set(level.index, track)
  }
  return track
}

/** Let go of a track built for a level that is over (the wild canyons never end). */
export function forgetTrack(level: LevelRef): void {
  tracks.delete(level.index)
}

export function levelAt(index: number): LevelRef {
  const level = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index))]
  if (!level) throw new Error("no levels")
  return level
}
