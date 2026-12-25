// What the game sounds like. The music, and every sound with a pitch, are a
// score (arcade/parts/music/scores/hopcrown.ts): one for each pond, in the
// pond's own scale and pace. This file says to the score what has happened.
// What the frogs croak and the rivals say is the game's own, made here, and
// joins the score's mix. The kit owns the AudioContext: suspended while
// paused, while sound is off, and after time is up.
//
// One seam: `scene` is told what is going on (scene.ts says which states there
// are), and every action goes through `cue` with its weight and its step.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/hopcrown.ts"
import { centsToRatio, type Scale, stepCents } from "../../../../parts/music/tuning.ts"
import type { BotId } from "../core/bots.ts"
import { type Act, type Cue, QUIET_SCENE, type Scene } from "./scene.ts"

type StateName = keyof typeof SCORE.states & string
type CueName = keyof typeof SCORE.cues & string
type SoundName = keyof typeof SCORE.sounds & string

/** The score, playing: what this file asks of it. */
export type Band = Pick<Music<StateName, CueName, SoundName>, "to" | "set" | "cue" | "sound" | "desk" | "beat">

/** A little either side of 1, so nothing sounds the same three times running. */
const near = (by: number) => 1 + (Math.random() - 0.5) * 2 * by
type Key = { readonly home: number; readonly scale: Scale }
/** What each state of the score is played in: its home note, an octave under the score's own, and the scale over it. A croak or a voice on one of its steps is in key. */
export function keyOf(state: string): Key {
  const s = (SCORE.states as Record<string, { scale?: Scale; shift?: number }>)[state]
  return { home: (SCORE.tonic / 2) * centsToRatio(s?.shift ?? 0), scale: s?.scale ?? SCORE.scale }
}
export const noteAt = (key: Key, step: number): number => key.home * centsToRatio(stepCents(key.scale, step))
/** The step of the scale nearest a pitch. */
export function stepNear(key: Key, hz: number): number {
  let best = 0
  let near = Number.POSITIVE_INFINITY
  for (let n = -5; n <= 24; n++) {
    const off = Math.abs(Math.log2(noteAt(key, n) / hz))
    if (off < near) {
      near = off
      best = n
    }
  }
  return best
}

/** Each rival's voice: pitch, wobble, and how many notes it says. */
const VOICES: Record<BotId, { pitch: number; type: OscillatorType; slide: number; notes: number; gap: number; tone: number }> = {
  dabble: { pitch: 520, type: "sawtooth", slide: 0.72, notes: 2, gap: 0.13, tone: 1700 },
  dozer: { pitch: 190, type: "triangle", slide: 0.8, notes: 2, gap: 0.3, tone: 900 },
  zizz: { pitch: 760, type: "sawtooth", slide: 1.3, notes: 3, gap: 0.07, tone: 3200 },
  nibble: { pitch: 640, type: "triangle", slide: 1.2, notes: 3, gap: 0.09, tone: 2600 },
  mossback: { pitch: 120, type: "sawtooth", slide: 0.86, notes: 2, gap: 0.24, tone: 620 },
  tumble: { pitch: 430, type: "triangle", slide: 1.5, notes: 4, gap: 0.08, tone: 2400 },
  duskwing: { pitch: 330, type: "sine", slide: 0.84, notes: 2, gap: 0.26, tone: 1400 },
  moonfin: { pitch: 150, type: "sine", slide: 1.12, notes: 3, gap: 0.22, tone: 800 },
}

export class Sound {
  private readonly band: Band | null
  private now: Scene = QUIET_SCENE
  /** The state the score is in, or was last sent to. */
  private at = ""
  private danger = 0
  /** Told of every action as it sounds. */
  onCue: (cue: Cue, scene: Scene) => void = () => {}

  constructor(band: Band | null) {
    this.band = band
  }

  static of(arcade: Arcade): Sound {
    return new Sound(Music.of(arcade, SCORE))
  }

  // ─── What is going on ──────────────────────────────────────────────────────

  /** Called every frame, with the seconds since; cheap. */
  scene(next: Scene, dt = 0): void {
    const before = this.now.state
    this.now = next
    const { state, tension } = next
    // Danger comes and goes over about two seconds.
    const aim = state === "danger" ? 1 : 0
    this.danger += Math.max(-dt / 2, Math.min(dt / 2, aim - this.danger))
    switch (state) {
      case "title":
      case "shelf":
      case "puzzle":
      case "problem":
        this.go(state)
        break
      case "win":
      case "loss":
      case "draw":
        // Begun by their own flourishes, which lead on into them.
        break
      case "card":
        // After a problem the card is a quiet place again.
        if (before === "problem") this.go("shelf")
        break
      case "end":
        // The score stops itself when time is up.
        break
      default:
        this.go(next.pond as StateName)
        this.band?.set({
          intensity: state === "thinking" ? 0.15 + 0.3 * tension : state === "tension" || state === "danger" ? 0.5 + 0.5 * tension : 0.3 + 0.4 * tension,
          danger: this.danger,
          progress: next.crowning ? 1 : 0,
        })
    }
  }

