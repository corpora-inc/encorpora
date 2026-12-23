// A card that comes up in the middle of the action must not be answered by
// the hand that was still playing. While the guard is up, Space, Enter and
// taps on the card do nothing: a key held or being hammered since the round,
// or a thumb still on the bonk. It comes down after a moment of quiet, and
// each press meanwhile asks for a little more, up to a limit, so nobody is
// ever kept out. The same press never counts: neither its repeats nor its
// letting go.

export const GUARD_MS = 650
const QUIET_MS = 450
const MOST_MS = 4000

const PRESS = new Set([" ", "Enter"])

export class CardGuard {
  private readonly held = new Set<string>()
  private readonly dead = new Set<string>()
  private from = 0
  private until = 0
  private readonly clock: () => number
  /** The checks', which tap the moment a card is up. */
  off = false

  constructor(clock: () => number = () => performance.now()) {
    this.clock = clock
  }

  /** A card is up: whatever is held now belongs to the round. */
  raise(): void {
    this.from = this.clock()
    this.until = this.from + GUARD_MS
    for (const k of this.held) this.dead.add(k)
  }

  lower(): void {
    this.until = 0
  }

  get up(): boolean {
    return !this.off && this.clock() < this.until
  }

  private more(): void {
    this.until = Math.min(this.from + MOST_MS, Math.max(this.until, this.clock() + QUIET_MS))
  }

  /** A key goes down: true if the card must not hear it. */
  keydown(key: string, repeat: boolean): boolean {
    if (!PRESS.has(key)) return false
    this.held.add(key)
    if (repeat || this.dead.has(key)) return this.dead.has(key) || this.up || repeat
    if (!this.up) return false
    this.more()
    this.dead.add(key)
    return true
  }

  /** A key comes up: true if its press was not for the card. */
  keyup(key: string): boolean {
    this.held.delete(key)
    return this.dead.delete(key)
  }

  /** A tap or a click: true if the card must not hear it. */
  press(): boolean {
    if (!this.up) return false
    this.more()
    return true
  }

  /** The window lost the keyboard: nothing is held. */
  forget(): void {
    this.held.clear()
    this.dead.clear()
  }
}
