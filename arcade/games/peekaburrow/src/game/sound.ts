// Every sound is synthesized: no audio files. A door is wood: a knock, a
// creak whose pitch wanders, a soft thud. Each of the folk has a small voice
// of its own. A pair moving in plays the next notes of a tune that belongs to
// the hill, so a finished hill has played its song; a run of matches climbs
// an octave over it. The kit owns the AudioContext: suspended while paused,
// while sound is off, and after time is up.

import { type Folk, FOLK } from "../core/pictures.ts"

/** A hexatonic scale, a little folk-like. */
const SCALE = [0, 2, 4, 7, 9, 11]
const ROOT = 293.66 // D4
const hz = (step: number) => ROOT * 2 ** (Math.floor(step / 6) + (SCALE[((step % 6) + 6) % 6] as number) / 12)

/** Eight tunes, each two to nine phrases long as the hill needs; steps of the scale. */
const TUNES: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 2, 3], [4, 3, 2], [0, 2, 4], [3, 2, 1], [2, 3, 5], [6, 5, 4], [3, 4, 2], [1, 2, 0]],
  [[3, 3, 4], [2, 0, 2], [3, 4, 6], [4, 3, 2], [6, 7, 6], [4, 3, 4], [2, 1, 2], [0, 2, 0]],
  [[0, 3, 2], [3, 6, 4], [3, 2, 3], [1, 0, 1], [2, 4, 6], [8, 6, 4], [3, 4, 3], [2, 1, 0]],
  [[4, 2, 4], [6, 4, 3], [2, 3, 4], [2, 1, 0], [4, 6, 8], [6, 4, 6], [3, 2, 1], [2, 0, 0]],
  [[2, 4, 3], [2, 0, 1], [2, 3, 6], [5, 4, 3], [4, 6, 7], [8, 7, 6], [4, 2, 3], [1, 2, 0]],
]

/** Each voice: pitch, how it bends, how long, how many times, and its color. */
const VOICES: Record<Folk, readonly [number, number, number, number, OscillatorType]> = {
  mole: [330, 1.25, 0.13, 2, "triangle"],
  rabbit: [720, 1.35, 0.08, 2, "sine"],
  hedgehog: [520, 0.8, 0.07, 3, "triangle"],
  fox: [440, 1.6, 0.16, 1, "sawtooth"],
  badger: [210, 0.8, 0.14, 2, "triangle"],
  mouse: [1250, 1.2, 0.06, 3, "sine"],
  frog: [170, 1.5, 0.11, 2, "sawtooth"],
  owl: [390, 0.82, 0.2, 2, "sine"],
  squirrel: [900, 0.75, 0.05, 4, "triangle"],
  bear: [140, 0.85, 0.24, 1, "sawtooth"],
  duckling: [620, 0.7, 0.09, 2, "square"],
  skunk: [480, 1.2, 0.12, 2, "sine"],
  raccoon: [360, 1.4, 0.09, 3, "triangle"],
  turtle: [230, 1.12, 0.26, 1, "sine"],
  bat: [1500, 0.7, 0.05, 3, "sine"],
  beaver: [260, 0.7, 0.07, 3, "square"],
  robin: [1100, 1.5, 0.07, 3, "sine"],
  newt: [560, 1.7, 0.1, 2, "sine"],
  ladybird: [1000, 1.08, 0.1, 2, "triangle"],
  lamb: [430, 0.92, 0.22, 1, "sawtooth"],
}

