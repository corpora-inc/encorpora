// What the game sounds like: one of five beds (parts/music/scores/beatbloom.ts)
// and the child's own flowers in it. The band is the engine's `Music`, with a
// conductor that knows the flowers (./sequencer.ts).

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { ALL, type BedScore } from "../../../../parts/music/scores/beatbloom.ts"
import { type Kind, type Pot, stepOf, type Tune } from "../core/bed.ts"
import { BEATS, type Growing, SEEDS, Sequencer } from "./sequencer.ts"

type Names<T> = keyof T & string
type Band = Music<Names<BedScore["states"]>, Names<BedScore["cues"]>, Names<BedScore["sounds"]>>
export type State = "title" | "play" | "problem"
const WATERS = ["slow", "play", "quick"] as const
/** What is under the tune, as the score names it. */
const GROUNDS = ["first", "second", "none"] as const

type Made = { readonly band: Band; readonly seq: Sequencer; /** Whether it may be heard. Before that it only makes its instruments. */ open: boolean }
/** While another band plays, the next one's instruments are made in the gaps: one slice in so many milliseconds. */
const SLICE_MS = 60
/** A flower whose instrument was not made in time is struck as soon as it is, for so long. After that it would answer nothing. */
const LATE_MS = 700

/** A band conducted by ours: the child's flowers go out with its bars. Shut (`open: false`), it makes its instruments and asks for no sound. */
export function bandOf(arcade: Arcade, score: BedScore, seed: number, open = true): Made {
  const seq = new Sequencer(score, seed)
  let last = 0
  const host = {
    get settings() {
      const { settings } = arcade
      if (made.open || !settings.sound) return settings
      const now = performance.now()
      if (now - last >= SLICE_MS) last = now
      // The engine asks more than once in a tick: yes to all of one, and no to the ticks between.
      return now - last < 3 ? settings : { ...settings, sound: false }
    },
    audio: () => (made.open ? arcade.audio() : null),
    on: (...how: Parameters<Arcade["on"]>) => arcade.on(...how),
  } as unknown as Arcade
  const made: Made = { band: Music.of(host, score, { conductor: seq, seed }), seq, open }
  return made
}

export class BedSound {
  private readonly arcade: Arcade
  /** The bed, the one before it, and the one the button goes to next. */
  private readonly made = new Map<number, Made>()
  private next = -1
  private late: { readonly strike: () => void; readonly until: number }[] = []
  private struck = 0
  private bed = -1
  private state: string | null = null
  constructor(arcade: Arcade) {
    this.arcade = arcade
  }

