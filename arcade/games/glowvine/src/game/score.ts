// The seam between play and its score: the one place play says what music
// needs to know. `Sound` keeps a `Stage` and passes on every state and action;
// `Player` hears them and puts them in the words of the score, `Moonvine`
// (arcade/parts/music/scores/glowvine.ts), played by the arcade's engine. The
// kit owns the audio: it is held while paused, while sound is off and after
// time is up.
//
// The signature of this game is a sweet release that rings into the next
// catch: `release` says how good the timing was and which step of the tune is
// waiting (`next`); the `catch` that follows says whether it answers one
// (`answers`), so a score can resolve the phrase there.

import type { Music } from "../../../../parts/music/index.ts"
import type { SCORE } from "../../../../parts/music/scores/glowvine.ts"
import type { Look } from "./theme.ts"

export type StageState =
  /** The title, nobody playing. */
  | "title"
  /** On the pad, or swinging along. */
  | "calm"
  /** A run of sweet releases or a long chain: `level` 0..1 is how long. */
  | "streak"
  /** Low over the mist with nothing in reach. */
  | "danger"
  /** Bobbin popped or sank. */
  | "fall"
  /** At the lantern. */
  | "lantern"
  /** Endless, far out and fast: `level` 0..1 is how far. */
  | "rush"
  | "results"
  | "shelf"
  /** A problem is open. */
  | "problem"
  | "end"

export type StageAction =
  | { readonly a: "release"; /** 0 plain, 1 sweet, 2 perfect. */ readonly quality: 0 | 1 | 2; readonly run: number; /** The step of the tune the next catch will play. */ readonly next: number }
  | { readonly a: "catch"; readonly step: number; readonly chain: number; readonly answers: 0 | 1 | 2 }
  | { readonly a: "berry"; readonly combo: number }
  | { readonly a: "drop"; readonly index: number }
  | { readonly a: "bounce"; /** 0..1. */ readonly weight: number }
  | { readonly a: "fling" | "hoop" | "draft" | "moonlight" | "puff" | "pad" | "help" | "hop" | "back" | "bump" | "soft" | "nearly" | "now" | "wake" | "doze" }
  | { readonly a: "pop"; readonly why: "thorn" | "mist" }
  | { readonly a: "arrive"; readonly steps: readonly number[] }
  | { readonly a: "friend"; readonly step: number }
  | { readonly a: "milestone"; readonly big: boolean }
  | { readonly a: "gift" | "best" | "tap" }

export type StageListener = {
  state(state: StageState, level: number, where: Where): void
  action(action: StageAction): void
}

/** The place Bobbin is in, and how far through the flight, 0..1. */
export type Where = { readonly look: Look; readonly progress: number; /** Tonight's garden: its own music, wherever it lies. */ readonly night?: boolean }

export class Stage {
  listener: StageListener | null = null
  now: StageState = "title"
  private level = 0
  private where: Where = { look: "meadow", progress: 0 }

  /** Called as often as you like: only a change is passed on. */
  state(state: StageState, level = 0, where: Where = this.where): void {
    const rounded = Math.round(level * 8) / 8
    const progress = Math.round(where.progress * 20) / 20
    if (state === this.now && rounded === this.level && where.look === this.where.look && where.night === this.where.night && progress === this.where.progress) return
    this.where = { look: where.look, progress, ...(where.night ? { night: true } : {}) }
    this.now = state
    this.level = rounded
    this.listener?.state(state, rounded, this.where)
  }

  action(action: StageAction): void {
    this.listener?.action(action)
  }
}

// ─── In the score's words ────────────────────────────────────────────────────

type Names<T> = T extends { readonly states: infer S; readonly cues: infer C; readonly sounds: infer E } ? { state: keyof S & string; cue: keyof C & string; sound: keyof E & string } : never
type Said = Names<typeof SCORE>

/** The part of the engine the game uses; the tests listen in its place. */
export type Band = Pick<Music<Said["state"], Said["cue"], Said["sound"]>, "to" | "set" | "cue" | "sound">

/** Each place has a music of its own, and so has tonight's garden. `octave`: how many steps its scale has. */
export const PLACE_STATES: Readonly<Record<Look | "night", { readonly state: Said["state"]; readonly octave: number; readonly arrive: Said["cue"]; readonly lantern: Said["state"] }>> = {
  meadow: { state: "dusk", octave: 8, arrive: "arrive", lantern: "lantern" },
  falls: { state: "falls", octave: 5, arrive: "fallsArrive", lantern: "fallsLantern" },
  peaks: { state: "peaks", octave: 5, arrive: "peaksArrive", lantern: "peaksLantern" },
  moor: { state: "moor", octave: 7, arrive: "moorArrive", lantern: "moorLantern" },
  dell: { state: "dell", octave: 5, arrive: "dellArrive", lantern: "dellLantern" },
  canyon: { state: "canyon", octave: 7, arrive: "canyonArrive", lantern: "canyonLantern" },
  frost: { state: "frost", octave: 5, arrive: "frostArrive", lantern: "frostLantern" },
  comet: { state: "comet", octave: 7, arrive: "cometArrive", lantern: "cometLantern" },
  night: { state: "night", octave: 5, arrive: "nightArrive", lantern: "nightLantern" },
}

