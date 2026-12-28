// Small children who try, simulated: they see their own row sometimes, the
// toad's less often, and else go on as a child who reads left to right does.
// A cure for pressing pads without looking must not fall on them.

import { stream } from "../../../../parts/rng/index.ts"
import { placeOf } from "../core/board.ts"
import type { Player } from "../core/ponds.ts"
import type { ChildName } from "../core/toad.ts"
import { GAMES_A_VISIT, visits } from "./visits.ts"

/** `own`: how often it takes a row it could make; `stop`: how often it stops the toad's; else `habit`. */
const tries = (own: number, stop: number, habit: Player): Player => (m) => {
  const b = m.board
  const rng = stream(m.seed, `kid ${b.count}`)
  const free = b.legal()
  const [takes, stops] = [rng.chance(own), rng.chance(stop)]
  const mine = takes ? free.find((c) => b.finishes(c, 1)) : undefined
  const theirs = stops ? free.find((c) => b.finishes(c, 2)) : undefined
  return mine ?? theirs ?? habit(m)
}
/** The first free pad, as a line of words is read. */
const reading: Player = (m) => m.board.legal()[0] as number
/** Goes along the row it is nearest to, from its left or its top. */
const along: Player = (m) => {
  const b = m.board
  const open = b.rules.nine ? [] : b.shape.lines.filter((l) => !l.some((c) => b.cells[c] === 2 || b.cells[c] === 3))
  const mine = (l: readonly number[]) => l.filter((c) => b.cells[c] === 1).length
  const best = open.reduce<readonly number[] | null>((a, l) => (a === null || mine(l) > mine(a) ? l : a), null)
  return best?.find((c) => b.can(c)) ?? stream(m.seed, `kid else ${b.count}`).pick(b.legal())
}

/** `before`: wins in 100 on the first visit, and over ten, when no toad minded how a child goes about it. */
export const TRYING: readonly { readonly name: string; readonly play: Player; readonly before: readonly [number, number] }[] = [
  { name: "reading order, takes half of its rows, stops one in five", play: tries(0.5, 0.2, reading), before: [61, 45] },
  { name: "reading order, takes most of its rows, stops one in three", play: tries(0.8, 0.35, reading), before: [73, 47] },
  { name: "builds left to right, takes every row, stops one in ten", play: tries(1, 0.1, along), before: [74, 53] },
]
/** The free pad that comes first in some order of columns and rows: a hand that looks at nothing. */
const by = (order: (x: number, y: number, n: number) => number): Player => (m) => {
  const b = m.board
  const rank = (cell: number) => {
    const { x, y } = placeOf(b.rules, cell)
    return order(x, y, b.shape.across)
  }
  return b.legal().reduce((best, c) => (rank(c) < rank(best) ? c : best))
}
/** Hands that press without looking, in every order anyone has thought of. */
export const HANDS: Readonly<Record<string, Player>> = {
  "first free": reading,
  "last free": (m) => m.board.legal().at(-1) as number,
  columns: by((x, y) => x * 20 + y),
  slants: by((x, y) => (x + y) * 20 + x),
  spiral: by((x, y, n) => {
    const c = (n - 1) / 2
    return -100 * Math.max(Math.abs(x - c), Math.abs(y - c)) + 10 * Math.atan2(y - c, x - c)
  }),
  "middle of what is free": (m) => {
    const free = m.board.legal()
    return free[free.length >> 1] as number
  },
  random: (m) => stream(m.seed, `hand ${m.board.count}`).pick(m.board.legal()),
}
/** Tries in reading order; `watches`: has found out that the toad's eyes tell where it goes next. */
export const watcher = (watches: boolean): Player => tries(0.8, watches ? 0.9 : 0.1, reading)

/** Wins in 100 on the first visit and over all of them, and the most visits running with none, for `children` children alike. */
export async function lived(play: ChildName | Player, children: number, sessions: number): Promise<{ first: number; all: number; longest: number }> {
  let [first, all, longest] = [0, 0, 0]
  for (let k = 1; k <= children; k++) {
    const { record } = await visits(play, sessions, k)
    first += record[0]?.[0] ?? 0
    let dry = 0
    for (const [won] of record) {
      all += won
      dry = won > 0 ? 0 : dry + 1
      longest = Math.max(longest, dry)
    }
  }
  return { first: (first / children / GAMES_A_VISIT) * 100, all: (all / children / sessions / GAMES_A_VISIT) * 100, longest }
}
