// Three simulated children, to measure the animals by. Not the game's own
// players: only the tools and the tests use them.

import { type Animal, Thinker } from "./animals.ts"
import type { Position } from "./board.ts"
import { Rng } from "./rng.ts"

export type ChildId = "young" | "careless" | "middle" | "careful"

const child = (id: ChildId, mind: Animal["mind"]): Animal => ({ id: "nodkin", name: id, kind: "child", about: "", manner: "patient", mind })

export const CHILDREN: Readonly<Record<ChildId, Animal>> = {
  // Five, and new to it: sees half of its own rows and a third of the others', and likes the look of a column.
  young: child("young", { win: 0.55, stop: 0.32, slant: 0.4, tower: 0.4, care: 0.05, depth: 0, nodes: 0, loose: 20, farsight: false }),
  // Six years old, chattering: takes three wins in four, stops half of the other side's, builds near the middle.
  careless: child("careless", { win: 0.75, stop: 0.5, slant: 0.6, tower: 0.5, care: 0.15, depth: 0, nodes: 0, loose: 14, farsight: false }),
  // Ten, has played a while: seldom misses a row, looks at the reply.
  middle: child("middle", { win: 0.97, stop: 0.9, slant: 0.85, tower: 0.9, care: 0.7, depth: 2, nodes: 2_000, loose: 7, farsight: false }),
  // Thirteen, and means it.
  careful: child("careful", { win: 1, stop: 1, slant: 0.98, tower: 1, care: 1, depth: 5, nodes: 12_000, loose: 2, farsight: false }),
}

/** Play a game out: 0 or 1 for the winner's side, 2 for shared. */
export function playOut(position: Position, first: Animal, second: Animal, seed: number, losses: readonly [number, number] = [0, 0]): number {
  const rng = new Rng(seed)
  const a = rng.int(1 << 30)
  const b = rng.int(1 << 30)
  while (position.result === -1) {
    const t = position.turn === 0 ? new Thinker(position, first, a, losses[0]) : new Thinker(position, second, b, losses[1])
    if (!position.play(t.finish())) throw new Error("plumrow: an animal made a move that is not allowed")
  }
  return position.result
}
