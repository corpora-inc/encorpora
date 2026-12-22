// What the game says to its score (parts/music/scores/flipfinch.ts). Every act of the hand is a
// sound in the score's own key; how play stands moves the music.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import type { RivalId } from "../core/rivals.ts"
import { RIVALS } from "../core/rivals.ts"
import type { SCORE } from "../../../../parts/music/scores/flipfinch.ts"
import { SCORE as score } from "../../../../parts/music/scores/flipfinch.ts"

export type Scene = "title" | "play" | "shelf" | "asking" | "after"
export type Band = Pick<Music<keyof typeof SCORE.states & string, keyof typeof SCORE.cues & string, keyof typeof SCORE.sounds & string>, "start" | "to" | "set" | "cue" | "sound">

export class Sound {
  private readonly band: Band
  private scene: Scene = "title"
  /** Theirs are ahead: the garden has turned to its fifth. */
  private behind = false
  private wins = 0
  constructor(band: Band) {
    this.band = band
    band.start("title")
  }
  static of(arcade: Arcade): Sound {
    return new Sound(Music.of(arcade, score))
  }

  to(scene: Scene): void {
    if (scene === this.scene) return
    this.scene = scene
    this.behind = false
    this.band.to(scene)
  }
  /** A problem is open; what comes back goes on from where the game stood. */
  ask(): () => void {
    const stood = this.scene
    this.to("asking")
    return () => {
      if (this.scene === "asking") this.to(stood)
    }
  }
  /** `full`: how much of the lattice has a bird on it. `lead`: the child's share more than theirs, -1 to 1. */
  going(full: number, lead: number): void {
    this.band.set({ intensity: 0.2 + 0.7 * full, progress: full })
    if (this.scene !== "play") return
    // Not back and forth on every bird: it turns well behind, and comes home when level.
    const behind = this.behind ? lead < 0 : lead < -0.2 && full > 0.3
    if (behind === this.behind) return
    this.behind = behind
    this.band.to(behind ? "behind" : "play")
  }

  /** A bird lands `row` rows up. */
  land(row: number, mine: boolean, pan: number): void {
    this.band.sound(mine ? "land" : "their-land", { degree: row, weight: 0.7, pan: pan * 0.5 })
  }
  /** The n-th to turn: the line climbs, so a child hears how many. */
  turn(n: number, mine: boolean, pan: number): void {
    this.band.sound(mine ? "turn" : "their-turn", { degree: n, weight: 0.5 + Math.min(0.5, n * 0.07), pan: pan * 0.5 })
  }
  aim(row: number): void {
    this.band.sound("aim", { degree: row })
  }
  no(): void {
    this.band.sound("no")
  }
  /** Each bird has a note of its own. */
  speak(who: RivalId): void {
    this.band.sound("speak", { degree: RIVALS.length - 1 - RIVALS.findIndex((r) => r.id === who) })
  }
  hint(): void {
    this.band.sound("hint")
  }
  undo(): void {
    this.band.sound("undo")
  }
  skip(): void {
    this.band.sound("skip")
  }
  press(): void {
    this.band.sound("click")
  }
  ended(how: "won" | "lost" | "draw"): void {
    this.scene = "after"
    this.behind = false
    this.band.cue(how === "won" ? (this.wins++ % 2 === 0 ? "win" : "win2") : how === "lost" ? "lose" : "shared")
  }
  gift(): void {
    this.band.cue("gift")
  }
  soft(): void {
    this.band.cue("soft")
  }
}
