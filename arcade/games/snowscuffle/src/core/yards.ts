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
  /** How hard it is when it is new, 0 to 1. Set so that wins fall gently from yard to yard (`tools/even.ts`). */
  readonly hard: number
  readonly ally: boolean
  readonly split: boolean
  readonly dark: boolean
  /** Dealt anew every time, from the seed: who, what weather, and which of the new ways. */
  readonly any: boolean
  /** Rounds played in all before it opens. */
  readonly after: number
}
const yard = (id: string, name: string, wins: number, goal: number, rivals: readonly [RivalId, 0 | 1 | 2][], more: Partial<Yard> = {}): Yard => ({ id, name, wins, goal, rivals: rivals.map(([kind, spot]) => ({ kind, spot })), weather: "still", sled: false, bough: false, dusk: false, snowing: false, hard: 0, ally: false, split: false, dark: false, any: false, after: 0, ...more })

export const YARDS: readonly Yard[] = [
  yard("gate", "Garden Gate", 1, 5, [["hare", 1]], { hard: -0.15 }),
  yard("lane", "Milk Lane", 2, 8, [["hare", 0], ["badger", 1]], { hard: 0.05, snowing: true }),
  yard("orchard", "Pear Orchard", 3, 9, [["heron", 1], ["hare", 0]], { hard: 0.12, bough: true }),
  yard("mill", "Mill Hill", 3, 9, [["badger", 1], ["hare", 0]], { hard: 0.16, weather: "steady" }),
  yard("run", "Sled Run", 4, 9, [["mole", 0], ["badger", 1], ["hare", 2]], { hard: 0.2, sled: true, snowing: true }),
  yard("square", "Lantern Square", 5, 10, [["owl", 1], ["hare", 0]], { hard: 0.26, dusk: true }),
  yard("hedge", "Fox Hedge", 5, 10, [["fox", 0], ["mole", 2]], { hard: 0.34, bough: true }),
  yard("lake", "Long Lake", 6, 11, [["heron", 1], ["fox", 0]], { hard: 0.38, weather: "gusts" }),
  yard("pines", "Whisper Pines", 6, 11, [["owl", 2], ["fox", 1]], { hard: 0.4, bough: true, dusk: true, snowing: true }),
  yard("meadow", "Moose Meadow", 7, 11, [["moose", 1], ["hare", 0], ["mole", 2]], { hard: 0.45, sled: true }),
  yard("ridge", "Storm Ridge", 7, 13, [["owl", 0], ["heron", 1], ["badger", 2]], { hard: 0.48, weather: "gusts", snowing: true }),
  yard("hollow", "Hob's Hollow", 8, 12, [["hob", 1], ["fox", 0], ["mole", 2]], { hard: 0.55, weather: "steady", dusk: true, sled: true }),
  // After those, a new way to play in each.
  yard("pair", "Two by Two", 4, 14, [["hare", 0], ["owl", 1], ["badger", 2]], { hard: 0.72, ally: true, snowing: true, after: 75 }),
  yard("burst", "Burst Hill", 4, 13, [["fox", 1], ["mole", 0], ["moose", 2]], { hard: 0.72, split: true, bough: true, after: 114 }),
  yard("night", "Lantern Night", 4, 12, [["heron", 2], ["hare", 0], ["fox", 1]], { hard: 0.84, dark: true, dusk: true, after: 168 }),
  yard("any", "Lucky Yard", 4, 14, [["hob", 1], ["owl", 0], ["heron", 2]], { hard: 0.7, any: true, after: 213 }),
]
export const YARD_COUNT = YARDS.length

/**
 * A round there. The first time it is the yard as it is; once its wins are in,
 * friends from the other yards come over and the weather is anyone's guess.
 */
export function setupFor(i: number, wins: number, losses: number, met: readonly RivalId[], seed: number): Setup & { readonly dusk: boolean; readonly snowing: boolean } {
  const y = YARDS[i] as Yard
  // As far as it goes easier: a child who looks wins there nearly always, and one who does not still has something to find out.
  const level = Math.max(Math.min(0.12, y.hard - 0.05), Math.min(0.98, y.hard + Math.min(12, wins) * 0.02) - Math.min(5, losses) * 0.17)
  const base = { goal: Math.max(4, Math.round((y.goal + Math.floor(Math.min(12, wins) / 4)) * (1 - 0.09 * Math.min(5, losses)))), level, seed, rivals: y.rivals, weather: y.weather, sled: y.sled, bough: y.bough, dusk: y.dusk, snowing: y.snowing, moves: i === 0 ? 0.6 : 0.85, ally: y.ally ? (met.find((m) => !y.rivals.some((r) => r.kind === m)) ?? "heron") : null, split: y.split, dark: y.dark }
  const rng = new Rng(seed ^ 0x2f6b)
  if (y.any) {
    const all = rng.shuffle([...new Set([...met, ...y.rivals.map((r) => r.kind)])])
    const spots = rng.shuffle<0 | 1 | 2>([0, 1, 2])
    const way = rng.int(4)
    return { ...base, rivals: all.slice(0, 3).map((kind, k) => ({ kind, spot: spots[k] as 0 | 1 | 2 })), ally: way === 0 ? (all[3] ?? null) : null, split: way === 1, dark: way === 2, dusk: way === 2 || rng.chance(0.3), weather: rng.pick(["still", "steady", "gusts"] as const), sled: rng.chance(0.4), bough: rng.chance(0.3), snowing: rng.chance(0.5) }
  }
  if (wins < y.wins) return base
  const guests = rng.shuffle([...new Set([...met, ...y.rivals.map((r) => r.kind)])])
  const host = (y.rivals[0] as Setup["rivals"][number]).kind
  const who = [host, ...guests.filter((g) => g !== host)].slice(0, Math.min(guests.length, wins > y.wins + 2 && i > 3 ? 3 : 2))
  const spots = rng.shuffle<0 | 1 | 2>([0, 1, 2])
  // Somebody under the bough, or it is only a branch.
  if (y.bough && who.length < 3 && spots[2] === 1) spots.unshift(1)
  return { ...base, rivals: who.map((kind, k) => ({ kind, spot: spots[k] as 0 | 1 | 2 })), weather: y.weather !== "still" ? y.weather : i > 2 && rng.chance(0.35) ? "steady" : "still", sled: y.sled || (i > 3 && rng.chance(0.3)), dusk: y.dark || (rng.chance(0.4) ? !y.dusk : y.dusk), snowing: rng.chance(0.5) }
}
