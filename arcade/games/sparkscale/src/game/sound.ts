// Sounds made in Web Audio, nothing loaded: a splash, a bubbly pop, a pearl's
// chime, a purchase's little run of notes, a geyser's whoosh, a visitor's bell.
// Through the host's sound setting (`arcade.audio()` is suspended while sound
// is off or the game is paused), and quiet: this plays over a child's room.

export class Sound {
  private readonly get: () => AudioContext | null
  private readonly on: () => boolean
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private lastChime = 0

  constructor(get: () => AudioContext | null, on: () => boolean) {
    this.get = get
    this.on = on
  }

  private ctx(): AudioContext | null {
    if (!this.on()) return null
    const ctx = this.get()
    if (ctx?.state !== "running") return null
    if (!this.master) {
      this.master = ctx.createGain()
      this.master.gain.value = 0.32
      this.master.connect(ctx.destination)
    }
    return ctx
  }

  private tone(freq: number, at: number, length: number, type: OscillatorType, gain: number, slide = 0): void {
    const ctx = this.ctx()
    if (!ctx || !this.master) return
    const t = ctx.currentTime + at
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + length)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(g)
    g.connect(this.master)
    o.start(t)
    o.stop(t + length + 0.02)
  }

  private hiss(at: number, length: number, gain: number, from: number, to: number): void {
    const ctx = this.ctx()
    if (!ctx || !this.master) return
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const t = ctx.currentTime + at
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = "bandpass"
    f.Q.value = 1.2
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + length)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(f)
    f.connect(g)
    g.connect(this.master)
    src.start(t)
    src.stop(t + length + 0.02)
  }

  splash(): void {
    this.hiss(0, 0.18, 0.25, 1800, 600)
    this.tone(520 + Math.random() * 140, 0, 0.09, "sine", 0.08, 1.8)
  }

  pop(): void {
    this.tone(700 + Math.random() * 200, 0, 0.08, "sine", 0.1, 1.6)
  }

  /** A pearl's chime, at most a few a second. */
  chime(): void {
    const ctx = this.ctx()
    if (!ctx) return
    if (ctx.currentTime - this.lastChime < 0.3) return
    this.lastChime = ctx.currentTime
    const base = [1046, 1175, 1318, 1568][Math.floor(Math.random() * 4)] as number
    this.tone(base, 0, 0.25, "triangle", 0.05)
    this.tone(base * 1.5, 0.04, 0.2, "sine", 0.03)
  }

  buy(step = 0): void {
    const notes = [523, 659, 784, 1046]
    const k = Math.min(4, step)
    for (let i = 0; i < 3; i++) this.tone((notes[i] as number) * 2 ** (k / 12), i * 0.05, 0.16, "triangle", 0.08)
  }

  open(): void {
    const notes = [523, 659, 784, 1046, 1318]
    for (const [i, n] of notes.entries()) this.tone(n, i * 0.07, 0.3, "triangle", 0.09)
    this.hiss(0.1, 0.5, 0.08, 3000, 6000)
  }

  burst(): void {
    this.hiss(0, 0.9, 0.3, 300, 2400)
    this.tone(110, 0, 0.5, "sine", 0.18, 0.5)
  }

  bell(): void {
    this.tone(1318, 0, 0.6, "sine", 0.08)
    this.tone(1976, 0.08, 0.5, "sine", 0.05)
  }

  good(): void {
    for (const [i, n] of [784, 988, 1175, 1568].entries()) this.tone(n, i * 0.08, 0.3, "triangle", 0.09)
  }

  soft(): void {
    this.tone(523, 0, 0.25, "sine", 0.07)
    this.tone(440, 0.12, 0.3, "sine", 0.06)
  }

  move(): void {
    for (const [i, n] of [392, 523, 659, 784, 1046, 1318].entries()) this.tone(n, i * 0.09, 0.4, "triangle", 0.08)
  }
}
