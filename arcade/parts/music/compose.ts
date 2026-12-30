// The composer: from a score's layers, the notes of the next bar. No sound,
// no clock: a bar in, notes in steps out, all chance from the seed, so a
// score can be written, tested and measured without hearing it.

import { type Rng, stream } from "../rng/index.ts"
import { centsOf, type Field, ladder, nearestTone } from "./harmony.ts"
import { type Move, type Phrase, type PhraseNote, phrase, plan } from "./notation.ts"
import { type ChordLayer, type DoubleLayer, type DropLayer, type FigureLayer, type Gate, type GrooveLayer, type Layer, type LineLayer, PHRASE, type ScoreSpec, words } from "./score.ts"

export type Levels = { readonly intensity: number; readonly danger: number; readonly progress: number }

export type Bar = {
  readonly state: string
  readonly section: string
  /** Bars since the state was first entered, all visits counted: arcs and figures go on from where they were. */
  readonly count: number
  /** Whether the state was entered at this bar. */
  readonly fresh: boolean
  /** Bars left in this section, this one counted. */
  readonly left: number
  /** Steps in this bar. */
  readonly steps: number
  readonly levels: Levels
  /** What the game has chosen, as layers name it: "ground:gnawa". */
  readonly chosen: ReadonlySet<string>
  /** The harmony this many steps from the start of the bar; past its end is the bars to come. */
  readonly ahead: (steps: number) => Field
}

/** A note, in steps from the start of the bar. */
export type Written = {
  readonly at: number
  readonly len: number
  /** Cents above the tonic, or `null` for a drum at its own pitch. */
  readonly cents: number | null
  readonly field: Field
  readonly voice: string
  readonly layer: string
  readonly gain: number
  /** 0 to 1: how hard. Harder is brighter. */
  readonly touch: number
  /** Slid into from this many cents above the tonic. */
  readonly from?: number
  /** Milliseconds off the grid. */
  readonly late: number
  /** What it is, when it is not simply a note: a roll into the next section. */
  readonly fill?: boolean
}

export const db = (x: number): number => 10 ** (x / 20)
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const mod = (n: number, m: number) => ((n % m) + m) % m

type Tune = { readonly notes: readonly { at: number; len: number; note: PhraseNote; n: readonly { of: "scale" | "chord"; n: number; up: number }[]; end: boolean }[]; readonly length: number }

/** A motif after its move. */
export function moved(p: Phrase, m: Move): Tune {
  let length = p.length
  let notes = p.notes.map((note) => ({ at: note.at, len: note.len, note, n: note.pitches.map((x) => ({ of: x.of, n: x.n, up: x.up })), end: false }))
  if (m.head) {
    length = p.length / 2
    notes = notes.filter((n) => n.at < length).map((n) => ({ ...n, len: Math.min(n.len, length - n.at) }))
  }
  if (m.back) notes = notes.map((n) => ({ ...n, at: length - n.at - n.len })).reverse()
  if (m.invert) {
    const axis = notes.flatMap((n) => n.n).find((x) => x.of === "scale")?.n ?? 0
    notes = notes.map((n) => ({ ...n, n: n.n.map((x) => (x.of === "scale" ? { ...x, n: 2 * axis - x.n } : x)) }))
  }
  if (m.up !== 0) notes = notes.map((n) => ({ ...n, n: n.n.map((x) => ({ ...x, n: x.n + m.up })) }))
  if (m.stretch !== 1) {
    length *= m.stretch
    notes = notes.map((n) => ({ ...n, at: n.at * m.stretch, len: n.len * m.stretch }))
  }
  if (m.answer) notes = notes.map((n, i) => (i === notes.length - 1 ? { ...n, end: true } : n))
  return { notes, length }
}

