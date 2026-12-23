// The rules. Match the top card by its suit or its number; an owl (the eight)
// goes on anything and names the suit to come; with nothing to play, take one
// card; first with an empty wing wins. Two ways to play come later: two cards
// lie open beside the stock to take from, and cards of one number go together. Pure: a state is never changed, and all
// chance is from the seed.
//
// Two to four play. `arcade/parts/turns` has two sides, so the child is side 0
// and every owl is side 1: a side may move many times running, and `seat` says
// which of the owls it is.

import { stream } from "../../../../parts/rng/index.ts"
import type { Side, TurnRules } from "../../../../parts/turns/index.ts"
import { type Card, deal, defineDeck, draw } from "../../../../parts/deck/index.ts"

export const SUITS = ["moon", "acorn", "feather", "mushroom"] as const
export const DECK = defineDeck({ suits: SUITS, ranks: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] })
export type SuitName = (typeof SUITS)[number]
export const OWL = 8
export const HAND = 5
/** As many as a wing holds, and a phone can show: past it a turn goes by with nothing taken. */
export const HAND_MOST = 12

/** What some numbers do, at the tables that play so. Each is drawn on its card. */
export const POWERS = {
  /** The next player dozes through a turn. */
  nap: 5,
  /** The next player takes two cards, and then has their turn. */
  gift: 2,
  /** Play goes the other way round. Three or four play. */
  wind: 7,
  /** Whoever laid it goes again. */
  echo: 1,
  /** Every other card of its suit in the same hand flies off with it. */
  flock: 9,
} as const
export type Power = keyof typeof POWERS
export const POWER_LIST = Object.keys(POWERS) as Power[]

/** How the table is played, beyond the plain game. */
export const WAYS = ["open", "pairs", "steps", "ball", "light", "bell"] as const
/**
 * `open`: two cards lie face up beside the stock, and one of them may be taken
 * instead. `pairs`: all of a number are laid together, the one that was chosen
 * on top. The rest are a house's own rule, one at a table at the most:
 * `steps`: one number up or down goes too. `ball`: a card laid on its own
 * number throws a snowball, and the next takes one. `light`: a lantern shines on
 * one suit, whose cards go on anything, and moves on with every card laid.
 * `bell`: an eight cannot be the last card.
 */
export type Way = (typeof WAYS)[number]
export const HOUSE = ["steps", "ball", "light", "bell"] as const satisfies readonly Way[]
export type House = (typeof HOUSE)[number]
export const isHouse = (w: Way): w is House => (HOUSE as readonly Way[]).includes(w)
export const OPEN = 2

export type Table = { /** Owls against the child, 1 to 3. */ readonly owls: number; readonly powers: readonly Power[]; readonly ways: readonly Way[] }

/** What the last move did, in order, for a screen to show. */
export type Happened =
  | { readonly what: "lay"; readonly seat: number; readonly card: Card; /** Of its number, laid with it, under it. */ readonly mates: readonly Card[]; /** Of its suit, flown off with it. */ readonly flock: readonly Card[]; readonly named: number | null }
  | { readonly what: "take"; readonly seat: number; readonly cards: readonly Card[]; readonly gift: boolean; readonly turned: boolean; /** Which of the open cards it was; `null`: from the stock. */ readonly open: number | null }
  | { readonly what: "nap" | "echo" | "rest" | "keep"; readonly seat: number }
  | { readonly what: "wind" }
  | { readonly what: "ball"; readonly seat: number }

export type State = {
  readonly table: Table
  readonly seed: number
  /** The child's first. */
  readonly hands: readonly (readonly Card[])[]
  readonly stock: readonly Card[]
  readonly pile: readonly Card[]
  /** Face up beside the stock, where the table is played so. */
  readonly open: readonly Card[]
  /** The suit to match: the top card's, or the one an owl named. */
  readonly suit: number
  /** The suit the lantern shines on; -1 where there is none. */
  readonly lit: number
  readonly seat: number
  readonly way: 1 | -1
  /** The one to move has taken a card this turn. */
  readonly took: boolean
  /** Turns running in which nobody could do anything. */
  readonly stuck: number
  /** The owls that have held back: each may once in a round. */
  readonly kept: readonly number[]
  /** Times the pile was turned over: each shuffle has chance of its own. */
  readonly turned: number
  readonly happened: readonly Happened[]
}