  private go(state: StateName): void {
    if (state === this.at || !(state in SCORE.states)) return
    this.at = state
    this.band?.to(state)
  }

  private cue(act: Act, weight = 0.5, step = 0, side: 1 | -1 | 0 = 1): void {
    this.onCue({ act, weight, step, side }, this.now)
    const theirs = side === -1 && `${act}-far` in { ...SCORE.cues, ...SCORE.sounds }
    const name = theirs ? `${act}-far` : act
    if (name in SCORE.cues) {
      this.band?.cue(name as CueName)
      const next = (SCORE.cues as Record<string, { next?: string }>)[name]?.next
      if (next) this.at = next
    } else if (name in SCORE.sounds) this.band?.sound(name as SoundName, { degree: step, weight })
  }

  // ─── The game's own voices ─────────────────────────────────────────────────

  /** Where they join the score's mix: `null` while nothing can be heard. */
  private place(): { ctx: BaseAudioContext; out: AudioNode; done: (node: AudioNode) => void } | null {
    const desk = this.band?.desk()
    if (!desk) return null
    const { ctx, effects, room } = desk
    const out = ctx.createGain()
    const send = ctx.createGain()
    send.gain.value = 0.3
    out.connect(effects)
    out.connect(send).connect(room)
    return {
      ctx,
      out,
      done: () => {
        out.disconnect()
        send.disconnect()
      },
    }
  }

  /** Told of every note the game sings itself, before it is sung: the pitch it begins on and the one it ends on. */
  onSung: (from: number, to: number) => void = () => {}

  /** What is sounding now is played in this: a new pond's music waits for its bar, and until then the old key holds. */
  private get key(): Key {
    return keyOf(this.band?.beat()?.state ?? (this.at || "title"))
  }

  /** A croak near this pitch, in the key of what is playing: from one step of the scale up to the next. */
  private croak(hz: number, when: number, level: number, long = 0.12): void {
    const key = this.key
    this.sung(stepNear(key, hz) + Math.floor(Math.random() * 3) - 1, when, level, long)
  }

  private sung(step: number, when: number, level: number, long = 0.12): void {
    const key = this.key
    this.onSung(noteAt(key, step), noteAt(key, step + 1))
    this.ribbit(noteAt(key, step), noteAt(key, step + 1), when, level, long)
  }

