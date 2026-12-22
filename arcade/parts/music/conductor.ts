// The conductor: which section comes next, when a change of state lands, what
// a cue and a sound are in the harmony of this moment. It keeps musical time
// against whatever clock it is given, and hands out what to play a little
// ahead. No sound here either: a test, a render and a game run the same one.

import { type Rng, stream } from "../rng/index.ts"
import { Composer, db, type Levels, type Written } from "./compose.ts"
import { centsOf, type Field, field, hertz, ladder, rung } from "./harmony.ts"
import { type ChordName, chords, phrase } from "./notation.ts"
import { type Cue, type Layer, PHRASE, type ScoreSpec, type Sound, type State, words } from "./score.ts"

export type Note = {
  readonly kind: "music" | "cue" | "sound"
  /** Seconds on the clock given to `start`. */
  readonly time: number
  readonly seconds: number
  readonly voice: string
  readonly layer: string
  /** Hertz, or `null` for a drum at its own pitch. */
  readonly freq: number | null
  readonly from?: number
  readonly gain: number
  readonly touch: number
  readonly pan: number
}
export type Change =
  | { readonly kind: "release"; readonly time: number; readonly layer: string; readonly seconds: number }
  | { readonly kind: "duck"; readonly time: number; readonly to: number; readonly seconds: number }
  | { readonly kind: "state"; readonly time: number; readonly state: string }
  | { readonly kind: "tempo"; readonly time: number; readonly step: number }
  | { readonly kind: "bar"; readonly time: number; readonly state: string; readonly section: string; readonly step: number }
export type Event = Note | Change

type BarTime = { at: number; step: number; steps: number; count: number }
type Place = { form: number; bar: number; count: number }
/** A change asked for and not made. `at`: when it lands. */
type Pending = { readonly state: string; land: "beat" | "bar" | "phrase"; after: number; at: number }

const REMEMBER = 12

export class Conductor {
  readonly score: ScoreSpec
  readonly levels: { intensity: number; danger: number; progress: number } = { intensity: 0.4, danger: 0, progress: 0 }
  private readonly composer: Composer
  private readonly choices = new Map<string, string>()
  private times = 1
  /** The pace was changed by hand: the next bar has it whole. */
  private paced = false
  private readonly rng: Rng
  private readonly places = new Map<string, Place>()
  private readonly fields = new Map<string, Field>()
  private queue: Event[] = []
  /** What leads into the pending change: it goes when the change goes. */
  private lead: Event[] = []
  /** The rest of a bar cut short for the pending change, to be put back if it is called off. */
  private rest: { readonly queue: Event[]; readonly spans: { at: number; field: Field; state: string }[]; readonly steps: number; nextBar: number } | null = null
  private bars: BarTime[] = []
  private spans: { at: number; field: Field; state: string }[] = []
  private state = ""
  private fresh = true
  /** A change of state cut the last bar short. */
  private cut = false
  private pending: Pending | null = null
  private nextBar = 0
  private step = 0
  /** Nothing before this can be changed: it has been handed out. */
  private given = 0
  private readonly last = new Map<string, number>()
  private turn = 0

  constructor(score: ScoreSpec, seed: number) {
    this.score = score
    this.composer = new Composer(score, seed)
    this.rng = stream(seed, `${score.id}:conductor`)
    for (const [slot, names] of Object.entries(score.choices ?? {})) this.choices.set(slot, names[0] as string)
  }

  start(at: number, state: string): void {
    this.known(state)
    this.queue = []
    this.lead = []
    this.rest = null
    this.cut = false
    this.bars = []
    this.spans = []
    this.pending = null
    this.nextBar = at
    this.given = at
    this.state = state
    this.fresh = true
    this.step = this.stepFor(state)
    this.queue.push({ kind: "state", time: at, state })
    this.queue.push({ kind: "tempo", time: at, step: this.step })
  }

  private known(state: string): State {
    const s = (this.score.states as Record<string, State>)[state]
    if (!s) throw new Error(`score ${this.score.id}: no state "${state}"`)
    return s
  }

  set(levels: Partial<Levels>): void {
    for (const key of ["intensity", "danger", "progress"] as const) {
      const v = levels[key]
      if (v !== undefined && Number.isFinite(v)) this.levels[key] = Math.max(0, Math.min(1, v))
    }
  }

  /** This many times the score's own tempo, from the next bar, in every state. Between a quarter and four. */
  pace(times: number): void {
    if (!Number.isFinite(times)) return
    const next = Math.max(0.25, Math.min(4, times))
    if (next === this.times) return
    this.times = next
    this.paced = true
  }
  /** One of the score's `choices`, from the next bar. */
  choose(slot: string, name: string): void {
    if (!(this.score.choices?.[slot] ?? []).includes(name)) throw new Error(`score ${this.score.id}: no choice "${slot}:${name}"`)
    this.choices.set(slot, name)
  }