/** "c12" lays card 12; "c7>2" lays an owl and names suit 2; "take" one from the stock, or "take0" and "take1" an open one; "keep": an owl that took one lays none; "rest": nothing can be done. */
export type Move = string
export const lay = (card: Card, named: number | null = null): Move => (named === null ? `c${card}` : `c${card}>${named}`)
export function readMove(m: Move): { readonly card: Card; readonly named: number | null } | null {
  const hit = /^c(\d+)(?:>(\d))?$/.exec(m)
  return hit ? { card: Number(hit[1]), named: hit[2] === undefined ? null : Number(hit[2]) } : null
}

export const isOwl = (c: Card): boolean => DECK.rankOf(c) === OWL
export const powerOf = (table: Table, c: Card): Power | null => table.powers.find((p) => POWERS[p] === DECK.rankOf(c)) ?? null
export const topOf = (s: { readonly pile: readonly Card[] }): Card => s.pile.at(-1) as Card
/** An owl on the pile is matched by the suit it named, and by no number. */
export const fits = (c: Card, top: Card, suit: number): boolean => isOwl(c) || DECK.suitOf(c) === suit || (!isOwl(top) && DECK.rankOf(c) === DECK.rankOf(top))
/** What is laid with a card: the rest of its number, where the table is played so. Owls go one at a time. */
export const matesOf = (table: Table, hand: readonly Card[], c: Card): Card[] => (table.ways.includes("pairs") && !isOwl(c) ? hand.filter((x) => x !== c && DECK.rankOf(x) === DECK.rankOf(c)) : [])
/** The same, with the house's own rule. */
export const goes = (table: Table, hand: readonly Card[], c: Card, top: Card, suit: number, lit: number): boolean => {
  if (isOwl(c)) return hand.length > 1 || !table.ways.includes("bell")
  if (fits(c, top, suit) || DECK.suitOf(c) === lit) return true
  return table.ways.includes("steps") && !isOwl(top) && Math.abs(DECK.rankOf(c) - DECK.rankOf(top)) === 1
}
/** What of a hand can be laid: what fits, and what goes with something that does. */
export const layable = (table: Table, hand: readonly Card[], top: Card, suit: number, lit = -1): Card[] => hand.filter((c) => goes(table, hand, c, top, suit, lit) || matesOf(table, hand, c).some((x) => goes(table, hand, x, top, suit, lit)))
export const playable = (s: State, seat = s.seat): Card[] => layable(s.table, s.hands[seat] ?? [], topOf(s), s.suit, s.lit)
export const nextSeat = (s: State, from = s.seat, way = s.way): number => (from + way + s.hands.length) % s.hands.length
const room = (s: State): boolean => (s.hands[s.seat] as readonly Card[]).length < HAND_MOST
const canTake = (s: State): boolean => room(s) && (s.stock.length > 0 || s.pile.length > 1)

/** The first table: two cards open and nothing more to know. */
const isFirst = (table: Table): boolean => table.ways.includes("open") && !table.ways.includes("pairs")
/** Cards dealt to a seat: at the first table four to the child and five to the owl, so that a first round is a short one and kind; one more to each in the two last houses, where they go fast. */
export const handOf = (table: Table, seat: number): number => HAND + (table.ways.includes("light") || table.ways.includes("bell") ? 1 : isFirst(table) && seat === 0 ? -1 : 0)
/**
 * The owl of the first table has a wing with at least three little ones, of its
 * five: what it is known for shows from the first round. It gains nothing by it,
 * and its number of cards stands beside it.
 */
