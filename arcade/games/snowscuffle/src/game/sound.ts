// What the game sounds like: one score, Three Uneven Beats
// (arcade/parts/music/scores/snowscuffle.ts). This file says what each act of
// the hand, and of the rivals, sounds in it.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/snowscuffle.ts"
import type { Winner } from "../core/sim.ts"

type State = "title" | "play" | "close" | "problem" | "shelf"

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
  /** `through`: hits on both sides, 0 to 1. `busy`: something is in the air or an arm is back. */
  feel(through: number, busy: boolean): void {
    this.band.set({ intensity: 0.25 + through * 0.5 + (busy ? 0.15 : 0), progress: through, danger: through > 0.85 ? 0.7 : 0 })
  }
  /** The ball in the mittens is this big now. */
  pack(size: number): void {
    this.band.sound("pack", { degree: size * 2 - 2, weight: 0.3 + size * 0.2 })
  }
  throw(size: number, mine: boolean): void {
    this.band.sound("throw", { degree: mine ? 5 - size : 1, weight: mine ? 0.4 + size * 0.15 : 0.35, pan: mine ? -0.3 : 0.35 })
  }
  /** The n-th hit of the round: each a step higher. */
  hit(n: number, size: number, pan: number): void {
    this.band.sound("hit", { degree: n, weight: 0.5 + size * 0.16, pan })
  }
  struck(): void {
    this.band.sound("struck", { weight: 0.7, pan: -0.3 })
  }
  puff(size: number, pan: number): void {
    this.band.sound("puff", { weight: 0.25 + size * 0.15, pan })
  }
  duck(): void {
    this.band.sound("duck", { weight: 0.5, pan: -0.3 })
  }
  dodge(): void {
    this.band.sound("dodge", { degree: 4, pan: -0.3 })
  }
  windup(pan: number): void {
    this.band.sound("windup", { weight: 0.6, pan })
  }
  fall(): void {
    this.band.sound("fall", { weight: 0.8, pan: 0.2 })
  }
  clash(): void {
    this.band.sound("clash", { degree: 3 })
  }
  parcel(): void {
    this.band.sound("parcel")
  }
  sled(): void {
    this.band.sound("sled")
  }
  build(): void {
    this.band.sound("build", { weight: 0.8 })
  }
  bell(): void {
    this.band.sound("bell")
  }
  press(): void {
    this.band.sound("tap", { degree: 2 })
  }
  step(): void {
    this.band.sound("step")
  }
  /** Each flourish leads back to the play by itself. */
  over(winner: Winner): void {
    this.band.cue(winner === 1 ? "win" : winner === 2 ? "lost" : "shared")
    this.at = "play"
  }
  gift(): void {
    this.band.cue("gift")
  }
}
