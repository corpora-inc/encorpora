// Low Water, the game's score (`parts/music/scores/tidepool.ts`, in its ten
// places: `places.ts`), fitted to play. The game reports what it is like and what the hand does (`score.ts`);
// this says it in the score's own names.

import type { Arcade } from "../../../kit/src/index.ts"
import { Music } from "../../../parts/music/index.ts"
import type { Score, ScoreAction, ScoreNow } from "./game/score.ts"
import type { Sound } from "./game/sound.ts"
import type { Look } from "./core/levels.ts"
import { SCORE } from "./places.ts"

type StateName = keyof typeof SCORE.states
type CueName = keyof typeof SCORE.cues
type SoundName = keyof typeof SCORE.sounds

/** What this needs of the engine; `Music` is one. */
export type Band = {
  to(state: StateName): unknown
  set(levels: { readonly intensity: number; readonly progress: number }): void
  /** Which place the music is in, from the next bar. */
  choose(slot: "place", look: Look): void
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
  private look: Look | null = null
  /** This move has had its flourish. */
  private flourished = false

  constructor(band: Band) {
    this.band = band
  }

  state(now: ScoreNow): void {
    // About forty tiles is a full score; the swell brings some of it in sooner.
    this.band.set({ intensity: Math.min(1, now.full * 1.4 + now.swell * 0.05), progress: now.progress })
    if (now.look !== this.look) {
      this.look = now.look
      this.band.choose("place", now.look)
    }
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

  action({ kind, weight, n, high }: ScoreAction): void {
    const { band } = this
    switch (kind) {
      case "pickup":
        band.sound("lift", { degree: n % 5, weight: 0.4 })
        return
      case "place":
        this.flourished = false
        band.sound("place", { degree: high, weight: Math.min(1, 0.35 + n / 9) })
        return
      case "tile":
        band.sound("tile", { degree: high, weight: 0.6 })
        return
      case "splash":
        band.sound("wash", { weight: Math.min(1, n / 3) })
        if (n >= 2) this.flourish()
        return
      case "swell":
        if (n >= 3) this.flourish()
        return
      case "freed":
        band.sound("freed", { degree: n % 6, weight: 0.8 })
        return
      case "back":
      case "undo":
      case "miss":
        band.sound("back", { weight })
        return
      case "hint":
        band.sound("hint", { weight: 0.6 })
        return
      case "pearl":
        band.sound("hint", { degree: 2, weight: 0.7 })
        return
      case "bloom":
        band.sound("hint", { degree: 1, weight: 0.8 })
        return
      case "shell":
        band.sound("tile", { degree: 3 + n * 2, weight: 0.9 })
        return
      case "tap":
        band.sound("tap", { weight: 0.6 })
        return
      case "aim":
        band.sound("tap", { degree: 1, weight: 0.2 })
        return
      case "win":
        this.lead("win", "win")
        return
      case "stuck":
        this.lead("over", "ebb")
        return
      case "gift":
      case "goal":
      case "treasure":
        band.cue("gift")
        return
      case "tide":
        band.cue("tide")
        return
      case "crack":
      case "kelp":
      case "puff":
      case "deal":
        band.sound(kind, { weight })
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
