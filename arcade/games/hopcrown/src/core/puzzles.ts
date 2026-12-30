// Puzzles: "win in 2" and the like. Each is found by chance and kept only when
// proven: whatever the rival answers, the child wins in that many moves, no
// faster way exists, and exactly one first move does it.
//
// The book (`book.ts`) was found by `tools/puzzles.ts` and is proven again by
// the tests. The daily one is found on the device from the date, a few
// positions at a time, the same for everyone.

import { type KindId, kindOf } from "./kinds.ts"
import { type Board, boardText, countOf, landing, type Move, movesFor, play, pondOf, readBoard, type Rules, type Side } from "./rules.ts"
import { hashSeed, Rng } from "./rng.ts"

export type Puzzle = {
  readonly kind: KindId
  /** The child's moves to the win. */
  readonly n: number
  readonly board: string
}

export function puzzleRules(p: Puzzle): Rules {
  return (kindOf(p.kind) as { rules: Rules }).rules
}

export const puzzleText = (p: Puzzle): string => `${p.kind} ${p.n} ${p.board}`

export function readPuzzle(text: string): Puzzle | null {
  const [kind, n, board] = text.split(" ")
  const k = kindOf(kind ?? "")
  const moves = Number(n)
  if (!k || !Number.isInteger(moves) || moves < 1 || moves > 6 || !board || !readBoard(board, pondOf(k.rules).count)) return null
  return { kind: k.id, n: moves, board }
}

/** Whether a side with no move has won. */
const stuckWins = (rules: Rules) => rules.goal === "lose"

/** The child to move: can a win within `n` of the child's moves be forced? */
export function canForce(rules: Rules, b: Board, n: number): boolean {
  const moves = movesFor(rules, b, 1)
  if (moves.length === 0) return stuckWins(rules)
  if (n <= 0) return false
  return moves.some((m) => holds(rules, play(rules, b, m), n - 1))
}

/** The rival to move: does every answer still lose to `n` more of the child's moves? */
export function holds(rules: Rules, b: Board, n: number): boolean {
  const replies = movesFor(rules, b, -1)
  if (replies.length === 0) return !stuckWins(rules)
  // Even with none of its own left, Topsy Pond is won when the child has nothing to move.
  if (n <= 0 && !stuckWins(rules)) return false
  return replies.every((r) => canForce(rules, play(rules, b, r), n))
}

/** The first moves that force the win in `n`. */
export const winners = (rules: Rules, b: Board, n: number): Move[] => movesFor(rules, b, 1).filter((m) => holds(rules, play(rules, b, m), n - 1))

/** The rival's best answer: the one that lasts longest, and of those the one that hops most. */
export function toughest(rules: Rules, b: Board, n: number): Move | null {
  let best: Move | null = null
  let top = -1
  for (const r of movesFor(rules, b, -1)) {
    const after = play(rules, b, r)
    let last = 0
    while (last <= n && !canForce(rules, after, last)) last += 1
    const score = last * 100 + r.caps.length
    if (score > top) {
      top = score
      best = r
    }
  }
  return best
}

/** Proven: a win in exactly `n`, by one first move. */
export function proven(p: Puzzle): boolean {
  const rules = puzzleRules(p)
  const b = readBoard(p.board, pondOf(rules).count)
  if (!b) return false
  return winners(rules, b, p.n).length === 1 && !canForce(rules, b, p.n - 1)
}

// ─── Finding them ────────────────────────────────────────────────────────────

export type Wish = {
  readonly kind: KindId
  readonly n: number
  /** Frogs a side, fewest and most. */
  readonly mine: readonly [number, number]
  readonly theirs: readonly [number, number]
  /** The chance a frog wears a crown. */
  readonly crowned: number
  /** The first move gives a frog away. */
  readonly gift: boolean
  /** Some hop on the way takes at least this many. */
  readonly hop: number
}

/** Tries one random position at a time: `step` it until it answers. */
export class Finder {
  tries = 0
  private readonly wish: Wish
  private readonly rng: Rng
  private readonly rules: Rules
  private readonly free: number[]

