// Which squares the bird plants for a child who has been leaning on it: the
// ones a person would reach last, so that the hard step in the middle has
// less behind it. The squares a child can find at once stay the child's.

import type { Puzzle } from "./scramble.ts"
import { nextStep } from "./teach.ts"

export function toPlant(puzzle: Pick<Puzzle, "shape" | "givens">, count: number): number[] {
  if (count <= 0) return []
  const val = [...puzzle.givens]
  const removed = val.map(() => 0)
  const order: number[] = []
  while (true) {
    const step = nextStep(puzzle.shape, val, removed)
    if (!step) break
    if (step.put) {
      val[step.put.cell] = step.put.digit
      order.push(step.put.cell)
    }
    for (const o of step.out) removed[o.cell] = (removed[o.cell] as number) | o.bits
  }
  // Every second one from the end, so they lie about the board and are not all of one corner.
  const late = [...order].reverse()
  return [...late.filter((_, i) => i % 2 === 0), ...late.filter((_, i) => i % 2 === 1)].slice(0, Math.min(count, Math.max(0, order.length - 4)))
}
