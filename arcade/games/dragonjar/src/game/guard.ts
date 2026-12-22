// A card that comes up in the middle of play comes up under a finger that is
// still tapping. Its buttons sleep until the taps have stopped for a moment, so
// a tap meant for the jar never presses one. An offer of a problem waits for a
// real pause, however long that takes: it is never opened by accident.

/** Quiet this long and the card's buttons wake, in milliseconds. */
export const QUIET_MS = 450
/** A finger that never stops still gets the plain buttons after this. */
export const LONGEST_MS = 1500

export class Guard {
  private shownAt = -Infinity
  private touchedAt = -Infinity

  /** A card came up now. */
  card(now: number): void {
    this.shownAt = now
    this.touchedAt = now
  }

  /** A press, anywhere, now. */
  touch(now: number): void {
    this.touchedAt = now
  }

  /** Whether the card's plain buttons may be pressed. */
  awake(now: number): boolean {
    return now - this.touchedAt >= QUIET_MS || now - this.shownAt >= LONGEST_MS
  }

  /** Whether an offer may be pressed: only after a quiet moment since the card came up. */
  offerAwake(now: number): boolean {
    if (this.offerFor === this.shownAt) return true
    if (now - this.touchedAt < QUIET_MS) return false
    this.offerFor = this.shownAt
    return true
  }

  /** The card whose offer has woken: once awake it stays so. */
  private offerFor = Number.NaN
}
