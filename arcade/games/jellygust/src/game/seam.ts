// What a level earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { type Item, itemKey, Rack } from "../../../../parts/wardrobe/index.ts"
import { ALONG, Board, pairOf, UPDOWN, WHIRL } from "../core/board.ts"
import { FINDS, grown, SEEDS } from "../core/finds.ts"
import { BEYOND, LEVELS, type Level, levelOf, placeOf, RULE, skyOf, UNDER } from "../core/levels.ts"
import { easeOf, left, nextLevel, SAVE, type SaveData, totalSuns } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Levels between baskets. */
export const BASKET_EVERY = 4
/** Swaps a second wind brings. */
export const SECOND_WIND = 5

/** Things met for the first time, each a bit of `save.seen`: shown before the level that has it. */
export const TWISTS = ["gust", "kite", "sleeper", "basket", "wool", "deep", "bell", "clock", "dusk", "float", "power", "above", "drift", "tune", "tip", "seventh", "rise", "cross", "gale", "part"] as const
export type Twist = (typeof TWISTS)[number]
export function twistsOf(level: Level): Twist[] {
  const has: Record<Twist, boolean> = {
    gust: level.gust > 0,
    kite: level.kites.length > 0,
    sleeper: level.sleepers.length > 0,
    basket: level.basket !== null,
    wool: level.mist.some((m) => m > 1),
    deep: level.sleepers.some((s) => s.deep),
    bell: level.bells.length > 0,
    clock: level.clocks.length > 0,
    dusk: level.creeps,
    float: level.floats,
    // No picture: where the first one stands, the hand shows what it does.
    power: false,
    above: level.takes === "column",
    drift: level.drifts,
    tune: level.tunes,
    tip: level.tips,
    seventh: level.cast.includes(6),
    rise: level.floats && level.kites.length > 0,
    cross: level.takes === "both",
    gale: level.gust === 1,
    part: level.parts,
  }
  return TWISTS.filter((t) => has[t])
}
/** Each kind of power is taught until the child has used that kind on purpose: a breeze along, one up and down, a whirl. */
export const usedBit = (power: number): number => 1 << (22 + power)
export const POWERS = [ALONG, UPDOWN, WHIRL] as const
/** The first mist lifted, which play itself shows: a bit past the pictures. */
export const MIST_SEEN = 1 << 12
/** The first eleven have the first bits; those that came after the mist's, the ones past it. */
export const bitOf = (t: Twist): number => {
  const i = TWISTS.indexOf(t)
  return 1 << (i < 11 ? i : i + 2)
}
export const ALL_SEEN = TWISTS.reduce((bits, t) => bits | bitOf(t), POWERS.reduce((bits, p) => bits | usedBit(p), MIST_SEEN))