  /** A croak: a buzz through a throat that opens and shuts. */
  private ribbit(pitch: number, to: number, when: number, level: number, long: number): void {
    const place = this.place()
    if (!place) return
    const { ctx, out } = place
    const t = ctx.currentTime + when
    const o = ctx.createOscillator()
    o.type = "sawtooth"
    o.frequency.setValueAtTime(pitch, t)
    // It gets there early and stays: the ear hears where it lands.
    o.frequency.linearRampToValueAtTime(to, t + long * 0.45)
    const purr = ctx.createOscillator()
    purr.type = "square"
    purr.frequency.value = 34 + pitch * 0.05
    const depth = ctx.createGain()
    depth.gain.value = 0.45
    const gate = ctx.createGain()
    gate.gain.value = 0.55
    purr.connect(depth).connect(gate.gain)
    const throat = ctx.createBiquadFilter()
    throat.type = "bandpass"
    throat.Q.value = 3.2
    throat.frequency.setValueAtTime(pitch * 3.2, t)
    throat.frequency.exponentialRampToValueAtTime(pitch * 7, t + long)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.015)
    env.gain.setValueAtTime(level, t + long * 0.7)
    env.gain.exponentialRampToValueAtTime(0.0001, t + long + 0.04)
    o.connect(gate).connect(throat).connect(env).connect(out)
    o.onended = () => {
      env.disconnect()
      place.done(out)
    }
    o.start(t)
    purr.start(t)
    o.stop(t + long + 0.06)
    purr.stop(t + long + 0.06)
  }

  /** Frogs singing together, on the steps of the scale. */
  private croaks(n: number, when = 0): void {
    const from = Math.floor(Math.random() * 3)
    for (let i = 0; i < n; i++) {
      const step = ((i * 2 + from) % 7) + 2
      this.sung(step, when + i * 0.17 + Math.random() * 0.03, 0.12 * near(0.15), 0.07)
      this.sung(step + 1, when + i * 0.17 + 0.095, 0.12 * near(0.15), 0.1)
    }
  }

  /** A rival says something: a few notes in its own voice. */
  speak(bot: BotId): void {
    this.cue("speak", 0.4, 0, -1)
    const place = this.place()
    if (!place) return
    const { ctx, out } = place
    const v = VOICES[bot]
    const key = this.key
    for (let i = 0; i < v.notes; i++) {
      const t = ctx.currentTime + i * v.gap + Math.random() * 0.02
      // Each note on a step of the scale near its voice, sliding to the step its manner takes it to.
      const step = stepNear(key, v.pitch) + Math.floor(Math.random() * 4) - 1
      const f = noteAt(key, step)
      const to = noteAt(key, stepNear(key, f * v.slide) === step ? step + Math.sign(v.slide - 1) : stepNear(key, f * v.slide))
      this.onSung(f, to)
      const o = ctx.createOscillator()
      o.type = v.type
      o.frequency.setValueAtTime(f, t)
      o.frequency.exponentialRampToValueAtTime(to, t + v.gap * 0.6)
      const mouth = ctx.createBiquadFilter()
      mouth.type = "lowpass"
      mouth.Q.value = 4
      mouth.frequency.setValueAtTime(v.tone * 0.5, t)
      mouth.frequency.exponentialRampToValueAtTime(v.tone, t + v.gap * 0.4)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, t)
      env.gain.exponentialRampToValueAtTime(0.06, t + 0.015)
      env.gain.exponentialRampToValueAtTime(0.0001, t + v.gap * 0.95)
      o.connect(mouth).connect(env).connect(out)
      const last = i === v.notes - 1
      o.onended = () => {
        env.disconnect()
        if (last) place.done(out)
      }
      o.start(t)
      o.stop(t + v.gap + 0.02)
    }
  }

  // ─── Play ──────────────────────────────────────────────────────────────────

  /** A frog comes up into the hand. */
  pick(side: 1 | -1): void {
    if (side === 1) this.cue("pick", 0.3)
    this.croak(side === 1 ? 210 : 104, 0.01, 0.07, 0.05)
  }

  down(): void {
    this.cue("down", 0.2)
  }

  /** A hop must be taken: two knocks, a string that asks, and a croak from whoever can. */
  call(): void {
    this.cue("call", 0.6, 2)
    this.croak(215, 0.3, 0.08, 0.07)
  }

  /** Taking off: higher with each hop of a turn. */
  leap(side: 1 | -1, n: number): void {
    this.cue("leap", 0.4, n - 1, side)
  }

  /** Landing on a pad: higher the farther across it is, and heavy after a long hop. */
  land(side: 1 | -1, far = 0.5, heavy = false): void {
    this.cue("land", heavy ? 1 : 0.5, Math.round(far * 4), side)
  }

  /** Over a frog: the n-th of this turn sings the n-th note. */
  over(side: 1 | -1, n: number): void {
    this.cue("hop", Math.min(1, 0.4 + n * 0.2), n, side)
  }

  splash(big: boolean): void {
    this.cue("splash", big ? 0.8 : 0.5)
  }

  /** Climbing onto the log to dry. */
  dry(): void {
    this.cue("dry", 0.3, Math.floor(Math.random() * 3))
    this.croak(260, 0.05, 0.025, 0.05)
  }

  crown(side: 1 | -1): void {
    this.cue("crown", side === 1 ? 0.9 : 0.6, 7, side)
    if (side === 1) this.croaks(2, 0.4)
  }

  /** The grand hop: the whole pond answers. */
  grand(n: number): void {
    this.cue("grand", 1, n * 2)
    this.croaks(Math.min(6, n + 2), 0.35)
  }

  chorus(n: number): void {
    this.cue("sing", Math.min(1, n / 5))
    this.croaks(n)
  }

  no(): void {
    this.cue("no", 0.5)
    this.croak(150, 0, 0.09, 0.06)
  }

  /** No pad left to go to: a small, puzzled croak that goes nowhere. */
  stuck(side: 1 | -1): void {
    this.cue("stuck", 0.6, 0, side)
    for (const [i, p] of [170, 150, 160].entries()) this.croak(p * (side === 1 ? 1 : 0.8), i * 0.22, 0.08, 0.08)
  }

  tie(): void {
    this.cue("tie", 0.6, 2, 0)
    this.sung(5, 0.6, 0.1, 0.1)
    this.sung(0, 0.8, 0.1, 0.1)
  }

  plip(): void {
    this.cue("water", 0.4 + Math.random() * 0.3, Math.floor(Math.random() * 4))
  }

  back(): void {
    this.cue("back", 0.4)
  }

  hint(): void {
    this.cue("hint", 0.5, Math.floor(Math.random() * 3))
  }

  win(): void {
    this.cue("win", 1, 7)
    this.croaks(5, 0.9)
  }

  lose(): void {
    this.cue("loss", 0.7, 3)
    this.croaks(1, 0.9)
  }

  flower(i: number): void {
    this.cue("flower", 0.6, i * 2)
  }

  good(): void {
    this.cue("gift", 0.8, 8)
  }

  soft(): void {
    this.cue("soft", 0.3)
  }

  /** The arrows walk over the pads. */
  step(): void {
    this.cue("step", 0.3, Math.floor(Math.random() * 3))
  }

  /** Any button: on, off, or go. */
  tap(how: "on" | "off" | "go"): void {
    this.cue(how === "off" ? "close" : how === "go" ? "go" : "open", 0.5, Math.floor(Math.random() * 3))
  }
}
