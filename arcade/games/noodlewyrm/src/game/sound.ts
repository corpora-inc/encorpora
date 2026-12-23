// What the game sounds like: one score, Slow Soup
// (arcade/parts/music/scores/noodlewyrm.ts). This file says what the child did.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import type { Run } from "../core/run.ts"
import { SCORE } from "../../../../parts/music/scores/noodlewyrm.ts"

export type State = "title" | "play" | "clay" | "river" | "ride" | "slow" | "moon" | "problem" | "shelf"
/** What each garden sounds like; and while a guest's gift lasts, that. */
export const stateOf = (run: Pick<Run, "garden" | "ride" | "slow">): State => (run.ride > 0 ? "ride" : run.slow > 0 ? "slow" : run.garden.dark ? "moon" : run.garden.whirls || run.garden.drifts || run.garden.id === "twin" ? "river" : run.garden.stones.length > 0 || run.garden.clay || !run.garden.wraps ? "clay" : "play")
/** How near a bump is, straight on the way it will go: 0 to 1. Pressed in time, it goes. */
export function dangerOf(run: Run): number {
  if (run.over) return 0
  // Over itself it may go, for now; over a stone never.
  const free = run.ride > 0 || run.slips
  let cell: number | null = run.head
  for (let n = 1; n <= 3; n++) {
    cell = run.lands(cell, run.heading)
    if (cell === null || run.isStone(cell) || (!free && run.body.includes(cell))) return n === 1 ? 1 : n === 2 ? 0.8 : run.hot ? 0.6 : 0.3
  }
  return 0
}

export class Sound {
  private readonly band: Music<keyof typeof SCORE.states & string, keyof typeof SCORE.cues & string, keyof typeof SCORE.sounds & string>
  private at: State | null = null
  constructor(arcade: Arcade) {
    this.band = Music.of(arcade, SCORE)
  }
  to(state: State): void {
    if (state === this.at) return
    if (this.at === null) this.band.start(state)
    else this.band.to(state)
    this.at = state
  }
  /** After every step: how long the wyrm is, how far in the tide, what is ahead. */
  feel(run: Run): void {
    this.to(stateOf(run))
    this.band.set({ intensity: Math.min(1, 0.12 + (run.length - 3) / 38), progress: run.tide, danger: dangerOf(run) })
  }
  /** A longer wyrm slurps higher, over an octave and a half. */
  slurp(length: number, big: boolean): void {
    this.band.sound("slurp", { degree: Math.min(10, Math.floor((length - 3) / 3)), weight: big ? 1 : 0.7 })
  }
  /** Each way has its own note: up is high, down is low. */
  turn(dir: number): void {
    this.band.sound("turn", { degree: [4, 2, 0, 1][dir] ?? 0, weight: 0.5 })
  }
  no(): void {
    this.band.sound("no", { weight: 0.3 })
  }
  /** `n`: which bump it was; a few pitches, so two running are not the same. */
  bump(n: number): void {
    this.band.sound("bump", { degree: [0, 1, 2, -1][n % 4] ?? 0, weight: 0.8 })
  }
  extra(what: "hic" | "puff" | "hum", length: number): void {
    this.band.sound(what, { degree: Math.min(5, Math.floor((length - 3) / 6)), weight: 0.7 })
  }
  nearly(): void {
    this.band.sound("nearly", { weight: 0.6 })
  }
  lantern(n: number): void {
    this.band.sound("lantern", { degree: n - 1, weight: 0.6 })
  }
  whirl(): void {
    this.band.sound("whirl")
  }
  press(): void {
    this.band.sound("tap", { degree: 1 })
  }
  step(): void {
    this.band.sound("step")
  }
  /** Each guest has a flourish of its own. */
  wish(knot: number): void {
    this.band.cue(`guest${knot as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`)
  }
  gift(): void {
    this.band.cue("gift")
  }
  /** Each flourish leads to the shelf's music by itself. */
  over(by: "tide" | "bump"): void {
    this.band.cue(by === "tide" ? "supper" : "burnt")
    this.at = "shelf"
  }
}
