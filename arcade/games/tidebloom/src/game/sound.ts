// Every sound is synthesized: no audio files. Pieces land with a wooden
// "tock" that is deeper for bigger pieces. A clear plays a run of marimba
// notes, one per tile, outward from the piece, and the run starts higher with
// each step of the swell, so a streak climbs. The kit owns the AudioContext:
// suspended while paused, while sound is off, and after time is up.

/** A major pentatonic over three octaves. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36]
const ROOT = 330 // E4

const hz = (step: number, root = ROOT) => root * 2 ** ((SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] as number) / 12)

export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private dry: GainNode | null = null
  private wet: GainNode | null = null
  private noise: AudioBuffer | null = null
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
    compressor.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.6
    master.connect(compressor).connect(ctx.destination)
    this.master = master
    const dry = ctx.createGain()
    dry.connect(master)
    const wet = ctx.createGain()
    wet.gain.value = 0.18
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.19
    const feedback = ctx.createGain()
    feedback.gain.value = 0.28
    const tone = ctx.createBiquadFilter()
    tone.type = "lowpass"
    tone.frequency.value = 2400
    wet.connect(delay).connect(tone).connect(feedback).connect(delay)
    tone.connect(master)
    this.dry = dry
    this.wet = wet
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 7741
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    return ctx
  }

  /** A marimba-like note: sine with a quick inharmonic partial, into the echo. */
  private mallet(freq: number, when = 0, length = 0.45, level = 0.22, echo = true): void {
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.wet) return
    const t = ctx.currentTime + when
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    const a = ctx.createOscillator()
    a.type = "sine"
    a.frequency.value = freq
    const b = ctx.createOscillator()
    b.type = "sine"
    b.frequency.value = freq * 3.98
    const bg = ctx.createGain()
    bg.gain.setValueAtTime(0.35, t)
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.08)
    a.connect(env)
    b.connect(bg).connect(env)
    env.connect(this.dry)
    if (echo) env.connect(this.wet)
    a.start(t)
    b.start(t)
    a.stop(t + length + 0.05)
    b.stop(t + 0.12)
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
    src.start(t, Math.random() * 0.5)
    src.stop(t + length + 0.05)
  }

  private slide(from: number, to: number, length: number, level: number, type: OscillatorType = "sine", when = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.dry) return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(this.dry)
    osc.start(t)
    osc.stop(t + length + 0.05)
  }

  pickup(cells: number): void {
    this.slide(420 + cells * 10, 640 + cells * 20, 0.07, 0.07, "triangle")
    this.hiss(1800, 3200, 0.06, 0.03, 2)
  }

  /** A piece lands: a wooden tock, deeper the bigger it is. */
  place(cells: number): void {
    const low = 190 - Math.min(9, cells) * 9
    this.slide(low * 1.6, low, 0.12, 0.32)
    this.mallet(low * 4.1, 0, 0.09, 0.12, false)
    this.hiss(900, 300, 0.1, 0.06, 1.2)
  }

  back(): void {
    this.slide(520, 300, 0.16, 0.08, "triangle")
  }

  /** One tile of a clear, i steps out from the piece. The run climbs with the swell. */
  burst(i: number, swell: number): void {
    const step = Math.min(SCALE.length - 1, Math.max(0, swell - 1) * 2 + Math.floor(i / 2))
    this.mallet(hz(step), 0, 0.5, 0.15)
  }

  /** The wash of a clear: bigger for more lines at once. */
  wash(lines: number, swell: number): void {
    this.hiss(500, 2400, 0.35 + lines * 0.08, 0.07 + lines * 0.02, 0.8)
    if (lines >= 2) {
      const base = Math.min(8, swell + 3)
      ;[0, 2, 4].forEach((k, n) => {
        this.mallet(hz(base + k), 0.05 + n * 0.06, 0.8, 0.12)
      })
    }
  }

  freed(): void {
    this.slide(600, 1300, 0.12, 0.12, "sine")
    this.slide(900, 1700, 0.1, 0.1, "sine", 0.1)
    this.mallet(hz(12), 0.18, 0.5, 0.1)
  }

  bloom(): void {
    this.mallet(hz(9), 0, 0.9, 0.12)
    this.mallet(hz(11), 0.07, 0.9, 0.1)
  }

  crack(): void {
    this.hiss(3000, 1200, 0.12, 0.12, 3)
    this.slide(300, 160, 0.08, 0.1, "square")
  }

  kelp(): void {
    this.hiss(1200, 4000, 0.22, 0.07, 1.5)
  }

  puff(): void {
    this.slide(160, 420, 0.25, 0.3)
    this.hiss(400, 4000, 0.4, 0.12, 0.6)
  }

  pearl(): void {
    this.mallet(hz(13), 0, 0.6, 0.1)
    this.mallet(hz(15), 0.06, 0.6, 0.08)
  }

  /** The swell rose: a shimmer that climbs with it. */
  swell(level: number): void {
    for (let k = 0; k < 3; k++) this.mallet(hz(4 + level + k * 2), k * 0.045, 0.3, 0.06)
  }

  deal(): void {
    this.hiss(400, 1400, 0.3, 0.05, 0.9)
  }

  win(): void {
    ;[0, 2, 4, 5, 7, 9].forEach((s, i) => {
      this.mallet(hz(s + 2), i * 0.085, 0.9, 0.18)
    })
    this.mallet(hz(12), 0.6, 1.4, 0.18)
  }

  over(): void {
    this.mallet(hz(4), 0, 0.6, 0.12)
    this.mallet(hz(2), 0.14, 0.8, 0.1)
  }

  shell(i: number): void {
    this.mallet(hz(7 + i * 2), 0, 0.8, 0.17)
  }

  good(): void {
    ;[0, 4, 7, 12].forEach((s, i) => {
      this.mallet(hz(s), i * 0.07, 0.8, 0.16)
    })
  }

  soft(): void {
    this.mallet(hz(4), 0, 0.6, 0.11)
    this.mallet(hz(2), 0.12, 0.7, 0.09)
  }

  hint(): void {
    this.mallet(hz(10), 0, 0.4, 0.08)
    this.mallet(hz(12), 0.08, 0.5, 0.08)
  }

  click(): void {
    this.slide(900, 1200, 0.05, 0.05, "triangle")
  }
}
