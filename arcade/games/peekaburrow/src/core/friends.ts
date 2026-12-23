// The friends who come over to play, each a memory of its own kind. They are
// met in order: win against one and the next one knocks.

import type { Setup } from "./game.ts"
import type { Traits } from "./mind.ts"
import { FOLK, type Folk, type SetId } from "./pictures.ts"
import { Rng } from "../../../../parts/rng/index.ts"

export type Friend = {
  readonly id: string
  readonly name: string
  readonly folk: Folk
  /** One line on the card: how this friend plays. */
  readonly manner: string
  readonly traits: Traits
  /** Seconds this friend takes to choose. */
  readonly pace: number
}

export const FRIENDS: readonly Friend[] = [
  { id: "dabble", name: "Dabble", folk: "duckling", manner: "Forgets, and laughs", pace: 0.75, traits: { notice: 0.3, fade: 0.3, muddle: 0.35, hold: 3, wise: false } },
  { id: "velvet", name: "Velvet", folk: "mole", manner: "Often next door", pace: 0.95, traits: { notice: 0.7, fade: 0.1, muddle: 0.45, hold: 5, wise: false } },
  { id: "nibble", name: "Nibble", folk: "mouse", manner: "Quick, short memory", pace: 0.5, traits: { notice: 0.95, fade: 0.04, muddle: 0.08, hold: 4, wise: false } },
  { id: "bumble", name: "Bumble", folk: "bear", manner: "Slow and steady", pace: 1.15, traits: { notice: 0.7, fade: 0.02, muddle: 0.08, hold: 9, wise: false } },
  { id: "clover", name: "Clover", folk: "rabbit", manner: "All ears", pace: 0.7, traits: { notice: 0.85, fade: 0.015, muddle: 0.04, hold: 12, wise: false } },
  { id: "russet", name: "Russet", folk: "fox", manner: "Keeps new doors secret", pace: 0.8, traits: { notice: 0.93, fade: 0.008, muddle: 0.02, hold: 18, wise: true } },
  { id: "moonwit", name: "Moonwit", folk: "owl", manner: "Never forgets", pace: 0.9, traits: { notice: 1, fade: 0, muddle: 0, hold: 99, wise: true } },
]

/** Matches lost until a friend plays just like Dabble. */
export const EASED_BY = 4
/**
 * A friend who has just won plays a little more like Dabble, a step for each
 * match the child has lost, and takes one step back for each the child wins:
 * nobody says so.
 */
export function eased(f: Friend, run: number): Traits {
  const k = Math.max(0, Math.min(1, run / EASED_BY))
  if (k === 0) return f.traits
  const soft = (FRIENDS[0] as Friend).traits
  if (k === 1) return soft
  const to = (a: number, b: number) => a + (b - a) * k
  const hard = f.traits
  return { notice: to(hard.notice, soft.notice), fade: to(hard.fade, soft.fade), muddle: to(hard.muddle, soft.muddle), hold: Math.max(soft.hold, Math.round(to(Math.min(18, hard.hold), soft.hold))), wise: hard.wise && k < 0.4 }
}

export const friendById = (id: string): Friend | null => FRIENDS.find((f) => f.id === id) ?? null
export const folkIndex = (f: Friend) => FOLK.indexOf(f.folk)

export const YARDS = [
  { id: "small", name: "Small", cells: 12 },
  { id: "middle", name: "Middle", cells: 20 },
  { id: "large", name: "Large", cells: 30 },
] as const
export type YardId = (typeof YARDS)[number]["id"]

/** A match with a friend: the sets change from match to match; the stronger friends like near twins. */
export function matchSetup(friend: Friend, yard: YardId, seed: number): Setup {
  const rng = new Rng(seed ^ 0x5eed)
  const rank = FRIENDS.indexOf(friend)
  const cells = (YARDS.find((y) => y.id === yard) ?? YARDS[0]).cells
  const easy: SetId[] = ["folk", "pantry", "attic"]
  const wide: SetId[] = ["folk", "pantry", "attic", "snails", "hats", "socks", "tea", "caps", "moths", "moods"]
  const set = rng.pick(rank < 2 ? easy : wide)
  return { cells, group: 2, set, near: rank < 2 ? 0 : rank < 5 ? 1 : 2, twists: rank >= 4 && yard !== "small" ? { swap: { every: 6, size: 2 } } : {}, hello: 0, seed, lanterns: null, versus: true }
}
