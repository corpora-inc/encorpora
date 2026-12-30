// The thinking: alpha-beta over the rules, a few thousand positions at a
// time, so a bot can think between frames and stop dead when the host pauses.
//
// Nothing recurses. Each ply's state lives in flat arrays, and `step(n)` looks
// at about n more positions and returns. The same work in the same order gives
// the same answer however it is sliced, and strength is counted in positions,
// never in milliseconds, so a slow phone meets the same rival as a laptop.

import { type Board, crownRow, type Move, movesFor, type Pond, pondOf, type Rules, type Side } from "./rules.ts"
import { Rng } from "./rng.ts"

/** What a bot cares about, in hundredths of a frog. */
export type Taste = {
  readonly crown: number
  /** For each row walked toward the far bank. */
  readonly forward: number
  /** For each frog still guarding its own bank. */
  readonly guard: number
  readonly middle: number
  /** For swapping frogs when ahead. */
  readonly swap: number
}

export const PLAIN: Taste = { crown: 140, forward: 3, guard: 9, middle: 4, swap: 14 }

export const WIN = 30000
const NEAR_WIN = WIN - 500
const INF = 32000
const MAX_PLY = 72
const WIDE = 96
const TT_BITS = 16
const TT_SIZE = 1 << TT_BITS

export type RootMove = { readonly move: Move; score: number; /** False when only known to be no better than `score`. */ exact: boolean }

type Limits = {
  /** The deepest it looks, in moves of either side. */
  readonly depth: number
  /** The most positions it looks at. The first depth is always finished. */
  readonly nodes: number
  /** Moves this near the best get a true score, for a choice among them. */
  readonly margin: number
}

export class Search {
  readonly roots: RootMove[] = []
  nodes = 0
  /** The last depth finished. */
  depth = 0
  done = false

  private readonly rules: Rules
  private readonly pond: Pond
  private readonly taste: Taste
  private readonly near: Int8Array
  private readonly n: number
  private readonly b: Board
  private turn: Side = 1
  private readonly limits: Limits

  // The board's key, kept as moves are made: two words of random bits a pad and kind.
  private keyA = 0
  private keyB = 0
  private readonly zobA: Int32Array
  private readonly zobB: Int32Array
  private readonly past = new Map<number, number>()

  // Per ply.
  private ply = 0
  private readonly count = new Int16Array(MAX_PLY)
  private readonly index = new Int16Array(MAX_PLY)
  private readonly alpha = new Int32Array(MAX_PLY)
  private readonly alpha0 = new Int32Array(MAX_PLY)
  private readonly beta = new Int32Array(MAX_PLY)
  private readonly best = new Int32Array(MAX_PLY)
  private readonly bestAt = new Int32Array(MAX_PLY)
  private readonly left = new Int16Array(MAX_PLY)
  private readonly kA = new Int32Array(MAX_PLY)
  private readonly kB = new Int32Array(MAX_PLY)
  private readonly undoKind = new Int8Array(MAX_PLY)
  private readonly undoCrowned = new Int32Array(MAX_PLY)
  private readonly undoMove = new Int32Array(MAX_PLY)
  private readonly crownedJust = new Uint8Array(MAX_PLY)
  private readonly quiet = new Uint8Array(MAX_PLY)
  private readonly killer = new Int32Array(MAX_PLY)
  // Moves: from | to << 6, and the hopped pads as bits.
  private readonly mv = new Int32Array(MAX_PLY * WIDE)
  private readonly mc = new Int32Array(MAX_PLY * WIDE)
  private readonly ms = new Int32Array(MAX_PLY * WIDE)
  private readonly history = new Int32Array(4096)

  private readonly ttKey = new Int32Array(TT_SIZE)
  private readonly ttMove = new Int32Array(TT_SIZE)
  private readonly ttScore = new Int16Array(TT_SIZE)
  /** Depth << 2 | kind (1 exact, 2 at least, 3 at most). */
  private readonly ttInfo = new Int16Array(TT_SIZE)

  // The root.
  private rootAt = 0
  private rootBest = -INF
  private order: number[] = []
  private next: { score: number; exact: boolean }[] = []
  private inside = false
  private returning = false
  private ret = 0
  private readonly rootMv: number[] = []
  private readonly rootMc: number[] = []

