// Cards, and nothing of any one game: a deck a game names itself, a shuffle
// and a deal from a seed, piles and hands, and what each player may see.
// `./hand.ts` lays a hand out on a screen and takes the finger and the keys.
//
//   `defineDeck`   suits and ranks by your own names
//   `deal`, `draw`, `sorted`
//                  for a game that keeps its own state
//   `Table`        named piles, some cards face down, and moves between them;
//                  `writeMove`, `readMove` for a `Match` in ../turns
//   `seenBy`, `guess`
//                  what one player can see, and a fair guess at the rest
//
// A card is a number, so a hand is a list of numbers and goes in a save. No
// state is ever changed: a move makes a new table. So a take-back is the table
// before, and a game put down is its seed and its moves: play it through
// `Match` (../turns), with `null` for the opponent in a patience.

import type { Rng } from "../rng/index.ts"

export * from "./hand.ts"

export type Card = number
/** A card that is there and cannot be seen. */
export const HIDDEN: Card = -1

export type Deck<Suit extends string = string, Rank extends string = string> = {
  readonly suits: readonly Suit[]
  readonly ranks: readonly Rank[]
  /** From 0, in the order named; -1 for an extra. */
  readonly suitOf: (c: Card) => number
  /** From 1, in the order named; 0 for an extra. */
  readonly rankOf: (c: Card) => number
  readonly suitName: (c: Card) => Suit | null
  readonly rankName: (c: Card) => Rank | null
  /** The extra's name, for a card of no suit. */
  readonly extraName: (c: Card) => string | null
  /** `rank` from 1. `copy` from 0, where there is more than one of each. */
  readonly card: (suit: number, rank: number, copy?: number) => Card
  /** Every card once, suit by suit, the extras last. */
  readonly all: readonly Card[]
}

/** The names are yours: moons and acorns, one to nine, two of each if you like, and extras of no suit (a joker, a storm). */
export function defineDeck<const Suit extends string, const Rank extends string>(spec: { readonly suits: readonly Suit[]; readonly ranks: readonly Rank[]; readonly copies?: number; readonly extras?: readonly string[] }): Deck<Suit, Rank> {
  const { suits, ranks, copies = 1, extras = [] } = spec
  for (const [what, names] of [["suit", suits], ["rank", ranks], ["extra", extras]] as const) if (new Set<string>(names).size !== names.length) throw new Error(`deck: two ${what}s have one name`)
  if (suits.length < 1 || ranks.length < 1 || !Number.isInteger(copies) || copies < 1) throw new Error("deck: a deck needs a suit, a rank and a copy of each")
  const one = suits.length * ranks.length
  const plain = one * copies
  const isPlain = (c: Card) => c >= 0 && c < plain
  const suitOf = (c: Card) => (isPlain(c) ? Math.floor((c % one) / ranks.length) : -1)
  const rankOf = (c: Card) => (isPlain(c) ? (c % ranks.length) + 1 : 0)
  return {
    suits,
    ranks,
    suitOf,
    rankOf,
    suitName: (c) => suits[suitOf(c)] ?? null,
    rankName: (c) => ranks[rankOf(c) - 1] ?? null,
    extraName: (c) => extras[c - plain] ?? null,
    card: (suit, rank, copy = 0) => {
      const c = copy * one + suit * ranks.length + rank - 1
      if (suit < 0 || suit >= suits.length || rank < 1 || rank > ranks.length || copy < 0 || copy >= copies) throw new Error(`deck: there is no card ${rank} of suit ${suit}, copy ${copy}`)
      return c
    },
    all: Array.from({ length: plain + extras.length }, (_, i) => i),
  }
}

/** By suit, then by rank: how a hand is held, so that a card keeps its place as others come and go. */
export const sorted = (hand: readonly Card[]): Card[] => [...hand].sort((a, b) => a - b)

