// How a card is chosen: by an owl, by the hint, by a simulated child. One set
// of simple reasons, a dial for how well they are followed, and for an owl a
// habit that a child can learn. A mind is given a `View`: its own hand, the
// table, the open cards, and how many cards the others hold, which anyone can
// see. It is never given their cards.

import type { Rng } from "../../../../parts/rng/index.ts"
import type { Opponent } from "../../../../parts/turns/index.ts"
import { type Card, sorted } from "../../../../parts/deck/index.ts"
import { teach } from "../../../../parts/search/teach.ts"
import { DECK, HAND_MOST, isOwl, lay, layable, matesOf, type Move, nextSeat, powerOf, type State, SUITS, type Table, topOf } from "./rules.ts"

export type View = {
  readonly table: Table
  readonly hand: readonly Card[]
  readonly top: Card
  readonly suit: number
  /** What may be taken of the open cards: none with a full hand. */
  readonly open: readonly Card[]
  readonly took: boolean
  /** Whether the stock can be drawn from. */
  readonly mayTake: boolean
  /** Cards held by whoever comes next. */
  readonly next: number
  /** The fewest held by any other. */
  readonly least: number
}
export function viewOf(s: State, mayTake: boolean, seat = s.seat): View {
  const others = s.hands.flatMap((h, i) => (i === seat ? [] : [h.length]))
  return { table: s.table, hand: s.hands[seat] ?? [], top: topOf(s), suit: s.suit, open: (s.hands[seat] ?? []).length < HAND_MOST ? s.open : [], took: s.took, mayTake, next: (s.hands[nextSeat(s, seat)] ?? []).length, least: Math.min(...others) }
}

/**
 * What an owl is known for. Each changes what it lays in a way that shows:
 * `suit`: it lays and names one suit whenever it can. `small`, `big`: its
 * lowest or its highest number first. `eager`: an eight as soon as it has
 * one. `steady`: keeps the suit when it can. `restless`: changes
 * it. `show`: a card that does something at
 * once; `sly`: only when somebody is nearly out. `plain`: none.
 */
export type Habit = { readonly is: "suit"; readonly suit: number } | { readonly is: "small" | "big" | "eager" | "steady" | "restless" | "show" | "sly" | "plain" }
export type Mind = {
  /** How often a card that fits is seen at all. A small owl misses some, and takes one more: that is how it can be beaten. */
  readonly notice: number
  /** How well what is seen is weighed: 0 any card that fits, 1 the best it knows. */
  readonly care: number
  readonly habit?: Habit
  /** How long it takes over a move: 1 as most do. */
  readonly tempo?: number
}

const inSuit = (hand: readonly Card[], suit: number) => hand.filter((c) => !isOwl(c) && DECK.suitOf(c) === suit).length
/** The suit there is most of: what an owl should name. */
export function bestSuit(hand: readonly Card[], owl: Card): number {
  const rest = hand.filter((c) => c !== owl)
  let best = 0
  SUITS.forEach((_, i) => {
    if (inSuit(rest, i) > inSuit(rest, best)) best = i
  })
  return best
}

/** What a card is worth laying now, about -4 to 20; more when it ends the round. */
export function worth(v: View, c: Card): number {
  const mates = matesOf(v.table, v.hand, c)
  const rest = v.hand.filter((x) => x !== c && !mates.includes(x))
  if (rest.length === 0) return 100
  // An owl fits anything, so it is kept for when nothing else does, or for the end.
  if (isOwl(c)) return v.hand.length <= 2 || v.least <= 1 ? 7 : -4
  const suit = DECK.suitOf(c)
  const same = inSuit(rest, suit)
  // Cards gone, and what can follow: the suit it leaves is the suit to come back to.
  let w = 4 + mates.length * 3 + same * 1.3
  if (!v.table.ways.includes("pairs")) w += rest.filter((x) => DECK.rankOf(x) === DECK.rankOf(c)).length * 0.8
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
      if (same === rest.length) w = 90
      break
    case "wind":
      w += v.next <= 2 ? 3 : 0
      break
    case null:
      break
  }
  return w
}
/** What a card is worth taking: one that can be laid at once, then one that goes with what is held. */
export function worthTaking(v: View, c: Card): number {
  const rest = v.hand
  if (isOwl(c)) return 11
  const mates = matesOf(v.table, rest, c).length
  const same = inSuit(rest, DECK.suitOf(c))
  let w = same * 0.9 + mates * 4
  if (layable(v.table, [...rest, c], v.top, v.suit).length > 0) w += 5 + worth({ ...v, hand: [...rest, c] }, c) * 0.25
  if (powerOf(v.table, c) !== null) w += 0.8
  return w
}
/** What the stock is worth, unseen: about what one card in the deck is. */
const UNSEEN = 5

const leans = (v: View, c: Card, habit: Habit | undefined): number => {
  if (!habit) return 0
  switch (habit.is) {
    case "suit":
      return !isOwl(c) && DECK.suitOf(c) === habit.suit ? 9 : 0
    case "small":
      return isOwl(c) ? 0 : (5 - DECK.rankOf(c)) * 3
    case "big":
      return isOwl(c) ? 0 : (DECK.rankOf(c) - 5) * 3
    case "eager":
      return isOwl(c) ? 24 : 0
    case "steady":
      return !isOwl(c) && DECK.suitOf(c) === v.suit ? 12 : 0
    case "restless":
      return !isOwl(c) && DECK.suitOf(c) !== v.suit ? 9 : 0
    case "show":
      return powerOf(v.table, c) ? 12 : 0
    case "sly":
      return powerOf(v.table, c) ? (v.least <= 2 ? 10 : -10) : 0
    case "plain":
      return 0
  }
}