  /** The state sounding, or the one about to. */
  get going(): string {
    return this.pending?.state ?? this.state
  }

  private stepFor(state: string): number {
    const s = this.known(state)
    const beat = this.score.meter.groups[0] as number
    return 60 / (this.score.bpm * this.times * (s.tempo ?? 1) * (1 + (this.score.rush ?? 0) * this.levels.intensity) * beat)
  }

  // ─── Changing state ────────────────────────────────────────────────────────

  /**
   * Go to a state, at the next beat, bar or phrase as that state asks. Returns
   * when, on the clock, so that the picture can turn with the music. Asking
   * for the state already sounding calls off a change not yet made.
   */
  to(state: string, after = 0): number {
    const s = this.known(state)
    if (state === this.going) return this.landing()
    this.callOff()
    if (state === this.state) return this.given
    const pending: Pending = { state, land: s.land ?? "bar", after, at: 0 }
    this.pending = pending
    const at = this.land()
    pending.at = at
    if (s.pickup) {
      const p = phrase(s.pickup.phrase)
      const f = this.peek(state, this.place(state), 0)
      for (const n of p.notes) {
        const time = at - (p.length - n.at) * this.step
        if (time <= this.given) continue
        const touch = 0.5 + (0.4 * n.at) / p.length + n.weight * 0.1
        for (const x of n.pitches) this.lead.push({ kind: "cue", time, seconds: n.len * this.step, voice: s.pickup.voice, layer: "pickup", freq: hertz(f, centsOf(f, x)), gain: db(s.pickup.level) * touch, touch, pan: 0 })
      }
    }
    return at
  }

  /** The pending change is made at once, wherever the bar is: for a silence just over, when there is no beat to keep. */
  hurry(): void {
    const p = this.pending
    const bar = this.bars.at(-1)
    if (!p || !bar) return
    const at = this.given + 0.02
    if (at >= this.nextBar - 0.02) {
      // The next bar is as near.
      p.at = this.nextBar
    } else {
      this.queue = []
      this.spans = this.spans.filter((x) => x.at < at)
      bar.steps = Math.max(1, (at - bar.at) / bar.step)
      this.nextBar = at
      this.cut = true
      p.at = at
    }
    this.lead = []
    this.rest = null
    p.after = 0
    p.land = "bar"
  }

  /** The pending change will not be made: its pickup is withdrawn, and a bar cut for it is whole again. */
  private callOff(): void {
    this.pending = null
    this.lead = []
    const bar = this.bars.at(-1)
    if (this.rest && bar) {
      this.queue.push(...this.rest.queue)
      this.spans.push(...this.rest.spans)
      bar.steps = this.rest.steps
      this.nextBar = this.rest.nextBar
      this.cut = false
    }
    this.rest = null
  }

  private landing(): number {
    return this.pending ? this.pending.at : this.given
  }

  /** Finds the landing, and for a beat cuts the bar there. */
  private land(): number {
    const p = this.pending as Pending
    const from = Math.max(this.given + 0.03, p.after)
    if (p.land === "beat") {
      const bar = this.bars.at(-1)
      if (bar && this.nextBar > from) {
        let into = 0
        for (const g of this.score.meter.groups) {
          const at = bar.at + into * bar.step
          into += g
          if (into - g === 0 || at <= from || at >= this.nextBar - 1e-6) continue
          const early = (e: Event) => e.time < at - 0.004
          const before = (x: { at: number }) => x.at < at - 1e-6
          this.rest = { queue: this.queue.filter((e) => !early(e)), spans: this.spans.filter((x) => !before(x)), steps: bar.steps, nextBar: this.nextBar }
          this.queue = this.queue.filter(early)
          this.spans = this.spans.filter(before)
          bar.steps = into - g
          this.nextBar = at
          this.cut = true
          return at
        }
      }
    }
    // The next bar is not written yet, however near it is, so it can be the new state's: `compose` asks the same of each bar in turn.
    const long = this.score.meter.steps * this.step
    const place = { ...this.place(this.state) }
    let at = this.nextBar
    while (at < p.after - 1e-6 || (p.land === "phrase" && place.bar % PHRASE !== 0)) {
      at += long
      if (++place.bar >= this.chordsOf(this.sectionOf(this.state, place.form)).length) {
        place.bar = 0
        place.form++
      }
    }
    return at
  }
  private composedBars(): number {
    return this.place(this.state).bar
  }

