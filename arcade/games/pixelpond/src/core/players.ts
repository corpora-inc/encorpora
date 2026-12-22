// Children, simulated: they look along the lines for something the clues
// prove, sometimes do not see it, sometimes plant on a hunch, and ask the hint
// when they have looked in vain. They play through the real rules (Round).

import type { Rng } from "../../../../parts/rng/index.ts"
import { PAD, stepsFrom } from "./logic.ts"
import { EMPTY, type Round } from "./round.ts"

export type Child = {
  /** How often a look finds what is there to find. */
  readonly see: number
  /** How often a pad is planted on a hunch, anywhere open. */
  readonly hunch: number
  /** Looks in vain before the hint. */
  readonly patience: number
}
export const CHILDREN = {
  careless: { see: 0.45, hunch: 0.2, patience: 4 },
  middling: { see: 0.65, hunch: 0.09, patience: 7 },
  careful: { see: 0.85, hunch: 0.015, patience: 12 },
  /** Not a child: a thumb on the glass. */
  mindless: { see: 0, hunch: 1, patience: 1 },
} as const satisfies Record<string, Child>

/** To the end; the number of things done. */
export function playOut(round: Round, child: Child, rng: Rng): number {
  let vain = 0
  let acts = 0
  while (!round.done) {
    acts += 1
    if (acts > 5000) throw new Error(`${round.picture.id}: a child could not finish`)
    if (rng.chance(child.hunch)) {
      const open = round.cells.flatMap((c, i) => (c === EMPTY ? [i] : []))
      if (open.length > 0) round.plant(rng.pick(open))
      continue
    }
    const steps = stepsFrom(round.clues, round.known)
    if (rng.chance(child.see) && steps.length > 0) {
      vain = 0
      const step = [...steps].sort((a, b) => a.ways - b.ways)[rng.int(Math.min(2, steps.length))] as (typeof steps)[number]
      for (const f of step.found) if (f.is === PAD) round.plant(f.cell)
      else if (round.cells[f.cell] === EMPTY) round.pebble(f.cell)
      continue
    }
    vain += 1
    if (vain < child.patience) continue
    vain = 0
    const hint = round.hint()
    if (hint) round.take(hint)
  }
  return acts
}
