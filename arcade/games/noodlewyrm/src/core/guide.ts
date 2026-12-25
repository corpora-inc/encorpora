// The path a new guest's shape would take from where the wyrm is: drawn on
// the soup for a child to go along. It is laid only where all of it is clear,
// and nothing the wyrm does on it can close it, so to follow it is never a bump.

import { SIZE } from "./gardens.ts"
import { formsOf, restsOf } from "./knots.ts"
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
/** A guest's shape is shown until it has been drawn this many times; then the child knows it. */
export const SHOWN = 3
/** Steps a path stays where it is for a child who has left it: it does not jump about. */
const STAYS = 8
/** Steps it comes along with a child who goes straight on past its first turn. */
const SLIDES = 1
/** And steps with none, before the next is laid. */
const RESTS = 8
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
export function pathFor(run: Run, knot: number, least = LEAD): Path | null {
  if (run.dizzy > 0 || run.slips || run.ride > 0 || run.over || run.dir === opposite(run.moves[0] as Dir)) return null
  const on = run.moves[0] as Dir
  const ahead = (n: number, way: Dir): Dir[] => Array.from({ length: n }, () => way)
  const tries: Dir[][] = []
  for (let lead = least; lead <= FAR; lead++) tries.push(ahead(lead, on))
  for (let lead = LEAD; lead <= FAR; lead++) for (const side of [1, 3]) for (let more = 1; more <= 4; more++) tries.push([...ahead(lead, on), ...ahead(more, ((on + side) % 4) as Dir)])
  for (const before of tries) for (const draw of formsOf(knot)) {
    const path = lay(run, knot, draw, before)
    if (path) return path
  }
  return null
}

/** From what is drawn already, the rest of the shape: a late turn may still make it, a size larger. `null`: not from here. */
function restFor(run: Run, knot: number): Path | null {
  if (run.dizzy > 0 || run.slips || run.ride > 0 || run.over) return null
  for (const rest of restsOf(knot, run.moves)) {
    const path = lay(run, knot, rest, [])
    if (path) return path
  }
  return null
}

/** Keeps one path on the soup while the wyrm goes along it, and a little while when it has gone its own way; then lays another. */
export class Guide {
  path: Path | null = null
  /** Steps of it made. */
  at = 0
  /** Turns made along it: the child is drawing. */
  made = 0
  /** Whose path was gone along for two turns or more, since this was cleared. */
  readonly tried = new Set<number>()
  /** The child is trying: the next path is laid at once. */
  eager = false
  /** And whose path was shown. */
  readonly shown = new Set<number>()
  /** Paths gone along to the end. */
  finished = 0
  /** Paths laid anew, for the tests. */
  laid = 0
  /** Steps since the wyrm left it. */
  private away = 0
  private rests = 0
  private slid = 0
  /** The wyrm is on it, or just before it. */
  get on(): boolean {
    return this.path !== null && this.away === 0
  }
  /** The child is drawing: on the path, and two turns along it at least. */
  get drawing(): boolean {
    return this.on && this.made >= 2
  }
  /** And three turns: by chance nobody goes so far. */
  get close(): boolean {
    return this.on && this.made >= 3
  }
  /** After every step. `knot`: the shape to show; `null`: none. */
  follow(run: Run, knot: number | null): void {
    const { path } = this
    if (path && this.on && this.at === path.cells.length - 1 && run.head === path.cells[this.at]) this.finished += 1
    if (knot === null || run.over) {
      this.path = null
      this.away = this.rests = 0
      return
    }
    if (path && path.knot === knot && run.dizzy === 0 && !run.slips) {
      if (this.on && run.head === path.cells[this.at] && this.at + 1 < path.cells.length) {
        if (path.dirs[this.at] !== run.moves[1]) this.made += 1
        if (this.made >= 2) this.tried.add(path.knot)
        this.at += 1
        return
      }
      // A turn late, or another way: what is drawn may still become the shape. Never for one who has not begun.
      const rest = this.on && this.made > 0 && this.at > path.lead ? restFor(run, knot) : null
      if (rest) {
        this.path = rest
        this.at = 0
        return
      }
      // Straight on past the first turn: the path comes along, as long as there is room.
      if (this.on && this.slid < SLIDES && this.at <= path.lead && run.moves[0] === run.moves[1]) {
        const next = pathFor(run, knot, 1)
        if (next) {
          this.path = next
          this.slid += 1
          this.at = 0
          this.made = 0
          return
        }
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
    // A child who had begun gets the next one at once.
    if (path && path.knot === knot) this.rests = this.made > 0 || this.eager ? 0 : RESTS
    this.made = 0
    this.at = 0
    this.away = 0
    this.path = null
    if (this.rests > 0) this.rests -= 1
    else this.path = pathFor(run, knot)
    this.slid = 0
    if (this.path) {
      this.laid += 1
      this.shown.add(knot)
    }
  }
  /** The turn that is due at the next step; `null`: straight on, or no path. */
  turn(run: Run): Dir | null {
    const next = this.on ? this.path?.dirs[this.at] : undefined
    return next === undefined || next === run.moves[0] || run.dizzy > 0 ? null : next
  }
}