  /** `past`: keys of positions already seen in the game (`keyOf`), so a repeat reads as level. */
  constructor(rules: Rules, board: Board, turn: Side, limits: Limits, taste: Taste = PLAIN, past: readonly string[] = []) {
    this.rules = rules
    this.pond = pondOf(rules)
    this.near = this.pond.near
    this.n = this.pond.count
    this.taste = taste
    this.b = board.slice()
    this.turn = turn
    this.limits = limits
    const { a, b } = zobrist()
    this.zobA = a
    this.zobB = b
    for (const text of past) this.past.set(this.hashText(text), 1)
    this.rehash()
    for (const move of movesFor(rules, board, turn)) {
      this.roots.push({ move, score: 0, exact: false })
      this.rootMv.push(move.from | ((move.path[move.path.length - 1] as number) << 6))
      this.rootMc.push(move.caps.reduce((bits, c) => bits | (1 << c), 0))
    }
    this.order = this.roots.map((_, i) => i)
    if (this.roots.length === 0) this.done = true
  }

  /** The best move found so far. */
  get choice(): RootMove | null {
    return this.roots[this.order[0] ?? -1] ?? null
  }

  private high = -INF
  /** The most the side to move is known to have: a better move found in a depth not finished counts in full here, where `choice` only puts it first. */
  get known(): number {
    return Math.max(this.high, this.choice?.score ?? -INF)
  }

  /** Look at about `budget` more positions. True when finished. */
  step(budget: number): boolean {
    const until = this.nodes + budget
    while (!this.done && this.nodes < until) {
      const stop = this.depth > 0 ? Math.min(until, this.limits.nodes) : until
      if (!this.inside) {
        if (this.rootAt >= this.order.length) {
          this.finishDepth()
          continue
        }
        this.enterRoot()
      }
      this.run(stop)
      if (this.inside && this.depth > 0 && this.nodes >= this.limits.nodes) {
        for (let p = this.ply - 1; p >= 0; p--) this.unmake(p)
        this.inside = false
        this.giveUpDepth()
      }
    }
    return this.done
  }

  /** Think to the end at once. */
  finish(): this {
    while (!this.step(1 << 20)) {}
    return this
  }

  // ─── The root ──────────────────────────────────────────────────────────────

  private enterRoot(): void {
    const i = this.order[this.rootAt] as number
    this.ply = 0
    this.kA[0] = this.keyA
    this.kB[0] = this.keyB
    this.make(0, this.rootMv[i] as number, this.rootMc[i] as number)
    const floor = Math.max(-INF, this.rootBest - this.limits.margin - 1)
    this.inside = true
    this.returning = false
    this.ply = 1
    this.enter(-INF, -floor, this.depth)
  }

  private leaveRoot(value: number): void {
    this.unmake(0)
    this.inside = false
    const floor = Math.max(-INF, this.rootBest - this.limits.margin - 1)
    this.next[this.order[this.rootAt] as number] = { score: value, exact: value > floor }
    if (value > this.rootBest) this.rootBest = value
    this.rootAt += 1
    if (this.depth > 0 && this.nodes >= this.limits.nodes) this.giveUpDepth()
  }

  private finishDepth(): void {
    for (const [i, r] of this.roots.entries()) {
      const n = this.next[i]
      if (n) {
        r.score = n.score
        r.exact = n.exact
      }
    }
    this.sort()
    this.depth += 1
    this.next = []
    this.rootAt = 0
    const best = this.choice?.score ?? 0
    this.rootBest = -INF
    if (this.depth >= this.limits.depth || this.nodes >= this.limits.nodes || Math.abs(best) >= NEAR_WIN || (this.roots.length === 1 && this.depth >= 2)) this.done = true
  }

  /** Out of thought part way through a depth: what it has shown of the moves looked at first still counts. */
  private giveUpDepth(): void {
    const seen = this.next[this.order[0] as number]
    // A better move found deeper than the old best is worth having; the rest keep their scores.
    if (seen) {
      let top = this.order[0] as number
      for (let k = 1; k < this.rootAt; k++) {
        const i = this.order[k] as number
        const n = this.next[i]
        if (n?.exact && n.score > (this.next[top]?.score ?? -INF)) top = i
      }
      if (top !== this.order[0]) {
        const old = this.roots[this.order[0] as number] as RootMove
        const r = this.roots[top] as RootMove
        this.high = this.next[top]?.score ?? -INF
        r.score = old.score + 1
        r.exact = true
        this.sort()
      }
    }
    this.done = true
  }

