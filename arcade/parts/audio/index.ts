// Sound, made as it is played: no audio files. This part has instruments, not
// tunes, and no sound of its own: every maker here must be told its
// character, because no two games may sound alike. A game chooses its scale,
// its tempo, its patches, and one sound a child would know with eyes shut.
//
//   `Desk`      the way out: buses, a room, ducking, a limiter. `tone` and
//               `hiss` are the two voices everything is made of.
//   makers      `plucked`, `bell`, `pad`, `drum`, `talker`, `bed`: a patch in, an
//               instrument out
//   `scale`     steps of a scale as frequencies: pitch carries meaning
//   `Tune`      a small sequencer over the audio clock, with swing
//   `Vary`      nothing repeats exactly three times running
//
// The kit owns the AudioContext: suspended while paused, while sound is off
// and after time-up. Nothing here watches for those, and nothing is made
// until the first sound.

import type { Arcade } from "../../kit/src/index.ts"

// ─── The desk ────────────────────────────────────────────────────────────────

export type Room =
  /** Early taps, darker each time: a small wooden room, a den. */
  | { readonly kind: "taps"; readonly taps: readonly { readonly time: number; readonly level: number; readonly dull: number }[] }
  /** One echo that comes round again: a valley, the far bank. `back` under 0.6. */
  | { readonly kind: "echo"; readonly time: number; readonly back: number; readonly dull: number }

export type DeskSpec<Bus extends string> = {
  /** The whole level before the squeeze, about 0.6. */
  readonly level: number
  /** Evens loud and quiet: `threshold` in dB (about -15), `ratio` about 4. */
  readonly squeeze: { readonly threshold: number; readonly ratio: number }
  readonly room: Room | null
  /** How much of what is sent to the room comes back. */
  readonly wet: number
  /** Buses beside the main one ("music"), their level, and how much of each goes to the room. */
  readonly buses: Readonly<Record<Bus, { readonly level: number; readonly send: number }>>
}

export type Tone = {
  readonly freq: number
  readonly length: number
  readonly level: number
  readonly wave: OscillatorType
  /** Seconds to full. Short is struck, long is bowed or blown. */
  readonly attack: number
  /** From now, in seconds. */
  readonly at?: number
  /** Where the pitch goes, as a share of `freq`: 0.5 is an octave down. */
  readonly bend?: number
  /** How much of the length the bend takes, 0 to 1. All of it if left out. */
  readonly bendOver?: number
  /** A lowpass at this many times `freq`: takes the edge off a saw or a square. */
  readonly soften?: number
}
export type Hiss = {
  readonly from: number
  readonly to: number
  readonly length: number
  readonly level: number
  readonly attack: number
  readonly filter: BiquadFilterType
  readonly q: number
  readonly at?: number
}
export type Out<Bus extends string = string> = {
  /** Which bus; the main one if left out. */
  readonly bus?: Bus
  /** Whether it is also sent to the room. */
  readonly room?: boolean
}

type Live<Bus extends string> = { readonly ctx: AudioContext; readonly main: GainNode; readonly wet: GainNode | null; readonly buses: Record<Bus, { gain: GainNode; duck: GainNode }>; readonly noise: AudioBuffer }

/** Below this nothing is changed at all; above it, bent so that nothing passes 1. */
const KNEE = 0.89
const HEADROOM = 4

/** The limiter's curve: a straight line up to the knee, then never past full. */
export function limiterCurve(points = 8193): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points)
  for (let i = 0; i < points; i++) {
    const x = ((i / (points - 1)) * 2 - 1) * HEADROOM
    const over = Math.abs(x) - KNEE
    curve[i] = over <= 0 ? x : Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh(over / (1 - KNEE)))
  }
  return curve
}

export class Desk<Bus extends string = never> {
  private readonly source: { readonly context: () => AudioContext | null; readonly enabled: () => boolean }
  private readonly spec: DeskSpec<Bus>
  private live: Live<Bus> | null = null

