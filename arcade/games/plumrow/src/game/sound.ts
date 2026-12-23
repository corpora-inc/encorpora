// What the game sounds like. The music and every sound of the hand are a score
// (arcade/parts/music/scores/plumrow.ts), one for each orchard: fruit lands on
// wood in the music's own key, higher the higher it comes to rest, and a
// finished row climbs, falls or runs along as it does on the trellis. This file
// says to the score what has happened. The nine animals' voices are the game's
// own, and join the score's mix. The kit owns the AudioContext: suspended
// while paused, while sound is off, and after time is up.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { orchard, type SCORE } from "../../../../parts/music/scores/plumrow.ts"
import type { AnimalId } from "../core/animals.ts"

type Voice = { readonly base: number; readonly spread: number; readonly type: OscillatorType; readonly length: number; readonly glide: number; readonly rough: number }

const VOICES: Readonly<Record<AnimalId, Voice>> = {
  nodkin: { base: 520, spread: 60, type: "sine", length: 0.2, glide: 0.8, rough: 0 },
  pipwick: { base: 1900, spread: 500, type: "sine", length: 0.07, glide: 1.5, rough: 0 },
  mumble: { base: 210, spread: 30, type: "triangle", length: 0.13, glide: 0.9, rough: 0.2 },
  bristlenub: { base: 340, spread: 50, type: "triangle", length: 0.08, glide: 0.95, rough: 0.35 },
  thumpkin: { base: 700, spread: 160, type: "triangle", length: 0.06, glide: 1.25, rough: 0 },
  hazelnip: { base: 880, spread: 200, type: "square", length: 0.045, glide: 0.8, rough: 0.1 },
  brockle: { base: 150, spread: 18, type: "triangle", length: 0.18, glide: 0.9, rough: 0.3 },
  russetail: { base: 430, spread: 90, type: "sine", length: 0.12, glide: 1.2, rough: 0.05 },
  hoolow: { base: 300, spread: 24, type: "sine", length: 0.32, glide: 0.92, rough: 0.04 },
}

/** Where the child is and how the game stands. `rising`: the child has a place to win. `danger`: the animal has one. `asking`: a problem is open. */
export type ScoreState = "title" | "shelf" | "calm" | "rising" | "danger" | "won" | "lost" | "shared" | "asking" | "end"

/** The score, playing: what this file asks of it. */
export type Band = Pick<Music<keyof typeof SCORE.states & string, keyof typeof SCORE.cues & string, keyof typeof SCORE.sounds & string>, "to" | "set" | "cue" | "sound" | "stop" | "dispose" | "desk">

const WINS = ["win", "win2", "win3"] as const
const LOSSES = ["lose", "lose2", "lose3"] as const
const SHARES = ["shared", "shared2"] as const
const TUMBLES = ["tumble", "tumble2", "tumble3"] as const
const GIFTS = ["gift", "gift2"] as const

export class Sound {
  /** Where the game stands. */
  state: ScoreState = "title"
  private band: Band | null = null
  private orchard = ""
  private readonly make: (orchard: string) => Band
  private readonly lastWay = new Map<string, number>()
  private hints = 0

  constructor(make: (orchard: string) => Band) {
    this.make = make
  }

  static of(arcade: Arcade): Sound {
    return new Sound((id) => Music.of(arcade, orchard(id)))
  }

  /** The orchard put on: its own home note, and its own pace. */
  setTune(id: string): void {
    if (this.band && id === this.orchard) return
    // One band at a time: the last one is let go, instruments and all.
    this.band?.dispose()
    this.orchard = id
    this.band = this.make(id)
    this.settle()
  }

  /** Play says where it is. How a game ended is danced by its own flourish, once the row has flowered. */
  setState(state: ScoreState): void {
    if (state === this.state) return
    this.state = state
    this.go(state)
  }

  /** Take up where the game stands. An ending has had its dance: under the card it goes on quietly. */
  private settle(): void {
    if (this.state === "won" || this.state === "lost" || this.state === "shared") this.band?.to("after")
    else this.go(this.state)
  }

  private go(state: ScoreState): void {
    if (state === "end") this.band?.stop()
    else if (state !== "won" && state !== "lost" && state !== "shared") this.band?.to(state)
  }

  /** A problem is open; what comes back goes on from where the game stood. */
  ask(): () => void {
    const stood = this.state
    this.setState("asking")
    return () => {
      if (this.state !== "asking") return
      this.state = stood
      this.settle()
    }
  }