export function choose(v: View, mind: Mind, rng: Rng): Move {
  const can = sorted(layable(v.table, v.hand, v.top, v.suit))
  const takes = v.took ? [] : [...(v.mayTake ? ["take"] : []), ...v.open.map((_, i) => `take${i}`)]
  const noise = () => rng.next() * (1 - mind.care) * 10
  const { habit } = mind
  // Nothing goes; or it was missed. Having taken one, it looks again and finds something.
  if (can.length === 0 || (takes.length > 0 && !rng.chance(mind.notice))) {
    if (takes.length === 0) return "rest"
    let best = takes[0] as Move
    let most = Number.NEGATIVE_INFINITY
    for (const m of takes) {
      const c = m === "take" ? null : (v.open[Number(m.slice(4))] as Card)
      const w = (c === null ? UNSEEN : worthTaking(v, c) + leans(v, c, habit) * 0.6) * mind.care + noise()
      if (w > most) {
        most = w
        best = m
      }
    }
    return best
  }
  let best = can[0] as Card
  let most = Number.NEGATIVE_INFINITY
  for (const c of can) {
    const w = worth(v, c) * mind.care + leans(v, c, habit) + noise()
    if (w > most) {
      most = w
      best = c
    }
  }
  if (!isOwl(best)) return lay(best)
  if (habit?.is === "suit") return lay(best, habit.suit)
  return lay(best, rng.chance(mind.care) ? bestSuit(v.hand, best) : rng.int(SUITS.length))
}

/** Each step of ease, an owl misses a few more. */
export const eased = (m: Mind, ease: number): Mind => ({ ...m, notice: Math.max(0.3, m.notice - ease * 0.07), care: Math.max(0, m.care - ease * 0.08) })

/** The owls at a table as one opponent for `Match`: whoever's seat it is, thinks. `minds[0]` sits at seat 1. */
export const owlsAt = (minds: readonly Mind[], mayTake: (s: State) => boolean): Opponent<State, Move> => ({
  // With more at the table each takes a little less time, so the child waits about as long. A quick owl's own tempo is in `slow`.
  pace: minds.length === 1 ? [0.7, 0.5] : minds.length === 2 ? [0.6, 0.35] : [0.5, 0.3],
  patience: 4,
  mind: (s, { rng, ease }) => {
    const move = choose(viewOf(s, mayTake(s)), eased(minds[s.seat - 1] as Mind, ease), rng)
    return { think: () => true, decide: () => move }
  },
})

export type Advice = { readonly card: Card; readonly named: number | null } | { readonly take: Move }
/** The best the same reasons know: a card to lay, with what to name; or what to take. It can always be done, and it wins when a card can win. */
export function advice(s: State, mayTake: boolean): Advice | null {
  const v = viewOf(s, mayTake, 0)
  const can = sorted(layable(v.table, v.hand, v.top, v.suit))
  if (can.length > 0) {
    const card = can.reduce((a, b) => (worth(v, b) > worth(v, a) ? b : a))
    return { card, named: isOwl(card) ? bestSuit(v.hand, card) : null }
  }
  if (v.took) return null
  let best = mayTake ? { take: "take", w: UNSEEN } : null
  v.open.forEach((c, i) => {
    const w = worthTaking(v, c)
    if (best === null || w > best.w) best = { take: `take${i}`, w }
  })
  return best === null ? null : { take: (best as { take: Move }).take }
}
/** That a card fitted, and it was not seen: the owl finds out as it takes one. */
export const missed = (before: State, m: Move): boolean => m.startsWith("take") && layable(before.table, before.hands[before.seat] ?? [], topOf(before), before.suit).length > 0

/** What the eye may show in a round, and how many turns of the child's own lie between one and the next. */
export const EYE = { most: 3, rest: 2 } as const
/**
 * What the eye shows: something good to do, and not the best while there is a
 * better one to find. Only a card that would win at once is shown for what it
 * is, and an owl only when nothing else goes.
 */
export function shown(s: State, mayTake: boolean, rng: Rng): Advice | null {
  const best = advice(s, mayTake)
  if (best === null) return null
  const v = viewOf(s, mayTake, 0)
  if ("take" in best) return { take: teach([...(mayTake ? [{ move: "take", score: UNSEEN }] : []), ...v.open.map((c, i) => ({ move: `take${i}`, score: worthTaking(v, c) }))], rng, Number.NEGATIVE_INFINITY).move }
  const can = sorted(layable(v.table, v.hand, v.top, v.suit))
  if (worth(v, best.card) >= 90) return best
  const plain = can.filter((c) => !isOwl(c))
  const { move: card } = teach((plain.length > 0 ? plain : can).map((c) => ({ move: c, score: worth(v, c) })), rng, Number.NEGATIVE_INFINITY)
  return { card, named: isOwl(card) ? bestSuit(v.hand, card) : null }
}
