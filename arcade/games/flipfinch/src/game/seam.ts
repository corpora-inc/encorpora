// What a match does to the save. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { afterMatch, easeOf, Match } from "../../../../parts/turns/index.ts"
import { type Item, Rack } from "../../../../parts/wardrobe/index.ts"
import { riddleAgain, riddleAnswer, riddleEggs, RIDDLES, rulesOf, seat, type State } from "../core/board.ts"
import { FEATS, featsOf } from "../core/feats.ts"
import { care, eggsOf, opponent, replay, RIVALS, TRYING, wonBy } from "../core/rivals.ts"
import { nextStop, RIDDLE_STOP, riddleAt, type Stop, stopAt, TOUR } from "../core/tour.ts"
import { going, openKeys, SAVE, type SaveData } from "../save.ts"
import { type Told, toldOf } from "../core/told.ts"
import { type Measure, type Shelf, WARDROBE } from "../wardrobe.ts"

/** Matches between offers. */
export const BASKET_EVERY = 3
export type Table = { readonly stop: number; readonly wilds: number; readonly round: number; readonly of: Stop; readonly match: Match<State, number> }
export type Ended = { readonly how: "won" | "lost" | "draw"; readonly mine: number; readonly theirs: number; readonly marks: number; readonly told: Told | null; /** What this match itself brought. */ readonly news: readonly string[]; readonly table: Table }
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
    return this.save.going[0]?.stop ?? (riddleAt(this.save.games) !== null ? RIDDLE_STOP : null) ?? nextStop(this.save.won, this.save.lostAt)
  }
  isGoing(stop: number): boolean {
    return this.save.going.some((g) => g.stop === stop)
  }
  /** Sit down at a stop: to the match left there, or a new one. `seed`: a riddle with places shut (`riddleAgain`). `which`: the riddle set in that round, if not the one that is next. */
  sit(stop: number, seed?: number, which?: number): Table {
    const { save } = this
    const round = which ?? save.games
    const left = save.going.find((g) => g.stop === stop && (which === undefined || g.round === which))
    if (left) {
      const of = stopAt(stop, left.wilds, left.round, save.won)
      const match = Match.from(rulesOf(of.garden), opponent(of.rival, of.garden), left.match)
      if (match && match.over === null) return { stop, wilds: left.wilds, round: left.round, of, match }
    }
    const of = stopAt(stop, save.wilds, round, save.won)
    const bird = RIVALS.findIndex((r) => r.id === of.rival)
    save.met[bird] = (save.met[bird] ?? 0) + 1
    void this.store()
    const from = seed ?? (stop === RIDDLE_STOP ? (riddleAt(round) ?? 0) % RIDDLES.length : Math.floor(Math.random() * 2 ** 31))
    return { stop, wilds: save.wilds, round, of, match: new Match(rulesOf(of.garden), opponent(of.rival, of.garden), { seed: from, side: seat(of.garden, from), ease: easeOf(save.lost, of.rival) }) }
  }
  /** After every move: a match put down is there tomorrow. One with nothing of the child's in it is not worth keeping. */
  keep(table: Table): void {
    const { stop, wilds, round, match } = table
    if (stop === RIDDLE_STOP) {
      // Of a riddle the places that are shut are kept; one that is answered is done.
      const seed = riddleAgain(match.seed, match.moves[0])
      if (match.moves[0] === riddleAnswer(seed) || seed < RIDDLES.length) return
      this.save.going = going.put(this.save.going, { stop, wilds, round, match: { ...match.data(), seed, moves: [], undone: 0, hints: 0 } })
    } else {
      if (match.over !== null || !(match.canUndo || match.hints > 0)) return
      this.save.going = going.put(this.save.going, { stop, wilds, round, match: match.data() })
    }
    void this.store()
  }
  leave(table: Table): void {
    this.save.going = going.drop(this.save.going, { stop: table.stop, wilds: 0, round: 0, match: table.match.data() })
    void this.store()
  }
  /** Started again while behind, some way in: to the bird it is a win, and it eases as for one. */
  giveUp(table: Table): void {
    // A riddle begun again is the same one, with its places shut.
    if (table.stop === RIDDLE_STOP) return
    const { match, of } = table
    const [a, b] = match.state.counts
    if (match.moves.length >= 6 && (match.side === 0 ? a < b : b < a) && care(replay(match, of.garden), match.side) >= TRYING) afterMatch(this.save.lost, of.rival, "lost")
    this.leave(table)
  }

  /**
   * The answer to a riddle is found: it is solved, and stored, there and then.
   * How the match goes on is only shown (`riddleOver`), and cannot be lost.
   */
  solve(table: Table): number {
    const { save } = this
    const { match, of } = table
    const n = match.seed % RIDDLES.length
    const marks = riddleEggs(match.seed)
    const had = new Set(this.had())
    save.going = going.drop(save.going, { stop: RIDDLE_STOP, wilds: 0, round: 0, match: match.data() })
    save.games += 1
    save.riddles[n] = Math.max(save.riddles[n] ?? 0, marks)
    this.tell(had)
    this.visit.games += 1
    this.visit.wins += 1
    void this.store()
    this.report("match", { rival: of.rival, garden: of.garden, result: "won", birds: match.state.counts[match.side] })
    return marks
  }
  /** The riddle has been played on to its end, for the card. */
  riddleOver(table: Table): Ended {
    const { match } = table
    const { counts } = match.state
    const mine = counts[match.side]
    this.endRound(mine)
    this.rested()
    this.offer("chest")
    const marks = riddleEggs(match.seed)
    const at = match.history[1] ?? match.state
    return { how: "won", mine, theirs: counts[match.side === 0 ? 1 : 0], marks, told: { kind: "found", say: marks === 3 ? "found the place at once" : "found the place", at }, news: [], table }
  }
  /** What is new since `had` waits to be shown: who there is to meet and where before what was found. */
  private tell(had: ReadonlySet<string>): string[] {
    const { save } = this
    const news = this.had().filter((k) => !had.has(k))
    save.news.push(...news.filter((k) => !save.news.includes(k)))
    const first = (k: string) => (k.startsWith("bird:") || k.startsWith("place:") ? 0 : 1)
    save.news.sort((a, b) => first(a) - first(b))
    return news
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
    const marks = eggsOf(match)
    if (how === "won") {
      save.wins += 1
      if (stop < TOUR.length) save.won[stop] = Math.max(save.won[stop] ?? 0, marks)
      else save.wilds += 1
    } else if (how === "lost" && stop < TOUR.length) save.lostAt[stop] = Math.min(99, (save.lostAt[stop] ?? 0) + 1)
    for (const f of featsOf(match, states)) {
      const i = FEATS.indexOf(f)
      save.feats[i] = Math.min(99, (save.feats[i] ?? 0) + 1)
    }
    const news = this.tell(had)
    this.visit.games += 1
    this.visit.wins += how === "won" ? 1 : 0
    this.visit.feathers += news.filter((k) => k.startsWith("feat:")).length
    void this.store()
    this.report("match", { rival: of.rival, garden: of.garden, result: how, birds: mine })
    this.endRound(mine)
    this.rested()
    this.offer("chest")
    return { how, mine, theirs, marks, told: toldOf(states, match.side, save.games), news, table }
  }
  private had(): string[] {
    return [...openKeys(this.save), ...WARDROBE.keys(this.save, this.owned())]
  }
  /**
   * What the card of this match has room to show; what it showed is struck off,
   * and the rest waits. A feather is shown only by the match it was found in:
   * on the card of another it would say what is not so ("won ..."). One there
   * was no room for is new on the page of feathers (`newFeathers`).
   */
  takeNews(most: number, of: Pick<Ended, "news">): string[] {
    const shown = this.save.news.filter((k) => !/^(feat|gold):/.test(k) || of.news.includes(k)).slice(0, most)
    this.strike(shown)
    return shown
  }
  /** Feathers found and not yet shown, by id. */
  get newFeathers(): string[] {
    return this.save.news.flatMap((k) => (k.startsWith("feat:") ? [k.slice(5)] : []))
  }
  /** The page of feathers has been seen. */
  seenFeathers(): void {
    this.strike(this.save.news.filter((k) => /^(feat|gold):/.test(k)))
  }
  private strike(shown: readonly string[]): void {
    if (shown.length === 0) return
    this.save.news = this.save.news.filter((k) => !shown.includes(k))
    void this.store()
  }

  /** Open the basket on the card: a problem, and what it gives, given on the answer. */
  openBasket(): Promise<BasketAnswer | null> {
    return this.askFor("chest", { right: () => this.rack.gift(), wrong: () => null })
  }
}
