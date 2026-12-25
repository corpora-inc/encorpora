// The music engine. A game writes a score (`defineScore`), hands it to
// `Music.of(arcade, SCORE)`, and from then on says only what is happening:
//
//   music.to("play")                        a state; it lands on a beat or a bar
//   music.set({ intensity: 0.6 })           how it is going, 0 to 1
//   music.sound("place", { degree: 3 })     what the hand did, in key
//   music.cue("win")                        a flourish
//
// README.md says what each part is; COMPOSING.md how to write a score.

import type { Arcade } from "../../kit/src/index.ts"
import type { Levels } from "./compose.ts"
import { Conductor, type Event, type Note } from "./conductor.ts"
import { type Mix, mix, room } from "./mix.ts"
import type { Cue, ScoreSpec, Sound } from "./score.ts"
import { type Making, type Patch, RATE, type Recorded, zoneOf } from "./voices.ts"

export { defineScore, meter, type ScoreSpec } from "./score.ts"

/** Seconds written ahead. Longer than any hitch a slow device has; short enough that the game is answered. */
const AHEAD = 0.24
const EVERY_MS = 50
/** While instruments are still to be made and nothing plays, as often as this. */
const MAKING_MS = 16
/** The seconds of music whose instruments are made before it begins, and the longest it waits for them. */
const OPENING = 4
const PATIENCE = 1.5
/** Notes at once. Past this the quietest and oldest is let go. */
const VOICES = 48

type Live = { readonly layer: string; readonly gain: GainNode; readonly source: AudioBufferSourceNode; readonly loud: number; readonly start: number; /** When it has come up in full. */ up: number; leaving: boolean; end: number; readonly kind: Note["kind"] }

/** Makes voices ahead of need, a slice at a time. Knows no clock and no context. */
export class Workshop {
  private readonly voices: Readonly<Record<string, Patch>>
  private readonly done = new Map<string, Recorded>()
  private readonly order: { readonly key: string; readonly work: Making }[] = []
  private readonly asked = new Set<string>()
  constructor(voices: Readonly<Record<string, Patch>>) {
    this.voices = voices
  }
  static key = (voice: string, zone: number, take: number): string => `${voice}:${zone}:${take}`

  /** Puts what a note needs in line, first in line if `now`. */
  want(voice: string, freq: number | null, now = false): void {
    const p = this.voices[voice] as Patch
    const { index, hz } = zoneOf(p, freq)
    for (let i = 0; i < p.takes; i++) {
      // Each that goes to the front goes before the last, so from the end: the first take is made first.
      const take = now ? p.takes - 1 - i : i
      const key = Workshop.key(voice, index, take)
      if (this.asked.has(key)) {
        const at = now ? this.order.findIndex((job) => job.key === key) : -1
        if (at > 0) this.order.unshift(...this.order.splice(at, 1))
        continue
      }
      this.asked.add(key)
      const job = { key, work: p.make(hz, take) }
      if (now) this.order.unshift(job)
      else this.order.push(job)
    }
  }
  /** Whether a note has its own recording, in one take at least. */
  has(voice: string, freq: number | null): boolean {
    return this.done.has(Workshop.key(voice, zoneOf(this.voices[voice] as Patch, freq).index, 0))
  }
  /** Works for about `ms`, or until all is made. True when nothing is left. */
  work(ms: number, clock: () => number = () => performance.now()): boolean {
    const until = clock() + ms
    while (this.order.length > 0) {
      const job = this.order[0] as { key: string; work: Making }
      const r = job.work.next()
      if (r.done) {
        this.done.set(job.key, r.value)
        this.order.splice(this.order.indexOf(job), 1)
      }
      if (clock() >= until) break
    }
    return this.order.length === 0
  }
  get left(): number {
    return this.order.length
  }
  /** Lets every recording go, and makes no more. */
  clear(): void {
    this.order.length = 0
    this.done.clear()
    this.asked.clear()
    this.handed = 0
  }
  /** The context has its own copy now, so this one is let go: a recording is never held twice. It is still known, and still counted. */
  handOver(key: string): void {
    const had = this.done.get(key)
    if (!had || had.length === 0) return
    this.handed += had.reduce((n, c) => n + c.byteLength, 0)
    this.done.set(key, [])
  }
  private handed = 0
  /** Bytes held, here or by the context. */
  get size(): number {
    let n = this.handed
    for (const r of this.done.values()) for (const c of r) n += c.byteLength
    return n
  }
  /** The recording for a note; if it is not made yet, the nearest that is, played at the note's pitch. */
  get(voice: string, freq: number | null, take: number): { readonly key: string; readonly hz: number; readonly channels: Recorded } | null {
    const p = this.voices[voice] as Patch
    const { index, hz } = zoneOf(p, freq)
    const exact = this.done.get(Workshop.key(voice, index, take % p.takes)) ?? this.done.get(Workshop.key(voice, index, 0))
    if (exact) return { key: Workshop.key(voice, index, this.done.has(Workshop.key(voice, index, take % p.takes)) ? take % p.takes : 0), hz, channels: exact }
    this.want(voice, freq, true)
    for (let off = 1; off <= 4; off++)
      for (const i of [index + off, index - off]) {
        const near = this.done.get(Workshop.key(voice, i, 0))
        if (near) return { key: Workshop.key(voice, i, 0), hz: 440 * 2 ** ((i * p.zone) / 12), channels: near }
      }
    return null
  }
}

