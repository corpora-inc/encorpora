// How the wyrm waits at a turn of a path, for a child who is drawing; and how
// it does not, for one who only wants dumplings. The path is an offer, never a
// gate: two waits that nobody used and the wyrm waits no more in that run, and
// fewer times in the next.
//
// Slow is not the same as not wanting to, and nor is the wrong pad. A child
// who tries presses when a pad is lit, right or wrong, soon or late; and
// presses little else while a path lies there. One who goes for dumplings
// presses at any time. So that is what is counted, and not mistakes. For a
// child who tries it waits as long as they take and a little longer, and
// remembers how long that is.

import type { Dir } from "./run.ts"

/** The wait at one turn, in seconds: for the first guest of all, and for those after; and the longest for a child who needs it. */
export const WAIT_FIRST = 2.4
export const WAIT_LATER = 1.6
export const LONGEST_WAIT = 6
/** Waits a run may waste, for a child who has wasted none before. */
export const WASTE = 2
/** Waiting that a run is longer for, in seconds. What is waited over that is the run's own time: with it a run still fits two minutes. */
export const FREE = 18
/** Turns made along one path that say: this child is drawing. */
const DRAWS = 2
/** How late a press may be and still be meant for the turn that has gone by. */
const LATE = 3
/** Presses at a lit pad that say so, and how many of them there are to one at any other time. */
const SURE = 4
/** And so many more for each run lately in which the waits were wasted. */
const DOUBT = 1
const TO_ONE = 2.5
/** After so many of them, the least share that were right: any pad at all is right one time in four. */
const KNOWN = 10
const RIGHT = 0.29
/** Turns running that nobody presses at: this child has stopped, whatever went before. */
const GAPS = 3

export class Patience {
  /** Waits nobody used, in this run. */
  wasted = 0
  /** All the time waited, in seconds. */
  seconds = 0
  /** How long this child takes to press, in seconds; 0: not known. */
  takes: number
  private t = 0
  /** Presses at a turn of a path, right or wrong, in time or late; and those with a path there and no turn due. */
  private lit = 0
  /** The right ones of the first kind. */
  private right = 0
  private astray = 0
  /** Turns that went by, one after another, with nothing pressed for them. */
  private gaps = 0
  /** And all of them in this run, but for those pressed late. */
  private missed = 0
  /** The wrong pad was let pass at this turn already. */
  private once = false
  /** The last such turn, how long it was waited for, and since when. */
  private gone: { readonly way: Dir; readonly waited: number; since: number } | null = null
  private readonly most: number
  private readonly base: number
  private readonly sure: number
  /** `before`: runs lately in which the waits were wasted (the save's `unused`). `takes`: what is known of this child. */
  constructor(before: number, first: boolean, takes = 0) {
    this.most = Math.max(0, WASTE - before)
    this.base = first ? WAIT_FIRST : WAIT_LATER
    this.takes = takes
    this.sure = SURE + DOUBT * before
  }
  /** This child follows the light, well or not. */
  get trying(): boolean {
    return this.lit >= this.sure && this.lit >= this.astray * TO_ONE && this.lit >= this.missed && this.gaps < GAPS && (this.lit < KNOWN || this.right >= this.lit * RIGHT)
  }
  /** How long it waits at a turn now. */
  get wait(): number {
    return Math.min(LONGEST_WAIT, Math.max(this.base, this.takes * 1.5))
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
    const free = !this.trying && this.wasted >= (made >= DRAWS ? WASTE : this.most)
    if (!free && this.t + dt < this.wait) {
      this.t += dt
      this.seconds += dt
      return true
    }
    if (!free && !this.trying) this.waste()
    this.gaps += 1
    this.missed += 1
    this.gone = { way: due, waited: this.t, since: 0 }
    this.t = 0
    this.once = false
    return false
  }
  /** While it waits for a child who tries, the first press of another pad only makes it shake its head: it waits on, and the pad is still lit. The next press is obeyed, whatever it is. */
  forgives(way: Dir, due: Dir | null): boolean {
    if (due === null || way === due || this.t === 0 || this.once || !this.trying) return false
    this.once = true
    this.lit += 1
    this.gaps = 0
    this.learn(this.t)
    this.t = 0
    return true
  }
  /** Of the wait just made, what the run itself pays for. */
  owed(dt: number): number {
    return this.seconds > FREE ? dt : 0
  }
  /** The child pressed `way`. `due`: the turn of the path that was next; `there`: a path lies there. Whatever was pressed, the wyrm goes at once. */
  pressed(way: Dir, due: Dir | null, there: boolean): void {
    const { gone, t } = this
    this.t = 0
    this.once = false
    if (due !== null) {
      this.lit += 1
      this.gaps = 0
      if (way === due) this.right += 1
      if (t > 0) this.learn(t)
      if (way !== due && !this.trying && t > 0) this.waste()
    } else if (gone && way === gone.way && gone.since <= LATE) {
      this.lit += 1
      this.right += 1
      this.gaps = 0
      this.missed = Math.max(0, this.missed - 1)
      this.learn(gone.waited + gone.since)
    } else if (there) this.astray += 1
    this.gone = null
  }
  private waste(): void {
    this.wasted = Math.min(WASTE, this.wasted + 1)
  }
  /** Slower at once; quicker little by little. */
  private learn(seconds: number): void {
    this.takes = Math.min(LONGEST_WAIT, seconds > this.takes ? seconds : this.takes * 0.9 + seconds * 0.1)
  }
  /** What to remember for the next run: a child who went along a path to its end (`drew`), or tried, is waited for again; one who let the waits go by, less. */
  after(before: number, drew: boolean): number {
    if (drew || this.trying) return 0
    return this.wasted > 0 ? Math.min(WASTE, before + 1) : before
  }
}
