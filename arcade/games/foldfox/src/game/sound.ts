// Every sound is synthesized: paper taps and swishes, bell stars that climb a
// scale as a streak grows, and a light marimba tune whose tempo follows the
// run. No audio files. The kit owns the AudioContext: it is suspended while
// paused, while sound is off and after time is up.

const PENTA = [0, 2, 4, 7, 9]
const noteHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
/** A pentatonic step from a root, climbing octaves. */
const scale = (root: number, step: number) => root + 12 * Math.floor(step / 5) + (PENTA[((step % 5) + 5) % 5] as number)

/** Each land's key and tune: 16 steps, a scale degree or -1 for a rest. */
const TUNES: readonly { root: number; melody: readonly number[]; bass: readonly number[] }[] = [
  { root: 67, melody: [0, -1, 2, 4, 5, -1, 4, 2, 0, -1, 2, 4, 7, -1, 5, -1], bass: [0, 0, 3, 3] },
  { root: 65, melody: [4, -1, 5, 4, 2, -1, 0, 2, 4, -1, 7, 5, 4, -1, 2, -1], bass: [0, 2, 3, 2] },
  { root: 69, melody: [0, 2, 4, -1, 7, -1, 4, 2, 5, -1, 4, -1, 2, 0, -1, -1], bass: [0, 3, 1, 4] },
  { root: 72, melody: [7, -1, 5, -1, 4, 5, 7, -1, 9, -1, 7, 5, 4, -1, 2, -1], bass: [0, 0, 2, 3] },
  { root: 62, melody: [0, -1, 4, -1, 7, -1, 9, 7, 5, -1, 4, -1, 2, -1, 4, -1], bass: [0, 3, 2, 4] },
]

