/**
 * Every sound is synthesized at runtime. There are no audio files.
 *
 * Three constraints shape the whole kit:
 *  1. **Transient / body / tail.** A sound with only a body is a beep, and a
 *     child hears four hundred of these a minute.
 *  2. **Pitch variation on every voice.** The single fastest way to make a
 *     game unbearable is a hit sound that is byte-identical 8000 times.
 *  3. **Voice limiting.** A horde survivor kills 40 things in a second. An
 *     unlimited kit produces a wall of mud and blows the audio thread.
 *
 * Sound never carries information alone — every cue here has a visual twin.
 */

import { answer, type Band } from "./band.ts"
import type { ScoreAct, ScoreEvent, ScoreState } from "./score.ts"
import { createSafetyBus } from "../../../../packs/shared/game-audio/index.ts"

type Voice =
  | "hit" | "kill" | "killBig" | "pickup" | "levelup" | "card"
  | "coreOpen" | "answerRight" | "answerWrong" | "overcharge" | "nova"
  | "hurt" | "death" | "riftOpen" | "revive" | "tick" | "warn" | "evolve" | "sealHolds"
  | "press" | "shot" | "turn" | "treasure" | "vent" | "wish" | "chime" | "guardian" | "cleared" | "dive"

const PENT = [0, 2, 4, 7, 9]
const REVIVES = [[0, 7, 12, 16, 19, 24, 28, 31], [0, 5, 9, 12, 17, 21, 24, 29], [2, 7, 11, 14, 19, 23, 26, 31]] as const
const LEVEL_UPS = [[0, 4, 7, 12, 16], [0, 7, 9, 12, 19], [2, 7, 11, 14, 19], [0, 5, 9, 12, 17], [4, 7, 12, 16, 21]] as const

