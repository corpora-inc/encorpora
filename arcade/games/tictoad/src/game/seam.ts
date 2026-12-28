// What a game earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { stream } from "../../../../parts/rng/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { afterMatch, easeOf } from "../../../../parts/turns/index.ts"
import { type Item, itemKey, Rack } from "../../../../parts/wardrobe/index.ts"
import { type Pebble, PEBBLES, pebbleBit, pebblesFor } from "../core/pebbles.ts"
import { guestsAt } from "../core/guests.ts"
import { easeFor, FLIES, MOON, MOON_BOARDS, moonKind, PondGame, PONDS, stopsIn } from "../core/ponds.ts"
import { fliesAt, GAMES, lostTo, mothsAt, pondOpen, SAVE, type SaveData } from "../save.ts"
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
  /** Shared, and half of a step toward the next firefly is there. */
  readonly half: boolean
  /** Every way it was won, and those of them never done at this pond before. */
  readonly ways: readonly Pebble[]
  readonly waysHere: readonly Pebble[]
  /** The way it was won, if it is a new one. */
  readonly pebble: Pebble | null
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
    s.pond = pond
    const kept = this.left(pond)
    const back = kept && PondGame.from(pond, kept.first, flies, kept.match)
    if (back) return back
    if (pond === MOON) {
      const kind = this.dealt()
      while (moonKind(seed) !== kind) seed = (seed + 1) >>> 0
    }
    return PondGame.open(pond, s.led[pond] === 1 ? 2 : 1, flies, { seed, ease: easeFor(easeOf(s.lost, (PONDS[pond] as { id: string }).id), s.dry) })
  }
  /** The Moon Pond's next board: each of them once before any comes again, and never the same twice running. */
  private dealt(): number {
    const s = this.save
    const [last, ...rest] = s.deal
    if (rest.length === 0) {
      rest.push(...stream(s.games, "deal").shuffle([...MOON_BOARDS.keys()]))
      if (rest[0] === last) rest.push(rest.shift() as number)
    }
    s.deal = rest
    void this.store()
    return rest[0] as number
  }
  private left(pond: number) {
    return this.save.left.find((k) => k.pond === pond)
  }
  /** After each move: the game is there whenever the child comes back. */
  keep(m: PondGame): void {
    if (m.match.over !== null || m.match.moves.length === 0) return
    this.save.left = GAMES.put(this.save.left, { pond: m.pond, first: m.first, match: m.match.data() })
    void this.store()
  }
  /** Start again: the game in hand is let go, and counts as nothing. */
  drop(pond: number): void {
    const one = this.left(pond)
    if (!one) return
    this.save.left = GAMES.drop(this.save.left, one)
    void this.store()
  }
  /** What has come and not been told, as the card tells it: struck off by what was drawn. */
  told(list: readonly string[]): void {
    this.save.news = this.save.news.filter((x) => !list.includes(x))
    void this.store()
  }
  /** A board of the Moon Pond, seen for the first time. */
  newMoon(m: PondGame): boolean {
    const bit = 1 << moonKind(m.seed)
    if (m.pond !== MOON || (this.save.moons & bit) !== 0) return false
    this.save.moons |= bit
    void this.store()
    return true
  }

  /** The last move is made: all that the game earned, at once (`win`). The card comes later and only shows it. */
  finish(m: PondGame): Result {
    const s = this.save
    const { pond } = m
    const winner = m.board.winner as 1 | 2 | 3
    const had = { flies: fliesAt(s, pond), moths: mothsAt(s, pond), open: PONDS.map((_, i) => pondOpen(s, i)), looks: WARDROBE.keys(s, this.owned()), pebbles: s.pebbles, guests: guestsAt(s.games) }
    const left = this.left(pond)
    if (left) s.left = GAMES.drop(s.left, left)
    s.games += 1
    // One a game, the rarest it earned: a page to fill slowly.
    const earned = pebblesFor(m.board, m.match.moves, lostTo(s, pond))
    const pebbles = PEBBLES.map((p) => p.id).filter((p) => earned.includes(p) && (had.pebbles & pebbleBit(p)) === 0).slice(-1)
    for (const p of pebbles) s.pebbles |= pebbleBit(p)
    const waysHere = earned.filter((p) => ((s.ways[pond] ?? 0) & pebbleBit(p)) === 0)
    for (const p of waysHere) s.ways[pond] = (s.ways[pond] ?? 0) | pebbleBit(p)
    if (winner === 1) s.wins[pond] = (s.wins[pond] ?? 0) + 1
    if (winner === 3) s.shares[pond] = (s.shares[pond] ?? 0) + 1
    s.ties[pond] = winner === 3 ? Math.min(99, (s.ties[pond] ?? 0) + 1) : 0
    // Every loss eases the toad for the next one, whoever lost it and however; a win takes one back, but not a win
    // in which one of its rows was stopped: a toad that was seen through stays as sleepy as it was.
    // Two shared in a row ease the toad as a loss does: nobody is getting anywhere.
    afterMatch(s.lost, (PONDS[pond] as { id: string }).id, winner === 1 ? (stopsIn(m) > 0 ? "draw" : "won") : winner === 2 || (winner === 3 && (s.ties[pond] ?? 0) % 2 === 0) ? "lost" : "draw")
    // One who has lost a few there and did stop a row gets a step more: that is a child finding out how it is done.
    if (winner === 2 && stopsIn(m) > 0 && lostTo(s, pond) > 2) afterMatch(s.lost, (PONDS[pond] as { id: string }).id, "lost")
    s.dry = winner === 1 ? 0 : s.dry + 1
    s.led[pond] = winner === 1 ? 1 : winner === 2 ? 0 : m.first === 1 ? 1 : 0
    if (pond === MOON) {
      s.run = winner === 2 ? 0 : s.run + 1
      s.best = Math.max(s.best, s.run)
    }
    const flies = fliesAt(s, pond)
    s.news.push(
      ...PONDS.flatMap((_, i) => (!had.open[i] && pondOpen(s, i) ? [`pond:${i}`] : [])),
      ...(flies >= FLIES && had.flies < FLIES ? [`trick:${pond}`] : []),
      ...pebbles.map((p) => `pebble:${p}`),
      ...guestsAt(s.games).filter((g) => !had.guests.includes(g)).map((g) => `guest:${g}`),
      ...WARDROBE.items.filter((i) => WARDROBE.has(s, i, this.owned()) && !had.looks.has(itemKey(i))).map((i) => `look:${itemKey(i)}`),
    )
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
    return { pond, winner, ways: earned, waysHere, flies, newFly: flies > had.flies, moths: mothsAt(s, pond), newMoth: mothsAt(s, pond) > had.moths, half: winner === 3 && (s.shares[pond] ?? 0) % 2 === 1, pebble: pebbles[0] ?? null }
  }

  /** Open the basket on the card: a problem, and what it gives, given on the answer. */
  openBasket(): Promise<BasketAnswer | null> {
    return this.askFor("chest", { right: () => this.rack.gift(), wrong: () => null })
  }
}