/** One card each, round and round. The rest is the stock; its last card is the top. `cards` is shuffled already: `rng.shuffle([...deck.all])`. */
export function deal(cards: readonly Card[], hands: number, each: number): { readonly hands: readonly (readonly Card[])[]; readonly stock: readonly Card[] } {
  if (hands * each > cards.length) throw new Error(`deck: ${hands} hands of ${each} from ${cards.length} cards`)
  const stock = [...cards]
  const out: Card[][] = Array.from({ length: hands }, () => [])
  for (let i = 0; i < hands * each; i++) (out[i % hands] as Card[]).push(stock.pop() as Card)
  return { hands: out, stock }
}

/** The top of the stock. With none left, what was played is shuffled and turned over, all but its top card. `card` is `null` when there is truly nothing to draw. */
export function draw(piles: { readonly stock: readonly Card[]; readonly pile: readonly Card[] }, rng: () => Rng): { readonly stock: readonly Card[]; readonly pile: readonly Card[]; readonly card: Card | null; readonly turned: boolean } {
  let { stock, pile } = piles
  const turned = stock.length === 0 && pile.length > 1
  if (turned) {
    stock = rng().shuffle(pile.slice(0, -1))
    pile = pile.slice(-1)
  }
  return { stock: stock.slice(0, -1), pile, card: stock.at(-1) ?? null, turned }
}

// ─── A table of piles ────────────────────────────────────────────────────────

/** The last card is the top one, and the first `down` of them lie face down. */
export type Pile = { readonly cards: readonly Card[]; readonly down: number }
/** Piles by name: "stock", "pile", "hand0". Whose they are and what may go where is the game's. */
export type Table<P extends string> = { readonly [K in P]: Pile }

export const pileOf = (cards: readonly Card[] = [], down = 0): Pile => ({ cards, down: Math.min(down, cards.length) })
export const topOf = (pile: Pile): Card | null => pile.cards.at(-1) ?? null

export type CardMove<P extends string> = {
  readonly from: P
  readonly to: P
  /** So many from the top, together and in order. */
  readonly count?: number
  /** Or one card, from wherever in the pile it lies: a hand. */
  readonly card?: Card
}
/**
 * Cards go from one pile to another. It keeps the cards, not the rules: ask
 * those first. `down`: they are laid face down. A face-down card left on top
 * stays so: turn it with `turnUp` where your game does.
 */
export function carry<P extends string>(table: Table<P>, move: CardMove<NoInfer<P>>, down = false): Table<P> {
  const { from, to, card, count = 1 } = move
  const source = table[from]
  if (from === to) throw new Error(`deck: "${from}" to itself is no move`)
  let taken: readonly Card[]
  let left: Pile
  if (card !== undefined) {
    const at = source.cards.indexOf(card)
    if (at < 0) throw new Error(`deck: card ${card} is not in "${from}"`)
    taken = [card]
    left = { cards: source.cards.filter((_, i) => i !== at), down: source.down - (at < source.down ? 1 : 0) }
  } else {
    if (!Number.isInteger(count) || count < 1 || count > source.cards.length) throw new Error(`deck: ${count} from "${from}", which has ${source.cards.length}`)
    taken = source.cards.slice(-count)
    left = pileOf(source.cards.slice(0, -count), source.down)
  }
  const target = table[to]
  if (down && target.down < target.cards.length) throw new Error(`deck: a card cannot lie face down on a face-up one in "${to}"`)
  return { ...table, [from]: left, [to]: { cards: [...target.cards, ...taken], down: target.down + (down ? taken.length : 0) } }
}
/** The top card face up. The same table when it is already, or there is none. */
export const turnUp = <P extends string>(table: Table<P>, pile: NoInfer<P>): Table<P> => {
  const { cards, down } = table[pile]
  return cards.length > 0 && down === cards.length ? { ...table, [pile]: { cards, down: down - 1 } } : table
}
/** A pile turned over onto an empty one, all but its top `keep`: face down, shuffled if there is an `rng`, else as it lay. */
export function turnOver<P extends string>(table: Table<P>, from: NoInfer<P>, to: NoInfer<P>, keep: number, rng: Rng | null): Table<P> {
  if (table[to].cards.length > 0) throw new Error(`deck: "${to}" is not empty`)
  const { cards } = table[from]
  const cut = Math.max(0, cards.length - keep)
  const over = cards.slice(0, cut).reverse()
  if (rng) rng.shuffle(over)
  return { ...table, [from]: pileOf(cards.slice(cut)), [to]: pileOf(over, over.length) }
}
/** Every card on the table, sorted: the same after every move of an honest game. Hold it with a test. */
export const cardsOn = <P extends string>(table: Table<P>): Card[] => sorted((Object.values(table) as Pile[]).flatMap((p) => p.cards))

