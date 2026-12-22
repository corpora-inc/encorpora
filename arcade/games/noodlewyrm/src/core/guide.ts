// The path a new guest's shape would take from where the wyrm is: drawn on
// the soup for a child to go along. It is laid only where all of it is clear,
// and nothing the wyrm does on it can close it, so to follow it is never a bump.

import { formsOf } from "./knots.ts"
import { type Dir, opposite, type Run } from "./run.ts"

export type Path = {
  readonly knot: number
  readonly dirs: readonly Dir[]
  readonly cells: readonly number[]
  /** Steps straight on before the shape begins. */
  readonly lead: number
}
/** Steps ahead at least before the first turn: time to see it. */
const LEAD = 2

function lay(run: Run, knot: number, draw: string, lead: number): Path | null {
  const start = run.moves[0] as Dir
  // Its first stroke is a step already made; the lead comes before all of it.
  let d: number = start
  const dirs: Dir[] = Array.from({ length: lead }, () => start)
  for (const t of draw) {
    d = (d + (t === "A" ? 1 : t === "B" ? 3 : 0)) % 4
    dirs.push(d as Dir)
  }
  const cells: number[] = []
  let cell = run.head
  for (const way of dirs) {
    const to = run.beside(cell, way)
    if (to === null || run.isStone(to) || run.garden.whirls?.includes(to) || run.body.includes(to) || cells.includes(to)) return null
    cells.push(to)
    cell = to
  }
  return { knot, dirs, cells, lead }
}
/** The nearest clear way to draw it, or `null` for now. */
export function pathFor(run: Run, knot: number): Path | null {
  if (run.dizzy > 0 || run.slips || run.over || run.dir === opposite(run.moves[0] as Dir)) return null
  for (let lead = LEAD; lead <= LEAD + 3; lead++) for (const draw of formsOf(knot)) {
    const path = lay(run, knot, draw, lead)
    if (path) return path
  }
  return null
}

/** Keeps one path on the soup while the wyrm goes along it, and lays another when it has gone its own way. */
export class Guide {
  path: Path | null = null
  /** Steps of it made. */
  at = 0
  /** After every step. `knot`: the shape to show; `null`: none. */
  follow(run: Run, knot: number | null): void {
    if (knot === null || run.over) {
      this.path = null
      return
    }
    const { path } = this
    if (path && path.knot === knot && !run.slips && run.head === path.cells[this.at] && this.at + 1 < path.cells.length) {
      this.at += 1
      return
    }
    this.at = 0
    this.path = pathFor(run, knot)
  }
  /** The turn that is due at the next step; `null`: straight on, or no path. */
  turn(run: Run): Dir | null {
    const next = this.path?.dirs[this.at]
    return next === undefined || next === run.moves[0] || run.dizzy > 0 ? null : next
  }
}
