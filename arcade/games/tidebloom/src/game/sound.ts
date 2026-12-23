// What the hand does, said once each to the score (`score.ts`, `music.ts`),
// which plays every one of them in key. Nothing is made here: this is the list
// of what sounds, and how much each matters. With no score attached (the
// stress load, a test) the game is silent.

import type { Score, ScoreActionKind, ScoreNow } from "./score.ts"

/** The highest step a run climbs to; past it the run turns back down, and up again. */
const RUN_TOP = 12
/** A run's nth step from a start: up to the top, then to and fro below it. */
export function runStep(start: number, n: number): number {
  const span = 5
  const over = start + n - RUN_TOP
  if (over <= 0) return start + n
  const turn = over % (span * 2)
  return RUN_TOP - (turn <= span ? turn : span * 2 - turn)
}

export class Sound {
  /** The music: told every state and action. */
  score: Score | null = null
  private told = ""

  /** What play is like now. The score hears of it only when it changes. */
  now(state: ScoreNow): void {
    const key = `${state.state} ${state.look} ${state.swell} ${state.full} ${state.progress}`
    if (key === this.told) return
    this.told = key
    this.score?.state(state)
  }

  private tell(kind: ScoreActionKind, weight: number, n = 0, high = 0): void {
    this.score?.action({ kind, weight, n, high })
  }

  pickup(cells: number): void {
    this.tell("pickup", 0.1, cells)
  }
  place(cells: number, column = 0): void {
    this.tell("place", 0.25, cells, column)
  }
  back(): void {
    this.tell("back", 0.1)
  }
  /** One tile of a clear, i steps out from the piece. The run climbs with the swell. */
  burst(i: number, swell: number): void {
    this.tell("tile", 0.2, i, runStep(Math.max(0, swell - 1), Math.floor(i / 2)))
  }
  /** The wash of a clear: bigger for more lines at once. */
  wash(lines: number): void {
    this.tell("splash", Math.min(1, 0.3 + lines * 0.15), lines)
  }
  tide(): void {
    this.tell("tide", 0.7)
  }
  freed(who = 0): void {
    this.tell("freed", 0.6, who)
  }
  bloom(): void {
    this.tell("bloom", 0.4)
  }
  crack(): void {
    this.tell("crack", 0.6)
  }
  kelp(): void {
    this.tell("kelp", 0.6)
  }
  puff(): void {
    this.tell("puff", 0.7)
  }
  pearl(): void {
    this.tell("pearl", 0.35)
  }
  swell(level: number): void {
    this.tell("swell", Math.min(1, 0.2 + level * 0.08), level)
  }
  deal(): void {
    this.tell("deal", 0.5)
  }
  win(): void {
    this.tell("win", 1)
  }
  over(): void {
    this.tell("stuck", 0.5)
  }
  shell(i: number): void {
    this.tell("shell", 0.4, i)
  }
  /** A goal met, a gift, something bought, a treasure. */
  good(kind: "goal" | "gift" | "treasure" = "gift"): void {
    this.tell(kind, 0.7)
  }
  soft(): void {
    this.tell("miss", 0.3)
  }
  hint(): void {
    this.tell("hint", 0.2)
  }
  undo(): void {
    this.tell("undo", 0.2)
  }
  /** A button. */
  click(): void {
    this.tell("tap", 0.05)
  }
  /** The piece in hand finds another place it fits. */
  aim(): void {
    this.tell("aim", 0.05)
  }
}
