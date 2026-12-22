// The ponds: a board, a toad of its own, and what opens it. Beat a toad and a
// firefly comes to its lantern: five to a pond, each a little dearer, and each
// one wakes that toad up a little more.

import { stream } from "../../../../parts/rng/index.ts"
import { Match, type MatchData, type Opponent } from "../../../../parts/turns/index.ts"
import type { Board, Rules, Side } from "./board.ts"
import { mindOf, MOST_WITS, turnRules, type Wits, witsOf } from "./toad.ts"

export type Pond = {
  readonly id: string
  readonly name: string
  readonly toad: string
  readonly rules: Rules
  /** Fireflies, over every pond, that open it. */
  readonly opens: number
  /** How bright its toad is with no firefly yet, and what each adds. */
  readonly wits: number
  readonly wakes: number
  /** The child always starts: on this board going first is worth a great deal. */
  readonly polite?: boolean
}
export const PONDS: readonly Pond[] = [
  { id: "home", name: "Home Pond", toad: "Dollop", rules: { size: 3, need: 3 }, opens: 0, wits: 0, wakes: 1.3 },
  { id: "dragonfly", name: "Dragonfly Pond", toad: "Skitter", rules: { size: 3, need: 3, dragonfly: true }, opens: 2, wits: 1, wakes: 1.3 },
  { id: "wide", name: "Wide Pond", toad: "Wallow", rules: { size: 4, need: 3, reeds: 2 }, opens: 5, wits: 2.6, wakes: 1.4, polite: true },
  { id: "sinking", name: "Sinking Pond", toad: "Glub", rules: { size: 3, need: 3, sinks: true }, opens: 8, wits: 1.6, wakes: 1.3 },
  { id: "big", name: "Big Pond", toad: "Old Moss", rules: { size: 5, need: 4 }, opens: 12, wits: 2.2, wakes: 1.3 },
  { id: "reed", name: "Reed Pond", toad: "Thistle", rules: { size: 5, need: 4, reeds: 3, dragonfly: true }, opens: 16, wits: 2.6, wakes: 1.3 },
  { id: "nine", name: "Nine Ponds", toad: "Ninepence", rules: { size: 3, need: 3, nine: true }, opens: 20, wits: 1.6, wakes: 1.4 },
  { id: "moon", name: "Moon Pond", toad: "Moonwart", rules: { size: 3, need: 3 }, opens: 25, wits: 3, wakes: 1.2 },
]
export const POND_COUNT = PONDS.length
export const MOON = POND_COUNT - 1
export const pondAt = (i: number): Pond => PONDS[i] ?? (PONDS[0] as Pond)

/** The Moon Pond is another board every time. */
const MOON_BOARDS: readonly Rules[] = [
  { size: 4, need: 3, reeds: 3, dragonfly: true },
  { size: 5, need: 4, reeds: 2 },
  { size: 4, need: 3, reeds: 4 },
  { size: 3, need: 3, sinks: true, dragonfly: true },
  { size: 5, need: 4, dragonfly: true },
  { size: 4, need: 4, dragonfly: true },
  { size: 5, need: 4, reeds: 4, dragonfly: true },
]
export const rulesFor = (pond: number, seed: number): Rules => (pond === MOON ? stream(seed, "moon").pick(MOON_BOARDS) : pondAt(pond).rules)
/** On four by four needing three, whoever starts has the better of it: the child does. */
export const alwaysChild = (pond: number, rules: Rules): boolean => pondAt(pond).polite === true || (rules.size === 4 && rules.need === 3)

export const FLIES = 5
/** Wins at one pond that bring each firefly. */
export const FLY_AT = [1, 2, 4, 7, 11] as const
/** With the lantern full, silver moths come to it: three to a pond, for a child who goes on. */
export const MOTHS = 3
export const MOTH_AT = [15, 20, 26] as const
export const mothsFor = (wins: number): number => MOTH_AT.filter((n) => wins >= n).length
export const fliesFor = (wins: number): number => FLY_AT.filter((n) => wins >= n).length

/** How bright this toad is today: brighter by firefly, sleepier by each step it eases (arcade/parts/turns, `easeOf`). */
export const levelFor = (pond: number, flies: number, ease: number): number => {
  const p = pondAt(pond)
  return Math.max(0, Math.min(MOST_WITS, p.wits + flies * p.wakes) - ease * 1.9)
}
const toadAt = (pond: number, flies: number): Opponent<Board, number> => ({ pace: [0.6, 0.5], patience: 1.6, mind: (b, { rng, ease }) => mindOf(b, witsOf(levelFor(pond, flies, ease)), rng) })

/** One game at a pond: the match, and what it stands on. */
export class PondGame {
  readonly pond: number
  readonly first: Side
  readonly match: Match<Board, number>
  private constructor(pond: number, first: Side, match: Match<Board, number>) {
    this.pond = pond
    this.first = first
    this.match = match
  }
  static open(pond: number, first: Side, flies: number, start: { readonly seed: number; readonly ease: number }): PondGame {
    const rules = rulesFor(pond, start.seed)
    const starts = alwaysChild(pond, rules) ? 1 : first
    return new PondGame(pond, starts, new Match(turnRules(rules, starts), toadAt(pond, flies), { ...start, side: 0 }))
  }
  /** One put down before. `null`: its moves cannot be played. */
  static from(pond: number, first: Side, flies: number, data: MatchData<number>): PondGame | null {
    const match = Match.from(turnRules(rulesFor(pond, data.seed), first), toadAt(pond, flies), { ...data, side: 0 })
    return match && new PondGame(pond, first, match)
  }
  get board(): Board {
    return this.match.state
  }
  get seed(): number {
    return this.match.seed
  }
}
/** What a simulated child plays now. */
export function childMove(m: PondGame, child: Wits): number {
  const mind = mindOf(m.board, child, stream(m.seed, `child ${m.board.count}`))
  mind.think(Number.POSITIVE_INFINITY)
  return mind.decide()
}
/** The toad's move, at once: for tools and tests. */
export function toadPlays(m: PondGame): number {
  const cell = m.match.tick(60, Number.POSITIVE_INFINITY)
  if (cell === null) throw new Error("it is not the toad's turn")
  return cell
}
/** A whole game with a simulated child. */
export function playGame(m: PondGame, child: Wits): PondGame {
  while (m.match.over === null) {
    if (m.match.mine) m.match.play(childMove(m, child))
    else toadPlays(m)
  }
  return m
}