export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private music: GainNode | null = null
  private noise: AudioBuffer | null = null
  private wind: { gain: GainNode; filter: BiquadFilterNode } | null = null
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean
  // The tune.
  private nextStep = 0
  private step = 0
  private tune = 0
  private bpm = 112
  private musicOn = false
  private musicLevel = 0.5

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
    comp.threshold.value = -16
    comp.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.75
    master.connect(comp).connect(ctx.destination)
    this.master = master
    const music = ctx.createGain()
    music.gain.value = 0
    music.connect(master)
    this.music = music
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 12345
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    return ctx
  }

  // ─── Building blocks ───────────────────────────────────────────────────────

  private tone(type: OscillatorType, from: number, to: number, at: number, length: number, level: number, out: AudioNode | null = this.master, pan = 0): void {
    const ctx = this.ctx
    if (!ctx || !out) return
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, at)
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    let node: AudioNode = osc.connect(gain)
    if (pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner()
      p.pan.value = pan
      node = node.connect(p)
    }
    node.connect(out)
    osc.start(at)
    osc.stop(at + length + 0.02)
  }

  private hiss(type: BiquadFilterType, from: number, to: number, at: number, length: number, level: number, q = 1, pan = 0, out: AudioNode | null = this.master): void {
    const ctx = this.ctx
    if (!ctx || !out || !this.noise) return
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, at)
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + length)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    let node: AudioNode = src.connect(filter).connect(gain)
    if (pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner()
      p.pan.value = pan
      node = node.connect(p)
    }
    node.connect(out)
    src.start(at, Math.random() * 0.5)
    src.stop(at + length + 0.02)
  }

  /** A marimba-ish pluck. */
  private pluck(midi: number, at: number, level: number, out: AudioNode | null = this.master, length = 0.35): void {
    const hz = noteHz(midi)
    this.tone("sine", hz, hz, at, length, level, out)
    this.tone("sine", hz * 4, hz * 4, at, length * 0.25, level * 0.25, out)
  }

  private now(): number | null {
    const ctx = this.ready()
    return ctx ? ctx.currentTime + 0.005 : null
  }

  // ─── Moves ─────────────────────────────────────────────────────────────────

  jump(): void {
    const t = this.now()
    if (t === null) return
    this.hiss("bandpass", 900, 3200, t, 0.16, 0.22, 1.4)
    this.tone("triangle", 330, 660, t, 0.13, 0.12)
  }

  land(hard: boolean): void {
    const t = this.now()
    if (t === null) return
    this.tone("sine", hard ? 150 : 120, 55, t, 0.1, hard ? 0.35 : 0.22)
    this.hiss("lowpass", 1400, 300, t, 0.07, 0.15)
  }

  slide(): void {
    const t = this.now()
    if (t === null) return
    this.hiss("bandpass", 2600, 500, t, 0.32, 0.22, 0.9)
  }

  lane(dir: -1 | 1): void {
    const t = this.now()
    if (t === null) return
    this.hiss("bandpass", 1800, 3600, t, 0.09, 0.16, 2, dir * 0.6)
  }

  star(streak: number): void {
    const t = this.now()
    if (t === null) return
    // Up the scale as the streak grows, around two octaves, then again.
    const stepN = Math.min(streak - 1, 60) % 12
    this.pluck(scale(79, stepN), t, 0.13, this.master, 0.28)
  }

  power(): void {
    const t = this.now()
    if (t === null) return
    for (let i = 0; i < 5; i++) this.pluck(scale(72, i * 2), t + i * 0.055, 0.14)
    this.hiss("highpass", 3000, 8000, t, 0.4, 0.08)
  }

  /** A pal piece: a bright run up and a chime on top. */
  pal(): void {
    const t = this.now()
    if (t === null) return
    for (const [i, s] of [0, 4, 7, 9, 12].entries()) this.pluck(scale(76, s), t + i * 0.045, 0.12, this.master, 0.4)
    this.tone("triangle", noteHz(scale(76, 14)), noteHz(scale(76, 14)), t + 0.25, 0.6, 0.08)
  }

  /** A power-up about to run out: a soft tick, higher as it nears its end. */
  warn(left: number): void {
    const t = this.now()
    if (t === null) return
    this.pluck(scale(84, left < 1 ? 4 : 2), t, 0.07, this.master, 0.12)
  }

  powerEnd(): void {
    const t = this.now()
    if (t === null) return
    this.pluck(scale(72, 4), t, 0.1)
    this.pluck(scale(72, 1), t + 0.09, 0.1)
  }

  guard(): void {
    const t = this.now()
    if (t === null) return
    this.tone("triangle", 1320, 1320, t, 0.4, 0.14)
    this.tone("triangle", 1980, 1980, t + 0.03, 0.35, 0.08)
    this.crunch(t, 0.18)
  }

  crash(): void {
    const t = this.now()
    if (t === null) return
    this.crunch(t, 0.32)
    this.tone("sine", 160, 40, t, 0.3, 0.4)
    this.tone("triangle", 520, 180, t + 0.12, 0.45, 0.12)
    this.stopMusic()
  }

  /** Paper crumpling: a quick run of crackles. */
  private crunch(t: number, level: number): void {
    for (let i = 0; i < 7; i++) {
      const at = t + i * 0.035 + Math.random() * 0.02
      this.hiss("bandpass", 1500 + Math.random() * 3500, 800 + Math.random() * 1200, at, 0.05 + Math.random() * 0.04, level * (1 - i * 0.1), 3)
    }
  }

  bump(): void {
    const t = this.now()
    if (t === null) return
    this.tone("sine", 220, 90, t, 0.12, 0.3)
    this.tone("triangle", 600, 300, t + 0.02, 0.1, 0.08)
  }

  near(): void {
    const t = this.now()
    if (t === null) return
    this.hiss("bandpass", 600, 2400, t, 0.22, 0.2, 1.6)
    this.pluck(scale(84, 2), t + 0.05, 0.06)
  }

  mission(): void {
    const t = this.now()
    if (t === null) return
    for (const [i, s] of [0, 2, 4, 7].entries()) this.pluck(scale(72, s), t + i * 0.08, 0.16, this.master, 0.6)
  }

  rank(): void {
    const t = this.now()
    if (t === null) return
    for (const [i, s] of [0, 2, 4, 5, 7, 9, 10].entries()) this.pluck(scale(67, s), t + i * 0.07, 0.15, this.master, 0.7)
  }

  biome(): void {
    const t = this.now()
    if (t === null) return
    for (const s of [0, 2, 4]) this.tone("triangle", noteHz(scale(60, s)), noteHz(scale(60, s)), t, 1.2, 0.07)
    this.hiss("highpass", 4000, 9000, t, 0.8, 0.05)
  }

  click(): void {
    const t = this.now()
    if (t === null) return
    this.hiss("bandpass", 2500, 2000, t, 0.04, 0.18, 3)
  }

  count(final: boolean): void {
    const t = this.now()
    if (t === null) return
    this.pluck(final ? 84 : 76, t, 0.2, this.master, final ? 0.6 : 0.25)
  }

  gift(): void {
    const t = this.now()
    if (t === null) return
    for (let i = 0; i < 8; i++) this.pluck(scale(72, i), t + i * 0.05, 0.12)
    this.hiss("highpass", 5000, 9000, t, 0.7, 0.07)
  }

  gentle(): void {
    const t = this.now()
    if (t === null) return
    this.pluck(scale(67, 2), t, 0.09, this.master, 0.5)
    this.pluck(scale(67, 0), t + 0.16, 0.08, this.master, 0.6)
  }

  teach(): void {
    const t = this.now()
    if (t === null) return
    this.pluck(scale(79, 4), t, 0.08, this.master, 0.5)
  }

  // ─── The wind on a plane ───────────────────────────────────────────────────

  flying(on: boolean): void {
    const ctx = this.ready()
    if (!ctx || !this.master || !this.noise) return
    if (!this.wind && on) {
      const src = ctx.createBufferSource()
      src.buffer = this.noise
      src.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = "bandpass"
      filter.frequency.value = 700
      filter.Q.value = 0.7
      const gain = ctx.createGain()
      gain.gain.value = 0
      src.connect(filter).connect(gain).connect(this.master)
      src.start()
      this.wind = { gain, filter }
    }
    if (this.wind) this.wind.gain.gain.setTargetAtTime(on ? 0.12 : 0, ctx.currentTime, 0.15)
  }

  // ─── The tune ──────────────────────────────────────────────────────────────

  /** Play the tune of a land, at a level (title quieter than a run). */
  startMusic(biome: number, level = 0.5): void {
    const ctx = this.ready()
    if (!ctx || !this.music) return
    this.tune = biome % TUNES.length
    this.musicLevel = level
    if (!this.musicOn) {
      this.musicOn = true
      this.nextStep = ctx.currentTime + 0.08
      this.step = 0
    }
    this.music.gain.setTargetAtTime(level * 0.55, ctx.currentTime, 0.3)
  }

  stopMusic(): void {
    const ctx = this.ctx
    if (!ctx || !this.music) return
    this.musicOn = false
    this.music.gain.setTargetAtTime(0, ctx.currentTime, 0.12)
  }

  setLand(biome: number): void {
    this.tune = biome % TUNES.length
  }

  /** Called each frame: schedule the next notes a little ahead. `speed` sets the tempo. */
  tick(speed: number): void {
    const ctx = this.ctx
    if (!ctx || !this.musicOn || !this.music || !this.enabled()) return
    this.bpm = 108 + Math.min(1, Math.max(0, (speed - 10) / 13)) * 28
    const stepLen = 60 / this.bpm / 4
    // After a long stall (a pause), do not play a burst of catch-up notes.
    if (this.nextStep < ctx.currentTime - 0.2) this.nextStep = ctx.currentTime + 0.05
    while (this.nextStep < ctx.currentTime + 0.12) {
      const tune = TUNES[this.tune] as (typeof TUNES)[number]
      const i = this.step % 16
      const degree = tune.melody[i] as number
      if (degree >= 0) this.pluck(scale(tune.root, degree), this.nextStep, 0.11, this.music, 0.32)
      if (i % 4 === 0) {
        const bassDegree = tune.bass[Math.floor(i / 4)] as number
        const hz = noteHz(scale(tune.root - 24, bassDegree))
        this.tone("triangle", hz, hz, this.nextStep, stepLen * 3.2, 0.16, this.music)
      }
      if (i % 2 === 1) this.hiss("highpass", 7000, 6000, this.nextStep, 0.03, 0.05, 1, 0, this.music)
      if (i % 8 === 4) this.hiss("bandpass", 1800, 900, this.nextStep, 0.08, 0.08, 1, 0, this.music)
      this.nextStep += stepLen
      this.step += 1
    }
    void this.musicLevel
  }
}