  private sort(): void {
    const at = new Map(this.order.map((i, k) => [i, k]))
    this.order.sort((x, y) => {
      const a = this.roots[x] as RootMove
      const b = this.roots[y] as RootMove
      return b.score - a.score || Number(b.exact) - Number(a.exact) || (at.get(x) as number) - (at.get(y) as number)
    })
  }

  /** The moves it sees here, as [from, to, hopped pads as bits]: for the tests. */
  list(): [number, number, number][] {
    let count = this.hops(0)
    if (count === 0 || !this.rules.must) count = this.steps(0, count)
    return Array.from({ length: count }, (_, k) => [(this.mv[k] as number) & 63, (this.mv[k] as number) >> 6, this.mc[k] as number])
  }

  // ─── The tree ──────────────────────────────────────────────────────────────

  private run(stop: number): void {
    while (true) {
      if (this.returning) {
        this.returning = false
        const p = this.ply - 1
        if (p === 0) {
          this.leaveRoot(0 - this.ret)
          return
        }
        this.ply = p
        this.unmake(p)
        const v = 0 - this.ret
        const at = p * WIDE + (this.index[p] as number) - 1
        if (v > (this.best[p] as number)) {
          this.best[p] = v
          this.bestAt[p] = this.mv[at] as number
          if (v > (this.alpha[p] as number)) this.alpha[p] = v
          if (v >= (this.beta[p] as number)) {
            if (this.mc[at] === 0) {
              this.killer[p] = this.mv[at] as number
              const h = (this.mv[at] as number) & 4095
              this.history[h] = Math.min(1 << 20, (this.history[h] as number) + (this.left[p] as number) * (this.left[p] as number) + 1)
            }
            this.leave(p, v)
            continue
          }
        }
      }
      const p = this.ply
      const i = this.index[p] as number
      if (i >= (this.count[p] as number)) {
        this.leave(p, this.best[p] as number)
        continue
      }
      if (this.nodes >= stop) return
      this.pickNext(p, i)
      this.index[p] = i + 1
      const at = p * WIDE + i
      this.make(p, this.mv[at] as number, this.mc[at] as number)
      this.ply = p + 1
      this.enter(-(this.beta[p] as number), -(this.alpha[p] as number), (this.left[p] as number) - 1)
    }
  }

  private answer(v: number): void {
    this.ret = v
    this.returning = true
  }

  private leave(p: number, v: number): void {
    if (!this.quiet[p]) this.remember(p, v)
    this.answer(v)
  }

  /** Look at the position now on the board, at `this.ply`: answer at once, or list its moves. */
  private enter(alpha: number, beta: number, left: number): void {
    const p = this.ply
    this.nodes += 1
    this.kA[p] = this.keyA
    this.kB[p] = this.keyB
    if (this.crownedJust[p - 1] && this.rules.goal === "crown") {
      this.answer(-(WIN - p))
      return
    }
    // A position met again, in this line or in the game before it, is level.
    for (let q = p - 2; q >= 0; q -= 2) {
      if (this.kA[q] === this.keyA && this.kB[q] === this.keyB) {
        this.answer(0)
        return
      }
    }
    if (this.past.size > 0 && this.past.has(this.keyA)) {
      this.answer(0)
      return
    }
    if (p >= MAX_PLY - 1) {
      this.answer(this.weigh())
      return
    }

    const depth = Math.max(0, left)
    const slot = this.keyB & (TT_SIZE - 1)
    let hint = 0
    if (this.ttKey[slot] === this.keyA && this.ttInfo[slot] !== 0) {
      hint = this.ttMove[slot] as number
      const info = this.ttInfo[slot] as number
      if (info >> 2 >= depth) {
        let s = this.ttScore[slot] as number
        if (s > NEAR_WIN) s -= p
        else if (s < -NEAR_WIN) s += p
        const kind = info & 3
        if (kind === 1 || (kind === 2 && s >= beta) || (kind === 3 && s <= alpha)) {
          this.answer(s)
          return
        }
      }
    }

    let count = this.hops(p)
    this.quiet[p] = 0
    let best = -INF
    if (count === 0 || !this.rules.must) {
      if (left <= 0) {
        // Quiet, or free to be: the position is worth what it looks like, unless a hop does better.
        if (count === 0 && !this.canStep()) {
          this.answer(this.stuck(p))
          return
        }
        best = this.weigh()
        if (count === 0 || best >= beta) {
          this.answer(best)
          return
        }
        if (best > alpha) alpha = best
        this.quiet[p] = 1
      } else {
        count = this.steps(p, count)
        if (count === 0) {
          this.answer(this.stuck(p))
          return
        }
      }
    }
    this.count[p] = count
    this.index[p] = 0
    this.alpha[p] = alpha
    this.alpha0[p] = alpha
    this.beta[p] = beta
    this.best[p] = best
    this.bestAt[p] = 0
    this.left[p] = depth
    // A lone answer costs no depth.
    if (count === 1 && left > 0 && p < 40) this.left[p] = depth + 1
    const from = p * WIDE
    const killer = this.killer[p] as number
    for (let k = 0; k < count; k++) {
      const m = this.mv[from + k] as number
      const c = this.mc[from + k] as number
      this.ms[from + k] = m === hint ? 1 << 30 : c !== 0 ? (1 << 24) + (bits(c) << 20) : m === killer ? 1 << 23 : (this.history[m & 4095] as number)
    }
  }