  private place(state: string): Place {
    let p = this.places.get(state)
    if (!p) {
      p = { form: 0, bar: 0, count: 0 }
      this.places.set(state, p)
    }
    return p
  }

  // ─── Harmony ───────────────────────────────────────────────────────────────

  private sectionOf(state: string, form: number): string {
    const f = words(this.known(state).form)
    return f[form % f.length] as string
  }
  private chordsOf(section: string): readonly (readonly ChordName[])[] {
    return chords((this.score.sections[section] as { chords: string }).chords)
  }
  /** The harmony `steps` after the start of the bar at `place`. */
  private peek(state: string, place: Place, steps: number): Field {
    const size = this.score.meter.steps
    let bar = place.bar + Math.floor(steps / size)
    let { form } = place
    let name = this.sectionOf(state, form)
    for (let list = this.chordsOf(name); bar >= list.length; list = this.chordsOf(name)) {
      bar -= list.length
      name = this.sectionOf(state, ++form)
    }
    const items = this.chordsOf(name)[bar] as readonly ChordName[]
    const share = (((steps % size) + size) % size) / size
    const i = Math.min(items.length - 1, Math.floor(share * items.length + 1e-6))
    const key = `${state}/${name}/${bar}/${i}`
    let f = this.fields.get(key)
    if (!f) {
      const s = this.known(state)
      const section = this.score.sections[name] as { shift?: number; scale?: ScoreSpec["scale"] }
      const tonic = this.score.tonic * 2 ** (((s.shift ?? 0) + (section.shift ?? 0)) / 1200)
      f = field(tonic, section.scale ?? s.scale ?? this.score.scale, items[i] as ChordName, this.score.pure)
      this.fields.set(key, f)
    }
    return f
  }

  /** The harmony sounding at a moment. */
  at(time: number): Field {
    for (let i = this.spans.length - 1; i >= 0; i--) {
      const s = this.spans[i] as { at: number; field: Field }
      if (s.at > time + 1e-6) continue
      if (i === this.spans.length - 1 && time >= this.nextBar) return this.peek(this.state, this.place(this.state), (time - this.nextBar) / this.step)
      return s.field
    }
    return this.spans[0]?.field ?? this.peek(this.state, this.place(this.state), 0)
  }

  // ─── The bar ───────────────────────────────────────────────────────────────

  private compose(): void {
    const at = this.nextBar
    const p = this.pending
    if (p && at >= p.after - 1e-6 && (p.land !== "phrase" || this.composedBars() % PHRASE === 0)) this.enter(p.state, at)
    // The tempo eases, 3% a bar at most, unless a state or a hand has changed it.
    const want = this.stepFor(this.state)
    const step = this.fresh || this.paced ? want : Math.max(this.step * 0.97, Math.min(this.step * 1.03, want))
    if (Math.abs(step - this.step) > 1e-9) this.queue.push({ kind: "tempo", time: at, step })
    this.step = step
    this.paced = false

    const state = this.known(this.state)
    const place = this.place(this.state)
    const section = this.sectionOf(this.state, place.form)
    const long = this.chordsOf(section).length
    const { steps } = this.score.meter
    const here = { ...place }
    const written = this.composer.bar({ state: this.state, section, count: place.count, fresh: this.fresh, left: long - place.bar, steps, levels: { ...this.levels }, chosen: new Set([...this.choices].map(([slot, name]) => `${slot}:${name}`)), ahead: (s) => this.peek(this.state, here, s) })
    this.fresh = false
    this.queue.push({ kind: "bar", time: at, state: this.state, section, step })
    let before: Field | null = null
    for (let s = 0; s < steps; s++) {
      const f = this.peek(this.state, here, s)
      if (f !== before) this.spans.push({ at: at + s * step, field: f, state: this.state })
      before = f
    }
    for (const n of written) this.queue.push(this.sounded(n, at, step))
    this.queue.sort((a, b) => a.time - b.time)
    this.bars.push({ at, step, steps, count: place.count })
    if (this.bars.length > REMEMBER) this.bars.shift()
    while (this.spans.length > 64) this.spans.shift()

    this.nextBar = at + steps * step
    place.count++
    place.bar++
    if (place.bar >= long) {
      place.bar = 0
      place.form++
      if (state.next !== undefined && place.form % words(state.form).length === 0 && !this.pending) this.pending = { state: state.next, land: "bar", after: 0, at: this.nextBar }
    }
  }

