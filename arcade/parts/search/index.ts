// How an opponent thinks: a game-tree search for two sides, one move at a
// time, that never holds a frame. It keeps its own stack instead of calling
// itself, so it can stop after any position and go on from the same place in
// the next frame. No chance in it: a mistake is made afterwards, on purpose,
// from a seed.
//
//   `SearchGame`   the rules (`../turns`), with a key and a judge
//   `Search`       alpha-beta, a move deeper each time round, with a table
//   `Skill`, `skillAt`, `eased`, `choose`
//                  one dial from a careless player to the best there is, and
//                  how a character errs
//   `rival`        an `Opponent` for a `Match`; `advise` the best move, to show
//   `./teach.ts`   a hint that leaves the child something to find

import type { Rng } from "../rng/index.ts"
import { EASE_MOST, type Opponent, type Side, type Thinker, type TurnRules } from "../turns/index.ts"

export * from "./teach.ts"

export type SearchGame<S, M extends number | string> = TurnRules<S, M> & {
  /**
   * The position as text or a number. Two positions with one key must be
   * worth the same: whose move it is belongs in it unless the board says so,
   * and so does whatever else decides (a passed turn, repeats).
   */
  readonly key: (s: S) => string | number
  /** How good it looks for `side`, when it is not over: within 1,000 either way, and the other side's view is its negative. */
  readonly judge: (s: S, side: Side) => number
  /** Something is about to be taken: do not judge here, look on. For games of captures. */
  readonly restless?: (s: S) => boolean
}

export const WIN = 1_000_000
/** Past this a win is certain; below its negative, a loss. */
export const PROVEN = 900_000
const INF = 2_000_000
const JUDGE_MOST = 100_000
const DEEPEST = 64
/** How far past the last look a restless position is followed. */
const RESTLESS = 6
/** Positions looked at between two glances at the clock. */
const SLICE = 24

export type Scored<M> = { readonly move: M; readonly score: number }
export type SearchLimits = {
  /** Moves ahead, at most. */
  readonly depth: number
  /** Positions, at most. The same number gives the same answer on every device; every move is always looked at once. */
  readonly nodes: number
  /** Moves this near the best are scored exactly, so a choice among them is honest. Infinity: all of them. */
  readonly margin: number
}

type Frame<S, M> = { s: S; me: Side; moves: M[]; next: number; alpha: number; beta: number; from: number; top: number; topMove: M; depth: number; key: string | number; /** Some line below was judged, not finished. */ cut: boolean }
type Kept<M> = { readonly depth: number; readonly score: number; readonly kind: "exact" | "least" | "most"; readonly move: M; /** Followed to the end every way: true at any depth. */ readonly whole: boolean }

export class Search<S, M extends number | string> {
  /** Positions looked at. */
  nodes = 0
  /** The depth last finished in full. */
  reached = 0
  done = false
  /** The game was followed to its end every way: the scores are the truth. */
  solved = false
  /** Every move, best first, as of the last finished depth. */
  scores: readonly Scored<M>[]

  private readonly game: SearchGame<S, M>
  private readonly root: S
  private readonly me: Side
  private readonly limits: SearchLimits
  private readonly table = new Map<string | number, Kept<M>>()
  /** How often a move has cut a branch short: tried earlier next time. */
  private readonly liked = new Map<M, number>()
  private readonly stack: Frame<S, M>[] = []
  private depth = 1
  private at = 0
  private best = -INF
  private fresh: Scored<M>[] = []
  private inChild = false
  /** Some line this time round was judged and not finished. */
  private cut = false
  private value = 0

  constructor(game: SearchGame<S, M>, state: S, limits: SearchLimits) {
    this.game = game
    this.root = state
    this.me = game.turn(state)
    this.limits = limits
    this.scores = game.over(state) !== null ? [] : game.moves(state).map((move) => ({ move, score: 0 }))
    this.done = this.scores.length === 0
  }

  get considering(): M | undefined {
    return (this.scores[this.at] ?? this.scores[0])?.move
  }

