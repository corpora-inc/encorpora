// How a run feels to the music: calm, rising or danger. A pile that trembles at
// a line crosses it many times a second; the music must not. Each state is
// entered at one height and left at a lower one, and held for a bar at least,
// in either direction. The trembling itself goes to the music as tension.

export type Mood = "calm" | "rising" | "danger"

/** A bar of the score at its calmest, in seconds: no state is left, or come back to, sooner. */
export const BAR = 2.4
/** How near the top the pile is (0..1) to go into `rising`, and to come out. */
const RISE = 0.45
const SETTLE = 0.35
/** How much of the time over the line is spent (0..1) to go into `danger`; out again only at none. */
const OVER = 0.1

export class MoodRing {
  mood: Mood = "calm"
  /** Seconds in this mood, and since danger was left. */
  private held = BAR
  private sinceDanger = BAR

  /** The mood now, `dt` seconds on. */
  feel(dt: number, danger: number, overflowing: number): Mood {
    this.held += dt
    if (this.mood !== "danger") this.sinceDanger += dt
    const next = this.next(danger, overflowing)
    if (next === this.mood) return next
    // The way up into danger does not wait for a bar to end: there are two seconds left. It waits only if danger has just been.
    const may = next === "danger" ? this.sinceDanger >= BAR : this.held >= BAR
    if (!may) return this.mood
    if (this.mood === "danger") this.sinceDanger = 0
    this.mood = next
    this.held = 0
    return next
  }

  private next(danger: number, overflowing: number): Mood {
    if (overflowing >= OVER || (this.mood === "danger" && overflowing > 0)) return "danger"
    if (danger >= RISE || (this.mood !== "calm" && danger > SETTLE)) return "rising"
    return "calm"
  }
}
