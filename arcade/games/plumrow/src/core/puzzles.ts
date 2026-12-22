// Puzzles: a trellis part way through a game, and one move that does it.
//
//   win     finish a row in so many of your moves, whatever the other side does
//   save    every other move loses; one holds
//
// A puzzle is made by letting middling players play and stopping where the
// prover says there is exactly one right first move. The prover is a full
// search of every reply, so "win in 3" is a fact, not a hope. The hundred and
// twenty in puzzles.json were made by tools/puzzles.ts; after those, and for
// each day's puzzle, the game makes its own from a number, in slices.

import { ANIMALS, type Animal, Thinker } from "./animals.ts"
import { CLASSIC, colOf, moveOf, DROP, other, Position, type Side } from "./board.ts"
import pack from "./puzzles.json" with { type: "json" }
import { hashSeed, Rng } from "./rng.ts"

export type PuzzleKind = "win" | "save"

export type Puzzle = {
  readonly kind: PuzzleKind
  /** Your moves to the finished row; for a save, how far ahead the other side was winning. */
  readonly n: number
  /** The game so far, a digit a drop. The side to move is the child. */
  readonly moves: string
  /** The one right first move. */
  readonly key: number
}

export const toMoves = (text: string): number[] => [...text].map(Number)

export function puzzlePosition(puzzle: Puzzle): Position {
  const p = Position.replay(CLASSIC, toMoves(puzzle.moves))
  if (!p) throw new Error("plumrow: a puzzle that is not a game")
  return p
}

/** Can the side to move finish a row within `n` of its own moves, whatever comes back? (Plain drops only.) */
export function canWin(p: Position, n: number): boolean {
  const me = p.turn
  if (n < 1) return false
  if (hasNow(p, me)) return true
  if (n === 1) return false
  const danger = p.winsNow(other(me))
  if (danger.length > 1) return false
  for (const c of danger.length === 1 ? danger : p.shape.order) {
    if (!p.canDrop(c)) continue
    if (wins(p, c, n)) return true
  }
  return false
}

const hasNow = (p: Position, side: Side): boolean => {
  const list = p.threats[side]
  for (let c = 0; c < p.w; c++) {
    const top = p.height[c] as number
    if (top < p.h && (list[c * p.h + top] as number) > 0) return true
  }
  return false
}

/** Whether dropping in `c` wins within `n` of the mover's moves, that drop being the first. */
export function wins(p: Position, c: number, n: number): boolean {
  if (!p.canDrop(c)) return false
  const me = p.turn
  const foe = other(me)
  const cell = p.landing(c)
  if ((p.threats[me][cell] as number) > 0) return true
  if (n < 2) return false
  p.make(moveOf(c, DROP))
  let ok = !hasNow(p, foe)
  if (ok) {
    const mine = p.winsNow(me)
    if (mine.length >= 2) {
      p.unmake(moveOf(c, DROP))
      return true
    }
    if (n === 2 && mine.length === 0 && !p.threats[me].some((v) => v > 0)) ok = false
    else {
      let replies = 0
      for (const r of mine.length === 1 ? mine : p.shape.order) {
        if (!p.canDrop(r)) continue
        replies += 1
        p.make(moveOf(r, DROP))
        const still = canWin(p, n - 1)
        p.unmake(moveOf(r, DROP))
        if (!still) {
          ok = false
          break
        }
      }
      // A full trellis is shared, not won.
      if (replies === 0) ok = false
    }
  }
  p.unmake(moveOf(c, DROP))
  return ok
}

/** Every first move that wins within `n`. */
export const winningKeys = (p: Position, n: number): number[] => p.shape.order.filter((c) => wins(p, c, n))

/** Every move after which the other side cannot win within `n`. */
export function savingKeys(p: Position, n: number): number[] {
  return p.shape.order.filter((c) => {
    if (!p.canDrop(c)) return false
    p.make(moveOf(c, DROP))
    const lost = canWin(p, n)
    p.unmake(moveOf(c, DROP))
    return !lost
  })
}

/** How far the other side looks in a "save". */
export const SAVE_DEPTH = 3

/** What is asked, proven of this position: its one right move, or -1. */
export function provenKey(p: Position, kind: PuzzleKind, n: number): number {
  if (p.result !== -1) return -1
  const foe = other(p.turn)
  if (kind === "win") {
    if (n > 1 && canWin(p, n - 1)) return -1
    const keys = winningKeys(p, n)
    return keys.length === 1 ? (keys[0] as number) : -1
  }
  // A plain block is no puzzle.
  if (p.winsNow(p.turn).length > 0 || p.winsNow(foe).length > 0) return -1
  const keys = savingKeys(p, n)
  return keys.length === 1 && !canWin(p, 3) ? (keys[0] as number) : -1
}