/** One layer's memory. */
type Memory = {
  readonly rng: Rng
  /** Where the plan is. */
  at: number
  /** Bars until the tune's next phrase, and the notes already written for bars to come. */
  wait: number
  coming: Written[]
  /** Which of a figure's phrases, and when it was last chosen. */
  variant: number
  drift: number
  /** The last two bars as text, so that a third the same is caught. */
  heard: [string, string]
  chord: number[]
  lastDrop: number
  open: boolean
}

export class Composer {
  private readonly score: ScoreSpec
  private readonly memory = new Map<string, Memory>()
  private readonly seed: number
  constructor(score: ScoreSpec, seed: number) {
    this.score = score
    this.seed = seed
  }

  private recall(layer: string): Memory {
    let m = this.memory.get(layer)
    if (!m) {
      m = { rng: stream(this.seed, `${this.score.id}:${layer}`), at: 0, wait: 0, coming: [], variant: 0, drift: 0, heard: ["", ""], chord: [], lastDrop: Number.NEGATIVE_INFINITY, open: false }
      this.memory.set(layer, m)
    }
    return m
  }

  /** Which layers belong to a state. */
  static in(layer: Layer, state: string): boolean {
    return words(layer.in).includes(state)
  }

  /** This bar's notes by layer, for the layers that double another. */
  private readonly written = new Map<string, Written[]>()

  bar(bar: Bar): Written[] {
    const out: Written[] = []
    this.written.clear()
    for (const [name, layer] of Object.entries<Layer>(this.score.layers)) {
      const m = this.recall(name)
      if (bar.fresh) {
        m.coming = []
        m.wait = 0
      }
      const here = Composer.in(layer, bar.state) && (layer.sections === undefined || words(layer.sections).includes(bar.section))
      const open = here && (layer.only === undefined || bar.chosen.has(layer.only)) && this.gate(layer, bar.levels, m.open)
      m.open = open
      const arc = layer.arc === undefined ? 7 : arcAt(layer.arc, Math.floor(bar.count / PHRASE))
      if (!open || arc === 0) {
        m.coming = []
        m.wait = 0
        continue
      }
      // An arc is loudness and touch, 7 the layer's own level: 9 is 2 dB over it, 1 is 6 under. The whole band leans with the play as well: 2 dB down when little goes on, 1.5 up at the full.
      const gain = db(layer.level + (arc - 7) + 3.5 * (bar.levels.intensity - 0.57))
      let notes = this.write(name, layer, m, bar)
      if (!(layer.part === "figure" && layer.steady) && layer.part !== "chords" && layer.part !== "double") notes = this.never(notes, m)
      this.written.set(name, notes)
      m.drift = m.drift * 0.72 + m.rng.normal() * this.score.feel.human * 0.5
      const heat = 0.12 * (bar.levels.intensity - 0.5)
      for (const n of notes) {
        m.drift = m.drift * 0.9 + m.rng.normal() * this.score.feel.human * 0.3
        out.push({ ...n, gain: n.gain * gain, touch: clamp(n.touch + heat + (arc - 7) * 0.02), late: n.late + m.drift + (layer.push ?? 0) })
      }
    }
    return out.sort((a, b) => a.at - b.at)
  }

  /** Open or shut, with a little stickiness so a level on the edge does not flicker. */
  private gate(layer: Layer, levels: Levels, was: boolean): boolean {
    const slack = was ? 0.06 : 0
    const over = (g: Gate | undefined) => !g || (levels.intensity >= (g.intensity ?? 0) - slack && levels.danger >= (g.danger ?? 0) - slack && levels.progress >= (g.progress ?? 0) - slack)
    const under = (g: Gate | undefined) => !g || (levels.intensity <= (g.intensity ?? 1) + slack && levels.danger <= (g.danger ?? 1) + slack && levels.progress <= (g.progress ?? 1) + slack)
    return over(layer.over) && under(layer.under)
  }

