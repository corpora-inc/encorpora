// What the game sounds like: one score, Turn About
// (arcade/parts/music/scores/tictoad.ts). The child and
// the toad are two players at one xylophone; this file says what each did.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/tictoad.ts"

type State = "title" | "play" | "problem" | "shelf"

export class Sound {
  private readonly band: Music<keyof typeof SCORE.states & string, keyof typeof SCORE.cues & string, keyof typeof SCORE.sounds & string>
  private at: State | null = null
  constructor(arcade: Arcade) {
    this.band = Music.of(arcade, SCORE)
  }
  to(state: State): void {
    if (state === this.at) return
    if (this.at === null) this.band.start(state)
    else this.band.to(state)
    this.at = state
  }
  /** How full the board is, and whether either side could win now. */
  feel(full: number, close: boolean): void {
    this.band.set({ intensity: 0.2 + full * 0.6, progress: full, danger: close ? 0.8 : 0 })
  }
  /** `up`: where on the board, 0 the foot to 1 the top. */
  place(up: number, pan: number): void {
    this.band.sound("place", { degree: Math.round(up * 5), weight: 0.7, pan })
  }
  snail(up: number, pan: number): void {
    this.band.sound("snail", { degree: Math.round(up * 5), weight: 0.6, pan })
  }
  croak(): void {
    this.band.sound("croak")
  }
  /** The k-th pad of a winning row. */
  row(k: number): void {
    this.band.sound("row", { degree: k * 2, weight: 0.8 })
  }
  fly(): void {
    this.band.sound("fly")
  }
  sink(): void {
    this.band.sound("sink")
  }
  no(): void {
    this.band.sound("no", { weight: 0.4 })
  }
  press(): void {
    this.band.sound("tap", { degree: 2 })
  }
  step(): void {
    this.band.sound("step")
  }
  /** Each flourish leads back to the play by itself. */
  over(winner: 1 | 2 | 3): void {
    this.band.cue(winner === 1 ? "win" : winner === 2 ? "lost" : "shared")
    this.at = "play"
  }
  gift(): void {
    this.band.cue("gift")
  }
}
