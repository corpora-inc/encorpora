// What the game sounds like: one score, Snail's Pace
// (arcade/parts/music/scores/puttpond.ts). This file says what each did.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/puttpond.ts"
import type { Happening } from "../core/sim.ts"

type State = "title" | "play" | "problem" | "shelf"

export class Sound {
  private readonly band: Music<keyof typeof SCORE.states & string, keyof typeof SCORE.cues & string, keyof typeof SCORE.sounds & string>
  private at: State | null = null
  private rung = 0
  constructor(arcade: Arcade) {
    this.band = Music.of(arcade, SCORE)
  }
  to(state: State): void {
    if (state === this.at) return
    if (this.at === null) this.band.start(state)
    else this.band.to(state)
    this.at = state
  }
  /** `fast`: how fast it rolls, 0 to 1. `along`: how much of the round is done. */
  feel(fast: number, along: number): void {
    this.band.set({ intensity: 0.22 + 0.5 * fast + 0.2 * along, progress: along, danger: 0 })
  }
  /** Pulled a notch further: higher the harder. */
  pull(notch: number): void {
    this.band.sound("pull", { degree: notch, weight: 0.4 })
  }
  putt(power: number): void {
    this.rung = 0
    this.band.sound("putt", { degree: 0, weight: 0.4 + power * 0.6 })
  }
  met(what: Happening, pan: number): void {
    const weight = 0.3 + 0.7 * what.hard
    switch (what.kind) {
      case "bank":
      case "stone":
      case "gate":
        this.band.sound("bank", { degree: this.rung++, weight, pan })
        break
      case "toadstool":
        this.band.sound("spring", { degree: this.rung++, weight: 0.8, pan })
        break
      case "sand":
        this.band.sound("sand", { weight, pan })
        break
      case "stream":
        this.band.sound("water", { degree: 1, weight, pan })
        break
      case "lily":
        this.band.sound("leaf", { weight: 0.6, pan })
        break
      case "hop":
        this.band.sound("frog", { weight: 0.9, pan })
        break
      case "land":
        this.band.sound("water", { degree: 3, weight: 0.6, pan })
        break
      case "over":
        this.band.sound("over", { weight: 0.5, pan })
        break
      case "lamp":
        this.band.sound("leaf", { degree: 3, weight: 0.9, pan })
        break
      case "small":
        this.band.sound("drop", { weight: 0.7 })
        break
      case "cup":
        this.band.sound("drop", { weight: 1 })
        break
      case "rest":
        break
    }
  }
  /** The flourish leads back to the play by itself. */
  round(): void {
    this.band.cue("win")
    this.at = "play"
  }
  gift(): void {
    this.band.cue("gift")
  }
  press(): void {
    this.band.sound("tap", { degree: 2 })
  }
  step(): void {
    this.band.sound("step")
  }
}