  /** How strong a place in the bar is, 0 to 1: the first beat, a beat, half a beat, the rest. */
  weight(at: number): number {
    const place = mod(at, this.score.meter.steps)
    if (place < 0.01) return 1
    let from = 0
    for (const g of this.score.meter.groups) {
      if (Math.abs(place - from) < 0.01) return 0.86
      if (g % 2 === 0 && Math.abs(place - from - g / 2) < 0.01) return 0.74
      from += g
    }
    return 0.66
  }
  /** Swing, in steps: the second of each pair comes late. */
  private swung(at: number): number {
    const { swing = 0.5, swingUnit = 1 } = this.score.feel
    if (swing === 0.5) return at
    const pair = mod(at, 2 * swingUnit)
    return Math.abs(pair - swingUnit) < 0.01 ? at + (swing - 0.5) * 2 * swingUnit : at
  }

  private write(name: string, layer: Layer, m: Memory, bar: Bar): Written[] {
    switch (layer.part) {
      case "line":
        return this.line(name, layer, m, bar)
      case "figure":
        return this.figure(name, layer, m, bar)
      case "chords":
        return this.chords(name, layer, m, bar)
      case "groove":
        return this.groove(name, layer, m, bar)
      case "drops":
        return this.drops(name, layer, m, bar)
      case "double":
        return this.double(name, layer, m, bar)
    }
  }

  // ─── A tune ────────────────────────────────────────────────────────────────

  private line(name: string, layer: LineLayer<string>, m: Memory, bar: Bar): Written[] {
    if (m.wait <= 0) {
      const items = plan(layer.plan)
      const item = items[m.at % items.length] as (typeof items)[number]
      const pass = Math.floor(m.at / items.length)
      m.at++
      if ("rest" in item) m.wait = item.rest
      else {
        const move = item.choices[m.rng.int(item.choices.length)] as Move
        const tune = moved(phrase(this.score.motifs[move.motif] as string), move)
        m.wait = Math.max(1, Math.ceil(tune.length / bar.steps - 1e-6))
        m.coming = this.sing(name, layer, m, bar, tune, move.ornament || (pass > 0 && m.rng.chance(0.3)))
      }
    }
    m.wait--
    const now = m.coming.filter((n) => n.at < bar.steps - 1e-6)
    m.coming = m.coming.filter((n) => n.at >= bar.steps - 1e-6).map((n) => ({ ...n, at: n.at - bar.steps }))
    return now
  }

  /** A phrase as it is played: led to the harmony, shaped, breathed. */
  private sing(name: string, layer: LineLayer<string>, m: Memory, bar: Bar, tune: Tune, ornament: boolean): Written[] {
    const out: Written[] = []
    let before: number | undefined
    // The phrase rises to its highest note and lets go after it.
    const height = tune.notes.map((n) => n.n[0]?.n ?? 0)
    const top = height.indexOf(Math.max(...height))
    const beat = this.score.meter.groups[0] as number
    for (const [i, t] of tune.notes.entries()) {
      if (t.note.weight < 0 && !m.rng.chance(0.25 + 0.7 * bar.levels.intensity)) continue
      const f = bar.ahead(t.at)
      const strong = this.weight(t.at) >= 0.86 && t.len >= beat / 2
      const shape = top <= 0 ? 1 - i / (tune.notes.length * 3) : i <= top ? 0.82 + (0.18 * i) / top : 1 - (0.22 * (i - top)) / Math.max(1, tune.notes.length - top)
      const touch = clamp((0.45 + 0.4 * this.weight(t.at)) * shape + t.note.weight * 0.14 + (m.rng.next() - 0.5) * 0.08)
      for (const [k, p] of t.n.entries()) {
        let cents = centsOf(f, p)
        const last = t.end && k === t.n.length - 1
        if (last) cents = nearestTone(f, cents, [rootOf(f)])
        else if (p.of === "scale" && layer.fit !== "free" && strong) {
          // A sixth or a ninth over the chord is color, and stays; only a note that grates gives way, by a step at most: further would be another tune.
          const tone = nearestTone(f, cents)
          if (grates(f, cents) && Math.abs(tone - cents) < 270) cents = tone
        }
        const up = (layer.octave ?? 0) * f.scale.period
        const base = { field: f, voice: layer.voice, layer: name, late: 0 }
        const len = t.len * (last ? 1.4 : 0.98)
        const at = this.swung(t.at)
        const gain = touch ** 1.2
        if (k === 0 && t.note.grace) out.push({ ...base, at: Math.max(0, at - 0.45), len: 0.45, cents: above(f, cents) + up, gain: gain * 0.5, touch: touch * 0.7 })
        // An ornament: a turn over the second half of a long note, by steps of the scale.
        if (ornament && k === 0 && t.len >= beat && !last && m.rng.chance(0.55)) {
          const cut = t.len / 2
          const piece = Math.max(0.5, cut / 3)
          out.push({ ...base, at, len: cut, cents: cents + up, gain, touch, ...(t.note.slide && before !== undefined ? { from: before } : {}) })
          for (const [j, c] of [above(f, cents), cents, below(f, cents)].entries()) out.push({ ...base, at: at + cut + j * piece, len: piece, cents: c + up, gain: gain * 0.72, touch: touch * 0.8 })
        } else out.push({ ...base, at, len, cents: cents + up, gain: k === 0 ? gain : gain * 0.8, touch, ...(t.note.slide && before !== undefined && k === 0 ? { from: before } : {}) })
        if (k === 0) before = cents + up
      }
    }
    return out
  }

