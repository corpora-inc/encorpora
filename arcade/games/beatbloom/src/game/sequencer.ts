// The child's notes, in the engine's time. This is the engine's own conductor
// with one more player in the band: whenever it hands out a bar, the flowers
// of that bar go with it, on its grid to the sample, in its tuning. Nothing
// here has a clock: a test drives it with numbers.
//
// A flower planted sounds at once (the engine's `sound`), and then each time
// the light passes. What has already been handed out cannot be changed, so a
// flower planted just ahead of the light is handed out then and there; and one
// planted as the light arrives has just been heard, and is not struck twice.

import { db } from "../../../../parts/music/compose.ts"
import { Conductor, type Event, type Note } from "../../../../parts/music/conductor.ts"
import { hertz, ladder, rung } from "../../../../parts/music/harmony.ts"
import type { BedScore } from "../../../../parts/music/scores/beatbloom.ts"
import type { ScoreSpec, Sound } from "../../../../parts/music/score.ts"
import { bedOf, COLS, DRUMS, type Kind, ROWS, rowsIn, stepOf, type Tune } from "../core/bed.ts"
import { friendly, gust, type Petal, windOf } from "../core/winds.ts"

/** What is in the bed, as the band needs it. Read again at every step: a change is heard at the next note. */
export type Growing = { readonly bed: number; readonly tune: Tune; readonly drums: Tune; readonly seed: number; readonly wind: string; /** The tune a guest has brought from its own bed. */ readonly guest?: Tune | null }

export const SEEDS = ["one", "two", "three"] as const
export const BEATS = ["low", "high", "dry"] as const
/** The states in which the bed is heard. On the title, and under a problem, it is not. */
const PLAYS = new Set(["play", "slow", "quick"])
/** Planted so near before the light, the flower's first note is the light's. In seconds: two strokes nearer than this are heard as one, stumbled over. */
export const NEAR = 0.12

/** How loud one flower is, as power, and how much more than that any moment of the bed may be: a full bed is richer, and hardly louder. */
const ROOM = 2
/** Strikes at one moment. Past this nobody hears the wind's as notes, and the engine has only so many voices. */
const MOST = 8

/** Rounds of the light to a verse, when a guest sings: its own is the last. */
export const VERSE = 4
export const guestSings = (g: Growing, turn: number): boolean => Boolean(g.guest) && turn % VERSE === VERSE - 1
/** What the wind blows in a round. It makes way for a guest, and does not begin what it could not finish. */
export function windIn(g: Growing, cols: number, turn: number): readonly Petal[] {
  const w = windOf(g.wind)
  return g.guest && (turn % VERSE) + (turn % w.rounds === 0 ? w.rounds : 1) > VERSE - 1 ? [] : gust(w, g.tune, cols, turn)
}

/** The ways round a tune can be said back. */
const WAYS: readonly ((rows: readonly number[]) => number[])[] = [
  (rows) => [...rows],
  (rows) => [...rows].reverse(),
  (rows) => rows.map((r) => ROWS - 1 - r),
  (rows) => rows.map((r) => ROWS - 1 - r).reverse(),
  (rows) => rows.flatMap((r, i) => (i % 2 ? [r, r] : [r])),
]
/** How each flourish goes: on which voice, when its notes fall, in columns, and the rows it may come home to (5 is the lowest again, over the top). */
const FLOURISH: Readonly<Record<string, { readonly voice: string; readonly level: number; readonly ends: readonly number[]; readonly rhythms: readonly (readonly number[])[] }>> = {
  open: { voice: "glint", level: -12, ends: [5, 7, 8], rhythms: [[0, 1, 2, 3, 4], [0, 0.5, 1, 2, 3], [0, 1.5, 2, 3, 4], [0, 1, 1.5, 2, 4]] },
  dance: { voice: "pipe", level: -13, ends: [4, 5, 3], rhythms: [[0, 1, 2, 3], [0, 0.5, 1, 3], [0, 1.5, 2, 3], [0, 1, 1.5, 2.5]] },
  good: { voice: "glint", level: -12, ends: [5, 7], rhythms: [[0, 1, 2, 3], [0, 0.5, 1.5, 3], [0, 1, 1.5, 3], [0, 1.5, 2, 4]] },
  soft: { voice: "pipe", level: -17, ends: [0, 2], rhythms: [[0, 2], [0, 1, 3], [0, 1.5, 3], [0, 3]] },
}

