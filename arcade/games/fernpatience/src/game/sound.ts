// Every sound is made in code. Cards are paper: a flick, then a soft knock on
// moss, never twice at the same pitch. Homes ring like small wooden keys: each
// suit has its own voice and each rank its own note, so bringing a suit home
// plays a tune and a finished game a whole one. The kit owns the AudioContext:
// suspended while paused, while sound is off, and after time is up.

import type { ActionName, Did, Scene, Score } from "./score.ts"

/** Five notes of a dusk-coloured scale, one note a rank: a tone, a small third, a fifth, a sixth. */
const RANK = [0, 2, 3, 7, 9, 12, 14, 15, 19, 21, 24, 26, 27]
const ROOT = 233.08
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

  /** Whoever plays the music, when there is one. */
  score: Score | null = null
  private now: Scene | null = null

  /** Where play stands: said again only when it changed. */
  scene(scene: Scene): void {
    const n = this.now
    if (n && n.state === scene.state && n.patience === scene.patience && n.home === scene.home) return
    this.now = scene
    this.score?.scene(scene)
  }

  private did(action: ActionName, did: Did = { weight: 0.3 }): void {
    this.score?.did(action, did)
  }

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
    master.gain.value = 0.9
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
    this.did("lift", { weight: Math.min(1, cards / 13) })
    const v = this.vary()
    this.brush(2400 * v, 4600 * v, 0.055, 0.07)
    if (cards > 2) this.brush(1800 * v, 3600 * v, 0.07, 0.04, 0.9, 0.025)
  }

  /** Cards laid on a column: heavier for more of them. */
  lay(cards: number, when = 0): void {
    if (when === 0) this.did("lay", { weight: Math.min(1, cards / 13) })
    this.land(cards, when)
  }

  private land(cards: number, when: number): void {
    const v = this.vary(0.09)
    this.brush(3000 * v, 900, 0.07, 0.11, 0.7, when)
    this.thump((170 - Math.min(8, cards) * 8) * v, 82, 0.1, 0.24, when)
  }

  turnStock(cards: number): void {
    this.did("draw", { weight: Math.min(1, cards / 7) })
    for (let i = 0; i < cards; i++) {
      const v = this.vary(0.1)
      this.brush(1500 * v, 4200 * v, 0.065, 0.1, 0.8, i * 0.05)
      this.thump(210 * v, 130, 0.05, 0.08, i * 0.05 + 0.03)
    }
  }

  around(): void {
    this.did("around")
    for (let i = 0; i < 6; i++) this.brush((1300 + i * 260) * this.vary(), 2600 + i * 200, 0.05, 0.06, 0.8, i * 0.028)
    this.thump(150, 80, 0.12, 0.2, 0.17)
  }

  turnUp(when = 0): void {
    this.did("turn")
    const v = this.vary()
    this.brush(1900 * v, 5200 * v, 0.06, 0.08, 1, when)
    this.key(hz(19) * v, when + 0.04, 0.22, 0.04, 0.1)
  }

  /** A card home: its suit's voice, its rank's note. */
  home(suit: number, rank: number, when = 0): void {
    this.did("home", { weight: 0.4 + rank / 24, step: rank, voice: suit })
    this.land(1, when)
    const base = hz(RANK[rank] ?? 0) * (SUIT[suit] ?? 1)
    this.key(base, when + 0.02, 0.85, 0.17, 0.35)
    if (rank === 0) this.key(base * 2, when + 0.09, 0.7, 0.09, 0.2)
  }

  /** A whole suit, or a whole run, is home: up the scale, by one of four ways. */
  suit(suit: number): void {
    this.did("suit", { weight: 1, voice: suit })
    const root = SUIT[suit] ?? 1
    for (const [i, s] of this.way([[0, 3, 7, 12, 15, 19], [0, 7, 9, 12, 19, 24], [3, 7, 12, 14, 19, 21], [0, 2, 7, 12, 15, 24]]).entries()) this.key(hz(s) * root, 0.05 + i * 0.07, 1.1, 0.13, 0.3)
    this.brush(900 * this.vary(), 5200, 0.5, 0.05, 0.6)
  }

  private turns = 0
  /** One of several ways to say the same thing, each in its turn. */
  private way<T>(ways: readonly T[]): T {
    this.turns++
    return ways[this.turns % ways.length] as T
  }

  no(): void {
    this.did("no")
    const v = this.vary()
    this.thump(150 * v, 118, 0.07, 0.14)
    this.thump(142 * v, 106, 0.08, 0.11, 0.075)
  }

  back(): void {
    this.did("back")
    const v = this.vary()
    this.brush(3600 * v, 1400, 0.08, 0.07)
    this.thump(140, 90, 0.07, 0.1, 0.03)
  }

  undo(): void {
    this.did("undo")
    const v = this.vary()
    this.brush(4200 * v, 1500 * v, 0.1, 0.08)
    this.key(hz(9) * v, 0, 0.18, 0.05, 0.1)
    this.key(hz(3) * v, 0.055, 0.22, 0.05, 0.1)
  }

  hint(): void {
    this.did("hint")
    this.brush(700, 1500, 0.09, 0.05, 2)
    this.brush(700, 1700, 0.09, 0.05, 2, 0.13)
    this.key(hz(this.way([15, 14, 19])), 0.24, 0.5, 0.07, 0.2)
  }

  squeak(): void {
    this.did("tickle")
    const v = this.vary(0.16)
    this.thump(760 * v, 1240 * v, 0.07, 0.07)
    this.thump(980 * v, 1500 * v, 0.06, 0.05, 0.085)
  }

  stuck(): void {
    this.did("stuck")
    for (const [i, s] of this.way([[9, 7, 2], [12, 7, 3], [7, 3, 0]]).entries()) this.key(hz(s), i * 0.17, 0.6 + i * 0.2, 0.1, 0.15)
  }

  /** The flourish: rises, opens, and settles. */
  win(): void {
    this.did("win", { weight: 1 })
    for (const [i, s] of this.way([[0, 3, 7, 9, 12, 15, 19, 21, 24], [0, 7, 3, 12, 9, 15, 14, 21, 24], [3, 7, 12, 9, 14, 19, 15, 21, 27]]).entries()) this.key(hz(s), i * 0.075, 1.2, 0.13, 0.35)
    for (const s of [0, 7, 15, 24]) this.key(hz(s), 0.78, 2.4, 0.11, 0.3)
    this.brush(500, 3800, 1.4, 0.06, 0.5, 0.2)
  }

  whirl(at: number): void {
    this.did("whirl", { weight: 0.2, step: (at * 5) % 13 })
    this.key(hz(RANK[(at * 5) % 13] ?? 0, ROOT * 2), 0, 0.5, 0.035, 0.15)
  }

  good(): void {
    this.did("good")
    for (const [i, s] of this.way([[0, 7, 12, 15], [3, 7, 12, 19], [0, 9, 12, 14]]).entries()) this.key(hz(s), i * 0.08, 0.9, 0.14)
  }

  soft(): void {
    this.did("soft")
    for (const [i, s] of this.way([[7, 3], [9, 7], [3, 2]]).entries()) this.key(hz(s), i * 0.13, 0.6 + i * 0.2, 0.1, 0.15)
  }

  dig(): void {
    this.did("dig")
    for (let i = 0; i < 6; i++) this.brush(500 * this.vary(0.2), 1300, 0.09, 0.12, 0.8, i * 0.13)
  }

  click(): void {
    this.did("click")
    this.thump(420 * this.vary(), 300, 0.045, 0.08)
    this.brush(2600, 3400, 0.03, 0.04)
  }

  page(): void {
    this.did("page")
    this.brush(1100 * this.vary(0.12), 3600, 0.16, 0.07, 0.6)
  }

  /** Someone comes to see Burr: two small calls, higher for the small and winged. */
  guest(id: number, flies: boolean): void {
    this.did("guest", { weight: 0.3, step: id % 13 })
    const at = (flies ? 24 : 12) + (RANK[id % 5] as number)
    for (const [i, s] of this.way([[0, 3], [3, 0], [0, 7], [2, 0]]).entries()) this.key(hz(at + s), i * 0.12, 0.28, 0.06, flies ? 0.1 : 0.5)
  }

  /** Burr rolls over the cards: each one caught ticks, quicker and higher. */
  caught(n: number): void {
    if (n === 0) this.did("roll", { weight: 1 })
    this.brush(1200 + n * 60, 2600 + n * 70, 0.05, 0.1, 0.8)
    if (n % 4 === 0) this.key(hz(RANK[(n / 4) % 13] as number), 0, 0.3, 0.07, 0.2)
  }
}
