// The path a new guest's shape would take from where the wyrm is: drawn on
// the soup for a child to go along. It is laid only where all of it is clear,
// and nothing the wyrm does on it can close it, so to follow it is never a bump.

import { SIZE } from "./gardens.ts"
import { formsOf } from "./knots.ts"
import { type Dir, opposite, type Run } from "./run.ts"

export type Path = {
  readonly knot: number
  readonly dirs: readonly Dir[]
  readonly cells: readonly number[]
  /** Steps straight on before the shape begins. */
  readonly lead: number
}
/** Steps ahead at least before the first turn: time to see it. And at most. */
const LEAD = 2
const FAR = 8
/** Steps a path stays where it is for a child who has left it: it does not jump about. */
const STAYS = 8
/** And steps with none, before the next is laid. */
const RESTS = 5
/** Next to each other as the eye sees it, not round the edge. */
const beside = (a: number, b: number) => Math.abs((a % SIZE) - (b % SIZE)) + Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) === 1

function lay(run: Run, knot: number, draw: string, before: readonly Dir[]): Path | null {
  // Its first stroke is a step already made; what comes before is before all of it.
  let d: number = before.at(-1) ?? (run.moves[0] as Dir)
  const dirs: Dir[] = [...before]
  for (const t of draw) {
    d = (d + (t === "A" ? 1 : t === "B" ? 3 : 0)) % 4
    dirs.push(d as Dir)
  }
  const cells: number[] = []
  let cell = run.head
  for (const way of dirs) {
    const to = run.beside(cell, way)
    // In one piece: a path cut by the edge goes on in another corner, and no child can read that.
    if (to === null || !beside(cell, to) || run.isStone(to) || run.garden.whirls?.includes(to) || run.body.includes(to) || cells.includes(to)) return null
    cells.push(to)
    cell = to
  }
  return { knot, dirs, cells, lead: before.length }
}
/** The nearest clear way to draw it, or `null` for now: straight on and then the shape; else with one turn first, where there is more room. */
export function pathFor(run: Run, knot: number): Path | null {
  if (run.dizzy > 0 || run.slips || run.ride > 0 || run.over || run.dir === opposite(run.moves[0] as Dir)) return null
  const on = run.moves[0] as Dir
  const ahead = (n: number, way: Dir): Dir[] => Array.from({ length: n }, () => way)
  const tries: Dir[][] = []
  for (let lead = LEAD; lead <= FAR; lead++) tries.push(ahead(lead, on))
  for (let lead = LEAD; lead <= FAR; lead++) for (const side of [1, 3]) for (let more = 1; more <= 4; more++) tries.push([...ahead(lead, on), ...ahead(more, ((on + side) % 4) as Dir)])
  for (const before of tries) for (const draw of formsOf(knot)) {
    const path = lay(run, knot, draw, before)
    if (path) return path
  }
  return null
}

/** Keeps one path on the soup while the wyrm goes along it, and a little while when it has gone its own way; then lays another. */
export class Guide {
  path: Path | null = null
  /** Steps of it made. */
  at = 0
  /** Steps since the wyrm left it. */
  private away = 0
  private rests = 0
  /** The wyrm is on it, or just before it. */
  get on(): boolean {
    return this.path !== null && this.away === 0
  }
  /** After every step. `knot`: the shape to show; `null`: none. */
  follow(run: Run, knot: number | null): void {
    const { path } = this
    if (knot === null || run.over) {
      this.path = null
      this.away = this.rests = 0
      return
    }
    if (path && path.knot === knot && run.dizzy === 0 && !run.slips) {
      if (this.on && run.head === path.cells[this.at] && this.at + 1 < path.cells.length) {
        this.at += 1
        return
      }
      const clear = (from: number) => path.cells.slice(from).every((c) => !run.body.includes(c))
      // Back on it before its first turn, and going its way: it goes on.
      const i = path.cells.indexOf(run.head)
      if (i >= 0 && i < path.lead && path.dirs[i] === run.moves[0] && clear(i + 1)) {
        this.at = i + 1
        this.away = 0
        return
      }
      if (this.away < STAYS && clear(0)) {
        this.at = 0
        this.away += 1
        return
      }
    }
    if (path && path.knot === knot) this.rests = RESTS
    this.at = 0
    this.away = 0
    this.path = null
    if (this.rests > 0) this.rests -= 1
    else this.path = pathFor(run, knot)
  }
  /** The turn that is due at the next step; `null`: straight on, or no path. */
  turn(run: Run): Dir | null {
    const next = this.on ? this.path?.dirs[this.at] : undefined
    return next === undefined || next === run.moves[0] || run.dizzy > 0 ? null : next
  }
}
