// Why a square is what it is, as something to look at and not to read. A
// group's numbers step forward one after another and the one that is missing
// is left standing; a number reaches along its line and strikes out the
// squares it keeps for itself. The hint is shown this way, and so is the very
// first puzzle, to a child who cannot read a word of it.

import type { Hint } from "./play.ts"
import { bit, bitCount, digitsOf, only, type Shape, type UnitKind } from "./shape.ts"
import { candidates } from "./teach.ts"

/** The number standing at `from` keeps itself out of every square in `to`. */
export type Beam = { readonly from: number; readonly to: readonly number[] }
export type Reason = {
  /** Filled squares that step forward, one after another. */
  readonly roll: readonly number[]
  readonly beams: readonly Beam[]
  /** The number cannot go at all where the beams reach: those squares are struck out. */
  readonly strike: boolean
  /** The square it is all about, or -1. */
  readonly goal: number
  /** The number that belongs there, or 0. */
  readonly digit: number
}
export type Lesson = Reason & { /** The kind of group it teaches; "all" where several together leave one number. */ readonly kind: UnitKind | "all"; readonly cells: readonly number[] }

/** The bird's hint, shown. */
export function reasonFor(shape: Shape, val: readonly number[], hint: Hint): Reason {
  if (hint.clear >= 0) {
    const twins = hint.why.cells.filter((c) => c !== hint.clear)
    return { roll: [hint.clear, ...twins], beams: twins.map((from) => ({ from, to: [hint.clear] })), strike: false, goal: -1, digit: 0 }
  }
  const step = hint.step
  if (!step) return { roll: [], beams: [], strike: false, goal: -1, digit: 0 }
  if (step.tech === "last" || step.tech === "only") return { roll: step.because.filter((c) => val[c]), beams: [], strike: false, goal: step.put?.cell ?? -1, digit: step.put?.digit ?? 0 }
  if (step.put) {
    // The only place: every other empty square of the group is struck out by a number that sees it.
    const { cell, digit } = step.put
    const cells = (shape.units[step.units[0] as number] as Shape["units"][number]).cells
    const reach = new Map<number, number[]>()
    for (const c of cells) {
      if (c === cell || val[c]) continue
      const from = (step.because.find((b) => (shape.sees[b] as readonly boolean[])[c]) ?? (shape.peers[c] as readonly number[]).find((p) => val[p] === digit)) as number | undefined
      if (from !== undefined) reach.set(from, [...(reach.get(from) ?? []), c])
    }
    return { roll: [], beams: [...reach].map(([from, to]) => ({ from, to })), strike: true, goal: cell, digit }
  }
  if (step.tech === "hiddenPair" || step.tech === "hiddenTriple") {
    // These numbers fit nowhere else in the group: every other empty square is struck out by the ones that stand round about.
    const reach = new Map<number, number[]>()
    for (const c of (shape.units[step.units[0] as number] as Shape["units"][number]).cells) {
      if (step.because.includes(c) || val[c]) continue
      for (const d of digitsOf(step.digits)) {
        const from = (shape.peers[c] as readonly number[]).find((p) => val[p] === d)
        if (from !== undefined) reach.set(from, [...(reach.get(from) ?? []), c])
      }
    }
    return { roll: [], beams: [...reach].map(([from, to]) => ({ from, to })), strike: true, goal: -1, digit: 0 }
  }
  // Numbers ruled out: from the squares that hold them between them, to where they can no longer be.
  const targets = step.out.map((o) => o.cell).filter((c) => !step.because.includes(c))
  return { roll: [], beams: step.because.flatMap((from) => (targets.some((c) => (shape.sees[from] as readonly boolean[])[c]) ? [{ from, to: targets.filter((c) => (shape.sees[from] as readonly boolean[])[c]) }] : [])), strike: false, goal: -1, digit: 0 }
}

/** A lesson about one square: a group with only that square empty, or numbers round it that leave it one. */
export function lessonAt(shape: Shape, val: readonly number[], cell: number, seen: ReadonlySet<string> = new Set()): Lesson | null {
  if (val[cell]) return null
  const cand = candidates(shape, val)[cell] as number
  if (bitCount(cand) !== 1) return null
  const digit = only(cand)
  const full = (shape.unitsOf[cell] as readonly number[]).map((u) => shape.units[u] as Shape["units"][number]).filter((u) => u.cells.every((c) => c === cell || val[c]))
  const unit = full.find((u) => !seen.has(u.kind)) ?? full[0]
  if (unit) return { kind: unit.kind, cells: unit.cells, roll: unit.cells.filter((c) => c !== cell), beams: [], strike: false, goal: cell, digit }
  const met = new Set<number>()
  const roll = (shape.peers[cell] as readonly number[]).filter((p) => {
    const v = val[p] as number
    if (!v || met.has(v)) return false
    met.add(v)
    return true
  })
  return { kind: "all", cells: [...roll, cell], roll, beams: [], strike: false, goal: cell, digit }
}

/** The best lesson on the board now: a row, a column and a box each once before any comes again. */
export function lessonFor(shape: Shape, val: readonly number[], seen: ReadonlySet<string> = new Set()): Lesson | null {
  let best: Lesson | null = null
  let worth = -1
  for (let c = 0; c < shape.cells; c++) {
    const l = lessonAt(shape, val, c, seen)
    if (!l) continue
    const w = l.kind === "all" ? 0 : seen.has(l.kind) ? 1 : l.kind === "row" ? 3 : 2
    if (w > worth) {
      best = l
      worth = w
    }
  }
  return best
}

/** What to show now: about one of the squares `first`, if there is something to show there; and never a number that is wrong, though the board, with a wrong number on it, may point to one. */
export function lessonNow(play: { readonly shape: Shape; readonly val: readonly number[]; readonly solution: readonly number[] }, first: readonly number[], seen: ReadonlySet<string>): Lesson | null {
  const { shape, val, solution } = play
  // The child's wrong numbers are not reasoned from: nothing is shown that leans on one.
  const sound = (l: Lesson | null): Lesson | null => (l && l.digit === solution[l.goal] && l.roll.every((c) => val[c] === solution[c]) ? l : null)
  for (const c of first) {
    const l = c >= 0 ? sound(lessonAt(shape, val, c, seen)) : null
    if (l) return l
  }
  const all = Array.from({ length: shape.cells }, (_, c) => sound(lessonAt(shape, val, c, seen))).filter((l): l is Lesson => l !== null)
  const best = lessonFor(shape, val, seen)
  return sound(best) ?? all.find((l) => l.kind !== "all") ?? all[0] ?? null
}

/** Whether every number a reason shows is on the board where it says. */
export const shows = (val: readonly number[], r: Reason): number => r.roll.reduce((m, c) => m | (val[c] ? bit(val[c] as number) : 0), 0)

/** Seconds a child with the square chosen looks for the key by themselves before the hand shows it. */
export const LOOKS_FOR_KEY = 6

/**
 * Where the hand points in a lesson that has been shown. A flower in the
 * child's hand is planted by the next touch of a square: so with another one
 * held, the right key comes first, or the hand would lead to a wrong flower.
 * With the square chosen, the first number of all has its key shown at once;
 * later the child finds it, and is shown it after a good look.
 */
export function pointsAt(lesson: Pick<Lesson, "goal" | "digit">, chosen: number, held: number, met: number, still: number): "square" | "key" | null {
  if (held === lesson.digit) return "square"
  if (held !== 0) return "key"
  if (chosen !== lesson.goal) return "square"
  return met === 0 || still > LOOKS_FOR_KEY ? "key" : null
}
