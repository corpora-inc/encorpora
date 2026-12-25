// Children, simulated: how each plants, in one round of the light. They know
// nothing of what the garden is counting. The careful one now and then copies
// the picture in the dancer's thought; the careless one only paints.

import type { Rng } from "../../../../parts/rng/index.ts"
import { bedOf, DRUMS, put, rake, ROWS, type Pot } from "./bed.ts"
import { example, wishOf } from "./dance.ts"
import { mothTune } from "./moths.ts"

export type Child = {
  /** Rounds of the light in a visit. */
  readonly rounds: number
  /** How often anything is changed in one. */
  readonly busy: number
  /** Of those, how often the dream is copied, square by square. */
  readonly dreams: number
}
export const CHILDREN = {
  careless: { rounds: 26, busy: 0.4, dreams: 0 },
  middling: { rounds: 36, busy: 0.45, dreams: 0.03 },
  careful: { rounds: 48, busy: 0.55, dreams: 0.1 },
} as const satisfies Record<string, Child>

/** What a child does to a bed in one round. `found`: the dances it has, as bits. `moth`: the next to come. */
export function tend(pot: Pot, child: Child, found: number, moth: number, rng: Rng): void {
  if (rng.next() > child.busy) return
  const { cols } = bedOf(pot.bed)
  const wish = wishOf(found, pot.bed)
  if (rng.next() < child.dreams) {
    if (!wish) {
      pot.tune = [...mothTune(moth)]
      return
    }
    const as = example(wish, pot.bed)
    pot[as.kind] = [...as[as.kind]]
    return
  }
  // A bed too full to hear is raked, now and then.
  if (rng.next() < 0.05) rake(pot)
  for (let n = 1 + Math.floor(rng.next() * 3); n > 0; n--) {
    const drums = rng.next() < 0.25
    const [col, row] = [Math.floor(rng.next() * cols), Math.floor(rng.next() * (drums ? DRUMS : ROWS))]
    const tune = drums ? pot.drums : pot.tune
    put(tune, col, row, (((tune[col] ?? 0) >> row) & 1) === 0 || rng.next() < 0.3)
  }
}
