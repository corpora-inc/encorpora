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
export const isWildIndex = (index: number): boolean => index > WILD_INDEX

type Stretch = readonly Piece[]

const COMMON: readonly Stretch[] = [
  [["down", 20, 5], ["kicker", 8, 2, 24], ["gap", 15, -5, -22], ["down", 40, 7], ["flat", 10]],
  [["down", 26, 7], ["kicker", 9, 2.6, 28], ["gap", 19, -8, -26], ["down", 44, 9], ["flat", 10]],
  [["up", 20, 7], ["flat", 5], ["kicker", 7, 2, 28], ["gap", 24, -18, -34], ["down", 48, 13], ["flat", 10]],
  [["boost", 8], ["flat", 4], ["kicker", 8, 2.5, 28], ["gap", 26, -9, -25], ["down", 58, 10], ["flat", 10]],
  [["hill", 26, 4], ["flat", 6], ["bumps", 20, 0.7, 3], ["flat", 6]],
  [["down", 18, 5], ["boost", 8], ["kicker", 8, 3, 34], ["gap", 23, -15, -31], ["down", 46, 11], ["flat", 10]],
]
/** On the moon a jump goes on and on: gentler run-ins, longer landings. */
const MOON_COMMON: readonly Stretch[] = [
  [["down", 20, 5], ["flat", 6], ["kicker", 8, 2.5, 30], ["gap", 16, -4, -22], ["down", 50, 6], ["flat", 12]],
  [["down", 24, 6], ["flat", 4], ["kicker", 8, 2.5, 30], ["gap", 22, -6, -24], ["down", 56, 8], ["flat", 14]],
  [["down", 12, 3], ["kicker", 8, 3, 34], ["gap", 22, -10, -30], ["down", 66, 12], ["flat", 14]],
  [["up", 16, 4], ["kicker", 8, 3, 36], ["gap", 30, -16, -34], ["down", 56, 13], ["flat", 20]],
  [["dip", 30, 4], ["flat", 8], ["bumps", 30, 0.7, 3], ["flat", 6]],
]

/** From the first canyon on, one jump leads to a gate that a flip opens. */
const GATED: Stretch = [["down", 20, 6], ["boost", 8], ["kicker", 8, 3, 34], ["gap", 23, -15, -31], ["down", 46, 11], ["flat", 24], ["flipgate"], ["flat", 8]]
const MOON_GATED: Stretch = [["down", 24, 6], ["flat", 4], ["kicker", 8, 2.5, 30], ["gap", 22, -6, -24], ["down", 56, 8], ["flat", 24], ["flipgate"], ["flat", 8]]

/** A little jump: gas sails over it, and a flip has no room. */
const HOP: Stretch = [["flat", 6], ["kicker", 6, 1.1, 16], ["gap", 8, -1.5, -10], ["down", 16, 1.5], ["flat", 24]]
const MOON_HOP: Stretch = [["flat", 6], ["kicker", 6, 0.8, 11], ["gap", 8, -1, -8], ["down", 18, 1.2], ["flat", 26]]

const OWN: readonly (readonly Stretch[])[] = [
  [
    [["spring", 8, 16], ["flat", 1.5], ["up", 3, 5.5], ["flat", 24], ["down", 16, 5], ["flat", 10]],
    [["spring", 6, 16], ["gap", 12, 1, 0], ["flat", 20]],
    [["spring", 8, 18], ["flat", 1.5], ["up", 3, 6.5], ["flat", 24], ["down", 18, 6], ["flat", 10]],
  ],
  [
    [["bridge", 14, 0.25], ["flat", 8]],
    [["boost", 8], ["loop", 4.5], ["flat", 14]],
    [["down", 26, 7, { ice: true }], ["flat", 6], ["kicker", 8, 2.2, 26], ["gap", 16, -7, -24], ["down", 40, 8], ["flat", 8]],
    [["boost", 8], ["loop", 5.5], ["flat", 14]],
  ],
  [
    [["flat", 8], ["ferry", 20, 6, 3], ["flat", 10]],
    [["flat", 8], ["lift", 8, 7, 3], ["flat", 14], ["down", 20, 6], ["flat", 6]],
    [["seesaw", 13], ["flat", 10]],
    [["boost", 8], ["loop", 5], ["flat", 16]],
  ],
]

