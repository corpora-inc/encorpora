// A rule as a small moving picture, shown before the first game that has it.
// Each is a real game played a few moves in, so it cannot show what the rules
// do not do.

import { Board, type Rules } from "../core/board.ts"
import { drawBloom, drawDragonfly, drawPad, drawReeds, drawSnail, INK, type PondLook } from "./art.ts"
import { Table } from "./table.ts"

export type Lesson = { readonly boards: readonly Board[]; /** Seconds for all of it. */ readonly seconds: number }

/** Moves that show what is new on this board: the strangest thing first. */
export function lessonFor(rules: Rules): Lesson {
  const start = new Board({ ...rules, reeds: 0 }, 3)
  const boards = [start]
  const play = (cell: number) => {
    const now = boards.at(-1) as Board
    if (now.can(cell)) boards.push(now.after(cell))
  }
  if (rules.nine) for (const c of [4 * 9 + 2, 2 * 9 + 6, 6 * 9 + 4]) play(c)
  else if (rules.sinks) for (const c of [0, 1, 4, 2, 5, 6, 7]) play(c)
  else if (rules.dragonfly) {
    play(0)
    play(rules.size + 1)
    play((boards.at(-1) as Board).fly)
    const now = boards.at(-1) as Board
    play(now.legal().find((c) => c !== 1) ?? 1)
  } else for (let i = 0; i < rules.need; i++) {
    play(rules.size + i)
    if (i < rules.need - 1) play(rules.size * 3 + i)
  }
  return { boards, seconds: boards.length * 0.75 + 1 }
}

/** One moment of it, `t` from 0 to 1, in a square of `side`. */
export function paintLesson(g: CanvasRenderingContext2D, lesson: Lesson, look: PondLook, side: number, t: number): void {
  const at = Math.min(lesson.boards.length - 1, Math.floor((t * lesson.seconds) / 0.75))
  const b = lesson.boards[at] as Board
  const table = new Table(b.rules)
  table.fit({ x: 4, y: 4, w: side - 8, h: side - 8 })
  g.beginPath()
  g.roundRect(0, 0, side, side, side * 0.1)
  g.fillStyle = look.water
  g.fill()
  if (b.rules.nine)
    for (let k = 0; k < 9; k++) {
      const r = table.board(k)
      g.beginPath()
      g.roundRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 8)
      g.fillStyle = b.target === k ? "#fff8d6" : "rgba(0, 20, 30, 0.25)"
      g.fill()
    }
  for (const [c, what] of b.cells.entries()) {
    const { x, y, s } = table.at(c, true)
    g.save()
    g.translate(x, y)
    if (what === 3) drawReeds(g, s * 0.4, 0)
    else drawPad(g, s * 0.44, look, c * 1.7, 0)
    if (c === b.sinking(1) || c === b.sinking(2)) {
      g.globalAlpha = 0.5
      g.rotate(0.25)
    }
    if (what === 1) drawBloom(g, "water", s * 0.38, 1)
    else if (what === 2) drawSnail(g, s * 0.32, 0)
    if (c === b.fly) drawDragonfly(g, s * 0.36, 0, true)
    if (c === b.last) {
      g.globalAlpha = 1
      g.beginPath()
      g.arc(0, 0, s * 0.47, 0, Math.PI * 2)
      g.strokeStyle = "#ffffff"
      g.lineWidth = Math.max(2, s * 0.05)
      g.stroke()
    }
    g.restore()
  }
  const line = b.winner === 1 ? b.wins()[0] : null
  if (line) {
    const [a, z] = [table.at(line[0] as number, true), table.at(line.at(-1) as number, true)]
    for (const [color, wide] of [[INK, 0.16], ["#ffe45c", 0.09]] as const) {
      g.beginPath()
      g.moveTo(a.x, a.y)
      g.lineTo(z.x, z.y)
      g.lineCap = "round"
      g.strokeStyle = color
      g.lineWidth = a.s * wide
      g.stroke()
    }
  }
}
