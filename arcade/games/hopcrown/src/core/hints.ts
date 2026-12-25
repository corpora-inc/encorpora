// The lamp. It teaches and does not play: a few times in a game, with a rest
// between, it shows a move that is safe and not the best; where only one move
// will do, it lights the frog and leaves the pad to be found. In a puzzle it
// lights the frog first, and shows the pad once in the whole puzzle.
//
// Safe is looked into: the move found is followed further than it was found
// with, beside the best one, and dropped if it gives a frog away or the game.

import { Rng as Dice } from "../../../../parts/rng/index.ts"
import { Hints } from "../../../../parts/search/teach.ts"
import type { Match } from "./match.ts"
import { type Board, crowns, type Move, movesFor, play, type Rules, type Side } from "./rules.ts"
import type { Rng } from "./rng.ts"
import { type RootMove, Search, WIN } from "./search.ts"

/** In one game; more for a child who has been losing to this rival. */
export const HINTS = 3
export const HINTS_LOSING = 5
/** Moves of the child's own between one hint and the next. */
export const HINT_REST = 2
/** A move may be this much worse than the best, in hundredths of a frog: less than what a careful child loses by an ordinary slip, so that taking a hint never costs one a game. */
const GIVES = 30
/** A score past this is a game won or lost by force. */
const FORCED = WIN - 500
/** Moves looked into before the lamp lights only the best one's frog. */
const TRIES = 4

const budget = (match: Match, losing: boolean) => new Hints({ most: losing ? HINTS_LOSING : HINTS, rest: HINT_REST, wait: Number.POSITIVE_INFINITY }, { used: match.hints, since: Math.min(HINT_REST, match.sinceHint) })

export const hintsLeft = (match: Match, losing: boolean): number => Math.max(0, (losing ? HINTS_LOSING : HINTS) - match.hints)
export const hintReady = (match: Match, losing: boolean): boolean => match.over === null && budget(match, losing).ready
/** One is shown: it is spent, and the game remembers. False: there is none now. */
export function spendHint(match: Match, losing: boolean): boolean {
  if (!hintReady(match, losing)) return false
  match.hints += 1
  match.sinceHint = 0
  return true
}

export type Shown = { readonly move: Move; /** Where it goes too; else only which frog. */ readonly pad: boolean; /** The only move there is: it tells nothing, and costs nothing. */ readonly free: boolean }

/** What to show, thought out between frames: `step` it, then `shown`. */
export class HintThought {
  private readonly rules: Rules
  private readonly board: Board
  private readonly past: readonly string[]
  private readonly rng: Rng
  private readonly first: Search
  /** The moves by the first look, the best first; then what a longer look at each says. */
  private order: RootMove[] = []
  private readonly deep = new Map<RootMove, number>()
  private queue: RootMove[] = []
  private looking: { of: RootMove; sign: Side; search: Search } | null = null
  private found: Shown | null = null

  constructor(rules: Rules, board: Board, past: readonly string[], rng: Rng) {
    this.rules = rules
    this.board = board
    this.past = past
    this.rng = rng
    this.first = new Search(rules, board, 1, { depth: 13, nodes: 120_000, margin: 60_000 }, undefined, past)
    const only = this.first.roots.length === 1 ? this.first.roots[0] : undefined
    if (only) this.found = { move: only.move, pad: true, free: true }
  }

  get shown(): Shown | null {
    return this.found
  }

