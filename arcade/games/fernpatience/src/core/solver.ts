// The solver: a best-first search for a way to win, knowing every card.
//
// It proves the kind deals winnable (tools/deals.ts writes the line it found,
// deals.test.ts replays it), and in play it finds the hint, a few milliseconds
// a frame. "Not found" is only that: nothing here ever claims a deal is lost.
//
// `Search` works in steps, so nothing waits for it. One node is a position;
// its children are the moves worth trying, a turn of the stock folded into the
// play it leads to. Positions that differ only in the order of the columns are
// one.

import { apply, canMove, CELL, clone, DRAW, faceDown, HOME, homeCount, isWon, liftable, move, type State, stacks, suitOf, WASTE } from "./rules.ts"

type Node = { readonly s: State | null; readonly parent: number; readonly moves: readonly number[]; readonly depth: number }

const last = (list: readonly number[]) => (list.length > 0 ? (list[list.length - 1] as number) : -1)

/** The same text for the same position, whatever order its columns stand in. */
export function keyOf(s: State): string {
  const cols: string[] = []
  for (let c = 0; c < s.cols.length; c++) cols.push(String.fromCharCode(65 + (s.down[c] as number), ...(s.cols[c] as number[]).map((x) => 128 + x)))
  cols.sort()
  let key = cols.join("|")
  if (s.v.family === "klondike") {
    // Turning one at a time and round again, every card of the stock is always in reach: only which ones are left matters.
    if (s.v.draw === 3) key += `/${s.waste.length}`
    key += `/${String.fromCharCode(...s.waste.map((x) => 128 + x))}`
    for (let i = s.stock.length - 1; i >= 0; i--) key += String.fromCharCode(128 + (s.stock[i] as number))
  } else if (s.v.family === "spider") key += `/${s.stock.length}`
  else if (s.v.family === "freecell")
    key += `/${s.cells
      .filter((x) => x >= 0)
      .sort((a, b) => a - b)
      .join(",")}`
  return key
}

/** How far a position looks from won: lower is nearer. */
export function distance(s: State): number {
  const v = s.v
  let score = 0
  if (v.family === "spider") {
    score += (52 - homeCount(s)) * 2 + faceDown(s) * 7 + s.stock.length
    for (let c = 0; c < s.cols.length; c++) {
      const col = s.cols[c] as number[]
      if (col.length === 0) score -= 6
      for (let i = Math.max(1, s.down[c] as number); i < col.length; i++) {
        const on = col[i - 1] as number
        const card = col[i] as number
        if (i === (s.down[c] as number) || card % 13 !== (on % 13) - 1) score += 5
        else if (suitOf(v, card) !== suitOf(v, on)) score += 3
      }
    }
    return score
  }
  score += (52 - homeCount(s)) * 3 + faceDown(s) * 8 + (s.stock.length + s.waste.length) * 1
  // Every card lying over a lower one of its own suit must move before that one goes home.
  for (const col of s.cols) {
    const low = [99, 99, 99, 99]
    if (col.length === 0) score -= 3
    for (const card of col) {
      const q = card < 13 ? 0 : card < 26 ? 1 : card < 39 ? 2 : 3
      const r = card % 13
      if (r > (low[q] as number)) score += 4
      else low[q] = r
    }
  }
  for (const c of s.cells) if (c >= 0) score += 3
  return score
}

/** A card so low that nothing on the table could still want to lie on it. */
function safeHome(s: State, card: number): boolean {
  const r = card % 13
  if (r <= 1) return true
  const q = Math.floor(card / 13)
  return (s.home[(q + 1) % 4] as number) >= r && (s.home[(q + 3) % 4] as number) >= r
}

/**
 * The moves worth trying, each as the moves it takes. `all` leaves out only
 * what can change nothing; without it, some that seldom help are left out too.
 */
