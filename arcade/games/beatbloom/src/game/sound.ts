// What the game sounds like: one of five beds (parts/music/scores/beatbloom.ts)
// and the child's own flowers in it. The band is the engine's `Music`, with a
// conductor that knows the flowers (./sequencer.ts).

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { ALL, type BedScore } from "../../../../parts/music/scores/beatbloom.ts"
import type { Kind, Pot } from "../core/bed.ts"
import { BEATS, type Growing, SEEDS, Sequencer } from "./sequencer.ts"

type Names<T> = keyof T & string
type Band = Music<Names<BedScore["states"]>, Names<BedScore["cues"]>, Names<BedScore["sounds"]>>
export type State = "title" | "play" | "problem"
const WATERS = ["slow", "play", "quick"] as const
/** Where the groove is chosen: the score's layers listen to `progress`. */
const GROUNDS = [0, 1, 0.5] as const

/**
 * A band with our conductor in place of its own. `Music` makes its conductor
 * itself and has no way to be given one yet, so it is put in here by name; a
 * test fails if the name ever changes. The part should take one as an option.
 */
export function bandOf(arcade: Arcade, score: BedScore, seed: number): { readonly band: Band; readonly seq: Sequencer } {
  const band = Music.of(arcade, score, { seed })
  const seq = new Sequencer(score, seed)
  if (!(Reflect.get(band, "conductor") instanceof Object)) throw new Error("beatbloom: the engine's conductor is not where it was")
  Reflect.set(band, "conductor", seq)
  return { band, seq }
}

export class BedSound {
  private readonly arcade: Arcade
  /** The last two beds: going there and back costs nothing. */
  private readonly made = new Map<number, { readonly band: Band; readonly seq: Sequencer }>()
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
      const kept = this.made.get(bed) ?? bandOf(this.arcade, ALL[bed] as BedScore, Math.floor(Math.random() * 2 ** 31))
      this.made.delete(bed)
      this.made.set(bed, kept)
      this.bed = bed
      for (const [old, m] of this.made) {
        if (this.made.size <= 2) break
        m.band.dispose()
        this.made.delete(old)
      }
      kept.band.start(want as Names<BedScore["states"]>)
    } else if (want !== this.state) this.here?.band.to(want as Names<BedScore["states"]>)
    this.state = want
  }
  /** What is in the bed now. */
  grow(pot: Pot | null, share: number): void {
    const { here } = this
    if (!here) return
    const growing: Growing | null = pot
    here.seq.growing = growing
    here.band.set({ progress: GROUNDS[pot?.ground ?? 0] ?? 0, intensity: 0.2 + 0.6 * share })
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
    here.seq.touched = { what: "plant", kind, col, row }
    here.band.sound(kind === "tune" ? (SEEDS[seed] ?? "one") : (BEATS[row] ?? "low"), { degree: row, weight: 0.75 })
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
