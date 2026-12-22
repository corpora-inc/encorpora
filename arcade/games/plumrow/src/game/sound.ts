// Every sound is synthesised: no audio files. Fruit lands on wood, higher the
// higher it comes to rest, and a landing next to its own kind rings a little.
// A finished row plays its places as notes, up or down as the row runs. Each
// animal has a voice. Under it all a thumb piano wanders through a slow tune
// of its own for each orchard, never quite the same twice. The kit owns the
// AudioContext: suspended while paused, while sound is off, and after time is up.

import type { AnimalId } from "../core/animals.ts"

const PENTA = [0, 2, 4, 7, 9]
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const scale = (root: number, step: number) => root + 12 * Math.floor(step / 5) + (PENTA[((step % 5) + 5) % 5] as number)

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

/** Each orchard's key, tempo, and the shape its tune wanders round. */
const TUNES: Readonly<Record<string, { root: number; beat: number; bass: readonly number[]; walk: readonly number[] }>> = {
  morning: { root: 67, beat: 0.42, bass: [0, 3, 1, 2], walk: [0, 2, 4, 5, 4, 2, 3, 1] },
  blossom: { root: 69, beat: 0.46, bass: [0, 2, 3, 1], walk: [4, 5, 7, 5, 4, 2, 4, 1] },
  harvest: { root: 64, beat: 0.4, bass: [0, 1, 3, 2], walk: [2, 4, 2, 0, 1, 3, 5, 3] },
  firefly: { root: 62, beat: 0.52, bass: [0, 3, 2, 3], walk: [7, 5, 4, 2, 5, 4, 0, 2] },
  frost: { root: 72, beat: 0.5, bass: [0, 2, 1, 3], walk: [5, 7, 4, 5, 2, 4, 0, 2] },
}

/**
 * What a score needs to know, and all it is told: where the child is and how
 * the game stands. `rising`: the child has a place to win. `danger`: the
 * animal has one. `asking`: the host's problem is open.
 */
export type ScoreState = "title" | "shelf" | "calm" | "rising" | "danger" | "won" | "lost" | "shared" | "asking" | "end"
const LEVEL: Readonly<Record<ScoreState, number>> = { title: 0.8, shelf: 0.8, calm: 0.42, rising: 0.42, danger: 0.42, won: 0.42, lost: 0.42, shared: 0.42, asking: 0.42, end: 0.42 }

/** Steps of the scale, a few ways each: a moment that comes often never sounds the same twice running. */
const WINS = [[0, 2, 4, 5, 7, 9, 10], [0, 4, 2, 5, 4, 7, 10], [5, 4, 5, 7, 9, 7, 10], [0, 0, 2, 4, 7, 5, 10], [2, 4, 5, 9, 7, 9, 12]] as const
const LOSSES = [[5, 4, 2, 3], [4, 5, 3, 2], [3, 5, 4, 3], [5, 3, 4, 2]] as const
const SHARES = [[2, 4, 2, 5], [4, 2, 5, 4], [2, 5, 4, 5]] as const
const GIFTS = [[0, 1, 2, 3, 4, 5, 6, 7], [0, 2, 1, 3, 2, 4, 5, 7], [7, 5, 6, 4, 5, 7, 8, 10]] as const
const HINTS = [[4, 6], [4, 7], [2, 6], [5, 6]] as const
const DEWS = [[1, 3, 5, 7], [1, 5, 3, 7], [7, 5, 6, 3]] as const
const SOFTS = [[3, 1], [2, 1], [4, 2]] as const

