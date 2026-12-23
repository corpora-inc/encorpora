// Who is on the other side of the yard. Each has a shape, a manner and a throw
// of its own; what it looks like is `game/creatures.ts`.

import type { Size } from "./sim.ts"

export const RIVAL_IDS = ["hare", "badger", "heron", "mole", "owl", "fox", "moose", "hob"] as const
export type RivalId = (typeof RIVAL_IDS)[number]
export type RivalKind = {
  readonly id: RivalId
  readonly name: string
  /** Seconds behind the wall, and seconds looking about before the arm goes back. */
  readonly rest: readonly [number, number]
  readonly look: readonly [number, number]
  /** The wind-up a child sees. */
  readonly wind: number
  /** How long its ball is in the air: a short one is flat, a long one comes down from high. */
  readonly air: number
  readonly size: Size
  /** How far it misses by, beside the others. */
  readonly wild: number
  /** How often it ducks when it sees a ball coming. */
  readonly wary: number
  /** The middle of it when it stands, and half its width. */
  readonly tall: number
  readonly wide: number
  /** How much of it shows when it hides. */
  readonly peek: number
  readonly feints: number
  readonly twice: boolean
  readonly roams: boolean
}
const kind = (id: RivalId, name: string, k: Partial<RivalKind>): RivalKind => ({ id, name, rest: [1, 2], look: [0.45, 0.9], wind: 0.85, air: 1.25, size: 1, wild: 1, wary: 0.35, tall: 12, wide: 5.8, peek: 0, feints: 0, twice: false, roams: false, ...k })

export const RIVALS: Readonly<Record<RivalId, RivalKind>> = {
  // Up and down, up and down. Its ears stick out over the wall.
  hare: kind("hare", "Skip", { rest: [0.7, 1.3], look: [0.35, 0.8], wild: 1.15 }),
  // Slow and broad, with a big ball and all day to throw it.
  badger: kind("badger", "Barrow", { rest: [1.3, 2.2], look: [0.6, 1.1], wind: 1.35, air: 1.4, size: 2, wary: 0.1, tall: 10.5, wide: 6.6 }),
  // A long neck. It lobs over everything.
  heron: kind("heron", "Stilt", { look: [0.6, 1.1], wind: 1, air: 1.85, tall: 15, wide: 5.8, wild: 0.9 }),
  // Small, and never where it was.
  mole: kind("mole", "Nub", { rest: [0.8, 1.4], look: [0.5, 0.9], tall: 9.5, wide: 5.8, roams: true, wary: 0.2 }),
  // Two throws, one after the other.
  owl: kind("owl", "Hattie", { rest: [1.4, 2.2], twice: true, wind: 0.8, tall: 11.5, wild: 1.1 }),
  // Half of its throws are not throws.
  fox: kind("fox", "Fennel", { rest: [0.8, 1.5], feints: 0.45, wind: 0.8, air: 1.1, wary: 0.6 }),
  // It never quite hides: antlers.
  moose: kind("moose", "Grand", { rest: [1.2, 1.9], wind: 1.15, size: 2, air: 1.3, tall: 13, wide: 6.6, peek: 0.12, wary: 0.2 }),
  // A hill that got up.
  hob: kind("hob", "Old Hob", { rest: [0.6, 1.1], look: [0.3, 0.6], wind: 1.05, size: 3, air: 1.4, tall: 13, wide: 6.6, peek: 0.12, wary: 0.35, wild: 0.7 }),
}
