// What a game earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { afterMatch, easeOf } from "../../../../parts/turns/index.ts"
import { type Item, itemKey, Rack } from "../../../../parts/wardrobe/index.ts"
import { type Pebble, PEBBLES, pebbleBit, pebblesFor } from "../core/pebbles.ts"
import { MOON, PondGame, PONDS } from "../core/ponds.ts"
import { fliesAt, lostTo, mothsAt, pondOpen, SAVE, type SaveData } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Games between baskets. */
export const BASKET_EVERY = 4
export type Shelf = "bloom" | "hat"
export type Look = Item<Shelf, "wins" | "fireflies" | "games" | "pebbles">
/** What a basket gave: a look, or nothing. */
export type BasketAnswer = Granted<Look | null>

/** What a finished game brought. The card shows it; it is kept already. */
export type Result = {
  readonly pond: number
  /** 1 the child, 2 the toad, 3 shared. */
  readonly winner: 1 | 2 | 3
  /** Fireflies in this pond's lantern now, and whether one came just now. */
  readonly flies: number
  readonly newFly: boolean
  /** Silver moths there now, and whether one came just now. */
  readonly moths: number
  readonly newMoth: boolean
  readonly pebbles: readonly Pebble[]
  readonly opened: number | null
  readonly looks: readonly Look[]
}

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { games: 0, wins: 0, flies: 0, pebbles: 0 }
  readonly rack: Rack<SaveData, Shelf, "wins" | "fireflies" | "games" | "pebbles">
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "tictoad", save: SAVE, offers: { chest: { every: BASKET_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  /** A new game at a pond, or the one left there. */
  open(pond: number, seed: number): PondGame {
    const s = this.save
    const flies = fliesAt(s, pond)
    const left = s.game?.pond === pond ? PondGame.from(pond, s.game.first, flies, s.game.match) : null
    if (left) return left
    s.pond = pond
    return PondGame.open(pond, s.led[pond] === 1 ? 2 : 1, flies, { seed, ease: easeOf(s.lost, (PONDS[pond] as { id: string }).id) })
  }
  /** After each move: the game is there whenever the child comes back. */
  keep(m: PondGame): void {
    if (m.match.over !== null || m.match.moves.length === 0) return
    this.save.game = { pond: m.pond, first: m.first, match: m.match.data() }
    void this.store()
  }
  /** Start again: the game in hand is let go, and counts as nothing. */
  drop(): void {
    if (this.save.game === null) return
    this.save.game = null
    void this.store()
  }

  /** The last move is made: all that the game earned, at once (`win`). The card comes later and only shows it. */
  finish(m: PondGame): Result {
    const s = this.save
    const { pond } = m
    const winner = m.board.winner as 1 | 2 | 3
    const had = { flies: fliesAt(s, pond), moths: mothsAt(s, pond), open: PONDS.map((_, i) => pondOpen(s, i)), looks: WARDROBE.keys(s, this.owned()), pebbles: s.pebbles }
    s.game = null
    s.games += 1
    // One a game, the rarest it earned: a page to fill slowly.
    const earned = pebblesFor(m.board, m.match.moves, lostTo(s, pond))
    const pebbles = PEBBLES.map((p) => p.id).filter((p) => earned.includes(p) && (had.pebbles & pebbleBit(p)) === 0).slice(-1)
    for (const p of pebbles) s.pebbles |= pebbleBit(p)
    if (winner === 1) s.wins[pond] = (s.wins[pond] ?? 0) + 1
    afterMatch(s.lost, (PONDS[pond] as { id: string }).id, winner === 1 ? "won" : winner === 2 ? "lost" : "draw")
    s.led[pond] = winner === 1 ? 1 : winner === 2 ? 0 : m.first === 1 ? 1 : 0
    if (pond === MOON) {
      s.run = winner === 2 ? 0 : s.run + 1
      s.best = Math.max(s.best, s.run)
    }
    const flies = fliesAt(s, pond)
    const opened = PONDS.findIndex((_, i) => !had.open[i] && pondOpen(s, i))
    const looks = WARDROBE.items.filter((i) => WARDROBE.has(s, i, this.owned()) && !had.looks.has(itemKey(i)))
    this.visit.games += 1
    this.visit.wins += winner === 1 ? 1 : 0
    this.visit.flies += flies - had.flies
    this.visit.pebbles += pebbles.length
    void this.store()
    this.report("game-over", { pond: pond + 1, result: winner === 1 ? "won" : winner === 2 ? "lost" : "shared" })
    this.endRound(winner === 1 ? 1 : 0)
    this.rested()
    // A basket with nothing left to give is not offered.
    if (WARDROBE.nextGift(s, this.owned())) this.offer("chest")
    return { pond, winner, flies, newFly: flies > had.flies, moths: mothsAt(s, pond), newMoth: mothsAt(s, pond) > had.moths, pebbles, opened: opened < 0 ? null : opened, looks }
  }

  /** Open the basket on the card: a problem, and what it gives, given on the answer. */
  openBasket(): Promise<BasketAnswer | null> {
    return this.askFor("chest", { right: () => this.rack.gift(), wrong: () => null })
  }
}