  /** `Desk.of(arcade, spec)` in a game. */
  constructor(source: { readonly context: () => AudioContext | null; readonly enabled: () => boolean }, spec: DeskSpec<Bus>) {
    if (spec.room?.kind === "echo" && spec.room.back >= 0.95) throw new Error("audio: an echo with this much back never ends")
    this.source = source
    this.spec = spec
  }
  static of<Bus extends string = never>(arcade: Arcade, spec: DeskSpec<Bus>): Desk<Bus> {
    return new Desk({ context: () => arcade.audio(), enabled: () => arcade.settings.sound }, spec)
  }

  /** The context's clock, or `null` while there is no sound. */
  get now(): number | null {
    return this.ready()?.ctx.currentTime ?? null
  }
  /** Whether it can be heard: made, and not held by the kit. Unlike `now`, it makes nothing. */
  get running(): boolean {
    return this.source.enabled() && this.live?.ctx.state === "running"
  }

  private ready(): Live<Bus> | null {
    if (!this.source.enabled()) return null
    if (this.live) return this.live
    const ctx = this.source.context()
    if (!ctx) return null
    const { level, squeeze, room, wet, buses } = this.spec
    const gain = (value: number) => {
      const g = ctx.createGain()
      g.gain.value = value
      return g
    }
    const press = ctx.createDynamicsCompressor()
    press.threshold.value = squeeze.threshold
    press.ratio.value = squeeze.ratio
    const limit = ctx.createWaveShaper()
    limit.curve = limiterCurve()
    const main = gain(level)
    main.connect(press).connect(gain(1 / HEADROOM)).connect(limit).connect(ctx.destination)
    let into: GainNode | null = null
    if (room) {
      into = gain(wet)
      if (room.kind === "taps") {
        for (const t of room.taps) {
          const tap = ctx.createDelay(1)
          tap.delayTime.value = t.time
          into.connect(tap).connect(this.lowpass(ctx, t.dull)).connect(gain(t.level)).connect(main)
        }
      } else {
        const tap = ctx.createDelay(1)
        tap.delayTime.value = room.time
        const dull = this.lowpass(ctx, room.dull)
        into.connect(tap).connect(dull).connect(main)
        dull.connect(gain(room.back)).connect(tap)
      }
    }
    const made = {} as Record<Bus, { gain: GainNode; duck: GainNode }>
    for (const [name, b] of Object.entries(buses) as [Bus, { level: number; send: number }][]) {
      const g = gain(b.level)
      const duck = gain(1)
      g.connect(duck).connect(main)
      if (into && b.send > 0) duck.connect(gain(b.send)).connect(into)
      made[name] = { gain: g, duck }
    }
    // One second of noise, the same on every device.
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    let seed = 0x9e3779b9
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.live = { ctx, main, wet: into, buses: made, noise }
    return this.live
  }
  private lowpass(ctx: AudioContext, frequency: number): BiquadFilterNode {
    const f = ctx.createBiquadFilter()
    f.type = "lowpass"
    f.frequency.value = frequency
    return f
  }

