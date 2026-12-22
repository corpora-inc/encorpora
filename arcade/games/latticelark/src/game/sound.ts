// Every sound is synthesised: no audio files. A number put in is a plucked
// string, its pitch the number's, so filling a board plays a tune under the
// fingers. Finished groups are sung by the bird, each bird with a voice and a
// scale of its own. The kit owns the AudioContext: suspended while paused,
// while sound is off, and after time is up.

import { type Mode, type Note, SCALES } from "../core/song.ts"

type Voice = {
  readonly mode: Mode
  /** The scale's root, in Hz. */
  readonly root: number
  readonly wave: OscillatorType
  /** A second partial: how far up, how loud. */
  readonly over: readonly [number, number]
  /** Slide into each note, in semitones, and how fast it trembles, in Hz. */
  readonly slide: number
  readonly tremble: number
  readonly depth: number
  readonly length: number
}

export const VOICES: Readonly<Record<string, Voice>> = {
  lark: { mode: "major", root: 523.25, wave: "sine", over: [2, 0.22], slide: -3, tremble: 7, depth: 9, length: 1 },
  wren: { mode: "major", root: 659.25, wave: "triangle", over: [3, 0.1], slide: 4, tremble: 24, depth: 26, length: 0.7 },
  finch: { mode: "dorian", root: 587.33, wave: "sine", over: [2, 0.35], slide: 5, tremble: 14, depth: 18, length: 0.8 },
  kingfisher: { mode: "sixth", root: 493.88, wave: "triangle", over: [2, 0.25], slide: -5, tremble: 5, depth: 6, length: 0.9 },
  owl: { mode: "minor", root: 261.63, wave: "sine", over: [2, 0.12], slide: -1, tremble: 4, depth: 4, length: 1.4 },
  hummingbird: { mode: "whole", root: 698.46, wave: "sine", over: [3, 0.14], slide: 2, tremble: 30, depth: 32, length: 0.6 },
  nightingale: { mode: "minor", root: 554.37, wave: "sine", over: [2, 0.28], slide: 3, tremble: 11, depth: 22, length: 1.2 },
  sunbird: { mode: "sixth", root: 587.33, wave: "triangle", over: [4, 0.16], slide: -7, tremble: 6, depth: 12, length: 1.3 },
}

const semis = (root: number, s: number) => root * 2 ** (s / 12)