/**
 * What the wild canyons find as they go on: a place with its own colours, a
 * stretch no level has, more gates. Canyon `at` is the first to have it, and
 * it is there from then on. `world`: the rock it belongs to.
 */
export type Find = { readonly at: number; readonly kind: "place" | "stretch" | "gates"; readonly id: string; readonly name: string; readonly world: 0 | 1 | 2 }
export const FINDS: readonly Find[] = [
  { at: 4, kind: "stretch", id: "stairs", name: "Spring Stairs", world: 0 },
  { at: 10, kind: "place", id: "blossom", name: "Blossom Peaks", world: 1 },
  { at: 16, kind: "stretch", id: "loops", name: "Triple Loop", world: 1 },
  { at: 23, kind: "gates", id: "two", name: "Two Gates", world: 0 },
  { at: 30, kind: "place", id: "jungle", name: "Jungle Canyon", world: 0 },
  { at: 38, kind: "stretch", id: "geyser", name: "Geyser", world: 0 },
  { at: 46, kind: "place", id: "lagoon", name: "Lagoon Moon", world: 2 },
  { at: 55, kind: "stretch", id: "ferries", name: "Ferry Hop", world: 2 },
  { at: 64, kind: "place", id: "ember", name: "Ember Mesas", world: 0 },
  { at: 74, kind: "stretch", id: "slide", name: "Ice Slide", world: 1 },
  { at: 84, kind: "place", id: "candy", name: "Candy Peaks", world: 1 },
  { at: 95, kind: "stretch", id: "trampolines", name: "Trampolines", world: 0 },
  { at: 106, kind: "place", id: "golden", name: "Golden Mesas", world: 0 },
  { at: 118, kind: "gates", id: "three", name: "Three Gates", world: 0 },
  { at: 131, kind: "place", id: "nightgarden", name: "Night Garden", world: 2 },
  { at: 145, kind: "stretch", id: "teeter", name: "Teeter Row", world: 2 },
  { at: 160, kind: "place", id: "lavender", name: "Lavender Peaks", world: 1 },
]
export const STRETCHES: Readonly<Record<string, Stretch>> = {
  stairs: [["flat", 8], ["spring", 8, 15], ["flat", 1.5], ["up", 3, 3.8], ["flat", 30], ["spring", 8, 15], ["flat", 1.5], ["up", 3, 3.8], ["flat", 30], ["spring", 8, 15], ["flat", 1.5], ["up", 3, 3.8], ["flat", 24], ["down", 34, 10], ["flat", 10]],
  loops: [["boost", 8], ["loop", 4], ["flat", 4], ["boost", 8], ["loop", 5], ["flat", 4], ["boost", 8], ["loop", 6], ["flat", 18]],
  geyser: [["flat", 10], ["spring", 8, 26], ["flat", 1.5], ["up", 3, 12], ["flat", 34], ["down", 44, 13], ["flat", 12]],
  ferries: [["flat", 8], ["ferry", 18, 6, 2.5], ["flat", 7], ["ferry", 18, 6, 2.5], ["flat", 7], ["ferry", 18, 6, 2.5], ["flat", 12]],
  slide: [["down", 60, 18, { ice: true }], ["flat", 8], ["kicker", 9, 2.6, 26], ["gap", 24, -12, -28], ["down", 60, 14, { ice: true }], ["flat", 14]],
  trampolines: [["flat", 8], ["spring", 6, 15], ["gap", 14, 0, 0], ["flat", 16], ["spring", 6, 15], ["gap", 14, 0, 0], ["flat", 16], ["spring", 6, 15], ["gap", 14, 0, 0], ["flat", 22]],
  teeter: [["seesaw", 12], ["flat", 7], ["seesaw", 12], ["flat", 7], ["seesaw", 14], ["flat", 12]],
}
/** What canyon `number` is the first to have. */
export const findAt = (number: number): Find | null => FINDS.find((f) => f.at === number) ?? null
/** The next canyon's news is news as soon as the way to it is open. */
export const foundBy = (finished: number): readonly Find[] => FINDS.filter((f) => f.at <= finished + 1)

