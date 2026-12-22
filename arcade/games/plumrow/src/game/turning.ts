// A second tap meant for the screen that has just gone. Where the screen has
// turned under a finger, a press in the same place, or the same key, is let
// fall for a moment: a double tap on Play starts a game and drops nothing in it.

/** Milliseconds a turned screen lets such a press fall. Slower than a double tap, faster than a thought. */
export const SETTLE = 450
/** How near the last press, in px, is the same place. */
export const NEAR = 48

/** What a child asks for before the save has come waits for it, and is done once: the last thing asked. */
export class Gate {
  private lifted = false
  private wish: (() => void) | null = null
  private readonly show: (waiting: boolean) => void

  /** `show` says on screen that a press was heard and is waiting. */
  constructor(show: (waiting: boolean) => void = () => {}) {
    this.show = show
  }

  when(go: () => void): void {
    if (this.lifted) go()
    else {
      this.wish = go
      this.show(true)
    }
  }

  lift(): void {
    if (this.lifted) return
    this.lifted = true
    const { wish } = this
    this.wish = null
    this.show(false)
    wish?.()
  }
}

export class Turning {
  private last: { readonly x: number; readonly y: number } | null = null
  private at = -Infinity

  /** The screen has changed, at `now` in milliseconds. */
  turned(now: number): void {
    this.at = now
  }

  /** A finger or a mouse comes down. True if it was meant for the screen before. */
  press(x: number, y: number, now: number): boolean {
    const { last } = this
    const stale = now - this.at < SETTLE && last !== null && Math.hypot(x - last.x, y - last.y) <= NEAR
    if (!stale) this.last = { x, y }
    return stale
  }

  /** Enter or Space. True if it was meant for the screen before, or is only still held: one press does one thing. */
  key(now: number, held = false): boolean {
    return held || now - this.at < SETTLE
  }
}
