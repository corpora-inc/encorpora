// A second tap meant for the screen that has just gone. Where the screen has
// turned under a finger, a press in the same place, or the same key, is let
// fall for a moment: a double tap on Play starts a game and drops nothing in it.
// A card that comes up over play is stricter: a finger still tapping at the
// trellis is not choosing anything on it, wherever it lands, for as long as it
// goes on. And an offer is taken only by a press that comes after a still moment.

/** Milliseconds a turned screen lets such a press fall. Slower than a double tap, faster than a thought. */
export const SETTLE = 450
/** How near the last press, in px, is the same place. */
export const NEAR = 48

/** With a card just up, a press this soon after one that fell falls too: it is the same tapping. */
export const STILL = 380
/** But a child who is only impatient is not kept out for ever. */
const SHUT_MOST = 2500
/** An offer wants a stiller finger yet: this long since the last press of any kind, and since the card came. */
export const OFFER_STILL = 800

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
  /** A card is up that came by itself: until this passes, every press falls. */
  private shut = -Infinity
  private pressed = -Infinity

  /** The screen has changed, at `now` in milliseconds. */
  turned(now: number): void {
    this.at = now
    this.shut = -Infinity
  }

  /** A card has just been seen to come up, by itself. */
  cardUp(now: number): void {
    this.at = now
    this.shut = now + SETTLE
  }

  /** A finger or a mouse comes down, on an offer or not. True if it was meant for the screen before. */
  press(x: number, y: number, now: number, offer = false): boolean {
    const { last } = this
    const still = this.still(now)
    if (this.falling(now)) return true
    const stale = (now - this.at < SETTLE && last !== null && Math.hypot(x - last.x, y - last.y) <= NEAR) || (offer && !still)
    if (!stale) this.last = { x, y }
    return stale
  }

  /** Enter or Space. True if it was meant for the screen before, or is only still held: one press does one thing. */
  key(now: number, held = false, offer = false): boolean {
    const still = this.still(now)
    return held || this.falling(now) || now - this.at < SETTLE || (offer && !still)
  }

  private still(now: number): boolean {
    const since = now - Math.max(this.pressed, this.at)
    this.pressed = now
    return since >= OFFER_STILL
  }

  private falling(now: number): boolean {
    if (now >= this.shut) return false
    this.shut = Math.min(this.at + SHUT_MOST, Math.max(this.shut, now + STILL))
    return true
  }
}
