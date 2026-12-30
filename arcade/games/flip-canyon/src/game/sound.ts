// What the canyon sounds like. The music and every sound of the hand are one
// score, "Red Rock Reel" (arcade/parts/music/scores/flip-canyon.ts): a string
// band that has more players on board the faster the wheels turn. This file
// tells it where play is, how fast, and what happened. The engine, the tyres
// and the wind are the game's own, synthesized here, in the same mix and
// quiet under the band. The kit owns the AudioContext: suspended while paused,
// while sound is off and after time is up.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/flip-canyon.ts"
import { GAS, type Sim, type SimEvent } from "../sim/sim.ts"

type State = keyof typeof SCORE.states & string
type Cue = keyof typeof SCORE.cues & string
type Effect = keyof typeof SCORE.sounds & string

/** The score, playing: what this file asks of it. */
export type Band = Pick<Music<State, Cue, Effect>, "to" | "set" | "cue" | "sound"> & {
  /** Where the engine goes: the mix's place for effects, once there is sound to be had. */
  desk(): { readonly ctx: BaseAudioContext; readonly effects: AudioNode } | null
}

/** Where the game is. A run is in one of four places, each with its own music. */
export type Mood = "title" | "shelf" | "problem" | "results" | "over" | Place
export type Place = "play" | "frost" | "moon" | "wild"

type Beds = {
  readonly osc1: OscillatorNode
  readonly osc2: OscillatorNode
  readonly putt: OscillatorNode
  readonly filter: BiquadFilterNode
  readonly gain: GainNode
  readonly tyre: GainNode
  readonly wind: { readonly filter: BiquadFilterNode; readonly gain: GainNode }
}

/** The engine under the band: a third of what it is alone. */
const UNDER = 0.35
/** Idle: half the score's tonic, so the engine is in key. */
const IDLE = SCORE.tonic / 2
/** Seconds the band stays on its feet after a boost. */
const AFTER_BOOST = 3

const unit = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0)

export class Sound {
  private readonly band: Band | null
  private at: Mood | null = null
  private beds: Beds | null = null
  /** Clean landings in a row: the bell climbs with them. */
  private streak = 0
  private turn = 0
  private intensity = 0.15
  private danger = 0
  private work = 0
  private lastRpm = 0
  private checkpoints = 0

  constructor(band: Band | null) {
    this.band = band
  }

  static of(arcade: Arcade): Sound {
    return new Sound(Music.of(arcade, SCORE))
  }

  /** Where the game is now: only a change goes on to the score. */
  state(mood: Mood): void {
    if (mood === this.at) return
    this.at = mood
    this.band?.to(mood)
  }

  /** For what means no particular height: it turns, so nothing is the same three times running. */
  private hand(name: Effect, weight: number): void {
    this.turn = (this.turn + 1) % 5
    this.band?.sound(name, { degree: [0, 1, 0, 2, 1][this.turn] as number, weight })
  }

  /** Each frame of a run: `progress` is how far along the track. */
  frame(sim: Sim, input: number, progress = 0, dt = 1 / 60): void {
    const band = this.band
    if (!band) return
    if (sim.status !== "running" && sim.status !== "ready") {
      this.hush()
      return
    }
    const v = sim.vehicle
    const ch = sim.chassis
    const spin = (Math.abs(sim.wheels[0].w) + Math.abs(sim.wheels[1].w)) / 2
    const spinRpm = (spin * (v.wheelRadius[0] as number)) / v.topSpeed
    const speed = Math.sqrt(ch.vx * ch.vx + ch.vy * ch.vy)
    const groundRpm = speed / v.topSpeed
    const airborne = sim.wheelAir > 4
    const boosting = sim.boost > 0
    // In the air the band holds where it was.
    if (!airborne) this.intensity += (0.15 + 0.85 * unit(groundRpm) - this.intensity) * Math.min(1, dt)
    this.danger = boosting ? 1 : Math.max(0, this.danger - dt / AFTER_BOOST)
    band.set({ intensity: unit(this.intensity), danger: this.danger > 0 ? 1 : 0, progress: unit(progress) })
    const rpm = Math.min(1.5, airborne ? spinRpm : groundRpm + 0.3 * Math.max(0, spinRpm - groundRpm))
    this.drive(rpm, (input & GAS) !== 0 ? 1 : 0, Math.max(sim.slip[0], sim.slip[1]), speed, airborne, boosting)
  }