// ─── Moves as text, for a match and its save ─────────────────────────────────

/** "stock>hand0", "col3>col5*4", "hand0>pile#17", and what else the game must say after a "!": "hand0>pile#17!2" names a suit. */
export function writeMove<P extends string>(m: CardMove<P>, said = ""): string {
  const text = `${m.from}>${m.to}${m.card !== undefined ? `#${m.card}` : (m.count ?? 1) > 1 ? `*${m.count}` : ""}${said === "" ? "" : `!${said}`}`
  if (!/^[a-z0-9-]+>[a-z0-9-]+(?:#\d+|\*\d+)?(?:![a-z0-9-]+)?$/i.test(text) || text.length > 24) throw new Error(`deck: "${text}" cannot be kept: short names of letters and digits`)
  return text
}
export function readMove<P extends string>(text: string, table: Table<P>): (CardMove<P> & { readonly said: string }) | null {
  const hit = /^([a-z0-9-]+)>([a-z0-9-]+)(?:#(\d+)|\*(\d+))?(?:!([a-z0-9-]+))?$/i.exec(text)
  if (!hit) return null
  const [, from, to, card, count, said = ""] = hit as unknown as [string, P, P, string | undefined, string | undefined, string | undefined]
  if (!Object.hasOwn(table, from) || !Object.hasOwn(table, to)) return null
  return { from, to, said, ...(card !== undefined ? { card: Number(card) } : count !== undefined ? { count: Number(count) } : {}) }
}

// ─── What each may see ───────────────────────────────────────────────────────

/**
 * The table as one player sees it: how many cards are everywhere, but not
 * which, for those face down and for the hands of others (`closed`: every pile
 * only its holder sees; `own`: this player's). Give an opponent's mind this
 * and never the table, and it cannot peek.
 */
export function seenBy<P extends string>(table: Table<P>, closed: readonly NoInfer<P>[], own: NoInfer<P> | null): Table<P> {
  return Object.fromEntries(
    (Object.entries(table) as [P, Pile][]).map(([name, pile]) => {
      const shut = closed.includes(name) && name !== own
      return [name, { cards: pile.cards.map((c, i) => (shut || i < pile.down ? HIDDEN : c)), down: pile.down }]
    }),
  ) as unknown as Table<P>
}
/**
 * A table that could be, from what one player sees: the cards not seen are put
 * in the hidden places by chance. A mind that looks ahead does it on a few of
 * these, and is as much in the dark as a person.
 */
export function guess<P extends string>(seen: Table<P>, deck: { readonly all: readonly Card[] }, rng: Rng): Table<P> {
  const known = new Set((Object.values(seen) as Pile[]).flatMap((p) => p.cards))
  const rest = rng.shuffle(deck.all.filter((c) => !known.has(c)))
  const out = Object.fromEntries((Object.entries(seen) as [P, Pile][]).map(([name, pile]) => [name, { cards: pile.cards.map((c) => (c === HIDDEN ? (rest.pop() ?? HIDDEN) : c)), down: pile.down }])) as unknown as Table<P>
  if ((Object.values(out) as Pile[]).some((p) => p.cards.includes(HIDDEN))) throw new Error("deck: more cards are hidden than the deck has left")
  return out
}
