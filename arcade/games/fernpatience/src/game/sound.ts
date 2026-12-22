// Every sound is made in code. Cards are paper: a flick, then a soft knock on
// moss, never twice at the same pitch. Homes ring like small wooden keys: each
// suit has its own voice and each rank its own note, so bringing a suit home
// plays a tune and a finished game a whole one. The kit owns the AudioContext:
// suspended while paused, while sound is off, and after time is up.

/** A warm pentatonic, one note a rank. */
const RANK = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28]
const ROOT = 261.63
const SUIT = [1, 0.75, 1.125, 0.84375] as const

const hz = (semi: number, root = ROOT) => root * 2 ** (semi / 12)

export class Sound {
  private ctx: AudioContext | null = null
  private dry: GainNode | null = null
  private wet: GainNode | null = null
  private noise: AudioBuffer | null = null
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
    press.threshold.value = -15
    press.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.62
    master.connect(press).connect(ctx.destination)
    const dry = ctx.createGain()
    dry.connect(master)
    // A clearing among trees: two short echoes, each softer and darker.
    const wet = ctx.createGain()
    wet.gain.value = 0.2
    for (const [time, back] of [
      [0.137, 0.3],
      [0.211, 0.24],
    ] as const) {
      const delay = ctx.createDelay(1)
      delay.delayTime.value = time
      const feed = ctx.createGain()
      feed.gain.value = back
      const tone = ctx.createBiquadFilter()
      tone.type = "lowpass"
      tone.frequency.value = 1900
      wet.connect(delay).connect(tone).connect(feed).connect(delay)
      tone.connect(master)
    }
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 9173
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.dry = dry
    this.wet = wet
    this.noise = buffer
    return ctx
  }

  /** A little different every time. */
  private vary(by = 0.06): number {
    this.turn = (this.turn * 5 + 3) % 32
    return 1 + ((this.turn / 31) * 2 - 1) * by
  }

  private key(freq: number, when = 0, length = 0.7, level = 0.16, bright = 0.3): void {
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.wet) return
    const t = ctx.currentTime + when
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.004)
    env.gain.exponentialRampToValueAtTime(level * 0.35, t + length * 0.25)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    env.connect(this.dry)
    env.connect(this.wet)
    for (const [k, amount, tail] of [
      [1, 1, length],
      [2.01, bright * 0.5, length * 0.4],
      [5.4, bright * 0.35, 0.07],
    ] as const) {
      const osc = ctx.createOscillator()
      osc.type = "sine"
      osc.frequency.value = freq * k
      const g = ctx.createGain()
      g.gain.setValueAtTime(amount, t)
      g.gain.exponentialRampToValueAtTime(0.0008, t + tail)
      osc.connect(g).connect(env)
      osc.start(t)
      osc.stop(t + tail + 0.05)
    }
  }

  private brush(from: number, to: number, length: number, level: number, q = 0.9, when = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.noise) return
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
    env.gain.exponentialRampToValueAtTime(level, t + Math.min(0.012, length / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(filter).connect(env).connect(this.dry)
    src.start(t, (this.turn / 32) * 0.7)
    src.stop(t + length + 0.05)
  }

  private thump(from: number, to: number, length: number, level: number, when = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.dry) return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    osc.type = "sine"
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(this.dry)
    osc.start(t)
    osc.stop(t + length + 0.05)
  }

  lift(cards: number): void {
    const v = this.vary()
    this.brush(2400 * v, 4600 * v, 0.055, 0.07)
    if (cards > 2) this.brush(1800 * v, 3600 * v, 0.07, 0.04, 0.9, 0.025)
  }

  /** Cards laid on a column: heavier for more of them. */
  lay(cards: number, when = 0): void {
    const v = this.vary(0.09)
    this.brush(3000 * v, 900, 0.07, 0.11, 0.7, when)
    this.thump((170 - Math.min(8, cards) * 8) * v, 82, 0.1, 0.24, when)
  }

  turnStock(cards: number): void {
    for (let i = 0; i < cards; i++) {
      const v = this.vary(0.1)
      this.brush(1500 * v, 4200 * v, 0.065, 0.1, 0.8, i * 0.05)
      this.thump(210 * v, 130, 0.05, 0.08, i * 0.05 + 0.03)
    }
  }

  around(): void {
    for (let i = 0; i < 6; i++) this.brush((1300 + i * 260) * this.vary(), 2600 + i * 200, 0.05, 0.06, 0.8, i * 0.028)
    this.thump(150, 80, 0.12, 0.2, 0.17)
  }

  turnUp(when = 0): void {
    const v = this.vary()
    this.brush(1900 * v, 5200 * v, 0.06, 0.08, 1, when)
    this.key(hz(19) * v, when + 0.04, 0.22, 0.04, 0.1)
  }

  /** A card home: its suit's voice, its rank's note. */
  home(suit: number, rank: number, when = 0): void {
    this.lay(1, when)
    const base = hz(RANK[rank] ?? 0) * (SUIT[suit] ?? 1)
    this.key(base, when + 0.02, 0.85, 0.17, 0.35)
    if (rank === 0) this.key(base * 2, when + 0.09, 0.7, 0.09, 0.2)
  }

  /** A whole suit, or a whole run, is home. */
  suit(suit: number): void {
    const root = SUIT[suit] ?? 1
    for (const [i, s] of [0, 4, 7, 12, 16, 19].entries()) this.key(hz(s) * root, 0.05 + i * 0.07, 1.1, 0.13, 0.3)
    this.brush(900, 5200, 0.5, 0.05, 0.6)
  }

  no(): void {
    const v = this.vary()
    this.thump(150 * v, 118, 0.07, 0.14)
    this.thump(142 * v, 106, 0.08, 0.11, 0.075)
  }

  back(): void {
    const v = this.vary()
    this.brush(3600 * v, 1400, 0.08, 0.07)
    this.thump(140, 90, 0.07, 0.1, 0.03)
  }

  undo(): void {
    const v = this.vary()
    this.brush(4200 * v, 1500 * v, 0.1, 0.08)
    this.key(hz(9) * v, 0, 0.18, 0.05, 0.1)
    this.key(hz(4) * v, 0.055, 0.22, 0.05, 0.1)
  }

  hint(): void {
    this.brush(700, 1500, 0.09, 0.05, 2)
    this.brush(700, 1700, 0.09, 0.05, 2, 0.13)
    this.key(hz(16), 0.24, 0.5, 0.07, 0.2)
  }

  squeak(): void {
    const v = this.vary(0.16)
    this.thump(760 * v, 1240 * v, 0.07, 0.07)
    this.thump(980 * v, 1500 * v, 0.06, 0.05, 0.085)
  }

  stuck(): void {
    this.key(hz(9), 0, 0.6, 0.1, 0.15)
    this.key(hz(7), 0.16, 0.7, 0.09, 0.15)
    this.key(hz(2), 0.34, 1, 0.09, 0.15)
  }

  /** The flourish: rises, opens, and settles. */
  win(): void {
    for (const [i, s] of [0, 4, 7, 9, 12, 16, 19, 21, 24].entries()) this.key(hz(s), i * 0.075, 1.2, 0.13, 0.35)
    for (const s of [0, 7, 16, 24]) this.key(hz(s), 0.78, 2.4, 0.11, 0.3)
    this.brush(500, 3800, 1.4, 0.06, 0.5, 0.2)
  }

  whirl(at: number): void {
    this.key(hz(RANK[(at * 5) % 13] ?? 0, ROOT * 2), 0, 0.5, 0.035, 0.15)
  }

  good(): void {
    for (const [i, s] of [0, 7, 12, 16].entries()) this.key(hz(s), i * 0.08, 0.9, 0.14)
  }

  soft(): void {
    this.key(hz(7), 0, 0.6, 0.1, 0.15)
    this.key(hz(4), 0.13, 0.8, 0.09, 0.15)
  }

  dig(): void {
    for (let i = 0; i < 6; i++) this.brush(500 * this.vary(0.2), 1300, 0.09, 0.12, 0.8, i * 0.13)
  }

  click(): void {
    this.thump(420 * this.vary(), 300, 0.045, 0.08)
    this.brush(2600, 3400, 0.03, 0.04)
  }

  page(): void {
    this.brush(1100, 3600, 0.16, 0.07, 0.6)
  }
}
