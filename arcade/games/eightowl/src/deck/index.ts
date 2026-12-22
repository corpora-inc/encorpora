// A deck of cards, and nothing of any one game: what a card is, a shuffle, a
// deal, a stock that is made again from what was played. Pure: chance comes
// from the `Rng` it is given. Written to be cut out as `arcade/parts/deck`.
//
// A card is one number, so a hand is a list of numbers and goes in a save.

import type { Rng } from "../../../../parts/rng/index.ts"

export type Card = number
export type Deck = {
  readonly suits: number
  /** Ranks count from 1. */
  readonly ranks: number
  readonly suitOf: (c: Card) => number
  readonly rankOf: (c: Card) => number
  readonly card: (suit: number, rank: number) => Card
  /** Every card once, suit by suit. */
  readonly all: readonly Card[]
}

export function defineDeck(suits: number, ranks: number): Deck {
  return {
    suits,
    ranks,
    suitOf: (c) => Math.floor(c / ranks),
    rankOf: (c) => (c % ranks) + 1,
    card: (suit, rank) => suit * ranks + rank - 1,
    all: Array.from({ length: suits * ranks }, (_, i) => i),
  }
}

/** One card each, round and round, as a hand deals. The rest is the stock; its last card is on top. */
export function deal(cards: readonly Card[], hands: number, each: number): { readonly hands: readonly (readonly Card[])[]; readonly stock: readonly Card[] } {
  if (hands * each > cards.length) throw new Error(`deck: ${hands} hands of ${each} from ${cards.length} cards`)
  const stock = [...cards]
  const out: Card[][] = Array.from({ length: hands }, () => [])
  for (let i = 0; i < hands * each; i++) (out[i % hands] as Card[]).push(stock.pop() as Card)
  return { hands: out, stock }
}

export type Piles = { readonly stock: readonly Card[]; /** Face up; the last is the one to match. */ readonly pile: readonly Card[] }

/** The top of the stock. With none left, what was played is shuffled and turned over, all but the top card. `card`: `null` when there is truly nothing to draw. */
export function draw(piles: Piles, rng: () => Rng): Piles & { readonly card: Card | null; readonly turned: boolean } {
  let { stock, pile } = piles
  let turned = false
  if (stock.length === 0 && pile.length > 1) {
    stock = rng().shuffle(pile.slice(0, -1))
    pile = pile.slice(-1)
    turned = true
  }
  const card = stock.at(-1)
  return card === undefined ? { stock, pile, card: null, turned } : { stock: stock.slice(0, -1), pile, card, turned }
}

/** By suit, then by rank: how a hand is held, so that a card keeps its place as others come and go. */
export const sorted = (hand: readonly Card[]): Card[] => [...hand].sort((a, b) => a - b)
