// What the game says to its score. The music is `Paper Road`
// (arcade/parts/music/scores/foldfox.ts), played by the arcade's engine: the
// kit owns the audio, so it is held while paused, while sound is off and after
// time is up. Here play is put in the score's words: which state it is in, how
// quick and how close it is, and what the hand just did. No sound is made here.

import type { Music } from "../../../../parts/music/index.ts"
import type { SCORE } from "../../../../parts/music/scores/foldfox.ts"
import type { Obstacle } from "../sim/physics.ts"
import type { Form } from "../sim/track.ts"

type Names<T> = T extends { readonly states: infer S; readonly cues: infer C; readonly sounds: infer E } ? { state: keyof S & string; cue: keyof C & string; sound: keyof E & string } : never
type Said = Names<typeof SCORE>

/** The part of the engine the game uses; the tests listen in its place. */
export type Band = Pick<Music<Said["state"], Said["cue"], Said["sound"]>, "to" | "set" | "cue" | "sound">

/** Where play is. */
export type PlayState = "title" | "lesson" | "fold" | "run" | "flight" | "boat" | "hopper" | "loss" | "choice" | "countdown" | "results" | "shelf"

/** Each land's music, by index: the later lands share with the ones they are most like. */
const LAND_STATES = ["meadow", "lantern", "sea", "snow", "snow", "meadow", "sea", "lantern"] as const satisfies readonly Said["state"][]

/** The scale step of the nth star in a row: up two octaves, then back and forth over the top one. */
export function starStep(streak: number): number {
  const n = Math.max(0, streak - 1)
  if (n < 12) return n
  const around = (n - 11) % 10
  return around <= 5 ? 11 - around : around + 1
}

export class Sound {
  private readonly band: Band
  private readonly over: () => boolean
  private land = 0
  private at: Said["state"] | null = null
  private readonly turns = new Map<Said["sound"], number>()

  /** `over`: time is up, and nothing may start the music again. */
  constructor(band: Band, over: () => boolean) {
    this.band = band
    this.over = over
  }

  // ─── The state of play ─────────────────────────────────────────────────────

  /** Called as often as you like: only a change is heard. */
  report(state: PlayState): void {
    if (this.over()) return
    const next = this.stateOf(state)
    // A crash leads to the quiet of the choice by itself: asking for it would cut the fall short.
    if (next === this.at || (this.at === "loss" && next === "problem")) return
    this.at = next
    if (next !== "loss") this.band.to(next)
  }

  private stateOf(state: PlayState): Said["state"] {
    switch (state) {
      case "run":
        return LAND_STATES[this.land] ?? "meadow"
      case "lesson":
        return "fold"
      case "choice":
      case "countdown":
        return "problem"
      default:
        return state
    }
  }

  /** How it is going, each 0 to 1: how fast, how close the next thing is, how far into the land. */
  going(intensity: number, danger: number, progress: number): void {
    this.band.set({ intensity, danger, progress })
  }

  setLand(land: number): void {
    this.land = land
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  /** One of `n` degrees: never the same twice running. */
  private turn(sound: Said["sound"], n: number): number {
    const last = this.turns.get(sound) ?? -1
    const next = last < 0 ? Math.floor(Math.random() * n) : (last + 1 + Math.floor(Math.random() * (n - 1))) % n
    this.turns.set(sound, next)
    return next
  }

  /** Higher off a roof, and higher still from the hopper's spring. */
  jump(lift = 0): void {
    this.band.sound("jump", { degree: this.turn("jump", 4) + Math.round(lift * 4) })
  }
  landed(hard: boolean): void {
    this.band.sound("land", { weight: hard ? 1 : 0.4 })
  }
  slide(): void {
    this.band.sound("slide")
  }
  /** Heard on the side it goes to, higher to the right. */
  lane(dir: -1 | 1): void {
    this.band.sound("lane", { degree: dir < 0 ? 0 : 2, pan: dir * 0.4 })
  }
  /** Up the scale as stars come one after another, turning at the top; each tenth rings. */
  star(streak: number): void {
    const degree = starStep(streak)
    this.band.sound("star", { degree })
    if (streak > 0 && streak % 10 === 0) this.band.sound("ten", { degree })
  }
  smash(): void {
    this.band.sound("smash", { degree: this.turn("smash", 4) })
  }
  boing(): void {
    this.band.sound("boing", { degree: this.turn("boing", 4) })
  }
  near(): void {
    this.band.sound("near", { degree: this.turn("near", 4) })
  }
  bump(): void {
    this.band.sound("bump")
  }
  /** Not that way: a rustle, no scolding in it. */
  wobble(): void {
    this.band.sound("wobble")
  }
  crash(_what: Obstacle["kind"]): void {
    this.band.cue("crash")
    this.at = "loss"
  }

  // ─── Folding ───────────────────────────────────────────────────────────────

  sheet(): void {
    this.band.cue("sheet")
  }
  /** Each crease a step higher. */
  crease(step: number): void {
    this.band.sound("fold", { degree: step * 2 })
  }
  folded(form: Form): void {
    this.band.cue(form)
  }

  // ─── What was found, and what runs out ─────────────────────────────────────

  power(): void {
    this.band.cue("power")
  }
  /** Higher as it nears its end. */
  warn(left: number): void {
    this.band.sound("warn", { degree: Math.max(0, Math.round(4 - left * 2)) })
  }
  powerEnd(): void {
    this.band.sound("powerEnd", { degree: this.turn("powerEnd", 3) })
  }
  pal(): void {
    this.band.cue("pal")
  }
  guard(): void {
    this.band.cue("guard")
  }
  gate(): void {
    this.band.cue("gate")
  }
  mission(): void {
    this.band.cue("mission")
  }

  // ─── Between runs ──────────────────────────────────────────────────────────

  /** The best run yet: the tune comes home, and goes on into the card's own music. */
  best(): void {
    this.band.cue("win")
  }
  rank(): void {
    this.band.cue("rank")
  }
  unlock(): void {
    this.band.cue("unlock")
  }
  gift(): void {
    this.band.cue("gift")
  }
  gentle(): void {
    this.band.sound("gentle", { degree: this.turn("gentle", 3) })
  }
  click(): void {
    this.band.sound("tap")
  }
  /** Three, two, one: rising. */
  count(left: number): void {
    this.band.sound("count", { degree: 3 - left })
  }
  teach(up: boolean): void {
    this.band.sound(up ? "teachUp" : "teachDown")
  }
}
