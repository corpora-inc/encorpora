// What Burr knows about the game in hand: a way to win from here, if one has
// been found; the last place there was one; and whether anything is left to
// do. It thinks in small steps, when told to, so nothing waits for it.

import type { Game } from "./game.ts"
import { DIG, isWon } from "./rules.ts"
import { Ahead, Search } from "./solver.ts"

/** Positions a search may look into while a child plays. */
export const LOOK = 9000

export class Mind {
  /** Ways to win, by how many moves had been made. */
  private readonly lines = new Map<number, number[]>()
  private search: Search | null = null
  private ahead: Ahead | null = null
  private at = 0
  /** Nothing any order of moves could still do. Certain. */
  stuck = false

  /** A new game, or one brought back. */
  start(game: Game): void {
    this.lines.clear()
    this.look(game)
  }

  /** After a move, an undo or digging. `m` is the move made, if one was. */
  follow(game: Game, m: number | null = null): void {
    const n = game.moves.length
    for (const k of [...this.lines.keys()]) if (k > n || (m !== null && k === n) || k < game.floor) this.lines.delete(k)
    if (m !== null && m !== DIG) {
      const before = this.lines.get(n - 1)
      if (before && before[0] === m) this.lines.set(n, before.slice(1))
    }
    this.look(game)
  }

  private look(game: Game): void {
    this.at = game.moves.length
    this.stuck = false
    this.search = null
    this.ahead = null
    if (isWon(game.state) || this.lines.has(this.at)) return
    this.search = new Search(game.state, LOOK)
    this.ahead = new Ahead(game.state)
  }

  /** The way to win from here, or null. */
  get line(): readonly number[] | null {
    return this.lines.get(this.at) ?? null
  }

  get thinking(): boolean {
    return this.search !== null || this.ahead !== null
  }

  /** Whether the search is over without a way. Not proof that there is none. */
  get lost(): boolean {
    return this.search === null && !this.lines.has(this.at)
  }

  /** The latest place before here from which a way to win is known, as a number of moves. */
  get clear(): number | null {
    let best: number | null = null
    for (const k of this.lines.keys()) if (k < this.at && (best === null || k > best)) best = k
    return best
  }

  /** Think a little: `n` positions. */
  step(n: number): void {
    if (this.ahead) {
      const v = this.ahead.step(n)
      if (v !== "more") {
        this.stuck = v === "none"
        this.ahead = null
        if (this.stuck) this.search = null
      }
      return
    }
    if (this.search) {
      const v = this.search.step(n)
      if (v === "won") {
        this.lines.set(this.at, this.search.line as number[])
        this.stuck = false
      }
      if (v !== "more") this.search = null
    }
  }
}