  private get here() {
    return this.made.get(this.bed)
  }
  /** Go to a bed and a state. `water` is how quick it runs in play. */
  to(bed: number, state: State, water = 1): void {
    const want = state === "play" ? (WATERS[water] as string) : state
    if (bed !== this.bed) {
      this.here?.band.stop(0.5)
      const kept = this.made.get(bed) ?? this.make(bed, true)
      kept.open = true
      this.made.delete(bed)
      this.made.set(bed, kept)
      this.bed = bed
      this.late = []
      this.trim(2)
      kept.band.start(want as Names<BedScore["states"]>)
    } else if (want !== this.state) this.here?.band.to(want as Names<BedScore["states"]>)
    this.state = want
  }
  private make(bed: number, open: boolean): Made {
    return bandOf(this.arcade, ALL[bed] as BedScore, Math.floor(Math.random() * 2 ** 31), open)
  }
  /** Lets the oldest go, and never the one playing. */
  private trim(most: number): void {
    for (const [old, m] of this.made) {
      if (this.made.size <= most) return
      if (old === this.bed) continue
      m.band.dispose()
      this.made.delete(old)
    }
  }
  /** The bed the child would go to next: its instruments are made while this one plays, so that the first tap there sounds. */
  ahead(bed: number): void {
    this.next = bed
  }
  /** Each frame. */
  update(): void {
    const now = performance.now()
    const { here } = this
    if (!here) return
    for (const l of this.late.splice(0)) if (now < l.until && this.missed(l.strike)) this.late.push(l)
    if (this.next === this.bed || this.next < 0 || this.made.has(this.next) || !this.arcade.settings.sound || !here.band.beat()) return
    this.trim(2)
    const made = this.make(this.next, false)
    this.made.set(this.next, made)
    made.band.start("play")
  }
  /** Strikes, and says if there was no instrument yet to strike. */
  private missed(strike: () => void): boolean {
    const { here } = this
    if (!here) return false
    const before = here.band.report.missed
    strike()
    return here.band.report.missed > before
  }
  /** What is in the bed now, and the tune a guest has brought. */
  grow(pot: Pot | null, share: number, guest: Tune | null = null): void {
    const { here } = this
    if (!here) return
    const growing: Growing | null = pot && { bed: pot.bed, tune: pot.tune, drums: pot.drums, seed: pot.seed, wind: pot.wind, guest }
    here.seq.growing = growing
    here.band.choose("ground", GROUNDS[pot?.ground ?? 0] ?? "first")
    here.band.set({ intensity: 0.2 + 0.6 * share })
  }
  /** The child's last tune, for the flourishes: kept while the bed is still. */
  motif(pot: Pot | null): void {
    if (this.here) this.here.seq.motif = pot && { bed: pot.bed, tune: [...pot.tune] }
  }
  /** A tune, said once as it is: a moth's. */
  recite(tune: Tune, bed: number): void {
    if (!this.here) return
    this.here.seq.motif = { bed, tune }
    this.here.seq.recital = tune
    this.here.band.cue("good")
    this.here.seq.recital = null
  }
  /** Where the light is, or `null` when nothing sounds and the picture keeps its own time. */
  light(): { readonly col: number; readonly turn: number; readonly step: number } | null {
    return this.here?.band.beat() ? (this.here.seq.light() ?? null) : null
  }
  /** Seconds to a column at a water, for a picture with the sound off. */
  step(bed: number, water: number): number {
    const s = ALL[bed] as BedScore
    return 60 / (s.bpm * (s.states[WATERS[water] ?? "play"].tempo ?? 1) * (s.meter.groups[0] as number))
  }

  plant(kind: Kind, col: number, row: number, seed: number): void {
    const { here } = this
    if (!here) return
    // Many in one swipe are each a little softer than one alone.
    const now = performance.now()
    const weight = now - this.struck < 140 ? 0.3 : 0.75
    this.struck = now
    const long = (ALL[this.bed] as BedScore).scale.cents.length
    const strike = () => here.band.sound(kind === "tune" ? (SEEDS[seed] ?? "one") : (BEATS[row] ?? "low"), { degree: kind === "tune" ? stepOf(this.bed, row, long) : row, weight })
    here.seq.touched = { what: "plant", kind, col, row }
    if (this.missed(strike)) this.late = [...this.late.slice(-3), { strike, until: now + LATE_MS }]
    here.seq.touched = null
  }
  pull(kind: Kind, col: number, row: number): void {
    const { here } = this
    if (!here) return
    here.seq.touched = { what: "pull", kind, col, row }
    here.band.sound("pull", { weight: 0.4 })
    here.seq.touched = null
  }
  /** A new instrument says its name: one note of it. */
  taste(seed: number): void {
    this.here?.band.sound(SEEDS[seed] ?? "one", { degree: 2, weight: 0.6 })
  }
  water(): void {
    this.here?.band.sound("wet", { weight: 0.7 })
  }
  wind(n: number): void {
    this.here?.band.sound("wind", { degree: n % 4, weight: 0.6 })
  }
  /** The bed is raked, and is still at once. */
  rake(): void {
    const { here } = this
    if (!here) return
    here.seq.touched = { what: "rake" }
    here.band.sound("leaf", { weight: 0.6 })
    here.seq.touched = null
  }
  leaf(): void {
    this.here?.band.sound("leaf", { weight: 0.6 })
  }
  turn(): void {
    this.here?.band.sound("turn", { degree: 2, weight: 0.5 })
  }
  press(): void {
    this.here?.band.sound("tap", { degree: 3, weight: 0.5 })
  }
  private steps = 0
  nudge(): void {
    this.steps = (this.steps + 1) % 5
    this.here?.band.sound("step", { weight: 0.2 + this.steps * 0.06 })
  }
  open(): void {
    this.here?.band.cue("open")
  }
  dance(): void {
    this.here?.band.cue("dance")
  }
  good(): void {
    this.here?.band.cue("good")
  }
  soft(): void {
    this.here?.band.cue("soft")
  }
}