/** Every voice and pitch a score will want, by playing it through without sound: the state asked for first. */
export function* rehearse(score: ScoreSpec, seed: number, first: string, shop: Workshop): Generator<undefined, void> {
  const states = [first, ...Object.keys(score.states).filter((s) => s !== first)]
  for (const s of Object.values<Sound>(score.sounds)) {
    if (s.on === "drum") shop.want(s.voice, null)
    if (s.body) shop.want(s.body.voice, null)
  }
  const long = (60 / score.bpm / (score.meter.groups[0] as number)) * score.meter.steps
  for (const [i, state] of states.entries()) {
    const c = new Conductor(score, seed)
    c.start(0, state)
    /** Each sound of the hand on eight rungs, in the harmony of a moment. */
    const hand = function* (from: number): Generator<undefined, void> {
      for (const [name, s] of Object.entries<Sound>(score.sounds))
        if (s.on !== "drum")
          for (let degree = 0; degree < 8; degree++) {
            for (const e of c.sound(name, from + degree, { degree })) if ("voice" in e) shop.want(e.voice, e.freq)
            yield
          }
    }
    if (i === 0) yield* hand(1)
    // Some bars at full, then some at rest: every layer has its say.
    for (let bar = 0; bar < 16; bar++) {
      c.set(bar < 8 ? { intensity: 1, danger: i === 0 ? 0 : 1, progress: 1 } : { intensity: 0.3, danger: 0, progress: 0 })
      for (const e of c.advance((bar + 1) * long)) if ("voice" in e) shop.want(e.voice, e.freq)
      yield
    }
    if (i === 0) {
      yield* hand(20)
      for (const name of Object.keys(score.cues)) for (const e of c.cue(name, 1)) if ("voice" in e) shop.want(e.voice, e.freq)
    }
  }
  // What the game may choose and has not yet.
  for (const [slot, names] of Object.entries(score.choices ?? {}))
    for (const name of names.slice(1)) {
      const c = new Conductor(score, seed)
      c.choose(slot, name)
      c.set({ intensity: 1, danger: 0, progress: 1 })
      c.start(0, states.find((s) => s !== first) ?? first)
      for (let bar = 1; bar <= 4; bar++) {
        for (const e of c.advance(bar * long)) if ("voice" in e) shop.want(e.voice, e.freq)
        yield
      }
    }
}