export class Sound {
  private ctx: AudioContext | null = null
  private dry: GainNode | null = null
  private wet: GainNode | null = null
  private noise: AudioBuffer | null = null
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean
  private tune = 0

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
    const squeeze = ctx.createDynamicsCompressor()
    squeeze.threshold.value = -15
    squeeze.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.62
    master.connect(squeeze).connect(ctx.destination)
    this.dry = ctx.createGain()
    this.dry.connect(master)
    // A small room: three short taps, darker each time.
    this.wet = ctx.createGain()
    this.wet.gain.value = 0.3
    for (const [time, level, dull] of [[0.043, 0.5, 2600], [0.097, 0.34, 1900], [0.171, 0.22, 1300]] as const) {
      const tap = ctx.createDelay(0.5)
      tap.delayTime.value = time
      const soft = ctx.createBiquadFilter()
      soft.type = "lowpass"
      soft.frequency.value = dull
      const out = ctx.createGain()
      out.gain.value = level
      this.wet.connect(tap).connect(soft).connect(out).connect(master)
    }
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.noise = buffer
    return ctx
  }

  private tone(freq: number, when: number, length: number, level: number, type: OscillatorType = "sine", bend = 1, attack = 0.006, room = true): void {
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.wet) return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (bend !== 1) osc.frequency.exponentialRampToValueAtTime(freq * bend, t + length * 0.8)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    let last: AudioNode = osc
    if (type === "sawtooth" || type === "square") {
      const soft = ctx.createBiquadFilter()
      soft.type = "lowpass"
      soft.frequency.value = freq * 3.2
      last = osc.connect(soft)
    }
    last.connect(env)
    env.connect(this.dry)
    if (room) env.connect(this.wet)
    osc.start(t)
    osc.stop(t + length + 0.05)
  }
  /** A plucked string over a soft wooden body. */
  private pluck(freq: number, when: number, level = 0.17, length = 0.7): void {
    this.tone(freq, when, length, level, "triangle")
    this.tone(freq * 2.003, when, length * 0.45, level * 0.35)
    this.tone(freq * 5.1, when, 0.04, level * 0.25)
  }
  private hiss(from: number, to: number, length: number, level: number, q = 1, when = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.noise) return
    const t = ctx.currentTime + when
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const band = ctx.createBiquadFilter()
    band.type = "bandpass"
    band.Q.value = q
    band.frequency.setValueAtTime(from, t)
    band.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + Math.min(0.06, length / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(band).connect(env).connect(this.dry)
    src.start(t, Math.random() * 0.5)
    src.stop(t + length + 0.05)
  }

  /** The hill's tune, by its seed. */
  song(seed: number): void {
    this.tune = Math.abs(seed) % TUNES.length
  }

  knock(): void {
    const f = 175 + Math.random() * 45
    this.tone(f, 0, 0.09, 0.32, "sine", 0.6, 0.003)
    this.tone(f * 3.1, 0, 0.035, 0.09, "triangle", 0.8, 0.002, false)
    // The creak: a slow, uneven rub.
    const c = 320 + Math.random() * 160
    this.tone(c, 0.04, 0.16, 0.022, "sawtooth", 1.25 + Math.random() * 0.4, 0.05)
  }
  shut(n = 0): void {
    this.tone(118 + Math.random() * 20, n * 0.05, 0.12, 0.26, "sine", 0.6, 0.004)
    this.hiss(700, 260, 0.07, 0.06, 1, n * 0.05)
  }

  /** One of the folk says hello. */
  voice(family: number, level = 0.06, when = 0.1): void {
    const v = VOICES[FOLK[family] as Folk]
    if (!v) return
    const [freq, bend, length, times, type] = v
    const f = freq * (0.94 + Math.random() * 0.12)
    for (let i = 0; i < times; i++) this.tone(f * (1 + (i % 2) * 0.09), when + i * length * 1.35, length, level * (type === "sawtooth" || type === "square" ? 0.7 : 1), type, bend, length * 0.2)
  }

  /** A family moves in: the next phrase of the tune, higher in a run. */
  match(found: number, groups: number, streak: number): void {
    const tune = TUNES[this.tune] as (typeof TUNES)[number]
    const phrase = found >= groups ? 7 : (found - 1) % 7
    const up = Math.min(2, Math.max(0, streak - 2)) >= 1 ? 6 : 0
    const steps = tune[phrase] as readonly [number, number, number]
    steps.forEach((s, i) => {
      this.pluck(hz(s + up), i * 0.105)
    })
    // The two of them, a third apart, under it.
    this.tone(hz((steps[0] as number) - 6), 0, 0.6, 0.07, "triangle")
    this.tone(hz((steps[2] as number) - 4), 0.2, 0.6, 0.05, "triangle")
    for (let k = 0; k < Math.min(4, streak - 1); k++) this.tone(hz(12 + k * 2), 0.36 + k * 0.055, 0.3, 0.045)
  }
  hop(): void {
    this.tone(330 + Math.random() * 60, 0, 0.16, 0.09, "sine", 1.9)
  }
  miss(): void {
    this.tone(hz(2) / 2, 0, 0.2, 0.08, "triangle", 0.94)
    this.tone(hz(0) / 2, 0.13, 0.28, 0.08, "triangle", 0.94)
  }
  puff(): void {
    this.hiss(2400, 500, 0.24, 0.12, 0.7)
    this.tone(260, 0.03, 0.3, 0.08, "sine", 0.55)
  }
  light(i = 0): void {
    this.hiss(500, 2600, 0.16, 0.07, 0.8, i * 0.13)
    this.pluck(hz(6 + i * 2), i * 0.13 + 0.05, 0.12)
  }
  walk(): void {
    for (let i = 0; i < 5; i++) this.tone(190 + (i % 2) * 50, i * 0.14, 0.05, 0.14, "sine", 0.7, 0.003, false)
  }
  wind(): void {
    this.hiss(320, 1300, 0.6, 0.12, 1.3)
    this.hiss(900, 260, 0.7, 0.1, 1.5, 0.4)
  }
  yawn(): void {
    this.tone(300, 0, 0.75, 0.09, "triangle", 0.5, 0.2)
    this.hiss(500, 900, 0.7, 0.03, 1)
  }
  dim(): void {
    this.hiss(1500, 400, 0.14, 0.05, 0.8)
  }
  daisy(i: number): void {
    this.pluck(hz(6 + i * 2), 0, 0.2, 0.9)
    this.tone(hz(12 + i * 2), 0.04, 0.5, 0.05)
  }
  win(): void {
    ;[0, 2, 3, 4, 6, 8, 9].forEach((s, i) => {
      this.pluck(hz(s), i * 0.09, 0.18, 0.9)
    })
    for (const s of [0, 2, 4]) this.tone(hz(s) / 2, 0.66, 1.3, 0.07, "triangle", 1, 0.05)
    this.pluck(hz(12), 0.7, 0.2, 1.3)
  }
  rest(): void {
    ;[6, 4, 3, 2].forEach((s, i) => {
      this.pluck(hz(s), i * 0.16, 0.12, 0.9)
    })
  }
  good(): void {
    ;[0, 2, 4, 6, 8].forEach((s, i) => {
      this.pluck(hz(s), i * 0.065, 0.16)
    })
  }
  soft(): void {
    this.pluck(hz(3), 0, 0.12)
    this.pluck(hz(1), 0.15, 0.11)
  }
  click(): void {
    this.tone(620 + Math.random() * 60, 0, 0.05, 0.08, "triangle", 1.25, 0.003, false)
  }
  step(): void {
    this.tone(420, 0, 0.03, 0.05, "triangle", 1.1, 0.002, false)
  }
}
