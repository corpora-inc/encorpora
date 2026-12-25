// What the game sounds like: one score, Round the Rafters
// (arcade/parts/music/scores/eightowl.ts).
// This file says what each hand and wing did.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import type { Power } from "../core/rules.ts"
import { SCORE } from "../../../../parts/music/scores/eightowl.ts"

type State = "title" | "play" | "close" | "shelf" | "problem"
type Names<K extends "states" | "cues" | "sounds"> = keyof (typeof SCORE)[K] & string

/** What the score is told: a pipe for each at the table, and by that alone; how few cards anyone holds, apart from it. */
export const feelOf = (players: number, fewest: number) => ({ intensity: players <= 2 ? 0.3 : players === 3 ? 0.5 : 0.75, danger: fewest <= 1 ? 0.7 : 0, progress: Math.max(0, Math.min(1, (6 - fewest) / 6)) })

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
  feel(players: number, fewest: number): void {
    this.band.set(feelOf(players, fewest))
  }
  lift(): void {
    this.band.sound("lift", { weight: 0.5 })
  }
  /** The child's card: a harp's string, higher for a higher number. An owl's: a beam of the roof, in the same ladder. */
  lay(rank: number, mine: boolean, pan: number): void {
    this.band.sound(mine ? "lay" : "owls", { degree: rank - 1, weight: mine ? 0.75 : 0.55, pan })
  }
  /** A card comes to rest on the pile. */
  land(mine: boolean): void {
    this.band.sound("land", { weight: mine ? 0.8 : 0.55 })
  }
  ball(): void {
    this.band.sound("ball", { weight: 0.7 })
  }
  /** An owl holds back: a breath, and nothing after it. */
  waits(pan: number): void {
    this.band.sound("waits", { weight: 0.55, pan })
  }
  /** A card tapped early goes back into the hand. */
  back(): void {
    this.band.sound("back", { weight: 0.5 })
  }
  /** A wish come true. */
  granted(): void {
    this.band.cue("wish")
  }
  /** More of the same number under it. */
  mates(rank: number, mine: boolean): void {
    this.band.sound("mates", { degree: rank - 1, weight: mine ? 0.7 : 0.45 })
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
  /** A keepsake touched: its owl's own note, and one for each thing it gave. */
  keepsake(owl: number, k: number): void {
    this.band.sound("tickle", { degree: (owl + k * 2) % 7, weight: 0.6 })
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
