// What the springs sound like. The music and every sound of the hand are one
// score, "Steam and Bronze" (arcade/parts/music/scores/sparkscale.ts): a
// bathhouse that runs like a gamelan, one gong every eight bars, and one more
// player for all that is built. This file says to it what the springs are
// doing (`state`), how far along they are (`levels`) and each thing done
// (`act`, with its weight and its height). The kit owns the AudioContext:
// suspended while paused, while sound is off and after time is up.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import type { Reaction } from "./reactions.ts"
import { SCORE } from "../../../../parts/music/scores/sparkscale.ts"

/** What the springs are doing now. */
export type Mood = "title" | "calm" | "busy" | "rush" | "festival" | "geysers" | "nests" | "garden" | "shelf" | "problem" | "win" | "rest"
/** The light the mountain is in: each brings one more player. */
export type Light = "night" | "dawn" | "snow" | "bloom" | "moon"

/** Each thing done. `weight` 0 to 1: how much it matters. `pitch`: a step, where it means something. */
export type Act = Reaction | "splash" | "wash" | "buy" | "open" | "leave" | "burst" | "visitor" | "greet" | "goal" | "sparkle" | "firework" | "wish" | "scrub" | "part" | "wake" | "crate" | "card" | "press" | "short" | "move" | "right" | "wrong" | "rest"

type State = keyof typeof SCORE.states & string
type Cue = keyof typeof SCORE.cues & string
type Effect = keyof typeof SCORE.sounds & string
/** The score, playing: what this file asks of it. */
export type Band = Pick<Music<State, Cue, Effect>, "to" | "set" | "cue" | "sound">

const LIGHTS: Readonly<Record<Light, number>> = { night: 0, dawn: 0.25, bloom: 0.5, snow: 0.75, moon: 1 }
/** The big moments have a flourish of their own. */
const CUES: Partial<Record<Act, Cue>> = { open: "open", sparkle: "sparkle", part: "part", wake: "wake", move: "move", rest: "rest" }
/** Seconds a flourish and the state it leads to are given before the springs' own mood is told again. */
export function flourishSeconds(cue: Cue): number {
  const next = (SCORE.cues[cue] as { next?: State }).next
  if (next === undefined) return 0
  const state = SCORE.states[next] as { form: string; tempo?: number; next?: string }
  // A state that leads on by itself is heard through; one that stays needs only its landing.
  const bars = state.next === undefined ? 1 : state.form.split(" ").reduce((n, name) => n + (SCORE.sections[name as keyof typeof SCORE.sections]?.chords.split("|").length ?? 0), 0)
  const [beat = 4] = SCORE.meter.groups
  return 3 + (bars * SCORE.meter.steps * 60) / (SCORE.bpm * (state.tempo ?? 1) * beat)
}

/** Their height means nothing, so it turns: no two running are alike. */
const TURNING: ReadonlySet<Act> = new Set(["splash", "firework", "press"])

/** What decides the mood. */
export type Doing = {
  readonly screen: "title" | "play" | "end"
  /** A problem has been asked and its answer has not come back. */
  readonly asking: boolean
  /** An answer's moment is showing: whether it was right. */
  readonly moment: "right" | "wrong" | null
  readonly sheet: boolean
  readonly festival: boolean
  /** Baths, geysers, nests, garden. */
  readonly area: number
  readonly rush: boolean
  readonly stations: number
}

/** The mood the springs are in. Only a right answer is a win: a wrong one keeps the problem's calm. */
export function moodOf(d: Doing): Mood {
  if (d.screen === "title") return "title"
  if (d.screen === "end") return "rest"
  if (d.moment === "right") return "win"
  if (d.asking || d.moment === "wrong") return "problem"
  if (d.sheet) return "shelf"
  if (d.festival) return "festival"
  if (d.area === 1) return "geysers"
  if (d.area === 2) return "nests"
  if (d.area === 3) return "garden"
  if (d.rush) return "rush"
  return d.stations >= 3 ? "busy" : "calm"
}

export class Sound {
  private readonly band: Band | null
  private readonly clock: () => number
  /** When the mood is to be told again: a flourish took the music somewhere of its own. */
  private again = Number.POSITIVE_INFINITY
  private at: Mood | null = null
  private turn = 0
  private readonly said = new Map<Act, { pitch: number; times: number }>()

  constructor(band: Band | null, clock: () => number = () => performance.now() / 1000) {
    this.band = band
    this.clock = clock
  }

  static of(arcade: Arcade): Sound {
    return new Sound(Music.of(arcade, SCORE))
  }

  /** What the springs are doing. Called every frame: only a change goes on to the score. */
  state(mood: Mood, light: Light): void {
    this.band?.set({ danger: LIGHTS[light] })
    if (mood === this.at && this.clock() < this.again) return
    this.at = mood
    this.again = Number.POSITIVE_INFINITY
    this.band?.to(mood)
  }

  /** How much is built and busy, and how near the move is, each 0 to 1. */
  levels(intensity: number, progress: number): void {
    const unit = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0)
    this.band?.set({ intensity: unit(intensity), progress: unit(progress) })
  }

  act(act: Act, weight = 0.5, pitch = 0): void {
    const band = this.band
    if (!band) return
    const cue = CUES[act]
    if (cue) {
      band.cue(cue)
      const seconds = flourishSeconds(cue)
      if (seconds > 0) this.again = this.clock() + seconds
      return
    }
    if (act === "leave") {
      // The springs' own sound: a dragon pays and its kettle rings, deeper the more it pays.
      band.sound("payout", { degree: this.vary(act, -pitch), weight })
      return
    }
    this.turn = (this.turn + 1) % 5
    band.sound(act as Effect, { degree: TURNING.has(act) ? this.turn : this.vary(act, pitch), weight })
    if (act === "buy" && weight >= 1) band.cue("grand")
  }

  /** The height given; but said twice running, the third moves a step aside. */
  private vary(act: Act, pitch: number): number {
    const last = this.said.get(act)
    const times = last?.pitch === pitch ? last.times + 1 : 0
    this.said.set(act, { pitch, times })
    return pitch + ([0, 1, 0, 2, 1][times % 5] as number)
  }
}
