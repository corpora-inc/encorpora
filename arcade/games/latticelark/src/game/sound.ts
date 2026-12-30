// What the game sounds like. The music and every sound of the hand are a
// score, First Light (arcade/parts/music/scores/latticelark.ts): a garden
// before sunrise, and solving lets the sun up. A number put in is a string,
// its pitch the number's, so filling a board plays a tune under the fingers.
// Finished groups are sung by the bird, each bird in five notes of its own out
// of the raga; the tune grows by a note for each. This file says to the score
// what has happened, and `score` (score.ts) tells anyone else who listens. The
// kit owns the AudioContext: suspended while paused, while sound is off, and
// after time is up.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Conductor } from "../../../../parts/music/conductor.ts"
import { Music } from "../../../../parts/music/index.ts"
import { BIRDS, garden, rung, SCORE } from "../../../../parts/music/scores/latticelark.ts"
import type { Note } from "../core/song.ts"
import { type Mood, ScoreSeam } from "./score.ts"

type States = keyof typeof SCORE.states & string
type Cues = keyof typeof SCORE.cues & string
type Sounds = keyof typeof SCORE.sounds & string
/** The score, playing: what this file asks of it. */
export type Band = Pick<Music<States, Cues, Sounds>, "to" | "set" | "cue" | "sound" | "stop" | "dispose" | "beat" | "desk">

/** For a garden put on over another: asked when its first bar could begin, on the audio clock, it says when it may. */
export type Entrance = (at: number) => number
/** Begins on a beat of the garden before it. */
class OnTheBeat extends Conductor {
  /** Asked once and let go: it holds the garden before, which would otherwise be kept as long as this one. */
  private entrance: Entrance | null
  constructor(score: typeof SCORE, enter: Entrance) {
    super(score, Math.floor(Math.random() * 2 ** 32))
    this.entrance = enter
  }
  override start(at: number, state: string): void {
    const { entrance } = this
    this.entrance = null
    super.start(entrance ? entrance(at) : at, state)
  }
}
/** Seconds a step lasts in a garden: four to a beat. */
const stepOf = (id: string): number => 15 / garden(id).bpm
/** Seconds to the next beat, given where the music is and how long a step lasts; the one after where it is nearly here. */
export function toBeat(where: { readonly beat: number; readonly phase: number }, step: number, groups: readonly number[] = SCORE.meter.groups): number {
  const long = (beat: number) => (groups[beat % groups.length] as number) * step
  const next = (1 - where.phase) * long(where.beat)
  return next >= 0.08 ? next : next + long(where.beat + 1)
}
/** A garden that has waited this long for its beat comes on without one: the sound was off, or the page held. */
const PATIENCE = 4

/** One step of the score, in seconds: the bird sings on the music's own grid. */
export const STEP = 0.25
/** Numbers put in over this many seconds say how much is going on. */
const LATELY = 30

/** `lands`: when it comes in, on the audio clock, once that is known. */
type Next = { readonly band: Band; readonly garden: string; waited: number; lands: number | null }

export class Sound {
  readonly score = new ScoreSeam()
  bird = "lark"
  private band: Band | null = null
  /** The garden put on, until it comes in on a beat of the one that plays. */
  private next: Next | null = null
  /** The garden that plays. */
  private playing = "morning"
  private readonly make: (garden: string, enter?: Entrance) => Band
  private garden = "morning"
  /** Notes the bird has still to sing: how long until each. */
  private song: { wait: number; readonly step: number }[] = []
  private puts: number[] = []
  private turn = 0

  constructor(make: (garden: string, enter?: Entrance) => Band) {
    this.make = make
    this.score.listen({ mood: (now) => this.go(now) })
  }
  static of(arcade: Arcade): Sound {
    return new Sound((id, enter) => {
      const score = garden(id)
      return Music.of(arcade, score, enter ? { conductor: new OnTheBeat(score, enter) } : {})
    })
  }

  private go(mood: Mood): void {
    if (mood === "end") {
      this.song = []
      this.next?.band.dispose()
      this.next = null
      this.band?.stop()
      return
    }
    // The egg's own two moods come with their flourish, and go on to the card by themselves.
    if (mood === "hatched" || mood === "asleep") return
    this.band?.to(mood)
    this.next?.band.to(mood)
  }
  /** The first frame is drawn: the garden begins. */
  begin(): void {
    if (this.band) return
    this.band = this.make(this.garden)
    this.playing = this.garden
    this.go(this.score.mood)
  }
  /** The garden put on: its own dawn, with a home note, a pace and a scale of its own. */
  wear(garden: string): void {
    if (garden === this.garden) return
    this.garden = garden
    if (!this.band || this.score.mood === "end") return
    // Another was on its way: it never comes.
    this.next?.band.dispose()
    this.next = null
    if (garden === this.playing) return
    const { band } = this
    if (!band.beat()) {
      band.dispose()
      this.band = this.make(garden)
      this.playing = garden
      this.go(this.score.mood)
      return
    }
    // It is made ready while the old one plays on, and comes in on one of its beats.
    const next: Next = {
      garden,
      waited: 0,
      lands: null,
      band: this.make(garden, (at) => {
        const where = band.beat()
        const now = band.desk()?.ctx.currentTime
        next.lands = where && now !== undefined ? now + toBeat(where, stepOf(this.playing) / ((SCORE.states as Readonly<Record<string, { readonly tempo?: number }>>)[where.state]?.tempo ?? 1)) : at
        return next.lands
      }),
    }
    this.next = next
    next.band.to(this.score.mood === "hatched" || this.score.mood === "asleep" ? "card" : this.score.mood)
  }
  /** By the audio clock, which stands still with the sound off, as the music does. */
  private landed(next: Next): boolean {
    const now = next.band.desk()?.ctx.currentTime
    return now !== undefined && next.lands !== null && now >= next.lands
  }
  /** The new garden is in: the old one is stopped, and let go, its sounds and its player with it. */
  private change(dt: number): void {
    const { next } = this
    if (!next) return
    next.waited += dt
    if (next.lands === null ? next.waited < PATIENCE : !this.landed(next)) return
    this.band?.dispose()
    this.band = next.band
    this.playing = next.garden
    this.next = null
  }