  /** From nothing to `level` in `attack`, and away by the end. */
  private envelope(live: Live<Bus>, t: number, attack: number, length: number, level: number, out: Out<Bus>): GainNode {
    const env = live.ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, level), t + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    env.connect(out.bus ? live.buses[out.bus].gain : live.main)
    if (out.room && live.wet) env.connect(live.wet)
    return env
  }

  tone(n: Tone, out: Out<Bus> = {}): void {
    const live = this.ready()
    if (!live) return
    const { ctx } = live
    const t = ctx.currentTime + (n.at ?? 0)
    const osc = ctx.createOscillator()
    osc.type = n.wave
    osc.frequency.setValueAtTime(n.freq, t)
    if (n.bend !== undefined && n.bend !== 1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, n.freq * n.bend), t + n.length * (n.bendOver ?? 1))
    const env = this.envelope(live, t, n.attack, n.length, n.level, out)
    if (n.soften === undefined) osc.connect(env)
    else osc.connect(this.lowpass(ctx, n.freq * n.soften)).connect(env)
    osc.start(t)
    osc.stop(t + n.length + 0.05)
  }

  hiss(n: Hiss, out: Out<Bus> = {}): void {
    const live = this.ready()
    if (!live) return
    const { ctx } = live
    const t = ctx.currentTime + (n.at ?? 0)
    const src = ctx.createBufferSource()
    src.buffer = live.noise
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = n.filter
    f.Q.value = n.q
    f.frequency.setValueAtTime(n.from, t)
    f.frequency.exponentialRampToValueAtTime(Math.max(30, n.to), t + n.length)
    src.connect(f).connect(this.envelope(live, t, Math.min(n.attack, n.length / 3), n.length, n.level, out))
    src.start(t, Math.random() * 0.5)
    src.stop(t + n.length + 0.05)
  }

  /** A bus's level, eased to over `seconds`: music up on the title, down in play. */
  setBus(bus: Bus, level: number, seconds = 0.6): void {
    const live = this.ready()
    if (live) live.buses[bus].gain.gain.setTargetAtTime(level, live.ctx.currentTime, seconds / 3)
  }
  /** The music steps back for a moment, so a word or a win is heard over it. `to`: the share of it left. */
  duck(bus: Bus, to: number, seconds: number): void {
    const live = this.ready()
    if (!live) return
    const { gain } = live.buses[bus].duck
    const t = live.ctx.currentTime
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(to, t, 0.03)
    gain.setTargetAtTime(1, t + seconds, 0.25)
  }

  /** For a sound that goes on: a node of the game's own, into the desk. `null` while there is no sound. */
  patch<T>(make: (ctx: AudioContext, into: AudioNode, noise: AudioBuffer) => T, bus?: Bus): T | null {
    const live = this.ready()
    return live ? make(live.ctx, bus ? live.buses[bus].gain : live.main, live.noise) : null
  }
}

// ─── Instruments ─────────────────────────────────────────────────────────────

/** One of the tones a note is made of. */
export type Partial = {
  /** Times the note. 1 is the note itself; what is not whole (2.76, 5.4) is metal or wood. */
  readonly ratio: number
  readonly level: number
  readonly wave: OscillatorType
  /** A share of the note's length; or its own, in seconds, however long the note. */
  readonly length: number | { readonly seconds: number }
}
/** Play a note: `freq` in Hz. `level` and `length` are the note's own, and the patch's are shares of them. */
export type Instrument<Bus extends string = never> = (freq: number, note: { readonly level: number; readonly length: number; readonly at?: number; readonly bus?: Bus }) => void

const played =
  <Bus extends string>(desk: Desk<Bus>, partials: readonly Partial[], attack: number, room: boolean, soften?: number): Instrument<Bus> =>
  (freq, { level, length, at = 0, bus }) => {
    for (const p of partials) {
      const long = typeof p.length === "number" ? length * p.length : p.length.seconds
      desk.tone({ freq: freq * p.ratio, length: long, level: level * p.level, wave: p.wave, attack: Math.min(attack, long / 2), at, ...(soften === undefined ? {} : { soften }) }, { room, ...(bus ? { bus } : {}) })
    }
  }
function heard(name: string, partials: readonly Partial[], least: number): void {
  if (partials.length < least) throw new Error(`audio: ${name} needs ${least} partials or more: they are its character`)
}