/** Swaps left of those the level itself gives: what was added after a loss makes finishing easier, and no sun. */
const spare = (board: Board): number => Math.max(0, board.level.budget - board.used)
/** Finishing is one sun; two and three are for swaps left, as many as are something on this level. */
export function sunsFor(board: Board): 0 | 1 | 2 | 3 {
  if (!board.won) return 0
  const [two, three] = board.level.suns
  return spare(board) >= three ? 3 : spare(board) >= two ? 2 : 1
}
/** A round's score: how well it was thought out, and never how long it took. Unfinished, how much of the garden is done, under anything finished. */
export const scoreOf = (board: Board): number => (board.won ? 10 * sunsFor(board) + Math.min(9, spare(board)) : Math.floor(9.99 * board.done))
export type Won = { readonly suns: 1 | 2 | 3; readonly best: boolean; /** Suns this child did not have before. */ readonly gained: number }

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { levels: 0, suns: 0, freed: 0, finds: 0 }
  readonly rack: Rack<SaveData, "kite", "suns" | "rounds">
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "jellygust", save: SAVE, offers: { chest: { every: BASKET_EVERY }, revive: {} }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  /** The level where it was left, or a new deal of it. */
  open(n: number, seed: number): Board {
    const was = this.save.left.find((l) => l.n === n)
    const board = was && Board.replay(levelOf(n), was.seed, was.extra, was.swaps)
    if (board && !board.over) return board
    this.save.left = left.drop(this.save.left, { rule: RULE, n, seed: 0, extra: 0, swaps: [] })
    return new Board(levelOf(n), seed, easeOf(this.save))
  }
  /** After every swap: the level can be put down now, and nothing is lost. */
  keep(board: Board, a: number, b: number): void {
    const { n } = board.level
    const was = this.save.left.find((l) => l.n === n && l.seed === board.seed)
    this.save.left = left.put(this.save.left, { rule: RULE, n, seed: board.seed, extra: board.given - board.level.budget, swaps: [...(was?.swaps ?? []), pairOf(a, b)] })
    void this.store()
  }
  drop(board: Board): void {
    this.save.left = left.drop(this.save.left, { rule: RULE, n: board.level.n, seed: 0, extra: 0, swaps: [] })
    void this.store()
  }

  /** The level is finished: all that it earned, at once (`win`). The card comes later and only shows it. */
  finish(board: Board): Won {
    const { n } = board.level
    const suns = sunsFor(board) as 1 | 2 | 3
    const s = this.save
    const before = totalSuns(s)
    const came = nextLevel(s)
    const best = suns > (s.suns[n] ?? 0)
    const news = this.news(() => {
      if (n < LEVELS) s.suns[n] = Math.max(s.suns[n] ?? 0, suns)
      else if (n === LEVELS + s.far) s.far += 1
      s.lost = Math.max(0, s.lost - 1)
      this.played(board, SEEDS.won)
    })
    const next = nextLevel(s)
    if (next !== came && next <= LEVELS + UNDER * (BEYOND.length - 1)) {
      if (skyOf(next) !== skyOf(came)) news.unshift(`beyond:${skyOf(next)}`)
      else if (next < LEVELS && placeOf(next) !== placeOf(came)) news.unshift(`place:${placeOf(next)}`)
    }
    s.news = [...new Set([...s.news, ...news])]
    this.visit.suns += totalSuns(s) - before
    this.report("level-over", { level: Math.min(999, n + 1), suns })
    this.close(board)
    this.rested()
    this.offer("chest")
    return { suns, best, gained: totalSuns(s) - before }
  }
  /** Out of swaps. The next time is a little easier, and the seeds of this one still fall. */
  runOut(board: Board): void {
    const s = this.save
    s.news = [...new Set([...s.news, ...this.news(() => {
      s.lost = Math.min(4, s.lost + 1)
      this.played(board, SEEDS.played)
    })])]
    this.report("level-over", { level: Math.min(999, board.level.n + 1), suns: 0 })
    this.close(board)
    this.rested()
  }
  private played(board: Board, seeds: number): void {
    const s = this.save
    // A board that went on with a second wind has been counted once: only what came since is new.
    const before = this.freedBefore.get(board)
    if (before === undefined) {
      s.rounds += 1
      this.visit.levels += 1
    }
    s.seeds += seeds
    s.chain = Math.max(s.chain, board.best)
    this.visit.freed += board.freed - (before ?? 0)
  }
  private readonly freedBefore = new WeakMap<Board, number>()
  private close(board: Board): void {
    this.drop(board)
    this.endRound(scoreOf(board))
    this.freedBefore.set(board, board.freed)
  }
  /** What a change brought that is new. */
  private news(change: () => void): string[] {
    const had = WARDROBE.keys(this.save, this.owned())
    const were = grown(this.save.seeds)
    change()
    const now = Math.min(FINDS.length, grown(this.save.seeds))
    this.visit.finds += now - were
    return [...Array.from({ length: now - were }, (_, i) => `find:${were + i}`), ...[...WARDROBE.keys(this.save, this.owned())].filter((k) => !had.has(k))]
  }
  /** Drawn on a card: struck off. */
  shown(news: readonly string[]): void {
    if (news.length === 0) return
    this.save.news = this.save.news.filter((k) => !news.includes(k))
    void this.store()
  }

  /** The basket on the card: a problem, and the next kite, given on the answer. When every kite is here, seeds: they bring the next find nearer, or bring it. */
  openBasket(): Promise<Granted<Item | "seeds"> | null> {
    return this.askFor<Item | "seeds">("chest", {
      right: () => {
        const kite = this.rack.gift()
        if (kite) return kite
        const s = this.save
        s.news = [...new Set([...s.news, ...this.news(() => {
          s.seeds += SEEDS.basket
        })])]
        return "seeds"
      },
      wrong: () => "seeds",
    })
  }
  /** A second wind for a level that ran out: the same board goes on. It is kept on the answer. */
  secondWind(board: Board, swaps: readonly number[]): Promise<Granted<boolean> | null> {
    return this.askFor("revive", {
      right: () => {
        board.given += SECOND_WIND
        this.save.lost = Math.max(0, this.save.lost - 1)
        this.save.left = left.put(this.save.left, { rule: RULE, n: board.level.n, seed: board.seed, extra: board.given - board.level.budget, swaps })
        return true
      },
      wrong: () => false,
    })
  }
  static keyOf(item: Item): string {
    return itemKey(item)
  }
}
