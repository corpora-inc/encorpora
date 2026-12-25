// How a toad thinks, and how it errs. It looks for its own row, then for the
// child's, then a few moves ahead; `Wits` says how likely it is to do each. A
// dull toad does not see a row of two; a bright one still overlooks one now
// and then. It never looks at anything the child cannot see.
//
// The looking ahead is arcade/parts/search. The missing is ours: a child of
// five does not see a row of two, which is another thing than judging it badly.

import type { Rng } from "../../../../parts/rng/index.ts"
import { advise, type Advice, choose as pickOf, PROVEN, Search, type SearchGame } from "../../../../parts/search/index.ts"
import type { Thinker, TurnRules } from "../../../../parts/turns/index.ts"
import { Board, otherSide, type Rules, type Side } from "./board.ts"

export type Wits = {
  /** The chance it sees that it can win now. */
  readonly see: number
  /** The chance it sees that the child could. */
  readonly guard: number
  /** The chance it thinks ahead; else it plays where it likes. */
  readonly plan: number
  /** How many moves ahead. */
  readonly depth: number
  /** Never leaves the child with no way to save the game. */
  readonly gentle: boolean
  /** The chance, move by move, that it is still lost once its row has been stopped. A bright toad has its wits about it again at once. */
  readonly flusters?: number
}
/** A toad's own way of playing, on top of how bright it is. */
export type Manner = {
  /** Added to the chance that it sees its own row, and the child's. */
  readonly see: number
  readonly guard: number
  /** Where it plays when it only plays where it likes: a weight for each pad. */
  readonly likes: (b: Board, cell: number) => number
  /** Asleep, it may sit in the child's way without having seen it. The others keep clear of what they overlooked. */
  readonly bumbles?: boolean
}
const PLAIN: Manner = { see: 0, guard: 0, likes: () => 1 }
export const MOST_WITS = 10
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** From 0 (half asleep) to `MOST_WITS`. Even the brightest can be beaten. */
export function witsOf(level: number): Wits {
  const w = Math.max(0, Math.min(MOST_WITS, level))
  const t = w / MOST_WITS
  return { see: mix(0.05, 0.97, t ** 0.7), guard: mix(0.12, 0.94, t ** 0.85), plan: mix(0, 0.85, t), depth: w < 3 ? 1 : w < 6 ? 2 : w < 9 ? 3 : 4, gentle: w < 1.5, flusters: Math.max(0.1, Math.min(1, (6.5 - w) / 3.5)) }
}

/** Positions a toad looks at, at most. */
const NODES = 2600

/** What the board is worth to `side`: rows still open, and how full. */
function judge(b: Board, side: Side): number {
  let sum = 0
  for (const [i, line] of b.shape.lines.entries()) {
    if (b.rules.nine && b.boards[Math.floor(i / 8)] !== 0) continue
    let mine = 0
    let theirs = 0
    let shut = false
    for (const c of line) {
      const v = b.cells[c]
      if (v === side) mine += 1
      else if (v === 3) shut = true
      else if (v !== 0) theirs += 1
    }
    if (shut || (mine > 0 && theirs > 0)) continue
    sum += mine > 0 ? mine * mine : -theirs * theirs
  }
  if (b.rules.nine) for (const v of b.boards) if (v === 1 || v === 2) sum += v === side ? 24 : -24
  return sum
}

/** Pads worth thinking about: beside something, on a board too big to try them all. */
function likely(b: Board): number[] {
  const legal = b.legal()
  if (legal.length <= 9 || b.rules.nine) return legal
  const n = b.shape.across
  const near = legal.filter((c) => {
    const x = c % n
    const y = Math.floor(c / n)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const px = x + dx
        const py = y + dy
        const v = px >= 0 && py >= 0 && px < n && py < n ? b.cells[py * n + px] : 0
        if (v === 1 || v === 2) return true
      }
    return false
  })
  return near.length > 0 ? near : legal
}

/** The rules as arcade/parts/turns wants them. The child is side 0, whoever begins. */
export const turnRules = (rules: Rules, first: Side): TurnRules<Board, number> => ({
  start: (seed) => new Board(rules, seed, first),
  turn: (b) => (b.turn === 1 ? 0 : 1),
  moves: (b) => b.legal(),
  play: (b, cell) => b.after(cell),
  over: (b) => (b.winner === 0 ? null : b.winner === 3 ? "draw" : b.winner === 1 ? 0 : 1),
})
/** The same, to be thought about. */
const THINK: SearchGame<Board, number> = {
  ...turnRules({ size: 3, need: 3 }, 1),
  moves: likely,
  play: (b, cell) => b.after(cell, true),
  key: (b) => b.key(),
  judge: (b, side) => judge(b, side === 0 ? 1 : 2),
}

