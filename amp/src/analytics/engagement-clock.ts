/** A touch counts the time after it for this long (a learner's record says
 * the same in `learning/practice-time.ts`). */
const TOUCH_COUNTS_MS = 60000;

/** Monotonic elapsed time. Long timer gaps are treated as suspend, not use. */
export class EngagementClock {
  visibleMs = 0;
  activeMs = 0;
  private last: number;
  private input: number;
  private visible: boolean;
  /** Visible time since the last touch that is past its minute and not
   * counted. Null once the page was hidden or suspended since that touch:
   * that stretch was not thought. */
  private quiet: number | null = 0;
  private readonly thinkingMs: number;
  /** `thinkingMs`: how far apart two touches may be for the quiet time
   * between them to count once the second arrives (a learner's record;
   * `sample`'s `thinking`). 0, the default, counts none: analytics. */
  constructor(now: number, visible: boolean, thinkingMs = 0) {
    this.last = this.input = now;
    this.visible = visible;
    this.thinkingMs = thinkingMs;
  }
  /** `thinking`: this touch goes on with the work the quiet time was spent
   * on, so that time counts, when the touch before is within `thinkingMs`
   * and the page stayed in front. */
  sample(now: number, visible: boolean, interaction = false, thinking = false) {
    const elapsed = Math.max(0, now - this.last);
    if (this.visible && elapsed <= 60000) {
      const counted = Math.max(
        0,
        Math.min(now, this.input + TOUCH_COUNTS_MS) - this.last,
      );
      this.visibleMs = Math.min(86400000, this.visibleMs + elapsed);
      this.activeMs = Math.min(86400000, this.activeMs + counted);
      if (this.quiet !== null) this.quiet += elapsed - counted;
    } else if (elapsed > 0) this.quiet = null;
    if (interaction && visible) {
      if (thinking && this.quiet && now - this.input <= this.thinkingMs)
        this.activeMs = Math.min(86400000, this.activeMs + this.quiet);
      this.input = now;
      this.quiet = 0;
    }
    this.visible = visible;
    this.last = now;
  }
  /** What is on screen is not the work: the quiet time so far was not
   * thought. Quiet time counts again from here, once the work shows. */
  restartQuiet() {
    if (this.quiet !== null) this.quiet = 0;
  }
}