export class Audio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private bus!: DynamicsCompressorNode
  private noise!: AudioBuffer
  private padGain!: GainNode
  private padFilter!: BiquadFilterNode
  private padOscs: OscillatorNode[] = []
  private frameVoices = 0
  private lastAt: Partial<Record<Voice, number>> = {}
  enabled = true
  private started = false
  private pickupStep = 0
  private pickupAt = 0
  /** Turns of a phrase, so none is the same three times running. */
  private turns: Partial<Record<Voice, number>> = {}
  private hearers = new Set<(event: ScoreEvent) => void>()
  /**
   * A context the host owns and pauses (the arcade), instead of one of our
   * own. Then the host alone starts and suspends it: this class never calls
   * `resume`, and never closes it.
   */
  private borrow: (() => AudioContext | null) | null

  /** The arcade's band. With one, every sound is its: this class makes none, and builds no drone. */
  private readonly band: Band | null

  constructor(borrow: (() => AudioContext | null) | null = null, band: Band | null = null) {
    this.borrow = borrow
    this.band = band
    if (band) this.listen(answer(band))
  }

  /** Must be called from a user gesture on iOS; safe to call repeatedly. */
  async init(): Promise<void> {
    if (this.band) return
    if (this.ctx) {
      if (!this.borrow && this.ctx.state === "suspended") await this.ctx.resume().catch(() => {})
      return
    }
    let ctx: AudioContext
    if (this.borrow) {
      const lent = this.borrow()
      if (!lent) return
      ctx = lent
    } else {
      const Ctor: typeof AudioContext =
        window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return
      ctx = new Ctor({ latencyHint: "interactive" })
    }
    this.ctx = ctx

    this.bus = ctx.createDynamicsCompressor()
    this.bus.threshold.value = -18
    this.bus.knee.value = 24
    this.bus.ratio.value = 8
    this.bus.attack.value = 0.003
    this.bus.release.value = 0.16

    this.master = ctx.createGain()
    this.master.gain.value = 0.62
    this.bus.connect(this.master)
    // The last thing between this game and a child's ears. Everything the
    // pack makes now passes a limiter and a hard -1 dBFS ceiling instead of
    // going straight to the output. See packs/shared/game-audio/.
    const safety = createSafetyBus(ctx)
    this.master.connect(safety.input)

    // One reusable noise table — allocating a buffer per shot is a stutter.
    const n = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate)
    const d = n.getChannelData(0)
    let s = 0
    for (let i = 0; i < d.length; i++) {
      s = s * 0.86 + (Math.random() * 2 - 1) * 0.42
      d[i] = s
    }
    this.noise = n

    this.buildPad()
    if (!this.borrow && ctx.state === "suspended") await ctx.resume().catch(() => {})
  }

  private buildPad(): void {
    const ctx = this.ctx!
    this.padFilter = ctx.createBiquadFilter()
    this.padFilter.type = "lowpass"
    this.padFilter.frequency.value = 260
    this.padFilter.Q.value = 1.4
    this.padGain = ctx.createGain()
    this.padGain.gain.value = 0
    this.padFilter.connect(this.padGain)
    this.padGain.connect(this.bus)

    // A slowly beating drone: the abyss has a pulse.
    for (const [f, det, type] of [
      [55, 0, "sawtooth"], [55.4, 0, "sawtooth"], [82.5, 0, "triangle"], [110, 6, "sine"],
    ] as [number, number, OscillatorType][]) {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = f
      o.detune.value = det
      const g = ctx.createGain()
      g.gain.value = 0.24
      o.connect(g)
      g.connect(this.padFilter)
      // Slow independent drift keeps it from ever locking into a beat.
      const lfo = ctx.createOscillator()
      lfo.type = "sine"
      lfo.frequency.value = 0.031 + Math.random() * 0.06
      const la = ctx.createGain()
      la.gain.value = 3.2
      lfo.connect(la)
      la.connect(o.detune)
      lfo.start()
      o.start()
      this.padOscs.push(o, lfo)
    }
  }

  /** 0..1 — how deep the run has gone. Opens the filter and lifts the bed. */
  setIntensity(v: number): void {
    if (!this.ctx || !this.enabled) return
    const t = this.ctx.currentTime
    this.padGain.gain.setTargetAtTime(0.05 + v * 0.11, t, 1.2)
    this.padFilter.frequency.setTargetAtTime(220 + v * 900, t, 1.6)
  }

  /** Ducks the bed hard — used for the level-up freeze and the Rift. */
  duck(amount: number, seconds = 0.25): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setTargetAtTime(0.62 * amount, t, 0.05)
    this.master.gain.setTargetAtTime(0.62, t + seconds, 0.22)
  }

  frame(): void {
    this.frameVoices = 0
  }

  /* ------------------------------------------------------- the score's seam */

  /** Hear every state and action, for a score to follow. Returns an unsubscribe. */
  listen(fn: (event: ScoreEvent) => void): () => void {
    this.hearers.add(fn)
    return () => this.hearers.delete(fn)
  }

  /** How the play is going, for the band: how full the water is, how little life is left, how deep. Each 0 to 1. */
  feel(crowd: number, danger: number, deep: number): void {
    this.band?.set({ intensity: Math.min(1, crowd), danger: Math.min(1, Math.max(0, danger)), progress: deep })
  }

  /** The state play is in now. Said when it changes; no sound of its own. */
  state(state: ScoreState, water: number, depth: number): void {
    for (const fn of this.hearers) fn({ kind: "state", state, water, depth })
  }

  private act(act: ScoreAct, weight: number, pitch = 0.5): void {
    if (this.hearers.size > 0) for (const fn of this.hearers) fn({ kind: "act", act, weight, pitch })
  }

  /** The next of `n` ways to say it. */
  private turn_(v: Voice, n: number): number {
    const next = ((this.turns[v] ?? -1) + 1 + Math.floor(Math.random() * (n - 1))) % n
    this.turns[v] = next
    return next
  }

  setEnabled(on: boolean): void {
    this.enabled = on
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.62 : 0, this.ctx.currentTime, 0.05)
  }

  private gate(v: Voice, budget: number, minGapMs: number): boolean {
    if (!this.ctx || !this.enabled) return false
    if (!this.started) return false
    if (this.frameVoices >= budget) return false
    const now = performance.now()
    const last = this.lastAt[v] ?? -1e9
    if (now - last < minGapMs) return false
    this.lastAt[v] = now
    this.frameVoices++
    return true
  }

  markStarted(): void {
    this.started = true
  }

  /* ------------------------------------------------------------ builders */

  private env(g: GainNode, t: number, a: number, d: number, peak: number, sustain = 0, hold = 0): void {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a)
    if (hold > 0 && sustain > 0) {
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, sustain), t + a + d * 0.35)
      g.gain.setValueAtTime(Math.max(0.0002, sustain), t + a + d * 0.35 + hold)
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + hold)
    } else {
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
    }
  }

  private tone(
    t: number, type: OscillatorType, f0: number, f1: number,
    a: number, d: number, peak: number, dest?: AudioNode,
  ): void {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + a + d)
    const g = ctx.createGain()
    this.env(g, t, a, d, peak)
    o.connect(g)
    g.connect(dest ?? this.bus)
    o.start(t)
    o.stop(t + a + d + 0.03)
  }

  private burst(
    t: number, type: BiquadFilterType, f0: number, f1: number,
    a: number, d: number, peak: number, q = 1,
  ): void {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.playbackRate.value = 0.7 + Math.random() * 0.7
    const bq = ctx.createBiquadFilter()
    bq.type = type
    bq.Q.value = q
    bq.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) bq.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + a + d)
    const g = ctx.createGain()
    this.env(g, t, a, d, peak)
    src.connect(bq)
    bq.connect(g)
    g.connect(this.bus)
    src.start(t, Math.random() * 0.2)
    src.stop(t + a + d + 0.03)
  }

  /* -------------------------------------------------------------- voices */

  hit(): void {
    this.act("hit", 0.2)
    if (!this.gate("hit", 5, 14)) return
    const t = this.ctx!.currentTime
    const p = 1 + (Math.random() - 0.5) * 0.5
    this.burst(t, "highpass", 2200 * p, 900 * p, 0.001, 0.035, 0.055)
    this.tone(t, "triangle", 720 * p, 380 * p, 0.001, 0.045, 0.045)
  }

  /** `pitch` 0 to 1: a small creature wakes high, a big one low. */
  kill(pitch = 0.5): void {
    this.act("wake", 1 - pitch, pitch)
    if (!this.gate("kill", 6, 11)) return
    const t = this.ctx!.currentTime
    const p = (0.72 + pitch * 0.56) * (0.86 + Math.random() * 0.3)
    this.burst(t, "bandpass", 1500 * p, 380 * p, 0.001, 0.07, 0.075, 1.4)
    this.tone(t, "sine", 300 * p, 96 * p, 0.001, 0.085, 0.06)
  }

  killBig(): void {
    this.act("guardian-home", 1, 0.2)
    if (!this.gate("killBig", 8, 60)) return
    const t = this.ctx!.currentTime
    const p = 0.9 + Math.random() * 0.25
    this.burst(t, "lowpass", 2400, 180, 0.002, 0.34, 0.2, 0.8)
    this.tone(t, "sine", 150 * p, 42, 0.003, 0.5, 0.3)
    this.tone(t, "triangle", 420 * p, 210 * p, 0.004, 0.34, 0.09)
    this.tone(t, "sine", 1260 * p, 1180 * p, 0.004, 0.7, 0.05)
  }

  pickup(): void {
    this.act("gem", 0.2, (this.pickupStep % 12) / 11)
    if (!this.gate("pickup", 4, 26)) return
    const t = this.ctx!.currentTime
    // A run of gems climbs a pentatonic ladder; a pause starts it again, a step off where it began.
    this.pickupStep = t - this.pickupAt > 0.9 ? Math.floor(Math.random() * 4) : (this.pickupStep + 1) % 12
    this.pickupAt = t
    const oct = Math.floor(this.pickupStep / PENT.length)
    const semis = PENT[this.pickupStep % PENT.length] + oct * 12
    const f = 660 * Math.pow(2, semis / 12)
    this.tone(t, "triangle", f, f, 0.001, 0.075, 0.05)
    this.tone(t, "sine", f * 2, f * 2, 0.001, 0.05, 0.022)
  }

  levelup(): void {
    this.act("level", 0.7, 0.6)
    if (!this.gate("levelup", 12, 200)) return
    const t = this.ctx!.currentTime
    // Five ways up the same ladder, so the sixth level does not sound like the fifth.
    const way = this.turn_("levelup", LEVEL_UPS.length)
    ;(LEVEL_UPS[way] as readonly number[]).forEach((s, i) => {
      const f = 330 * Math.pow(2, s / 12)
      this.tone(t + i * (0.045 + way * 0.006), "triangle", f, f, 0.006, 0.55, 0.075)
    })
    this.burst(t, "highpass", 600, 6000, 0.02, 0.5, 0.05)
    this.tone(t, "sine", 90, 55, 0.004, 0.45, 0.2)
  }

  card(): void {
    this.act("card", 0.4)
    if (!this.gate("card", 8, 40)) return
    const t = this.ctx!.currentTime
    const p = [1, 1.12, 0.89, 1.26][this.turn_("card", 4)] as number
    this.burst(t, "bandpass", 1800 * p, 700, 0.001, 0.06, 0.1, 2.4)
    this.tone(t, "square", 180 * p, 130 * p, 0.001, 0.07, 0.035)
  }

  tick(): void {
    this.act("tick", 0.2)
    if (!this.gate("tick", 4, 30)) return
    const t = this.ctx!.currentTime
    this.burst(t, "highpass", 4200, 3000, 0.0008, 0.02, 0.03)
  }

  warn(): void {
    this.act("tide", 0.6, 0.2)
    if (!this.gate("warn", 10, 220)) return
    const t = this.ctx!.currentTime
    this.tone(t, "sawtooth", 132, 118, 0.02, 0.42, 0.055)
    this.tone(t, "sine", 66, 58, 0.02, 0.5, 0.1)
  }

  coreOpen(): void {
    this.act("core", 0.6, 0.7)
    if (!this.gate("coreOpen", 12, 400)) return
    const t = this.ctx!.currentTime
    this.tone(t, "sine", 55, 110, 0.35, 0.9, 0.16)
    this.tone(t, "triangle", 440, 660, 0.3, 1.0, 0.05)
    this.burst(t, "bandpass", 400, 3200, 0.4, 0.9, 0.045, 3)
  }

  answerRight(): void {
    this.act("right", 0.8, 0.8)
    if (!this.gate("answerRight", 16, 120)) return
    const t = this.ctx!.currentTime
    ;[0, 7, 12, 19, 24].forEach((s, i) => {
      const f = 392 * Math.pow(2, s / 12)
      this.tone(t + i * 0.03, "triangle", f, f, 0.004, 0.6, 0.085)
    })
    this.tone(t, "sine", 110, 220, 0.01, 0.5, 0.22)
    this.burst(t, "highpass", 900, 9000, 0.006, 0.42, 0.07)
  }

  answerWrong(): void {
    if (!this.gate("answerWrong", 12, 120)) return
    const t = this.ctx!.currentTime
    // Dull and physical, never a buzzer. Being wrong is not the loud moment.
    this.tone(t, "sine", 150, 84, 0.004, 0.3, 0.17)
    this.tone(t, "triangle", 149, 82, 0.004, 0.26, 0.07)
    this.burst(t, "lowpass", 900, 220, 0.003, 0.2, 0.09)
  }

  /**
   * The arcade's cache stays sealed, or the dark holds: a heavy lid settling
   * back, low and soft. Nothing a child would hear as a wrong-answer buzzer.
   */
  sealHolds(): void {
    this.act("seal-holds", 0.3, 0.2)
    if (!this.gate("sealHolds", 12, 300)) return
    const t = this.ctx!.currentTime
    this.tone(t, "sine", 196, 98, 0.01, 0.55, 0.14)
    this.tone(t + 0.04, "triangle", 294, 247, 0.02, 0.5, 0.035)
    this.burst(t, "lowpass", 700, 160, 0.004, 0.32, 0.08)
  }

  overcharge(): void {
    this.act("sun", 0.9, 0.8)
    if (!this.gate("overcharge", 20, 300)) return
    const t = this.ctx!.currentTime
    this.tone(t, "sawtooth", 110, 880, 0.18, 0.5, 0.08)
    this.tone(t, "sine", 55, 40, 0.02, 1.1, 0.32)
    this.burst(t, "highpass", 300, 11000, 0.16, 0.7, 0.1)
    ;[0, 5, 12].forEach((s, i) => this.tone(t + 0.18 + i * 0.05, "triangle", 523 * Math.pow(2, s / 12), 0, 0.005, 0.9, 0.07))
  }

  nova(): void {
    this.act("burst", 1, 0.3)
    if (!this.gate("nova", 20, 200)) return
    const t = this.ctx!.currentTime
    this.tone(t, "sine", 120, 28, 0.004, 1.3, 0.42)
    this.burst(t, "lowpass", 9000, 120, 0.004, 0.85, 0.26, 0.6)
    this.burst(t, "highpass", 2000, 14000, 0.02, 0.6, 0.08)
  }

  /** `life` 0 to 1: the less there is, the higher and thinner it sounds. */
  hurt(life = 1): void {
    this.act("hurt", 1 - life, 1 - life)
    if (!this.gate("hurt", 10, 180)) return
    const t = this.ctx!.currentTime
    const p = (1 + (1 - life) * 0.7) * (0.94 + Math.random() * 0.12)
    this.tone(t, "sine", 190 * p, 60 * p, 0.002, 0.24, 0.24)
    this.burst(t, "lowpass", 1400, 200, 0.002, 0.2, 0.14)
  }

  evolve(): void {
    this.act("seal-opens", 0.9, 0.8)
    if (!this.gate("evolve", 20, 400)) return
    const t = this.ctx!.currentTime
    this.tone(t, "sawtooth", 220, 1760, 0.3, 0.35, 0.07)
    ;[0, 4, 7, 11, 14].forEach((s, i) => this.tone(t + 0.25 + i * 0.04, "triangle", 523 * Math.pow(2, s / 12), 0, 0.005, 1.0, 0.075))
    this.tone(t + 0.25, "sine", 65, 44, 0.01, 1.2, 0.3)
  }

  death(): void {
    this.act("fall", 1, 0.1)
    if (!this.gate("death", 24, 400)) return
    const t = this.ctx!.currentTime
    const p = [1, 1.19, 0.84][this.turn_("death", 3)] as number
    this.tone(t, "sawtooth", 220 * p, 30, 0.01, 1.5, 0.14)
    this.tone(t, "sine", 110 * p, 24, 0.01, 1.8, 0.24)
    this.burst(t, "lowpass", 5000 * p, 90, 0.02, 1.4, 0.13, 0.7)
  }

  riftOpen(): void {
    if (!this.gate("riftOpen", 24, 500)) return
    const t = this.ctx!.currentTime
    this.tone(t, "sine", 44, 66, 0.6, 2.2, 0.2)
    this.tone(t, "triangle", 330, 494, 0.8, 2.0, 0.045)
    this.burst(t, "bandpass", 200, 1800, 0.9, 1.8, 0.05, 4)
  }

  revive(): void {
    this.act("revive", 1, 0.9)
    if (!this.gate("revive", 30, 300)) return
    const t = this.ctx!.currentTime
    ;(REVIVES[this.turn_("revive", REVIVES.length)] as readonly number[]).forEach((s, i) => {
      const f = 262 * Math.pow(2, s / 12)
      this.tone(t + i * 0.045, "triangle", f, f, 0.004, 0.85, 0.085)
    })
    this.tone(t, "sine", 55, 110, 0.02, 1.6, 0.34)
    this.burst(t, "highpass", 400, 13000, 0.1, 1.1, 0.1)
  }

  /* ---- the arcade's own ---- */

  /** A button on the shelf or a card in focus. */
  press(): void {
    this.act("press", 0.1)
    if (!this.gate("press", 6, 40)) return
    const t = this.ctx!.currentTime
    const f = 620 * ([1, 1.125, 1.25, 1.5][this.turn_("press", 4)] as number)
    this.tone(t, "sine", f, f * 1.06, 0.002, 0.07, 0.07)
  }

  dive(): void {
    this.act("dive", 0.5)
    if (!this.gate("dive", 12, 300)) return
    const t = this.ctx!.currentTime
    const p = 0.9 + Math.random() * 0.25
    this.burst(t, "bandpass", 2600 * p, 260, 0.01, 0.5, 0.13, 0.8)
    for (let i = 0; i < 5; i++) this.tone(t + 0.12 + i * 0.07, "sine", 260 * p * (1 + i * 0.22), 420 * p * (1 + i * 0.22), 0.004, 0.09, 0.05)
  }

  /** A comet leaves the hand. */
  shot(): void {
    this.act("shot", 0.3, 0.7)
    if (!this.gate("shot", 5, 60)) return
    const t = this.ctx!.currentTime
    const p = 0.9 + Math.random() * 0.25
    this.tone(t, "triangle", 420 * p, 880 * p, 0.01, 0.2, 0.05)
  }

  /** The current changes its mind. */
  turn(): void {
    this.act("turn", 0.2, 0.3)
    if (!this.gate("turn", 6, 500)) return
    const t = this.ctx!.currentTime
    this.burst(t, "bandpass", 320 + Math.random() * 120, 900, 0.35, 0.8, 0.09, 1.6)
  }

  treasure(): void {
    this.act("treasure", 0.7, 0.8)
    if (!this.gate("treasure", 14, 300)) return
    const t = this.ctx!.currentTime
    this.burst(t, "bandpass", 700, 300, 0.004, 0.14, 0.14, 2)
    const base = 523 * ([1, 1.122, 0.891][this.turn_("treasure", 3)] as number)
    for (let i = 0; i < 6; i++) this.tone(t + 0.1 + i * 0.05, "sine", base * Math.pow(2, (PENT[i % 5]! + 12 * Math.floor(i / 5)) / 12), base, 0.002, 0.22, 0.05)
  }

  vent(): void {
    this.act("vent", 0.6, 0.2)
    if (!this.gate("vent", 8, 90)) return
    const t = this.ctx!.currentTime
    const p = 0.85 + Math.random() * 0.3
    this.burst(t, "lowpass", 1500 * p, 160, 0.004, 0.36, 0.17, 0.8)
    this.tone(t, "sine", 105 * p, 48, 0.004, 0.3, 0.16)
  }

  wish(): void {
    this.act("wish", 0.8, 0.9)
    if (!this.gate("wish", 20, 400)) return
    const t = this.ctx!.currentTime
    ;[0, 7, 14, 19].forEach((s, i) => this.tone(t + i * 0.09, "sine", 587 * Math.pow(2, s / 12), 587 * Math.pow(2, s / 12), 0.003, 0.7, 0.08))
  }

  chime(): void {
    this.act("chime", 0.4, 0.8)
    if (!this.gate("chime", 8, 120)) return
    const t = this.ctx!.currentTime
    const f = 880 * Math.pow(2, (PENT[this.turn_("chime", 5)] as number) / 12)
    this.tone(t, "sine", f, f, 0.002, 0.8, 0.07)
    this.tone(t, "sine", f * 2.76, f * 2.76, 0.002, 0.3, 0.022)
  }

  /** Something large turns over: two low calls and a breath. */
  guardian(): void {
    this.act("guardian-comes", 1, 0.1)
    if (!this.gate("guardian", 16, 600)) return
    const t = this.ctx!.currentTime
    const p = [1, 0.89, 1.12][this.turn_("guardian", 3)] as number
    this.tone(t, "triangle", 98 * p, 131 * p, 0.12, 0.6, 0.2)
    this.tone(t + 0.62, "triangle", 131 * p, 87 * p, 0.1, 0.9, 0.2)
    this.burst(t, "bandpass", 180, 460, 0.3, 1.1, 0.1, 2)
  }

  cleared(): void {
    this.act("cleared", 1, 0.9)
    if (!this.gate("cleared", 24, 400)) return
    const t = this.ctx!.currentTime + 0.28
    ;[0, 4, 7, 12, 11, 12, 19].forEach((s, i) => this.tone(t + i * 0.11, "triangle", 392 * Math.pow(2, s / 12), 392 * Math.pow(2, s / 12), 0.005, 0.5, 0.085))
  }

  destroy(): void {
    this.hearers.clear()
    this.band?.stop()
    for (const o of this.padOscs) { try { o.stop() } catch { /* already stopped */ } }
    this.padOscs.length = 0
    if (this.borrow) this.master?.disconnect()
    else this.ctx?.close().catch(() => {})
    this.ctx = null
  }
}
