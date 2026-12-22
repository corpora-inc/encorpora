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
import { bedOf, type Kind, ROWS, rowsIn, type Tune } from "../core/bed.ts"
import { gust, windOf } from "../core/winds.ts"

/** What is in the bed, as the band needs it. Read again at every step: a change is heard at the next note. */
export type Growing = { readonly bed: number; readonly tune: Tune; readonly drums: Tune; readonly seed: number; readonly wind: string }

export const SEEDS = ["one", "two", "three"] as const
export const BEATS = ["low", "high", "dry"] as const
/** The states in which the bed is heard. On the title, and under a problem, it is not. */
const PLAYS = new Set(["play", "slow", "quick"])
/** Planted so near before the light, the flower's first note is the light's. In seconds: two strokes nearer than this are heard as one, stumbled over. */
export const NEAR = 0.12

/** Notes struck together are each a little softer, in dB: a bed planted full is richer, not louder. */
const together = (n: number): number => -10 * Math.log10(Math.max(1, n))

type Round = { at: number; readonly step: number; end: number; readonly turn: number; readonly heard: boolean }
export type Touched = { readonly what: "plant" | "pull"; readonly kind: Kind; readonly col: number; readonly row: number }

export class Sequencer extends Conductor {
  /** What grows. The game sets it, and changes it in place. */
  growing: Growing | null = null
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
      const answer = w.manner === "answer" && r.turn % 2 === 1
      for (let col = 0; col < cols; col++) {
        const time = r.at + col * r.step
        if (!inside(time)) continue
        const rows = rowsIn(g.tune[col] ?? 0)
        for (const row of rows) out.push(this.flower("tune", col, row, time, r.step, (answer ? -5 : 0) + together(rows.length)))
        for (const row of rowsIn(g.drums[col] ?? 0)) out.push(this.flower("drums", col, row, time, r.step, 0))
      }
      const other = SEEDS[(g.seed + 1) % SEEDS.length] as string
      const petals = gust(w, g.tune, cols, r.turn)
      for (const p of petals) {
        const time = r.at + p.at * r.step
        if (inside(time)) out.push(this.note(other, "wind", p.row + w.octave * this.score.scale.cents.length, time, r.step * w.rounds, -3 + together(petals.filter((q) => q.at === p.at).length), 0.5, 0.25))
      }
    }
    return out.filter((n) => !this.spent.some((s) => s.layer === n.layer && n.time <= s.until))
  }

  private flower(kind: Kind, col: number, row: number, time: number, step: number, more: number): Note {
    const g = this.growing as Growing
    const voice = kind === "tune" ? SEEDS[g.seed] : BEATS[row]
    // The first of the round, then the beats, then what is between them.
    const touch = col === 0 ? 0.78 : bedOf(g.bed).beats.includes(col) ? 0.7 : 0.58
    return this.note(voice as string, `${kind}:${col}:${row}`, row, time, step, more, touch, kind === "tune" ? (row / (ROWS - 1) - 0.5) * 0.3 : 0)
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

  override sound(name: string, now: number, how: { degree?: number; weight?: number; pan?: number } = {}): Event[] {
    const out = super.sound(name, now, how)
    const t = this.touched
    this.touched = null
    if (!t) return out
    const layer = `${t.kind}:${t.col}:${t.row}`
    // Pulled: what was to come of it does not come, and what rings of it is hushed.
    if (t.what === "pull") return [...out, { kind: "release", time: now, layer, seconds: 0.1 }]
    this.spent.push({ layer, until: now + NEAR })
    return [...out, ...this.between(now, this.handed).filter((n) => n.layer === layer)]
  }
}