/** Is a child's move right, with `left` moves still allowed? */
export function isRight(p: Position, puzzle: Puzzle, col: number, left: number): boolean {
  return puzzle.kind === "win" ? wins(p, col, left) : col === puzzle.key
}

/** The other side's reply in a puzzle: the one that holds out longest. */
export function stubborn(p: Position, left: number): number {
  const me = p.turn
  const foe = other(me)
  const open = p.shape.order.filter((c) => p.canDrop(c))
  const danger = p.winsNow(foe)
  let best = open[0] ?? -1
  let held = -1
  for (const c of danger.length > 0 ? danger : open) {
    p.make(moveOf(c, DROP))
    let lasts = 1
    while (lasts <= left && !canWin(p, lasts)) lasts += 1
    p.unmake(moveOf(c, DROP))
    if (lasts > held) {
      held = lasts
      best = c
    }
  }
  return best
}

// ─── Making them ─────────────────────────────────────────────────────────────

const middling = (id: string): Animal => ANIMALS.find((a) => a.id === id) as Animal
const MAKERS = [middling("bristlenub"), middling("thumpkin"), middling("hazelnip")] as const

/** What puzzle `number` past the pack asks, or a day of the week does. */
export const ASKS: readonly { kind: PuzzleKind; n: number }[] = [
  { kind: "win", n: 2 },
  { kind: "win", n: 2 },
  { kind: "win", n: 3 },
  { kind: "save", n: SAVE_DEPTH },
  { kind: "win", n: 3 },
  { kind: "win", n: 4 },
]

/**
 * Finds a puzzle from a seed, a move of a game a step. `step()` returns it
 * once found. The same seed finds the same puzzle everywhere.
 */
export class PuzzleMaker {
  private readonly rng: Rng
  private readonly kind: PuzzleKind
  private readonly n: number
  private p: Position
  private thinker: Thinker | null = null
  private a: Animal
  private b: Animal
  private salt = 0
  games = 1

  constructor(seed: number, kind: PuzzleKind, n: number) {
    this.rng = new Rng(seed)
    this.kind = kind
    this.n = n
    this.p = new Position(CLASSIC)
    this.a = MAKERS[0]
    this.b = MAKERS[1]
    this.deal()
  }

  private deal(): void {
    this.p = new Position(CLASSIC)
    this.a = this.rng.pick(MAKERS)
    this.b = this.rng.pick(MAKERS)
    this.salt = this.rng.int(1 << 30)
    // A few loose moves first, so no two games start alike.
    const loose = 2 + this.rng.int(5)
    for (let i = 0; i < loose; i++) this.p.play(moveOf(1 + this.rng.int(5), DROP))
    this.games += 1
  }

  step(): Puzzle | null {
    const { p } = this
    if (!this.thinker) {
      if (p.result !== -1) {
        this.deal()
        return null
      }
      // Not so empty that it is a guess, nor so full that nothing is left to choose.
      if (p.moves.length >= 6 && p.moves.length <= 30 && p.shape.order.filter((c) => p.canDrop(c)).length >= 5) {
        const key = provenKey(p, this.kind, this.n)
        if (key >= 0) return { kind: this.kind, n: this.n, moves: p.moves.map(colOf).join(""), key }
      }
      this.thinker = new Thinker(p, p.turn === 0 ? this.a : this.b, this.salt)
    }
    if (this.thinker.step(600)) {
      p.play(this.thinker.move)
      this.thinker = null
    }
    return null
  }

  finish(): Puzzle {
    for (let i = 0; i < 1_000_000; i++) {
      const found = this.step()
      if (found) return found
    }
    throw new Error("plumrow: no puzzle found")
  }
}

export const PACK: readonly Puzzle[] = (pack as [string, number, string, number][]).map(([kind, n, moves, key]) => ({ kind: kind === "s" ? "save" : "win", n, moves, key }))

/** The maker of puzzle `index` (from 0) beyond the pack. */
export function makerFor(index: number): PuzzleMaker {
  const ask = ASKS[index % ASKS.length] as (typeof ASKS)[number]
  return new PuzzleMaker(hashSeed(`plumrow:puzzle:${index}`), ask.kind, ask.n)
}

/** What each day of the week asks, Sunday first. */
const WEEK: readonly { kind: PuzzleKind; n: number }[] = [
  { kind: "win", n: 4 },
  { kind: "win", n: 2 },
  { kind: "win", n: 2 },
  { kind: "save", n: SAVE_DEPTH },
  { kind: "win", n: 3 },
  { kind: "win", n: 3 },
  { kind: "save", n: SAVE_DEPTH },
]

/** The day's puzzle, the same for everyone on that date. */
export function dailyMaker(date: string): PuzzleMaker {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number]
  const ask = WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] as (typeof WEEK)[number]
  return new PuzzleMaker(hashSeed(`plumrow:day:${date}`), ask.kind, ask.n)
}