  /** How full the trellis is, and how far through the run or the puzzle: 0 to 1. */
  going(intensity: number, progress: number): void {
    this.band?.set({ intensity, progress })
  }

  /** One of several ways to say a thing: any but the last. */
  way<T>(name: string, ways: readonly T[]): T {
    const last = this.lastWay.get(name) ?? -1
    let i = Math.floor(Math.random() * (last < 0 ? ways.length : ways.length - 1))
    if (last >= 0 && i >= last) i += 1
    this.lastWay.set(name, i)
    return ways[i] as T
  }

  // ─── The game ──────────────────────────────────────────────────────────────

  /** A fruit comes to rest at `row`, beside `kin` of its own, `pan` across the trellis (-1 to 1). */
  land(row: number, kin: number, mine: boolean, pan: number): void {
    this.band?.sound(mine ? "land" : "their-land", { degree: row, weight: Math.min(1, 0.4 + 0.15 * kin), pan: pan * 0.5 })
  }

  bounce(strength: number): void {
    this.band?.sound("bounce", { weight: strength })
  }

  drop(): void {
    this.band?.sound("drop")
  }

  aim(col: number): void {
    this.band?.sound("aim", { degree: col })
  }

  no(): void {
    this.band?.sound("no")
  }

  pull(): void {
    this.band?.sound("pull")
  }

  dew(): void {
    this.band?.cue("dew")
  }

  undo(): void {
    this.band?.sound("undo")
  }

  hint(): void {
    this.band?.sound("hint", { degree: this.hints++ % 3 })
  }

  /** The i-th place of a finished row, `row` up the trellis; a level one runs along the scale. */
  place(i: number, row: number, level: boolean, mine: boolean): void {
    this.band?.sound(mine ? "place" : "their-place", { degree: row * 2 + (level ? i : 0) })
  }

  /** The title's own game ends without a dance: nobody won anything. */
  win(): void {
    if (this.state === "title") return
    this.state = "won"
    this.band?.cue(this.way("win", WINS))
  }

  lose(): void {
    if (this.state === "title") return
    this.state = "lost"
    this.band?.cue(this.way("lose", LOSSES))
  }

  shared(): void {
    this.state = "shared"
    this.band?.cue(this.way("shared", SHARES))
  }

  tumble(): void {
    this.band?.cue(this.way("tumble", TUMBLES))
  }

  gift(): void {
    this.band?.cue(this.way("gift", GIFTS))
  }

  soft(): void {
    this.band?.cue("soft")
  }

  jar(i: number): void {
    this.band?.sound("jar", { degree: i % 4 })
  }

  click(): void {
    this.band?.sound("click")
  }

  /** An animal speaks: as many syllables as the line is long, in its own voice. */
  speak(who: AnimalId, line: string): void {
    const desk = this.band?.desk()
    if (!desk) return
    const { ctx, effects, room } = desk
    const v = VOICES[who]
    const n = Math.max(2, Math.min(7, Math.round(line.length / 6)))
    let at = ctx.currentTime + 0.004
    const asks = line.endsWith("?")
    for (let i = 0; i < n; i++) {
      const lift = asks && i === n - 1 ? 1.3 : 1
      const f = (v.base + (Math.random() * 2 - 1) * v.spread) * lift * (1 - (i / n) * 0.08)
      const long = v.length * 1.5
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, at)
      env.gain.exponentialRampToValueAtTime(v.type === "square" ? 0.013 : 0.044, at + 0.006)
      env.gain.exponentialRampToValueAtTime(0.0001, at + long)
      env.connect(effects)
      const send = ctx.createGain()
      send.gain.value = 0.15
      env.connect(send).connect(room)
      const osc = ctx.createOscillator()
      osc.type = v.type
      osc.frequency.setValueAtTime(f, at)
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f * v.glide), at + long)
      osc.connect(env)
      if (v.rough > 0) {
        // A burr: the pitch shaken fast.
        const burr = ctx.createOscillator()
        const depth = ctx.createGain()
        burr.frequency.value = 34
        depth.gain.value = f * v.rough * 0.25
        burr.connect(depth).connect(osc.frequency)
        burr.start(at)
        burr.stop(at + long)
      }
      osc.onended = () => {
        env.disconnect()
        send.disconnect()
      }
      osc.start(at)
      osc.stop(at + long + 0.02)
      at += v.length * (1.05 + Math.random() * 0.5)
    }
  }
}