  /** Look at up to `quota` more positions. True when finished. */
  step(quota: number): boolean {
    const until = this.nodes + quota
    while (!this.done) {
      if (this.inChild) {
        if (!this.run(until)) {
          if (this.spent) this.done = true
          return this.done
        }
        this.inChild = false
        this.rootValue(this.value)
      } else if (this.at >= this.scores.length) this.finishDepth()
      else if (this.spent) this.done = true
      else if (this.nodes >= until) return false
      else {
        const s = this.game.play(this.root, (this.scores[this.at] as Scored<M>).move)
        this.nodes += 1
        const floor = this.limits.margin === Number.POSITIVE_INFINITY ? -INF : Math.max(-INF, this.best - this.limits.margin - 1)
        const v = this.enter(s, 1, this.depth - 1, this.me, floor, INF)
        if (v === null) this.inChild = true
        else this.rootValue(v)
      }
    }
    return true
  }
  /** Think for about `ms`: it looks at the clock often enough that a frame is not missed. With 0, only says whether it has finished. */
  think(ms: number, clock: () => number = () => performance.now()): boolean {
    if (ms <= 0) return this.done
    const until = clock() + ms
    while (!this.step(SLICE)) if (clock() >= until) return false
    return true
  }
  /** To the end, at once: for tools and tests. */
  finish(): this {
    while (!this.step(1 << 16)) {
      // Going on.
    }
    return this
  }

  /** The budget is gone. The first look at every move is always finished. */
  private get spent(): boolean {
    return this.reached > 0 && this.nodes >= this.limits.nodes
  }
  private rootValue(score: number): void {
    // A draw is 0 and never -0.
    this.fresh.push({ move: (this.scores[this.at] as Scored<M>).move, score: score + 0 })
    this.best = Math.max(this.best, score)
    this.at += 1
  }
  private finishDepth(): void {
    // A stable sort: equal scores keep the last order.
    this.scores = this.fresh.sort((a, b) => b.score - a.score)
    this.reached = this.depth
    this.solved = !this.cut
    const { best } = this
    this.fresh = []
    this.at = 0
    this.best = -INF
    this.cut = false
    this.depth += 1
    const settled = this.solved || this.scores.length === 1 || (this.limits.margin === 0 && best >= PROVEN) || best <= -PROVEN
    if (settled || this.depth > Math.min(this.limits.depth, DEEPEST)) this.done = true
  }

  // ─── The tree ──────────────────────────────────────────────────────────────

  /**
   * A position `ply` moves on, worth something at once (from `parent`'s side),
   * or a frame opened for it (`null`). The window is the parent's.
   */
  private enter(s: S, ply: number, depth: number, parent: Side, alpha: number, beta: number): number | null {
    const { game } = this
    const over = game.over(s)
    if (over !== null) return over === "draw" ? 0 : over === parent ? WIN - ply : -(WIN - ply)
    const above = this.stack.at(-1)
    const judged = () => {
      if (above) above.cut = true
      else this.cut = true
    }
    if (ply >= DEEPEST || (depth <= 0 && !(depth > -RESTLESS && game.restless?.(s)))) {
      judged()
      return Math.max(-JUDGE_MOST, Math.min(JUDGE_MOST, game.judge(s, parent)))
    }
    const me = game.turn(s)
    // A side that moves again keeps its own view.
    const [a, b] = me === parent ? [alpha, beta] : [-beta, -alpha]
    const key = game.key(s)
    const kept = this.table.get(key)
    if (kept && (kept.whole || kept.depth >= depth)) {
      const score = kept.score >= PROVEN ? kept.score - ply : kept.score <= -PROVEN ? kept.score + ply : kept.score
      if (kept.kind === "exact" || (kept.kind === "least" && score >= b) || (kept.kind === "most" && score <= a)) {
        if (!kept.whole) judged()
        return me === parent ? score : -score
      }
    }
    const like = (m: M) => (kept && m === kept.move ? Number.POSITIVE_INFINITY : (this.liked.get(m) ?? 0))
    const moves = [...game.moves(s)].sort((x, y) => (like(x) === like(y) ? 0 : like(y) - like(x)))
    if (moves.length === 0) throw new Error("search: a position that is not over has no move: a side with nothing to do must have one that passes")
    this.stack.push({ s, me, moves, next: 0, alpha: a, beta: b, from: a, top: -INF, topMove: moves[0] as M, depth, key, cut: false })
    return null
  }

