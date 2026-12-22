// The yards, in the order a child comes to them, and what each brings that no
// yard before it had.

import { Rng } from "../../../../parts/rng/index.ts"
import type { RivalId } from "./rivals.ts"
import type { Setup, Weather } from "./sim.ts"

export type Yard = {
  readonly id: string
  readonly name: string
  /** Wins here that open the next. */
  readonly wins: number
  readonly goal: number
  readonly rivals: Setup["rivals"]
  readonly weather: Weather
  readonly sled: boolean
  readonly bough: boolean
  /** Lanterns, and the dark. */
  readonly dusk: boolean
  readonly snowing: boolean
}
const yard = (id: string, name: string, wins: number, goal: number, rivals: readonly [RivalId, 0 | 1 | 2][], more: Partial<Yard> = {}): Yard => ({ id, name, wins, goal, rivals: rivals.map(([kind, spot]) => ({ kind, spot })), weather: "still", sled: false, bough: false, dusk: false, snowing: false, ...more })

export const YARDS: readonly Yard[] = [
  yard("gate", "Garden Gate", 1, 5, [["hare", 1]]),
  yard("lane", "Milk Lane", 2, 6, [["hare", 0], ["badger", 1]], { snowing: true }),
  yard("orchard", "Pear Orchard", 3, 6, [["heron", 1], ["hare", 0]], { bough: true }),
  yard("mill", "Mill Hill", 3, 7, [["badger", 0], ["heron", 2]], { weather: "steady" }),
  yard("run", "Sled Run", 4, 7, [["mole", 1], ["badger", 0]], { sled: true, snowing: true }),
  yard("square", "Lantern Square", 5, 7, [["owl", 1], ["hare", 0]], { dusk: true }),
  yard("hedge", "Fox Hedge", 5, 7, [["fox", 0], ["mole", 2]], { bough: true }),
  yard("lake", "Long Lake", 6, 8, [["heron", 1], ["fox", 0]], { weather: "gusts" }),
  yard("pines", "Whisper Pines", 6, 8, [["owl", 2], ["fox", 1]], { bough: true, dusk: true, snowing: true }),
  yard("meadow", "Moose Meadow", 7, 8, [["moose", 1], ["hare", 0], ["mole", 2]], { sled: true }),
  yard("ridge", "Storm Ridge", 7, 9, [["owl", 0], ["heron", 1], ["badger", 2]], { weather: "gusts", snowing: true }),
  yard("hollow", "Hob's Hollow", 8, 9, [["hob", 1], ["fox", 0], ["mole", 2]], { weather: "steady", dusk: true, sled: true }),
]
export const YARD_COUNT = YARDS.length

/**
 * A round there. The first time it is the yard as it is; once its wins are in,
 * friends from the other yards come over and the weather is anyone's guess.
 */
export function setupFor(i: number, wins: number, losses: number, met: readonly RivalId[], seed: number): Setup & { readonly dusk: boolean; readonly snowing: boolean } {
  const y = YARDS[i] as Yard
  const level = Math.min(0.98, 0.03 + i * 0.09 - (i === 1 ? 0.04 : 0) + Math.min(20, wins) * 0.02) - Math.min(5, losses) * 0.17
  const base = { goal: y.goal, level, seed, rivals: y.rivals, weather: y.weather, sled: y.sled, bough: y.bough, dusk: y.dusk, snowing: y.snowing }
  if (wins < y.wins) return base
  const rng = new Rng(seed ^ 0x2f6b)
  const guests = rng.shuffle([...new Set([...met, ...y.rivals.map((r) => r.kind)])])
  const host = (y.rivals[0] as Setup["rivals"][number]).kind
  const who = [host, ...guests.filter((g) => g !== host)].slice(0, Math.min(guests.length, wins > y.wins + 2 && i > 3 ? 3 : 2))
  const spots = rng.shuffle<0 | 1 | 2>([0, 1, 2])
  return { ...base, rivals: who.map((kind, k) => ({ kind, spot: spots[k] as 0 | 1 | 2 })), weather: y.weather !== "still" ? y.weather : i > 2 && rng.chance(0.35) ? "steady" : "still", sled: y.sled || (i > 3 && rng.chance(0.3)), dusk: rng.chance(0.4) ? !y.dusk : y.dusk, snowing: rng.chance(0.5) }
}