  /** About `n` more positions. True when it knows. */
  step(n: number): boolean {
    if (this.found || this.first.roots.length === 0) return true
    if (this.order.length === 0) {
      if (this.first.step(n)) this.begin()
      return false
    }
    if (this.looking) {
      if (!this.looking.search.step(n)) return false
      // Seen from the child's side, whoever is to move there.
      this.deep.set(this.looking.of, this.looking.sign * this.looking.search.known)
      this.looking = null
    }
    const best = this.order[0] as RootMove
    const last = this.queue[0]
    if (last && last !== best && this.deep.has(last)) {
      if (this.holds(last, best)) this.found = { move: last.move, pad: true, free: false }
      else this.queue.shift()
    } else if (last === best && this.deep.has(best)) this.queue.shift()
    if (this.found) return true
    const next = this.queue[0]
    if (!next) {
      // Nothing beside the best one will do: which frog, and no more. If another turned out better, that one's.
      const top = [...this.deep].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
      this.found = { move: top.move, pad: false, free: false }
      return true
    }
    this.look(next)
    return false
  }

  finish(): this {
    while (!this.step(1 << 20)) {}
    return this
  }

  private begin(): void {
    const { roots } = this.first
    const best = this.first.choice as RootMove
    const top = best.score
    this.order = [best, ...roots.filter((r) => r !== best && r.exact).sort((a, b) => b.score - a.score)]
    // The nearest to the best first, by chance among equals; those as good as the best are a choice too, but come after.
    const dice = new Dice(this.rng.int(0x7fffffff))
    const near = this.order.slice(1).filter((r) => r.score > top - GIVES)
    const mixed = near.map((r) => ({ r, at: dice.next() })).sort((a, b) => Number(a.r.score === top) - Number(b.r.score === top) || b.r.score - a.r.score || a.at - b.at)
    this.queue = [best, ...mixed.slice(0, TRIES).map((x) => x.r)]
  }

  private look(r: RootMove): void {
    if (this.rules.goal === "crown" && crowns(this.rules, this.board, r.move)) {
      this.deep.set(r, WIN)
      return
    }
    let board = play(this.rules, this.board, r.move)
    let side: Side = -1
    // Where there is one answer only it is made, and the look begins after it: a search with nothing to choose stops at once.
    for (let n = 0; ; n++) {
      const moves = movesFor(this.rules, board, side)
      if (moves.length === 0) {
        // Whoever is to move has none: lost, or won where that is the aim.
        const good = (side === -1) === (this.rules.goal !== "lose")
        this.deep.set(r, good ? WIN : -WIN)
        return
      }
      const only = moves.length === 1 && n < 24 ? moves[0] : undefined
      if (!only) break
      if (this.rules.goal === "crown" && crowns(this.rules, board, only)) {
        this.deep.set(r, side === 1 ? WIN : -WIN)
        return
      }
      board = play(this.rules, board, only)
      side = side === 1 ? -1 : 1
    }
    this.looking = { of: r, sign: side, search: new Search(this.rules, board, side, { depth: 24, nodes: 200_000, margin: 0 }, undefined, this.past) }
  }

  /** As good as the best for longer than it was found with: it neither loses by force where the best does not, nor gives a frog away. */
  private holds(r: RootMove, best: RootMove): boolean {
    const a = this.deep.get(r) as number
    const b = Math.max(this.deep.get(best) as number, ...this.deep.values())
    // Lost by force: not shown, even where the best looks lost too. Then only a frog is lit.
    if (a <= -FORCED) return false
    // A win kept is a win, near or far.
    if (a >= FORCED) return true
    return b < FORCED && b - a <= GIVES
  }
}

export const hintFor = (match: Match, rng: Rng): HintThought => new HintThought(match.rules, match.board, match.keys, rng)

/** The lamp over one puzzle, however often it is begun again. */
export class Lamp {
  private asked = false
  /** The pad has been shown: the once is spent. */
  told = false
  /** Anything has been lit at all. */
  used = false

  /** What to light now. `forked`: the frog is already on its way, and only the pad is left to show. */
  ask(forked = false): "frog" | "pad" {
    this.used = true
    if (!this.told && (this.asked || forked)) {
      this.told = true
      return "pad"
    }
    this.asked = true
    return "frog"
  }
  /** A move was tried: the next question is a new one. */
  moved(): void {
    this.asked = false
  }
}
