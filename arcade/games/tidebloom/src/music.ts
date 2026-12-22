// Low Water, the game's score (`parts/music/scores/tidepool.ts`), fitted to
// play. The game reports what it is like and what the hand does (`score.ts`);
// this says it in the score's own names. What the score has no name for
// answers `false`, and `sound.ts` plays it.

import type { Arcade } from "../../../kit/src/index.ts"
import { Music } from "../../../parts/music/index.ts"
import { SCORE } from "../../../parts/music/scores/tidepool.ts"
import type { Score, ScoreAction, ScoreNow } from "./game/score.ts"
import type { Sound } from "./game/sound.ts"

type StateName = keyof typeof SCORE.states
type CueName = keyof typeof SCORE.cues
type SoundName = keyof typeof SCORE.sounds

/** What this needs of the engine; `Music` is one. */
export type Band = {
  to(state: StateName): unknown
  set(levels: { readonly intensity: number; readonly progress: number }): void
  cue(name: CueName): void
  sound(name: SoundName, how?: { readonly degree?: number; readonly weight?: number }): void
}

/** The pool is tight from here, and has room again below there: not the same line twice, so the key does not flicker. */
const TIGHT = 0.6
const ROOM = 0.45

export class LowWater implements Score {
  private readonly band: Band
  private at: StateName = "title"
  private before: ScoreNow["state"] = "title"
  /** This move has had its flourish. */
  private flourished = false

  constructor(band: Band) {
    this.band = band
  }

  state(now: ScoreNow): void {
    // About forty tiles is a full score; the swell brings some of it in sooner.
    this.band.set({ intensity: Math.min(1, now.full * 1.4 + now.swell * 0.05), progress: now.progress })
    const next = this.place(now)
    this.before = now.state
    if (next === null || next === this.at) return
    this.at = next
    this.band.to(next)
  }

  /** The state this is, or null to let the music go where its cue is taking it. */
  private place(now: ScoreNow): StateName | null {
    switch (now.state) {
      case "title":
        return "title"
      case "menu":
        return "cove"
      case "problem":
        return "problem"
      case "calm":
      case "swell":
      case "tide":
        return now.full >= TIGHT || (this.at === "rising" && now.full > ROOM) ? "rising" : "play"
      case "win":
      case "stuck":
        // The card after a problem: back out of the hush.
        return this.before === "problem" ? "cove" : null
      case "end":
        return null
    }
  }

  action({ kind, weight, n, high }: ScoreAction): boolean {
    const { band } = this
    switch (kind) {
      case "pickup":
        band.sound("lift", { degree: n % 5, weight: 0.4 })
        return true
      case "place":
        this.flourished = false
        band.sound("place", { degree: high, weight: Math.min(1, 0.35 + n / 9) })
        return true
      case "tile":
        band.sound("tile", { degree: high, weight: 0.6 })
        return true
      case "splash":
        band.sound("wash", { weight: Math.min(1, n / 3) })
        if (n >= 2) this.flourish()
        return true
      case "swell":
        if (n >= 3) this.flourish()
        return true
      case "freed":
        band.sound("freed", { degree: n % 6, weight: 0.8 })
        return true
      case "back":
      case "undo":
      case "miss":
        band.sound("back", { weight })
        return true
      case "hint":
        band.sound("hint", { weight: 0.6 })
        return true
      case "pearl":
        band.sound("hint", { degree: 2, weight: 0.7 })
        return true
      case "bloom":
        band.sound("hint", { degree: 1, weight: 0.8 })
        return true
      case "shell":
        band.sound("tile", { degree: 3 + n * 2, weight: 0.9 })
        return true
      case "tap":
        band.sound("tap", { weight: 0.6 })
        return true
      case "aim":
        band.sound("tap", { degree: 1, weight: 0.2 })
        return true
      case "win":
        this.lead("win", "win")
        return true
      case "stuck":
        this.lead("over", "ebb")
        return true
      case "gift":
      case "goal":
      case "treasure":
        band.cue("gift")
        return true
      // The conch, the crack, the cut, the puff and the wash of a new hand are the game's own.
      case "tide":
      case "crack":
      case "kelp":
      case "puff":
      case "deal":
        return false
    }
  }

  /** One flourish a move, however much it did. */
  private flourish(): void {
    if (this.flourished) return
    this.flourished = true
    this.band.cue("clear")
  }

  /** A cue that takes the music somewhere: whatever play asks for next is a change from there. */
  private lead(cue: CueName, to: StateName): void {
    this.band.cue(cue)
    this.at = to
  }
}

export function attachMusic(arcade: Arcade, sound: Sound): void {
  const music = Music.of(arcade, SCORE)
  sound.score = new LowWater(music)
  music.start("title")
}