function fondOfLittle(hand: Card[], stock: Card[]): void {
  const little = (c: Card) => DECK.rankOf(c) <= 3
  while (hand.filter(little).length < 3) {
    const out = hand.findIndex((c) => !little(c) && !isOwl(c))
    const from = stock.findIndex(little)
    if (out < 0 || from < 0) return
    const [has, gets] = [hand[out] as Card, stock[from] as Card]
    hand[out] = gets
    stock[from] = has
  }
}
export function start(table: Table, seed: number): State {
  const cards = stream(seed, "deal").shuffle([...DECK.all])
  const { hands: dealt, stock: under } = deal(cards, table.owls + 1, handOf(table, 1))
  // What the child is not dealt goes back under the rest.
  const spare = (dealt[0] as readonly Card[]).slice(handOf(table, 0))
  const hands = dealt.map((h, seat) => h.slice(0, handOf(table, seat)))
  const stock = [...spare, ...under]
  if (isFirst(table)) fondOfLittle(hands[1] as Card[], stock)
  // The first card up is a plain one: nobody is met by a trick.
  // With every power on and four at the table the plain ones may all be dealt: then one that does nothing by lying here.
  const plain = stock.findLastIndex((c) => !isOwl(c) && powerOf(table, c) === null)
  const at = plain >= 0 ? plain : stock.findLastIndex((c) => !isOwl(c))
  const first = stock[at] as Card
  const rest = stock.filter((_, i) => i !== at)
  const open = table.ways.includes("open") ? rest.splice(-OPEN) : []
  return { table, seed, hands, stock: rest, open, pile: [first], suit: DECK.suitOf(first), lit: table.ways.includes("light") ? (DECK.suitOf(first) + 2) % SUITS.length : -1, seat: 0, way: 1, took: false, stuck: 0, kept: [], turned: 0, happened: [] }
}

/** The most cards an owl holds back with. */
export const KEEPS = 6
const mayKeep = (s: State): boolean => !s.kept.includes(s.seat) && (s.hands[s.seat] as readonly Card[]).length <= KEEPS
/** Before it takes one: whether this owl could still end the turn with none laid. */
export const mayWait = (s: State, seat = s.seat): boolean => seat !== 0 && !s.kept.includes(seat) && (s.hands[seat] as readonly Card[]).length + (s.took ? 0 : 1) <= KEEPS

export function moves(s: State): readonly Move[] {
  if (winner(s) !== null) return []
  const list = playable(s).flatMap((c) => (isOwl(c) ? SUITS.map((_, i) => lay(c, i)) : [lay(c)]))
  if (!s.took && room(s)) {
    if (canTake(s)) list.push("take")
    list.push(...s.open.map((_, i) => `take${i}`))
  }
  // An owl that waits for its own thing may take a card and lay none: with a small wing, and once in a round. A child is never asked to.
  if (s.took && s.seat !== 0 && list.length > 0 && mayKeep(s)) list.push("keep")
  return list.length > 0 ? list : ["rest"]
}

type Taken = { readonly hands: State["hands"]; readonly stock: State["stock"]; readonly pile: State["pile"]; readonly turned: number; readonly cards: readonly Card[]; readonly again: boolean }
function take(s: State, seat: number, n: number): Taken {
  let { stock, pile, turned } = s
  const cards: Card[] = []
  let again = false
  while (cards.length < n && (s.hands[seat] as readonly Card[]).length + cards.length < HAND_MOST) {
    const got = draw({ stock, pile }, () => stream(s.seed, `again ${turned}`))
    stock = got.stock
    pile = got.pile
    if (got.turned) {
      turned += 1
      again = true
    }
    if (got.card === null) break
    cards.push(got.card)
  }
  return { hands: s.hands.map((h, i) => (i === seat ? [...h, ...cards] : h)), stock, pile, turned, cards, again }
}

