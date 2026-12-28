// Who says what over a move: one line for an owl at the most, and each true as
// it is said (`speech.test.ts` holds every line there is against the table).

import { type Happened, isOwl, type State } from "../core/rules.ts"
import type { Moment } from "./words.ts"

export type Said = { readonly seat: number; /** A list of `WORDS`, or what this owl says of itself. */ readonly line: Moment | "manner" }
/** `passed`: the owl took a card with another that goes. `overlooked`: it lays, after taking one, a card it could have laid before. `own`: what it lays is its own thing. */
export type About = { readonly passed?: boolean; readonly overlooked?: boolean; readonly own?: boolean }

/** The last word for a seat is the one it says. `roll`: 0 to 1, for what is said only now and then, and for who speaks. */
export function speech(s: State, happened: readonly Happened[], about: About, roll: () => number): Said[] {
  const said = new Map<number, Said["line"]>()
  for (const e of happened) {
    if (e.what === "wind" || e.what === "echo" || e.what === "rest") continue
    const { seat } = e
    if (e.what === "lay") {
      const left = s.hands[seat]?.length ?? 0
      if (seat === 0) {
        if (left === 1) said.set(1 + Math.floor(roll() * (s.hands.length - 1)), "yours")
        continue
      }
      if (isOwl(e.card)) said.set(seat, "eight")
      if (about.own && roll() < 0.55) said.set(seat, "manner")
      if (about.overlooked) said.set(seat, "missed")
      if (left === 1) said.set(seat, "last")
      continue
    }
    if (seat === 0) continue
    if (e.what === "nap") said.set(seat, "nap")
    else if (e.what === "ball") said.set(seat, "ball")
    else if (e.what === "keep") said.set(seat, "wait")
    else if (e.what === "take") {
      // With one in its wing that goes it says nothing yet: whether it lays it, missed it or waits is known when the turn ends.
      if (!e.gift) {
        if (!about.passed && s.seat !== seat) said.set(seat, "take")
      } else if (e.cards.length === 2) said.set(seat, "gift")
    }
  }
  return [...said].map(([seat, line]) => ({ seat, line }))
}
