// What the game sounds like: one score, Swans' Ladder
// (arcade/parts/music/scores/jellygust.ts). This file says what happened.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/jellygust.ts"

type State = "title" | "play" | "problem" | "shelf"
/** One step of the bar, in seconds: what every link of a chain falls on. */
export const STEP_S = 60 / SCORE.bpm / (SCORE.meter.groups[0] as number)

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
  /** `done`: how much of the garden is finished; `gust`: how near the next one is, 0 to 1. */
  feel(done: number, gust: number): void {
    this.band.set({ intensity: 0.2 + done * 0.6, progress: done, danger: gust })
  }
  /** The first moment on the music's grid that is `after` seconds from now or later. With no music, every step from now. */
  inTime(after: number): number {
    const now = this.band.beat()
    if (!now) return Math.ceil(after / STEP_S - 0.001) * STEP_S
    const into = now.phase * (SCORE.meter.groups[now.beat] ?? 2)
    return (Math.ceil(into + after / STEP_S - 0.001) - into) * STEP_S
  }
  /** The n-th link of a chain: the ladder, a rung at a time. */
  link(n: number, size: number, pan: number): void {
    this.band.sound("link", { degree: Math.min(n - 1, 13), weight: Math.min(1, 0.45 + size * 0.07), pan })
  }
  /** Up the board is up the chord. */
  swap(up: number, pan: number): void {
    this.band.sound("swap", { degree: up, weight: 0.6, pan })
  }
  back(up: number): void {
    this.band.sound("back", { degree: up, weight: 0.4 })
  }
  pick(up: number, pan: number): void {
    this.band.sound("pick", { degree: up, weight: 0.45, pan })
  }
  settle(weight: number): void {
    this.band.sound("settle", { weight })
  }
  power(size: number): void {
    this.band.sound("power", { degree: size, weight: 0.7 })
  }
  burst(): void {
    this.band.sound("burst", { weight: 0.7 })
  }
  gust(): void {
    this.band.sound("gust", { weight: 0.8 })
  }
  mist(): void {
    this.band.sound("mist", { weight: 0.5 })
  }
  kite(): void {
    this.band.sound("kite", { weight: 0.8 })
  }
  wake(k: number): void {
    this.band.sound("wake", { degree: k, weight: 0.7 })
  }
  stir(): void {
    this.band.sound("stir")
  }
  shuffle(): void {
    this.band.sound("shuffle", { weight: 0.6 })
  }
  press(): void {
    this.band.sound("tap", { degree: 2 })
  }
  step(): void {
    this.band.sound("step")
  }
  /** Each leads back to the play by itself. */
  over(won: boolean): void {
    this.band.cue(won ? "win" : "lost")
    this.at = "play"
  }
  gift(): void {
    this.band.cue("gift")
  }
}
