// How the wyrm waits at a turn of a path, for a child who is drawing; and how
// it does not, for one who only wants dumplings. The path is an offer, never a
// gate: two waits that nobody used and the wyrm waits no more in that run, and
// fewer times in the next.
//
// Slow is not the same as not wanting to. Whoever presses the way the path
// went, only late, twice running, was trying: those waits were not wasted, and from then on the
// wyrm waits as long as this child takes, and a little longer. It remembers.

import type { Dir } from "./run.ts"

/** The wait at one turn, in seconds: for the first guest of all, and for those after; and the longest for a child who needs it. */
export const WAIT_FIRST = 2.4
export const WAIT_LATER = 1.6
export const LONGEST_WAIT = 6
/** Waits a run may waste, for a child who has wasted none before. */
export const WASTE = 2
/** Turns made along one path that say: this child is drawing. */
const DRAWS = 2
/** How late a press may be and still be meant for the turn that has gone by. */
const LATE = 3
/** Presses running, late or in time, that say so: one may be chance, for a dumpling may lie that way. */
const SURE = 2
/** Waits a run may waste in all, whatever the presses say. */
const AT_MOST = 3

export class Patience {
  /** Waits nobody used, in this run. */
  wasted = 0
  /** All the time waited, in seconds. */
  seconds = 0
  /** How long this child takes to press, in seconds; 0: not known. */
  takes: number
  private t = 0
  /** Turns pressed late, one after another. */
  private late = 0
  private lapses = 0
  /** Turns of a path pressed, in time or late, with no other way between: a child who tries. */
  private tries = 0
  /** Late, and sure of it, in this run. */
  private slow = false
  /** The last turn that went by with nothing pressed, how long it was waited for, and since when. */
  private gone: { readonly way: Dir; readonly waited: number; since: number } | null = null
  private readonly most: number
  private readonly base: number
  /** `before`: runs lately in which the waits were wasted (the save's `unused`). `takes`: what is known of this child. */
  constructor(before: number, first: boolean, takes = 0) {
    this.most = Math.max(0, WASTE - before)
    this.base = first ? WAIT_FIRST : WAIT_LATER
    this.takes = takes
  }
  /** How long it waits at a turn now. */
  get wait(): number {
    return Math.min(LONGEST_WAIT, Math.max(this.base, this.takes * 1.35))
  }
  /** Time goes by between two steps. */
  passes(dt: number): void {
    if (this.gone) this.gone.since += dt
  }
  /** A step could be taken now. `due`: the turn of the path that comes with it, if the child has pressed nothing yet. `made`: turns made along this path so far. True: wait. */
  holds(due: Dir | null, made: number, dt: number): boolean {
    if (due === null) {
      this.t = 0
      return false
    }
    const free = this.lapses >= AT_MOST || this.wasted >= (made >= DRAWS || this.tries >= SURE ? WASTE : this.most)
    if (!free && this.t + dt < this.wait) {
      this.t += dt
      this.seconds += dt
      return true
    }
    if (!free) {
      this.wasted += 1
      this.lapses += 1
    }
    this.gone = { way: due, waited: this.t, since: 0 }
    this.t = 0
    return false
  }
  /** The child pressed `way`. `due`: the turn of the path that was next. Any other way than the path's, and the wyrm goes at once. */
  pressed(way: Dir, due: Dir | null): void {
    const { gone, t } = this
    this.t = 0
    if (due !== null && way === due) {
      this.tries += 1
      if (t > 0) this.learn(t)
    } else if (gone && way === gone.way && gone.since <= LATE) {
      this.late += 1
      if (this.late >= SURE) {
        this.tries += SURE
        this.wasted = 0
        this.slow = true
        this.learn(gone.waited + gone.since)
      }
    } else {
      this.late = this.tries = 0
      if (t > 0) this.wasted += 1
    }
    this.gone = null
  }
  /** Slower at once; quicker little by little. */
  private learn(seconds: number): void {
    this.takes = Math.min(LONGEST_WAIT, seconds > this.takes ? seconds : this.takes * 0.8 + seconds * 0.2)
  }
  /** What to remember for the next run: a child who went along a path to its end (`drew`) is waited for again, and so is one who tried; one who let the waits go by, less. */
  after(before: number, drew: boolean): number {
    if (drew) return 0
    if (this.slow) return Math.max(0, before - 1)
    return this.wasted > 0 ? Math.min(WASTE, before + 1) : before
  }
}