  private ensureBeds(): Beds | null {
    if (this.beds) return this.beds
    const desk = this.band?.desk()
    if (!desk) return null
    const { ctx, effects } = desk
    const out = ctx.createGain()
    out.gain.value = UNDER
    out.connect(effects)
    // Engine: a saw and a square an octave down, soft-clipped, filtered, with a putt.
    const osc1 = ctx.createOscillator()
    osc1.type = "sawtooth"
    const osc2 = ctx.createOscillator()
    osc2.type = "square"
    const shaper = ctx.createWaveShaper()
    const curve = new Float32Array(256)
    for (let i = 0; i < 256; i++) curve[i] = Math.tanh(((i / 255) * 2 - 1) * 2.2)
    shaper.curve = curve
    const filter = ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.Q.value = 2
    const gain = ctx.createGain()
    gain.gain.value = 0
    const puttGain = ctx.createGain()
    puttGain.gain.value = 0.6
    const putt = ctx.createOscillator()
    putt.type = "square"
    const puttDepth = ctx.createGain()
    puttDepth.gain.value = 0.35
    putt.connect(puttDepth).connect(puttGain.gain)
    const mix1 = ctx.createGain()
    mix1.gain.value = 0.5
    const mix2 = ctx.createGain()
    mix2.gain.value = 0.35
    osc1.connect(mix1).connect(shaper)
    osc2.connect(mix2).connect(shaper)
    shaper.connect(filter).connect(puttGain).connect(gain).connect(out)
    for (const o of [osc1, osc2, putt]) o.start()

    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 12345
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    const noise = (type: BiquadFilterType, frequency: number, q: number) => {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const f = ctx.createBiquadFilter()
      f.type = type
      f.frequency.value = frequency
      f.Q.value = q
      const g = ctx.createGain()
      g.gain.value = 0
      source.connect(f).connect(g).connect(out)
      source.start()
      return { filter: f, gain: g }
    }
    this.beds = { osc1, osc2, putt, filter, gain, tyre: noise("bandpass", 1100, 0.9).gain, wind: noise("lowpass", 500, 0.7) }
    return this.beds
  }

  /** The engine follows the wheels, tyres hiss with slip, wind rises with speed. rpm and throttle 0 to 1. */
  private drive(rpm: number, throttle: number, slip: number, speed: number, airborne: boolean, boosting: boolean): void {
    const b = this.ensureBeds()
    if (!b) return
    const at = b.osc1.context.currentTime
    const f = IDLE * (1 + rpm) + (boosting ? 12 : 0)
    b.osc1.frequency.setTargetAtTime(f, at, 0.05)
    b.osc2.frequency.setTargetAtTime(f / 2, at, 0.05)
    b.putt.frequency.setTargetAtTime(f / 4, at, 0.05)
    b.filter.frequency.setTargetAtTime(300 + rpm * 1400 + throttle * 600, at, 0.06)
    // Settled at speed the engine sinks back; it comes up when it works harder.
    this.work += (Math.abs(rpm - this.lastRpm) * 30 - this.work) * 0.03
    this.lastRpm = rpm
    b.gain.gain.setTargetAtTime(0.03 + throttle * 0.04 + rpm * 0.025 + Math.min(1, this.work) * 0.06 + (boosting ? 0.04 : 0), at, 0.12)
    const hiss = airborne ? 0 : Math.min(1, Math.max(0, (slip - 1.5) / 8))
    b.tyre.gain.setTargetAtTime(hiss * 0.12, at, 0.05)
    const w = Math.min(1, speed / 26)
    b.wind.gain.gain.setTargetAtTime(w * w * (airborne ? 0.22 : 0.09), at, 0.1)
    b.wind.filter.frequency.setTargetAtTime(300 + w * 900, at, 0.1)
  }

  /** Quiet the engine, the tyres and the wind (menus, results). The band plays on. */
  hush(): void {
    const b = this.beds
    if (!b) return
    const at = b.osc1.context.currentTime
    for (const g of [b.gain, b.tyre, b.wind.gain]) g.gain.setTargetAtTime(0, at, 0.08)
  }

  /** Something happened in a run. */
  event(event: SimEvent): void {
    const band = this.band
    if (!band) return
    switch (event.kind) {
      case "land":
        if (event.air > 0.25) band.sound("jump-land", { weight: Math.max(0.1, Math.min(1, event.impact / 14)) })
        break
      case "stunt":
        this.streak = event.perfect ? this.streak + 1 : 0
        if (event.flips > 0) band.cue(event.flips > 1 ? "flip-big" : event.back ? "flip" : "flip-front")
        if (event.perfect) band.sound("perfect", { degree: (this.streak - 1) % 10, weight: Math.min(1, 0.25 + event.air / 3) })
        break
      case "hard":
        // Wood under the thump of the landing: heard, never a scold.
        this.hand("plank", 0.9)
        break
      case "gate":
        band.cue("chest")
        break
      case "crash":
        if (event.why === "gate") {
          this.latch()
          break
        }
        this.streak = 0
        band.cue("crash")
        break
      case "respawn":
        this.respawn()
        break
      case "spring":
        this.hand("spring", 0.8)
        break
      case "boost-pad":
        this.hand("boost", 0.8)
        break
      case "plank":
        this.hand("plank", 0.5)
        break
      case "checkpoint":
        band.sound("checkpoint", { degree: this.checkpoints % 4, weight: 0.7 })
        this.checkpoints += 1
        break
      case "finish":
        // It goes on to the results by itself.
        this.at = "results"
        band.cue("finish")
        break
    }
  }

  respawn(): void {
    this.hand("respawn", 0.6)
  }

  /** One star of the results card lights: 0, 1 or 2. */
  star(which: number): void {
    this.band?.sound("star", { degree: which * 2, weight: 0.7 + which * 0.15 })
  }

  choose(): void {
    this.hand("choose", 0.5)
  }

  chest(): void {
    this.band?.cue("chest")
  }

  /** The chest stays shut: a soft wooden knock, never a buzzer. */
  latch(): void {
    this.hand("latch", 0.4)
  }
}