/** Plays a conductor's events on a context. The live game and the offline render share it. */
export class Player {
  readonly mix: Mix
  private readonly score: ScoreSpec
  private readonly shop: Workshop
  private readonly buffers = new Map<string, AudioBuffer>()
  private readonly live = new Set<Live>()
  private readonly takes = new Map<string, number>()
  /** Notes that had no recording in time, and notes let go to make room. */
  missed = 0
  stolen = 0
  private turn = 0

  constructor(ctx: BaseAudioContext, score: ScoreSpec, shop: Workshop, into?: AudioNode) {
    this.score = score
    this.shop = shop
    this.mix = mix(ctx, score.space, score.trim, into)
  }
  get sounding(): number {
    return this.live.size
  }

  play(events: readonly Event[]): void {
    for (const e of events) {
      if (e.kind === "release") this.release(e.layer, e.time, e.seconds)
      else if (e.kind === "duck") this.duck(e.time, e.to, e.seconds)
      else if (e.kind === "tempo") this.mix.setStep(e.step, e.time)
      else if ("voice" in e) this.note(e)
    }
  }

  private note(n: Note): void {
    const { ctx } = this.mix
    const p = this.score.voices[n.voice] as Patch
    const take = this.takes.get(n.voice) ?? 0
    this.takes.set(n.voice, take + 1)
    const found = this.shop.get(n.voice, n.freq, take)
    if (!found) {
      this.missed++
      return
    }
    const t = Math.max(n.time, ctx.currentTime)
    this.makeRoom(t)
    let buffer = this.buffers.get(found.key)
    if (!buffer) {
      buffer = ctx.createBuffer(found.channels.length, (found.channels[0] as Float32Array).length, RATE)
      for (const [i, c] of found.channels.entries()) buffer.copyToChannel(c, i)
      this.buffers.set(found.key, buffer)
      this.shop.handOver(found.key)
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = p.loop
    const rate = (n.freq ?? found.hz) / found.hz
    source.playbackRate.setValueAtTime(rate, t)
    if (n.from !== undefined && Math.abs(Math.log2(n.from / (n.freq ?? n.from))) < 1.2) {
      source.playbackRate.setValueAtTime(n.from / found.hz, t)
      source.playbackRate.exponentialRampToValueAtTime(rate, t + Math.min(p.glide ?? 0.09, n.seconds * 0.6))
    }
    const { attack = 0.002, release = 0.2 } = p
    const natural = p.loop ? Number.POSITIVE_INFINITY : buffer.duration / rate
    const held = p.ring ? natural : Math.min(natural, Math.max(attack, n.seconds))
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(n.gain, t + attack)
    let end = t + held
    if (!p.ring) {
      gain.gain.setTargetAtTime(0, t + held, release / 5)
      end += release * 1.4
    }
    let node: AudioNode = source
    if (p.bright !== undefined && n.freq !== null) {
      const f = ctx.createBiquadFilter()
      f.type = "lowpass"
      f.Q.value = 0.4
      // Twice as open for every four tenths harder.
      f.frequency.value = Math.min(15_000, Math.max(500, n.freq * p.bright * 2 ** ((n.touch - 1) * 2.5)))
      node = node.connect(f)
    }
    node.connect(gain)
    let last: AudioNode = gain
    const pan = Math.max(-0.6, Math.min(0.6, n.pan))
    if (pan !== 0) {
      const s = ctx.createStereoPanner()
      s.pan.value = pan
      last = gain.connect(s)
    }
    last.connect(n.kind === "music" ? this.mix.music : this.mix.effects)
    for (const [amount, bus] of [[p.room, this.mix.room], [p.echo, this.mix.echo]] as const) {
      if (!amount) continue
      const send = ctx.createGain()
      send.gain.value = amount
      last.connect(send).connect(bus)
    }
    let lfo: OscillatorNode | null = null
    if (p.vibrato && n.seconds > p.vibrato.after * 1.5) {
      lfo = ctx.createOscillator()
      // Never quite the same speed twice.
      this.turn = (this.turn + 0.618) % 1
      lfo.frequency.value = p.vibrato.rate * (0.94 + 0.12 * this.turn)
      const depth = ctx.createGain()
      depth.gain.setValueAtTime(0, t)
      depth.gain.setValueAtTime(0, t + p.vibrato.after)
      depth.gain.linearRampToValueAtTime(rate * (2 ** (p.vibrato.cents / 1200) - 1), t + p.vibrato.after + 0.4)
      lfo.connect(depth).connect(source.playbackRate)
      lfo.start(t)
      lfo.stop(end)
    }
    this.turn = (this.turn + 0.618) % 1
    source.start(t, p.loop ? this.turn * buffer.duration : 0)
    source.stop(end)
    const live: Live = { layer: n.layer, gain, source, loud: n.gain, start: t, up: t + attack, leaving: false, end, kind: n.kind }
    this.live.add(live)
    source.onended = () => {
      this.live.delete(live)
      last.disconnect()
    }
  }

  private makeRoom(t: number): void {
    // Gone is what has ended by now, not by `t`: a cue is written whole, seconds
    // ahead, and what still sounds before its last note must stay known, or
    // nothing can quiet it.
    const now = this.mix.ctx.currentTime
    for (const v of this.live) if (v.end < now) this.live.delete(v)
    // What sounds at `t` is counted: not what has ended by then, not what begins later. Those on their way out cannot be let go twice.
    const staying = [...this.live].filter((v) => !v.leaving && v.start <= t && v.end >= t)
    if (staying.length < VOICES) return
    let worst: Live | null = null
    let least = Number.POSITIVE_INFINITY
    for (const v of staying) {
      if (v.start > t - 0.05) continue
      // What the hand did is worth more, and what has rung longest is worth least.
      const worth = v.loud * (v.kind === "music" ? 1 : 3) * Math.exp(-(t - v.start) * 1.5)
      if (worth < least) {
        least = worth
        worst = v
      }
    }
    if (!worst) return
    this.stolen++
    this.let(worst, t, 0.04)
  }
  private let(v: Live, at: number, seconds: number): void {
    const end = at + seconds
    if (v.start >= at) {
      // Written, not begun.
      v.source.onended = null
      v.gain.disconnect()
      v.source.stop()
      this.live.delete(v)
      return
    }
    if (v.end <= end) return
    v.gain.gain.cancelScheduledValues(at)
    // Still rising: the rise itself has just been taken away, so it goes on to where it would have been, and turns there.
    if (at < v.up) v.gain.gain.linearRampToValueAtTime((v.loud * (at - v.start)) / (v.up - v.start), at)
    v.up = 0
    v.leaving = true
    v.gain.gain.setTargetAtTime(0, at, seconds / 5)
    v.source.stop(end)
    v.end = end
  }
  /** A layer goes, from `at`. All of them if no name is given. */
  release(layer: string | null, at: number, seconds: number): void {
    for (const v of [...this.live]) if (v.kind === "music" && (layer === null || v.layer === layer)) this.let(v, at, seconds)
  }
  /** Off the context for good: nothing here is held by it any more. */
  dispose(): void {
    for (const v of this.live) {
      v.source.onended = null
      v.source.stop()
      v.gain.disconnect()
    }
    this.live.clear()
    this.buffers.clear()
    this.mix.out.disconnect()
  }
  /** The ducks not yet over. The music is as low as the lowest of those in force: one never ends, lifts or hurries another. */
  private ducks: { readonly from: number; readonly until: number; readonly to: number }[] = []
  private duck(at: number, to: number, seconds: number): void {
    const { gain } = this.mix.duck
    const now = this.mix.ctx.currentTime
    const from = Math.max(at, now)
    const level = (t: number) => Math.min(1, ...this.ducks.filter((d) => d.from <= t && t < d.until).map((d) => d.to))
    // Where it was sent by what came before now: asked for again, a slow return would become a quick one. (What was to turn at this very moment is taken away below, and asked for anew.)
    let before = Math.min(1, ...this.ducks.filter((d) => d.from < now && now <= d.until).map((d) => d.to))
    this.ducks = [...this.ducks.filter((d) => d.until > now), { from, until: from + seconds, to }]
    const turns = [...new Set([now, ...this.ducks.flatMap((d) => [d.from, d.until])])].filter((t) => t >= now).sort((x, y) => x - y)
    gain.cancelScheduledValues(now)
    for (const t of turns) {
      const next = level(t)
      if (next === before) continue
      gain.setTargetAtTime(next, t, next > before ? 0.3 : 0.02)
      before = next
    }
  }
}

type Source = {
  readonly context: () => AudioContext | null
  readonly enabled: () => boolean
}

export type MusicOptions = {
  /** The same seed is the same music, note for note. Give each visit its own (the day, the level); left out, it is by chance. */
  readonly seed?: number
  /** Where it goes in place of the speakers: a desk the game already has. */
  readonly into?: (ctx: AudioContext) => AudioNode
  /**
   * A conductor of the game's own in place of the usual one, for a game where
   * the child plays the music: what is played goes out with each bar, on its
   * grid and in its harmony. Extend `Conductor` and add to what `advance`
   * hands out. It must be made for this score, and it brings its own seed.
   */
  readonly conductor?: Conductor
}

/** A score, playing. Makes nothing and says nothing until there is sound to be had. */
export class Music<S extends string, C extends string, E extends string> {
  private readonly score: ScoreSpec
  private readonly source: Source
  private readonly conductor: Conductor
  private readonly shop: Workshop
  private readonly into: MusicOptions["into"]
  private readonly seed: number
  private player: Player | null = null
  private rehearsal: Generator<undefined, void> | null = null
  private building: Generator<undefined, Float32Array<ArrayBuffer>[]> | null = null
  private wish: string | null = null
  private begun = false
  /** What the first bars need, and when the wait for it began. */
  private opening: { readonly voice: string; readonly freq: number | null }[] = []
  private waiting: number | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private awake = false
  private gone = false
  /** Time is up: no state begins the music again. */
  private over = false
  /** What to take back when it is let go: listeners on the host and the context. */
  private readonly undo: (() => void)[] = []

