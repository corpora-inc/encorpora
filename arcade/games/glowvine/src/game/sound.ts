// What play does that is heard. No sound is made here: each thing is told to
// the stage (`score.ts`), and the score (arcade/parts/music/scores/glowvine.ts)
// plays it in key and in time.
//
// The signature: each catch plays the next step of a tune, a sweet release
// leans up to a note that hangs, and the next catch answers it.

import { Stage, type StageListener } from "./score.ts"

/** The tune the catches climb through, in steps of the scale: up, a turn, up again. */
const TUNE = [0, 2, 4, 3, 5, 4, 6, 7, 5, 8, 7, 9, 10, 8, 11, 12]

/** The step of the tune catch number `chain` plays. */
export const stepOf = (chain: number): number => TUNE[(Math.max(1, chain) - 1) % TUNE.length] as number

export class Sound {
  readonly stage = new Stage()
  /** The last release, until the next catch answers it. */
  private ringing: 0 | 1 | 2 = 0

  /** `listener`: what plays it. `null`: nobody listens (the flight behind the title). */
  constructor(listener: StageListener | null) {
    this.stage.listener = listener
  }

  hop(): void {
    this.stage.action({ a: "hop" })
  }
  attach(chain: number): void {
    this.stage.action({ a: "catch", step: stepOf(chain), chain, answers: this.ringing })
    this.ringing = 0
  }
  release(quality: 0 | 1 | 2, run: number, chain: number): void {
    this.stage.action({ a: "release", quality, run, next: stepOf(chain + 1) })
    this.ringing = quality
  }
  berry(combo: number): void {
    this.stage.action({ a: "berry", combo })
  }
  drop(index: number): void {
    this.stage.action({ a: "drop", index })
  }
  bounce(strength: number): void {
    this.stage.action({ a: "bounce", weight: Math.max(0.3, Math.min(1, strength / 18)) })
  }
  /** The moment to let go for a moon drop is coming; it is here. */
  nearly(): void {
    this.stage.action({ a: "nearly" })
  }
  /** A moon drop wakes to the swing. */
  wake(): void {
    this.stage.action({ a: "wake" })
  }
  /** Touched while it sleeps. */
  doze(): void {
    this.stage.action({ a: "doze" })
  }
  now(): void {
    this.stage.action({ a: "now" })
  }
  /** A friend sings the next note of the tune. */
  friend(chain: number): void {
    this.stage.action({ a: "friend", step: stepOf(chain + 1) })
  }
  bump(): void {
    this.stage.action({ a: "bump" })
  }
  puff(): void {
    this.stage.action({ a: "puff" })
  }
  fling(): void {
    this.stage.action({ a: "fling" })
  }
  hoop(): void {
    this.stage.action({ a: "hoop" })
  }
  draft(): void {
    this.stage.action({ a: "draft" })
  }
  moonlight(): void {
    this.stage.action({ a: "moonlight" })
  }
  help(): void {
    this.stage.action({ a: "help" })
  }
  pop(why: "thorn" | "mist"): void {
    this.ringing = 0
    this.stage.action({ a: "pop", why })
  }
  respawn(): void {
    this.stage.action({ a: "back" })
  }
  checkpoint(): void {
    this.stage.action({ a: "pad" })
  }
  /** At the lantern: the steps the flight played. */
  arrive(steps: readonly number[]): void {
    this.stage.action({ a: "arrive", steps })
  }
  best(): void {
    this.stage.action({ a: "best" })
  }
  milestone(big: boolean): void {
    this.stage.action({ a: "milestone", big })
  }
  good(): void {
    this.stage.action({ a: "gift" })
  }
  soft(): void {
    this.stage.action({ a: "soft" })
  }
  click(): void {
    this.stage.action({ a: "tap" })
  }
}