  private double(name: string, layer: DoubleLayer<string>, m: Memory, bar: Bar): Written[] {
    const { after = 0, octave = 0 } = layer
    const mine = (this.written.get(layer.of) ?? []).flatMap((n): Written[] => {
      const up = octave * n.field.scale.period
      const { from: _, ...rest } = n
      const one: Written = { ...rest, at: n.at + after, cents: n.cents === null ? null : n.cents + up, voice: layer.voice, layer: name }
      if (!layer.twice) return [one]
      const half = n.len / 2
      return [{ ...one, len: half }, { ...one, at: one.at + half, len: half, gain: one.gain * 0.75, touch: one.touch * 0.9 }]
    })
    const all = [...m.coming, ...mine]
    m.coming = all.filter((n) => n.at >= bar.steps - 1e-6).map((n) => ({ ...n, at: n.at - bar.steps }))
    // What comes late is led to the chord it lands on.
    return all.filter((n) => n.at < bar.steps - 1e-6).map((n) => (after > 0 && n.cents !== null && bar.ahead(n.at) !== n.field ? led(n, bar.ahead(n.at)) : n))
  }

  // ─── A pattern ─────────────────────────────────────────────────────────────

  private figure(name: string, layer: FigureLayer<string>, m: Memory, bar: Bar): Written[] {
    const list = typeof layer.phrase === "string" ? [layer.phrase] : layer.phrase
    const out: Written[] = []
    const vary = !layer.steady && m.rng.chance(layer.vary) ? m.rng.int(4) : -1
    let cursor = 0
    let guard = 0
    while (cursor < bar.steps - 1e-6 && guard++ < 64) {
      const p = phrase(list[m.variant % list.length] as string)
      const into = mod(bar.count * bar.steps + cursor, p.length)
      const until = Math.min(bar.steps, cursor + p.length - into)
      for (const [i, note] of p.notes.entries()) {
        const at = cursor + note.at - into
        if (at < cursor - 1e-6 || at >= until - 1e-6) continue
        if (note.weight < 0 && !m.rng.chance(0.15 + 0.85 * bar.levels.intensity)) continue
        const w = this.weight(at)
        if (vary === 0 && w < 0.8 && note.weight <= 0 && m.rng.chance(0.4)) continue
        const f = bar.ahead(at)
        const touch = clamp(0.42 + 0.4 * w + note.weight * 0.14 + (m.rng.next() - 0.5) * 0.1)
        for (const [k, pitch] of note.pitches.entries()) {
          let moved = pitch
          // Small changes a player makes without thinking: another tone of the chord, an octave.
          if (vary === 1 && w < 0.8 && pitch.of === "chord" && m.rng.chance(0.35)) moved = { ...pitch, n: pitch.n + (m.rng.chance(0.5) ? 1 : -1) }
          if (vary === 2 && i === p.notes.length - 1 && !layer.bass) moved = { ...pitch, up: pitch.up + 1 }
          const cents = layer.bass && moved.of === "chord" && mod(moved.n, f.tones.length) === 0 ? f.bass + (Math.floor(moved.n / f.tones.length) + moved.up) * f.scale.period : centsOf(f, moved)
          const n: Written = { at: this.swung(at), len: note.len * 0.98, cents: cents + (layer.octave ?? 0) * f.scale.period, field: f, voice: layer.voice, layer: name, gain: touch ** 1.2 * (k === 0 ? 1 : 0.85), touch, late: 0 }
          out.push(n)
          if (vary === 3 && k === 0 && note.len >= 2 && w < 0.9 && m.rng.chance(0.3)) out.push({ ...n, at: at + note.len / 2, len: note.len / 2, gain: n.gain * 0.5, touch: touch * 0.7 })
        }
      }
      cursor = until
      if (list.length > 1 && cursor < bar.steps - 1e-6 + 1e-3 && mod(bar.count * bar.steps + cursor, p.length) < 1e-6) m.variant = (m.variant + 1 + m.rng.int(list.length - 1)) % list.length
    }
    return out
  }

