// Every sound is synthesised: no audio files. A merge is a bubbly bloop and a
// note; each merge in a chain plays the next note up a bright scale, so a
// long chain climbs like a firework. Bigger creatures land lower and softer.
// The kit owns the AudioContext: it is suspended while paused, while sound is
// off and after time is up, so nothing here watches for those.

/** A major pentatonic over three octaves. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36]
const ROOT = 262 // C4

const hz = (step: number, root = ROOT) => root * 2 ** ((SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] as number) / 12)

export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private dry: GainNode | null = null
  private wet: GainNode | null = null
  private noise: AudioBuffer | null = null
  private lastLand = 0
  private landsThisBeat = 0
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

  /** A bell: a sine with a bright partial. */
  private bell(freq: number, when: number, length: number, level: number): void {
    this.tone(freq, when, length, level, "sine")
    this.tone(freq * 2.01, when, length * 0.6, level * 0.35, "sine")
    this.tone(freq * 3.02, when, length * 0.3, level * 0.12, "triangle")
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

  /** Let go: a soft whoop down. */
  drop(): void {
    this.tone(700, 0, 0.12, 0.08, "sine", 380, false)
    this.hiss(1800, 900, 0.1, 0.03, 1.5)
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
    const level = Math.min(0.22, 0.04 + speed * 0.012)
    const f = 260 / (1 + tier * 0.16)
    this.tone(f * 1.7, 0, 0.14, level, "sine", f, false)
    if (tier >= 6) this.hiss(400, 120, 0.18, level * 0.4, 1)
  }

  /** A merge: a bubbly bloop rising, and the chain's note. */
  merge(tier: number, chain: number): void {
    const base = 180 + tier * 22
    this.tone(base, 0, 0.16, 0.16, "sine", base * 2.6, false)
    const step = Math.min(SCALE.length - 1, chain - 1 + Math.floor(tier / 3))
    this.bell(hz(step, ROOT * 2), 0.03, 0.55, 0.14)
    if (chain >= 3) {
      // A sparkle on top that grows with the chain.
      for (let i = 0; i < Math.min(4, chain - 2); i++) this.bell(hz(step + 2 + i * 2, ROOT * 2), 0.09 + i * 0.05, 0.4, 0.06)
    }
    if (tier >= 6) this.tone(90 + tier * 6, 0, 0.35, 0.18, "triangle", 60, false)
  }

  /** A kind met for the first time: a little fanfare. */
  newKind(): void {
    ;[0, 2, 4, 5].forEach((s, i) => {
      this.bell(hz(s + 5, ROOT), 0.12 + i * 0.09, 0.7, 0.13)
    })
  }

  /** Two eggs meet: shell cracks, a roar, and a fanfare as the dragon flies. */
  dragon(): void {
    this.hiss(3000, 800, 0.25, 0.18, 2)
    this.hiss(5000, 1500, 0.15, 0.12, 3, 0.12)
    const ctx = this.ready()
    if (ctx && this.master) {
      const t = ctx.currentTime + 0.3
      const osc = ctx.createOscillator()
      osc.type = "sawtooth"
      osc.frequency.setValueAtTime(110, t)
      osc.frequency.exponentialRampToValueAtTime(220, t + 0.25)
      osc.frequency.exponentialRampToValueAtTime(70, t + 1.0)
      const filter = ctx.createBiquadFilter()
      filter.type = "lowpass"
      filter.frequency.setValueAtTime(600, t)
      filter.frequency.exponentialRampToValueAtTime(1800, t + 0.3)
      filter.frequency.exponentialRampToValueAtTime(300, t + 1.0)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, t)
      env.gain.exponentialRampToValueAtTime(0.28, t + 0.08)
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
      osc.connect(filter).connect(env).connect(this.master)
      osc.start(t)
      osc.stop(t + 1.2)
    }
    this.hiss(900, 200, 1.0, 0.12, 0.7, 0.3)
    const tune = [0, 4, 7, 9, 12, 9, 12, 14]
    tune.forEach((s, i) => {
      this.bell(hz(s, ROOT), 1.2 + i * 0.12, 0.9, 0.14)
    })
    this.bell(hz(15, ROOT), 2.25, 1.8, 0.16)
  }

  powerReady(): void {
    ;[7, 9, 12].forEach((s, i) => {
      this.bell(hz(s, ROOT), i * 0.07, 0.6, 0.1)
    })
  }

  power(kind: "pop" | "rainbow" | "shrink"): void {
    if (kind === "pop") {
      this.hiss(2500, 400, 0.25, 0.2, 1)
      this.tone(500, 0, 0.18, 0.16, "triangle", 120, false)
    } else if (kind === "rainbow") {
      for (let i = 0; i < 8; i++) this.bell(hz(i * 1 + 3, ROOT * 2), i * 0.035, 0.4, 0.07)
    } else {
      this.tone(900, 0, 0.3, 0.14, "sine", 300, true)
    }
  }

  fizzle(): void {
    this.hiss(2000, 600, 0.3, 0.06, 2)
  }

  bumper(): void {
    this.tone(380, 0, 0.16, 0.14, "square", 760, false)
  }

  gust(): void {
    this.hiss(300, 900, 1.2, 0.1, 0.5)
  }

  streak(n: number): void {
    this.bell(hz(Math.min(12, 4 + n), ROOT * 2), 0, 0.3, 0.06)
  }

  star(i: number): void {
    this.bell(hz(9 + i * 2, ROOT), 0, 0.9, 0.16)
    this.bell(hz(11 + i * 2, ROOT), 0.08, 0.9, 0.1)
  }

  sweep(): void {
    this.hiss(600, 4000, 0.6, 0.12, 0.8)
    for (let i = 0; i < 5; i++) this.bell(hz(12 - i, ROOT), i * 0.06, 0.4, 0.06)
  }

  overflow(): void {
    this.tone(330, 0, 0.3, 0.12, "triangle", 247, true)
    this.tone(262, 0.22, 0.5, 0.12, "triangle", 196, true)
  }

  /** The jar is nearly over the line: a soft tick, faster as it fills. */
  warn(): void {
    this.tone(1100, 0, 0.05, 0.05, "sine", 900, false)
  }

  /** A problem came back: what it meant. */
  good(): void {
    ;[0, 4, 7, 12].forEach((s, i) => {
      this.bell(hz(s + 5, ROOT), i * 0.07, 0.8, 0.14)
    })
  }

  soft(): void {
    this.bell(hz(7, ROOT), 0, 0.6, 0.1)
    this.bell(hz(5, ROOT), 0.12, 0.7, 0.08)
  }

  click(): void {
    this.tone(900, 0, 0.05, 0.06, "triangle", 1300, false)
  }
}
