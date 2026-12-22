// The action sounds: all synthesised, no audio files. The instrument is a glass
// jar: a note is a glass struck, with a glass's own overtones. A merge is a
// bubbly bloop and a note; each merge in a chain plays the next note up, so a
// long chain climbs like a firework. Bigger creatures land lower and softer.
// Nothing sounds the same three times running: every sound leans a little
// sharp or flat, longer or shorter, brighter or duller than the one before.
// The kit owns the AudioContext: it is suspended while paused, while sound is
// off and after time is up, so nothing here watches for those.
//
// `score` is where play reports what a composer needs (score.ts).

import { Score } from "./score.ts"
import type { TrickKind } from "../sim/game.ts"
import type { DragonKind } from "./creatures.ts"

/** Five notes by exact ratio, with a raised fourth: bright and a little strange. */
const NOTES = [1, 5 / 4, 45 / 32, 3 / 2, 15 / 8] as const
const STEPS = 16
const ROOT = 233 // B flat 3

/** The scale's step as a frequency: five steps to the octave. */
export function hz(step: number, root = ROOT): number {
  const k = Math.max(0, Math.min(STEPS - 1, Math.round(step)))
  return root * (NOTES[k % 5] as number) * 2 ** Math.floor(k / 5)
}

/** How each sound leans, in turn: cents, length, brightness. Seven, so no two near each other match. */
const LEANS = [
  [0, 1, 1],
  [38, 0.88, 1.2],
  [-27, 1.12, 0.85],
  [17, 0.94, 1.35],
  [-44, 1.05, 0.75],
  [52, 1.18, 1.1],
  [-12, 0.82, 0.95],
] as const

/** A drop's pitch by kind: the smallest highest. */
export const DROP_HZ = [760, 610, 500, 415, 350] as const