  /** Until the first frame is worth something (true, in `value`, from the root's side) or the quota is spent. */
  private run(until: number): boolean {
    const { stack } = this
    for (;;) {
      const f = stack.at(-1) as Frame<S, M>
      if (f.next >= f.moves.length) {
        const ply = stack.length
        this.keep(f, ply)
        stack.pop()
        const up = stack.at(-1)
        if (f.cut && Math.abs(f.top) < PROVEN) {
          if (up) up.cut = true
          else this.cut = true
        }
        const score = f.me === (up?.me ?? this.me) ? f.top : -f.top
        if (!up) {
          this.value = score
          return true
        }
        this.absorb(up, score)
        continue
      }
      if (this.nodes >= until || this.spent) return false
      const s = this.game.play(f.s, f.moves[f.next] as M)
      f.next += 1
      this.nodes += 1
      const v = this.enter(s, stack.length + 1, f.depth - 1, f.me, f.alpha, f.beta)
      if (v !== null) this.absorb(f, v)
    }
  }
  private absorb(f: Frame<S, M>, score: number): void {
    const move = f.moves[f.next - 1] as M
    if (score > f.top) {
      f.top = score
      f.topMove = move
    }
    f.alpha = Math.max(f.alpha, score)
    if (f.alpha < f.beta) return
    f.next = f.moves.length
    this.liked.set(move, (this.liked.get(move) ?? 0) + Math.max(1, f.depth) ** 2)
  }
  private keep(f: Frame<S, M>, ply: number): void {
    const score = f.top >= PROVEN ? f.top + ply : f.top <= -PROVEN ? f.top - ply : f.top
    this.table.set(f.key, { depth: f.depth, score, kind: f.top <= f.from ? "most" : f.top >= f.beta ? "least" : "exact", move: f.topMove, whole: !f.cut || Math.abs(f.top) >= PROVEN })
  }
}

// ─── How well it plays ───────────────────────────────────────────────────────

/** How a character plays. `skillAt` makes one from a dial; change a part to give it a manner. */
export type Skill = {
  readonly depth: number
  readonly nodes: number
  /** Its judgment is off by about this much, in the units of `judge`. */
  readonly blur: number
  /** How often it moves without looking, 0 to 1. */
  readonly slip: number
  /**
   * How often it sees that a move finishes the game: its own, and the one the
   * other side would answer with. A small child does not see the row of two,
   * which is not the same as judging it badly. Always, if left out.
   */
  readonly sees?: { readonly own: number; readonly theirs: number }
  /** Never a move that leaves the child lost, while there is another. */
  readonly gentle?: boolean
  /** It plays badly by its nature (its `judge` is upside down): noise would make it better, so it is never eased. */
  readonly poor?: boolean
}

/**
 * One dial, 0 to 1: at 0 a small child who looks one move ahead and often not
 * at all, at 1 the best it can within `best`. `unit`: what something that
 * matters is worth to `judge` (a piece, a row begun). Opponents in a row want
 * measuring against each other and against simulated children: the dial is
 * even in what it changes, not in how often it wins.
 */
export function skillAt(dial: number, best: { readonly depth: number; readonly nodes: number }, unit: number): Skill {
  const d = Math.max(0, Math.min(1, dial))
  return {
    depth: Math.max(1, Math.round(1 + (best.depth - 1) * d)),
    nodes: Math.round(60 * (Math.max(60, best.nodes) / 60) ** d),
    blur: unit * 1.5 * (1 - d) ** 1.5,
    slip: 0.4 * (1 - d) ** 2,
  }
}
/** The same character with its mind wandering a little: `ease` steps from `easeOf` in `../turns`. Nothing in it is ever better than before. */
export function eased(skill: Skill, ease: number, unit: number): Skill {
  const e = Math.max(0, Math.min(EASE_MOST, ease))
  if (e === 0 || skill.poor) return skill
  return {
    ...skill,
    depth: Math.min(skill.depth, Math.max(1, skill.depth - Math.floor(e / 2))),
    nodes: Math.min(skill.nodes, Math.max(60, Math.round(skill.nodes / (1 + e * 0.5)))),
    blur: skill.blur + e * unit * 0.2,
    slip: Math.max(skill.slip, Math.min(0.65, skill.slip + e * 0.06)),
    ...(skill.sees ? { sees: { own: skill.sees.own * (1 - e * 0.08), theirs: skill.sees.theirs * (1 - e * 0.08) } } : {}),
  }
}

