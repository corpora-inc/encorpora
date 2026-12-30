// Keys that act (Space and Enter) act once a press. A key held down repeats
// many times a second: without this a held Space would burst a geyser without
// end, and a held Enter would walk through a card before it was seen.

export class PressKeys {
  private readonly down = new Set<string>()
  /** Keys held when a card opened: they do nothing on it until they have been up. */
  private readonly stale = new Set<string>()

  static acts(key: string): boolean {
    return key === " " || key === "Enter"
  }

  /** A key went down: whether it may act. */
  press(key: string, repeat: boolean): boolean {
    if (!PressKeys.acts(key)) return true
    if (repeat || this.down.has(key) || this.stale.has(key)) return false
    this.down.add(key)
    return true
  }

  lift(key: string): void {
    this.down.delete(key)
    this.stale.delete(key)
  }

  /** A card opened: what is held now is not for it. */
  opened(): void {
    for (const key of this.down) this.stale.add(key)
  }

  /** The page lost the keyboard: nothing is held any more. */
  clear(): void {
    this.down.clear()
    this.stale.clear()
  }
}
