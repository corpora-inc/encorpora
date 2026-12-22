// Every sound is synthesized: an engine whose pitch follows the wheels, tyre
// hiss from slip, wind from speed, and short one-shots. No audio files.
// The kit owns the AudioContext: it is suspended while paused, while sound
// is off and after time is up, so nothing here needs to watch for those.

import { GAS, type Sim, type SimEvent } from "../sim/sim.ts"

type Voice = { osc1: OscillatorNode; osc2: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; putt: OscillatorNode; puttDepth: GainNode }

const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
const note = (base: number, step: number) => base * 2 ** ((PENTATONIC[Math.min(step, PENTATONIC.length - 1)] as number) / 12)

/**
 * Where play is, for a score to follow. `play` is a run under way; how tense
 * it is comes with the actions.
 */
export type PlayState = "title" | "shelf" | "play" | "problem" | "results" | "over"

/** What happened, with how much of it (0 to 1): the size of a landing, a flip, a boost. */
export type PlayAction = "jump-land" | "flip" | "perfect" | "crash" | "respawn" | "spring" | "boost" | "plank" | "checkpoint" | "finish" | "stars" | "chest" | "latch" | "choose"

/** The one place a score listens. Speed is 0 to 1; `air` is true off the ground. */
export type Score = {
  state(state: PlayState): void
  action(action: PlayAction, weight: number): void
  drive(speed: number, air: boolean, boosting: boolean): void
}

export class Sound {
  /** The score, when there is one. */
  score: Score | null = null
  private at: PlayState | null = null
  /** Clean landings in a row, and how many one-shots have sounded: pitch climbs with one and shifts with the other. */
  private streak = 0
  private turn = 0
  private work = 0
  private lastRpm = 0
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private engine: Voice | null = null
  private tyre: { filter: BiquadFilterNode; gain: GainNode } | null = null
  private wind: { filter: BiquadFilterNode; gain: GainNode } | null = null
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean

  constructor(context: () => AudioContext | null, enabled: () => boolean) {
    this.context = context
    this.enabled = enabled
  }

  /** The context, set up on first use; null with sound off or no Web Audio. */
  private ready(): AudioContext | null {
    if (!this.enabled()) return null
    if (this.ctx) return this.ctx
    const ctx = this.context()
    if (!ctx) return null
    this.ctx = ctx
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -14
    compressor.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.7
    master.connect(compressor).connect(ctx.destination)
    this.master = master
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 12345
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    return ctx
  }

  private loopNoise(ctx: AudioContext): AudioBufferSourceNode {
    const source = ctx.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    return source
  }

  private ensureBeds(ctx: AudioContext): void {
    if (this.engine || !this.master) return
    // Engine: a saw and a square an octave down, soft-clipped, filtered, with a putt.
    const osc1 = ctx.createOscillator()
    osc1.type = "sawtooth"
    const osc2 = ctx.createOscillator()
    osc2.type = "square"
    const shaper = ctx.createWaveShaper()
    const curve = new Float32Array(256)
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 2 - 1
      curve[i] = Math.tanh(x * 2.2)
    }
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
    shaper.connect(filter).connect(puttGain).connect(gain).connect(this.master)
    osc1.start()
    osc2.start()
    putt.start()
    this.engine = { osc1, osc2, filter, gain, putt, puttDepth }

    const tyreSource = this.loopNoise(ctx)
    const tyreFilter = ctx.createBiquadFilter()
    tyreFilter.type = "bandpass"
    tyreFilter.frequency.value = 1100
    tyreFilter.Q.value = 0.9
    const tyreGain = ctx.createGain()
    tyreGain.gain.value = 0
    tyreSource.connect(tyreFilter).connect(tyreGain).connect(this.master)
    tyreSource.start()
    this.tyre = { filter: tyreFilter, gain: tyreGain }