/** Struck or plucked and left to ring: a kalimba, a harp, a marimba. The partials are its body. */
export function plucked<Bus extends string>(desk: Desk<Bus>, patch: { readonly partials: readonly Partial[]; readonly attack: number; readonly room: boolean }): Instrument<Bus> {
  heard("a pluck", patch.partials, 2)
  return played(desk, patch.partials, patch.attack, patch.room)
}
/** Metal or glass: its partials are not in tune with each other, and the high ones go first. */
export function bell<Bus extends string>(desk: Desk<Bus>, patch: { readonly partials: readonly Partial[]; readonly room: boolean }): Instrument<Bus> {
  heard("a bell", patch.partials, 3)
  if (patch.partials.every((p) => Number.isInteger(p.ratio))) throw new Error("audio: a bell whose partials are all in tune is an organ")
  return played(desk, patch.partials, 0.002, patch.room)
}
/** Slow to come: breath under a tune. `soften` darkens it. */
export function pad<Bus extends string>(desk: Desk<Bus>, patch: { readonly partials: readonly Partial[]; readonly attack: number; readonly soften: number; readonly room: boolean }): Instrument<Bus> {
  heard("a pad", patch.partials, 2)
  if (patch.attack < 0.04) throw new Error("audio: a pad that comes at once is a pluck")
  return played(desk, patch.partials, patch.attack, patch.room, patch.soften)
}
/** A thing hit: a skin or a box that drops in pitch, and what it is hit with. `hard`: 0 to 1, louder and higher. */
export function drum<Bus extends string>(
  desk: Desk<Bus>,
  patch: {
    readonly body: { readonly freq: number; readonly drop: number; readonly length: number; readonly level: number; readonly wave: OscillatorType }
    readonly stick: { readonly from: number; readonly to: number; readonly length: number; readonly level: number; readonly q: number } | null
    /** How far each hit wanders in pitch, as a share: no two alike. */
    readonly wander: number
    readonly room: boolean
  },
): (hard?: number, at?: number, bus?: Bus) => void {
  return (hard = 1, at = 0, bus) => {
    const { body, stick } = patch
    const out = { room: patch.room, ...(bus ? { bus } : {}) }
    const freq = body.freq * (0.85 + 0.15 * hard) * (1 + (Math.random() * 2 - 1) * patch.wander)
    desk.tone({ freq, length: body.length, level: body.level * (0.3 + 0.7 * hard), wave: body.wave, attack: 0.003, bend: body.drop, at }, out)
    if (stick) desk.hiss({ ...stick, level: stick.level * hard, attack: 0.002, filter: "bandpass", at }, out)
  }
}

/** Someone small speaking: syllables, not words. Give each character its own, so a child knows who it is unseen. */
export type Talk = {
  readonly pitch: number
  readonly wave: OscillatorType
  /** Where each syllable goes: above 1 asks, below 1 tells. */
  readonly bend: number
  readonly length: number
  readonly syllables: number
  /** From one to the next, in syllables: over 1 leaves a gap. */
  readonly pace: number
  /** Every other syllable is this much higher. */
  readonly lilt: number
  /** How far each time wanders in pitch, as a share. */
  readonly wander: number
  readonly soften?: number
}
export function talker<Bus extends string>(desk: Desk<Bus>, t: Talk): (level: number, at?: number, syllables?: number) => void {
  return (level, at = 0, syllables = t.syllables) => {
    const f = t.pitch * (1 - t.wander + Math.random() * 2 * t.wander)
    for (let i = 0; i < syllables; i++)
      desk.tone({ freq: f * (1 + (i % 2) * t.lilt), length: t.length, level, wave: t.wave, attack: t.length * 0.2, bend: t.bend, bendOver: 0.8, at: at + i * t.length * t.pace, ...(t.soften === undefined ? {} : { soften: t.soften }) }, { room: true })
  }
}

/** Wind, water, a crowd, tires: noise that goes on, turned up and down by the play. Silent until told. */
export function bed<Bus extends string>(desk: Desk<Bus>, patch: { readonly filter: BiquadFilterType; readonly freq: number; readonly q: number; readonly bus?: Bus }): (level: number, freq?: number) => void {
  let made: { gain: GainNode; f: BiquadFilterNode; ctx: AudioContext } | null = null
  return (level, freq = patch.freq) => {
    if (!made && level <= 0) return
    made ??= desk.patch((ctx, into, noise) => {
      const src = ctx.createBufferSource()
      src.buffer = noise
      src.loop = true
      const f = ctx.createBiquadFilter()
      f.type = patch.filter
      f.Q.value = patch.q
      f.frequency.value = patch.freq
      const gain = ctx.createGain()
      gain.gain.value = 0
      src.connect(f).connect(gain).connect(into)
      src.start()
      return { gain, f, ctx }
    }, patch.bus)
    if (!made) return
    made.gain.gain.setTargetAtTime(level, made.ctx.currentTime, 0.08)
    made.f.frequency.setTargetAtTime(freq, made.ctx.currentTime, 0.08)
  }
}

// ─── Pitch ───────────────────────────────────────────────────────────────────

/** A piano key's number as a frequency: 69 is A4, 440 Hz. */
export const midi = (key: number): number => 440 * 2 ** ((key - 69) / 12)

/**
 * A scale by its steps, in semitones from the root (Hz): step 0 is the root,
 * the step after the last is the octave, and below 0 it goes down. Choose one
 * no other game uses: the root and the steps are half of how a game sounds.
 */
