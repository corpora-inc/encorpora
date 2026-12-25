// A rule as a small moving picture, shown before the first game that has it.
// Each is a real game played a few moves in, so it cannot show what the rules
// do not do.

import { Board, type Rules } from "../core/board.ts"
import { type BloomId, drawBloom, drawDragonfly, drawPad, drawReeds, drawSnail, INK, type PondLook } from "./art.ts"
import { Table } from "./table.ts"

export type Lesson = { readonly boards: readonly Board[]; /** Seconds for all of it. */ readonly seconds: number }

/**
 * Moves that show what is new on this board: the strangest thing first, and
 * then a whole row, so that how many it takes is always seen.
 */
export function lessonFor(rules: Rules): Lesson {
  const start = new Board({ ...rules, reeds: 0 }, 3)
  const boards = [start]
  const now = () => boards.at(-1) as Board
  const play = (cell: number) => {
    if (now().can(cell)) boards.push(now().after(cell))
  }
  if (rules.nine) for (const c of [4 * 9 + 2, 2 * 9 + 6, 6 * 9 + 4]) play(c)
  else if (rules.sinks && !rules.dragonfly) for (const c of [0, 1, 4, 2, 5, 6, 7]) play(c)
  else {
    if (rules.dragonfly) {
      play(0)
      play(rules.size + 1)
      play(now().fly)
    }
    while (now().winner === 0 && boards.length < 20) {
      const b = now()
      const count = (line: readonly number[], side: 1 | 2) => line.filter((c) => b.cells[c] === side).length
      // The row the child is nearest to; the toad plays off it, and makes none.
      const mine = b.shape.lines.filter((l) => count(l, 2) === 0).sort((p, q) => count(q, 1) - count(p, 1))[0]
      if (!mine) break
      const free = b.legal()
      const cell = b.turn === 1 ? mine.find((c) => b.cells[c] === 0) : (free.filter((c) => !mine.includes(c) && !b.finishes(c, 2)).at(-1) ?? free.at(-1))
      if (cell === undefined) break
      play(cell)
    }
  }
  return { boards, seconds: boards.length * 0.75 + 1 }
}

/** One moment of it, `t` from 0 to 1, in a square of `side`. */
export function paintLesson(g: CanvasRenderingContext2D, lesson: Lesson, look: PondLook, side: number, t: number): void {
  const at = Math.min(lesson.boards.length - 1, Math.floor((t * lesson.seconds) / 0.75))
  paintBoard(g, lesson.boards[at] as Board, look, side, "water")
}

/** A board, small, in a square of `side`: with a ring on the last pad pressed, and the row that won. */
export function paintBoard(g: CanvasRenderingContext2D, b: Board, look: PondLook, side: number, bloom: BloomId): void {
  const table = new Table(b.rules)
  const edge = side * 0.02
  table.fit({ x: edge, y: edge, w: side - edge * 2, h: side - edge * 2 })
  g.beginPath()
  g.roundRect(0, 0, side, side, side * 0.1)
  g.fillStyle = look.water
  g.fill()
  const nine = b.rules.nine === true
  if (nine)
    for (let k = 0; k < 9; k++) {
      const r = table.board(k)
      g.beginPath()
      g.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, side * 0.035)
      g.fillStyle = b.winner === 0 && b.target === k ? "#fff8d6" : "rgba(0, 20, 30, 0.25)"
      g.fill()
    }
  // Nine boards of nine cannot be read this small: only the board just played in, and the one it opens, show their pads.
  const from = nine ? Math.floor(b.last / 9) : -1
  for (const [c, what] of b.cells.entries()) {
    const board = nine ? Math.floor(c / 9) : -1
    if (nine && (b.boards[board] === 1 || b.boards[board] === 2)) continue
    if (nine && what === 0 && (b.winner !== 0 || (board !== from && board !== b.target))) continue
    const { x, y, s } = table.at(c, true)
    g.save()
    g.translate(x, y)
    if (what === 3) drawReeds(g, s * 0.4, 0)
    else drawPad(g, s * 0.44, look, c * 1.7, 0)
    if (b.winner === 0 && (c === b.sinking(1) || c === b.sinking(2))) {
      g.globalAlpha = 0.5
      g.rotate(0.25)
    }
    if (what === 1) drawBloom(g, bloom, s * 0.4, 1)
    else if (what === 2) drawSnail(g, s * 0.34, 0)
    if (c === b.fly) drawDragonfly(g, s * 0.36, 0, true)
    if (c === b.last && b.winner === 0) {
      g.globalAlpha = 1
      g.beginPath()
      g.arc(0, 0, s * 0.47, 0, Math.PI * 2)
      g.strokeStyle = "#ffffff"
      g.lineWidth = Math.max(2, s * 0.05)
      g.stroke()
    }
    g.restore()
  }
  if (nine) {
    for (const [k, whose] of b.boards.entries()) {
      if (whose !== 1 && whose !== 2) continue
      const r = table.board(k)
      g.save()
      g.translate(r.x + r.w / 2, r.y + r.h / 2)
      if (whose === 1) drawBloom(g, bloom, r.w * 0.44, 1)
      else drawSnail(g, r.w * 0.38, 0)
      g.restore()
    }
    if (b.winner === 0 && b.target >= 0 && b.last >= 0) {
      // Your pad picks the pond: a line from the one to the other.
      const [a, z] = [table.at(b.last, true), table.board(b.target)]
      stem(g, a.x, a.y, z.x + z.w / 2, z.y + z.h / 2, side * 0.035, "#ffe45c")
      // What was just set down lies on the line, not under it.
      g.save()
      g.translate(a.x, a.y)
      if (b.cells[b.last] === 1) drawBloom(g, bloom, a.s * 0.5, 1)
      else drawSnail(g, a.s * 0.44, 0)
      g.restore()
    }
  }
  if (b.winner !== 1 && b.winner !== 2) return
  const color = b.winner === 1 ? "#ffe45c" : "#d9b8f5"
  const big = b.boardRow()
  if (nine && big) {
    const [a, z] = [table.board(big[0] as number), table.board(big.at(-1) as number)]
    stem(g, a.x + a.w / 2, a.y + a.h / 2, z.x + z.w / 2, z.y + z.h / 2, side * 0.05, color)
  } else
    for (const line of b.wins()) {
      const [a, z] = [table.at(line[0] as number, true), table.at(line.at(-1) as number, true)]
      stem(g, a.x, a.y, z.x, z.y, a.s * 0.11, color)
    }
}
function stem(g: CanvasRenderingContext2D, x: number, y: number, x2: number, y2: number, wide: number, color: string): void {
  g.lineCap = "round"
  for (const [paint, w] of [[INK, wide * 1.7], [color, wide]] as const) {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x2, y2)
    g.strokeStyle = paint
    g.lineWidth = w
    g.stroke()
  }
}
