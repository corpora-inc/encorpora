// Every sound is synthesized: no audio files. Jellies squelch higher as a
// tower grows, a bonk boings, a pinned bonk thwacks, the bell rings. A small
// bouncy tune plays under a round and quickens in the last rush. The kit owns
// the AudioContext: it is suspended while paused, while sound is off and
// after time is up, so nothing here watches for those.

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
const ROOT = 330 // E4
const hz = (step: number, root = ROOT) => root * 2 ** ((SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] as number) / 12)
const semi = (n: number, root = ROOT) => root * 2 ** (n / 12)

/** The tune: bass and a hop of a melody, a bar of eight eighths each. */
const BASS = [0, -5, -3, -5, 0, -5, 2, -1]
const MELODY: (number | null)[][] = [
  [4, null, 7, null, 9, 7, null, 4],
  [2, null, 4, 7, null, 4, 2, null],
  [4, null, 7, null, 12, 9, null, 7],
  [9, 7, 4, null, 2, null, 0, null],
]

export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private music: GainNode | null = null
  private noise: AudioBuffer | null = null
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean
  private beat = 0
  private nextBeatAt = 0
  private playing = false
  private tempo = 1
  private last = new Map<string, number>()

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
    const music = ctx.createGain()
    music.gain.value = 0.32
    music.connect(master)
    this.music = music
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 7177
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    return ctx
  }

  /** Not more than one of a kind every `gap` seconds: a crowd of jellies stays a patter, not a roar. */
  private ok(kind: string, gap: number): boolean {
    const ctx = this.ready()
    if (!ctx) return false
    const t = ctx.currentTime
    if (t - (this.last.get(kind) ?? -1) < gap) return false
    this.last.set(kind, t)
    return true
  }

  private tone(freq: number, length: number, level: number, type: OscillatorType = "sine", when = 0, to?: number, out?: AudioNode | null): void {
    const ctx = this.ready()
    const dest = out ?? this.master
    if (!ctx || !dest) return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(dest)
    osc.start(t)
    osc.stop(t + length + 0.05)
  }

  private hiss(from: number, to: number, length: number, level: number, q = 1, when = 0, type: BiquadFilterType = "bandpass"): void {
    const ctx = this.ready()
    if (!ctx || !this.master || !this.noise) return
    const t = ctx.currentTime + when
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + Math.min(0.02, length / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(filter).connect(env).connect(this.master)
    src.start(t, (this.beat * 0.137) % 0.5)
    src.stop(t + length + 0.05)
  }

  // ─── Play ──────────────────────────────────────────────────────────────────

  /** A jelly lands on a tray: a squelch, higher as the tower grows. */
  grab(height: number, mine: boolean, gold: boolean): void {
    if (!this.ok(mine ? "grab" : "grab-far", mine ? 0.03 : 0.12)) return
    const level = mine ? 0.2 : 0.05
    const base = 220 + Math.min(40, height) * 14
    this.tone(base, 0.11, level, "sine", 0, base * 1.9)
    this.tone(base * 0.5, 0.08, level * 0.6, "triangle", 0, base * 0.8)
    if (gold && mine) {
      this.tone(hz(7, ROOT * 2), 0.5, 0.12, "sine", 0.03)
      this.tone(hz(9, ROOT * 2), 0.6, 0.1, "sine", 0.09)
    }
  }

  /** A wind-up starts: a rising wobble, the child's own louder. */
  charge(mine: boolean): void {
    if (!this.ok(mine ? "charge" : "charge-far", 0.15)) return
    this.tone(180, 0.6, mine ? 0.08 : 0.025, "triangle", 0, 420)
  }

  dash(power: number, mine: boolean): void {
    if (!this.ok(mine ? "dash" : "dash-far", 0.06)) return
    this.hiss(500, 2400, 0.22, (mine ? 0.12 : 0.04) * (0.5 + power), 1.3)
  }

  /**
   * A bonk lands: a thump you feel, a boing, and the jellies scattering. A
   * pin is a thwack on top, a crunch, and the crowd's gasp. Louder near the
   * child.
   */
  bonk(spilled: number, pinned: boolean, near: number): void {
    if (!this.ok("bonk", 0.05)) return
    const level = 0.12 + 0.18 * near
    // The thump: a low body hit, felt more than heard.
    this.tone(110, 0.22, level * 1.4, "sine", 0, 42)
    this.tone(160, 0.28, level, "sine", 0.01, 520)
    this.tone(90, 0.12, level * 0.8, "square", 0, 60)
    this.hiss(3000, 800, 0.12, level * 0.5, 0.8)
    if (pinned) {
      this.tone(70, 0.45, level * 1.5, "triangle", 0.02, 32)
      this.hiss(1500, 200, 0.35, level * 0.9, 0.6, 0.02)
      this.hiss(5000, 1800, 0.08, level * 0.7, 2, 0)
      // The crowd: "ooh".
      this.tone(330, 0.55, level * 0.22, "triangle", 0.12, 250)
      this.tone(415, 0.55, level * 0.18, "triangle", 0.13, 300)
    }
    // Jellies flying: a little scatter of blips.
    const n = Math.min(6, spilled)
    for (let i = 0; i < n; i++) this.tone(600 + i * 120, 0.06, 0.05 * near + 0.02, "sine", 0.04 + i * 0.03, 900 + i * 150)
  }

  /** Clank's shell turns a bonk back: a bright clang. */
  clang(): void {
    if (!this.ok("clang", 0.1)) return
    this.tone(880, 0.35, 0.12, "triangle", 0, 840)
    this.tone(1320, 0.3, 0.08, "sine", 0, 1300)
    this.tone(120, 0.15, 0.12, "sine", 0, 60)
  }

  /** Fizz hops, Zigzag glances off a wall: a quick zip. */
  zip(up: boolean): void {
    if (!this.ok("zip", 0.08)) return
    this.tone(up ? 500 : 900, 0.14, 0.08, "sine", 0, up ? 1400 : 1800)
  }

  /** Gloop's jam lands: a splat. */
  splat(): void {
    if (!this.ok("splat", 0.1)) return
    this.hiss(900, 200, 0.25, 0.12, 0.8)
    this.tone(140, 0.2, 0.1, "sine", 0, 80)
  }

  /** Something is about to happen: the big gold jelly's chime, rain's patter, the squeeze's creak. */
  soon(kind: "rain" | "star" | "squeeze"): void {
    if (kind === "star") for (const [i, st] of [0, 4, 7, 12].entries()) this.tone(hz(st, ROOT * 2), 0.5, 0.09, "sine", i * 0.09)
    else if (kind === "rain") for (let i = 0; i < 8; i++) this.tone(900 + ((i * 377) % 600), 0.05, 0.04, "sine", i * 0.11, 700)
    else this.tone(140, 0.9, 0.1, "sawtooth", 0, 110)
  }

  /** Big Wob gets cross: a rumble. */
  growl(): void {
    this.tone(55, 0.9, 0.3, "sawtooth", 0, 40)
    this.hiss(400, 120, 0.8, 0.12, 0.6)
  }

  clash(): void {
    if (!this.ok("clash", 0.1)) return
    this.tone(300, 0.15, 0.12, "triangle", 0, 150)
    this.tone(400, 0.12, 0.08, "triangle", 0.01, 200)
  }

  shrug(): void {
    if (!this.ok("shrug", 0.1)) return
    this.tone(90, 0.25, 0.16, "sine", 0, 70)
  }

  topple(mine: boolean): void {
    if (!this.ok("topple", 0.1)) return
    const level = mine ? 0.14 : 0.05
    for (let i = 0; i < 4; i++) this.tone(500 - i * 70, 0.09, level, "triangle", i * 0.05, 400 - i * 70)
  }

  splash(water: boolean, mine: boolean): void {
    const level = mine ? 0.2 : 0.08
    if (water) {
      this.hiss(2000, 300, 0.6, level, 0.7)
      this.tone(500, 0.4, level * 0.5, "sine", 0, 150)
    } else {
      this.hiss(3000, 800, 0.7, level * 0.8, 0.5)
      this.tone(700, 0.6, level * 0.4, "sine", 0, 250)
    }
  }

  back(mine: boolean): void {
    this.tone(300, 0.18, mine ? 0.12 : 0.04, "triangle", 0, 700)
  }

  bump(): void {
    if (!this.ok("bump", 0.08)) return
    this.tone(220, 0.22, 0.12, "sine", 0, 500)
  }

  whomp(): void {
    if (!this.ok("whomp", 0.12)) return
    this.tone(120, 0.2, 0.14, "triangle", 0, 70)
  }

  stomp(): void {
    this.tone(60, 0.5, 0.3, "sine", 0, 35)
    this.hiss(800, 120, 0.5, 0.18, 0.6)
  }

  gust(phase: 0 | 1 | 2): void {
    if (phase === 1) this.hiss(300, 700, 1.5, 0.04, 0.6)
    else if (phase === 2) this.hiss(500, 1500, 2.4, 0.09, 0.5)
  }

  flip(): void {
    for (let i = 0; i < 5; i++) this.tone(900, 0.03, 0.05, "square", i * 0.06, 700)
  }

  land(): void {
    if (!this.ok("land", 0.09)) return
    this.tone(380, 0.07, 0.03, "sine", 0, 260)
  }

  count(n: number): void {
    this.tone(n > 0 ? 520 : 1040, n > 0 ? 0.16 : 0.4, 0.14, "triangle")
  }

  rush(): void {
    ;[0, 4, 7].forEach((s, i) => {
      this.tone(hz(s, ROOT * 2), 0.18, 0.1, "square", i * 0.08)
    })
  }

  /** The bell at the end. */
  bell(): void {
    for (const [f, l] of [
      [880, 0.18],
      [1320, 0.08],
      [1760, 0.05],
    ] as const) {
      this.tone(f, 1.6, l, "sine")
      this.tone(f, 1.6, l, "sine", 0.4)
    }
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  fanfare(): void {
    ;[0, 2, 4, 5, 7].forEach((s, i) => {
      this.tone(hz(s), 0.3, 0.16, "triangle", i * 0.09)
    })
    this.tone(hz(7), 1.2, 0.16, "triangle", 0.5)
    this.tone(hz(9), 1.2, 0.1, "sine", 0.5)
  }

  star(i: number): void {
    this.tone(hz(5 + i * 2), 0.6, 0.16, "sine")
    this.tone(hz(5 + i * 2) * 2, 0.4, 0.05, "sine", 0.02)
  }

  stamp(): void {
    this.tone(140, 0.12, 0.2, "triangle", 0, 90)
    this.hiss(1400, 500, 0.1, 0.1, 0.8)
  }

  good(): void {
    ;[0, 4, 7, 12].forEach((s, i) => {
      this.tone(semi(s), 0.6, 0.16, "sine", i * 0.07)
    })
  }

  soft(): void {
    this.tone(semi(4), 0.5, 0.1, "sine")
    this.tone(semi(2), 0.6, 0.08, "sine", 0.12)
  }

  click(): void {
    this.tone(900, 0.05, 0.06, "triangle", 0, 1200)
  }

  // ─── The tune ──────────────────────────────────────────────────────────────

  startMusic(): void {
    this.playing = true
    this.beat = 0
    this.nextBeatAt = 0
    this.tempo = 1
  }

  quicken(): void {
    this.tempo = 1.18
  }

  stopMusic(): void {
    this.playing = false
  }

  /** Each frame: schedule the tune a little ahead. */
  tick(): void {
    if (!this.playing) return
    const ctx = this.ready()
    if (!ctx || !this.music) return
    const eighth = 60 / (118 * this.tempo) / 2
    if (this.nextBeatAt < ctx.currentTime) this.nextBeatAt = ctx.currentTime + 0.05
    while (this.nextBeatAt < ctx.currentTime + 0.2) {
      const when = this.nextBeatAt - ctx.currentTime
      const bar = Math.floor(this.beat / 8) % MELODY.length
      const i = this.beat % 8
      if (i % 2 === 0) this.tone(semi((BASS[(this.beat / 2) % BASS.length | 0] as number) - 12), eighth * 1.6, 0.22, "triangle", when, undefined, this.music)
      const m = (MELODY[bar] as (number | null)[])[i]
      if (m !== null && m !== undefined) this.tone(semi(m), eighth * 0.9, 0.1, "square", when, undefined, this.music)
      if (i % 4 === 2) this.hissTo(when, eighth)
      this.beat += 1
      this.nextBeatAt += eighth
    }
  }

  private hissTo(when: number, eighth: number): void {
    const ctx = this.ctx
    if (!ctx || !this.music || !this.noise) return
    const t = ctx.currentTime + when
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = "highpass"
    filter.frequency.value = 6000
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(0.12, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, t + eighth * 0.5)
    src.connect(filter).connect(env).connect(this.music)
    src.start(t, 0.1)
    src.stop(t + eighth)
  }

  hush(): void {
    this.playing = false
  }
}