type Round = { at: number; readonly step: number; end: number; readonly turn: number; readonly heard: boolean }
export type Touched = { readonly what: "plant" | "pull"; readonly kind: Kind; readonly col: number; readonly row: number } | { readonly what: "rake" }

export class Sequencer extends Conductor {
  /** What grows. The game sets it, and changes it in place. */
  growing: Growing | null = null
  /** The child's last tune, and its bed: what a flourish is made of. It stays when the bed is still. */
  motif: { readonly bed: number; readonly tune: Tune } | null = null
  /** Set for one flourish: this tune, just as it is, each note in its column. */
  recital: Tune | null = null
  private flourishes = 0
  private recent: string[] = []
  /** What the hand did, for the next `sound`. */
  touched: Touched | null = null
  private rounds: Round[] = []
  private handed = 0
  private turns = 0
  private now = 0
  /** Notes the hand has just played for the light. */
  private spent: { readonly layer: string; readonly until: number }[] = []

  constructor(score: BedScore, seed: number) {
    super(score as unknown as ScoreSpec, seed)
  }

  override start(at: number, state: string): void {
    super.start(at, state)
    this.rounds = []
    this.spent = []
    this.handed = at
  }

  override advance(until: number): Event[] {
    const out = super.advance(until)
    for (const e of out) {
      if (e.kind !== "bar") continue
      const last = this.rounds.at(-1)
      // A bar cut short, by a change that would not wait, ends where the new one begins.
      if (last) last.end = Math.min(last.end, e.time)
      const heard = PLAYS.has(e.state)
      this.rounds.push({ at: e.time, step: e.step, end: e.time + this.score.meter.steps * e.step, turn: heard ? this.turns++ : 0, heard })
      if (this.rounds.length > 4) this.rounds.shift()
    }
    const mine = this.between(this.handed, until)
    this.handed = Math.max(this.handed, until)
    this.spent = this.spent.filter((s) => s.until >= this.handed)
    return [...out, ...mine].sort((a, b) => a.time - b.time)
  }

  override resync(now: number): void {
    const late = now - this.handed
    super.resync(now)
    if (late <= 0) return
    for (const r of this.rounds) {
      r.at += late
      r.end += late
    }
    this.handed = now
  }

  override where(now: number): ReturnType<Conductor["where"]> {
    this.now = now
    return super.where(now)
  }
  /** Where the light is, at the moment `where` was last asked: columns into the round, and which round it is. */
  light(): { readonly col: number; readonly turn: number; readonly step: number } | null {
    const r = this.rounds.findLast((x) => x.at <= this.now + 1e-6)
    return r ? { col: Math.max(0, Math.min(this.score.meter.steps - 1e-6, (this.now - r.at) / r.step)), turn: r.turn, step: r.step } : null
  }

