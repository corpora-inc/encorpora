// The jam cellar: one jar for each way of winning (and one for sharing). Jars
// ask for a different game, not a better player, so there is always another to
// try for.

import type { AnimalId } from "./animals.ts"
import { kindOf, other, POP, type Position, type Side, WILD } from "./board.ts"
import type { TwistId } from "./twists.ts"

/** What there is to say about a game that has ended. */
export type Facts = {
  readonly who: AnimalId
  readonly twist: TwistId
  readonly won: boolean
  readonly shared: boolean
  /** Which way the child's rows ran: 0 a column, 1 a row, 2 slanting. */
  readonly dirs: readonly number[]
  readonly rows: number
  /** The most cells in one straight row of the child's. */
  readonly longest: number
  /** The child's own moves. */
  readonly mine: number
  readonly total: number
  readonly second: boolean
  readonly helped: boolean
  /** They were about to finish a row. */
  readonly close: boolean
  /** The child had two places to win at once. */
  readonly trap: boolean
  readonly pulled: boolean
  readonly dewdrop: boolean
  readonly floor: boolean
  readonly top: boolean
  readonly corner: boolean
  readonly winsOver: number
}

export function factsOf(p: Position, side: Side, about: { who: AnimalId; twist: TwistId; helped: boolean; winsOver: number }): Facts {
  const won = p.result === side
  const lines = won ? p.linesOf(side) : []
  const cells = new Set(lines.flatMap((l) => l.cells))
  const n = p.rules.n
  // Lines the same way that overlap are one longer row.
  let longest = lines.length > 0 ? n : 0
  let rows = lines.length
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i] as { cells: readonly number[]; dir: number }
      const b = lines[j] as { cells: readonly number[]; dir: number }
      const common = a.cells.filter((c) => b.cells.includes(c)).length
      if (a.dir === b.dir && common >= 2) {
        rows -= 1
        longest = Math.max(longest, n * 2 - common)
      }
    }
  }
  const last = p.moves.at(-1) ?? 0
  const before = won ? p.before(1) : null
  const r = (cell: number) => cell % p.h
  const c = (cell: number) => Math.floor(cell / p.h)
  const has = (test: (cell: number) => boolean) => [...cells].some(test)
  return {
    who: about.who,
    twist: about.twist,
    won,
    shared: p.result === 2,
    dirs: [...new Set(lines.map((l) => l.dir))],
    rows: Math.max(lines.length > 0 ? 1 : 0, rows),
    longest,
    mine: p.moves.filter((_, i) => i % 2 === side).length,
    total: p.moves.length,
    second: side === 1,
    helped: about.helped,
    close: before ? before.winsNow(other(side)).length > 0 : false,
    trap: before ? before.winsNow(side).length >= 2 : false,
    pulled: won && kindOf(last) === POP,
    dewdrop: has((cell) => p.cells[cell] === WILD),
    floor: lines.some((l) => l.cells.every((cell) => r(cell) === 0)),
    top: has((cell) => r(cell) === p.h - 1),
    corner: has((cell) => (c(cell) === 0 || c(cell) === p.w - 1) && (r(cell) === 0 || r(cell) === p.h - 1)),
    winsOver: about.winsOver,
  }
}

export type Jar = {
  readonly id: string
  readonly name: string
  /** How to fill it. */
  readonly how: string
  /** The jam: its color. */
  readonly jam: string
  readonly test: (f: Facts) => boolean
}

const win = (test: (f: Facts) => boolean) => (f: Facts) => f.won && test(f)

export const JARS: readonly Jar[] = [
  { id: "level", name: "Level Jelly", how: "Win with a row straight across.", jam: "#c2355b", test: win((f) => f.dirs.includes(1)) },
  { id: "tower", name: "Tower Jam", how: "Win with a row straight up.", jam: "#7a3fa8", test: win((f) => f.dirs.includes(0)) },
  { id: "slope", name: "Stairberry", how: "Win with a slanting row.", jam: "#e0752d", test: win((f) => f.dirs.includes(2)) },
  { id: "floor", name: "Windfall Butter", how: "Win with a row along the ground.", jam: "#a8672c", test: win((f) => f.floor) },
  { id: "top", name: "Treetop Honey", how: "Win with a row that touches the top.", jam: "#f0b429", test: win((f) => f.top) },
  { id: "corner", name: "Corner Curd", how: "Win with a row that uses a corner.", jam: "#f4d35e", test: win((f) => f.corner) },
  { id: "quick", name: "Quick Pickle", how: "Win with your sixth fruit, or sooner.", jam: "#8ab833", test: win((f) => f.mine <= 6) },
  { id: "slow", name: "Slow Simmer", how: "Win with thirty fruits or more on the trellis.", jam: "#6b2737", test: win((f) => f.total >= 30) },
  { id: "second", name: "Afterthought", how: "Win a game they started.", jam: "#3d8f8a", test: win((f) => f.second) },
  { id: "alone", name: "Own Recipe", how: "Win with no hint, no undo and no ladybirds.", jam: "#b23a8a", test: win((f) => !f.helped) },
  { id: "trap", name: "Two-Way Trifle", how: "Have two places to win at the same time.", jam: "#e2506b", test: win((f) => f.trap) },
  { id: "close", name: "Phew Preserve", how: "Win when they were one fruit away.", jam: "#4f86c6", test: win((f) => f.close) },
  { id: "twice", name: "Double Damson", how: "Finish two rows with one fruit.", jam: "#50409a", test: win((f) => f.rows >= 2) },
  { id: "long", name: "Long Ladle", how: "Make a row one longer than you need.", jam: "#d1495b", test: win((f) => f.longest > (f.twist === "wide" ? 5 : 4)) },
  { id: "shared", name: "Peace Pudding", how: "Fill the whole trellis with no winner.", jam: "#f2a1b3", test: (f) => f.shared },
  { id: "cones", name: "Pine Syrup", how: "Win among the pine cones.", jam: "#5f7f3a", test: win((f) => f.twist === "cones") },
  { id: "pull", name: "Bottom Drawer", how: "Win a game of Pick from below.", jam: "#94623f", test: win((f) => f.twist === "pull") },
  { id: "pulled", name: "Tumble Compote", how: "Finish a row by picking one from below.", jam: "#c97b3c", test: win((f) => f.pulled) },
  { id: "wild", name: "Morning Dew", how: "Win a game of Dewdrop.", jam: "#7fd1c7", test: win((f) => f.twist === "wild") },
  { id: "dewdrop", name: "Dewdrop Glaze", how: "Win with the dewdrop in your row.", jam: "#9fd8f0", test: win((f) => f.dewdrop) },
  { id: "wide", name: "Big Batch", how: "Win a game of Five in a row.", jam: "#8e3b63", test: win((f) => f.twist === "wide") },
  { id: "mix", name: "Mixed Fruit", how: "Win a Mixed basket.", jam: "#db7f67", test: win((f) => f.twist === "mix") },
  { id: "friend", name: "Old Friends", how: "Win ten times against one animal.", jam: "#e8985e", test: win((f) => f.winsOver >= 10) },
  { id: "owl", name: "Midnight Marmalade", how: "Win against Hoolow.", jam: "#2f3e75", test: win((f) => f.who === "hoolow") },
]

/** The jars this game fills. */
export const jarsFrom = (f: Facts): number[] => JARS.flatMap((jar, i) => (jar.test(f) ? [i] : []))