export class Sound {
  bird = "lark"
  private ctx: AudioContext | null = null
  private dry: GainNode | null = null
  private wet: GainNode | null = null
  private noise: AudioBuffer | null = null
  private song: GainNode | null = null
  private turn = 0
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean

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
    press.threshold.value = -16
    press.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.62
    master.connect(press).connect(ctx.destination)
    const dry = ctx.createGain()
    dry.connect(master)
    // An open garden: two short echoes, softened.
    const wet = ctx.createGain()
    wet.gain.value = 0.22
    const tone = ctx.createBiquadFilter()
    tone.type = "lowpass"
    tone.frequency.value = 2600
    for (const [time, back] of [[0.17, 0.26], [0.271, 0.22]] as const) {
      const delay = ctx.createDelay(1)
      delay.delayTime.value = time
      const feedback = ctx.createGain()
      feedback.gain.value = back
      wet.connect(delay)
      delay.connect(feedback).connect(delay)
      delay.connect(tone)
    }
    tone.connect(master)
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 90210
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.dry = dry
    this.wet = wet
    this.noise = buffer
    return ctx
  }

  private get voice(): Voice {
    return (VOICES[this.bird] ?? VOICES["lark"]) as Voice
  }
  /** The pitch of a step of this bird's scale. */
  private pitch(step: number, down = 0): number {
    const v = this.voice
    const scale = SCALES[v.mode]
    return semis(v.root, (scale[Math.max(0, Math.min(scale.length - 1, step))] as number) - down)
  }

  private env(when: number, attack: number, length: number, level: number): { g: GainNode; t: number } | null {
    const ctx = this.ready()
    if (!ctx) return null
    const t = ctx.currentTime + when
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(level, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    return { g, t }
  }

  private tone(freq: number, when: number, length: number, level: number, type: OscillatorType = "sine", to = freq, echo = true): void {
    const e = this.env(when, 0.006, length, level)
    if (!e || !this.ctx || !this.dry || !this.wet) return
    const o = this.ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(freq, e.t)
    if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, e.t + length)
    o.connect(e.g).connect(this.dry)
    if (echo) e.g.connect(this.wet)
    o.start(e.t)
    o.stop(e.t + length + 0.05)
  }

  /** A plucked string: a bright start that mellows. */
  private pluck(freq: number, when = 0, level = 0.2, length = 0.6): void {
    this.tone(freq, when, length, level, "triangle")
    this.tone(freq * 2.003, when, length * 0.45, level * 0.35)
    this.tone(freq * 5.02, when, 0.05, level * 0.18, "sine", freq * 5, false)
  }

  private hiss(from: number, to: number, length: number, level: number, q = 1, when = 0): void {
    const e = this.env(when, Math.min(0.03, length / 3), length, level)
    if (!e || !this.ctx || !this.noise || !this.dry) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    const f = this.ctx.createBiquadFilter()
    f.type = "bandpass"
    f.Q.value = q
    f.frequency.setValueAtTime(from, e.t)
    f.frequency.exponentialRampToValueAtTime(to, e.t + length)
    src.connect(f).connect(e.g).connect(this.dry)
    src.start(e.t, Math.random() * 0.5)
    src.stop(e.t + length + 0.05)
  }

  /** One sung note, into the song's own gain, so a new song can hush the old. */
  private chirp(freq: number, when: number, length: number, level: number, out: AudioNode): void {
    const ctx = this.ctx
    if (!ctx) return
    const v = this.voice
    const t = ctx.currentTime + when
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(level, t + 0.018)
    g.gain.setValueAtTime(level, t + length * 0.45)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    const wobble = ctx.createOscillator()
    wobble.frequency.value = v.tremble
    const depth = ctx.createGain()
    depth.gain.setValueAtTime(0, t)
    depth.gain.linearRampToValueAtTime(v.depth, t + length * 0.5)
    wobble.connect(depth)
    for (const [mult, loud, type] of [[1, 1, v.wave], [v.over[0], v.over[1], "sine"]] as const) {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.setValueAtTime(semis(freq, v.slide) * mult, t)
      o.frequency.exponentialRampToValueAtTime(freq * mult, t + Math.min(0.05, length * 0.3))
      depth.connect(o.detune)
      const l = ctx.createGain()
      l.gain.value = loud
      o.connect(l).connect(g)
      o.start(t)
      o.stop(t + length + 0.03)
    }
    g.connect(out)
    wobble.start(t)
    wobble.stop(t + length + 0.03)
  }

  hush(): void {
    if (!this.song || !this.ctx) return
    const g = this.song
    g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03)
    this.song = null
  }

  /** The bird sings. Returns how long it takes, in seconds, sound on or off, so its beak keeps time. */
  sing(notes: readonly Note[], beat: number, harmony: boolean, wait = 0): number {
    const total = notes.reduce((n, x) => n + x.beats, 0) * beat
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.wet) return total + wait
    this.hush()
    const out = ctx.createGain()
    out.connect(this.dry)
    out.connect(this.wet)
    this.song = out
    const v = this.voice
    let at = wait
    for (const [i, n] of notes.entries()) {
      const len = n.beats * beat
      this.chirp(this.pitch(n.step), at, Math.max(0.09, len * 0.94 * Math.min(1.25, v.length)), 0.17, out)
      if (harmony) {
        if (i % 2 === 0) this.pluck(this.pitch(Math.max(0, n.step - 2), 12), at, 0.07, 0.7)
        if (n.beats >= 2) for (const k of [0, 2, 4]) this.tone(this.pitch(k, 12), at, len * 1.5, 0.05, "triangle")
      }
      at += len
    }
    return at
  }

  /** A number put in: the number is the note. */
  put(d: number): void {
    this.pluck(this.pitch(d - 1, 12), 0, 0.21, 0.62)
    this.hiss(1500, 700, 0.05, 0.05, 1.4)
  }
  pencil(on: boolean): void {
    // Graphite on paper, never twice the same.
    this.turn = (this.turn + 1) % 5
    this.hiss((on ? 3400 : 2300) + this.turn * 170, on ? 2400 : 3000, on ? 0.07 : 0.1, 0.055, 2)
    if (on) this.tone(1180 + this.turn * 60, 0, 0.05, 0.022, "triangle", 1400, false)
  }
  choose(): void {
    this.turn = (this.turn + 1) % 5
    this.tone(820 + this.turn * 24, 0, 0.035, 0.028, "sine", 920, false)
  }
  erase(): void {
    this.hiss(2600, 1100, 0.16, 0.07, 0.9)
    this.hiss(1500, 2400, 0.1, 0.045, 1, 0.1)
  }
  undo(): void {
    this.tone(560, 0, 0.12, 0.09, "triangle", 420)
  }
  /** Two of a number meet: wood on wood, low and soft. */
  clash(): void {
    this.tone(196, 0, 0.16, 0.2, "triangle", 174)
    this.tone(233, 0.06, 0.2, 0.12, "triangle", 207)
  }
  no(): void {
    this.tone(210, 0, 0.07, 0.09, "triangle", 190, false)
  }
  /** Petals open. */
  bloom(count: number): void {
    this.hiss(700, 3600, 0.4 + count * 0.05, 0.05, 0.8)
    for (const [i, k] of [0, 2, 4].entries()) this.tone(this.pitch(k + Math.min(4, count), 12), i * 0.03, 1.1, 0.07, "triangle")
  }
  digitDone(d: number): void {
    for (let i = 0; i < 4; i++) this.pluck(this.pitch(Math.min(12, d - 1 + i * 2)), i * 0.055, 0.1, 0.5)
  }
  look(): void {
    this.tone(this.pitch(7), 0, 0.22, 0.08)
    this.tone(this.pitch(9), 0.09, 0.3, 0.08)
  }
  why(): void {
    this.tone(this.pitch(9), 0, 0.2, 0.08)
    this.tone(this.pitch(11), 0.08, 0.2, 0.08)
    this.tone(this.pitch(12), 0.16, 0.36, 0.08)
  }
  good(): void {
    for (const [i, s] of [0, 2, 4, 5, 7].entries()) this.pluck(this.pitch(s), i * 0.07, 0.15, 0.8)
  }
  soft(): void {
    this.tone(this.pitch(4, 12), 0, 0.5, 0.11, "triangle")
    this.tone(this.pitch(2, 12), 0.14, 0.7, 0.1, "triangle")
  }
  crack(): void {
    this.hiss(3200, 1300, 0.09, 0.14, 3)
    this.hiss(2600, 1000, 0.12, 0.12, 3, 0.16)
  }
  seed(i: number): void {
    this.pluck(this.pitch(Math.min(12, 3 + i)), 0, 0.13, 0.5)
  }
  click(): void {
    this.tone(740, 0, 0.05, 0.055, "triangle", 980, false)
  }
  start(): void {
    this.hiss(500, 2200, 0.35, 0.04, 0.8)
    for (const [i, s] of [0, 4, 2].entries()) this.pluck(this.pitch(s), 0.04 + i * 0.08, 0.12, 0.7)
  }
}
