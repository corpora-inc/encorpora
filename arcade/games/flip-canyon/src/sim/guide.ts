// The one who shows how: a second buggy that leaves the flag with the child,
// drives as the child does, and turns over in the jump before the gate. It
// presses what the hand on the pad shows: gas all the way, and back in the
// air for just long enough.
//
// Where to press is found by driving ahead, a little each frame, while the
// child is still on the way to the jump.

import { REACTION } from "./driver.ts"
import { BACK, cloneSim, GAS, type Sim, step, TICK_HZ } from "./sim.ts"

/** How long it tries pressing, in ticks: middling ones first, so that what it shows has room on either side. */
const HOLDS = [72, 84, 96, 60, 102, 90, 78, 108, 114, 66, 54, 126, 140, 160, 180, 48, 200, 220]
/** Ticks on the wheels after landing before a flip counts as landed well. */
const SAFE = 70
/** It gives up looking after this much road. */
const FAR = 20 * TICK_HZ

export class Guide {
  /** Where it is now, for drawing. */
  readonly sim: Sim
  private readonly ahead: Sim
  private trial: { readonly sim: Sim; readonly hold: number; k: number; landed: number } | null = null
  private holds: number[] = []
  private readonly from: number
  /** Press back from tick `at`, for `hold` ticks. */
  private plan: { readonly at: number; readonly hold: number } | null = null
  private lost = false

  /** `from`: the child's own run, as it stands at the flag. */
  constructor(from: Sim) {
    this.sim = cloneSim(from)
    this.ahead = cloneSim(from)
    this.from = from.tick
  }

  /** It knows how: worth watching. */
  get ready(): boolean {
    return this.plan !== null
  }
  /** It never found a way, or its own run is over. */
  get done(): boolean {
    return this.lost || this.sim.status !== "running"
  }
  /** Pressing back at this moment. */
  get pressing(): boolean {
    return this.plan !== null && this.sim.tick >= this.plan.at && this.sim.tick < this.plan.at + this.plan.hold
  }

  /** Look ahead for this many ticks at most. */
  think(ticks: number): void {
    for (let n = 0; n < ticks && !this.plan && !this.lost; n++) {
      if (this.trial) this.tryOn(this.trial)
      else {
        const { ahead } = this
        step(ahead, GAS)
        ahead.events.length = 0
        if (ahead.status !== "running" || ahead.tick - this.from > FAR) this.lost = true
        else if (ahead.wheelAir === REACTION) {
          this.holds = [...HOLDS]
          this.next()
        }
      }
    }
  }

  private next(): void {
    const hold = this.holds.shift()
    this.trial = hold === undefined ? null : { sim: cloneSim(this.ahead), hold, k: 0, landed: 0 }
  }

  private tryOn(trial: NonNullable<Guide["trial"]>): void {
    const { sim } = trial
    const flips = this.ahead.stats.flips
    if (sim.wheelAir === 0) trial.landed += 1
    step(sim, trial.landed === 0 && trial.k < trial.hold ? GAS | BACK : GAS)
    sim.events.length = 0
    trial.k += 1
    if (sim.status === "crashed" || trial.k > 900) this.next()
    else if (sim.status === "finished" || trial.landed > SAFE) {
      if (sim.stats.flips > flips) this.plan = { at: this.ahead.tick, hold: trial.hold }
      else this.next()
    }
  }

  /** One tick on. */
  step(): void {
    if (this.done) return
    step(this.sim, this.pressing ? GAS | BACK : GAS)
    this.sim.events.length = 0
  }
}