  constructor(wish: Wish, rng: Rng) {
    this.wish = wish
    this.rng = rng
    this.rules = (kindOf(wish.kind) as { rules: Rules }).rules
    const pond = pondOf(this.rules)
    this.free = Array.from({ length: pond.count }, (_, i) => i).filter((i) => !pond.rock[i])
  }

  step(): Puzzle | null {
    this.tries += 1
    const { rules, wish, rng } = this
    const pond = pondOf(rules)
    const b = new Int8Array(pond.count)
    const pads = rng.shuffle([...this.free])
    const mine = wish.mine[0] + rng.int(wish.mine[1] - wish.mine[0] + 1)
    const theirs = wish.theirs[0] + rng.int(wish.theirs[1] - wish.theirs[0] + 1)
    for (let k = 0; k < mine + theirs; k++) {
      const pad = pads[k] as number
      const side: Side = k < mine ? 1 : -1
      const y = pond.row[pad] as number
      // No frog without a crown rests on the row that gives it one.
      const king = rng.next() < wish.crowned || y === (side === 1 ? 0 : rules.size - 1)
      b[pad] = king ? side * 2 : side
    }
    const moves = movesFor(rules, b, 1)
    if (moves.length < 2) return null
    // A cheap look first: a win needs the rival held to few answers.
    if (wish.n > 2 && movesFor(rules, b, -1).length > 7) return null
    const win = moves.filter((m) => holds(rules, play(rules, b, m), wish.n - 1))
    if (win.length !== 1 || canForce(rules, b, wish.n - 1)) return null
    const line = mainLine(rules, b, wish.n)
    const first = line[0] as Move
    if (wish.gift && (line[1]?.caps.length ?? 0) === 0) return null
    if (wish.gift && first.caps.length > 0) return null
    if (Math.max(...line.filter((_, i) => i % 2 === 0).map((m) => m.caps.length)) < wish.hop) return null
    return { kind: wish.kind, n: wish.n, board: boardText(b) }
  }
}

/** The way it goes against the rival's best answers. */
export function mainLine(rules: Rules, start: Board, n: number): Move[] {
  const line: Move[] = []
  let b = start
  for (let left = n; left > 0; left--) {
    let k = 1
    while (k < left && !canForce(rules, b, k)) k += 1
    const m = winners(rules, b, k)[0]
    if (!m) break
    line.push(m)
    b = play(rules, b, m)
    const r = toughest(rules, b, left - 1)
    if (!r) break
    line.push(r)
    b = play(rules, b, r)
  }
  return line
}

/** What a day asks, Sunday first: gentle on Monday, hardest at the weekend. */
export const WEEK: readonly Wish[] = [
  { kind: "classic", n: 3, mine: [3, 5], theirs: [3, 5], crowned: 0.25, gift: true, hop: 2 },
  { kind: "little", n: 2, mine: [2, 4], theirs: [2, 3], crowned: 0.2, gift: false, hop: 2 },
  { kind: "classic", n: 2, mine: [3, 4], theirs: [2, 4], crowned: 0.2, gift: true, hop: 2 },
  { kind: "boulder", n: 2, mine: [3, 5], theirs: [3, 4], crowned: 0.3, gift: true, hop: 2 },
  { kind: "leaps", n: 2, mine: [2, 4], theirs: [3, 4], crowned: 0.35, gift: true, hop: 2 },
  { kind: "little", n: 3, mine: [2, 4], theirs: [3, 4], crowned: 0.25, gift: true, hop: 2 },
  { kind: "topsy", n: 3, mine: [3, 5], theirs: [3, 5], crowned: 0.15, gift: false, hop: 0 },
]