  /** `Music.of(arcade, SCORE)` in a game. */
  constructor(source: Source, score: ScoreSpec<S, C, E, string>, { seed = Math.floor(Math.random() * 2 ** 32), into, conductor }: MusicOptions = {}) {
    this.source = source
    this.score = score as unknown as ScoreSpec
    this.seed = seed
    this.into = into
    if (conductor && conductor.score !== this.score) throw new Error(`music: the conductor is for ${conductor.score.id}, and the score is ${this.score.id}`)
    this.conductor = conductor ?? new Conductor(this.score, seed)
    this.shop = new Workshop(this.score.voices)
  }
  static of<S extends string, C extends string, E extends string>(arcade: Arcade, score: ScoreSpec<S, C, E, string>, options: MusicOptions = {}): Music<S, C, E> {
    const music = new Music({ context: () => arcade.audio(), enabled: () => arcade.settings.sound }, score, options)
    music.undo.push(arcade.on("time-up", () => {
      music.over = true
      music.stop()
    }))
    return music
  }

  /** Begin, in a state. Call it when the game first draws: the instruments are made while the title is read, and it sounds at the first touch. */
  start(state: S): void {
    if (this.gone || this.over) return
    this.wish = state
    this.begun = false
    this.waiting = null
    const first = new Conductor(this.score, this.seed)
    first.set(this.conductor.levels)
    first.start(0, state)
    this.opening = first.advance(OPENING).flatMap((e) => ("voice" in e ? [{ voice: e.voice, freq: e.freq }] : []))
    for (const n of this.opening) this.shop.want(n.voice, n.freq)
    this.rehearsal ??= rehearse(this.score, this.seed, state, this.shop)
    if (this.timer === null) this.wait(MAKING_MS)
  }
  private wait(ms: number): void {
    this.timer = setTimeout(() => {
      // No music, and nothing left to make: it can rest.
      if (this.wish === null && this.shop.left === 0 && !this.rehearsal) {
        this.timer = null
        return
      }
      this.wait(this.source.enabled() && !this.begun && (this.rehearsal || this.shop.left > 0) ? MAKING_MS : EVERY_MS)
      this.tick()
    }, ms)
    // Under a test there is nothing to keep alive for.
    ;(this.timer as { unref?: () => void }).unref?.()
  }
  /** No more music; what is sounding dies away. Sounds and cues go on working. */
  stop(seconds = 0.6): void {
    this.wish = null
    this.begun = false
    // What is still in line waits: a sound or a cue asked for after this sets it going again (`making`), and a score put away costs nothing.
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    if (this.player) this.player.release(null, this.player.mix.ctx.currentTime, seconds)
  }

