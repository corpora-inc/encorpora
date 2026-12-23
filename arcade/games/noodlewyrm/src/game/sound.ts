// What the game sounds like: one score, Slow Soup
// (arcade/parts/music/scores/noodlewyrm.ts). This file says what the child did.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/noodlewyrm.ts"

export type State = "title" | "play" | "moon" | "problem" | "shelf"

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
  /** How long the wyrm is, and how far in the tide. */
  feel(length: number, tide: number): void {
    this.band.set({ intensity: Math.min(1, 0.12 + (length - 3) / 38), progress: tide, danger: 0 })
  }
  /** A longer wyrm slurps higher, over an octave and a half. */
  slurp(length: number, big: boolean): void {
    this.band.sound("slurp", { degree: Math.min(10, Math.floor((length - 3) / 3)), weight: big ? 1 : 0.7 })
  }
  /** Each way has its own note: up is high, down is low. */
  turn(dir: number): void {
    this.band.sound("turn", { degree: [4, 2, 0, 1][dir] ?? 0, weight: 0.5 })
  }
  no(): void {
    this.band.sound("no", { weight: 0.3 })
  }
  /** `n`: which bump it was; a few pitches, so two running are not the same. */
  bump(n: number): void {
    this.band.sound("bump", { degree: [0, 1, 2, -1][n % 4] ?? 0, weight: 0.8 })
  }
  extra(what: "hic" | "puff" | "hum", length: number): void {
    this.band.sound(what, { degree: Math.min(5, Math.floor((length - 3) / 6)), weight: 0.7 })
  }
  nearly(): void {
    this.band.sound("nearly", { weight: 0.6 })
  }
  lantern(n: number): void {
    this.band.sound("lantern", { degree: n - 1, weight: 0.6 })
  }
  whirl(): void {
    this.band.sound("whirl")
  }
  press(): void {
    this.band.sound("tap", { degree: 1 })
  }
  step(): void {
    this.band.sound("step")
  }
  wish(): void {
    this.band.cue("wish")
  }
  gift(): void {
    this.band.cue("gift")
  }
  /** Each flourish leads to the shelf's music by itself. */
  over(by: "tide" | "bump"): void {
    this.band.cue(by === "tide" ? "supper" : "burnt")
    this.at = "shelf"
  }
}