  // ─── Chords ────────────────────────────────────────────────────────────────

  private chords(name: string, layer: ChordLayer<string>, m: Memory, bar: Bar): Written[] {
    const out: Written[] = []
    const hits: { at: number; len: number; weight: number }[] = []
    if (layer.rhythm === undefined) {
      // Held through each chord, struck again when it changes.
      let from = 0
      let f = bar.ahead(0)
      for (let s = 1; s <= bar.steps; s++) {
        const g = s === bar.steps ? null : bar.ahead(s)
        if (g === f) continue
        hits.push({ at: from, len: s - from, weight: 0 })
        from = s
        if (g) f = g
      }
    } else {
      const p = phrase(layer.rhythm)
      const start = bar.count * bar.steps
      for (let base = -mod(start, p.length); base < bar.steps; base += p.length)
        for (const n of p.notes) if (base + n.at >= -1e-6 && base + n.at < bar.steps - 1e-6 && (n.weight >= 0 || m.rng.chance(bar.levels.intensity))) hits.push({ at: base + n.at, len: n.len, weight: n.weight })
    }
    for (const h of hits) {
      const f = bar.ahead(h.at)
      m.chord = voiced(f, layer.count, layer.between, m.chord)
      const touch = clamp(0.5 + 0.2 * this.weight(h.at) + h.weight * 0.14 + (m.rng.next() - 0.5) * 0.06)
      for (const [i, cents] of m.chord.entries())
        out.push({ at: this.swung(h.at), len: h.len, cents, field: f, voice: layer.voice, layer: name, gain: touch / Math.sqrt(layer.count), touch, late: i * (layer.strum ?? 0) })
    }
    return out
  }

  // ─── Drums ─────────────────────────────────────────────────────────────────