export function plays(s: State, all = false): number[][] {
  const out: number[][] = []
  const v = s.v
  const spider = v.family === "spider"
  const ends = s.cols.map(last)
  const blank = ends.indexOf(-1)

  if (!spider) {
    for (let from = 0; from < HOME; from++) {
      const card = from < WASTE ? (ends[from] ?? -1) : from >= CELL ? (s.cells[from - CELL] ?? -1) : -1
      if (card < 0) continue
      const q = Math.floor(card / 13)
      if (s.home[q] !== card % 13) continue
      const m = move(from, HOME + q)
      if (safeHome(s, card)) return [[m]]
      out.push([m])
    }
  }

  // Runs from column to column.
  for (let from = 0; from < s.cols.length; from++) {
    const col = s.cols[from] as number[]
    const most = liftable(s, from)
    for (let n = 1; n <= most; n++) {
      const at = col.length - n
      const lead = col[at] as number
      for (let to = 0; to < s.cols.length; to++) {
        if (to === from) continue
        const end = ends[to] as number
        if (end >= 0) {
          if (!stacks(v, lead, end)) continue
        } else {
          // One empty column is as good as another, and a whole column moved to one is no move.
          if (to !== blank || at === 0) continue
          if (!all && v.family === "spider" && n < most) continue
          if (!all && v.family === "freecell" && n > 1 && n < most) continue
        }
        const m = move(from, to, n)
        if (canMove(s, m)) out.push([m])
      }
    }
    if (v.family === "freecell" && col.length > 0) {
      const cell = s.cells.indexOf(-1)
      if (cell >= 0) out.push([move(from, CELL + cell)])
    }
  }
  for (let c = 0; c < s.cells.length; c++) {
    if ((s.cells[c] as number) < 0) continue
    for (let to = 0; to < s.cols.length; to++) {
      if (ends[to] === -1 && to !== blank) continue
      const m = move(CELL + c, to)
      if (canMove(s, m)) out.push([m])
    }
  }

  if (spider) {
    if (s.stock.length > 0) out.push([DRAW])
    return out
  }

  // Bring a card back from home when a card one lower could then lie on it.
  if (v.family !== "freecell") {
    for (let q = 0; q < 4; q++) {
      const r = (s.home[q] as number) - 1
      if (r < 2) continue
      for (let to = 0; to < s.cols.length; to++) if (canMove(s, move(HOME + q, to))) out.push([move(HOME + q, to)])
    }
  }

  // The stock: every card it would bring up, with the turns that takes.
  if (v.draw > 0 && s.stock.length + s.waste.length > 0) {
    const stock = s.stock.slice()
    const waste = s.waste.slice()
    const seen = new Set<number>()
    const turns: number[] = []
    const cycle = 2 * Math.ceil((stock.length + waste.length) / v.draw) + 2
    for (let t = 0; t <= cycle; t++) {
      const card = last(waste)
      if (card >= 0 && !seen.has(card)) {
        seen.add(card)
        const q = Math.floor(card / 13)
        if (s.home[q] === card % 13) out.push([...turns, move(WASTE, HOME + q)])
        for (let to = 0; to < s.cols.length; to++) {
          const end = ends[to] as number
          if (end >= 0 ? stacks(v, card, end) : to === blank && card % 13 === 12) out.push([...turns, move(WASTE, to)])
        }
      }
      if (stock.length === 0) while (waste.length > 0) stock.push(waste.pop() as number)
      else for (let i = 0; i < v.draw && stock.length > 0; i++) waste.push(stock.pop() as number)
      turns.push(DRAW)
    }
  }
  return out
}

export type Verdict = "more" | "won" | "none"

export class Search {
  /** The way found, once `won`. */
  line: number[] | null = null
  verdict: Verdict = "more"
  /** Positions looked into so far. */
  looked = 0
  private readonly nodes: Node[] = []
  private readonly heap: number[] = []
  private readonly score: number[] = []
  private readonly seen = new Set<string>()
  private readonly limit: number

  constructor(start: State, limit = 20_000) {
    this.limit = limit
    if (isWon(start)) {
      this.verdict = "won"
      this.line = []
      return
    }
    this.add(clone(start), -1, [], 0)
  }

  private add(s: State, parent: number, moves: readonly number[], depth: number): boolean {
    const key = keyOf(s)
    if (this.seen.has(key)) return false
    this.seen.add(key)
    const id = this.nodes.length
    this.nodes.push({ s, parent, moves, depth })
    this.score.push(distance(s) + depth * 0.35)
    this.push(id)
    return true
  }

