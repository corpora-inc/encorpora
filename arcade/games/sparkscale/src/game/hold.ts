// A buy button's press: one press buys once. Held down, it buys again and
// again, faster, until the finger lifts anywhere on the page, the pearls run
// out, or the button is gone (a purchase that opens something redraws the
// card: the button pressed is no longer there to hear the finger lift, so the
// lift is heard on the window). No DOM of its own, so the test can drive it.

export type HoldDeps = {
  /** Buy one; whether it was bought. */
  readonly buy: () => boolean
  /** Whether holding goes on: false once the button has left the page. */
  readonly there: () => boolean
  readonly wait: (run: () => void, ms: number) => number
  readonly stop: (timer: number) => void
}

export const HOLD_FIRST = 420
export const HOLD_FASTEST = 90

export class Hold {
  private timer = 0
  private held = false
  private delay = HOLD_FIRST
  private readonly deps: HoldDeps

  constructor(deps: HoldDeps) {
    this.deps = deps
  }

  press(): void {
    this.release()
    if (!this.deps.buy() || !this.deps.there()) return
    this.held = true
    this.delay = HOLD_FIRST
    this.timer = this.deps.wait(() => this.again(), this.delay)
  }

  release(): void {
    this.held = false
    this.deps.stop(this.timer)
  }

  private again(): void {
    if (!this.held) return
    if (!this.deps.there() || !this.deps.buy()) {
      this.release()
      return
    }
    this.delay = Math.max(HOLD_FASTEST, this.delay * 0.8)
    this.timer = this.deps.wait(() => this.again(), this.delay)
  }
}