  /**
   * Let it go: what sounds dies away, and then its instruments, its room and
   * its place on the context are given up. For a game that has another score to
   * put on: make a new `Music` for it. Nothing asked of this one after does
   * anything. A band that will be back soon is better stopped and kept.
   */
  dispose(seconds = 0.6): void {
    if (this.gone) return
    this.gone = true
    this.stop(seconds)
    for (const back of this.undo.splice(0)) back()
    this.rehearsal = null
    this.building = null
    this.opening = []
    this.shop.clear()
    const { player } = this
    this.player = null
    // The room rings on after the last note.
    if (player) (setTimeout(() => player.dispose(), (seconds + this.score.space.seconds) * 1000) as { unref?: () => void }).unref?.()
  }

  /** Go to a state. Returns how many seconds from now it lands, or `null` while nothing sounds. */
  to(state: S): number | null {
    if (this.gone || this.over) return null
    if (this.wish === null) this.start(state)
    this.wish = state
    if (!this.begun) return null
    // Asked while paused, it is remembered, and lands when the music goes on.
    const at = this.conductor.to(state)
    const ctx = this.running()
    return ctx ? Math.max(0, at - ctx.currentTime) : null
  }
  /** How the play is going: each 0 to 1. Cheap: call it every frame if you like. */
  set(levels: Partial<Levels>): void {
    this.conductor.set(levels)
  }
  /** This many times the score's own tempo, from the next bar: for a hand on the tempo itself. A state's own `tempo` goes on top of it. */
  pace(times: number): void {
    this.conductor.pace(times)
  }
  /** One of the score's `choices` (a groove, a ground), from the next bar. */
  choose(slot: string, name: string): void {
    this.conductor.choose(slot, name)
  }
  cue(name: C): void {
    // A cue that leads to a state still leads there with the sound off.
    const then = (this.score.cues[name] as Cue | undefined)?.next
    if (then !== undefined && this.wish !== null) this.wish = then
    const ctx = this.running()
    if (!ctx) {
      if (then !== undefined && this.begun) this.conductor.to(then)
      return
    }
    this.somewhere(ctx)
    this.player?.play(this.conductor.cue(name, ctx.currentTime + 0.003))
    this.making()
  }
  /** What the hand did, at once. `degree` climbs the harmony; `weight` is how hard or how big, 0 to 1; `pan` where, -1 to 1. */
  sound(name: E, how: { readonly degree?: number; readonly weight?: number; readonly pan?: number } = {}): void {
    const ctx = this.running()
    if (!ctx) return
    this.somewhere(ctx)
    this.player?.play(this.conductor.sound(name, ctx.currentTime + 0.002, how))
    this.making()
  }
  /** What a sound found missing is made, though no music is keeping time. */
  private making(): void {
    if (this.timer === null && this.shop.left > 0 && !this.gone && !this.over) this.wait(MAKING_MS)
  }
  /** With no music there is still a harmony to be in. */
  private somewhere(ctx: AudioContext): void {
    if (this.conductor.going === "") this.conductor.start(ctx.currentTime, this.wish ?? (Object.keys(this.score.states)[0] as string))
  }
  /** Where the music is: for something on screen that breathes with it. `null` while nothing sounds. */
  beat(): ReturnType<Conductor["where"]> | null {
    const ctx = this.running()
    return ctx && this.begun ? this.conductor.where(ctx.currentTime) : null
  }
  /** The mix, for a sound the score has no words for: connect it to `effects` (and `room`). `null` while nothing sounds. */
  desk(): Mix | null {
    return this.running() ? (this.player?.mix ?? null) : null
  }
  /** For the listening room and the tests. */
  get report(): { readonly left: number; readonly bytes: number; readonly missed: number; readonly stolen: number; readonly sounding: number } {
    return { left: this.shop.left, bytes: this.shop.size, missed: this.player?.missed ?? 0, stolen: this.player?.stolen ?? 0, sounding: this.player?.sounding ?? 0 }
  }