const FIRST = ["Dusty", "Hidden", "Crooked", "Breezy", "Sleepy", "Rocky", "Giant", "Echo", "Lucky", "Wobbly", "Thunder", "Copper", "Lonely", "Zigzag", "Whistling", "Tumble"]
const LAST = ["Gulch", "Ridge", "Hollow", "Pass", "Mesa", "Ledge", "Valley", "Bend", "Bluff", "Steps", "Trail", "Lookout", "Run"]

const built = new Map<number, LevelRef>()

function build(number: number, attempt: number): LevelRef {
  const random = seeded(number * 7919 + attempt * 104729 + 17)
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T
  const first = findAt(number)
  const world = first?.world ?? (number - 1) % WORLDS.length
  const worldData = WORLDS[world] as (typeof WORLDS)[number]
  const known = FINDS.filter((f) => f.at <= number && f.world === world)
  // Where it is: the world as it was, or one of the places found in it.
  const places = known.filter((f) => f.kind === "place").map((f) => f.id)
  const place = first?.kind === "place" ? first.id : first ? undefined : pick([undefined, ...places])
  const own = [...(OWN[world] as readonly Stretch[]), ...known.filter((f) => f.kind === "stretch").map((f) => STRETCHES[f.id] as Stretch)]
  const common = world === 2 ? MOON_COMMON : COMMON
  const gated = world === 2 ? MOON_GATED : GATED
  const most = 1 + FINDS.filter((f) => f.kind === "gates" && f.at <= number).length
  const gates = first?.kind === "gates" ? most : 1 + Math.floor(random() * most)
  const count = Math.max(Math.min(6, 4 + Math.floor(number / 6)), 2 * gates + 1)
  const track: Piece[] = [["flat", 8]]
  let last: Stretch | null = null
  for (let i = 0; i < count; i++) {
    const from = i % 2 === 0 ? common : own
    // The gates come second, fourth and sixth of the jumps; the new stretch first of its kind.
    let stretch = i % 2 === 0 && i > 0 && i / 2 <= gates ? gated : i === 1 && first?.kind === "stretch" ? (STRETCHES[first.id] as Stretch) : pick(from)
    if (stretch === last && stretch !== gated) stretch = pick(from)
    last = stretch
    track.push(...stretch)
    if (i < count - 1) track.push(["checkpoint"], ["flat", 4 + Math.round(random() * 6)])
    // After the first flag, a hop with no time to turn over in: not every jump is for a flip.
    if (i === 0) track.push(...(world === 2 ? MOON_HOP : HOP))
  }
  track.push(["flat", 14], ["finish"])
  const name = first?.kind === "place" ? first.name : `${FIRST[(number * 5 + Math.floor(number / 16)) % FIRST.length]} ${LAST[(number * 4) % LAST.length]}`
  return { index: WILD_INDEX + number, number, world: WILD_WORLD, slot: 0, worldData, ...(place ? { place } : {}), data: { name, stars: [1, 2], track } }
}

/** Star times from the gas-only time with the gate open: a little under it for two, so that a flip or two earns it; a run of flips for three. */
const starsFrom = (gas: number): [number, number] => {
  const two = Math.floor((gas - 0.05) * 2) / 2
  return [Math.min(two - 1, Math.floor(gas * 0.9 * 2) / 2), two]
}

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
