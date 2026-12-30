// How the animals think: alpha-beta over the trellis, deepening one move at a
// time, with a table of positions already judged.
//
// It never holds a frame. The search keeps its own stack instead of calling
// itself, so `step(quota)` looks at that many positions and returns; the next
// call carries on from the very same place. The game loop gives it a few
// milliseconds a frame, and when the loop stops (a pause) so does the thought.

import { colOf, DROP, DROP_WILD, moveOf, POP, type Position, type Side } from "./board.ts"

export const WIN = 10_000
/** A score past this is a proven win (or, below its negative, a proven loss). */
export const PROVEN = 9_000
const INF = 20_000
const PENDING = 1 << 20
const DEEPEST = 60
const WIDE = 40

export type Scored = { readonly move: number; score: number }

export type SearchOptions = {
  /** How many moves ahead, at most. */
  readonly depth: number
  /** How many positions, at most. */
  readonly nodes: number
  /** Root moves this near the best are scored exactly, so a choice among them is honest. */
  readonly margin?: number
  /** Judge who will fill the far threats (see `outlook`). */
  readonly farsight?: boolean
  /** Only these moves at the root. */
  readonly only?: readonly number[]
}

const LOWER = 1
const UPPER = 2
const EXACT = 3

export class Search {
  nodes = 0
  /** The depth last finished in full. */
  reached = 0
  /** The root moves with the scores of the last finished depth, best first. */
  scores: Scored[]
  done = false

  private readonly p: Position
  private readonly options: SearchOptions
  private readonly margin: number
  private readonly farsight: boolean
  private readonly simple: boolean
  private readonly last: Side

  private depth = 1
  private at = 0
  private best = -INF
  private fresh: Scored[] = []
  private inChild = false

  // One frame a ply.
  private sp = 0
  private readonly alpha = new Int32Array(DEEPEST + 4)
  private readonly beta = new Int32Array(DEEPEST + 4)
  private readonly from = new Int32Array(DEEPEST + 4)
  private readonly top = new Int32Array(DEEPEST + 4)
  private readonly topMove = new Int32Array(DEEPEST + 4)
  private readonly count = new Int32Array(DEEPEST + 4)
  private readonly next = new Int32Array(DEEPEST + 4)
  private readonly deep = new Int32Array(DEEPEST + 4)
  private readonly list = new Int32Array((DEEPEST + 4) * WIDE)

  private readonly mask: number
  private readonly lock: Int32Array
  private readonly word: Int32Array
  private readonly liking = new Int32Array(2 * 128)

  constructor(position: Position, options: SearchOptions) {
    this.p = position.clone()
    this.options = options
    this.margin = options.margin ?? 0
    this.farsight = options.farsight ?? false
    this.simple = !position.rules.pop
    // Whoever plays the very last fruit, if the trellis fills.
    this.last = ((position.turn + position.empties() + 1) % 2) as Side
    const bits = options.nodes > 60_000 ? 18 : options.nodes > 8_000 ? 15 : 12
    this.mask = (1 << bits) - 1
    this.lock = new Int32Array(1 << bits)
    this.word = new Int32Array(1 << bits)
    this.scores = (options.only ?? position.legal()).map((move) => ({ move, score: 0 }))
    if (this.scores.length === 0) this.done = true
  }

  /** The move being weighed just now, for an animal's eyes to follow. */
  get considering(): number {
    return (this.scores[this.at] ?? this.scores[0])?.move ?? 0
  }

  get bestMove(): number {
    return this.scores[0]?.move ?? 0
  }

  /** Think for up to `quota` positions. True when finished. */
  step(quota: number): boolean {
    const until = this.nodes + quota
    while (!this.done) {
      if (this.inChild) {
        if (!this.run(until)) {
          if (this.nodes >= this.options.nodes) this.done = true
          return this.done
        }
        this.inChild = false
        this.p.unmake((this.scores[this.at] as Scored).move)
        this.rootValue(-this.value)
        continue
      }
      if (this.at >= this.scores.length) {
        this.finishDepth()
        continue
      }
      if (this.nodes >= this.options.nodes && this.reached > 0) {
        this.done = true
        break
      }
      if (this.nodes >= until) return false
      const { move } = this.scores[this.at] as Scored
      this.p.make(move)
      this.nodes += 1
      const over = this.verdict(0)
      if (over !== PENDING) {
        this.p.unmake(move)
        this.rootValue(over)
        continue
      }
      const floor = Math.max(-INF, this.best - this.margin - 1)
      const v = this.enter(1, this.depth - 1, -INF, -floor)
      if (v !== PENDING) {
        this.p.unmake(move)
        this.rootValue(-v)
      } else {
        this.sp = 1
        this.inChild = true
      }
    }
    return true
  }

