// The ponds: a board, a toad of its own, and what opens it. Beat a toad and a
// firefly comes to its lantern: five to a pond, each a little dearer, and each
// one wakes that toad up a little more.

import { stream } from "../../../../parts/rng/index.ts"
import { Match, type MatchData, type Opponent } from "../../../../parts/turns/index.ts"
import { type Board, placeOf, type Rules, type Side } from "./board.ts"
import { CHILDREN, type Manner, mindOf, MOST_WITS, turnRules, type Wits, witsOf } from "./toad.ts"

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
  /** How this toad plays, apart from how bright it is. */
  readonly manner: Manner
}
/** Pads beside one of `side`'s. */
const beside = (b: Board, cell: number, side: Side): boolean => {
  const at = placeOf(b.rules, cell)
  return b.cells.some((c, i) => c === side && Math.max(Math.abs(placeOf(b.rules, i).x - at.x), Math.abs(placeOf(b.rules, i).y - at.y)) === 1)
}
const corner = (b: Board, cell: number): boolean => {
  const n = b.rules.nine ? 3 : b.shape.across
  const { x, y } = placeOf(b.rules, cell)
  return (x % n === 0 || x % n === n - 1) && (y % n === 0 || y % n === n - 1)
}
const fromMiddle = (b: Board, cell: number): number => {
  const { x, y } = placeOf(b.rules, cell)
  const m = (b.shape.across - 1) / 2
  return Math.max(Math.abs(x - m), Math.abs(y - m))
}
/** The pad across the middle from the child's last. */
const mirrored = (b: Board, cell: number): boolean => b.last >= 0 && cell === b.cells.length - 1 - b.last

export const PONDS: readonly Pond[] = [
  // Half asleep: on the first empty pad it comes to, in the child's way or not. A
  // child who thinks can count on it; one who only presses the next pad cannot.
  { id: "home", name: "Home Pond", toad: "Dollop", rules: { size: 3, need: 3 }, opens: 0, wits: 0, wakes: 1.3, manner: { see: 0, guard: 0, bumbles: true, likes: (b, c) => (c === b.legal()[0] ? 5 : 1) } },
  // Mad about the dragonfly.
  { id: "dragonfly", name: "Dragonfly Pond", toad: "Skitter", rules: { size: 3, need: 3, dragonfly: true }, opens: 1, wits: 0.8, wakes: 1.3, manner: { see: 0.05, guard: -0.05, likes: (b, c) => (c === b.fly ? 12 : corner(b, c) ? 2 : 1) } },
  // A copycat: next to wherever the child went.
  { id: "sinking", name: "Sinking Pond", toad: "Glub", rules: { size: 3, need: 3, sinks: true }, opens: 3, wits: 1.6, wakes: 1.3, manner: { see: -0.05, guard: 0.05, likes: (b, c) => (beside(b, c, 1) ? 4 : 1) } },
  // Sits in the middle.
  { id: "wide", name: "Wide Pond", toad: "Wallow", rules: { size: 4, need: 3, reeds: 2 }, opens: 6, wits: 2.6, wakes: 1.4, polite: true, manner: { see: 0, guard: 0, likes: (b, c) => (fromMiddle(b, c) < 1 ? 6 : 1) } },
  // Stops nearly everything, slow to pounce.
  { id: "big", name: "Big Pond", toad: "Old Moss", rules: { size: 5, need: 4 }, opens: 9, wits: 2.2, wakes: 1.3, manner: { see: -0.12, guard: 0.12, likes: (b, c) => (beside(b, c, 1) ? 3 : 1) } },
  // Always after a row of its own.
  { id: "reed", name: "Reed Pond", toad: "Thistle", rules: { size: 5, need: 4, reeds: 3, dragonfly: true }, opens: 13, wits: 2.6, wakes: 1.3, manner: { see: 0.1, guard: -0.15, likes: (b, c) => (beside(b, c, 2) ? 5 : 1) } },
  // Collects corners.
  { id: "nine", name: "Nine Ponds", toad: "Ninepence", rules: { size: 3, need: 3, nine: true }, opens: 17, wits: 1.6, wakes: 1.4, manner: { see: 0, guard: 0, likes: (b, c) => (corner(b, c) ? 4 : 1) } },
  // A mirror.
  { id: "moon", name: "Moon Pond", toad: "Moonwart", rules: { size: 3, need: 3 }, opens: 22, wits: 3, wakes: 1.2, manner: { see: 0, guard: 0, likes: (b, c) => (mirrored(b, c) ? 9 : 1) } },
]
export const POND_COUNT = PONDS.length
export const MOON = POND_COUNT - 1
export const pondAt = (i: number): Pond => PONDS[i] ?? (PONDS[0] as Pond)