  private groove(name: string, layer: GrooveLayer<string>, m: Memory, bar: Bar): Written[] {
    const { groove } = layer
    const cells = groove.beats * groove.div
    const out: Written[] = []
    const { intensity } = bar.levels
    const roll = layer.fills && bar.left === 1 && m.rng.chance(0.35 + 0.6 * intensity)
    const last = bar.steps - (this.score.meter.groups.at(-1) as number)
    for (const [role, k] of Object.entries(layer.kit)) {
      const lane = groove.lanes.find((l) => l.role === role)
      if (!lane || intensity < (k.from ?? 0)) continue
      for (let at = 0; at < bar.steps; at++) {
        const hard = (lane.hits[mod(bar.count * bar.steps + at, cells)] as number) / 100
        const f = bar.ahead(at)
        const cents = k.step === undefined ? null : centsOf(f, { of: "scale", n: k.step, up: 0 })
        const base = { len: 1, cents, field: f, voice: k.voice, layer: name, late: 0 }
        if (hard > 0) {
          // What is not the key may be left out now and then, the lighter the likelier.
          if (!lane.key && !m.rng.chance(0.7 + 0.3 * intensity + (hard - 0.6) * 0.3)) continue
          if (roll && at >= last && !lane.key) continue
          const touch = clamp(hard * (0.82 + 0.18 * this.weight(at)) + (m.rng.next() - 0.5) * 0.1)
          out.push({ ...base, at: this.swung(at), gain: db(k.level ?? 0) * touch ** 1.3, touch })
        } else if (!lane.key && !roll && this.weight(at) < 0.8 && m.rng.chance(0.05 + 0.1 * intensity)) {
          // A ghost: a hand that keeps moving.
          out.push({ ...base, at: this.swung(at), gain: db((k.level ?? 0) - 11), touch: 0.25 })
        }
      }
    }
    if (roll) {
      const drums = Object.entries(layer.kit).filter(([role, k]) => intensity >= (k.from ?? 0) && !groove.lanes.find((l) => l.role === role)?.key)
      const steps = bar.steps - last
      if (drums.length > 0)
        for (let i = 0; i < steps; i++) {
          const [, k] = drums[Math.floor((i / steps) * drums.length)] as (typeof drums)[number]
          const touch = 0.4 + (0.5 * (i + 1)) / steps
          const f = bar.ahead(last + i)
          out.push({ at: last + i, len: 1, cents: k.step === undefined ? null : centsOf(f, { of: "scale", n: k.step, up: 0 }), field: f, voice: k.voice, layer: name, gain: db(k.level ?? 0) * touch ** 1.3, touch, late: 0, fill: true })
        }
    }
    return out
  }

  // ─── By chance ─────────────────────────────────────────────────────────────

  private drops(name: string, layer: DropLayer<string>, m: Memory, bar: Bar): Written[] {
    const out: Written[] = []
    const list = phrase(layer.notes).notes
    const now = bar.count * bar.steps
    for (let at = mod(-now, layer.grid); at < bar.steps; at += layer.grid) {
      // Never closer than a third of the average, so chance does not clot.
      if (now + at - m.lastDrop < layer.every / 3 || !m.rng.chance((layer.grid / layer.every) * 1.4)) continue
      m.lastDrop = now + at
      const note = list[m.rng.int(list.length)] as PhraseNote
      const f = bar.ahead(at)
      const touch = m.rng.range(0.35, 0.75)
      for (const p of note.pitches) out.push({ at, len: note.len, cents: centsOf(f, p) + (layer.octave ?? 0) * f.scale.period, field: f, voice: layer.voice, layer: name, gain: touch, touch, late: m.rng.range(0, 14) })
    }
    return out
  }

  // ─── Never three times the same ────────────────────────────────────────────

  private never(notes: Written[], m: Memory): Written[] {
    const text = print(notes)
    let out = notes
    if (text !== "" && text === m.heard[0] && text === m.heard[1] && notes.length > 1) {
      const weak = notes.map((n, i) => [this.weight(n.at), i] as const).sort((a, b) => a[0] - b[0])
      const i = (weak[m.rng.int(Math.min(3, weak.length))] as readonly [number, number])[1]
      const n = notes[i] as Written
      if (notes.length > 3 && m.rng.chance(0.5)) out = notes.filter((_, j) => j !== i)
      else out = [...notes, { ...n, at: n.at + Math.max(0.5, Math.min(1, n.len / 2)), len: n.len / 2, gain: n.gain * 0.45, touch: n.touch * 0.6 }]
    }
    m.heard = [m.heard[1], print(out)]
    return out
  }
}