  /** Think to the end, at once: for tools and tests. */
  finish(): this {
    while (!this.step(1 << 20)) {
      // Carrying on.
    }
    return this
  }

  private rootValue(score: number): void {
    this.fresh.push({ move: (this.scores[this.at] as Scored).move, score })
    if (score > this.best) this.best = score
    this.at += 1
  }

  private finishDepth(): void {
    // A stable sort: equal scores keep last depth's order.
    this.scores = this.fresh.sort((a, b) => b.score - a.score)
    this.reached = this.depth
    const best = this.best
    this.fresh = []
    this.at = 0
    this.best = -INF
    this.depth += 1
    if (this.depth > this.options.depth || this.depth >= DEEPEST - 2 || this.depth > this.p.empties() + (this.simple ? 0 : 60)) this.done = true
    // Nothing deeper changes a proven result, or a single move.
    else if (best >= PROVEN || best <= -PROVEN || this.scores.length === 1) this.done = true
    else {
      const second = this.scores[1]
      if (second && second.score <= -PROVEN && this.margin === 0) this.done = true
    }
  }

  // ─── The tree ──────────────────────────────────────────────────────────────

  private value = 0

  /** After a move from ply `ply`: decided at once, or PENDING. From the mover's view. */
  private verdict(ply: number): number {
    const p = this.p
    const opp = p.turn
    const mover = (1 - opp) as Side
    if (p.full[mover] > 0) return WIN - ply - 1
    if (p.full[opp] > 0) return -(WIN - ply - 1)
    return PENDING
  }

  /** Run the stack until the frame at ply 1 is judged (true, in `value`) or the quota is spent. */
  private run(until: number): boolean {
    const p = this.p
    for (;;) {
      const f = this.sp
      if ((this.next[f] as number) >= (this.count[f] as number)) {
        const score = this.top[f] as number
        this.keep(f, score)
        this.sp = f - 1
        if (f === 1) {
          this.value = score
          return true
        }
        const parent = f - 1
        p.unmake(this.list[parent * WIDE + (this.next[parent] as number) - 1] as number)
        this.absorb(parent, -score)
        continue
      }
      if (this.nodes >= until || this.nodes >= this.options.nodes) return false
      const move = this.list[f * WIDE + (this.next[f] as number)] as number
      this.next[f] = (this.next[f] as number) + 1
      p.make(move)
      this.nodes += 1
      const over = this.verdict(f)
      if (over !== PENDING) {
        p.unmake(move)
        this.absorb(f, over)
        continue
      }
      const v = this.enter(f + 1, (this.deep[f] as number) - 1, -(this.beta[f] as number), -(this.alpha[f] as number))
      if (v !== PENDING) {
        p.unmake(move)
        this.absorb(f, -v)
      } else this.sp = f + 1
    }
  }

  private absorb(f: number, score: number): void {
    const move = this.list[f * WIDE + (this.next[f] as number) - 1] as number
    if (score > (this.top[f] as number)) {
      this.top[f] = score
      this.topMove[f] = move
    }
    if (score > (this.alpha[f] as number)) this.alpha[f] = score
    if ((this.alpha[f] as number) >= (this.beta[f] as number)) {
      this.next[f] = this.count[f] as number
      const at = this.p.turn * 128 + colOf(move) * this.p.h + (this.p.height[colOf(move)] as number)
      if (move >> 4 === DROP) this.liking[at] = (this.liking[at] as number) + (this.deep[f] as number) * (this.deep[f] as number)
    }
  }

