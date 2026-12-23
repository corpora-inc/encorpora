// The game playing itself (`settings.pilot`), for the acceptance check and
// for anyone who wants to watch: a middling child on the small boards. It
// presses where a finger would and through the same handlers, a move a second
// or so, now and then wrong, now and then asking the bird.

import type { Play } from "../core/play.ts"
import type { Rng } from "../core/rng.ts"

export type PilotView = {
  readonly screen: string
  readonly play: Play | null
  readonly chosen: number
  readonly locked: boolean
  readonly hinting: boolean
  /** Where a square's middle is. */
  cell(c: number): { x: number; y: number }
}
export type PilotHands = {
  /** A finger on the board, down and up. */
  board(x: number, y: number): void
  /** A finger on a button. */
  button(selector: string): void
}

export class Pilot {
  private wait = 1.4
  private wrong = -1
  private puzzles = 0
  private readonly rng: Rng
  constructor(rng: Rng) {
    this.rng = rng
  }

  step(dt: number, view: PilotView, hands: PilotHands): void {
    this.wait -= dt
    if (this.wait > 0) return
    this.wait = 0.45 + this.rng.next() * 0.5
    const { play } = view
    if (view.screen === "home") {
      hands.button(".home-play .play")
      return
    }
    if (view.screen === "result") {
      // It reads the card, takes the egg if there is one, and goes on; every third time to the next size.
      this.puzzles++
      this.wait = 1.6
      const egg = document.querySelector<HTMLElement>(".offer:not([hidden])")
      hands.button(egg && this.puzzles % 2 === 0 ? ".offer" : document.querySelector(".card .up") && this.puzzles % 3 === 0 ? ".card .up" : ".card .next")
      return
    }
    if (view.screen === "moment") {
      this.wait = 1
      return
    }
    if (view.screen !== "play" || !play || view.locked) return
    // The bulb has shown the square and the number: the hand does the rest.
    if (view.hinting && !(view.chosen >= 0 && !play.val[view.chosen])) {
      this.wait = 1.1
      hands.button(".tool.hint")
      return
    }
    if (this.wrong >= 0 && play.val[this.wrong]) {
      // It sees what it did, and takes it back.
      this.wrong = -1
      this.wait = 1.2
      hands.button(".tool.undo")
      return
    }
    if (view.chosen >= 0 && !play.val[view.chosen]) {
      const right = play.solution[view.chosen] as number
      const slip = this.rng.int(11) === 0
      const digit = slip ? (right % play.shape.n) + 1 : right
      if (slip) this.wrong = view.chosen
      hands.button(`[data-digit="${digit}"]`)
      return
    }
    if (this.rng.int(16) === 0) {
      hands.button(".tool.hint")
      return
    }
    const step = play.hint()?.step?.put?.cell ?? play.val.indexOf(0)
    if (step < 0) return
    const at = view.cell(step)
    hands.board(at.x, at.y)
  }
}
