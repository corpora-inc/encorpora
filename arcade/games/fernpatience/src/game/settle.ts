// One tap, one thing. For a moment after the screen changes nothing on it can
// be pressed, so the second tap of a double tap never lands on what the first
// one revealed; and a press that began on the old screen ends with it.

/** Seconds a new screen takes no press: a little longer than a slow double tap's gap. */
export const SETTLE_MS = 420

export class Settle {
  private since = Number.NEGATIVE_INFINITY
  private fresh = false

  /** The screen is another one now. */
  changed(now: number): void {
    this.since = now
    this.fresh = false
  }

  settled(now: number): boolean {
    return now - this.since >= SETTLE_MS
  }

  /** A finger or a key goes down: whether it counts. */
  down(now: number): boolean {
    this.fresh = this.settled(now)
    return this.fresh
  }

  /** The click it makes: only where its press counted, on this same screen. */
  click(): boolean {
    return this.fresh
  }
}