/** The book's chapters, eight puzzles each. */
export const CHAPTERS: readonly { readonly name: string; readonly wishes: readonly Wish[] }[] = [
  { name: "First Hops", wishes: [{ kind: "little", n: 1, mine: [2, 4], theirs: [2, 4], crowned: 0.2, gift: false, hop: 2 }] },
  { name: "One, Two", wishes: [{ kind: "little", n: 2, mine: [2, 4], theirs: [2, 4], crowned: 0.2, gift: false, hop: 2 }] },
  { name: "Give One, Get Two", wishes: [{ kind: "classic", n: 2, mine: [3, 5], theirs: [3, 5], crowned: 0.15, gift: true, hop: 2 }] },
  { name: "Long Leaps", wishes: [{ kind: "leaps", n: 2, mine: [2, 4], theirs: [4, 6], crowned: 0.35, gift: true, hop: 3 }] },
  { name: "Boulders", wishes: [{ kind: "boulder", n: 2, mine: [3, 5], theirs: [3, 5], crowned: 0.35, gift: true, hop: 2 }] },
  { name: "Topsy Turvy", wishes: [{ kind: "topsy", n: 3, mine: [3, 5], theirs: [3, 5], crowned: 0.15, gift: false, hop: 0 }] },
  { name: "Three Deep", wishes: [{ kind: "classic", n: 3, mine: [3, 5], theirs: [3, 6], crowned: 0.25, gift: true, hop: 2 }] },
  { name: "Still Water", wishes: [{ kind: "little", n: 4, mine: [2, 4], theirs: [3, 4], crowned: 0.3, gift: true, hop: 2 }, { kind: "classic", n: 4, mine: [3, 5], theirs: [3, 5], crowned: 0.3, gift: true, hop: 2 }] },
]
export const CHAPTER_SIZE = 8

export type Daily = { readonly date: string; readonly puzzle: Puzzle }

/** Today's puzzle, a slice at a time. */
export function dailyFinder(date: string): { step: (tries: number) => Daily | null; tries: () => number } {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number]
  const wish = WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] as Wish
  const finder = new Finder(wish, new Rng(hashSeed(`hopcrown ${date}`)))
  return {
    step: (tries) => {
      for (let i = 0; i < tries; i++) {
        const puzzle = finder.step()
        if (puzzle) return { date, puzzle }
      }
      return null
    },
    tries: () => finder.tries,
  }
}

// ─── Playing one ─────────────────────────────────────────────────────────────

export type Answer =
  /** Won. */
  | { readonly kind: "won" }
  /** Right so far: the rival's answer. */
  | { readonly kind: "on"; readonly reply: Move }
  /** The rival slips away with this answer (or, with none, the move ends it the wrong way). */
  | { readonly kind: "away"; readonly reply: Move | null }

/** A puzzle in play: any move that still wins in time is right, not only the book's. */
export class PuzzlePlay {
  readonly puzzle: Puzzle
  readonly rules: Rules
  board: Board
  left: number
  misses = 0

  constructor(puzzle: Puzzle) {
    this.puzzle = puzzle
    this.rules = puzzleRules(puzzle)
    this.board = readBoard(puzzle.board, pondOf(this.rules).count) as Board
    this.left = puzzle.n
  }

  get turnOf(): number {
    return this.puzzle.n - this.left + 1
  }

  moves(): Move[] {
    return movesFor(this.rules, this.board, 1)
  }

  /** The child's move. On `on` the board has both moves on it; on `away` it is as it was. */
  play(m: Move): Answer {
    const after = play(this.rules, this.board, m)
    const replies = movesFor(this.rules, after, -1)
    const left = this.left - 1
    if (replies.length === 0 && !stuckWins(this.rules)) {
      this.board = after
      this.left = left
      return { kind: "won" }
    }
    if (holds(this.rules, after, left)) {
      const reply = toughest(this.rules, after, left)
      if (reply) {
        this.board = play(this.rules, after, reply)
        this.left = left
        // In Topsy Pond the rival's hop can be the end of it.
        if (stuckWins(this.rules) && movesFor(this.rules, this.board, 1).length === 0) return { kind: "won" }
        return { kind: "on", reply }
      }
    }
    this.misses += 1
    const reply = replies.find((r) => !canForce(this.rules, play(this.rules, after, r), left)) ?? null
    return { kind: "away", reply }
  }

  hint(): Move | null {
    for (let k = 1; k <= this.left; k++) {
      const w = winners(this.rules, this.board, k)[0]
      if (w) return w
    }
    return null
  }
}

export { countOf, landing }