export function scale(root: number, semitones: readonly number[]): (step: number) => number {
  const n = semitones.length
  if (n < 3) throw new Error("audio: a scale needs three steps or more")
  return (step) => root * 2 ** (Math.floor(step / n) + (semitones[((step % n) + n) % n] as number) / 12)
}

// ─── Never the same three times running ──────────────────────────────────────

/** For sounds that come often: which of `n` takes to play, never the one just played. */
export class Vary {
  private last = -1
  private readonly random: () => number
  constructor(random: () => number = Math.random) {
    this.random = random
  }
  /** 0 to n - 1. */
  of(n: number): number {
    if (n < 2) return 0
    const pick = Math.floor(this.random() * (this.last < 0 || this.last >= n ? n : n - 1))
    this.last = this.last >= 0 && this.last < n && pick >= this.last ? pick + 1 : pick
    return this.last
  }
  /** A pitch about `freq`, and never within a third of the spread of the one before. `share`: 0.06 is a semitone either way. */
  about(freq: number, share: number): number {
    const span = 2 * share
    const before = this.at
    let x = this.random() * span
    if (before !== null && Math.abs(x - before) < span / 6) x = (before + span / 3) % span
    this.at = x
    return freq * (1 - share + x)
  }
  private at: number | null = null
}

/** Not more than one of a kind every `gap` seconds: a crowd stays a patter, not a roar. */
export class Sparse {
  private readonly last = new Map<string, number>()
  private readonly now: () => number | null
  constructor(desk: { readonly now: number | null }) {
    this.now = () => desk.now
  }
  ok(kind: string, gap: number): boolean {
    const t = this.now()
    if (t === null || t - (this.last.get(kind) ?? Number.NEGATIVE_INFINITY) < gap) return false
    this.last.set(kind, t)
    return true
  }
}

// ─── The sequencer ───────────────────────────────────────────────────────────

export type Beat = {
  /** Steps since the tune began, and where that is in its bar. */
  readonly step: number
  readonly bar: number
  readonly inBar: number
  /** For the desk's `at`: seconds from now. */
  readonly at: number
  /** A step's length in seconds. */
  readonly length: number
  /** 0 calm to 1: what the play is like. Play more, higher or lower by it. */
  readonly tension: number
}
export type TuneSpec = {
  /** Steps a minute at rest. */
  readonly tempo: number
  readonly stepsInBar: number
  /** Every second step comes late by this share of a step: 0 straight, 0.33 a lilt. */
  readonly swing: number
  /** How much quicker at full tension: 0.15 is 15%. */
  readonly rush: number
  /** Write the step. Leave rests, and draw some of it by chance: an adult in the room hears this for an hour. */
  readonly play: (beat: Beat) => void
}

/** Music that follows the play. `tick` it every frame; it writes a little ahead on the audio clock. */
export class Tune {
  tension = 0
  private readonly desk: { readonly now: number | null; readonly running: boolean }
  private spec: TuneSpec
  private step = 0
  private next = 0
  private on = false
  constructor(desk: { readonly now: number | null; readonly running: boolean }, spec: TuneSpec) {
    this.desk = desk
    this.spec = spec
  }
  /** From the first bar; or, with a spec, another tune. */
  start(spec: TuneSpec = this.spec): void {
    this.spec = spec
    this.step = 0
    this.next = 0
    this.on = true
  }
  stop(): void {
    this.on = false
  }
  get playing(): boolean {
    return this.on
  }
  tick(ahead = 0.16): void {
    if (!this.on || !this.desk.running) return
    const now = this.desk.now
    if (now === null) return
    // After a pause, or at the start: go on from here, never a burst of what was missed.
    if (this.next < now) this.next = now + 0.05
    while (this.next < now + ahead) {
      const { tempo, rush, stepsInBar, swing } = this.spec
      const length = 60 / (tempo * (1 + rush * this.tension))
      this.spec.play({ step: this.step, bar: Math.floor(this.step / stepsInBar), inBar: this.step % stepsInBar, at: this.next - now + (this.step % 2 === 1 ? swing * length : 0), length, tension: this.tension })
      this.step += 1
      this.next += length
    }
  }
}
