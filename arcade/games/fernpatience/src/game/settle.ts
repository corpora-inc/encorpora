// One tap, one thing. For a moment after the screen changes nothing on it can
// be pressed, so the second tap of a double tap never lands on what the first
// one revealed; and a press that began on the old screen ends with it.

/** Seconds a new screen takes no press: a little longer than a slow double tap's gap. */
export const SETTLE_MS = 420

export class Settle {
  private since = Number.NEGATIVE_INFINITY
  /** Whether the last press on this screen counted; null: none yet. */
  private press: boolean | null = null

  /** The screen is another one now. */
  changed(now: number): void {
    this.since = now
    this.press = null
  }

  settled(now: number): boolean {
    return now - this.since >= SETTLE_MS
  }

  /** A finger or a key goes down: whether it counts. */
  down(now: number): boolean {
    this.press = this.settled(now)
    return this.press
  }

  /** The click it makes counts if its press did. One with no press at all (a screen reader's) counts once the screen has settled. */
  click(now: number): boolean {
    return this.press ?? this.settled(now)
  }
}