/** The Moon Pond is another board every time. */
export const MOON_BOARDS: readonly Rules[] = [
  { size: 4, need: 3, reeds: 3, dragonfly: true },
  { size: 5, need: 4, reeds: 2 },
  { size: 4, need: 3, reeds: 4 },
  { size: 3, need: 3, sinks: true, dragonfly: true },
  { size: 5, need: 4, dragonfly: true },
  { size: 4, need: 4, dragonfly: true },
  { size: 5, need: 4, reeds: 4, dragonfly: true },
]
/** Which of them this seed gives. */
export const moonKind = (seed: number): number => stream(seed, "moon").int(MOON_BOARDS.length)
export const rulesFor = (pond: number, seed: number): Rules => (pond === MOON ? (MOON_BOARDS[moonKind(seed)] as Rules) : pondAt(pond).rules)
/** On four by four needing three, whoever starts has the better of it: the child does. */
export const alwaysChild = (pond: number, rules: Rules): boolean => pondAt(pond).polite === true || (rules.size === 4 && rules.need === 3)

export const FLIES = 5
/** Steps at one pond that bring each firefly: a win is a step, and so are two games shared. */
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
/**
 * How much of its ease a toad gives. A child who looks (stops a row, or takes
 * its own) and still loses meets a toad as sleepy as it takes. One who only
 * presses pads meets the toad as it was at first, and no sleepier: else not
 * looking would win as often as looking.
 */
export const easeFor = (pond: number, flies: number, ease: number, looks: boolean): number => (looks ? ease : Math.min(ease, Math.floor((Math.min(MOST_WITS, pondAt(pond).wits + flies * pondAt(pond).wakes) - pondAt(pond).wits) / 1.9)))
/** Whether the child looked, in a game that is over: at a third at least of the turns where a row could be made or stopped, it was. */
export function looked(m: PondGame): boolean {
  let could = 0
  let did = 0
  for (const [i, move] of m.match.moves.entries()) {
    const b = m.match.history[i] as Board
    if (b.turn !== 1) continue
    const free = b.legal()
    const mine = free.filter((c) => b.finishes(c, 1))
    const stops = free.filter((c) => b.finishes(c, 2))
    if (mine.length + stops.length === 0) continue
    could += 1
    if (mine.includes(move) || stops.includes(move)) did += 1
  }
  return did * 3 >= could
}
/** On nine boards it dawdles less: there are twenty moves of it. */
export const NINE_PACE = [0.4, 0.3] as const
const toadAt = (pond: number, flies: number): Opponent<Board, number> => ({ pace: pondAt(pond).rules.nine ? NINE_PACE : [0.6, 0.5], patience: 1.6, mind: (b, { rng, ease }) => mindOf(b, witsOf(levelFor(pond, flies, ease)), rng, pondAt(pond).manner) })

/** One game at a pond: the match, and what it stands on. */
export class PondGame {
  readonly pond: number
  readonly first: Side
  readonly match: Match<Board, number>
  /** How bright the toad is in this game. */
  readonly level: number
  private constructor(pond: number, first: Side, flies: number, match: Match<Board, number>) {
    this.pond = pond
    this.first = first
    this.match = match
    this.level = levelFor(pond, flies, match.ease)
  }
  static open(pond: number, first: Side, flies: number, start: { readonly seed: number; readonly ease: number }): PondGame {
    const rules = rulesFor(pond, start.seed)
    const starts = alwaysChild(pond, rules) ? 1 : first
    return new PondGame(pond, starts, flies, new Match(turnRules(rules, starts), toadAt(pond, flies), { ...start, side: 0 }))
  }
  /** One put down before. `null`: its moves cannot be played. */
  static from(pond: number, first: Side, flies: number, data: MatchData<number>): PondGame | null {
    const match = Match.from(turnRules(rulesFor(pond, data.seed), first), toadAt(pond, flies), { ...data, side: 0 })
    return match && new PondGame(pond, first, flies, match)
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
  const rng = stream(m.seed, `child ${m.board.count}`)
  if (child === CHILDREN.inOrder) return m.board.legal()[0] as number
  if (child === CHILDREN.mindless) return rng.pick(m.board.legal())
  const mind = mindOf(m.board, child, rng)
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
