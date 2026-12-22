// What the game sounds like: one score, Round the Rafters (src/music.ts).
// This file says what each hand and wing did.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import type { Power } from "../core/rules.ts"
import { SCORE } from "../music.ts"

type State = "title" | "play" | "close" | "shelf" | "problem"
type Names<K extends "states" | "cues" | "sounds"> = keyof (typeof SCORE)[K] & string

export class Sound {
  private readonly band: Music<Names<"states">, Names<"cues">, Names<"sounds">>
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
  /** A pipe for each at the table; the fewest cards anyone holds. */
  feel(players: number, fewest: number): void {
    this.band.set({ intensity: 0.15 + (players - 1) * 0.2 + Math.max(0, 5 - fewest) * 0.05, danger: fewest <= 1 ? 0.7 : 0, progress: Math.max(0, Math.min(1, (6 - fewest) / 6)) })
  }
  lift(): void {
    this.band.sound("lift", { weight: 0.5 })
  }
  /** The child's card: a string, higher for a higher number. An owl's: a beam of the roof, in the same ladder. */
  lay(rank: number, mine: boolean, pan: number): void {
    this.band.sound(mine ? "lay" : "owls", { degree: rank - 1, weight: mine ? 0.75 : 0.55, pan })
  }
  take(mine: boolean, pan: number): void {
    this.band.sound("take", { degree: mine ? 1 : 0, weight: mine ? 0.7 : 0.45, pan })
  }
  owl(): void {
    this.band.cue("owl")
  }
  named(suit: number): void {
    this.band.sound("named", { degree: suit, weight: 0.7 })
  }
  power(p: Exclude<Power, "gift">): void {
    this.band.sound(p, { weight: 0.7 })
  }
  last(): void {
    this.band.sound("last", { weight: 0.6 })
  }
  deal(): void {
    this.band.sound("deal", { weight: 0.5 })
  }
  shuffle(): void {
    this.band.sound("shuffle", { weight: 0.6 })
  }
  no(): void {
    this.band.sound("no", { weight: 0.4 })
  }
  hint(): void {
    this.band.sound("hint", { weight: 0.5 })
  }
  tickle(owl: number): void {
    this.band.sound("tickle", { degree: 5 - (owl % 6), weight: 0.6 })
  }
  press(): void {
    this.band.sound("tap", { degree: 1 })
  }
  step(): void {
    this.band.sound("step")
  }
  /** Each leads to the shelf's music by itself, under the card. */
  over(won: boolean): void {
    this.band.cue(won ? "win" : "lost")
    this.at = "shelf"
  }
  gift(): void {
    this.band.cue("gift")
  }
  soft(): void {
    this.band.cue("soft")
  }
}