/** The move this character makes of what was found. The mistakes are the seed's: the same match, the same mistakes. */
export function choose<M>(scores: readonly Scored<M>[], skill: Pick<Skill, "blur" | "slip">, rng: Rng): M {
  const [first] = scores
  if (!first) throw new Error("search: there is no move to choose")
  if (skill.slip > 0 && rng.chance(skill.slip)) return rng.pick(scores).move
  if (skill.blur <= 0) {
    // As good as each other: not the same one every time.
    return rng.pick(scores.filter((x) => x.score === first.score)).move
  }
  let best = first
  let top = Number.NEGATIVE_INFINITY
  for (const x of scores) {
    const seen = x.score + rng.normal() * skill.blur
    if (seen > top) {
      top = seen
      best = x
    }
  }
  return best.move
}

/**
 * What this character makes of the scores before it chooses. What it did not
 * see looks like any other move, so it may still be made, by luck. The scores
 * must all be exact (`margin: Infinity`).
 */
export function seenAs<S, M extends number | string>(game: TurnRules<S, M>, s: S, scores: readonly Scored<M>[], skill: Pick<Skill, "sees" | "gentle">, rng: Rng): readonly Scored<M>[] {
  const me = game.turn(s)
  let out = scores
  if (skill.gentle) {
    const kind = out.filter((x) => x.score < PROVEN)
    if (kind.length > 0) out = kind
  }
  const { sees } = skill
  if (!sees) return out
  const missesOwn = !rng.chance(sees.own)
  const missesTheirs = !rng.chance(sees.theirs)
  const finishes = (at: S, m: M, side: Side) => game.over(game.play(at, m)) === side
  const unseen = (x: Scored<M>) => {
    if (missesOwn && x.score >= PROVEN) return finishes(s, x.move, me)
    if (!missesTheirs || x.score > -PROVEN) return false
    const next = game.play(s, x.move)
    return game.over(next) === null && game.turn(next) !== me && game.moves(next).some((m) => finishes(next, m, me === 0 ? 1 : 0))
  }
  const hidden = new Set(out.filter(unseen))
  const plain = out.filter((x) => !hidden.has(x))
  if (hidden.size === 0) return out
  return out.map((x) => (hidden.has(x) ? { move: x.move, score: plain.length > 0 ? rng.pick(plain).score : 0 } : x)).sort((a, b) => b.score - a.score)
}

/** An opponent for a `Match`. */
export function rival<S, M extends number | string>(game: SearchGame<S, M>, who: { readonly skill: Skill; readonly unit: number; readonly pace: readonly [number, number]; readonly patience?: number }): Opponent<S, M> {
  return {
    pace: who.pace,
    patience: who.patience ?? 3,
    mind: (s, { rng, ease }): Thinker<M> => {
      const skill = eased(who.skill, ease, who.unit)
      // Who sees every move about as well weighs them all; a sharp one only those near the best.
      const search = new Search(game, s, { depth: skill.depth, nodes: skill.nodes, margin: skill.sees || skill.gentle ? Number.POSITIVE_INFINITY : skill.blur * 3 })
      return { think: (ms, clock) => search.think(ms, clock), decide: () => choose(seenAs(game, s, search.scores, skill, rng), skill, rng), looking: () => search.considering as M }
    },
  }
}

// ─── A hint ──────────────────────────────────────────────────────────────────

export type Advice<M> = Thinker<M> & {
  /** What is known of the move: it wins whatever comes, it cannot be made to lose, or it is the best that was seen. Praise only what is known. */
  readonly sure: () => "wins" | "holds" | "best"
}
/**
 * The best move there is within the budget, to show a child. Shown to whoever
 * waits, it plays the game: `guide` in ./teach.ts is the one to begin with. It has no
 * dial and makes no mistake. It never gives a move it knows to lose while
 * there is another; and where the game can be followed to its end it never
 * loses one that is not lost. Finished in full before it speaks: `patience`
 * of the match does not hurry it, so choose `nodes` a child will wait for.
 */
export function advise<S, M extends number | string>(game: SearchGame<S, M>, state: S, best: { readonly depth: number; readonly nodes: number }): Advice<M> {
  const search = new Search(game, state, { ...best, margin: 0 })
  return {
    think: (ms, clock) => search.think(ms, clock),
    decide: () => {
      const [first] = search.scores
      if (!first) throw new Error("search: there is no move to advise")
      return first.move
    },
    sure: () => {
      const score = search.scores[0]?.score ?? -WIN
      return score >= PROVEN ? "wins" : search.solved && score > -PROVEN ? "holds" : "best"
    },
    looking: () => search.considering as M,
  }
}
