// How the wyrm waits at a turn of a path, for a child who is drawing; and how
// it does not, for one who only wants dumplings. The path is an offer, never a
// gate: two waits that nobody used and the wyrm waits no more in that run, and
// fewer times in the next.

/** The longest wait at one turn, in seconds: for the first guest of all, and for those after. */
export const WAIT_FIRST = 2.4
export const WAIT_LATER = 1.6
/** Waits a run may waste, for a child who has wasted none before. */
export const WASTE = 2
/** Turns made along one path that say: this child is drawing. */
const DRAWS = 2

export class Patience {
  /** Waits nobody used, in this run. */
  wasted = 0
  /** All the time waited, in seconds. */
  seconds = 0
  private t = 0
  private readonly most: number
  private readonly wait: number
  /** `before`: runs lately in which the waits were wasted (the save's `unused`). */
  constructor(before: number, first: boolean) {
    this.most = Math.max(0, WASTE - before)
    this.wait = first ? WAIT_FIRST : WAIT_LATER
  }
  /** A step could be taken now. `due`: a turn of the path comes with it, and the child has pressed nothing yet. `made`: turns made along this path so far. True: wait. */
  holds(due: boolean, made: number, dt: number): boolean {
    if (!due || this.wasted >= (made >= DRAWS ? WASTE : this.most)) {
      this.t = 0
      return false
    }
    this.t += dt
    this.seconds += dt
    if (this.t < this.wait) return true
    this.waste()
    return false
  }
  /** The child pressed. `along`: the way the path goes. Any other way, or straight on, and the wyrm goes at once. */
  pressed(along: boolean): void {
    if (!along && this.t > 0) this.waste()
    this.t = 0
  }
  private waste(): void {
    this.wasted += 1
    this.t = 0
  }
  /** What to remember for the next run: a child who went along a path to its end (`drew`) is waited for again; one who let the waits go by, less. */
  after(before: number, drew: boolean): number {
    if (drew) return 0
    return this.wasted > 0 ? Math.min(WASTE, before + 1) : before
  }
}
