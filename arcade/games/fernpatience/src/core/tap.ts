// What a tap means. A tap on a card sends it, with what lies on it, to the
// best place it can go: home, then where it turns a card up or frees a column,
// then any place it fits. Also the end of a game: the moves that bring every
// card home once nothing is hidden.

import { apply, canMove, CELL, clone, countOf, DRAW, faceDown, fromOf, HOME, isWon, leadOf, liftable, move, type State, suitOf, toOf, WASTE } from "./rules.ts"

/** Where a lift may go, best first. `n` cards from `from`. */
export function targets(s: State, from: number, n = 1): number[] {
  const out: { to: number; score: number }[] = []
  const lead = leadOf(s, from, n)
  if (lead < 0) return []
  if (n === 1 && s.v.family !== "spider" && from < HOME) {
    const to = HOME + suitOf(s.v, lead)
    if (canMove(s, move(from, to))) out.push({ to, score: 100 })
  }
  const col = from < WASTE ? (s.cols[from] as number[]) : null
  const whole = col !== null && col.length === n
  for (let to = 0; to < s.cols.length; to++) {
    if (!canMove(s, move(from, to, n))) continue
    const target = s.cols[to] as number[]
    if (target.length === 0) out.push({ to, score: whole ? -10 : 10 })
    else {
      const on = target[target.length - 1] as number
      // In the spider kind a run of one suit is worth more; else the longer column is.
      out.push({ to, score: 30 + (s.v.family === "spider" && suitOf(s.v, on) === suitOf(s.v, lead) ? 20 : 0) + target.length * 0.1 })
    }
  }
  if (from < WASTE && n === 1) {
    const cell = s.cells.indexOf(-1)
    if (cell >= 0) out.push({ to: CELL + cell, score: 0 })
  }
  return out.sort((a, b) => b.score - a.score).map((t) => t.to)
}

/**
 * The move a tap makes on the card that leads `n` cards at `from`, or null.
 * A card inside a run that cannot go alone takes the run above it along.
 */
export function tapMove(s: State, from: number, n = 1): number | null {
  if (from >= HOME) return null
  const own = targets(s, from, n)
  const useful = own.filter((to) => !(from < WASTE && to < WASTE && (s.cols[to] as number[]).length === 0 && (s.cols[from] as number[]).length === n))
  if (useful[0] !== undefined) return move(from, useful[0], n)
  if (from >= WASTE) return null
  const most = liftable(s, from)
  if (n > most) return null
  if (s.v.family !== "yukon") {
    for (let k = most; k > n; k--) {
      const to = targets(s, from, k).find((t) => t < WASTE && (s.cols[t] as number[]).length > 0)
      if (to !== undefined) return move(from, to, k)
    }
    for (let k = n - 1; k >= 1; k--) {
      const to = targets(s, from, k).find((t) => t < CELL && (s.cols[t] as number[]).length > 0)
      if (to !== undefined) return move(from, to, k)
    }
  }
  return null
}

/** Every move left when only bringing cards home remains, or null when there is still something to think about. */
export function finish(s: State): number[] | null {
  if (faceDown(s) > 0 || s.v.family === "spider" || isWon(s)) return null
  const t = clone(s)
  const out: number[] = []
  let turns = 0
  const most = t.v.draw > 0 ? 2 * Math.ceil((t.stock.length + t.waste.length) / t.v.draw) + 2 : 0
  while (!isWon(t)) {
    let next: number | null = null
    let low = 99
    for (let from = 0; from < HOME; from++) {
      const card = leadOf(t, from)
      if (card < 0 || card % 13 >= low) continue
      const m = move(from, HOME + suitOf(t.v, card))
      if (canMove(t, m)) {
        next = m
        low = card % 13
      }
    }
    if (next === null) {
      if (turns >= most || !canMove(t, DRAW)) return null
      next = DRAW
      turns++
    } else turns = 0
    apply(t, next)
    out.push(next)
  }
  return out
}

/** Whether a move only takes back the one before it. */
export const takesBack = (m: number, before: number | undefined): boolean => before !== undefined && before >= 0 && m >= 0 && fromOf(m) === toOf(before) && toOf(m) === fromOf(before) && countOf(m) === countOf(before)