  /** Judge a position now (its value for the side to move), or open a frame for it (PENDING). */
  private enter(ply: number, depth: number, alpha: number, beta: number): number {
    const p = this.p
    const me = p.turn
    const opp = (1 - me) as Side
    const mine = p.threats[me]
    const theirs = p.threats[opp]
    const h = p.h
    let forced = 0
    let forcedCol = -1
    let open = 0
    for (let c = 0; c < p.w; c++) {
      const top = p.height[c] as number
      if (top >= h) continue
      open += 1
      const cell = c * h + top
      if ((mine[cell] as number) > 0) return WIN - ply - 1
      if ((theirs[cell] as number) > 0) {
        forced += 1
        forcedCol = c
      }
    }
    if (this.simple) {
      if (open === 0) return 0
      if (forced >= 2) return -(WIN - ply - 2)
      // One reply only: look past it for nothing.
      if (forced === 1 && ply < DEEPEST - 8) depth += 1
    }
    if (depth <= 0 || ply >= DEEPEST) return this.judge(me)

    const slot = p.hashA & this.mask
    let first = -1
    if ((this.lock[slot] as number) === p.hashB && (this.word[slot] as number) !== 0) {
      const word = this.word[slot] as number
      first = (word >>> 2) & 63
      if (((word >>> 8) & 63) >= depth) {
        let score = (word >>> 14) - 16_384
        if (score >= PROVEN) score -= ply
        else if (score <= -PROVEN) score += ply
        const flag = word & 3
        if (flag === EXACT) return score
        if (flag === LOWER && score >= beta) return score
        if (flag === UPPER && score <= alpha) return score
      }
    }

    const base = ply * WIDE
    let n = 0
    if (this.simple && forced === 1) this.list[base + n++] = moveOf(forcedCol, DROP)
    else {
      let gifts = 0
      for (const c of p.shape.order) {
        const top = p.height[c] as number
        if (top >= h) continue
        // Never put a fruit under the place they need.
        if (this.simple && top + 1 < h && (theirs[c * h + top + 1] as number) > 0) {
          gifts += 1
          continue
        }
        this.list[base + n++] = moveOf(c, DROP)
      }
      if (n > 1) this.sort(base, n, me)
      if (this.simple && n === 0 && gifts > 0) return -(WIN - ply - 2)
      if (p.rules.pop) for (const c of p.shape.order) if (p.canPop(c)) this.list[base + n++] = moveOf(c, POP)
      if (p.wilds[me] > 0 && depth >= 2) {
        for (const c of p.shape.order) {
          const top = p.height[c] as number
          if (top >= h || (theirs[c * h + top] as number) > 0) continue
          this.list[base + n++] = moveOf(c, DROP_WILD)
        }
      }
      if (n === 0) return 0
    }
    if (first >= 0) {
      for (let i = 1; i < n; i++) {
        if (this.list[base + i] !== first) continue
        for (let j = i; j > 0; j--) this.list[base + j] = this.list[base + j - 1] as number
        this.list[base] = first
        break
      }
    }
    this.count[ply] = n
    this.next[ply] = 0
    this.alpha[ply] = alpha
    this.beta[ply] = beta
    this.from[ply] = alpha
    this.top[ply] = -INF
    this.topMove[ply] = this.list[base] as number
    this.deep[ply] = depth
    return PENDING
  }

  /** The moves that cut most often, first. */
  private sort(base: number, n: number, me: Side): void {
    const p = this.p
    const liked = (move: number) => this.liking[me * 128 + move * p.h + (p.height[move] as number)] as number
    for (let i = 1; i < n; i++) {
      const move = this.list[base + i] as number
      const like = liked(move)
      let j = i - 1
      while (j >= 0 && liked(this.list[base + j] as number) < like) {
        this.list[base + j + 1] = this.list[base + j] as number
        j -= 1
      }
      this.list[base + j + 1] = move
    }
  }

  private keep(f: number, score: number): void {
    const slot = this.p.hashA & this.mask
    let kept = score
    if (score >= PROVEN) kept += f
    else if (score <= -PROVEN) kept -= f
    const flag = score <= (this.from[f] as number) ? UPPER : score >= (this.beta[f] as number) ? LOWER : EXACT
    const depth = Math.min(63, Math.max(0, this.deep[f] as number))
    this.lock[slot] = this.p.hashB
    this.word[slot] = ((kept + 16_384) << 14) | (depth << 8) | (((this.topMove[f] as number) & 63) << 2) | flag
  }

  // ─── Judging ───────────────────────────────────────────────────────────────

  private judge(side: Side): number {
    let v = this.p.value
    if (this.farsight) v += this.outlook()
    return side === 0 ? v : -v
  }

  /**
   * When the trellis fills, players take turns, so who will reach each empty
   * cell is mostly settled by counting. A threat in a cell its owner will
   * reach is worth a great deal, the lowest most; one above a cell the other
   * side takes first is worth nothing.
   */
  private outlook(): number {
    const p = this.p
    const h = p.h
    const a = p.threats[0]
    const b = p.threats[1]
    let sum = 0
    for (let c = 0; c < p.w; c++) {
      const base = c * h
      for (let r = (p.height[c] as number) + 1; r < h; r++) {
        const ta = a[base + r] as number
        const tb = b[base + r] as number
        if (ta === 0 && tb === 0) continue
        // The top cell of the last column to fill goes to whoever plays last; below it they alternate.
        const filler = (h - 1 - r) % 2 === 0 ? this.last : 1 - this.last
        const worth = 60 - r * 4
        if (ta > 0 && filler === 0) {
          sum += worth
          break
        }
        if (tb > 0 && filler === 1) {
          sum -= worth
          break
        }
      }
    }
    return sum
  }
}