export function play(s: State, m: Move): State {
  const { seat } = s
  if (m === "keep") return { ...s, seat: nextSeat(s), took: false, stuck: 0, kept: [...s.kept, seat], happened: [{ what: "keep", seat }] }
  if (m === "rest") return { ...s, seat: nextSeat(s), took: false, stuck: s.stuck + 1, happened: [{ what: "rest", seat }] }
  if (m.startsWith("take")) {
    const from = m === "take" ? null : Number(m.slice(4))
    let next: State
    if (from === null) {
      const { cards, again, ...rest } = take(s, seat, 1)
      next = { ...s, ...rest, took: true, stuck: 0, happened: [{ what: "take", seat, cards, gift: false, turned: again, open: null }] }
    } else {
      const card = s.open[from] as Card
      // The next from the stock is turned up in its place, or its place stays empty.
      const got = draw(s, () => stream(s.seed, `again ${s.turned}`))
      const open = got.card === null ? s.open.filter((_, i) => i !== from) : s.open.map((c, i) => (i === from ? (got.card as Card) : c))
      next = { ...s, hands: s.hands.map((h, i) => (i === seat ? [...h, card] : h)), stock: got.stock, pile: got.pile, open, turned: s.turned + (got.turned ? 1 : 0), took: true, stuck: 0, happened: [{ what: "take", seat, cards: [card], gift: false, turned: got.turned, open: from }] }
    }
    // What was taken fits: it may be laid at once. If not, the turn goes on.
    return playable(next).length > 0 ? next : { ...next, took: false, seat: nextSeat(s) }
  }
  const what = readMove(m)
  if (!what) throw new Error(`eightowl: "${m}" is not a move`)
  const { card, named } = what
  const power = powerOf(s.table, card)
  const suit = named ?? DECK.suitOf(card)
  const mates = matesOf(s.table, s.hands[seat] as readonly Card[], card)
  const hand = (s.hands[seat] as readonly Card[]).filter((c) => c !== card && !mates.includes(c))
  const flock = power === "flock" ? hand.filter((c) => DECK.suitOf(c) === suit && !isOwl(c)) : []
  const left = hand.filter((c) => !flock.includes(c))
  const happened: Happened[] = [{ what: "lay", seat, card, mates, flock, named }]
  let next: State = { ...s, hands: s.hands.map((h, i) => (i === seat ? left : h)), pile: [...s.pile, ...mates, ...flock, card], suit, lit: s.lit < 0 ? -1 : (s.lit + 1) % SUITS.length, took: false, stuck: 0, happened }
  if (left.length === 0) return next
  const way = power === "wind" && s.hands.length > 2 ? (-s.way as 1 | -1) : s.way
  if (way !== s.way) happened.push({ what: "wind" })
  let to = nextSeat(s, seat, way)
  if (power === "echo") {
    happened.push({ what: "echo", seat })
    to = seat
  } else if (power === "nap") {
    happened.push({ what: "nap", seat: to })
    to = nextSeat(s, to, way)
  } else if (power === "gift") {
    const { cards, again, ...rest } = take(next, to, 2)
    next = { ...next, ...rest }
    if (cards.length > 0) happened.push({ what: "take", seat: to, cards, gift: true, turned: again, open: null })
  }
  // A snowball, for whoever is next now.
  if (s.table.ways.includes("ball") && power !== "gift" && to !== seat && DECK.rankOf(card) === DECK.rankOf(topOf(s))) {
    const { cards, again, ...rest } = take(next, to, 1)
    next = { ...next, ...rest }
    if (cards.length > 0) happened.push({ what: "ball", seat: to }, { what: "take", seat: to, cards, gift: true, turned: again, open: null })
  }
  return { ...next, way, seat: to }
}

/** The seat that won; "draw": nobody could move, and the fewest cards were shared; `null`: it goes on. */
export function winner(s: State): number | "draw" | null {
  const out = s.hands.findIndex((h) => h.length === 0)
  if (out >= 0) return out
  if (s.stuck < s.hands.length) return null
  const least = Math.min(...s.hands.map((h) => h.length))
  const held = s.hands.flatMap((h, i) => (h.length === least ? [i] : []))
  return held.length === 1 ? (held[0] as number) : "draw"
}
export const sideOf = (seat: number): Side => (seat === 0 ? 0 : 1)

export const rulesFor = (table: Table): TurnRules<State, Move> => ({
  start: (seed) => start(table, seed),
  turn: (s) => sideOf(s.seat),
  moves,
  play,
  over: (s) => {
    const w = winner(s)
    return w === null || w === "draw" ? w : sideOf(w)
  },
})