  /** The context, if it can be heard now. Asking for one before the first touch only makes a browser complain. */
  private running(): AudioContext | null {
    if (this.gone || !this.source.enabled()) return null
    if (!this.player) {
      const active = (globalThis.navigator as { userActivation?: { hasBeenActive: boolean } } | undefined)?.userActivation
      if (active && !active.hasBeenActive) return null
      const ctx = this.source.context()
      if (!ctx) return null
      this.player = new Player(ctx, this.score, this.shop, this.into?.(ctx))
      this.building = room(this.score.space, ctx.sampleRate)
      const { gain } = this.player.mix.out
      gain.value = 0
      const turned = () => {
        if (ctx.state === "running") this.wake(ctx)
        else {
          // Shut while it is held, so that the first thing out when it goes on is silence.
          this.awake = false
          gain.cancelScheduledValues(0)
          gain.setValueAtTime(0, ctx.currentTime)
        }
      }
      ctx.addEventListener("statechange", turned)
      this.undo.push(() => ctx.removeEventListener("statechange", turned))
    }
    const ctx = this.player.mix.ctx as AudioContext
    if (ctx.state !== "running") return null
    this.wake(ctx)
    return ctx
  }

  /** Back from a pause: what was cut off mid-swing comes up from nothing, not with a click. */
  private wake(ctx: AudioContext): void {
    if (this.awake || !this.player) return
    this.awake = true
    // A change asked for as it was held is made as it comes back: from a problem, to the quiet.
    if (this.begun) this.conductor.hurry()
    const { gain } = this.player.mix.out
    gain.cancelScheduledValues(ctx.currentTime)
    gain.setValueAtTime(0, ctx.currentTime)
    gain.linearRampToValueAtTime(1, ctx.currentTime + 0.025)
  }

