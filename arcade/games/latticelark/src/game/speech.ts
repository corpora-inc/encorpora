// A hint in the bird's words: a different way of saying the commonest ones
// each time. What is said is always about the step the rules found; only the
// words change. The rarer techniques keep the one wording they have.

import { Deck } from "../core/deck.ts"
import type { Hint } from "../core/play.ts"
import type { Rng } from "../core/rng.ts"
import { digitsOf } from "../core/shape.ts"
import { HINTS } from "./lines.ts"

export const hintKey = (hint: Hint): keyof typeof HINTS | null => {
  if (hint.clear >= 0) return hint.why.targets.length > 1 ? "slips" : hint.why.cells.length > 1 ? "twins" : "slip"
  if (hint.tech === "last") return "last"
  // Every other number stands where this square sees it; or some of them were ruled out before, and the notes say so.
  if (hint.tech === "only") return hint.why.cells.length === hint.size - 1 ? "only" : "noted"
  if (hint.tech === "box" || hint.tech === "line") return hint.why.cells.length > 0 ? "place" : "alone"
  return null
}

export class Speech {
  private readonly decks = new Map<string, Deck<string>>()
  private readonly rng: Rng
  constructor(rng: Rng) {
    this.rng = rng
  }
  /** What to say for a hint: where to look, or why. */
  of(hint: Hint, part: "look" | "why"): string {
    const key = hintKey(hint)
    const list = key ? HINTS[key]?.[part] : undefined
    if (!list) return hint[part].say
    const at = `${key} ${part}`
    let deck = this.decks.get(at)
    if (!deck) {
      deck = new Deck(list)
      this.decks.set(at, deck)
    }
    const digit = digitsOf(hint.why.digits)[0] ?? 1
    return deck.draw(this.rng).replaceAll("{d}", `{${digit}}`).replaceAll("{w}", hint.look.where)
  }
}