  /** Each frame: the bird's next note, and how the puzzle is going. `progress`: how full the board is, 0 to 1. */
  step(dt: number, progress: number): void {
    this.change(dt)
    for (const n of this.song) n.wait -= dt
    while (this.song[0] && this.song[0].wait <= 0) {
      const n = this.song.shift() as { step: number }
      this.band?.sound(this.voice, { degree: rung(this.voice, n.step), weight: 0.6 })
    }
    this.puts = this.puts.map((t) => t + dt).filter((t) => t < LATELY)
    const glad = this.score.mood === "won" || this.score.mood === "hatched"
    this.band?.set(glad ? { intensity: 1, progress: 1 } : { intensity: Math.min(1, this.puts.length / 8), progress })
  }

  private get voice(): Sounds {
    return (Object.hasOwn(BIRDS, this.bird) ? this.bird : "lark") as Sounds
  }

  hush(): void {
    this.song = []
  }
  /** The bird sings. Returns how long it takes, in seconds, sound on or off, so its beak keeps time. */
  sing(notes: readonly Note[], whole: boolean, wait = 0): number {
    const beats = notes.reduce((n, x) => n + x.beats, 0)
    // A short tune, when it is a whole one, is given its time.
    const beat = whole && beats <= 10 ? STEP * 2 : STEP
    this.score.did({ act: "sing", notes, beat, wait, whole })
    let at = wait
    this.song = notes.map((n) => {
      const note = { wait: at, step: n.step }
      at += n.beats * beat
      return note
    })
    return at
  }
  /** The puzzle's tune, for whoever listens: what there is of it, and how much is earned. */
  grow(notes: readonly Note[] | null, sung: number): void {
    this.score.setTune(notes ? { notes, sung, bird: this.bird } : null)
    if (!notes) this.puts = []
  }

  /** A number put in: the number is the note. `weight`, 0 to 1: how full its fullest group now is. */
  put(d: number, weight = 0): void {
    this.score.did({ act: "put", digit: d, weight })
    this.puts.push(0)
    this.band?.sound("put", { degree: d - 1, weight: 0.5 + weight * 0.5 })
  }
  /** Shown how: one of a group steps forward. */
  roll(d: number, at: number): void {
    this.score.did({ act: "roll", digit: d, at })
    this.band?.sound("roll", { degree: d - 1 })
  }
  pencil(on: boolean): void {
    this.score.did({ act: "pencil", on })
    this.band?.sound(on ? "pencil" : "rub")
  }
  choose(): void {
    this.score.did({ act: "choose" })
    this.band?.sound("choose")
  }
  erase(d = 1): void {
    this.score.did({ act: "erase", digit: d })
    this.band?.sound("erase", { degree: Math.max(0, d - 1) })
  }
  undo(d = 1, redo = false): void {
    this.score.did({ act: redo ? "redo" : "undo", digit: d })
    this.band?.sound(redo ? "redo" : "undo", { degree: Math.max(0, d - 1) })
  }
  /** Two of a number meet. */
  clash(d = 1): void {
    this.score.did({ act: "clash", digit: d })
    this.band?.sound("clash", { degree: d - 1 })
  }
  no(): void {
    this.score.did({ act: "no" })
    this.band?.sound("no")
  }
  /** Petals open. */
  bloom(count: number): void {
    this.score.did({ act: "bloom", count })
    this.band?.sound("bloom", { degree: count - 1, weight: Math.min(1, count / 3) })
  }
  /** The third tap of the bulb: over to the child. */
  yours(): void {
    this.score.did({ act: "yours" })
    this.band?.sound("yours")
  }
  /** The last square, on a board they did together. */
  together(): void {
    this.score.did({ act: "together" })
    this.band?.cue("together")
  }
  /** The last square: the sun is up. */
  won(): void {
    this.score.did({ act: "won" })
    this.band?.cue("won")
  }
  digitDone(d: number): void {
    this.score.did({ act: "number", digit: d })
    this.band?.sound("number", { degree: d - 1 })
  }
  look(): void {
    this.score.did({ act: "look" })
    this.band?.sound("look", { degree: this.turn++ % 3 })
  }
  why(): void {
    this.score.did({ act: "why" })
    this.band?.sound("why", { degree: this.turn++ % 3 })
  }
  /** Something bought and worn. */
  good(): void {
    this.score.did({ act: "good" })
    this.band?.cue("good")
  }
  /** The egg opens. */
  hatched(): void {
    this.score.did({ act: "crack" })
    this.band?.sound("crack")
    this.band?.cue("hatched")
  }
  /** The egg sleeps on. */
  soft(): void {
    this.score.did({ act: "asleep" })
    this.band?.cue("asleep")
  }
  /** Someone new in the garden. */
  visitor(): void {
    this.score.did({ act: "visitor" })
    this.band?.cue("visitor")
  }
  click(): void {
    this.score.did({ act: "click" })
    this.band?.sound("click")
  }
  start(): void {
    this.score.did({ act: "start" })
    this.band?.cue("start")
  }
}