export class Sound {
  /** Where the game stands, for the score. */
  state: ScoreState = "title"
  /** The score listens here: each action by name, with its weight or height from 0 to 1. */
  onCue: ((action: string, value: number) => void) | null = null
  private readonly lastWay = new Map<string, number>()
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private wet: GainNode | null = null
  private music: GainNode | null = null
  private noise: AudioBuffer | null = null
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean
  private tune = "morning"
  private level = 0
  private at = 0
  private beat = 0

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
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -15
    comp.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.72
    master.connect(comp).connect(ctx.destination)
    this.master = master
    // A little orchard air.
    const wet = ctx.createGain()
    wet.gain.value = 0.2
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.23
    const back = ctx.createGain()
    back.gain.value = 0.3
    const tone = ctx.createBiquadFilter()
    tone.type = "lowpass"
    tone.frequency.value = 2100
    wet.connect(delay).connect(tone).connect(back).connect(delay)
    tone.connect(master)
    this.wet = wet
    const music = ctx.createGain()
    music.gain.value = 0
    music.connect(master)
    music.connect(wet)
    this.music = music
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 4242
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    return ctx
  }

  /** Play tells the score where it is. */
  setState(state: ScoreState): void {
    this.state = state
    this.setMusic(LEVEL[state])
  }

  /** One of several ways to say a thing: any but the last. */
  way<T>(name: string, ways: readonly T[]): T {
    const last = this.lastWay.get(name) ?? -1
    let i = Math.floor(Math.random() * (last < 0 ? ways.length : ways.length - 1))
    if (last >= 0 && i >= last) i += 1
    this.lastWay.set(name, i)
    return ways[i] as T
  }

  private cue(action: string, value = 0.5): void {
    this.onCue?.(action, value)
  }

  private now(): number | null {
    const ctx = this.ready()
    return ctx ? ctx.currentTime + 0.004 : null
  }

  // ─── Building blocks ───────────────────────────────────────────────────────

  private tone(type: OscillatorType, from: number, to: number, at: number, length: number, level: number, out: AudioNode | null = this.master, attack = 0.006): void {
    const ctx = this.ctx
    if (!ctx || !out) return
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, at)
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, at)
    env.gain.exponentialRampToValueAtTime(level, at + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(env).connect(out)
    osc.start(at)
    osc.stop(at + length + 0.02)
  }

  private hiss(from: number, to: number, at: number, length: number, level: number, q = 1): void {
    const ctx = this.ctx
    if (!ctx || !this.master || !this.noise) return
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = "bandpass"
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, at)
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, at)
    env.gain.exponentialRampToValueAtTime(level, at + 0.006)
    env.gain.exponentialRampToValueAtTime(0.0001, at + length)
    src.connect(filter).connect(env).connect(this.master)
    src.start(at, Math.random() * 0.5)
    src.stop(at + length + 0.02)
  }

  /** A tine of a thumb piano. */
  private tine(midi: number, at: number, level: number, length = 0.9, out: AudioNode | null = this.master): void {
    const f = hz(midi)
    this.tone("sine", f, f, at, length, level, out)
    this.tone("sine", f * 5.4, f * 5.4, at, length * 0.12, level * 0.22, out)
    if (out === this.master && this.wet) this.tone("sine", f, f, at, length * 0.7, level * 0.5, this.wet)
  }

  // ─── The game ──────────────────────────────────────────────────────────────

  /** A fruit comes to rest at `row` of `rows`, beside `kin` of its own. */
  land(row: number, rows: number, kin: number, mine: boolean): void {
    this.cue(mine ? "land" : "their-land", row / rows)
    const t = this.now()
    if (t === null) return
    const f = 118 + (row / rows) * 120
    const wander = 0.97 + Math.random() * 0.06
    this.tone("sine", f * 1.9 * wander, f * wander, t, 0.13, 0.42)
    this.tone("triangle", f * 4.2 * wander, f * 3.9 * wander, t, 0.06, 0.12)
    this.hiss(1500, 500, t, 0.05, 0.16, 1.2)
    if (kin > 0) this.tine(scale(mine ? 69 : 64, Math.min(4, kin) + (row % 2)), t + 0.02, 0.055 + kin * 0.02, 0.5)
  }

  bounce(strength: number): void {
    const t = this.now()
    if (t === null) return
    this.tone("sine", 210, 130, t, 0.05, 0.1 * strength)
  }

  drop(): void {
    this.cue("drop")
    const t = this.now()
    if (t === null) return
    this.hiss(700, 1700, t, 0.12, 0.05, 1.5)
  }

  aim(col: number): void {
    this.cue("aim", (col % 9) / 8)
    const t = this.now()
    if (t === null) return
    this.tone("triangle", hz(scale(76, col % 5)), hz(scale(76, col % 5)), t, 0.045, 0.022)
  }

  no(): void {
    this.cue("no")
    const t = this.now()
    if (t === null) return
    const low = 0.92 + Math.random() * 0.16
    this.tone("triangle", 190 * low, 150 * low, t, 0.1, 0.1)
  }

  pull(): void {
    this.cue("pull")
    const t = this.now()
    if (t === null) return
    const cork = 0.92 + Math.random() * 0.16
    this.tone("sine", 240 * cork, 620 * cork, t, 0.09, 0.2)
    for (let i = 0; i < 4; i++) this.tone("sine", 200 - i * 14, 110, t + 0.13 + i * 0.045, 0.07, 0.16)
  }

  dew(): void {
    this.cue("dew")
    const t = this.now()
    if (t === null) return
    for (const [i, s] of this.way("dew", DEWS).entries()) this.tine(scale(84, s), t + i * 0.05, 0.05, 0.6)
  }

  undo(): void {
    this.cue("undo")
    const t = this.now()
    if (t === null) return
    const lift = 0.9 + Math.random() * 0.2
    this.tone("triangle", 260 * lift, 620 * lift, t, 0.16, 0.1)
  }

  hint(): void {
    this.cue("hint")
    const t = this.now()
    if (t === null) return
    for (const [i, s] of this.way("hint", HINTS).entries()) this.tine(scale(74, s), t + i * 0.09, 0.08, 0.65)
  }

  /** The i-th place of a finished row, `row` up the trellis: the notes climb or fall as the row does. */
  place(i: number, row: number, mine: boolean): void {
    this.cue(mine ? "place" : "their-place", row / 6)
    const t = this.now()
    if (t === null) return
    this.tine(scale(mine ? 67 : 60, i + row * 2), t, 0.2, 1.1)
    this.tone("sine", 150, 90, t, 0.1, 0.14)
  }

  win(): void {
    this.cue("win")
    const t = this.now()
    if (t === null) return
    for (const [i, s] of this.way("win", WINS).entries()) this.tine(scale(69, s), t + i * 0.075, 0.16, 1.3)
    for (const s of [0, 2, 4]) this.tone("triangle", hz(scale(57, s)), hz(scale(57, s)), t + 0.5, 1.3, 0.06, this.master, 0.05)
  }

  lose(): void {
    this.cue("lose")
    const t = this.now()
    if (t === null) return
    for (const [i, s] of this.way("lose", LOSSES).entries()) this.tine(scale(62, s), t + i * 0.15, 0.12, 1)
  }

  shared(): void {
    this.cue("shared")
    const t = this.now()
    if (t === null) return
    for (const [i, s] of this.way("shared", SHARES).entries()) this.tine(scale(65, s), t + i * 0.13, 0.12, 1)
  }

  tumble(): void {
    this.cue("tumble")
    const t = this.now()
    if (t === null) return
    for (let i = 0; i < 9; i++) this.tone("sine", 130 + Math.random() * 130, 80, t + i * 0.035 + Math.random() * 0.03, 0.07, 0.14)
    this.hiss(500, 1500, t, 0.35, 0.07)
  }

  gift(): void {
    this.cue("gift")
    const t = this.now()
    if (t === null) return
    for (const [i, s] of this.way("gift", GIFTS).entries()) this.tine(scale(72, s), t + i * 0.05, 0.11, 0.8)
  }

  soft(): void {
    this.cue("soft")
    const t = this.now()
    if (t === null) return
    for (const [i, s] of this.way("soft", SOFTS).entries()) this.tine(scale(65, s), t + i * 0.16, 0.1, 0.85)
  }

  jar(i: number): void {
    this.cue("jar", (i % 4) / 4)
    const t = this.now()
    if (t === null) return
    const f = 1200 + (i % 4) * 180
    this.tone("sine", f, f, t, 0.5, 0.09)
    this.tone("sine", f * 2.76, f * 2.76, t, 0.2, 0.04)
  }

  click(): void {
    this.cue("click")
    const t = this.now()
    if (t === null) return
    const wood = 0.93 + Math.random() * 0.14
    this.tone("triangle", 620 * wood, 480 * wood, t, 0.05, 0.07)
    this.hiss(2400, 1800, t, 0.025, 0.06, 2)
  }

  /** An animal speaks: as many syllables as the line is long, in its own voice. */
  speak(who: AnimalId, line: string): void {
    const t = this.now()
    if (t === null) return
    const v = VOICES[who]
    const n = Math.max(2, Math.min(7, Math.round(line.length / 6)))
    let at = t
    const asks = line.endsWith("?")
    for (let i = 0; i < n; i++) {
      const lift = asks && i === n - 1 ? 1.3 : 1
      const f = (v.base + (Math.random() * 2 - 1) * v.spread) * lift * (1 - (i / n) * 0.08)
      this.tone(v.type, f, f * v.glide, at, v.length * 1.5, v.type === "square" ? 0.022 : 0.075)
      if (v.rough > 0) this.hiss(f * 3, f * 2, at, v.length, 0.05 * v.rough * 2, 1.5)
      at += v.length * (1.05 + Math.random() * 0.5)
    }
  }

  // ─── The tune ──────────────────────────────────────────────────────────────

  setTune(orchard: string): void {
    this.tune = orchard in TUNES ? orchard : "morning"
  }

  /** How present the tune is: 1 on the title, less in a game, 0 for quiet. */
  setMusic(level: number): void {
    this.level = level
    const ctx = this.ctx
    if (ctx && this.music) this.music.gain.setTargetAtTime(level * 0.5, ctx.currentTime, 0.6)
  }

  /** Called each frame of the loop: writes the next few notes. Nothing sounds before the first touch. */
  tick(): void {
    if (this.level <= 0 || !this.enabled()) return
    const ctx = this.ready()
    if (ctx?.state !== "running" || !this.music) return
    const tune = TUNES[this.tune] ?? (TUNES["morning"] as { root: number; beat: number; bass: readonly number[]; walk: readonly number[] })
    if (this.at < ctx.currentTime - 0.3) {
      this.at = ctx.currentTime + 0.15
      this.music.gain.setTargetAtTime(this.level * 0.5, ctx.currentTime, 0.6)
    }
    while (this.at < ctx.currentTime + 0.15) {
      const i = this.beat
      const bar = Math.floor(i / 8)
      if (i % 8 === 0) {
        const b = scale(tune.root - 24, tune.bass[bar % 4] as number)
        this.tone("triangle", hz(b), hz(b), this.at, tune.beat * 6, 0.1, this.music, 0.03)
      }
      // Rests are part of the tune; every fourth bar is nearly all rest.
      const quiet = bar % 4 === 3 ? 0.7 : 0.34
      if (Math.random() > quiet) {
        const step = (tune.walk[i % 8] as number) + (bar % 2 === 1 ? 1 : 0) + (Math.random() < 0.2 ? 2 : 0)
        this.tine(scale(tune.root, step), this.at + Math.random() * 0.012, 0.085, 1.2, this.music)
      }
      this.at += tune.beat
      this.beat += 1
    }
  }
}
