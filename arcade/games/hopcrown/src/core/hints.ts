// The lamp. It teaches and does not play: a few times in a game, with a rest
// between, it shows a move that is safe and not the best; where only one move
// will do, it lights the frog and leaves the pad to be found. In a puzzle it
// lights the frog first, and shows the pad once in the whole puzzle.

import { Rng as Dice } from "../../../../parts/rng/index.ts"
import { Hints, teach } from "../../../../parts/search/teach.ts"
import type { Match } from "./match.ts"
import type { Move } from "./rules.ts"
import type { Rng } from "./rng.ts"
import { type RootMove, Search } from "./search.ts"

/** In one game; more for a child who has been losing to this rival. */
export const HINTS = 3
export const HINTS_LOSING = 5
/** Moves of the child's own between one hint and the next. */
export const HINT_REST = 2
/** A move this much worse than the best, in hundredths of a frog, gives a frog away. */
const GIVES = 60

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

export const hintSearch = (match: Match): Search => new Search(match.rules, match.board, 1, { depth: 5, nodes: 6000, margin: 60_000 }, undefined, match.keys)

export type Shown = { readonly move: Move; /** Where it goes too; else only which frog. */ readonly pad: boolean }
export function shownOf(roots: readonly RootMove[], rng: Rng): Shown | null {
  const scores = roots.filter((r) => r.exact)
  if (scores.length === 0) return null
  const hint = teach(scores, new Dice(rng.int(0x7fffffff)), Math.max(...scores.map((s) => s.score)) - GIVES)
  return { move: hint.move, pad: hint.kind === "good" }
}

/** The lamp over one puzzle, however often it is begun again. */
export class Lamp {
  private asked = false
  /** The pad has been shown: the once is spent, and the child did not see it all alone. */
  told = false

  /** What to light now. `forked`: the frog is already on its way, and only the pad is left to show. */
  ask(forked = false): "frog" | "pad" {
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
