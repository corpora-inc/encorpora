// What the hint button shows. It gives no win away and no win for nothing: a
// row to finish or to stop, or a win that can be forced, lights up its fruit and
// leaves the place to be found; where nothing is decided, a good drop is pointed at. A child who takes it is never worse off. So many in a game, with drops of the child's
// own between them (arcade/parts/search/teach.ts).

import type { HintsSpec } from "../../../../parts/search/index.ts"
import { Rng as PartRng } from "../../../../parts/rng/index.ts"
import { colOf, DROP, kindOf, other, type Position, type Side, WILD } from "../core/board.ts"
import { PROVEN, type Scored } from "../core/search.ts"

/** `move`: a drop to try. `look`: fruit to look at, yours or theirs, and nothing said of where to go. */
export type Shown = { readonly kind: "move"; readonly move: number } | { readonly kind: "look"; readonly cells: readonly number[]; readonly mine: boolean }

export const HINTS: HintsSpec = { most: 3, rest: 2, wait: 9 }

/** The fruit of `side` in the fullest row that is still open to it: through `cell`, or anywhere. Nothing under `least`. */
export function rowOf(p: Position, side: Side, least: number, cell = -1): number[] {
  let best: number[] = []
  for (const line of p.shape.lines) {
    if (cell >= 0 && !line.includes(cell)) continue
    const own = line.filter((c) => p.cells[c] === side + 1 || p.cells[c] === WILD)
    if (own.length < least || own.length <= best.length) continue
    if (own.length + line.filter((c) => p.cells[c] === 0).length === line.length) best = own
  }
  return best
}

/** What can be seen with no thinking ahead: a row the child could finish now, or one to stop. */
export function plain(p: Position, side: Side): Shown | null {
  for (const who of [side, other(side)]) {
    const [col] = p.winsNow(who)
    if (col === undefined) continue
    const cells = rowOf(p, who, p.rules.n - 1, p.landing(col))
    if (cells.length > 0) return { kind: "look", cells, mine: who === side }
  }
  return null
}

/** A drop this near the best is about as good: what a pair is worth. In the search's own units. */
export const CLOSE = 5

/**
 * From what each drop is worth; those within `CLOSE` of the best are scored
 * exactly. A win that can be forced is the child's to find: the fruit it is
 * built from light up. The same where only one drop will do. Where there are
 * others about as good, nothing is given away, and the best is pointed at: the
 * second best was tried, and cost a child who thinks one game in fifteen.
 */
export function shown(p: Position, side: Side, scores: readonly Scored[], seed: number): Shown {
  const best = scores[0] as Scored
  const cell = kindOf(best.move) === DROP ? p.landing(colOf(best.move)) : -1
  const forced = best.score >= PROVEN
  const near = scores.filter((x) => x.score > -PROVEN && best.score - x.score <= CLOSE)
  if (!forced && near.length > 1) {
    return { kind: "move", move: new PartRng(seed).pick(near.filter((x) => x.score === best.score)).move }
  }
  // One of the child's own to build on, or theirs to mind.
  const order: readonly Side[] = forced ? [side, other(side)] : [other(side), side]
  for (const [least, at] of [[2, cell], [2, -1], [1, cell], [1, -1]] as const) {
    for (const who of order) {
      const cells = rowOf(p, who, least, at)
      if (cells.length > 0) return { kind: "look", cells, mine: who === side }
    }
  }
  return { kind: "move", move: best.move }
}
