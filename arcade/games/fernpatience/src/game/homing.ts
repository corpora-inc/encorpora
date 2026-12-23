// The last cards going home by themselves: when each sets off. It waits while
// something lies over the table, and no move is ever used up unplayed.

import { DRAW } from "../core/rules.ts"

export class Homing {
  private readonly moves: readonly number[]
  private at = 0
  private wait = 0

  constructor(moves: readonly number[]) {
    this.moves = moves
  }

  get done(): boolean {
    return this.at >= this.moves.length
  }

  /** The moves to make now, after `dt` seconds. `held`: a sheet is open. */
  step(dt: number, held: boolean): number[] {
    const out: number[] = []
    if (held) return out
    this.wait -= dt
    while (this.wait <= 0 && !this.done) {
      const m = this.moves[this.at++] as number
      out.push(m)
      // Quicker and quicker, as a hand gets into the swing of it.
      this.wait += m === DRAW ? 0.035 : Math.max(0.055, 0.13 - this.at * 0.0022)
    }
    return out
  }
}
