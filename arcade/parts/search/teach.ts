// A hint that teaches, and does not play. The best move, shown to whoever
// waits, is the game playing itself. So: a move that does not lose, and is not
// the best; so many in a game; and none for waiting alone.
//
//   `teach`   which move to show, from moves and what each is worth. Any game
//             that can say that can use it, with a search or without
//   `guide`   the same for a game with a `Search`, for `askHint` of a `Match`
//   `Hints`   how many, and when. `../children` proves that it is few enough

import type { Rng } from "../rng/index.ts"
import type { Thinker } from "../turns/index.ts"
import { PROVEN, type Scored, Search, type SearchGame } from "./index.ts"

export type Hint<M> = {
  /**
   * "good": show `move`; it does not lose, and there is a better one to find.
   * "only": every other move loses. Show what threatens, and not `move`.
   * "lost": they all lose. Say nothing of the move, and nothing of losing.
   */
  readonly kind: "good" | "only" | "lost"
  readonly move: M
}
/**
 * `scores` in any order, each of them exact (`margin: Infinity` in a
 * `Search`). `loses`: a move worth this or less loses. Moves as good as the
 * best are shown only where there is nothing between them and a loss, and two
 * or more of them, so that a choice is left.
 */
export function teach<M>(scores: readonly Scored<M>[], rng: Rng, loses = -PROVEN): Hint<M> {
  if (scores.length === 0) throw new Error("search: there is no move to teach")
  const top = Math.max(...scores.map((x) => x.score))
  const best = scores.filter((x) => x.score === top)
  if (top <= loses) return { kind: "lost", move: rng.pick(best).move }
  const holds = scores.filter((x) => x.score > loses && x.score < top)
  if (holds.length > 0) {
    const next = Math.max(...holds.map((x) => x.score))
    return { kind: "good", move: rng.pick(holds.filter((x) => x.score === next)).move }
  }
  return { kind: best.length > 1 || scores.length === 1 ? "good" : "only", move: rng.pick(best).move }
}

/** `match.askHint((s) => (hint = guide(GAME, s, best, rng)))`; when `hinted()` gives a move, `hint.hint().kind` says whether to show it. */
export function guide<S, M extends number | string>(game: SearchGame<S, M>, state: S, best: { readonly depth: number; readonly nodes: number }, rng: Rng): Thinker<M> & { readonly hint: () => Hint<M> } {
  const search = new Search(game, state, { ...best, margin: Number.POSITIVE_INFINITY })
  let found: Hint<M> | null = null
  const hint = () => {
    found ??= teach(search.scores, rng)
    return found
  }
  return { think: (ms, clock) => search.think(ms, clock), decide: () => hint().move, looking: () => search.considering as M, hint }
}

export type HintsSpec = {
  /** In one game, asked for or not. */
  readonly most: number
  /** Own moves between one hint and the next, 1 or more: no hint every move. */
  readonly rest: number
  /** Seconds of stillness before one comes by itself, for a child who is losing. */
  readonly wait: number
}
/** Keep it with the game, or leaving and coming back fills it again. */
export type HintsData = { readonly used: number; readonly since: number }

/**
 * How many hints, and when. One comes unasked only to a child who has been
 * losing, and asked or not they come out of one budget with a rest between:
 * so whoever only waits has to play most of the game.
 */
export class Hints {
  used = 0
  private since: number
  private still = 0
  private readonly spec: HintsSpec
  constructor(spec: HintsSpec, kept: HintsData | null = null) {
    if (!(spec.rest >= 1)) throw new Error("search: a hint every move plays the game: `rest` is 1 or more")
    if (!Number.isFinite(spec.most) || spec.most < 0) throw new Error("search: hints without end play the game: say how many")
    this.spec = spec
    this.used = kept?.used ?? 0
    // The first may come at once.
    this.since = kept?.since ?? spec.rest
  }
  data(): HintsData {
    return { used: this.used, since: this.since }
  }
  /** Whether the button is lit. */
  get ready(): boolean {
    return this.used < this.spec.most && this.since >= this.spec.rest
  }
  /** The button. True: show one, and it is spent. */
  ask(): boolean {
    if (!this.ready) return false
    this.used += 1
    this.since = 0
    this.still = 0
    return true
  }
  /** Time passes on the child's turn. `losing`: lately, to this opponent (`easeOf(...) > 0` in ../turns). True, once: show one, and it is spent. */
  waited(dt: number, losing: boolean): boolean {
    this.still += dt
    return losing && this.still >= this.spec.wait && this.ask()
  }
  /** The child has touched the board: not still. */
  touched(): void {
    this.still = 0
  }
  /** The child has made a move. */
  moved(): void {
    this.still = 0
    this.since = Math.min(this.spec.rest, this.since + 1)
  }
}
