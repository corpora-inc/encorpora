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

/** Where play is, for a score. */
export type ScoreState = "title" | "lesson" | "calm" | "rising" | "danger" | "fold" | "flight" | "boat" | "hopper" | "loss" | "choice" | "countdown" | "win" | "results" | "shelf" | "end"
/** What a child just did or met, for a score to answer. The weight says how big, how high, or which way. */
export type ScoreAction =
  | "jump" | "land" | "slide" | "lane" | "star" | "power" | "power-end" | "warn" | "sheet" | "fold" | "folded" | "wobble" | "smash" | "boing"
  | "pal" | "guard" | "crash" | "bump" | "near" | "mission" | "rank" | "unlock" | "gate" | "click" | "count" | "gift" | "gentle" | "teach"
export type Cue = { state: ScoreState; land: number; tension: number; speed: number }

/** The scale step of the nth star in a row: up two octaves, then back and forth over the top one. */
export function starStep(streak: number): number {
  const n = Math.max(0, streak - 1)
  if (n < 12) return n
  const around = (n - 11) % 10
  return around <= 5 ? 11 - around : around + 1
}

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
    master.gain.value = 0.95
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

  // ─── What a score needs ────────────────────────────────────────────────────
  //
  // Everything play tells the music goes through these two: the state of play,
  // and each action with how much it weighs. A score reads `cue` and listens
  // with `onAction`; nothing else in the game need change for one.

  readonly cue: Cue = { state: "title", land: 0, tension: 0, speed: 10 }
  onAction: ((action: ScoreAction, weight: number) => void) | null = null

  /** The state of play. `tension`, 0 to 1, rises with speed and with what is close ahead. */
  report(state: ScoreState, tension = 0): void {
    this.cue.state = state
    this.cue.tension = Math.max(0, Math.min(1, tension))
  }

  private act(action: ScoreAction, weight = 0.5): void {
    this.onAction?.(action, weight)
  }

  /** Which of `n` ways to sound this time: never the same twice running. */
  private turn(action: ScoreAction, n: number): number {
    const last = this.turns.get(action) ?? -1
    const next = last < 0 ? Math.floor(Math.random() * n) : (last + 1 + Math.floor(Math.random() * (n - 1))) % n
    this.turns.set(action, next)
    return next
  }
  private readonly turns = new Map<ScoreAction, number>()
  /** The root of the land's key: every pitched action sounds in it. */
  private get root(): number {
    return (TUNES[this.tune] as (typeof TUNES)[number]).root
  }

  // ─── Moves ─────────────────────────────────────────────────────────────────

  /** A flick of stiff paper: the sound this game is known by. */
  private snap(t: number, level: number, bright: number, pan = 0): void {
    this.hiss("bandpass", 2400 * bright, 4200 * bright, t, 0.018, level, 2.5, pan)
    this.hiss("bandpass", 900 * bright, 2200 * bright, t + 0.012, 0.07, level * 0.6, 1.1, pan)
  }

  /** Up: a whisk of paper and a rising note, higher off a roof or a spring. */
  jump(lift = 0): void {
    this.act("jump", lift)
    const t = this.now()
    if (t === null) return
    const way = this.turn("jump", 4)
    const hz = noteHz(scale(this.root - 12, ([0, 1, 2, 3] as const)[way as 0] + Math.round(lift * 4)))
    this.hiss("bandpass", 800 + way * 90, 2900 + way * 260, t, 0.15 + way * 0.01, 0.2, 1.4)
    this.tone("triangle", hz, hz * 2, t, 0.12 + lift * 0.1, 0.12)
  }

  /** Down: a soft paper thud, deeper from higher. */
  land(hard: boolean): void {
    this.act("land", hard ? 1 : 0.4)
    const t = this.now()
    if (t === null) return
    const way = this.turn("land", 3)
    this.tone("sine", (hard ? 146 : 118) + way * 9, 52 + way * 3, t, hard ? 0.13 : 0.09, hard ? 0.34 : 0.2)
    this.hiss("lowpass", 1300 + way * 220, 300, t, 0.06 + way * 0.01, hard ? 0.18 : 0.12)
  }

  slide(): void {
    this.act("slide")
    const t = this.now()
    if (t === null) return
    const way = this.turn("slide", 3)
    this.hiss("bandpass", 2500 + way * 260, 460 + way * 70, t, 0.28 + way * 0.03, 0.22, 0.9)
    this.snap(t + 0.02, 0.06, 0.7 + way * 0.1)
  }

  /** Aside: heard on the side it goes to, a little higher to the right. */
  lane(dir: -1 | 1): void {
    this.act("lane", dir)
    const t = this.now()
    if (t === null) return
    const way = this.turn("lane", 4)
    this.snap(t, 0.15, (dir < 0 ? 0.78 : 1.02) + way * 0.05, dir * 0.6)
    this.hiss("bandpass", dir < 0 ? 1900 : 2300, dir < 0 ? 1300 : 3500, t, 0.08 + way * 0.008, 0.1, 1.8, dir * 0.6)
  }

  /** A star: up the land's scale as they come one after another, turning at the top so no note sticks. */
  star(streak: number): void {
    this.act("star", streak)
    const t = this.now()
    if (t === null) return
    const step = starStep(streak)
    this.pluck(scale(this.root + 12, step), t, 0.12, this.master, 0.26)
    if (streak > 0 && streak % 10 === 0) for (const [i, s] of [2, 4].entries()) this.pluck(scale(this.root + 12, step + s), t + 0.03 + i * 0.03, 0.08, this.master, 0.5)
  }

  power(): void {
    this.act("power", 1)
    const t = this.now()
    if (t === null) return
    const way = this.turn("power", 3)
    for (let i = 0; i < 5; i++) this.pluck(scale(this.root, way + i * 2), t + i * 0.055, 0.13)
    this.hiss("highpass", 3000, 8000, t, 0.4, 0.07)
  }

  // ─── Folding ───────────────────────────────────────────────────────────────

  /** A sheet reached: paper drawn tight, and the world holds its breath. */
  sheet(): void {
    this.act("sheet", 1)
    const t = this.now()
    if (t === null) return
    this.hiss("bandpass", 3600, 700, t, 0.4, 0.15, 0.8)
    this.pluck(scale(this.root, 4), t + 0.05, 0.09, this.master, 0.8)
    this.pluck(scale(this.root, 2), t + 0.2, 0.08, this.master, 0.9)
  }

  /** One crease pressed flat: a run of a thumbnail along paper, a step higher each. */
  crease(step: number): void {
    this.act("fold", step)
    const t = this.now()
    if (t === null) return
    const way = this.turn("fold", 3)
    for (let i = 0; i < 6; i++) this.hiss("bandpass", 1500 + i * 420 + way * 120, 1900 + i * 420, t + i * 0.02, 0.03, 0.11, 3)
    this.snap(t + 0.13, 0.24, 1.05 + way * 0.06)
    this.pluck(scale(this.root, step * 2 + 2), t + 0.13, 0.13, this.master, 0.45)
  }

  /** The shape springs open: a pop of paper and its own call. */
  folded(form: "plane" | "boat" | "hopper"): void {
    this.act("folded", form === "plane" ? 1 : form === "hopper" ? 0.7 : 0.4)
    const t = this.now()
    if (t === null) return
    this.snap(t, 0.26, 1.2)
    const call = form === "plane" ? [0, 4, 7, 10] : form === "boat" ? [5, 2, 4, 0] : [0, 5, 0, 7]
    for (const [i, s] of call.entries()) this.pluck(scale(this.root, s), t + 0.03 + i * 0.075, 0.14, this.master, 0.5)
  }

  /** Not that way: a soft rustle, no scolding in it. */
  wobble(): void {
    this.act("wobble", 0)
    const t = this.now()
    if (t === null) return
    const way = this.turn("wobble", 3)
    this.hiss("bandpass", 1100 + way * 150, 900, t, 0.07, 0.09, 1.5)
    this.hiss("bandpass", 950, 1200 + way * 120, t + 0.08, 0.07, 0.07, 1.5)
  }

  /** The boat goes through something: a splash of paper. */
  smash(): void {
    this.act("smash", 0.8)
    const t = this.now()
    if (t === null) return
    this.crunch(t, 0.13)
    this.hiss("lowpass", 2200, 500, t, 0.25, 0.16, 0.7)
    this.pluck(scale(this.root - 12, this.turn("smash", 4) + 2), t + 0.02, 0.12)
  }

  /** The hopper springs off something: a boing, each a little different. */
  boing(): void {
    this.act("boing", 0.8)
    const t = this.now()
    if (t === null) return
    const hz = noteHz(scale(this.root - 12, this.turn("boing", 4)))
    this.tone("triangle", hz * 0.7, hz * 2.1, t, 0.2, 0.2)
    this.tone("sine", hz * 1.4, hz * 3, t + 0.05, 0.16, 0.08)
    this.snap(t, 0.12, 0.9)
  }

  /** A pal piece: a bright run up and a chime on top. */
  pal(): void {
    this.act("pal", 1)
    const t = this.now()
    if (t === null) return
    const way = this.turn("pal", 3)
    for (const [i, s] of [0, 4, 7, 9, 12].entries()) this.pluck(scale(this.root + 7, s - way), t + i * 0.045, 0.11, this.master, 0.4)
    this.tone("triangle", noteHz(scale(this.root + 7, 14 - way)), noteHz(scale(this.root + 7, 14 - way)), t + 0.25, 0.6, 0.07)
  }

  /** A power-up about to run out: a soft tick, higher as it nears its end. */
  warn(left: number): void {
    this.act("warn", 1 - Math.min(1, left / 2))
    const t = this.now()
    if (t === null) return
    this.pluck(scale(this.root + 12, left < 0.5 ? 5 : left < 1 ? 4 : left < 1.5 ? 3 : 2), t, 0.07, this.master, 0.12)
  }

  powerEnd(): void {
    this.act("power-end", 0.3)
    const t = this.now()
    if (t === null) return
    const way = this.turn("power-end", 3)
    this.pluck(scale(this.root, 4 + way), t, 0.1)
    this.pluck(scale(this.root, 1 + way), t + 0.09, 0.1)
  }

  guard(): void {
    this.act("guard", 1)
    const t = this.now()
    if (t === null) return
    const hz = noteHz(scale(this.root + 12, this.turn("guard", 3)))
    this.tone("triangle", hz, hz, t, 0.4, 0.14)
    this.tone("triangle", hz * 1.5, hz * 1.5, t + 0.03, 0.35, 0.08)
    this.crunch(t, 0.18)
  }

  /** Crumpled: what it ran into changes the sound of it. */
  crash(what: "hedge" | "arch" | "wall" | "cart" | "block" = "hedge"): void {
    this.act("crash", 1)
    const t = this.now()
    if (t === null) return
    const way = this.turn("crash", 3)
    this.crunch(t, 0.28)
    if (what === "hedge") this.hiss("bandpass", 3200, 1500, t, 0.35, 0.16, 0.8)
    else if (what === "arch") for (let i = 0; i < 4; i++) this.snap(t + 0.05 + i * 0.07, 0.12 - i * 0.02, 0.8 + i * 0.12)
    else this.tone("sine", what === "cart" ? 120 : 165, 42, t, 0.3, 0.36)
    // A small falling sigh, never the same three times.
    const from = scale(this.root - 12, 5 - way)
    this.tone("triangle", noteHz(from), noteHz(from - 9 - way * 2), t + 0.12, 0.42 + way * 0.04, 0.11)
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
    this.act("bump", 0.5)
    const t = this.now()
    if (t === null) return
    const way = this.turn("bump", 3)
    this.tone("sine", 205 + way * 18, 88 + way * 6, t, 0.12, 0.28)
    this.snap(t + 0.02, 0.1, 0.6 + way * 0.1)
  }

  near(): void {
    this.act("near", 0.9)
    const t = this.now()
    if (t === null) return
    const way = this.turn("near", 4)
    this.hiss("bandpass", 560 + way * 80, 2300 + way * 250, t, 0.2 + way * 0.015, 0.2, 1.6)
    this.pluck(scale(this.root + 12, 2 + way), t + 0.05, 0.07)
  }

  // ─── Between runs ──────────────────────────────────────────────────────────

  mission(): void {
    this.act("mission", 1)
    const t = this.now()
    if (t === null) return
    const way = this.turn("mission", 3)
    for (const [i, s] of ([[0, 2, 4, 7], [4, 2, 5, 7], [2, 4, 7, 9]] as const)[way as 0].entries()) this.pluck(scale(this.root, s), t + i * 0.08, 0.15, this.master, 0.6)
  }

  rank(): void {
    this.act("rank", 1)
    const t = this.now()
    if (t === null) return
    for (const [i, s] of [0, 2, 4, 5, 7, 9, 10].entries()) this.pluck(scale(67, s), t + i * 0.07, 0.15, this.master, 0.7)
  }

  /** Something new to wear or to be: a little fanfare on folded paper. */
  unlock(): void {
    this.act("unlock", 1)
    const t = this.now()
    if (t === null) return
    this.snap(t, 0.2, 1.1)
    for (const [i, s] of [0, 4, 2, 7].entries()) this.pluck(scale(72, s), t + 0.06 + i * 0.1, 0.13, this.master, 0.7)
  }

  biome(): void {
    this.act("gate", 1)
    const t = this.now()
    if (t === null) return
    for (const s of [0, 2, 4]) this.tone("triangle", noteHz(scale(this.root - 7, s)), noteHz(scale(this.root - 7, s)), t, 1.2, 0.07)
    this.hiss("highpass", 4000, 9000, t, 0.8, 0.05)
  }

  click(): void {
    this.act("click", 0.2)
    const t = this.now()
    if (t === null) return
    this.snap(t, 0.13, 0.9 + this.turn("click", 4) * 0.07)
  }

  count(final: boolean): void {
    this.act("count", final ? 1 : 0.4)
    const t = this.now()
    if (t === null) return
    this.pluck(final ? 84 : 76, t, 0.2, this.master, final ? 0.6 : 0.25)
  }

  gift(): void {
    this.act("gift", 1)
    const t = this.now()
    if (t === null) return
    const way = this.turn("gift", 3)
    for (let i = 0; i < 8; i++) this.pluck(scale(72, i + way), t + i * 0.05, 0.12)
    this.hiss("highpass", 5000, 9000, t, 0.7, 0.06)
  }

  gentle(): void {
    this.act("gentle", 0.2)
    const t = this.now()
    if (t === null) return
    const way = this.turn("gentle", 3)
    this.pluck(scale(67, 2 + way), t, 0.09, this.master, 0.5)
    this.pluck(scale(67, way), t + 0.16, 0.08, this.master, 0.6)
  }

  /** A lesson asks: two notes the way the finger goes. */
  teach(up = true): void {
    this.act("teach", up ? 1 : 0)
    const t = this.now()
    if (t === null) return
    this.pluck(scale(this.root + 12, up ? 2 : 4), t, 0.08, this.master, 0.4)
    this.pluck(scale(this.root + 12, up ? 4 : 2), t + 0.12, 0.08, this.master, 0.5)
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
    this.setLand(biome)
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
    this.cue.land = biome
    this.tune = biome % TUNES.length
  }

  /** Called each frame: schedule the next notes a little ahead. `speed` sets the tempo. */
  tick(speed: number): void {
    this.cue.speed = speed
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
