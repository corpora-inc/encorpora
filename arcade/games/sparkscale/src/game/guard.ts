// A card that has just opened takes no taps for a moment: the second half of a
// double tap was meant for the button that opened it, and must neither shut
// the card nor choose something on it.

/** Longer than the gap in a child's double tap, shorter than reading a card. */
export const SETTLE_MS = 350

export class SheetGuard {
  private kind: string | null = null
  private at = Number.NEGATIVE_INFINITY

  /** A sheet shows, drawn for the first time or again. Whether it is a new one. */
  shown(kind: string, now: number): boolean {
    if (kind === this.kind) return false
    this.kind = kind
    this.at = now
    return true
  }

  closed(): void {
    this.kind = null
  }

  /** Whether a click counts. A key's click has no count (`detail` 0): held keys are keys.ts's to refuse. */
  takes(detail: number, now: number): boolean {
    return detail === 0 || now - this.at >= SETTLE_MS
  }
}
