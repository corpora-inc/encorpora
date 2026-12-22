// What a match does to the save. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { afterMatch, easeOf, Match } from "../../../../parts/turns/index.ts"
import { type Item, Rack } from "../../../../parts/wardrobe/index.ts"
import { rulesOf, seat, type State } from "../core/board.ts"
import { FEATS, featsOf } from "../core/feats.ts"
import { care, opponent, replay, TRYING, wonBy } from "../core/rivals.ts"
import { nextStop, type Stop, stopAt, TOUR } from "../core/tour.ts"
import { going, openKeys, SAVE, type SaveData } from "../save.ts"
import { type Measure, type Shelf, WARDROBE } from "../wardrobe.ts"

/** Matches between offers. */
export const BASKET_EVERY = 3
export type Table = { readonly stop: number; readonly wilds: number; readonly round: number; readonly of: Stop; readonly match: Match<State, number> }
export type Ended = { readonly how: "won" | "lost" | "draw"; readonly mine: number; readonly theirs: number; readonly marks: number; readonly table: Table }
export type BasketAnswer = Granted<Item<Shelf, Measure> | null>

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { games: 0, wins: 0, feathers: 0 }
  readonly rack: Rack<SaveData, Shelf, Measure>
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "flipfinch", save: SAVE, offers: { chest: { every: BASKET_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  /** What Play leads to: the match put down last, else the tour. */
  get next(): number {
    return this.save.going[0]?.stop ?? nextStop(this.save.won, this.save.lostAt)
  }
  isGoing(stop: number): boolean {
    return this.save.going.some((g) => g.stop === stop)
  }
  /** Sit down at a stop: to the match left there, or a new one. */
  sit(stop: number, seed = Math.floor(Math.random() * 2 ** 31)): Table {
    const { save } = this
    const left = save.going.find((g) => g.stop === stop)
    if (left) {
      const of = stopAt(stop, left.wilds, left.round)
      const match = Match.from(rulesOf(of.garden), opponent(of.rival, of.garden), left.match)
      if (match && match.over === null) return { stop, wilds: left.wilds, round: left.round, of, match }
    }
    const of = stopAt(stop, save.wilds, save.games)
    return { stop, wilds: save.wilds, round: save.games, of, match: new Match(rulesOf(of.garden), opponent(of.rival, of.garden), { seed, side: seat(of.garden, seed), ease: easeOf(save.lost, of.rival) }) }
  }
  /** After every move: a match put down is there tomorrow. One with nothing of the child's in it is not worth keeping. */
  keep(table: Table): void {
    const { stop, wilds, round, match } = table
    if (match.over !== null || !(match.canUndo || match.hints > 0)) return
    this.save.going = going.put(this.save.going, { stop, wilds, round, match: match.data() })
    void this.store()
  }
  leave(table: Table): void {
    this.save.going = going.drop(this.save.going, { stop: table.stop, wilds: 0, round: 0, match: table.match.data() })
    void this.store()
  }
  /** Started again while behind, some way in: to the bird it is a win, and it eases as for one. */
  giveUp(table: Table): void {
    const { match, of } = table
    const [a, b] = match.state.counts
    if (match.moves.length >= 6 && (match.side === 0 ? a < b : b < a) && care(replay(match, of.garden), match.side) >= TRYING) afterMatch(this.save.lost, of.rival, "lost")
    this.leave(table)
  }

  /** The last bird is down: all that the match came to, at once (`win`). The card comes later and only shows it. */
  finish(table: Table): Ended {
    const { save } = this
    const { match, stop, of } = table
    const how = wonBy(match.over, match.side)
    const counts = match.state.counts
    const mine = counts[match.side]
    const had = new Set(this.had())
    save.going = going.drop(save.going, { stop, wilds: 0, round: 0, match: match.data() })
    save.games += 1
    const states = replay(match, of.garden)
    // Nobody is eased for who taps without looking.
    if (how !== "lost" || care(states, match.side) >= TRYING) afterMatch(save.lost, of.rival, how)
    const theirs = counts[match.side === 0 ? 1 : 0]
    const marks = how !== "won" ? 0 : 1 + (match.undone + match.hints === 0 ? 1 : 0) + (mine - theirs >= match.state.board.perches.length / 4 ? 1 : 0)
    if (how === "won") {
      save.wins += 1
      if (stop < TOUR.length) save.won[stop] = Math.max(save.won[stop] ?? 0, marks)
      else save.wilds += 1
    } else if (how === "lost" && stop < TOUR.length) save.lostAt[stop] = Math.min(99, (save.lostAt[stop] ?? 0) + 1)
    for (const f of featsOf(match, states)) {
      const i = FEATS.indexOf(f)
      save.feats[i] = Math.min(99, (save.feats[i] ?? 0) + 1)
    }
    const news = this.had().filter((k) => !had.has(k))
    save.news.push(...news.filter((k) => !save.news.includes(k)))
    // Who there is to meet and where come before what was found.
    const first = (k: string) => (k.startsWith("bird:") || k.startsWith("place:") ? 0 : 1)
    save.news.sort((a, b) => first(a) - first(b))
    this.visit.games += 1
    this.visit.wins += how === "won" ? 1 : 0
    this.visit.feathers += news.filter((k) => k.startsWith("feat:")).length
    void this.store()
    this.report("match", { rival: of.rival, garden: of.garden, result: how, birds: mine })
    this.endRound(mine)
    this.rested()
    this.offer("chest")
    return { how, mine, theirs, marks, table }
  }
  private had(): string[] {
    return [...openKeys(this.save), ...WARDROBE.keys(this.save, this.owned())]
  }
  /** What a card has room to show; what it showed is struck off, and the rest waits for the next. */
  takeNews(most: number): string[] {
    const shown = this.save.news.slice(0, most)
    if (shown.length > 0) {
      this.save.news = this.save.news.slice(most)
      void this.store()
    }
    return shown
  }

  /** Open the basket on the card: a problem, and what it gives, given on the answer. */
  openBasket(): Promise<BasketAnswer | null> {
    return this.askFor("chest", { right: () => this.rack.gift(), wrong: () => null })
  }
}
