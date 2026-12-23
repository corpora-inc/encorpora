// What the child did in a round, told from its moves and nothing else: the one
// picture on the card after it, and an owl's wish. Every word of either rests
// on what is counted here.

import { DECK, type Happened, isOwl, type State, SUITS, winner } from "./rules.ts"
import type { Habit } from "./mind.ts"
import type { Round } from "./round.ts"

type Lay = Extract<Happened, { what: "lay" }>
const laysOf = (states: readonly State[], seat: number): Lay[] => states.flatMap((s) => s.happened.filter((e): e is Lay => e.what === "lay" && e.seat === seat))
const sizeOf = (e: Lay): number => 1 + e.mates.length + e.flock.length
/** Whoever was down to one card before anyone else; `null`: nobody has been. */
export const firstToOne = (states: readonly State[]): number | null => {
  for (const s of states) {
    const seat = s.hands.findIndex((h) => h.length === 1)
    if (seat >= 0) return seat
  }
  return null
}

export type Deed = { readonly is: "many" | "laid"; readonly n: number } | { readonly is: "owl" | "one" }
/** The best thing to tell of the child's round. `null`: one card was laid, or none. */
export function deedOf(round: Round): Deed | null {
  const lays = laysOf(round.history, 0)
  const last = lays.at(-1)
  if (!last) return null
  const most = Math.max(...lays.map(sizeOf))
  if (most >= 3) return { is: "many", n: most }
  if (winner(round.state) === 0 && round.state.hands[0]?.length === 0 && isOwl(last.card)) return { is: "owl" }
  if (firstToOne(round.history) === 0) return { is: "one" }
  if (most === 2) return { is: "many", n: 2 }
  const n = lays.reduce((sum, e) => sum + sizeOf(e), 0)
  return n > 1 ? { is: "laid", n } : null
}

/** What an owl asks for once it has given all three keepsakes: a new way to play its table, and the keepsake turns to gold. */
export type Wish = { readonly is: "three" | "one" } | { readonly is: "end"; readonly suit: number }
export const wishOf = (owl: number, habit: Habit, gilt: number): Wish | null => {
  if (gilt === 0) return { is: "one" }
  if (gilt === 1) return { is: "end", suit: habit.is === "suit" ? habit.suit : owl % SUITS.length }
  if (gilt === 2) return { is: "three" }
  return null
}
export function granted(wish: Wish, states: readonly State[]): boolean {
  const lays = laysOf(states, 0)
  switch (wish.is) {
    case "three":
      return lays.some((e) => sizeOf(e) >= 3)
    case "one":
      return firstToOne(states) === 0
    case "end": {
      const [end, last] = [states.at(-1), lays.at(-1)]
      return end !== undefined && last !== undefined && end.hands[0]?.length === 0 && (last.named ?? DECK.suitOf(last.card)) === wish.suit
    }
  }
}