  private enter(name: string, at: number): void {
    const s = this.known(name)
    const from = this.state
    // What does not go on is let go; and in another key, or mid-bar, so is every long note of the harmony just left.
    const moved = this.cut || (s.shift ?? 0) !== (this.known(from).shift ?? 0)
    this.cut = false
    for (const [layer, l] of Object.entries<Layer>(this.score.layers)) {
      if (!Composer.in(l, from)) continue
      const { fade = 0.8 } = s
      if (!Composer.in(l, name)) this.queue.push({ kind: "release", time: at, layer, seconds: fade })
      else if (moved && l.part !== "groove" && this.score.voices[l.voice]?.zone !== 0) this.queue.push({ kind: "release", time: at, layer, seconds: Math.min(0.4, fade) })
    }
    // A state played once through starts from its beginning; the others go on from where they were left.
    if (s.next !== undefined) this.places.delete(name)
    else {
      // Back at the top of the section it was in, not in its middle.
      const p = this.place(name)
      p.bar = 0
      p.count = Math.ceil(p.count / PHRASE) * PHRASE
    }
    this.pending = null
    this.rest = null
    this.queue.push(...this.lead)
    this.lead = []
    this.state = name
    this.fresh = true
    this.queue.push({ kind: "state", time: at, state: name })
  }

  private sounded(n: Written, at: number, step: number): Note {
    const layer = this.score.layers[n.layer]
    // The hands may wander, but never before what has already been handed out.
    const time = Math.max(at + n.at * step + n.late / 1000, at)
    return {
      kind: "music",
      time,
      seconds: n.len * step,
      voice: n.voice,
      layer: n.layer,
      freq: n.cents === null ? null : hertz(n.field, n.cents),
      ...(n.from === undefined ? {} : { from: hertz(n.field, n.from) }),
      gain: n.gain,
      touch: n.touch,
      pan: layer?.pan ?? 0,
    }
  }

  /** Everything that starts before `until`, once. */
  advance(until: number): Event[] {
    while (this.nextBar < until) this.compose()
    const due = (e: Event) => e.time < until
    const out = [...this.queue.filter(due), ...this.lead.filter(due)].sort((a, b) => a.time - b.time)
    this.queue = this.queue.filter((e) => !due(e))
    this.lead = this.lead.filter((e) => !due(e))
    this.given = Math.max(this.given, until)
    return out
  }

  /** The clock has jumped (a frozen page): the music goes on from `now`, where it was, with nothing played in a burst. */
  resync(now: number): void {
    const late = now - this.given
    if (late <= 0) return
    const shift = <T extends { at: number }>(x: T) => {
      x.at += late
      return x
    }
    this.nextBar += late
    this.bars.forEach(shift)
    this.spans.forEach(shift)
    const later = (e: Event) => ({ ...e, time: e.time + late })
    this.queue = this.queue.map(later)
    this.lead = this.lead.map(later)
    if (this.pending) {
      this.pending.at += late
      this.pending.after += late
    }
    if (this.rest) this.rest = { ...this.rest, queue: this.rest.queue.map(later), spans: this.rest.spans.map(shift), nextBar: this.rest.nextBar + late }
    this.given = now
  }

  // ─── The grid ──────────────────────────────────────────────────────────────

  /** Where `now` is: for a picture that moves with the music. */
  where(now: number): { readonly state: string; readonly beat: number; readonly phase: number; readonly bar: number; /** How far into the bar, in steps and parts of one, */ readonly step: number; /** of this many. */ readonly steps: number } {
    const bar = this.barAt(now)
    let into = (now - bar.at) / bar.step
    const place = { state: this.state, bar: bar.count, step: Math.max(0, Math.min(bar.steps, into)), steps: bar.steps }
    for (const [beat, g] of this.score.meter.groups.entries()) {
      if (into < g || beat === this.score.meter.groups.length - 1) return { ...place, beat, phase: Math.max(0, Math.min(1, into / g)) }
      into -= g
    }
    return { ...place, beat: 0, phase: 0 }
  }
  private barAt(time: number): BarTime {
    for (let i = this.bars.length - 1; i >= 0; i--) if ((this.bars[i] as BarTime).at <= time + 1e-6) return this.bars[i] as BarTime
    return this.bars[0] ?? { at: this.nextBar, step: this.step, steps: this.score.meter.steps, count: 0 }
  }
  /** The first multiple of `unit` steps at or after `time`. */
  next(time: number, unit: number): number {
    const bar = this.barAt(time)
    const end = bar.at + bar.steps * bar.step
    const from = (start: number) => start + Math.ceil((time - start) / (unit * bar.step) - 1e-6) * unit * bar.step
    const at = from(bar.at)
    // Past the last bar written the grid goes on as it was.
    return at < end - 1e-6 ? at : time <= end ? end : from(end)
  }