    const windSource = this.loopNoise(ctx)
    const windFilter = ctx.createBiquadFilter()
    windFilter.type = "lowpass"
    windFilter.frequency.value = 500
    const windGain = ctx.createGain()
    windGain.gain.value = 0
    windSource.connect(windFilter).connect(windGain).connect(this.master)
    windSource.start()
    this.wind = { filter: windFilter, gain: windGain }
  }

  /** Each frame while driving. rpm and throttle 0..1; slip and speed in m/s. */
  drive(rpm: number, throttle: number, slip: number, speed: number, airborne: boolean, boosting: boolean): void {
    const ctx = this.ready()
    if (!ctx) return
    this.ensureBeds(ctx)
    const at = ctx.currentTime
    const e = this.engine
    if (e) {
      const f = 40 + rpm * 110 + (boosting ? 25 : 0)
      e.osc1.frequency.setTargetAtTime(f, at, 0.05)
      e.osc2.frequency.setTargetAtTime(f / 2, at, 0.05)
      e.putt.frequency.setTargetAtTime(f / 4, at, 0.05)
      e.filter.frequency.setTargetAtTime(300 + rpm * 1400 + throttle * 600, at, 0.06)
      // Settled at speed the engine sinks back; it comes up when it works harder.
      this.work += (Math.abs(rpm - this.lastRpm) * 30 - this.work) * 0.03
      this.lastRpm = rpm
      e.gain.gain.setTargetAtTime(0.03 + throttle * 0.04 + rpm * 0.025 + Math.min(1, this.work) * 0.06 + (boosting ? 0.04 : 0), at, 0.12)
    }
    if (this.tyre) {
      const hiss = airborne ? 0 : Math.min(1, Math.max(0, (slip - 1.5) / 8))
      this.tyre.gain.gain.setTargetAtTime(hiss * 0.12, at, 0.05)
    }
    if (this.wind) {
      const w = Math.min(1, speed / 26)
      this.wind.gain.gain.setTargetAtTime(w * w * (airborne ? 0.22 : 0.09), at, 0.1)
      this.wind.filter.frequency.setTargetAtTime(300 + w * 900, at, 0.1)
    }
  }

  /**
   * The beds for this frame of a run. On the ground the engine follows the
   * buggy's speed, and revs a little higher when the wheels spin faster than
   * the ground goes by; in the air it follows the free-spinning wheels.
   * Tyres hiss with slip, wind rises with speed.
   */
  frame(sim: Sim, input: number): void {
    const v = sim.vehicle
    const ch = sim.chassis
    if (sim.status !== "running" && sim.status !== "ready") {
      this.hush()
      return
    }
    const spin = (Math.abs(sim.wheels[0].w) + Math.abs(sim.wheels[1].w)) / 2
    const spinRpm = (spin * (v.wheelRadius[0] as number)) / v.topSpeed
    const speed = Math.sqrt(ch.vx * ch.vx + ch.vy * ch.vy)
    const groundRpm = speed / v.topSpeed
    const airborne = sim.wheelAir > 4
    const rpm = Math.min(1.5, airborne ? spinRpm : groundRpm + 0.3 * Math.max(0, spinRpm - groundRpm))
    this.score?.drive(Math.min(1, groundRpm), airborne, sim.boost > 0)
    this.drive(rpm, (input & GAS) !== 0 ? 1 : 0, Math.max(sim.slip[0], sim.slip[1]), speed, airborne, sim.boost > 0)
  }

  /** The one-shot for something that happened in a run. */
  event(event: SimEvent): void {
    switch (event.kind) {
      case "land":
        if (event.air > 0.25) {
          this.score?.action("jump-land", Math.min(1, event.impact / 14))
          this.thump(Math.min(1, event.impact / 14))
        }
        break
      case "stunt":
        this.streak = event.perfect ? this.streak + 1 : 0
        if (event.flips > 0) {
          this.score?.action("flip", Math.min(1, event.flips / 3))
          this.stunt(event.flips, event.back)
        }
        if (event.perfect) {
          this.score?.action("perfect", Math.min(1, event.air / 2.5))
          this.perfect(Math.min(1, event.air / 2.5))
        }
        break
      case "crash":
        this.streak = 0
        this.score?.action("crash", 1)
        this.crash()
        break
      case "respawn":
        this.score?.action("respawn", 1)
        this.respawn()
        break
      case "spring":
        this.score?.action("spring", 1)
        this.spring()
        break
      case "boost-pad":
        this.score?.action("boost", 1)
        this.boostPad()
        break
      case "plank":
        this.score?.action("plank", 1)
        this.plank()
        break
      case "checkpoint":
        this.score?.action("checkpoint", 1)
        this.checkpoint()
        break
      case "finish":
        this.score?.action("finish", 1)
        this.finish()
        break
    }
  }

  /** The game moved to another part of itself. */
  state(state: PlayState): void {
    if (state === this.at) return
    this.at = state
    this.score?.state(state)
  }

  /** A little up or down each time, so no sound comes the same way three times running. */
  private vary(amount: number): number {
    this.turn = (this.turn + 1) % 5
    return 1 + ([0, 1, -0.7, 0.5, -1][this.turn] as number) * amount
  }

  /** Quiet the beds (menus, results). */
  hush(): void {
    if (!this.ctx || !this.engine) return
    const at = this.ctx.currentTime
    this.engine.gain.gain.setTargetAtTime(0, at, 0.08)
    this.tyre?.gain.gain.setTargetAtTime(0, at, 0.08)
    this.wind?.gain.gain.setTargetAtTime(0, at, 0.08)
  }

  // ─── One-shots ───

  private tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay = 0, attack = 0.005): void {
    const ctx = this.ready()
    if (!ctx || !this.master) return
    const at = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(from, at)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + seconds)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(volume, at + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    osc.connect(gain).connect(this.master)
    osc.start(at)
    osc.stop(at + seconds + 0.05)
  }

  private burst(seconds: number, type: BiquadFilterType, from: number, to: number, volume: number, delay = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.master || !this.noise) return
    const at = ctx.currentTime + delay
    const source = ctx.createBufferSource()
    source.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.setValueAtTime(from, at)
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + seconds)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    source.connect(filter).connect(gain).connect(this.master)
    source.start(at, Math.random() * 0.5)
    source.stop(at + seconds + 0.05)
  }

  thump(strength: number): void {
    const s = Math.min(1, Math.max(0.1, strength))
    const v = this.vary(0.12)
    this.tone("sine", 120 * v, 42 * v, 0.16 + s * 0.12, 0.25 + s * 0.35)
    this.burst(0.12 + s * 0.1, "lowpass", 700, 120, 0.15 + s * 0.3)
  }

  crash(): void {
    const v = this.vary(0.14)
    this.burst(0.32, "lowpass", 2400 * v, 200, 0.45)
    this.tone("triangle", 420 * v, 140 * v, 0.22, 0.3)
    this.tone("square", 180, 90, 0.18, 0.08, 0.05)
  }

  spring(): void {
    const v = this.vary(0.1)
    this.tone("sine", 160 * v, 620 * v, 0.32, 0.35)
    this.tone("triangle", 320, 900, 0.24, 0.12, 0.03)
  }

  boostPad(): void {
    this.burst(0.4, "bandpass", 500, 3800 * this.vary(0.15), 0.3)
    this.tone("sawtooth", 220, 660, 0.3, 0.06)
  }

  /** A flip: a run of notes up for a backflip, down for a front flip; longer for more turns. */
  stunt(flips: number, back: boolean): void {
    const steps = Math.min(6, 2 + flips)
    const from = this.streak % 3
    for (let i = 0; i < steps; i++) {
      const f = note(523.25, from + (back ? i : steps - 1 - i))
      this.tone("triangle", f, f, 0.18, 0.16, i * 0.06)
    }
  }

  /** A clean landing: one bell, softer for a small jump, a step higher for each in a row. */
  perfect(size: number): void {
    const f = note(659.25, (this.streak - 1) % 8) * this.vary(0.003)
    const loud = 0.07 + size * 0.13
    this.tone("sine", f, f, 0.3 + size * 0.25, loud)
    this.tone("sine", f * 1.5, f * 1.5, 0.25 + size * 0.15, loud / 2, 0.04)
  }

  finish(): void {
    const base = 392
    const steps = [0, 2, 4, 5]
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i] as number
      this.tone("triangle", note(base, step), note(base, step), 0.32, 0.2, i * 0.09)
    }
    this.tone("sine", note(base, 7), note(base, 7), 0.7, 0.16, 0.36)
    this.burst(0.6, "highpass", 4000, 9000, 0.08, 0.36)
  }

  /** The results card's stars, one after another, scheduled on the audio clock in one call. */
  stars(count: number): void {
    this.score?.action("stars", count / 3)
    for (let i = 0; i < count; i++) {
      const f = note(659.25, i * 2)
      const at = 0.26 + i * 0.22
      this.tone("sine", f, f, 0.4, 0.22, at)
      this.tone("triangle", f * 2, f * 2, 0.2, 0.06, at + 0.02)
    }
  }

  plank(): void {
    this.burst(0.18, "bandpass", 700 * this.vary(0.25), 300, 0.22)
    this.tone("square", 110, 70, 0.12, 0.05)
  }

  checkpoint(): void {
    this.tone("triangle", 784, 784, 0.16, 0.16)
    this.tone("triangle", 1046.5, 1046.5, 0.26, 0.16, 0.1)
  }

  click(): void {
    this.score?.action("choose", 0.3)
    const v = this.vary(0.06)
    this.tone("triangle", 880 * v, 660 * v, 0.06, 0.1)
  }

  chest(): void {
    this.score?.action("chest", 1)
    for (let i = 0; i < 6; i++) this.tone("sine", note(587.33, i), note(587.33, i), 0.25, 0.12, i * 0.05)
    this.burst(0.5, "highpass", 3000, 8000, 0.06, 0.1)
  }

  /** The chest stays shut: a soft wooden knock, never a buzzer. */
  latch(): void {
    this.score?.action("latch", 0.3)
    this.tone("triangle", 220, 160, 0.12, 0.08)
    this.burst(0.08, "lowpass", 900, 300, 0.05)
  }

  respawn(): void {
    const v = this.vary(0.1)
    this.tone("sine", 300 * v, 900 * v, 0.18, 0.12)
  }
}
