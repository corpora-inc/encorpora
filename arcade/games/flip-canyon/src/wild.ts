// The wild canyons: a new level every time, with no end. Each is built from
// its number by a seed, out of stretches that belong to its world, and is
// kept only if holding gas finishes it without a crash. Wild canyon 12 is the
// same place for every child.

import { forgetTrack, type LevelRef, trackOf, WORLDS } from "./levels.ts"
import { WILD_BASE } from "./save.ts"
import { seeded } from "./sim/driver.ts"
import { createSim, GAS, type Sim, step, TICK_HZ } from "./sim/sim.ts"
import type { Piece } from "./sim/track.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"

/** Wild canyons' indexes start here: far past the levels'. */
export const WILD_INDEX = WILD_BASE
/** The world number of a wild canyon: none of the three. */
export const WILD_WORLD = 99
/** Levels finished before the wild canyons open. */
export const WILD_OPEN = 3

export const isWild = (level: LevelRef): boolean => level.world === WILD_WORLD

type Stretch = readonly Piece[]

const COMMON: readonly Stretch[] = [
  [["down", 20, 5], ["kicker", 8, 2, 24], ["gap", 15, -5, -22], ["down", 40, 7], ["flat", 10]],
  [["down", 26, 7], ["kicker", 9, 2.6, 28], ["gap", 19, -8, -26], ["down", 44, 9], ["flat", 10]],
  [["up", 20, 7], ["flat", 5], ["kicker", 7, 2, 28], ["gap", 24, -18, -34], ["down", 48, 13], ["flat", 10]],
  [["boost", 8], ["flat", 4], ["kicker", 8, 2.5, 28], ["gap", 26, -9, -25], ["down", 58, 10], ["flat", 10]],
  [["hill", 26, 4], ["flat", 6], ["bumps", 20, 0.7, 3], ["flat", 6]],
  [["down", 18, 5], ["boost", 8], ["kicker", 8, 3, 34], ["gap", 23, -15, -31], ["down", 46, 11], ["flat", 10]],
]

/** From the first canyon on, one jump leads to a gate that a flip opens. */
const GATED: Stretch = [["down", 20, 6], ["boost", 8], ["kicker", 8, 3, 34], ["gap", 23, -15, -31], ["down", 46, 11], ["flat", 24], ["flipgate"], ["flat", 8]]

const OWN: readonly (readonly Stretch[])[] = [
  [
    [["spring", 8, 16], ["flat", 1.5], ["up", 3, 5.5], ["flat", 18], ["down", 16, 5], ["flat", 8]],
    [["spring", 6, 16], ["gap", 12, 1, 0], ["flat", 14]],
    [["spring", 8, 18], ["flat", 1.5], ["up", 3, 6.5], ["flat", 12], ["down", 18, 6], ["flat", 8]],
  ],
  [
    [["bridge", 14, 0.25], ["flat", 8]],
    [["boost", 8], ["loop", 4.5], ["flat", 14]],
    [["down", 26, 7, { ice: true }], ["flat", 6], ["kicker", 8, 2.2, 26], ["gap", 16, -7, -24], ["down", 40, 8], ["flat", 8]],
    [["boost", 8], ["loop", 5.5], ["flat", 14]],
  ],
  [
    [["flat", 8], ["ferry", 20, 6, 3], ["flat", 10]],
    [["flat", 8], ["lift", 8, 7, 3], ["flat", 10], ["down", 20, 6], ["flat", 6]],
    [["seesaw", 13], ["flat", 10]],
    [["boost", 8], ["loop", 5], ["flat", 16]],
  ],
]

const FIRST = ["Dusty", "Hidden", "Crooked", "Windy", "Sleepy", "Rumble", "Giant", "Echo", "Lucky", "Wobbly", "Thunder", "Copper", "Lonely", "Zigzag", "Whistling", "Tumble"]
const LAST = ["Gulch", "Ridge", "Hollow", "Pass", "Mesa", "Ledge", "Valley", "Bend", "Drop", "Steps", "Chute", "Lookout", "Run"]

const built = new Map<number, LevelRef>()

function build(number: number, attempt: number): LevelRef {
  const random = seeded(number * 7919 + attempt * 104729 + 17)
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T
  const world = (number - 1) % WORLDS.length
  const worldData = WORLDS[world] as (typeof WORLDS)[number]
  const count = Math.min(6, 4 + Math.floor(number / 6))
  const track: Piece[] = [["flat", 8]]
  let last: Stretch | null = null
  for (let i = 0; i < count; i++) {
    const from: readonly Stretch[] = i % 2 === 0 ? COMMON : (OWN[world] as readonly Stretch[])
    let stretch = i === 2 ? GATED : pick(from)
    if (stretch === last && i !== 2) stretch = pick(from)
    last = stretch
    track.push(...stretch)
    if (i < count - 1) track.push(["checkpoint"], ["flat", 4 + Math.round(random() * 6)])
  }
  track.push(["flat", 14], ["finish"])
  const name = `${FIRST[(number * 5 + Math.floor(number / 16)) % FIRST.length]} ${LAST[(number * 4) % LAST.length]}`
  return { index: WILD_INDEX + number, number, world: WILD_WORLD, slot: 0, worldData, data: { name, stars: [1, 2], track } }
}

/** Star times from the gas-only time with the gate open: about that for two, a run of flips for three. */
const starsFrom = (gas: number): [number, number] => [Math.floor(gas * 0.9 * 2) / 2, Math.floor((gas + 3) * 2) / 2]

/** The canyon being tried: its number, which try, and the gas-only run over it. */
let trying: { number: number; attempt: number; level: LevelRef; sim: Sim } | null = null

function begin(number: number, attempt: number): NonNullable<typeof trying> {
  if (attempt >= 40) throw new Error(`wild canyon ${number} could not be built`)
  const level = build(number, attempt)
  return { number, attempt, level, sim: createSim(trackOf(level), VEHICLES[0] as Vehicle, { openGates: true }) }
}

/**
 * Work on wild canyon `number` for at most `ticks` of its gas-only run: a
 * little each frame, so that pressing Next never waits. Whether it is ready.
 */
export function prepareWild(number: number, ticks: number): boolean {
  if (built.has(number)) return true
  if (trying?.number !== number) trying = begin(number, 0)
  for (let t = 0; t < ticks; t++) {
    const { sim, level, attempt } = trying
    step(sim, GAS)
    sim.events.length = 0
    if (sim.status === "crashed" || sim.tick > 90 * TICK_HZ) {
      forgetTrack(level)
      trying = begin(number, attempt + 1)
    } else if (sim.status === "finished") {
      if (built.size > 12) {
        for (const old of built.values()) forgetTrack(old)
        built.clear()
      }
      built.set(number, { ...level, data: { ...level.data, stars: starsFrom(sim.finishTick / TICK_HZ) } })
      trying = null
      return true
    }
  }
  return false
}

/** Wild canyon `number`, from 1. */
export function wildLevel(number: number): LevelRef {
  while (!prepareWild(number, 10_000));
  return built.get(number) as LevelRef
}
