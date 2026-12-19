/**
 * Coming back from the host's problem, in the arcade.
 *
 * The child has just seen, inside the host's problem, whether the answer was
 * right. What the game owes them is what that MEANT down here: the cache burst
 * open and what it gave, or it stayed sealed; the light came back, or the dark
 * held; and the time the host added. So a right or a wrong answer is a short
 * moment of the game's own (about a second, and a tap ends it sooner) and then
 * play goes on by itself. The screen the child asked from never comes back
 * with choices on it that do nothing.
 *
 * A problem the child closed (`declined`) or the host could not show
 * (`unavailable`) changed nothing in the water: the child is back where they
 * chose, with every choice on screen still one that works.
 */
import type { OfferReason, Offered } from "../play.ts"

export type Step =
  /** The chest: a right answer. The cache bursts open, then play. */
  | "opened"
  /** The chest: a wrong answer. The cache stays sealed, then the three cards, without it. */
  | "stays-sealed"
  /** Nothing happened: the seal or RISE AGAIN is still on offer, as it was. */
  | "offer-again"
  /** The chest: the host could not show a problem. The seal becomes a cache to keep. */
  | "keep"
  /** The revive: a right answer. The light returns, then play. */
  | "risen"
  /** The revive: a wrong answer. The dark holds, then the run is counted. */
  | "dark-holds"
  /** No problem can be shown now: the offer goes, and nothing on screen asks for one. */
  | "withdrawn"

export type ReturnState = {
  /** Whether the host could show a problem now. */
  readonly offersOpen: boolean
  /** A cache is already being carried (one at a time). */
  readonly carrying: boolean
}

export function planReturn(reason: OfferReason, result: Offered, state: ReturnState): Step {
  if (reason === "chest") {
    switch (result.outcome) {
      case "opened":
        return "opened"
      case "shut":
        return "stays-sealed"
      case "declined":
        if (state.offersOpen) return "offer-again"
        return state.carrying ? "withdrawn" : "keep"
      case "unavailable":
        return state.carrying ? "withdrawn" : "keep"
    }
  }
  switch (result.outcome) {
    case "opened":
      return "risen"
    case "shut":
      return "dark-holds"
    case "declined":
    case "unavailable":
      return state.offersOpen ? "offer-again" : "withdrawn"
  }
}

export type MomentTone = "open" | "sealed" | "rise" | "dark"

/** What the moment says. Never a judgement of the child: only what happened in the water. */
export type Moment = {
  readonly tone: MomentTone
  readonly kicker: string
  readonly title: string
  readonly sub: string
  /** The time the host added, as "+1:00"; "" when it added none. */
  readonly time: string
  /** Seconds it stays before play goes on by itself. */
  readonly seconds: number
}

/** A tap this soon after the moment opens is the tail of the host's own tap, not a skip. */
export const MOMENT_GUARD_SECONDS = 0.25

/** Seconds added, as a clock reads them: 60 is "+1:00", 30 is "+0:30". "" for none. */
export function gainText(seconds: number): string {
  const s = Math.floor(seconds)
  if (!(s > 0)) return ""
  const m = Math.floor(s / 60)
  const r = s % 60
  return `+${m}:${r < 10 ? "0" : ""}${r}`
}

/** The moment for a step that has one; `null` for a step that goes straight back. */
export function momentFor(step: Step, secondsAdded: number, reward?: { readonly title: string; readonly tag: string }): Moment | null {
  const time = gainText(secondsAdded)
  switch (step) {
    case "opened":
      return { tone: "open", kicker: "CACHE OPEN", title: reward?.title ?? "CACHE OPEN", sub: reward?.tag ?? "", time, seconds: 1.3 }
    case "stays-sealed":
      return { tone: "sealed", kicker: "SEALED CACHE", title: "STILL SEALED", sub: "CHOOSE AN UPGRADE", time, seconds: 1 }
    case "risen":
      return { tone: "rise", kicker: "", title: "RISEN", sub: "THE LIGHT RETURNS", time, seconds: 1.1 }
    case "dark-holds":
      return { tone: "dark", kicker: "", title: "THE DARK HOLDS", sub: "THIS DIVE IS COUNTED", time, seconds: 1 }
    default:
      return null
  }
}
