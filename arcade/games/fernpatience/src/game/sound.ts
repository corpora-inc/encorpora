// What the game says to its score. The music is `Four Small Dances`
// (arcade/parts/music/scores/fernpatience.ts), played by the arcade's engine:
// a slow minuet where each suit has a key, an instrument and a dance of its
// own. The kit owns the audio, so it is held while paused, while sound is off
// and after time is up. Here play is put in the score's words: where it stands
// (`score.ts`), how much is home, and what the hand just did. A card home
// sounds its rank in its suit's voice; more cards laid down sound lower.

import type { Music } from "../../../../parts/music/index.ts"
import { HOMES, type SCORE, SUITS } from "../../../../parts/music/scores/fernpatience.ts"
import type { PlayState, Scene } from "./score.ts"

type State = keyof typeof SCORE.states & string
type Cue = keyof typeof SCORE.cues & string
type Effect = keyof typeof SCORE.sounds & string
/** The part of the engine the game uses; the tests listen in its place. */
export type Band = Pick<Music<State, Cue, Effect>, "to" | "set" | "cue" | "sound" | "stop" | "beat">

/** Seconds a move goes on being felt in how full the music is. */
const FELT = 12
/** A dance is given this long to begin before its end is looked for. */
const BEGINS = 2.5

export class Sound {
  private readonly band: Band
  private at: PlayState | null = null
  /** Where the last flourish leads by itself: asking for it again would cut it short. */
  private led: PlayState | null = null
  /** Seconds a suit's own dance has gone on, or null; and what play asked for meanwhile. */
  private dance: number | null = null
  private owed: State | null = null
  private clock = 0
  private look = 0
  private readonly felt: number[] = []
  private readonly turns = new Map<string, number>()

  constructor(band: Band) {
    this.band = band
  }

  // ─── Where play stands ─────────────────────────────────────────────────────

  /** Called as often as you like: only a change is heard. */
  scene({ state, home }: Scene): void {
    if (this.at === "end") return
    this.band.set({ progress: home })
    if (state === this.at) return
    const before = this.at
    this.at = state
    if (state === "end") {
      this.band.stop()
      return
    }
    const led = this.led
    this.led = null
    if (led === state) return
    // The finale's own flourish leads to its dance; come back to the card later, and it is quiet.
    if (state === "won") {
      if (before === "problem") this.go("rest")
      return
    }
    this.go(state)
  }

  private go(state: State): void {
    // A suit is having its dance: ordinary play waits for the end of it.
    if (this.dance !== null && (state === "deal" || state === "run" || state === "nearly")) {
      this.owed = state
      return
    }
    this.dance = null
    this.owed = null
    this.band.to(state)
  }

  /** Time passes, only while play does. */
  update(dt: number): void {
    this.clock += dt
    this.look += dt
    if (this.look < 0.25) return
    this.look = 0
    while (this.felt.length > 0 && this.clock - (this.felt[0] as number) > FELT) this.felt.shift()
    this.band.set({ intensity: Math.min(1, 0.25 + 0.15 * this.felt.length) })
    if (this.dance === null) return
    this.dance += 0.25
    if (this.dance < BEGINS || (SUITS as readonly string[]).includes(this.band.beat()?.state ?? "")) return
    this.dance = null
    // The dance goes on to the deal by itself.
    if (this.owed && this.owed !== "deal") this.band.to(this.owed)
    this.owed = null
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  /** One of `n` degrees, each in its turn: never the same twice running. */
  private turn(what: string, n: number): number {
    const next = ((this.turns.get(what) ?? -1) + 1) % n
    this.turns.set(what, next)
    return next
  }

  lift(cards: number): void {
    this.band.sound("lift", { degree: this.turn("lift", 3), weight: Math.min(1, cards / 13) })
  }

  /** Cards laid on a column: lower and heavier for more of them. */
  lay(cards: number): void {
    const weight = Math.min(1, cards / 13)
    this.felt.push(this.clock)
    this.band.sound("lay", { degree: Math.round(4 - 4 * weight) - this.turn("lay", 2), weight: 0.3 + 0.7 * weight })
  }

  turnStock(cards: number): void {
    this.band.sound("draw", { degree: this.turn("draw", 3), weight: Math.min(1, 0.3 + cards / 10) })
  }
  around(): void {
    this.band.sound("around", { degree: this.turn("around", 3) })
  }
  turnUp(): void {
    this.band.sound("turn", { degree: this.turn("turn", 4) })
  }

  /** A card home: its suit's voice, its rank's note. */
  home(suit: number, rank: number): void {
    this.felt.push(this.clock)
    this.band.sound(HOMES[suit % 4] as (typeof HOMES)[number], { degree: rank, weight: 0.4 + rank / 24 })
  }

  /** A whole suit, or a whole run, is home: its own dance. While the last cards fly there are four at once, and none. */
  suit(suit: number): void {
    if (this.at === "flying") return
    this.dance = 0
    // The dance leads on to the deal by itself: a run goes on after it only if it is asked for.
    this.owed = this.at === "run" || this.at === "nearly" ? this.at : null
    this.band.cue(SUITS[suit % 4] as (typeof SUITS)[number])
  }

  no(): void {
    this.band.sound("no", { degree: this.turn("no", 3) })
  }
  back(): void {
    this.band.sound("back", { degree: this.turn("back", 3) })
  }
  undo(): void {
    this.band.sound("undo", { degree: this.turn("undo", 4) })
  }
  hint(): void {
    this.band.sound("hint", { degree: this.turn("hint", 3) })
  }
  squeak(): void {
    this.band.sound("tickle", { degree: this.turn("tickle", 5) })
  }

  stuck(): void {
    this.lead("stuck", "stuck")
  }
  /** The flourish: rises, opens, and goes on to the feast. */
  win(): void {
    this.lead("win", "won")
  }
  private lead(cue: Cue, to: PlayState): void {
    this.dance = null
    this.owed = null
    if (this.at !== to) this.led = to
    this.band.cue(cue)
  }

  whirl(at: number): void {
    this.band.sound("whirl", { degree: (at * 5) % 13, weight: 0.2 })
  }
  good(): void {
    this.band.cue("good")
  }
  soft(): void {
    this.band.cue("soft")
  }
  dig(): void {
    this.band.sound("dig", { degree: this.turn("dig", 3), weight: 0.8 })
  }
  click(): void {
    this.band.sound("click", { degree: this.turn("click", 3) })
  }
  page(): void {
    this.band.sound("page", { degree: this.turn("page", 3) })
  }

  /** Someone comes to see Burr: a small call, a flute for the winged. */
  guest(id: number, flies: boolean): void {
    this.band.sound(flies ? "bird" : "guest", { degree: id % 5 })
  }

  /** Burr rolls over the cards: each one caught ticks, higher and higher. */
  caught(n: number): void {
    if (n === 0) this.band.cue("roll")
    this.band.sound("caught", { degree: Math.floor(n / 4), weight: Math.min(1, 0.3 + n / 80) })
  }
}
