// Simulated children, for grading deals and for proving the long game. The
// simple one sees only what lies open, plays the first good thing it notices,
// never looks ahead and never undoes.

import { apply, canMove, clone, countOf, DRAW, faceDown, fromOf, HOME, homeCount, isWon, legalMoves, liftable, type State, stacks, suitOf, toOf, WASTE } from "./rules.ts"
import { Rng } from "./rng.ts"

/** How good a move looks to someone who sees only the open cards. Below 0: not worth making. */
export function looks(s: State, m: number): number {
  if (m === DRAW) return s.v.family === "spider" ? 0.5 : 1
  const from = fromOf(m)
  const to = toOf(m)
  const n = countOf(m)
  if (to >= HOME) return 8
  if (from >= HOME) return -1
  if (to >= WASTE) return 0.2
  if (from >= WASTE) return 5
  const col = s.cols[from] as number[]
  const target = s.cols[to] as number[]
  if (target.length === 0 && col.length === n) return -1
  const under = col.length - n
  const turns = under > 0 && under === (s.down[from] as number)
  const lead = col[col.length - n] as number
  if (s.v.family === "spider") {
    const joins = target.length > 0 && suitOf(s.v, lead) === suitOf(s.v, target[target.length - 1] as number)
    if (n < liftable(s, from)) return -1
    const on = under > (s.down[from] as number) ? (col[under - 1] as number) : -1
    if (on >= 0 && stacks(s.v, lead, on)) return suitOf(s.v, on) !== suitOf(s.v, lead) && joins ? 5 : -1
    return (joins ? 6 : 4) + (turns ? 1 : 0) - (target.length === 0 ? 3.5 : 0)
  }
  if (turns) return target.length === 0 ? 5.5 : 7
  if (under === 0) return target.length > 0 ? 4 : -1
  const on = col[under - 1] as number
  // Splitting a run that is already good is only going round in circles.
  if (stacks(s.v, lead, on)) return -1
  return s.v.family === "yukon" || s.v.family === "freecell" ? (target.length === 0 ? 1.5 : 3) : 1.5
}

/** What the simple child does next, or null when nothing looks worth doing. */
export function simpleStep(s: State, rng: Rng, stray = 2.4): number | null {
  let best = -1
  let at: number | null = null
  for (const m of legalMoves(s)) {
    if (m === DRAW && !canMove(s, m)) continue
    const look = looks(s, m)
    if (look < 0) continue
    const score = look + rng.next() * stray
    if (score > best) {
      best = score
      at = m
    }
  }
  return at
}

/** One game by the simple child. Cards home, and whether it won. */
export function simpleGame(start: State, seed: number, limit = 400, stray = 2.4): { home: number; won: boolean; moves: number } {
  const rng = new Rng(seed)
  const s = clone(start)
  let idle = 0
  let moves = 0
  const patience = 2 * (s.v.draw === 3 ? 10 : 26)
  while (moves < limit && !isWon(s)) {
    const at = simpleStep(s, rng, stray)
    if (at === null) break
    const before = homeCount(s) * 100 - faceDown(s) * 10 - s.stock.length - s.waste.length
    apply(s, at)
    moves++
    const after = homeCount(s) * 100 - faceDown(s) * 10 - s.stock.length - s.waste.length
    idle = after > before ? 0 : idle + 1
    if (idle > patience) break
  }
  return { home: homeCount(s), won: isWon(s), moves }
}

/** How far the hand of the youngest strays from what looks best. */
export const YOUNG = 8
/** Of `n` tries, how many the youngest child wins; given up, as 0, once it can win no more than `least` of them. */
export function youngWins(start: State, n: number, least = 0): number {
  let won = 0
  for (let i = 0; i < n; i++) {
    if (simpleGame(start, 500 + i, 400, YOUNG).won) won++
    if (won + n - 1 - i < least * n) return 0
  }
  return won / n
}

/** Of `n` tries, how many the simple child wins. */
export function simpleWins(start: State, n: number): number {
  let won = 0
  for (let i = 0; i < n; i++) if (simpleGame(start, 1000 + i).won) won++
  return won / n
}
