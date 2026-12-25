// Feathers: something a child did in a match, found by doing it. Each is said
// for what happened and only for that. Found five times, a feather turns gold.

import type { Match, Side } from "../../../../parts/turns/index.ts"
import type { Board, State } from "./board.ts"
import { birdOf } from "./board.ts"
import { helped } from "./rivals.ts"

type Told = {
  readonly side: Side
  readonly board: Board
  /** Every position, the first included. */
  readonly states: readonly State[]
  readonly end: State
  readonly mine: number
  readonly theirs: number
  readonly won: boolean
  readonly helped: boolean
}
export type Feat = {
  readonly id: string
  readonly name: string
  readonly say: string
  /**
   * The same as a picture (../game/deeds.ts): rows of niches, "." empty, "x"
   * yours, "o" theirs, a capital the one just put down, "n" yours in a nest,
   * "h" help, not taken; ">" from one tower to the next.
   */
  readonly pic: string
  readonly did: (t: Told) => boolean
}

const myDeeds = (t: Told) => t.states.flatMap((s) => (s.last?.side === t.side ? [s.last] : []))
const held = (t: Told, cells: readonly number[]) => cells.length > 0 && cells.every((c) => t.end.cells[c] === birdOf(t.side))
const nests = (b: Board) => b.perches.filter((c) => b.nest[c])
const corners = (b: Board) => b.perches.filter((c) => b.safe[c] && !b.nest[c])
/** How far behind the child was at worst. */
const behind = (t: Told) => Math.max(...t.states.map((s) => s.counts[t.side === 0 ? 1 : 0] - s.counts[t.side]))

export const FEATS: readonly Feat[] = [
  { id: "song", name: "Morning song", say: "won a tower", pic: "xxo/oxx/xxx", did: (t) => t.won },
  { id: "corner", name: "Corner post", say: "ended with a bird in a corner", pic: "x../.../...", did: (t) => corners(t.board).some((c) => held(t, [c])) },
  { id: "three", name: "Fan", say: "turned birds three ways at once", pic: "x.x.x/.ooo./..X..", did: (t) => myDeeds(t).some((d) => d.ways >= 3) },
  { id: "five", name: "Handful", say: "turned five or more at once", pic: "Xoox/o.../o.../o.../x...", did: (t) => myDeeds(t).some((d) => d.turned.length >= 5) },
  { id: "nest", name: "Egg", say: "kept a nest", pic: "n", did: (t) => nests(t.board).some((c) => held(t, [c])) },
  { id: "alone", name: "Own wings", say: "won with no help", pic: "h>xxo/oxx", did: (t) => t.won && !t.helped },
  { id: "late", name: "Last word", say: "won, and placed the last bird", pic: "Xxo/oxx/xox", did: (t) => t.won && t.end.last?.side === t.side },
  { id: "big", name: "Full tree", say: "won with twice their birds", pic: "xx/xx/oo", did: (t) => t.won && t.mine >= 2 * t.theirs },
  { id: "close", name: "By a feather", say: "won by one or two birds", pic: "xxx/oo.", did: (t) => t.won && t.mine - t.theirs <= 2 },
  { id: "back", name: "Comeback", say: "won from four or more behind", pic: "ooo/oox>xxx/oxx", did: (t) => t.won && behind(t) >= 4 },
  { id: "second", name: "After you", say: "won when they began", pic: "O>xxo/oxx", did: (t) => t.won && t.side === 1 },
  { id: "again", name: "Hop hop", say: "moved twice in a row", pic: "X.>xX", did: (t) => t.states.some((s) => s.passed && s.turn === t.side) },
  { id: "edge", name: "Fence", say: "filled a whole side", pic: "xxxx/..../....", did: (t) => sides(t.board).some((side) => held(t, side)) },
  { id: "shared", name: "Two voices", say: "ended with as many birds each", pic: "xx/oo", did: (t) => t.mine === t.theirs },
  { id: "clutch", name: "Full clutch", say: "kept every nest there was", pic: "n.n/.../n.n", did: (t) => nests(t.board).length >= 2 && held(t, nests(t.board)) },
  { id: "eight", name: "Whirlwind", say: "turned eight or more at once", pic: "x..x..x/.o.o.o./..ooo../xooXoox", did: (t) => myDeeds(t).some((d) => d.turned.length >= 8) },
  { id: "four", name: "Four posts", say: "ended with every corner", pic: "x..x/..../..../x..x", did: (t) => corners(t.board).length >= 4 && held(t, corners(t.board)) },
  { id: "wide", name: "Great wing", say: "won a tower of fifty perches or more", pic: "xxxxxxxo/xoxxxxxx/xxxoxxxx/xxxxxxox/oxxxxxxx/xxxxoxxx/xxxxxxxx/xxoxxxxx", did: (t) => t.won && t.board.perches.length >= 50 },
  { id: "rare", name: "Few and far", say: "won with fewer birds at half way", pic: "o.o/.xo>xxx/xxo", did: (t) => t.won && halfway(t) < 0 },
  { id: "sweep", name: "One flock", say: "left none of theirs", pic: "xxx/xxx/xxx", did: (t) => t.theirs === 0 && t.end.cells.includes(birdOf(t.side)) },
]
/** The four straight sides that have every perch in them. */
function sides(b: Board): number[][] {
  const row = (y: number) => Array.from({ length: b.w }, (_, x) => y * b.w + x)
  const col = (x: number) => Array.from({ length: b.h }, (_, y) => y * b.w + x)
  return [row(0), row(b.h - 1), col(0), col(b.w - 1)].filter((line) => line.every((c) => b.perches.includes(c)))
}
function halfway(t: Told): number {
  const half = t.board.perches.length / 2
  const s = t.states.find((x) => x.counts[0] + x.counts[1] >= half) ?? t.end
  return s.counts[t.side] - s.counts[t.side === 0 ? 1 : 0]
}

/** What this match showed, over: the feats of it. `states`: the match played again from its start. */
export function featsOf(match: Match<State, number>, states: readonly State[]): Feat[] {
  const end = states.at(-1) as State
  const { side } = match
  const [mine, theirs] = side === 0 ? end.counts : [end.counts[1], end.counts[0]]
  const told: Told = { side, board: end.board, states, end, mine, theirs, won: mine > theirs, helped: helped(match) }
  return FEATS.filter((f) => f.did(told))
}
