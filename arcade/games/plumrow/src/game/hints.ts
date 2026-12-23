// What the hint button shows. It never plays: it points at a drop that does
// not lose and is not the best one, or lights up the fruit that matters and
// leaves the place to be found. So many in a game, with drops of the child's
// own between them (arcade/parts/search/teach.ts).

import { type HintsSpec, teach } from "../../../../parts/search/index.ts"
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

/** From what each drop is worth (every one of them scored exactly). */
export function shown(p: Position, side: Side, scores: readonly Scored[], seed: number): Shown {
  const { kind, move } = teach(scores, new PartRng(seed), -PROVEN)
  if (kind === "only") {
    const cell = kindOf(move) === DROP ? p.landing(colOf(move)) : -1
    const foe = other(side)
    // What makes it the only one: a row of theirs through that place, or the one they have most of.
    for (const cells of [rowOf(p, foe, 2, cell), rowOf(p, foe, 2)]) if (cells.length > 0) return { kind: "look", cells, mine: false }
  }
  return { kind: "move", move }
}