  /** Look into up to `n` more positions. */
  step(n: number): Verdict {
    for (let k = 0; k < n && this.verdict === "more"; k++) {
      const id = this.pop()
      if (id < 0 || this.looked >= this.limit) {
        this.verdict = "none"
        this.forget()
        break
      }
      this.looked++
      const node = this.nodes[id] as Node
      const s = node.s as State
      this.nodes[id] = { ...node, s: null }
      for (const p of plays(s)) {
        const next = clone(s)
        for (const m of p) apply(next, m)
        if (!this.add(next, id, p, node.depth + 1)) continue
        if (isWon(next)) {
          this.finish(this.nodes.length - 1)
          break
        }
      }
    }
    return this.verdict
  }

  private finish(id: number): void {
    const parts: (readonly number[])[] = []
    for (let i = id; i >= 0; i = (this.nodes[i] as Node).parent) parts.push((this.nodes[i] as Node).moves)
    this.line = parts.reverse().flat()
    this.verdict = "won"
    this.forget()
  }

  private forget(): void {
    this.nodes.length = 0
    this.heap.length = 0
    this.score.length = 0
    this.seen.clear()
  }

  private push(id: number): void {
    const h = this.heap
    let i = h.length
    h.push(id)
    const s = this.score[id] as number
    while (i > 0) {
      const p = (i - 1) >> 1
      if ((this.score[h[p] as number] as number) <= s) break
      h[i] = h[p] as number
      i = p
    }
    h[i] = id
  }

  private pop(): number {
    const h = this.heap
    const top = h[0]
    if (top === undefined) return -1
    const end = h.pop() as number
    if (h.length === 0) return top
    const s = this.score[end] as number
    let i = 0
    for (;;) {
      let c = i * 2 + 1
      if (c >= h.length) break
      if (c + 1 < h.length && (this.score[h[c + 1] as number] as number) < (this.score[h[c] as number] as number)) c++
      if ((this.score[h[c] as number] as number) >= s) break
      h[i] = h[c] as number
      i = c
    }
    h[i] = end
    return top
  }
}

/** Search to the end at once: for the tools and the tests. */
export function solve(start: State, limit = 20_000): { line: number[] | null; looked: number } {
  const search = new Search(start, limit)
  while (search.verdict === "more") search.step(1000)
  return { line: search.line, looked: search.looked }
}

/**
 * Whether anything is left to do: looks at every position in reach until one
 * is nearer the end than this one (a card home, a card turned up, the stock
 * smaller). "none" is certain: no order of moves gets anywhere. Where there is
 * too much to look at, the answer is "won", which here means there is.
 */
export class Ahead {
  verdict: Verdict = "more"
  private readonly queue: State[]
  private readonly seen = new Set<string>()
  private at = 0
  private readonly home: number
  private readonly down: number
  private readonly stock: number
  private readonly limit: number

  constructor(start: State, limit = 1500) {
    this.queue = [start]
    this.seen.add(keyOf(start))
    this.home = homeCount(start)
    this.down = faceDown(start)
    this.stock = start.stock.length + start.waste.length
    this.limit = limit
  }

  step(n: number): Verdict {
    for (let k = 0; k < n && this.verdict === "more"; k++) {
      const s = this.queue[this.at++]
      if (!s) {
        this.verdict = "none"
        break
      }
      if (this.at > this.limit) {
        this.verdict = "won"
        break
      }
      for (const p of plays(s, true)) {
        const next = clone(s)
        for (const m of p) apply(next, m)
        if (homeCount(next) > this.home || faceDown(next) < this.down || next.stock.length + next.waste.length < this.stock) {
          this.verdict = "won"
          return this.verdict
        }
        const key = keyOf(next)
        if (this.seen.has(key)) continue
        this.seen.add(key)
        this.queue.push(next)
      }
    }
    return this.verdict
  }
}

export function anythingAhead(s: State): boolean {
  const a = new Ahead(s)
  while (a.verdict === "more") a.step(500)
  return a.verdict === "won"
}
