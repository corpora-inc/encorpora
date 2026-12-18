// Stars, unlocks and what to play next. Pure: no DOM, no kit.
//
// Never a wall that needs perfection: a world opens with as many stars as
// finishing every level before it earns at one star each, and inside a world
// either of the two levels before a level opens it, so one hard level never
// stops a child.

import { LEVELS, LEVELS_PER_WORLD, type LevelRef, WORLDS } from "./levels.ts"
import { TICK_HZ } from "./sim/sim.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"

/** Stars needed to open each world. */
export const WORLD_STARS: readonly number[] = WORLDS.map((_, w) => w * LEVELS_PER_WORLD)

export type LevelRecord = { readonly stars: number; readonly ticks: number }
export type Records = Readonly<Record<number, LevelRecord | undefined>>

/** Stars for a finish time: three, two or one. */
export function starsFor(level: LevelRef, ticks: number): 1 | 2 | 3 {
  const seconds = ticks / TICK_HZ
  if (seconds <= (level.data.stars[0] as number)) return 3
  if (seconds <= (level.data.stars[1] as number)) return 2
  return 1
}

export function totalStars(records: Records): number {
  let sum = 0
  for (const level of LEVELS) sum += records[level.index]?.stars ?? 0
  return sum
}

export function worldOpen(records: Records, world: number): boolean {
  return totalStars(records) >= (WORLD_STARS[world] ?? Number.POSITIVE_INFINITY)
}

export function levelOpen(records: Records, level: LevelRef): boolean {
  if (!worldOpen(records, level.world)) return false
  if (level.slot === 0) return true
  const finished = (index: number) => (records[index]?.stars ?? 0) > 0
  return finished(level.index - 1) || (level.slot >= 2 && finished(level.index - 2))
}

export function vehicleOpen(records: Records, vehicle: Vehicle): boolean {
  return totalStars(records) >= vehicle.unlock
}

/** The next vehicle still locked, for "n more stars". */
export function nextVehicle(records: Records): Vehicle | null {
  const stars = totalStars(records)
  return VEHICLES.find((v) => v.unlock > stars) ?? null
}

/** What Play means: the first open level not yet finished; then the first short of three stars. */
export function nextLevel(records: Records): LevelRef {
  const open = LEVELS.filter((level) => levelOpen(records, level))
  const unfinished = open.find((level) => (records[level.index]?.stars ?? 0) === 0)
  if (unfinished) return unfinished
  const short = open.find((level) => (records[level.index]?.stars ?? 0) < 3)
  return short ?? (LEVELS[0] as LevelRef)
}

/** The level after this one, if it is open. */
export function levelAfter(records: Records, level: LevelRef): LevelRef | null {
  const next = LEVELS[level.index + 1]
  return next && levelOpen(records, next) ? next : null
}
