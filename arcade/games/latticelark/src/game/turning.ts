// A tap belongs to the screen it was made on. A double tap on Next, a click
// that ends after the screen has changed, a key held down: none of them may
// act on what has just appeared under the finger. A tap anywhere else is
// answered at once, however soon it comes.

/** A second tap this soon after a screen changed, and this near the first, was meant for the last screen. */
export const AGAIN_MS = 450
export const AGAIN_PX = 48

export class Turning {
  private page = 0
  private turnedAt = Number.NEGATIVE_INFINITY
  private last = { x: Number.NEGATIVE_INFINITY, y: 0, page: 0 }
  private lastKey = ""
  private dropped = false

  /** Another screen is up. */
  turned(now: number): void {
    this.page++
    this.turnedAt = now
  }
  /** The screen was not changed by a tap at all: nothing to be wary of. */
  forget(): void {
    this.last = { x: Number.NEGATIVE_INFINITY, y: 0, page: this.page }
  }
  /** A finger or a mouse goes down: whether this screen may have it. */
  down(x: number, y: number, now: number): boolean {
    // Only a tap that follows one on the last screen; two on this one are both meant. A third tap of three is still the last screen's.
    const again = this.last.page !== this.page && now - this.turnedAt < AGAIN_MS && Math.hypot(x - this.last.x, y - this.last.y) < AGAIN_PX
    this.last = { x, y, page: again ? this.last.page : this.page }
    this.dropped = again
    return !again
  }
  /** A click from a finger or a mouse: only where it also went down. */
  click(): boolean {
    return !this.dropped && this.last.page === this.page
  }
  /** Enter or Space: not the same key again, held or hit twice, on a screen that has just come. */
  key(key: string, repeat: boolean, now: number): boolean {
    const again = repeat || (key === this.lastKey && now - this.turnedAt < AGAIN_MS)
    this.lastKey = key
    return !again
  }
}