/** Whether the side to play has lost whatever it does: on nine pads, followed to the end. */
export function lostAlready(board: Board): boolean {
  const search = new Search(THINK, board, { depth: 12, nodes: 30_000, margin: 0 }).finish()
  return (search.scores[0]?.score ?? 0) <= -PROVEN
}


/** For so many of its own moves a toad may be lost after its row was stopped (`Wits.flusters`). */
const FLUSTER = 9

/** One of these at work on a move: a toad, or a simulated child. `rng` is the move's own: the same seed errs the same way. */
export function mindOf(board: Board, wits: Wits, rng: Rng, manner: Manner = PLAIN): Thinker<number> {
  const side = board.turn
  const legal = board.legal()
  // A toad that has been seen through loses its thread: that is what watching its eyes is worth.
  const lost = side === 2 && board.startled > 0 && board.startled <= FLUSTER && rng.chance(wits.flusters ?? 0)
  // Its eyes do not lie: a row it was seen wanting, and that was left open, it goes for. Only a toad half asleep forgets.
  const see = wits.see + manner.see
  const sees = !lost && rng.chance(side === 2 && board.open ? see + (1 - see) * (wits.gentle ? 0.3 : 0.9) : see)
  const guards = !lost && rng.chance(wits.guard + manner.guard)
  const plans = !lost && rng.chance(wits.plan)
  // On nine boards a small one is worth having, and is not the game: one who plans weighs it with the rest.
  const atOnce = !(plans && board.rules.nine)
  const mine = legal.filter((c) => board.finishes(c, side))
  const theirs = legal.filter((c) => board.finishes(c, otherSide(side)))
  const seen = sees && atOnce && mine.length > 0 ? mine : guards && atOnce && theirs.length > 0 ? theirs : null
  const search = plans && !seen ? new Search(THINK, board, { depth: wits.depth, nodes: NODES, margin: 0 }) : null
  const decide = () => {
    if (seen === mine) return rng.pick(mine)
    let pick: number
    if (seen) pick = rng.pick(seen)
    else if (search) pick = pickOf(search.scores, { blur: 0, slip: 0 }, rng)
    else {
      // Where it likes: what it did not see, it does not play by luck.
      const unseen = new Set([...(sees ? [] : mine), ...(guards || (manner.bumbles && wits.gentle) ? [] : theirs)])
      const free = legal.filter((c) => !unseen.has(c))
      const from = free.length > 0 ? free : legal
      pick = from[rng.weighted(from.map((c) => manner.likes(board, c)))] as number
    }
    if (!wits.gentle || board.shape.cells > 9) return pick
    const kind = (c: number) => {
      const b = board.after(c)
      return b.winner === 0 && (b.turn === side || !lostAlready(b))
    }
    return kind(pick) ? pick : (rng.shuffle([...legal]).find(kind) ?? pick)
  }
  return { think: (ms, clock) => search?.think(ms, clock) ?? true, decide }
}
/**
 * A pad for the hand to show a child who is stuck. It teaches and does not
 * play: never a pad that loses while there is another, and never the best one
 * when there is a choice. `null`: the child could win now (`first`: at the
 * very start the hand shows even that), or there is nothing kind to say.
 */
export function hintFor(board: Board, first: boolean): number | null {
  const win = board.legal().find((c) => board.finishes(c, board.turn))
  if (win !== undefined) return first && !board.rules.nine ? win : null
  const { scores } = new Search(THINK, board, { depth: 3, nodes: 3000, margin: Number.POSITIVE_INFINITY }).finish()
  const safe = scores.filter((x) => x.score > -PROVEN)
  if (safe.length === 0) return null
  // The middle of what is safe: sound, and not the answer.
  return (safe[Math.min(safe.length - 1, Math.ceil(safe.length / 2))] as { move: number }).move
}
/** The best there is, for the tests and the tools. */
export const adviser = (board: Board): Advice<number> => advise(THINK, board, { depth: 6, nodes: 6000 })

/** Children, simulated. They look as the toads do, and slip as children do. The mindless one only presses pads. */
export const CHILDREN = {
  /** Presses the first free pad, every time. */
  inOrder: { see: 0, guard: 0, plan: 0, depth: 1, gentle: false },
  mindless: { see: 0, guard: 0, plan: 0, depth: 1, gentle: false },
  careless: { see: 0.72, guard: 0.35, plan: 0, depth: 1, gentle: false },
  middling: { see: 0.93, guard: 0.76, plan: 0.3, depth: 2, gentle: false },
  careful: { see: 0.995, guard: 0.97, plan: 0.8, depth: 3, gentle: false },
} as const satisfies Record<string, Wits>
export type ChildName = keyof typeof CHILDREN
