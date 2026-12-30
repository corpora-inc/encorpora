// The solver: a beam search through real play, dealer and all. From each
// kept position it tries every piece in the tray at every place it fits,
// scores what comes of it, and keeps the best few hundred. The first
// position whose goals are met is a proof: its moves replay to a win.
//
// `evaluate` is also the hint's judgement of a move, so a hint points at what
// the solver itself would do.

import { BUD, PEARL, SLEEPER } from "./board.ts"
import { canPlaceAll } from "./dealer.ts"
import type { Game } from "./game.ts"
import { CRUST, SHAPES } from "./shapes.ts"


export type Move = readonly [slot: number, x: number, y: number]

/** How near a cell's row or column is to clearing, 0..1. */
function nearness(x: number, y: number, rowFill: Float64Array, colFill: Float64Array): number {
  return Math.max(rowFill[y] as number, colFill[x] as number)
}

/** How good a position looks: goals first, then targets close to clearing, then room to play. */
export function evaluate(game: Game, before = 0): number {
  // A new tide (`before`: those that had come already) means nothing fit: as bad as stuck, even if the tide then finished the pool.
  if (game.tides > before) return -1e8 * (game.tides - before) + (game.over === "won" ? 1e7 - game.moves : 0)
  if (game.over === "won") return 1e9 - game.moves
  if (game.over) return -1e9
  const b = game.board
  const g = b.grid
  const rowFill = new Float64Array(b.h)
  const colFill = new Float64Array(b.w)
  const colReal = new Float64Array(b.w)
  const colSolid = new Float64Array(b.w)
  for (let y = 0; y < b.h; y++) {
    let real = 0
    let solid = 0
    for (let x = 0; x < b.w; x++) {
      if (g.isRock(x, y)) continue
      real++
      colReal[x] = (colReal[x] as number) + 1
      if (g.isSolid(x, y)) {
        solid++
        colSolid[x] = (colSolid[x] as number) + 1
      }
    }
    rowFill[y] = real > 0 ? solid / real : 0
  }
  for (let x = 0; x < b.w; x++) colFill[x] = (colReal[x] as number) > 0 ? (colSolid[x] as number) / (colReal[x] as number) : 0

  let v = 0
  const wants = new Set(game.goals.map((goal) => goal.kind))
  for (const goal of game.goals) v += 4000 * Math.min(1, game.progress(goal.kind) / Math.max(1, goal.need))

  // Targets: friends, buds, crusts and kelp waiting on a clear.
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const i = b.index(x, y)
      const u = b.under[i] as number
      const near = nearness(x, y, rowFill, colFill)
      if ((u === SLEEPER && (wants.has("free") || game.mode !== "level")) || (u === BUD && wants.has("bloom"))) v += 300 * near * near
      else if (u === PEARL) v += wants.has("pearl") ? 300 * near * near : 20 * near
      if (wants.has("crust") && b.mat[i] === CRUST) v += (b.isHard(x, y) ? 140 : 260) * near * near
      if (wants.has("kelp") && g.isKelp(x, y)) {
        let best = 0
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h || g.isRock(nx, ny)) continue
          best = Math.max(best, nearness(nx, ny, rowFill, colFill))
        }
        v += 260 * best * best
      }
    }
  }

  // Room to play: open cells, few single holes, the tray still placeable.
  const open = g.openCells()
  v += open * 6
  let holes = 0
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      if (!g.isOpen(x, y)) continue
      if (!g.isOpen(x - 1, y) && !g.isOpen(x + 1, y) && !g.isOpen(x, y - 1) && !g.isOpen(x, y + 1)) holes++
    }
  }
  v -= holes * 40
  v += game.swell * (wants.has("score") ? 60 : 12)
  if (wants.has("score")) v += game.score * 2
  if (wants.has("lines")) v += game.lines * 50
  const rest = game.tray.filter((t): t is number => t !== null)
  if (rest.length > 0 && !canPlaceAll(g, rest)) v -= 50000
  return v
}

/** Every move from a position, each tray piece once. */
export function moves(game: Game): Move[] {
  const out: Move[] = []
  const seen: number[] = []
  for (let slot = 0; slot < 3; slot++) {
    const id = game.tray[slot]
    if (id === null || id === undefined || seen.includes(id)) continue
    seen.push(id)
    const shape = SHAPES[id] as (typeof SHAPES)[number]
    for (const p of game.board.grid.placements(shape)) out.push([slot, p & 15, p >> 4])
  }
  return out
}

export type SolveOptions = { readonly beam?: number; readonly maxMoves?: number; readonly budgetOps?: number }

export type Solution = { readonly moves: Move[]; readonly score: number }

/** A winning line of play from this position, or null if the beam found none. */
export function solve(start: Game, options: SolveOptions = {}): Solution | null {
  const beam = options.beam ?? 200
  const maxMoves = options.maxMoves ?? 60
  let ops = options.budgetOps ?? Number.POSITIVE_INFINITY
  type Node = { game: Game; path: Move[]; value: number }
  let frontier: Node[] = [{ game: start.clone(), path: [], value: 0 }]
  for (let depth = 0; depth < maxMoves && frontier.length > 0; depth++) {
    const next: Node[] = []
    const seen = new Set<string>()
    for (const node of frontier) {
      for (const m of moves(node.game)) {
        if (--ops < 0) return null
        const child = node.game.clone()
        child.playAhead(m[0], m[1], m[2])
        const path = [...node.path, m]
        if (child.over === "won" && child.tides === 0) return { moves: path, score: child.score }
        if (child.over) continue
        const key = `${child.board.grid.key()}|${child.tray.join(",")}|${child.freed},${child.bloomed},${child.crusts},${child.kelp},${child.swell}`
        if (seen.has(key)) continue
        seen.add(key)
        next.push({ game: child, path, value: evaluate(child) })
      }
    }
    next.sort((a, b) => b.value - a.value)
    frontier = next.slice(0, beam)
  }
  return null
}

/** The move the hint shows: the best by `evaluate`, looking one placement ahead. */
export function bestMove(game: Game): Move | null {
  let best: Move | null = null
  let bestValue = Number.NEGATIVE_INFINITY
  for (const m of moves(game)) {
    const child = game.clone()
    child.playAhead(m[0], m[1], m[2])
    const v = evaluate(child, game.tides) + (child.over === "won" && child.tides === game.tides ? 1e9 : 0)
    if (v > bestValue) {
      bestValue = v
      best = m
    }
  }
  return best
}