  // ─── Cues ──────────────────────────────────────────────────────────────────

  cue(name: string, now: number): Event[] {
    const cue = (this.score.cues as Record<string, Cue>)[name]
    if (!cue) throw new Error(`score ${this.score.id}: no cue "${name}"`)
    const start = cue.on === "now" ? now : this.next(now, this.score.meter.groups[0] as number)
    const own = cue.chord === undefined ? null : field(this.at(start).tonic, this.at(start).scale, (chords(cue.chord)[0] as readonly ChordName[])[0] as ChordName, this.score.pure)
    const out: Event[] = []
    let end = start
    for (const part of cue.parts) {
      const p = phrase(part.phrase)
      end = Math.max(end, start + p.length * this.step)
      let before: number | undefined
      for (const n of p.notes) {
        const time = start + n.at * this.step
        const f = own ?? this.at(time)
        const touch = Math.min(1, 0.62 + (0.2 * n.at) / p.length + n.weight * 0.15 + this.rng.next() * 0.06)
        for (const [k, x] of n.pitches.entries()) {
          const freq = hertz(f, centsOf(f, x) + (part.octave ?? 0) * f.scale.period)
          out.push({ kind: "cue", time, seconds: n.len * this.step, voice: part.voice, layer: `cue:${name}`, freq, ...(n.slide && k === 0 && before !== undefined ? { from: before } : {}), gain: db(part.level) * touch, touch, pan: 0 })
          if (k === 0) before = freq
        }
      }
    }
    if (cue.duck) out.push({ kind: "duck", time: start, to: db(-Math.abs(cue.duck.by)), seconds: cue.duck.seconds })
    if (cue.next !== undefined) this.to(cue.next, Math.max(start, end - this.score.meter.steps * this.step))
    return out.sort((a, b) => a.time - b.time)
  }

  // ─── What the hand did ─────────────────────────────────────────────────────

  sound(name: string, now: number, how: { degree?: number; weight?: number; pan?: number } = {}): Event[] {
    // What is not a number would throw in the hand of whoever plays.
    const or = (x: number | undefined, usual: number) => (x !== undefined && Number.isFinite(x) ? x : usual)
    const degree = or(how.degree, 0)
    const weight = or(how.weight, 0.5)
    const pan = or(how.pan, 0)
    const s = (this.score.sounds as Record<string, Sound>)[name]
    if (!s) throw new Error(`score ${this.score.id}: no sound "${name}"`)
    if (now - (this.last.get(name) ?? Number.NEGATIVE_INFINITY) < (s.gap ?? 0.02)) return []
    this.last.set(name, now)
    const grid = this.next(now, 1)
    const start = (grid - now) * 1000 <= Math.min(20, s.lean ?? 12) ? grid : now
    const p = phrase(s.phrase)
    const out: Event[] = []
    const hard = Math.max(0, Math.min(1, weight))
    // No two alike: each a little to one side of the one before.
    this.turn = (this.turn + 0.382) % 1
    const wobble = (this.turn - 0.5) * 0.12
    let before: number | undefined
    for (const n of p.notes) {
      // The first is now; the rest wait for their places on the grid.
      const time = n.at === 0 ? start : this.next(start + 0.02, 1) + (n.at - 1) * this.step
      const f = this.at(time)
      const touch = Math.max(0.1, Math.min(1, 0.4 + 0.5 * hard + n.weight * 0.12 + wobble))
      const base = { kind: "sound" as const, time, seconds: n.len * this.step, voice: s.voice, layer: `sound:${name}`, gain: db(s.level) * (0.55 + 0.45 * hard + wobble), touch, pan }
      if (s.on === "drum") {
        // Harder is lower: a bigger thing.
        for (const _ of n.pitches) out.push({ ...base, freq: null })
        continue
      }
      const rungs = ladder(f, s.on)
      for (const [k, x] of n.pitches.entries()) {
        const freq = hertz(f, rung(rungs, Math.round(degree) + x.n, f.scale.period) + ((s.octave ?? 0) + x.up) * f.scale.period)
        out.push({ ...base, freq, ...(n.slide && k === 0 && before !== undefined ? { from: before } : {}) })
        if (k === 0) before = freq
      }
    }
    if (s.body) out.push({ kind: "sound", time: start, seconds: 0.2, voice: s.body.voice, layer: `sound:${name}`, freq: null, gain: db(s.body.level) * (0.4 + 0.6 * hard), touch: 0.3 + 0.7 * hard, pan })
    if (s.duck) out.push({ kind: "duck", time: start, to: db(-Math.abs(s.duck)), seconds: 0.25 })
    return out
  }
}
