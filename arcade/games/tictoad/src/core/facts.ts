// What a card says of the game just played: every one of these is read from
// its moves, so each is so, and no two games need say the same.

import { type Board, placeOf } from "./board.ts"
import type { PondGame } from "./ponds.ts"

export type Fact =
  | { readonly kind: "stopped" | "boards"; readonly n: number }
  | { readonly kind: "near" | "fly" | "two" | "both" | "full" | "round" | "across" | "down" | "slant" }

/** Rows of the toad's that the child's pads stopped: it could have finished there, and then could not. */
export function stopsIn(m: PondGame): number {
  return count(m, (b, move, after) => b.finishes(move, 2) && after.threats(2).length < b.threats(2).length)
}
function count(m: PondGame, is: (before: Board, move: number, after: Board) => boolean): number {
  return m.match.moves.filter((move, i) => {
    const before = m.match.history[i] as Board
    return before.turn === 1 && is(before, move, m.match.history[i + 1] as Board)
  }).length
}

/** All that can truly be said of a game that was not won. Never empty. */
export function factsOf(m: PondGame): readonly Fact[] {
  const b = m.board
  const out: Fact[] = []
  const stopped = stopsIn(m)
  if (stopped > 0) out.push({ kind: "stopped", n: stopped })
  const near = (after: Board) => (b.rules.nine ? 0 : after.winner === 0 ? after.threats(1).length : 0)
  if (count(m, (_, __, after) => near(after) > 1) > 0) out.push({ kind: "two" })
  else if (count(m, (_, __, after) => near(after) > 0) > 0) out.push({ kind: "near" })
  if (count(m, (before, move) => move === before.fly) > 0) out.push({ kind: "fly" })
  const boards = b.boards.filter((x) => x === 1).length
  if (boards > 0) out.push({ kind: "boards", n: boards })
  if (b.winner === 3 && !b.rules.nine) out.push({ kind: b.rules.sinks ? "round" : "full" })
  if (out.length > 0) return out
  if (b.winner === 3) return [{ kind: "both" }]
  // Then where its row went: worth knowing for the next one.
  const line = b.wins()[0]
  const [p, q] = line ? [placeOf(b.rules, line[0] as number), placeOf(b.rules, line[1] as number)] : [{ x: 0, y: 0 }, { x: 1, y: 0 }]
  return [{ kind: p.y === q.y ? "across" : p.x === q.x ? "down" : "slant" }]
}