  private begin(ctx: AudioContext): void {
    if (this.wish === null) return
    this.conductor.start(ctx.currentTime + 0.06, this.wish)
    this.begun = true
  }

  private tick(): void {
    // Nobody would hear it: a child who plays with the sound off pays nothing for it.
    if (!this.source.enabled()) return
    const ctx = this.running()
    // Before anything sounds there is time to make instruments; in play, a little at a time.
    const calm = !ctx || !this.begun
    const until = performance.now() + (calm ? 9 : 2.5)
    if (this.rehearsal) while (performance.now() < until) if (this.rehearsal.next().done) {
      this.rehearsal = null
      break
    }
    this.shop.work(Math.max(0.5, until - performance.now()))
    if (this.building && performance.now() < until) {
      const r = this.building.next()
      if (r.done) {
        this.player?.mix.setRoom(r.value)
        this.building = null
      }
    }
    if (!ctx || this.wish === null) return
    if (!this.begun) {
      // Better a breath of silence than a first bar with holes in it.
      this.waiting ??= performance.now()
      if (performance.now() - this.waiting < PATIENCE * 1000 && !this.opening.every((n) => this.shop.has(n.voice, n.freq))) return
      this.begin(ctx)
    }
    this.conductor.resync(ctx.currentTime)
    this.player?.play(this.conductor.advance(ctx.currentTime + AHEAD))
  }
}