export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private dry: GainNode | null = null
  private wet: GainNode | null = null
  private noise: AudioBuffer | null = null
  private lastLand = 0
  private landsThisBeat = 0
  readonly score = new Score()
  /** Which lean each kind of sound is on. */
  private readonly turns = new Map<string, number>()
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean

  constructor(context: () => AudioContext | null, enabled: () => boolean) {
    this.context = context
    this.enabled = enabled
  }

  /** The next lean for a sound: how many times its pitch, its length and its brightness. */
  lean(name: string): { readonly pitch: number; readonly length: number; readonly bright: number } {
    const turn = this.turns.get(name) ?? 0
    this.turns.set(name, turn + 1)
    const [cents, length, bright] = LEANS[turn % LEANS.length] as (typeof LEANS)[number]
    return { pitch: 2 ** (cents / 1200), length, bright }
  }

  private ready(): AudioContext | null {
    if (!this.enabled()) return null
    if (this.ctx) return this.ctx
    const ctx = this.context()
    if (!ctx) return null
    this.ctx = ctx
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -14
    compressor.ratio.value = 5
    const master = ctx.createGain()
    master.gain.value = 0.7
    master.connect(compressor).connect(ctx.destination)
    this.master = master
    const dry = ctx.createGain()
    dry.connect(master)
    // A small room for the notes.
    const wet = ctx.createGain()
    wet.gain.value = 0.2
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.17
    const feedback = ctx.createGain()
    feedback.gain.value = 0.28
    const tone = ctx.createBiquadFilter()
    tone.type = "lowpass"
    tone.frequency.value = 3200
    wet.connect(delay).connect(tone).connect(feedback).connect(delay)
    tone.connect(master)
    this.dry = dry
    this.wet = wet
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 7919
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    return ctx
  }

  private tone(freq: number, when: number, length: number, level: number, type: OscillatorType = "sine", toFreq = 0, echo = true): void {
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.wet) return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (toFreq > 0) osc.frequency.exponentialRampToValueAtTime(toFreq, t + length * 0.8)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.006)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env)
    env.connect(this.dry)
    if (echo) env.connect(this.wet)
    osc.start(t)
    osc.stop(t + length + 0.05)
  }

  /** A glass struck: its note, and the two overtones a glass has, dying sooner. In tune: only its brightness leans. */
  private bell(freq: number, when: number, length: number, level: number): void {
    const { length: long, bright } = this.lean("bell")
    this.tone(freq, when, length * long, level, "sine")
    this.tone(freq * 2.32, when, length * 0.45, level * 0.26 * bright, "sine")
    this.tone(freq * 4.25, when, length * 0.2, level * 0.1 * bright, "sine")
  }

  private hiss(from: number, to: number, length: number, level: number, q = 1, when = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.master || !this.noise) return
    const t = ctx.currentTime + when
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = "bandpass"
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + Math.min(0.03, length / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(filter).connect(env).connect(this.master)
    src.start(t, (t * 0.37) % 0.5)
    src.stop(t + length + 0.05)
  }

  /** Let go: a soft whoop down, lower for a bigger creature. */
  drop(tier: number): void {
    this.score.act("drop", tier / 4, null)
    const { pitch, length, bright } = this.lean("drop")
    const f = (DROP_HZ[Math.max(0, Math.min(DROP_HZ.length - 1, tier))] as number) * pitch
    this.tone(f, 0, 0.12 * length, 0.085, "sine", f * 0.55, false)
    this.tone(f * 2.32, 0, 0.05 * length, 0.02 * bright, "sine", f * 1.6, false)
    this.hiss(1500 * bright + f, 700 * bright, 0.1 * length, 0.028, 1.5)
  }

  /** A creature lands: a plop, lower for bigger ones. Many at once are thinned. */
  land(tier: number, speed: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const now = ctx.currentTime
    if (now - this.lastLand < 0.05) {
      this.landsThisBeat++
      if (this.landsThisBeat > 2) return
    } else this.landsThisBeat = 0
    this.lastLand = now
    this.score.act("land", tier / 9, null)
    const { pitch } = this.lean("land")
    const level = Math.min(0.22, 0.04 + speed * 0.012)
    const f = (260 / (1 + tier * 0.16)) * pitch
    this.tone(f * 1.7, 0, 0.14, level, "sine", f, false)
    if (tier >= 6) this.hiss(400, 120, 0.18, level * 0.4, 1)
  }

  /** A merge: a bubbly bloop rising, and the chain's note. */
  merge(tier: number, chain: number): void {
    const { pitch, length } = this.lean("merge")
    const base = (320 - tier * 20) * pitch
    this.tone(base, 0, 0.16 * length, 0.16, "sine", base * 2.3, false)
    const step = Math.min(STEPS - 1, chain - 1 + Math.floor(tier / 3))
    this.score.act("merge", tier / 9, step)
    this.bell(hz(step, ROOT * 2), 0.03, 0.55, 0.14)
    if (chain >= 3) {
      // A sparkle on top that grows with the chain.
      for (let i = 0; i < Math.min(4, chain - 2); i++) this.bell(hz(step + 2 + i * 2, ROOT * 2), 0.09 + i * 0.05, 0.4, 0.06)
    }
    if (tier >= 6) this.tone(90 + tier * 6, 0, 0.35, 0.18, "triangle", 60, false)
  }

  /** A kind met for the first time: a little fanfare. */
  newKind(): void {
    this.score.act("new-kind", 0.6, 5)
    ;[0, 2, 4, 5].forEach((s, i) => {
      this.bell(hz(s + 5, ROOT), 0.12 + i * 0.09, 0.7, 0.13)
    })
  }

  /** The egg cracks: three times, each sharper, a low heartbeat under each. */
  crack(step: number): void {
    this.score.act("crack", (step + 1) / 3, null)
    this.hiss(5200 - step * 600, 1600, 0.09 + step * 0.03, 0.12 + step * 0.06, 3)
    this.tone(1900 - step * 250, 0, 0.06, 0.06 + step * 0.03, "triangle", 700, false)
    this.tone(70, 0, 0.18, 0.18 + step * 0.05, "sine", 48, false)
  }

  /** The roar: a growl with a deep body under it, each dragon its own; then a fanfare as it flies. */
  roar(kind: DragonKind): void {
    this.score.act("roar", 1, 0)
    const ctx = this.ready()
    const base = kind === "storm" ? 88 : kind === "ember" ? 105 : kind === "jade" ? 135 : kind === "honey" ? 98 : kind === "frost" ? 148 : 160
    if (ctx && this.master) {
      const t = ctx.currentTime
      // The growl, shaking.
      const osc = ctx.createOscillator()
      osc.type = kind === "moon" || kind === "frost" ? "triangle" : "sawtooth"
      osc.frequency.setValueAtTime(base, t)
      osc.frequency.exponentialRampToValueAtTime(base * 2.1, t + 0.18)
      osc.frequency.exponentialRampToValueAtTime(base * 0.62, t + 1.1)
      const wobble = ctx.createOscillator()
      wobble.frequency.value = 23
      const depth = ctx.createGain()
      depth.gain.value = base * 0.12
      wobble.connect(depth).connect(osc.frequency)
      const filter = ctx.createBiquadFilter()
      filter.type = "lowpass"
      filter.frequency.setValueAtTime(500, t)
      filter.frequency.exponentialRampToValueAtTime(2400, t + 0.2)
      filter.frequency.exponentialRampToValueAtTime(320, t + 1.1)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, t)
      env.gain.exponentialRampToValueAtTime(0.34, t + 0.05)
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.2)
      osc.connect(filter).connect(env).connect(this.master)
      osc.start(t)
      osc.stop(t + 1.3)
      wobble.start(t)
      wobble.stop(t + 1.3)
      // The body you feel more than hear.
      const sub = ctx.createOscillator()
      sub.type = "sine"
      sub.frequency.setValueAtTime(62, t)
      sub.frequency.exponentialRampToValueAtTime(36, t + 1.0)
      const subEnv = ctx.createGain()
      subEnv.gain.setValueAtTime(0.0001, t)
      subEnv.gain.exponentialRampToValueAtTime(0.5, t + 0.03)
      subEnv.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
      sub.connect(subEnv).connect(this.master)
      sub.start(t)
      sub.stop(t + 1.2)
    }
    // The shell bursting, and the breath: fire's roar, leaves' rustle, the moon's chime of air, the storm's thunder.
    this.hiss(3200, 700, 0.3, 0.22, 1.5)
    this.hiss(kind === "moon" || kind === "frost" ? 4000 : 1100, kind === "moon" || kind === "frost" ? 1800 : 180, 1.1, kind === "storm" ? 0.2 : 0.14, 0.6, 0.05)
    if (kind === "storm") this.hiss(6000, 300, 0.5, 0.2, 0.4, 0.35)
    const tune = [0, 4, 7, 9, 12, 9, 12, 14]
    tune.forEach((s, i) => {
      this.bell(hz(s, ROOT), 1.0 + i * 0.11, 0.9, 0.13)
    })
    this.bell(hz(15, ROOT), 1.95, 1.8, 0.15)
  }

  /** What was let go landed on its twin: two quick glasses, a step higher for each in a row. */
  match(run: number): void {
    const step = Math.min(STEPS - 3, 3 + run)
    this.score.act("match", Math.min(1, run / 5), step)
    this.bell(hz(step), 0.05, 0.4, 0.09)
    this.bell(hz(step + 2), 0.12, 0.5, 0.09)
  }

  /** A dragon at home says hello: small and high for a hatchling, deeper each age, never the same twice running. */
  hello(dragon: DragonKind, age: number): void {
    this.score.act("press", 0.4, null)
    const { pitch, length, bright } = this.lean("hello")
    const base = (dragon === "storm" ? 176 : dragon === "ember" ? 210 : dragon === "honey" ? 196 : dragon === "jade" ? 262 : 300) * ([1.7, 1.35, 1.1, 0.9][age] ?? 1) * pitch
    this.tone(base, 0, 0.22 * length, 0.13, "triangle", base * 1.6, true)
    this.tone(base * 1.4, 0.16 * length, 0.34 * length, 0.11, "triangle", base * 0.85, true)
    this.hiss(900 * bright, 2400 * bright, 0.35, 0.05, 0.8, 0.12)
  }

  powerReady(): void {
    this.score.act("power-ready", 0.5, 7)
    ;[7, 9, 12].forEach((s, i) => {
      this.bell(hz(s, ROOT), i * 0.07, 0.6, 0.1)
    })
  }

  power(kind: "pop" | "rainbow" | "shrink"): void {
    this.score.act("power", 0.6, null)
    if (kind === "pop") {
      this.hiss(2500, 400, 0.25, 0.2, 1)
      this.tone(500, 0, 0.18, 0.16, "triangle", 120, false)
    } else if (kind === "rainbow") {
      for (let i = 0; i < 8; i++) this.bell(hz(i * 1 + 3, ROOT * 2), i * 0.035, 0.4, 0.07)
    } else {
      this.tone(900, 0, 0.3, 0.14, "sine", 300, true)
    }
  }

  /** A dragon's trick: a small roar of its own, then what it does. */
  trick(kind: TrickKind, dragon: DragonKind): void {
    this.score.act("trick", 0.8, null)
    const { pitch } = this.lean("trick")
    const base = (dragon === "storm" ? 176 : dragon === "ember" ? 210 : dragon === "honey" ? 196 : 285) * pitch
    this.tone(base, 0, 0.3, 0.13, "triangle", base * 1.7, false)
    this.tone(base * 1.5, 0.12, 0.35, 0.09, "triangle", base * 0.8, false)
    if (kind === "flame") this.hiss(700, 2600, 0.6, 0.16, 0.7, 0.1)
    else if (kind === "petals") for (let i = 0; i < 6; i++) this.bell(hz(10 - i), 0.12 + i * 0.05, 0.5, 0.06)
    else if (kind === "moonlight") for (let i = 0; i < 7; i++) this.bell(hz(2 + i), 0.1 + i * 0.12, 0.9, 0.06)
    else if (kind === "spark") {
      this.hiss(6000, 900, 0.16, 0.18, 0.6, 0.12)
      this.hiss(900, 200, 0.5, 0.12, 0.5, 0.2)
    } else if (kind === "honey") for (let i = 0; i < 4; i++) this.tone(300 - i * 34, 0.12 + i * 0.09, 0.22, 0.11, "sine", 190 - i * 20, false)
    else {
      this.hiss(5200, 2600, 0.7, 0.08, 1.2, 0.08)
      for (let i = 0; i < 4; i++) this.bell(hz(12 - i * 2), 0.15 + i * 0.08, 0.4, 0.05)
    }
  }

  fizzle(): void {
    this.score.act("fizzle", 0.2, null)
    this.hiss(2000 * this.lean("fizzle").bright, 600, 0.3, 0.06, 2)
  }

  bumper(): void {
    this.score.act("bumper", 0.4, null)
    const { pitch, length } = this.lean("bumper")
    this.tone(380 * pitch, 0, 0.16 * length, 0.1, "triangle", 760 * pitch, false)
    this.tone(760 * pitch, 0, 0.08, 0.04, "sine", 1100 * pitch, false)
  }

  /** The wind is coming: a breath in. */
  gustWarn(): void {
    this.score.act("gust-warn", 0.4, null)
    this.hiss(250, 520 * this.lean("gust-warn").bright, 1.1, 0.045, 1.2)
  }

  /** The globe is about to be shaken: a rattle of ice. */
  shakeWarn(): void {
    this.score.act("shake-warn", 0.4, null)
    for (let i = 0; i < 6; i++) this.tone(2100 + (i % 3) * 340, i * 0.17, 0.05, 0.03 + i * 0.006, "sine", 0, false)
  }

  shake(): void {
    this.score.act("shake", 0.7, null)
    const { pitch } = this.lean("shake")
    this.hiss(900, 4200, 0.5, 0.12, 0.7)
    this.tone(140 * pitch, 0, 0.3, 0.16, "sine", 70 * pitch, false)
  }

  gust(): void {
    this.score.act("gust", 0.6, null)
    this.hiss(300, 900, 1.2, 0.1, 0.5)
  }

  streak(n: number): void {
    this.score.act("streak", Math.min(1, n / 10), Math.min(12, 4 + n))
    this.bell(hz(Math.min(12, 4 + n), ROOT * 2), 0, 0.3, 0.06)
  }

  star(i: number): void {
    this.score.act("star", 0.8, 9 + i * 2)
    this.bell(hz(9 + i * 2, ROOT), 0, 0.9, 0.16)
    this.bell(hz(11 + i * 2, ROOT), 0.08, 0.9, 0.1)
  }

  sweep(): void {
    this.score.act("sweep", 0.7, null)
    this.hiss(600, 4000, 0.6, 0.12, 0.8)
    for (let i = 0; i < 5; i++) this.bell(hz(12 - i, ROOT), i * 0.06, 0.4, 0.06)
  }

  overflow(): void {
    this.score.act("overflow", 0.8, null)
    this.tone(330, 0, 0.3, 0.12, "triangle", 247, true)
    this.tone(262, 0.22, 0.5, 0.12, "triangle", 196, true)
  }

  /** The jar is nearly over the line: a soft tick, faster as it fills. */
  warn(near: number): void {
    this.score.act("warn", near, null)
    const f = (820 + near * 420) * this.lean("warn").pitch
    this.tone(f, 0, 0.05, 0.045, "sine", f * 0.82, false)
  }

  /** A problem came back: what it meant. */
  good(): void {
    this.score.act("good", 0.8, 5)
    ;[0, 4, 7, 12].forEach((s, i) => {
      this.bell(hz(s + 5, ROOT), i * 0.07, 0.8, 0.14)
    })
  }

  soft(): void {
    this.score.act("soft", 0.3, 7)
    this.bell(hz(7, ROOT), 0, 0.6, 0.1)
    this.bell(hz(5, ROOT), 0.12, 0.7, 0.08)
  }

  /** A button: a fingertip on the glass. */
  click(): void {
    this.score.act("press", 0.1, null)
    const { pitch, length } = this.lean("click")
    this.tone(1180 * pitch, 0, 0.06 * length, 0.055, "sine", 1240 * pitch, false)
    this.tone(2740 * pitch, 0, 0.03, 0.015, "sine", 0, false)
  }
}