/** A bar as text: what is played and when, not how hard. */
export const print = (notes: readonly Written[]): string => notes.map((n) => `${n.at.toFixed(2)}/${n.cents === null ? n.voice : n.cents.toFixed(1)}`).join(" ")

/** The digit of an arc, 0 for silence. */
export function arcAt(arc: string, i: number): number {
  const c = arc[i % arc.length] as string
  return c === "." ? 0 : Number(c)
}

/** A field lists its tones from the root up. */
const rootOf = (f: Field) => f.tones[0] as { cents: number; step: number }
function next(f: Field, cents: number, up: boolean): number {
  let best = up ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY
  const steps = f.scale.cents.length
  const around = Math.floor(cents / f.scale.period) * steps
  for (let n = around - 2; n < around + steps + 3; n++) {
    const c = centsOf(f, { of: "scale", n, up: 0 })
    if (up ? c > cents + 30 && c < best : c < cents - 30 && c > best) best = c
  }
  return best
}
/** A note written for one harmony, played in another: the same step of the scale as the new one has it, or its nearest tone if that would grate. */
function led(n: Written, f: Field): Written {
  const cents = nearestTone(f, n.cents as number, ladder(f, "smooth").map((c) => ({ cents: c, step: 0 })))
  const { from: _, ...rest } = n
  return { ...rest, cents, field: f }
}
/** Whether a note rubs against the chord: on none of the smooth rungs. */
const grates = (f: Field, cents: number) => ladder(f, "smooth").every((r) => Math.abs(cents - r - Math.round((cents - r) / f.scale.period) * f.scale.period) > 1)
const above = (f: Field, cents: number) => next(f, cents, true)
const below = (f: Field, cents: number) => next(f, cents, false)

/**
 * A chord spread over `count` voices between two frequencies: of every way to
 * do it, the one whose voices move least from the chord before, that leaves
 * out no tone it has room for, and is not muddy at the bottom.
 */
export function voiced(f: Field, count: number, between: readonly [number, number], before: readonly number[]): number[] {
  const low = 1200 * Math.log2(between[0] / f.tonic)
  const high = 1200 * Math.log2(between[1] / f.tonic)
  const all: { cents: number; tone: number }[] = []
  for (const [tone, t] of f.tones.entries()) for (let c = t.cents + Math.ceil((low - t.cents) / f.scale.period) * f.scale.period; c <= high; c += f.scale.period) all.push({ cents: c, tone })
  all.sort((a, b) => a.cents - b.cents)
  const want = Math.min(count, all.length)
  const middle = (low + high) / 2
  let best: number[] = all.slice(0, want).map((x) => x.cents)
  let least = Number.POSITIVE_INFINITY
  const pick: number[] = []
  const go = (from: number) => {
    if (pick.length === want) {
      const cents = pick.map((i) => (all[i] as { cents: number }).cents)
      const had = new Set(pick.map((i) => (all[i] as { tone: number }).tone))
      let cost = (Math.min(want, f.tones.length) - had.size) * 500
      for (let i = 0; i < want; i++) {
        const c = cents[i] as number
        cost += before.length === want ? Math.abs(c - (before[i] as number)) : Math.abs(c - middle) * 0.4
        // A pull to the middle, so that the voices do not creep away over an hour.
        cost += Math.abs(c - middle) * 0.06
        const gap = i > 0 ? c - (cents[i - 1] as number) : 1200
        const hz = f.tonic * 2 ** (c / 1200)
        if (gap < 180) cost += 160
        if (hz < 260 && gap < 480) cost += 120
      }
      if (cost < least) {
        least = cost
        best = cents
      }
      return
    }
    for (let i = from; i <= all.length - (want - pick.length); i++) {
      pick.push(i)
      go(i + 1)
      pick.pop()
    }
  }
  go(0)
  return best
}
