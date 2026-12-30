// The bulb, tap by tap. First where to look: help too small to
// cost a seed, though the square is no longer found unaided, for a place that
// is lit is half an answer. Then why, drawn on the board: that square is the
// bird's finding. Then it is the child's turn: the square is ringed and waits. The
// bird never puts a number in, however often it is asked. Wrong numbers it
// lifts out, and what it has ruled out it writes in as notes.

import type { Hint, Outcome, Play } from "./play.ts"

export type Told = {
  readonly stage: "look" | "why" | "yours" | "did"
  readonly hint: Hint
  /** What the bird did, for "did". */
  readonly out: Outcome | null
}

export class Hinting {
  now: Hint | null = null
  /** 0 nothing open, 1 where, 2 why, 3 over to the child. */
  step = 0

  tap(play: Play): Told | null {
    if (!this.now) {
      const hint = play.hint()
      if (!hint) return null
      this.now = hint
      this.step = 1
      play.light(hint)
      return { stage: "look", hint, out: null }
    }
    const hint = this.now
    if (this.step === 1) {
      this.step = 2
      play.reveal(hint)
      return { stage: "why", hint, out: null }
    }
    if (hint.step?.put) {
      this.step = 3
      return { stage: "yours", hint, out: null }
    }
    this.drop()
    return { stage: "did", hint, out: play.follow(hint) }
  }
  drop(): void {
    this.now = null
    this.step = 0
  }
}
