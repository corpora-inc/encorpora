// What the game sounds like: one score, Sugar Seventh
// (arcade/parts/music/scores/crumblecomet.ts). Each block of a rally is the
// next note up of the chord that is sounding.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/crumblecomet.ts"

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
  /** How much of the wall is gone, and how near the comet is to falling. */
  feel(gone: number, danger: number): void {
    this.band.set({ intensity: 0.25 + gone * 0.65, progress: gone, danger })
  }
  crumble(chain: number, pan: number, big: boolean): void {
    this.band.sound("crumble", { degree: Math.min(12, chain - 1), weight: big ? 0.95 : 0.65, pan })
  }
  crack(pan: number): void {
    this.band.sound("crack", { weight: 0.6, pan })
  }
  /** `at`: where on the hat, -1 to 1. The middle is the lowest. */
  hat(at: number): void {
    this.band.sound("hat", { degree: Math.round(Math.abs(at) * 3), weight: 0.7, pan: at * 0.3 })
  }
  throw(): void {
    this.band.sound("throw", { degree: 1, weight: 0.8 })
  }
  wall(pan: number): void {
    this.band.sound("wall", { weight: 0.3, pan })
  }
  ting(pan: number): void {
    this.band.sound("ting", { degree: 3, weight: 0.4, pan })
  }
  slide(pan: number): void {
    this.band.sound("slide", { degree: 2, weight: 0.6, pan })
  }
  loose(of: number, pan: number): void {
    this.band.sound("loose", { degree: 3 + of, weight: 0.6, pan })
  }
  bite(): void {
    this.band.sound("bite", { weight: 0.8 })
  }
  puff(): void {
    this.band.sound("puff", { degree: 4, weight: 0.6 })
  }
  taste(): void {
    this.band.sound("taste", { degree: 2, weight: 0.8 })
  }
  fell(twin: boolean): void {
    this.band.sound("fell", { degree: twin ? 2 : 0, weight: twin ? 0.3 : 0.6 })
  }
  /** She has seen something she would like. */
  wish(): void {
    this.band.sound("ting", { degree: 2, weight: 0.6 })
  }
  met(pan: number): void {
    this.band.sound("taste", { degree: 4, weight: 0.9, pan })
  }
  /** A sprinkle or a piece goes by: a small sigh, lower and softer than a drop. */
  missed(pan: number): void {
    this.band.sound("fell", { degree: 1, weight: 0.18, pan })
  }
  /** Thrown up again, one after the other, each a note higher. */
  toss(of: number): void {
    this.band.sound("throw", { degree: 1 + of, weight: 0.8 })
  }
  wing(): void {
    this.band.sound("wing", { weight: 0.6 })
  }
  press(): void {
    this.band.sound("tap", { degree: 2 })
  }
  step(): void {
    this.band.sound("step")
  }
  /** Each flourish leads back to the play by itself. */
  win(): void {
    this.band.cue("win")
    this.at = "play"
  }
  cold(): void {
    this.band.cue("lost")
    this.at = "play"
  }
  gift(): void {
    this.band.cue("gift")
  }
}