  private stuck(p: number): number {
    return this.rules.goal === "lose" ? WIN - p : -(WIN - p)
  }

  private pickNext(p: number, i: number): void {
    const from = p * WIDE
    const end = from + (this.count[p] as number)
    const a = from + i
    let top = a
    for (let k = a + 1; k < end; k++) if ((this.ms[k] as number) > (this.ms[top] as number)) top = k
    if (top === a) return
    const { mv, mc, ms } = this
    const v = mv[a] as number
    const c = mc[a] as number
    const s = ms[a] as number
    mv[a] = mv[top] as number
    mc[a] = mc[top] as number
    ms[a] = ms[top] as number
    mv[top] = v
    mc[top] = c
    ms[top] = s
  }

  private remember(p: number, v: number): void {
    const a = this.kA[p] as number
    const slot = (this.kB[p] as number) & (TT_SIZE - 1)
    let s = v
    if (s > NEAR_WIN) s += p
    else if (s < -NEAR_WIN) s -= p
    const kind = v >= (this.beta[p] as number) ? 2 : v > (this.alpha0[p] as number) ? 1 : 3
    this.ttKey[slot] = a
    this.ttMove[slot] = this.bestAt[p] as number
    this.ttScore[slot] = s
    this.ttInfo[slot] = ((this.left[p] as number) << 2) | kind
  }

  // ─── Making and taking back ────────────────────────────────────────────────

  private toggle(sq: number, kind: number): void {
    const z = sq * 5 + kind + 2
    this.keyA ^= this.zobA[z] as number
    this.keyB ^= this.zobB[z] as number
  }

  private make(p: number, m: number, caps: number): void {
    const { b } = this
    const from = m & 63
    const to = (m >> 6) & 63
    const kind = b[from] as number
    const crowned = (kind === 1 || kind === -1) && this.pond.row[to] === crownRow(this.pond.size, this.turn)
    const lands = crowned ? kind * 2 : kind
    this.toggle(from, kind)
    b[from] = 0
    let kings = 0
    for (let c = caps; c !== 0; c &= c - 1) {
      const sq = 31 - Math.clz32(c & -c)
      const was = b[sq] as number
      if (was === 2 || was === -2) kings |= 1 << sq
      this.toggle(sq, was)
      b[sq] = 0
    }
    b[to] = lands
    this.toggle(to, lands)
    this.keyA ^= TURN_A
    this.keyB ^= TURN_B
    this.undoKind[p] = kind
    this.undoCrowned[p] = kings
    this.undoMove[p] = m
    this.crownedJust[p] = crowned ? 1 : 0
    this.capsAt[p] = caps
    this.turn = this.turn === 1 ? -1 : 1
  }
  private readonly capsAt = new Int32Array(MAX_PLY)

  private unmake(p: number): void {
    const { b } = this
    const m = this.undoMove[p] as number
    const theirs = this.turn
    this.turn = this.turn === 1 ? -1 : 1
    b[(m >> 6) & 63] = 0
    b[m & 63] = this.undoKind[p] as number
    const kings = this.undoCrowned[p] as number
    for (let c = this.capsAt[p] as number; c !== 0; c &= c - 1) {
      const sq = 31 - Math.clz32(c & -c)
      b[sq] = (kings >>> sq) & 1 ? theirs * 2 : theirs
    }
    this.keyA = this.kA[p] as number
    this.keyB = this.kB[p] as number
  }

  // ─── Lists of moves ────────────────────────────────────────────────────────

  private hopCount = 0
  private hopBase = 0