/** Between the notes of a flight played back at the lantern: a third of a beat. */
const ECHO_MS = 238
const ECHOES = 9

export class Player implements StageListener {
  private readonly band: Band
  private readonly over: () => boolean
  private readonly later: (run: () => void, ms: number) => void
  private at: Said["state"] | null = null
  private here = PLACE_STATES.meadow
  private readonly turns = new Map<Said["sound"], number>()

  /** `over`: time is up, and nothing may start the music again. */
  constructor(band: Band, over: () => boolean, later: (run: () => void, ms: number) => void = (run, ms) => void setTimeout(run, ms)) {
    this.band = band
    this.over = over
    this.later = later
  }

  private go(state: Said["state"]): void {
    if (state === this.at) return
    this.at = state
    this.band.to(state)
  }

  state(state: StageState, level: number, where: Where): void {
    if (this.over()) return
    switch (state) {
      case "title":
      case "shelf":
      case "problem":
        this.go(state)
        return
      case "results":
      case "end":
        // The flight's tune is still coming back: the music stays in its scale until the last of it.
        if (this.at === this.here.lantern) {
          this.later(() => {
            if (!this.over() && this.at === this.here.lantern) this.go("results")
          }, (ECHOES + 2) * ECHO_MS)
          return
        }
        this.go("results")
        return
      case "lantern":
        // The cue of the arrival leads there by itself.
        this.at = this.here.lantern
        return
      default:
        this.here = PLACE_STATES[where.night ? "night" : where.look]
        this.go(this.here.state)
        this.band.set({
          intensity: state === "streak" ? 0.5 + level / 2 : state === "rush" ? 0.4 + level * 0.6 : state === "fall" ? 0.1 : 0.25,
          danger: state === "danger" ? 1 : 0,
          progress: Math.max(0, Math.min(1, where.progress)),
        })
    }
  }

  /** A step of the game's tune, which is written in eight to the octave, in the scale of the place. */
  private fit(step: number): number {
    return this.here.octave >= 7 ? step : Math.round((step * this.here.octave) / 7)
  }

  /** One of `n` degrees: never the same twice running. */
  private turn(sound: Said["sound"], n: number): number {
    const last = this.turns.get(sound) ?? -1
    const next = last < 0 ? Math.floor(Math.random() * n) : (last + 1 + Math.floor(Math.random() * (n - 1))) % n
    this.turns.set(sound, next)
    return next
  }

  action(action: StageAction): void {
    if (this.over()) return
    const { band } = this
    switch (action.a) {
      case "catch":
        // A long chain climbs the same tune an octave up, turn about.
        band.sound("catch", { degree: this.fit(action.step) + (Math.floor((action.chain - 1) / 16) % 2 === 1 ? this.here.octave : 0), weight: Math.min(1, 0.4 + action.chain / 40) })
        if (action.answers > 0) band.sound("answer", { weight: action.answers / 2 })
        return
      case "release":
        if (action.quality === 0) band.sound("release")
        else band.sound(action.quality === 2 ? "perfect" : "sweet", { weight: Math.min(1, 0.4 + action.run / 10) })
        return
      case "berry":
        band.sound("berry", { degree: Math.max(0, Math.min(12, action.combo - 1)) })
        return
      case "drop":
        band.sound("drop", { degree: action.index })
        return
      case "friend":
        band.sound("friend", { degree: this.fit(action.step) })
        return
      case "bounce":
        band.sound("bounce", { weight: action.weight, degree: this.turn("bounce", 3) })
        return
      case "pop":
        band.sound(action.why, { degree: this.turn(action.why, 3) })
        return
      case "pad":
        band.sound("pad", { degree: this.turn("pad", 2) })
        return
      case "arrive":
        band.cue(this.here.arrive)
        action.steps.slice(-ECHOES).forEach((degree, i) => {
          this.later(() => {
            if (!this.over()) band.sound("echo", { degree: this.fit(degree) })
          }, (i + 1) * ECHO_MS)
        })
        return
      case "milestone":
        band.sound("star", { degree: action.big ? 6 : this.turn("star", 3) })
        return
      case "best":
      case "gift":
        band.cue(action.a)
        return
      case "bump":
      case "tap":
      case "puff":
        band.sound(action.a)
        return
      default:
        band.sound(action.a, { degree: this.turn(action.a, 3) })
    }
  }
}
