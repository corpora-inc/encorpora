// How a card is chosen: by an owl, by the hint, by a simulated child. One set
// of simple reasons, and a dial for how well they are followed. A mind is
// given a `View`: its own hand, the table, and how many cards the others hold,
// which anyone can see. It is never given their cards.

import type { Rng } from "../../../../parts/rng/index.ts"
import type { Opponent } from "../../../../parts/turns/index.ts"
import { type Card, sorted } from "../deck/index.ts"
import { DECK, fits, isOwl, lay, type Move, nextSeat, powerOf, type State, SUITS, type Table, topOf } from "./rules.ts"

export type View = {
  readonly table: Table
  readonly hand: readonly Card[]
  readonly top: Card
  readonly suit: number
  readonly took: boolean
  readonly mayTake: boolean
  /** Cards held by whoever comes next. */
  readonly next: number
  /** The fewest held by any other. */
  readonly least: number
}
export function viewOf(s: State, mayTake: boolean, seat = s.seat): View {
  const others = s.hands.flatMap((h, i) => (i === seat ? [] : [h.length]))
  return { table: s.table, hand: s.hands[seat] ?? [], top: topOf(s), suit: s.suit, took: s.took, mayTake, next: (s.hands[nextSeat(s, seat)] ?? []).length, least: Math.min(...others) }
}

export type Mind = {
  /** How often a card that fits is seen at all. A small owl misses some, and takes one more: that is how it can be beaten. */
  readonly notice: number
  /** How well what is seen is weighed: 0 any card that fits, 1 the best it knows. */
  readonly care: number
}

const inSuit = (hand: readonly Card[], suit: number, but: Card) => hand.filter((c) => c !== but && !isOwl(c) && DECK.suitOf(c) === suit).length
/** The suit there is most of: what an owl should name. */
export function bestSuit(hand: readonly Card[], owl: Card): number {
  let best = 0
  SUITS.forEach((_, i) => {
    if (inSuit(hand, i, owl) > inSuit(hand, best, owl)) best = i
  })
  return best
}

/** What a card is worth laying now, about 0 to 12. */
export function worth(v: View, c: Card): number {
  const left = v.hand.length - 1
  if (left === 0) return 100
  // An owl fits anything, so it is kept for when nothing else does, or for the end.
  if (isOwl(c)) return v.hand.length <= 2 || v.least <= 1 ? 7 : -4
  const suit = DECK.suitOf(c)
  const same = inSuit(v.hand, suit, c)
  let w = 4 + same * 1.3
  // Cards of its number go on after it, whatever is done with the suit.
  w += v.hand.filter((x) => x !== c && DECK.rankOf(x) === DECK.rankOf(c)).length * 0.8
  switch (powerOf(v.table, c)) {
    case "nap":
    case "gift":
      w += v.next <= 2 ? 5 : 1
      break
    case "echo":
      w += same > 0 ? 3 : -2
      break
    case "flock":
      // Worth waiting for a second feather, unless time is short.
      w += same * 4 - (same === 0 && v.least > 2 ? 3 : 0)
      if (same === left) w = 90
      break
    case "wind":
      w += v.next <= 2 ? 3 : 0
      break
    case null:
      break
  }
  return w
}

export function choose(v: View, mind: Mind, rng: Rng): Move {
  const can = sorted(v.hand).filter((c) => fits(c, v.top, v.suit))
  if (can.length === 0) return v.mayTake ? "take" : "rest"
  // Missed. Having taken one, it looks again and finds something.
  if (v.mayTake && !v.took && !rng.chance(mind.notice)) return "take"
  let best = can[0] as Card
  let most = Number.NEGATIVE_INFINITY
  for (const c of can) {
    const w = worth(v, c) * mind.care + rng.next() * (1 - mind.care) * 10
    if (w > most) {
      most = w
      best = c
    }
  }
  if (!isOwl(best)) return lay(best)
  return lay(best, rng.chance(mind.care) ? bestSuit(v.hand, best) : rng.int(SUITS.length))
}

/** Each step of ease, an owl misses a few more. */
export const eased = (m: Mind, ease: number): Mind => ({ notice: Math.max(0.3, m.notice - ease * 0.07), care: Math.max(0, m.care - ease * 0.08) })

/** The owls at a table as one opponent for `Match`: whoever's seat it is, thinks. `minds[0]` sits at seat 1. */
export const owlsAt = (minds: readonly Mind[], mayTake: (s: State) => boolean): Opponent<State, Move> => ({
  // With more at the table each takes a little less time, so the child waits about as long.
  pace: minds.length === 1 ? [1, 0.7] : minds.length === 2 ? [0.85, 0.5] : [0.75, 0.4],
  patience: 3,
  mind: (s, { rng, ease }) => {
    const move = choose(viewOf(s, mayTake(s)), eased(minds[s.seat - 1] as Mind, ease), rng)
    return { think: () => true, decide: () => move }
  },
})

/** The best card the same reasons know, and what to name with it; `null`: take one. It is always one that can be laid, and one that wins when there is one. */
export function advice(s: State): { readonly card: Card; readonly named: number | null } | null {
  const v = viewOf(s, false, 0)
  const can = sorted(v.hand).filter((c) => fits(c, v.top, v.suit))
  if (can.length === 0) return null
  const card = can.reduce((a, b) => (worth(v, b) > worth(v, a) ? b : a))
  return { card, named: isOwl(card) ? bestSuit(v.hand, card) : null }
}
