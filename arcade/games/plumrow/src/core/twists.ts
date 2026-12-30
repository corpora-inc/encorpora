// The ways to play: the plain game and its twists.

import { CLASSIC, type Rules } from "./board.ts"
import { hashSeed, Rng } from "./rng.ts"

export type TwistId = "classic" | "cones" | "pull" | "wild" | "wide" | "mix"

export type Twist = {
  readonly id: TwistId
  readonly name: string
  readonly about: string
  /** Opens after so many animals beaten. */
  readonly opens: number
}

export const TWISTS: readonly Twist[] = [
  { id: "classic", name: "Four in a row", about: "Four of yours in a row.", opens: 0 },
  { id: "cones", name: "Pine cones", about: "Pine cones got there first. New places every game.", opens: 2 },
  { id: "pull", name: "Pick from below", about: "Drop a fruit, or pick one of yours from below.", opens: 3 },
  { id: "wild", name: "Dewdrop", about: "One dewdrop each. It counts for both of you.", opens: 4 },
  { id: "wide", name: "Five in a row", about: "A wider trellis, and five to a row.", opens: 5 },
  { id: "mix", name: "Mixed basket", about: "A surprise every time.", opens: 7 },
]

export const twistOf = (id: string): Twist | null => TWISTS.find((t) => t.id === id) ?? null

const none: readonly number[] = []

/** Cones at the feet of some columns: three to six of them, never more than two deep, never a full middle. */
function cones(rng: Rng, w: number): number[] {
  const list = Array.from({ length: w }, () => 0)
  let left = 3 + rng.int(4)
  while (left > 0) {
    const c = rng.int(w)
    if ((list[c] as number) >= 2) continue
    list[c] = (list[c] as number) + 1
    left -= 1
  }
  return list
}

/** Which trellises are dealt: 1 had seven rows where it takes five, and a game ran near sixty drops. A game kept from then is played out on its own. */
export type Boards = 1 | 2

/** The rules of one game of a twist. The same seed always gives the same trellis. */
export function rulesFor(id: TwistId, seed: number, boards: Boards = 2): Rules {
  const five = boards === 1 ? 7 : 5
  const rng = new Rng(hashSeed(`${id}:${seed}`))
  switch (id) {
    case "classic":
      return CLASSIC
    case "cones":
      return { ...CLASSIC, cones: cones(rng, 7) }
    case "pull":
      return { ...CLASSIC, pop: true }
    case "wild":
      return { ...CLASSIC, wild: true }
    case "wide":
      return { w: 9, h: five, n: 5, pop: false, wild: false, cones: none }
    case "mix": {
      const sizes = [
        [7, 6, 4],
        [8, 6, 4],
        [6, 7, 4],
        [8, 7, 4],
        [9, five, 5],
      ] as const
      const [w, h, n] = rng.pick(sizes)
      // At least two things are different.
      const plain = w === 7
      let pop = rng.next() < 0.4
      let wild = rng.next() < 0.5
      let cone = rng.next() < 0.6
      if (plain && Number(pop) + Number(wild) + Number(cone) < 2) {
        wild = true
        if (!pop) cone = true
      } else if (!pop && !wild && !cone) {
        if (rng.next() < 0.5) cone = true
        else pop = true
      }
      return { w, h, n, pop, wild, cones: cone ? cones(rng, w) : none }
    }
  }
}
