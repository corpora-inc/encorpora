// What the game sounds like: one score, Counted Water
// (arcade/parts/music/scores/pixelpond.ts). This file says to it what the
// hand did.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Vary } from "../../../../parts/audio/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/pixelpond.ts"
import type { PondId } from "../core/ponds.ts"

type State = "title" | "play" | "problem" | "shelf"
/** The play of each pond, in the score. */
const PLAY = { reed: "play", plum: "plum", ice: "ice", lantern: "lantern", deep: "deep", dawn: "dawn" } as const satisfies Record<PondId, keyof typeof SCORE.states>

export class Sound {
  private readonly band: Music<keyof typeof SCORE.states & string, keyof typeof SCORE.cues & string, keyof typeof SCORE.sounds & string>
  private at: State | null = null
  private pond: PondId = "reed"
  private readonly forms = { line: new Vary(), slip: new Vary(), low: new Vary() }
  constructor(arcade: Arcade) {
    this.band = Music.of(arcade, SCORE)
  }
  to(state: State): void {
    if (state === this.at) return
    const name = state === "play" ? PLAY[this.pond] : state
    if (this.at === null) this.band.start(name)
    else this.band.to(name)
    this.at = state
  }
  /** Each pond has its own players. */
  place(pond: PondId): void {
    if (pond !== this.pond && this.at === "play") this.at = "shelf"
    this.pond = pond
    this.band.choose("pond", pond)
  }
  /** One has dozed off. */
  doze(): void {
    this.band.sound("doze", { degree: 0, weight: 0.5 })
  }
  /** A sleeper stirs: 0 to 1, how near it is. */
  stir(near: number): void {
    this.band.sound("stir", { degree: Math.round(near * 3), weight: 0.4 })
  }
  /** A firefly is awake again. */
  wake(): void {
    this.band.sound("wake", { degree: 0, weight: 0.6 })
  }
  /** How much of the picture is there, and how lively the hand is, 0 to 1; and how many fireflies are asleep. */
  feel(share: number, busy: number, asleep: number): void {
    this.band.set({ danger: asleep / 2, progress: share, intensity: 0.2 + 0.35 * share + 0.4 * busy })
  }
  /** The n-th pad of its run: the bowls climb as the run grows. */
  pad(n: number, pan: number): void {
    this.band.sound("pad", { degree: Math.min(9, n - 1), weight: 0.7, pan })
  }
  line(n: number): void {
    this.band.sound((["line", "line2", "line3"] as const)[this.forms.line.of(3)] ?? "line", { degree: n % 4, weight: 0.6 })
  }
  slip(pan: number): void {
    // Three gulps on five notes, and never the same gulp twice running.
    this.band.sound((["slip", "slip2", "slip3"] as const)[this.forms.slip.of(3)] ?? "slip", { degree: this.forms.low.of(5) - 1, weight: 0.4, pan })
  }
  pebble(pan: number): void {
    this.band.sound("pebble", { weight: 0.5, pan })
  }
  lift(pan: number): void {
    this.band.sound("lift", { degree: 3, weight: 0.4, pan })
  }
  none(): void {
    this.band.sound("none", { weight: 0.3 })
  }
  hint(): void {
    this.band.sound("hint", { weight: 0.5 })
  }
  press(): void {
    this.band.sound("tap", { degree: 4, weight: 0.5 })
  }
  step(n = 2): void {
    this.band.sound("step", { degree: n % 7, weight: 0.3 })
  }
  /** A firefly on the card. */
  tick(n: number): void {
    this.band.sound("tick", { degree: n * 2, weight: 0.6 })
  }
  /** One of a gathering leaps: each has its own note. */
  friend(i: number): void {
    this.band.sound("tick", { degree: (i * 2) % 7, weight: 0.5 })
  }
  win(): void {
    this.band.cue("win")
    // The flourish ends in the first pond's play; the card's own `to` leads back to this one's.
    this.at = "shelf"
  }
  gift(): void {
    this.band.cue("gift")
  }
  soft(): void {
    this.band.cue("soft")
  }
}