  private hops(p: number): number {
    const { b, n, turn } = this
    this.hopCount = 0
    this.hopBase = p * WIDE
    const enemyA = -turn
    const enemyB = -turn * 2
    const { near } = this
    for (let i = 0; i < n; i++) {
      const kind = b[i] as number
      if (kind === turn) {
        const lo = this.rules.back ? 0 : turn === 1 ? 0 : 2
        const hi = this.rules.back ? 4 : lo + 2
        for (let d = lo; d < hi; d++) {
          const o = near[i * 4 + d] as number
          if (o < 0 || (b[o] !== enemyA && b[o] !== enemyB)) continue
          const l = near[o * 4 + d] as number
          if (l < 0 || b[l] !== 0) continue
          b[i] = 0
          this.hop(i, i, 0, lo, hi, false)
          b[i] = kind
          break
        }
      } else if (kind === turn * 2) {
        b[i] = 0
        this.hop(i, i, 0, 0, 4, this.rules.fly)
        b[i] = kind
      }
    }
    return this.hopCount
  }

  /** Whether a hop can go on from here, with these already hopped. */
  private canHop(at: number, gone: number, lo: number, hi: number, fly: boolean): boolean {
    for (let d = lo; d < hi; d++) if (this.over(at, gone, d, fly) >= 0) return true
    return false
  }

  private over(at: number, gone: number, d: number, fly: boolean): number {
    const { b, near } = this
    let o = near[at * 4 + d] as number
    if (fly) while (o >= 0 && b[o] === 0) o = near[o * 4 + d] as number
    if (o < 0 || (b[o] as number) * this.turn >= 0 || (gone >>> o) & 1) return -1
    const l = near[o * 4 + d] as number
    return l >= 0 && b[l] === 0 ? o : -1
  }

  private hop(start: number, at: number, gone: number, lo: number, hi: number, fly: boolean): void {
    const { b, near } = this
    let any = false
    for (let d = lo; d < hi; d++) {
      const o = this.over(at, gone, d, fly)
      if (o < 0) continue
      any = true
      const now = gone | (1 << o)
      let l = near[o * 4 + d] as number
      if (!fly) {
        this.hop(start, l, now, lo, hi, false)
        continue
      }
      const first = l
      let on = false
      for (; l >= 0 && b[l] === 0; l = near[l * 4 + d] as number) if (this.canHop(l, now, lo, hi, true)) {
        on = true
        break
      }
      for (l = first; l >= 0 && b[l] === 0; l = near[l * 4 + d] as number) {
        if (!on || this.canHop(l, now, lo, hi, true)) this.hop(start, l, now, lo, hi, true)
      }
    }
    if (any || gone === 0) return
    const m = start | (at << 6)
    const { hopBase, mv, mc } = this
    // Two ways round to the same end are one move to a thinker.
    for (let k = 0; k < this.hopCount; k++) if (mv[hopBase + k] === m && mc[hopBase + k] === gone) return
    if (this.hopCount >= WIDE) return
    mv[hopBase + this.hopCount] = m
    mc[hopBase + this.hopCount] = gone
    this.hopCount += 1
  }

  private canStep(): boolean {
    const { b, n, turn, near } = this
    for (let i = 0; i < n; i++) {
      const kind = b[i] as number
      if (kind * turn <= 0) continue
      const all = kind === turn * 2
      for (let d = all || turn === 1 ? 0 : 2; d < (all || turn === -1 ? 4 : 2); d++) {
        const o = near[i * 4 + d] as number
        if (o >= 0 && b[o] === 0) return true
      }
    }
    return false
  }

  private steps(p: number, count: number): number {
    const { b, n, turn, near, mv, mc } = this
    const base = p * WIDE
    const { fly } = this.rules
    for (let i = 0; i < n; i++) {
      const kind = b[i] as number
      if (kind * turn <= 0) continue
      const all = kind === turn * 2
      for (let d = all || turn === 1 ? 0 : 2; d < (all || turn === -1 ? 4 : 2); d++) {
        let o = near[i * 4 + d] as number
        while (o >= 0 && b[o] === 0 && count < WIDE) {
          mv[base + count] = i | (o << 6)
          mc[base + count] = 0
          count += 1
          if (!all || !fly) break
          o = near[o * 4 + d] as number
        }
      }
    }
    return count
  }

  // ─── What a position is worth, to the side to move ─────────────────────────

