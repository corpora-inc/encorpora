// Players for scripts: the title's demo, the stress load, the simulated
// children in `tools/players.ts`, and the tests.
//
//   careless: a young child. Takes a clear when one is plain to see (the
//             board lights the lines a drop would clear) about half the
//             time; otherwise puts a piece anywhere it fits.
//   middle:   a child who has the idea. Takes the biggest clear it can see
//             most of the time; otherwise puts the piece snugly against what
//             is there, on the lines of a friend, bud or crust and toward
//             lines that are nearly full, without making holes. It looks at
//             one piece at a time and never ahead.
//   careful:  an older child who thinks one placement ahead: the hint's move.

import { BUD, SLEEPER } from "./board.ts"
import type { Game } from "./game.ts"
import type { Rng } from "./rng.ts"
import { CRUST, SHAPES } from "./shapes.ts"
import { bestMove, type Move, moves } from "./solver.ts"

function lineCount(game: Game, m: Move): number {
  const child = game.clone()
  const r = child.playAhead(m[0], m[1], m[2])
  return r.outcome.rows.length + r.outcome.cols.length
}

/** What a clear does that a child can see: lines, and the friends, buds and crusts in them. */
function clearWorth(game: Game, m: Move): number {
  const child = game.clone()
  const r = child.playAhead(m[0], m[1], m[2])
  const o = r.outcome
  const lines = o.rows.length + o.cols.length
  if (lines === 0) return 0
  return lines + 2 * (o.freed.length + o.bloomed.length + o.kelpCut.length) + o.removed.filter((c) => c.mat === CRUST).length + o.cracked.length
}

/** Cells a child aims at: a friend or bud under the sand, a crust, kelp. */
function targets(game: Game): Set<number> {
  const b = game.board
  const out = new Set<number>()
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const i = b.index(x, y)
      const u = b.under[i] as number
      if (u === SLEEPER || u === BUD || b.mat[i] === CRUST || b.grid.isKelp(x, y)) out.add(y * 16 + x)
    }
  }
  return out
}

export function carelessMove(game: Game, rng: Rng): Move | null {
  const all = moves(game)
  if (all.length === 0) return null
  if (rng.next() < 0.5) {
    const clearing = all.filter((m) => lineCount(game, m) > 0)
    if (clearing.length > 0) return rng.pick(clearing)
  }
  return rng.pick(all)
}

/** How snugly a piece sits: sides against walls or tiles, toward full lines, less holes. */
function snug(game: Game, m: Move, aim: Set<number>): number {
  const g = game.board.grid
  const shape = SHAPES[game.tray[m[0]] as number] as (typeof SHAPES)[number]
  const mine = new Set(shape.cells.map(([cx, cy]) => (m[2] + cy) * 16 + m[1] + cx))
  const full = (x: number, y: number) => x < 0 || y < 0 || x >= g.w || y >= g.h || !g.isOpen(x, y) || mine.has(y * 16 + x)
  let score = 0
  const rows = new Set<number>()
  const cols = new Set<number>()
  const aimRows = new Set([...aim].map((k) => k >> 4))
  const aimCols = new Set([...aim].map((k) => k & 15))
  for (const [cx, cy] of shape.cells) {
    const x = m[1] + cx
    const y = m[2] + cy
    rows.add(y)
    cols.add(x)
    // Toward the friend: a piece laid on a sleeper's row or column.
    if (aimRows.has(y) || aimCols.has(x)) score += 1
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx
      const ny = y + dy
      if (mine.has(ny * 16 + nx)) continue
      if (full(nx, ny)) score += 1
      else if (full(nx + 1, ny) && full(nx - 1, ny) && full(nx, ny + 1) && full(nx, ny - 1)) score -= 3
    }
  }
  for (const y of rows) {
    let n = 0
    let want = 0
    for (let x = 0; x < g.w; x++) {
      if (full(x, y)) n += 1
      if (aim.has(y * 16 + x)) want = 1
    }
    score += (n / g.w) ** 2 * (2 + 4 * want)
  }
  for (const x of cols) {
    let n = 0
    let want = 0
    for (let y = 0; y < g.h; y++) {
      if (full(x, y)) n += 1
      if (aim.has(y * 16 + x)) want = 1
    }
    score += (n / g.h) ** 2 * (2 + 4 * want)
  }
  return score
}

export function middleMove(game: Game, rng: Rng): Move | null {
  const all = moves(game)
  if (all.length === 0) return null
  if (rng.next() < 0.85) {
    let best: Move[] = []
    let most = 0
    for (const m of all) {
      const n = clearWorth(game, m)
      if (n > most) {
        most = n
        best = [m]
      } else if (n === most && n > 0) best.push(m)
    }
    if (best.length > 0) return rng.pick(best)
  }
  // One piece at a time: the child picks a piece, then a snug place for it.
  const slots = [...new Set(all.map((m) => m[0]))]
  const slot = rng.pick(slots)
  const aim = targets(game)
  let best: Move[] = []
  let top = -Infinity
  for (const m of all) {
    if (m[0] !== slot) continue
    const s = snug(game, m, aim) + rng.next() * 0.5
    if (s > top) {
      top = s
      best = [m]
    }
  }
  return best[0] ?? null
}

export function carefulMove(game: Game): Move | null {
  return bestMove(game)
}
