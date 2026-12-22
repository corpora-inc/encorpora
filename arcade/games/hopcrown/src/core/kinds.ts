// The ways to play: the standard game, a small pond for a short game, and
// four that bend one rule each. Each opens with wins, so there is something
// new for weeks.

import { AMERICAN, type Rules } from "./rules.ts"

export type KindId = "little" | "classic" | "dash" | "topsy" | "leaps" | "boulder"

export type Kind = {
  readonly id: KindId
  readonly name: string
  /** What is different, in a few words. */
  readonly rule: string
  readonly rules: Rules
  /** Wins (any pond) that open it. */
  readonly opens: number
  /** The second flower: frogs kept (in Topsy Pond, frogs the rival is left with). */
  readonly keep: number
}

const LITTLE: Rules = { ...AMERICAN, size: 6, rows: 2 }

export const KINDS: readonly Kind[] = [
  { id: "little", name: "Little Pond", rule: "Six frogs each. Quick!", rules: LITTLE, opens: 0, keep: 3 },
  { id: "classic", name: "Big Pond", rule: "Checkers, twelve frogs each.", rules: AMERICAN, opens: 0, keep: 5 },
  { id: "dash", name: "Crown Dash", rule: "The first crown wins.", rules: { ...AMERICAN, rows: 2, goal: "crown" }, opens: 3, keep: 6 },
  { id: "leaps", name: "Long Leaps", rule: "Crowns glide. Hops go backward too.", rules: { ...AMERICAN, back: true, fly: true }, opens: 6, keep: 4 },
  { id: "topsy", name: "Topsy Pond", rule: "Lose all your frogs to win!", rules: { ...AMERICAN, goal: "lose" }, opens: 10, keep: 5 },
  { id: "boulder", name: "Boulder Pond", rule: "Two pads are rocks. Go around.", rules: { ...AMERICAN, rocks: [13, 18] }, opens: 15, keep: 5 },
]

export const kindOf = (id: string): Kind | null => KINDS.find((k) => k.id === id) ?? null

/** A kind's rules with the child's choice of whether hops must be taken. Topsy Pond is nothing without it. */
export function rulesOf(kind: Kind, must: boolean): Rules {
  return must || kind.rules.goal === "lose" ? kind.rules : { ...kind.rules, must: false }
}