  private weigh(): number {
    const { b, n, taste } = this
    const { row, col, size } = this.pond
    let mine = 0
    let theirs = 0
    let score = 0
    let kingsUp = 0
    let kingsDown = 0
    const crown = this.rules.fly ? taste.crown + 160 : taste.crown
    const last = size - 1
    for (let i = 0; i < n; i++) {
      const kind = b[i] as number
      if (kind === 0) continue
      const y = row[i] as number
      const x = col[i] as number
      const middle = x > 1 && x < last - 1 ? taste.middle : 0
      if (kind > 0) {
        mine += 1
        if (kind === 2) {
          kingsUp += 1
          score += crown + middle + (y > 0 && y < last ? taste.middle : 0)
        } else score += 100 + (last - y) * taste.forward + middle + (y === last ? taste.guard : 0)
      } else {
        theirs += 1
        if (kind === -2) {
          kingsDown += 1
          score -= crown + middle + (y > 0 && y < last ? taste.middle : 0)
        } else score -= 100 + y * taste.forward + middle + (y === 0 ? taste.guard : 0)
      }
    }
    const { goal } = this.rules
    if (goal === "lose") {
      // Fewer is better, and a frog that can be made to hop is a frog to give away to.
      score = (theirs - mine) * 100 + (kingsDown - kingsUp) * 30
    } else {
      if (goal === "crown") score += this.dash()
      const total = mine + theirs
      if (mine !== theirs && total > 0) {
        score += Math.round((taste.swap * 8 * (mine - theirs)) / total)
        // Far ahead with few left: go and get them, so a won game ends.
        if (total <= 8 && kingsUp + kingsDown > 0) score += mine > theirs ? -this.apart() : this.apart()
      }
    }
    // A small thing for having the move, so an even position is not dead level.
    return (this.turn === 1 ? score : -score) + 2
  }

  /** How far the two sides stand from each other, all pairs, on average. */
  private apart(): number {
    const { b, n } = this
    const { row, col } = this.pond
    let sum = 0
    let pairs = 0
    for (let i = 0; i < n; i++) {
      if ((b[i] as number) <= 0) continue
      for (let j = 0; j < n; j++) {
        if ((b[j] as number) >= 0) continue
        sum += Math.max(Math.abs((row[i] as number) - (row[j] as number)), Math.abs((col[i] as number) - (col[j] as number)))
        pairs += 1
      }
    }
    return pairs === 0 ? 0 : Math.round((sum * 4) / pairs)
  }

  /** The race to one crown: the nearest frog counts for much more than the rest. */
  private dash(): number {
    const { b, n } = this
    const { row, size } = this.pond
    let up = size
    let down = size
    for (let i = 0; i < n; i++) {
      const y = row[i] as number
      if ((b[i] as number) > 0) up = Math.min(up, y)
      else if ((b[i] as number) < 0) down = Math.min(down, size - 1 - y)
    }
    return (down - up) * 18
  }

  // ─── Keys ──────────────────────────────────────────────────────────────────

  private rehash(): void {
    this.keyA = 0
    this.keyB = 0
    for (let i = 0; i < this.n; i++) if (this.b[i] !== 0) this.toggle(i, this.b[i] as number)
    if (this.turn === -1) {
      this.keyA ^= TURN_A
      this.keyB ^= TURN_B
    }
  }

  private hashText(text: string): number {
    let a = 0
    for (let i = 0; i < this.n; i++) {
      const kind = "RrxmM".indexOf(text[i] as string) - 2
      if (kind >= -2 && kind !== 0) a ^= this.zobA[i * 5 + kind + 2] as number
    }
    return text[this.n] === "-" ? a ^ TURN_A : a
  }
}

const bits = (v: number): number => {
  let n = 0
  for (let c = v; c !== 0; c &= c - 1) n += 1
  return n
}

const TURN_A = 0x5bd1e995 | 0
const TURN_B = 0x1b873593 | 0
let words: { a: Int32Array; b: Int32Array } | null = null
function zobrist(): { a: Int32Array; b: Int32Array } {
  if (words) return words
  const rng = new Rng(20261)
  const a = new Int32Array(32 * 5)
  const b = new Int32Array(32 * 5)
  for (let i = 0; i < a.length; i++) {
    a[i] = (rng.next() * 4294967296) | 0
    b[i] = (rng.next() * 4294967296) | 0
  }
  words = { a, b }
  return words
}

/** A position as text: the board, then whose move. */
export const keyOf = (text: string, turn: Side): string => `${text}${turn === 1 ? "+" : "-"}`