  /** What the flowers and the wind play in a stretch of time. */
  private between(from: number, to: number): Note[] {
    const g = this.growing
    if (!g) return []
    const cols = this.score.meter.steps
    const out: Note[] = []
    for (const r of this.rounds) {
      if (!r.heard || r.end <= from || r.at >= to) continue
      const inside = (time: number) => time >= from && time < to && time < r.end - 1e-9
      const w = windOf(g.wind)
      const petals = windIn(g, cols, r.turn)
      const guest = guestSings(g, r.turn)
      const softer = guest ? -7 : w.manner === "answer" && petals.length > 0 ? -5 : 0
      for (let col = 0; col < cols; col++) {
        const time = r.at + col * r.step
        if (!inside(time)) continue
        for (const row of rowsIn(g.tune[col] ?? 0)) out.push(this.flower("tune", col, row, time, r.step, softer))
        for (const row of rowsIn(g.drums[col] ?? 0)) out.push(this.flower("drums", col, row, time, r.step, 0))
      }
      const over = guest ? (g.guest as Tune).slice(0, cols).flatMap((bits, at) => rowsIn(bits).map((row) => ({ at, row }))) : petals
      const name = SEEDS[(g.seed + (guest ? 2 : 1)) % SEEDS.length] as string
      const long = this.score.scale.cents.length
      for (const p of [...over].sort((x, y) => x.at - y.at || y.row - x.row)) {
        const time = r.at + p.at * r.step
        if (!inside(time)) continue
        const struck = out.filter((n) => Math.abs(n.time - time) < 1e-6)
        if (struck.length > 0 && struck.length >= MOST) continue
        const n = this.note(name, guest ? "guest" : "wind", stepOf(g.bed, p.row, long) + (guest ? 0 : w.octave * long), time, r.step * (guest ? 1 : w.rounds), guest ? -1 : -3, guest ? 0.62 : 0.5, guest ? -0.25 : 0.25)
        const { tonic } = this.score
        const cents = (hz: number) => 1200 * Math.log2(hz / tonic)
        const at = cents(n.freq as number)
        const to = friendly(at, struck.flatMap((x) => (x.freq === null ? [] : [cents(x.freq)])))
        out.push(to === at ? n : { ...n, freq: tonic * 2 ** (to / 1200) })
      }
    }
    return this.balanced(out).filter((n) => !this.spent.some((s) => s.layer === n.layer && n.time <= s.until))
  }
  /** Each moment brought down, all of it alike, to what there is room for. */
  private balanced(notes: readonly Note[]): Note[] {
    const flower = this.score.sounds["one"] as Sound
    const room = ROOM * (db(flower.level) * (0.45 + 0.5 * 0.7)) ** 2
    const power = new Map<string, number>()
    const when = (n: Note) => n.time.toFixed(6)
    for (const n of notes) power.set(when(n), (power.get(when(n)) ?? 0) + n.gain ** 2)
    return notes.map((n) => ({ ...n, gain: n.gain * Math.min(1, Math.sqrt(room / (power.get(when(n)) as number))) }))
  }

  private flower(kind: Kind, col: number, row: number, time: number, step: number, more: number): Note {
    const g = this.growing as Growing
    const voice = kind === "tune" ? SEEDS[g.seed] : BEATS[row]
    // The first of the round, then the beats, then what is between them.
    const touch = col === 0 ? 0.78 : bedOf(g.bed).beats.includes(col) ? 0.7 : 0.58
    return this.note(voice as string, `${kind}:${col}:${row}`, kind === "tune" ? stepOf(g.bed, row, this.score.scale.cents.length) : row, time, step, more, touch, kind === "tune" ? (row / (ROWS - 1) - 0.5) * 0.3 : 0)
  }
  /** By the same ladder and level as the hand's own sound, so that a flower is the same note whoever plays it. */
  private note(name: string, layer: string, degree: number, time: number, step: number, more: number, touch: number, pan: number): Note {
    const s = this.score.sounds[name] as Sound
    let freq: number | null = null
    if (s.on !== "drum") {
      const f = this.at(time)
      freq = hertz(f, rung(ladder(f, s.on), degree, f.scale.period) + (s.octave ?? 0) * f.scale.period)
    }
    return { kind: "music", time, seconds: step * 1.6, voice: s.voice, layer, freq, gain: db(s.level + more) * (0.45 + 0.5 * touch), touch, pan }
  }

