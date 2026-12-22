// Every sound is made here; there are no audio files. Frogs croak (a buzz
// opened and shut by two throat filters), pads knock like a hollow log, water
// plips. Hops in one turn climb a scale, so a long one is a tune. Under it a
// slow kalimba wanders, in each pond's own scale, quieter while a rival
// thinks. The kit owns the AudioContext: suspended while paused, while sound
// is off, and after time is up.

//
// One seam for a score: `scene` is told what is going on (scene.ts says which
// states there are), and every action goes through `cue` with its weight and
// its step of the pond's scale. Whatever plays music listens there.

import type { BotId } from "../core/bots.ts"
import { type Act, type Cue, QUIET_SCENE, type Scene } from "./scene.ts"

const PENTA = [0, 2, 4, 7, 9]
/** A little either side of 1, so nothing sounds the same three times running. */
const near = (by: number) => 1 + (Math.random() - 0.5) * 2 * by
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
/** A step of a five-note scale from a root, climbing octaves. */
const step = (root: number, n: number, scale: readonly number[] = PENTA) => root + 12 * Math.floor(n / scale.length) + (scale[((n % scale.length) + scale.length) % scale.length] as number)

/** Each pond's root and scale. */
const PONDS: Record<string, { root: number; scale: readonly number[]; gap: number }> = {
  morning: { root: 60, scale: [0, 2, 4, 7, 9], gap: 0.62 },
  lotus: { root: 62, scale: [0, 2, 5, 7, 9], gap: 0.7 },
  rain: { root: 57, scale: [0, 3, 5, 7, 10], gap: 0.78 },
  maple: { root: 58, scale: [0, 2, 3, 7, 9], gap: 0.7 },
  spring: { root: 64, scale: [0, 2, 4, 7, 11], gap: 0.55 },
  snow: { root: 65, scale: [0, 2, 4, 6, 9], gap: 0.85 },
  dusk: { root: 59, scale: [0, 2, 3, 7, 10], gap: 0.76 },
  bamboo: { root: 63, scale: [0, 2, 5, 7, 10], gap: 0.66 },
  aurora: { root: 61, scale: [0, 2, 3, 7, 8], gap: 0.8 },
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
  private ctx: AudioContext | null = null
  private out: GainNode | null = null
  private echo: GainNode | null = null
  private music: GainNode | null = null
  private noise: AudioBuffer | null = null
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean
  // The kalimba.
  private pond = "morning"
  private wait = 1
  private at = 4
  private beat = 0
  private level = 0.5
  private now: Scene = QUIET_SCENE
  private readonly lastOf = new Map<string, number>()
  /** Told of every action as it sounds. */
  onCue: (cue: Cue, scene: Scene) => void = () => {}

  constructor(context: () => AudioContext | null, enabled: () => boolean) {
    this.context = context
    this.enabled = enabled
  }

  private ready(): AudioContext | null {
    if (!this.enabled()) return null
    if (this.ctx) return this.ctx
    const ctx = this.context()
    if (!ctx) return null
    this.ctx = ctx
    const press = ctx.createDynamicsCompressor()
    press.threshold.value = -15
    press.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.62
    master.connect(press).connect(ctx.destination)
    this.out = master
    // A soft echo off the far bank.
    const echo = ctx.createGain()
    echo.gain.value = 0.26
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.23
    const again = ctx.createGain()
    again.gain.value = 0.32
    const dull = ctx.createBiquadFilter()
    dull.type = "lowpass"
    dull.frequency.value = 1900
    echo.connect(delay).connect(dull).connect(again).connect(delay)
    dull.connect(master)
    this.echo = echo
    const music = ctx.createGain()
    music.gain.value = 0.5
    music.connect(master)
    music.connect(echo)
    this.music = music
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 90210
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    return ctx
  }

  // ─── What a score needs to know ────────────────────────────────────────────

  /** What is going on now. Called every frame; cheap. */
  scene(next: Scene): void {
    this.now = next
  }

  private cue(act: Act, weight = 0.5, step = 0, side: 1 | -1 | 0 = 1): void {
    this.onCue({ act, weight, step, side }, this.now)
  }

  /** One of several ways, never the same twice running. */
  private way<T>(name: string, list: readonly T[]): T {
    let i = Math.floor(Math.random() * list.length)
    if (i === this.lastOf.get(name)) i = (i + 1) % list.length
    this.lastOf.set(name, i)
    return list[i] as T
  }

  // ─── Building blocks ───────────────────────────────────────────────────────

  private tone(type: OscillatorType, from: number, to: number, when: number, length: number, level: number, wet = false, into: AudioNode | null = this.out): void {
    const ctx = this.ready()
    if (!ctx || !(into ?? this.out)) return
    const t = ctx.currentTime + when
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(from, t)
    if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.006)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(env)
    env.connect((into ?? this.out) as AudioNode)
    if (wet && this.echo) env.connect(this.echo)
    o.start(t)
    o.stop(t + length + 0.03)
  }

  private hiss(type: BiquadFilterType, from: number, to: number, when: number, length: number, level: number, q = 1): void {
    const ctx = this.ready()
    if (!ctx || !this.out || !this.noise) return
    const t = ctx.currentTime + when
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + Math.min(0.012, length / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(f).connect(env).connect(this.out)
    src.start(t, Math.random() * 0.5)
    src.stop(t + length + 0.03)
  }

  /** A plucked tine: a sine and a short high partial. */
  private tine(freq: number, when: number, level: number, length = 0.7, into: AudioNode | null = null): void {
    const high = freq * 5.4 * near(0.02)
    this.tone("sine", freq, freq, when, length * near(0.12), level * near(0.1), into === null, into)
    this.tone("sine", high, high, when, 0.05, level * 0.3 * near(0.3), false, into)
  }

  /** A croak: a buzz through a throat that opens and shuts. */
  private ribbit(pitch: number, when: number, level: number, long = 0.12): void {
    const ctx = this.ready()
    if (!ctx || !this.out) return
    const t = ctx.currentTime + when
    const o = ctx.createOscillator()
    o.type = "sawtooth"
    o.frequency.setValueAtTime(pitch, t)
    o.frequency.linearRampToValueAtTime(pitch * 1.35, t + long)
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
    o.connect(gate).connect(throat).connect(env)
    env.connect(this.out)
    if (this.echo) env.connect(this.echo)
    o.start(t)
    purr.start(t)
    o.stop(t + long + 0.06)
    purr.stop(t + long + 0.06)
  }

  // ─── Play ──────────────────────────────────────────────────────────────────

  private get key(): { root: number; scale: readonly number[]; gap: number } {
    return PONDS[this.pond] ?? (PONDS["morning"] as { root: number; scale: readonly number[]; gap: number })
  }

  /** A frog comes up into the hand: a rising chirp. */
  pick(side: 1 | -1): void {
    this.cue("pick", 0.3, 0, side)
    const f = (side === 1 ? 330 : 220) * near(0.06)
    this.tone("triangle", f, f * 1.42, 0, 0.07, 0.12)
    this.ribbit(side === 1 ? 210 + Math.random() * 40 : 104 + Math.random() * 14, 0.01, 0.1, 0.05)
  }

  /** And goes back down: the chirp, falling. */
  down(): void {
    this.cue("down", 0.2)
    const f = 440 * near(0.06)
    this.tone("triangle", f, f * 0.66, 0, 0.08, 0.1)
    this.drop(0.04, 0.04)
  }

  /** A hop must be taken: two knocks and a croak from whoever can. */
  call(): void {
    this.cue("call", 0.6, 2)
    const { root, scale } = this.key
    const f = 190 * near(0.04)
    this.tone("sine", f * 1.6, f, 0, 0.09, 0.2)
    this.tone("sine", f * 1.9, f * 1.2, 0.11, 0.09, 0.22)
    this.tine(hz(step(root + 12, this.way("call", [2, 3, 4]), scale)), 0.12, 0.09, 0.5)
    this.ribbit(200 + Math.random() * 50, 0.24, 0.11, 0.07)
  }

  /** Taking off: higher with each hop of a turn. */
  leap(side: 1 | -1, n: number): void {
    this.cue("leap", 0.4, n, side)
    const f = (side === 1 ? 260 : 170) * (1 + n * 0.12) * near(0.035)
    this.tone("triangle", f, f * 2.1, 0, 0.16, 0.13)
    this.hiss("bandpass", 700 * near(0.15), 2400 * near(0.15), 0, 0.13, 0.05, 1.3)
  }

  /** Landing on a pad: a hollow knock and a drop of water. The near bank's pads are lower than the far one's. */
  land(side: 1 | -1, far = 0.5, heavy = false): void {
    this.cue("land", heavy ? 0.9 : 0.5, 0, side)
    const f = (side === 1 ? 138 : 98) * (1 + far * 0.24) * near(0.03) * (heavy ? 0.86 : 1)
    this.tone("sine", f * 1.7, f, 0, 0.12 + (heavy ? 0.06 : 0), 0.34)
    this.hiss("lowpass", 1200 * near(0.2), 260, 0, 0.09, 0.12)
    this.drop(0.045, 0.07)
  }

  private drop(when: number, level: number): void {
    const f = 700 + Math.random() * 500
    this.tone("sine", f, f * 1.9, when, 0.07, level, true)
  }

  /** Over a frog: the n-th of this turn sings the n-th note. */
  over(side: 1 | -1, n: number): void {
    this.cue("hop", Math.min(1, 0.4 + n * 0.2), n * 2 + 2, side)
    const { root, scale } = this.key
    if (side === 1) {
      this.tine(hz(step(root + 12, n * 2 + 2, scale)), 0, 0.2, 0.8)
      if (n > 0) this.tine(hz(step(root + 12, n * 2 + 4, scale)), 0.05 * near(0.3), 0.13, 0.8)
      if (n > 1) this.tine(hz(step(root + 24, n + 2, scale)), 0.1, 0.09, 0.9)
    } else this.tine(hz(step(root, 4 - Math.min(4, n), scale)), 0, 0.17, 0.6)
  }

  /** A hopped frog goes in. */
  splash(big: boolean): void {
    this.cue("splash", big ? 0.8 : 0.5)
    const f = near(0.12)
    this.hiss("bandpass", 2200 * f, 380 * f, 0, big ? 0.42 : 0.3, big ? 0.24 : 0.17, 0.8)
    this.tone("sine", 260 * f, 90 * f, 0, 0.16, 0.2)
    for (let i = 0; i < 3; i++) this.drop(0.1 + i * 0.07 + Math.random() * 0.04, 0.05)
  }

  /** Climbing onto the log to dry. */
  dry(): void {
    this.cue("dry", 0.2)
    const f = 520 * near(0.08)
    this.tone("triangle", f, f * 1.46, 0, 0.06, 0.05)
    this.ribbit(240 + Math.random() * 60, 0.05, 0.035, 0.05)
  }

  crown(side: 1 | -1): void {
    this.cue("crown", side === 1 ? 0.9 : 0.6, 7, side)
    const { root, scale } = this.key
    const list = side === 1 ? this.way("crown", [[0, 2, 4, 5, 7], [2, 4, 5, 7, 9], [0, 3, 5, 6, 8]]) : this.way("crownMe", [[4, 3, 2], [5, 3, 1], [3, 4, 2]])
    for (const [i, n] of list.entries()) this.tine(hz(step(root + 12, n, scale)), 0.08 + i * 0.075, 0.17, 1)
    if (side === 1) {
      this.hiss("highpass", 5000, 9000, 0.3, 0.6, 0.045)
      this.chorus(2, 0.4)
    }
  }

  /** The grand hop: the water rolls out, and the whole pond answers. */
  grand(n: number): void {
    this.cue("grand", 1, n * 2)
    const { root, scale } = this.key
    this.tone("sine", 92 * near(0.05), 46, 0, 0.55, 0.36)
    this.hiss("bandpass", 420, 2600, 0.04, 0.75, 0.1, 0.7)
    for (let i = 0; i < 6; i++) this.tine(hz(step(root + 12, (n % 3) + i * 2, scale)), 0.1 + i * 0.06 * near(0.1), 0.13, 1.2)
    this.chorus(Math.min(6, n + 2), 0.35)
  }

  /** Frogs singing together. */
  chorus(n: number, when = 0): void {
    this.cue("sing", Math.min(1, n / 5))
    const { root, scale } = this.key
    const from = this.way("sing", [0, 1, 2])
    for (let i = 0; i < n; i++) {
      const f = hz(step(root - 12, (i * 2 + from) % 7, scale))
      this.ribbit(f, when + i * 0.17 + Math.random() * 0.03, 0.17 * near(0.15), 0.07)
      this.ribbit(f * 1.25, when + i * 0.17 + 0.095, 0.17 * near(0.15), 0.1)
    }
  }

  no(): void {
    this.cue("no", 0.4)
    const f = near(0.08)
    this.ribbit(150 * f, 0, 0.13, 0.06)
    this.tone("triangle", 260 * f, 200 * f, 0.02, 0.1, 0.06)
  }

  /** No pad left to go to: a small, puzzled croak that goes nowhere. */
  stuck(side: 1 | -1): void {
    this.cue("stuck", 0.6, 0, side)
    for (const [i, p] of [170, 150, 160].entries()) this.ribbit(p * near(0.05) * (side === 1 ? 1 : 0.8), i * 0.22, 0.12, 0.08)
    this.tone("sine", 150 * near(0.05), 104, 0.02, 0.2, 0.2)
  }

  /** Even: two notes that meet. */
  tie(): void {
    this.cue("tie", 0.6, 2, 0)
    const { root, scale } = this.key
    const [a, b, c] = this.way("tie", [[0, 4, 2], [5, 1, 3], [2, 6, 4]]) as [number, number, number]
    this.tine(hz(step(root + 12, a, scale)), 0, 0.14, 0.9)
    this.tine(hz(step(root + 12, b, scale)), 0, 0.12, 0.9)
    this.tine(hz(step(root + 12, c, scale)), 0.26, 0.17, 1.2)
    this.chorus(1, 0.6)
    this.ribbit(96, 0.8, 0.14, 0.1)
  }

  plip(): void {
    this.cue("water", 0.2)
    this.drop(0, 0.12)
    if (Math.random() < 0.5) this.drop(0.07 + Math.random() * 0.04, 0.05)
  }

  back(): void {
    this.cue("back", 0.3)
    const f = near(0.06)
    this.tone("triangle", 620 * f, 340 * f, 0, 0.18, 0.1)
    this.drop(0.1, 0.05)
  }

  hint(): void {
    this.cue("hint", 0.4, 4)
    const { root, scale } = this.key
    const [a, b] = this.way("hint", [[2, 4], [1, 4], [3, 5]]) as [number, number]
    this.tine(hz(step(root + 24, a, scale)), 0, 0.09)
    this.tine(hz(step(root + 24, b, scale)), 0.1, 0.09)
  }

  /** A rival says something: a few notes in its own voice. */
  speak(bot: BotId): void {
    this.cue("speak", 0.4, 0, -1)
    const v = VOICES[bot]
    const ctx = this.ready()
    if (!ctx || !this.out) return
    for (let i = 0; i < v.notes; i++) {
      const t = ctx.currentTime + i * v.gap + Math.random() * 0.02
      const f = v.pitch * (1 + (Math.random() - 0.4) * 0.3)
      const o = ctx.createOscillator()
      o.type = v.type
      o.frequency.setValueAtTime(f, t)
      o.frequency.exponentialRampToValueAtTime(f * v.slide, t + v.gap * 0.85)
      const mouth = ctx.createBiquadFilter()
      mouth.type = "lowpass"
      mouth.Q.value = 4
      mouth.frequency.setValueAtTime(v.tone * 0.5, t)
      mouth.frequency.exponentialRampToValueAtTime(v.tone, t + v.gap * 0.4)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, t)
      env.gain.exponentialRampToValueAtTime(0.085, t + 0.015)
      env.gain.exponentialRampToValueAtTime(0.0001, t + v.gap * 0.95)
      o.connect(mouth).connect(env).connect(this.out)
      if (this.echo) env.connect(this.echo)
      o.start(t)
      o.stop(t + v.gap + 0.02)
    }
  }

  win(): void {
    this.cue("win", 1, 7)
    const { root, scale } = this.key
    const run = this.way("win", [[0, 2, 4, 5, 7, 9, 10], [4, 2, 5, 4, 7, 5, 9], [0, 4, 2, 7, 5, 9, 12], [5, 5, 7, 4, 7, 9, 10]])
    for (const [i, n] of run.entries()) this.tine(hz(step(root + 12, n, scale)), i * 0.09, 0.19, 1.1)
    this.chorus(5, 0.5)
  }

  lose(): void {
    this.cue("loss", 0.7, 3, -1)
    const { root, scale } = this.key
    const run = this.way("loss", [[5, 4, 2, 3], [4, 5, 3, 2], [3, 2, 4, 3]])
    for (const [i, n] of run.entries()) this.tine(hz(step(root, n, scale)), i * 0.17, 0.14, 0.9)
    this.chorus(1, 0.75)
  }

  flower(i: number): void {
    this.cue("flower", 0.5, 3 + i * 2)
    const { root, scale } = this.key
    this.tine(hz(step(root + 12, 3 + i * 2, scale)), 0, 0.2, 0.9)
    this.drop(0.05, 0.05)
  }

  good(): void {
    this.cue("gift", 0.8, 8)
    const { root, scale } = this.key
    const run = this.way("gift", [[0, 3, 5, 8], [2, 4, 7, 9], [0, 2, 5, 7]])
    for (const [i, n] of run.entries()) this.tine(hz(step(root + 12, n, scale)), i * 0.07, 0.17, 0.9)
  }

  soft(): void {
    this.cue("soft", 0.3)
    const { root, scale } = this.key
    const [a, b] = this.way("soft", [[4, 2], [3, 1], [5, 3]]) as [number, number]
    this.tine(hz(step(root, a, scale)), 0, 0.13)
    this.tine(hz(step(root, b, scale)), 0.13, 0.11)
  }

  /** The arrows walk over the pads. */
  step(): void {
    this.cue("step", 0.1)
    this.tone("triangle", 640 * near(0.08), 900 * near(0.08), 0, 0.045, 0.06)
  }

  /** Any button: on is a drop going up, off is one going down, go is a hollow knock that opens. */
  tap(how: "on" | "off" | "go"): void {
    this.cue(how === "off" ? "close" : how === "go" ? "go" : "open", how === "go" ? 0.5 : 0.25)
    const f = near(0.07)
    if (how === "off") this.tone("triangle", 720 * f, 430 * f, 0, 0.07, 0.09)
    else if (how === "go") {
      this.tone("sine", 300 * f, 190 * f, 0, 0.1, 0.24)
      this.tone("triangle", 520 * f, 880 * f, 0.03, 0.09, 0.09)
    } else this.tone("triangle", 560 * f, 860 * f, 0, 0.055, 0.09)
    this.drop(how === "off" ? 0.03 : 0.015, 0.035)
  }

  // ─── The kalimba ───────────────────────────────────────────────────────────

  setPond(id: string): void {
    this.pond = id
  }

  /** Called each frame. `level` 0 to 1: how much of it there should be. */
  update(dt: number, level: number): void {
    if (!this.enabled() || !this.ctx || !this.music) return
    this.level += (level - this.level) * Math.min(1, dt * 1.5)
    this.wait -= dt
    if (this.wait > 0) return
    const { root, scale, gap } = this.key
    this.wait += gap
    if (this.wait < 0) this.wait = gap
    this.beat += 1
    this.music.gain.value = this.level * 0.55
    // It walks: mostly a step, sometimes a leap home, often a rest.
    const bar = this.beat % 8
    if (bar === 0) this.tine(hz(step(root - 12, this.beat % 16 === 0 ? 0 : 3, scale)), 0, 0.11, 1.6, this.music)
    if (Math.random() < (bar % 2 === 0 ? 0.72 : 0.3)) {
      this.at += [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)] as number
      if (this.at < 0 || this.at > 10) this.at = 5
      this.tine(hz(step(root, this.at, scale)), 0, 0.085, 1.1, this.music)
      if (Math.random() < 0.18) this.tine(hz(step(root, this.at + 2, scale)), gap / 2, 0.05, 0.9, this.music)
    }
    if (Math.random() < 0.035) this.ribbit(90 + Math.random() * 60, 0.1, 0.028, 0.09)
  }
}
