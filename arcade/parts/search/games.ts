// Two small games for the tests of `turns` and `search`: three in a row, and
// four in a row on a board of five by four, where fruit falls to the bottom.
// Both small enough to know the truth about. Not for a real game.

import type { Side } from "../turns/index.ts"
import type { SearchGame } from "./index.ts"

export type Board = { readonly cells: readonly (Side | null)[]; readonly turn: Side; readonly won: Side | null }

const lines = (w: number, h: number, n: number): number[][] => {
  const out: number[][] = []
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
        const [ex, ey] = [x + dx * (n - 1), y + dy * (n - 1)]
        if (ex >= 0 && ex < w && ey < h) out.push(Array.from({ length: n }, (_, i) => (y + dy * i) * w + x + dx * i))
      }
  return out
}

function rowGame(w: number, h: number, n: number, falls: boolean): SearchGame<Board, number> {
  const all = lines(w, h, n)
  const through = Array.from({ length: w * h }, (_, c) => all.filter((l) => l.includes(c)))
  const landing = (s: Board, x: number): number => {
    for (let y = h - 1; y >= 0; y--) if (s.cells[y * w + x] === null) return y * w + x
    return -1
  }
  return {
    start: () => ({ cells: new Array<null>(w * h).fill(null), turn: 0, won: null }),
    turn: (s) => s.turn,
    moves: (s) => (s.won !== null ? [] : falls ? Array.from({ length: w }, (_, x) => x).filter((x) => landing(s, x) >= 0) : s.cells.flatMap((c, i) => (c === null ? [i] : []))),
    play: (s, m) => {
      const at = falls ? landing(s, m) : m
      const cells = [...s.cells]
      cells[at] = s.turn
      const won = (through[at] as number[][]).some((l) => l.every((c) => cells[c] === s.turn))
      return { cells, turn: s.turn === 0 ? 1 : 0, won: won ? s.turn : null }
    },
    over: (s) => s.won ?? (s.cells.includes(null) ? null : "draw"),
    key: (s) => s.cells.map((c) => c ?? "-").join(""),
    judge: (s, side) => {
      let v = 0
      for (const l of all) {
        let mine = 0
        let theirs = 0
        for (const c of l) {
          if (s.cells[c] === side) mine += 1
          else if (s.cells[c] !== null) theirs += 1
        }
        if (theirs === 0) v += mine * mine
        if (mine === 0) v -= theirs * theirs
      }
      return v
    },
  }
}

export const THREE = rowGame(3, 3, 3, false)
export const FOUR = rowGame(5, 4, 4, true)