  /**
   * A flourish is the child's own tune, said back: from another of its notes,
   * another way round and in another rhythm each time. The score's own phrase
   * is for a bed with no tune in it yet.
   */
  override cue(name: string, now: number): Event[] {
    const own = super.cue(name, now)
    const { motif } = this
    const how = FLOURISH[name]
    if (!motif || !how) return own
    if (this.recital) {
      const tune = this.recital
      this.recital = null
      return this.said(name, how, own, tune.flatMap((bits, at) => rowsIn(bits).map((row) => ({ at, row }))))
    }
    const { cols } = bedOf(motif.bed)
    const sung = motif.tune.slice(0, cols).flatMap((bits) => rowsIn(bits).slice(-1))
    if (sung.length < 3) return own
    let said: { readonly row: number; readonly at: number }[] = []
    // Not one of the last twenty again, while the tune has another way to be said.
    for (let tries = 0; tries < 60; tries++) {
      const n = this.flourishes++
      const rows = (WAYS[n % WAYS.length] as (rows: readonly number[]) => number[])(sung)
      const beat = how.rhythms[Math.floor(n / WAYS.length) % how.rhythms.length] as readonly number[]
      said = beat.map((at, i) => ({ at, row: i === beat.length - 1 ? (how.ends[n % how.ends.length] as number) : (rows[(n + i) % rows.length] as number) }))
      if (!this.recent.includes(JSON.stringify(said))) break
    }
    this.recent = [...this.recent.slice(-19), JSON.stringify(said)]
    return this.said(name, how, own, said)
  }
  /** Notes in the bed's own tuning, from where the score's phrase would have begun, on the voice of that flourish. */
  private said(name: string, how: (typeof FLOURISH)[string], own: readonly Event[], notes: readonly { readonly row: number; readonly at: number }[]): Event[] {
    const start = Math.min(...own.flatMap((e) => ("voice" in e ? [e.time] : [])), Number.POSITIVE_INFINITY)
    const bed = this.motif?.bed ?? 0
    if (!Number.isFinite(start)) return [...own]
    const step = this.light()?.step ?? 60 / (this.score.bpm * (this.score.meter.groups[0] as number))
    const long = this.score.scale.cents.length
    const out: Event[] = own.filter((e) => e.kind === "duck")
    for (const [i, { at, row }] of notes.entries()) {
      const last = i === notes.length - 1
      const x = this.note("one", `cue:${name}`, stepOf(bed, row, long), start + at * step, last ? step * 3 : step, 0, 0.6 + 0.3 * (i / notes.length), 0)
      out.push({ ...x, kind: "cue", voice: how.voice, gain: db(how.level) * x.touch })
    }
    return out.sort((a, b) => a.time - b.time)
  }

  override sound(name: string, now: number, how: { degree?: number; weight?: number; pan?: number } = {}): Event[] {
    const out = super.sound(name, now, how)
    const t = this.touched
    this.touched = null
    if (!t) return out
    // Raked: the whole bed is still at once, and not when what was written ahead runs out.
    if (t.what === "rake") {
      const squares = Array.from({ length: COLS }, (_, c) => [...Array.from({ length: ROWS }, (_x, r) => `tune:${c}:${r}`), ...Array.from({ length: DRUMS }, (_x, r) => `drums:${c}:${r}`)]).flat()
      return [...out, ...[...squares, ...squares.map((l) => `hand:${l}`), "wind", "guest"].map((l) => ({ kind: "release" as const, time: now, layer: l, seconds: 0.15 }))]
    }
    const layer = `${t.kind}:${t.col}:${t.row}`
    // Pulled: what was to come of it does not come, and what the light last struck of it is hushed.
    if (t.what === "pull") return [...out, ...[layer, `hand:${layer}`].map((l) => ({ kind: "release" as const, time: now, layer: l, seconds: 0.1 }))]
    this.spent.push({ layer, until: now + NEAR })
    // The hand's own note is a note of the bed's too: pulled while it rings, it is hushed.
    for (const [i, e] of out.entries()) if ("voice" in e) out[i] = { ...e, kind: "music", layer: `hand:${layer}` }
    return [...out, ...this.between(now, this.handed).filter((n) => n.layer === layer)]
  }
}
