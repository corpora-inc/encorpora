// Painted pebbles: twelve ways to win, each found by doing it. The pebble
// shows the way, so a page of them is a page of ideas.

import { Board, placeOf } from "./board.ts"

export type Pebble = "across" | "down" | "slant" | "corner" | "middle" | "fork" | "saved" | "late" | "quick" | "second" | "fly" | "comeback"
/** The commonest first. */
export const PEBBLES: readonly { readonly id: Pebble; readonly name: string }[] = [
  { id: "across", name: "A row across" },
  { id: "down", name: "A row down" },
  { id: "slant", name: "A slanting row" },
  { id: "middle", name: "Won without the middle" },
  { id: "saved", name: "Stopped the toad, then won" },
  { id: "quick", name: "Won in as few as can be" },
  { id: "second", name: "Won after the toad began" },
  { id: "corner", name: "From the corner of a big pond" },
  { id: "fork", name: "Two ways to win at once" },
  { id: "fly", name: "Won with the dragonfly" },
  { id: "late", name: "Won on the last pad" },
  { id: "comeback", name: "Won after losing to that toad" },
]
export const pebbleBit = (id: Pebble): number => 1 << PEBBLES.findIndex((p) => p.id === id)

/** Which pebbles this win earns. `lost`: how many games in a row this toad had won. */
export function pebblesFor(b: Board, moves: readonly number[], lost: number): Pebble[] {
  if (b.winner !== 1) return []
  const out: Pebble[] = []
  const { rules } = b
  const n = b.shape.across
  // On nine boards the row that wins is of boards.
  for (const line of rules.nine ? [b.boardRow() ?? []].map((l) => l.map((k) => k * 9)) : b.wins()) {
    if (line.length < 2) continue
    const [p, q] = [placeOf(rules, line[0] as number), placeOf(rules, line[1] as number)]
    out.push(p.y === q.y ? "across" : p.x === q.x ? "down" : "slant")
    if (n > 3 && !rules.nine && line.some((c) => c === 0 || c === n - 1 || c === n * (n - 1) || c === n * n - 1)) out.push("corner")
  }
  if (!rules.nine && !rules.sinks && n % 2 === 1 && b.cells[(n * n - 1) / 2] !== 1) out.push("middle")
  if (b.first === 2) out.push("second")
  if (lost > 0) out.push("comeback")
  // The game again, a move at a time: what the child did on the way.
  let again = new Board(rules, b.seed, b.first)
  let mine = 0
  let saved = false
  let fork = false
  let flew = false
  for (const m of moves) {
    const childs = again.turn === 1
    if (childs) {
      mine += 1
      saved ||= again.finishes(m, 2)
      flew ||= m === again.fly
    }
    again = again.after(m)
    if (childs && !rules.nine && again.winner === 0 && again.threats(1).length > 1) fork = true
  }
  if (saved) out.push("saved")
  if (fork) out.push("fork")
  if (flew) out.push("fly")
  if (mine === rules.need && !rules.nine) out.push("quick")
  if (!rules.sinks && !rules.nine && b.cells.every((c) => c !== 0)) out.push("late")
  return [...new Set(out)]
}
