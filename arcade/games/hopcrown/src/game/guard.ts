// A press meant for what was there before does nothing to what has just come:
// a card, a title, a list. Milliseconds in, yes or no out.

/** How long a screen that has just come takes no finger, mouse or key. */
export const FRESH_MS = 450
/** Seconds a game's end is shown before a press may bring the card. */
export const END_SHOWN = 0.6
/** The same, when frogs with no way out are being shown. */
export const STUCK_SHOWN = 1.25

export class Guard {
  private came = Number.NEGATIVE_INFINITY
  private front = ""

  /** This screen is drawn. Drawn again as it was (a tab, a page of a list), it goes on taking presses; a card or an answer is new every time. The first of all takes them at once. */
  drawn(screen: string, now: number): void {
    if (this.front !== "" && (screen !== this.front || screen === "result" || screen === "moment")) this.came = now
    this.front = screen
  }

  /** A sheet has come over it; what is under stays as it was. */
  opened(now: number): void {
    this.came = now
  }

  /** The pond is in front: the next press is the child's move. */
  played(): void {
    this.front = "play"
    this.came = Number.NEGATIVE_INFINITY
  }

  takes(now: number): boolean {
    return now - this.came >= FRESH_MS
  }
}

/** Whether a press, by finger or key, may pass from the end of a game to its card. */
export const endSeen = (seconds: number, stuck: boolean): boolean => seconds >= (stuck ? STUCK_SHOWN : END_SHOWN)
