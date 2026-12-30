// Presses left over from the run never press a card. For a moment after a card
// comes up nothing on it can be pressed; a child still pressing keeps it so a
// little longer, up to a limit. After any other screen, only the second half
// of a double tap is turned away.

/** Milliseconds: after a run, for each press that is still the run's, the most of it, and after a tap. */
export const SETTLE = 550
export const SETTLE_MORE = 420
export const SETTLE_MOST = 2600
export const SETTLE_TAP = 230

export class Settle {
  private from = 0
  private until = Number.NEGATIVE_INFINITY
  private afterRun = false

  /** A screen came up at `now`, straight from the run or not. */
  begin(now: number, afterRun: boolean): void {
    this.from = now
    this.afterRun = afterRun
    this.until = now + (afterRun ? SETTLE : SETTLE_TAP)
  }

  /** A press at `now`: whether it is meant for the screen. */
  press(now: number): boolean {
    if (now >= this.until) return true
    if (this.afterRun) this.until = Math.min(this.from + SETTLE_MOST, Math.max(this.until, now + SETTLE_MORE))
    return false
  }

  settling(now: number): boolean {
    return now < this.until
  }
}
