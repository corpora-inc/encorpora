// One puzzle in play: the pool, the tray, the dealer, the score and the
// goals. Pure and deterministic: the same seed and the same moves give the
// same game, which is how the solver's proofs replay and a saved puzzle
// resumes.
//
// The swell: each placement that clears something raises it by one, and the
// clear's points are multiplied by it. Three placements in a row without a
// clear and it falls back to nothing. So the way to big points is to plan a
// clear into every tray.
//
// The sea star (endless): a row splashed is half of one, a column the other
// half. With both, a star opens where they cross: it washes the water around it
// and scores.
//
// Quiet water (endless): where nothing has been put down in a quarter of the
// pool for a while, kelp sprouts. A sprout is only seen. One piece put down
// anywhere in that quarter and it is gone; left alone for another hand, it takes
// root. So filling one corner over and over closes the rest of the pool, and
// playing all of it keeps it open.

import { Board, type Cell, type Outcome, PEARL, SLEEPER } from "./board.ts"
import { friendOf, GLOW, glowChance, SPECIES, WILD_WEIGHT } from "./creatures.ts"
import { canPlaceAll, clearsNow, type DealKind, deal } from "./dealer.ts"
import { Rng } from "./rng.ts"
import { CRUST, type Pool, POOLS, poolShapes, SHAPES } from "./shapes.ts"

export type GoalKind = "free" | "bloom" | "crust" | "kelp" | "pearl" | "score" | "lines"
export type Goal = { readonly kind: GoalKind; readonly need: number }

export type Mode = "level" | "endless" | "daily"

export type Setup = {
  readonly mode: Mode
  readonly board: Board
  readonly goals: readonly Goal[]
  /** The three-shell line: placements for three shells. It never ends a game; null: none. */
  readonly budget: number | null
  /** A level: the move from which the sea lends a hand: one shell is all it can bring by then, and whoever follows the hints has long finished. */
  readonly relief?: number
  /** From this move on each new hand brings a piece that can finish something, so that the last splash is more often the child's than the sea's. */
  readonly finishers?: number
  readonly pool: Pool
  readonly seed: number
  /** Hand-made deals, by turn (shape ids). */
  readonly script?: readonly (readonly number[])[]
  readonly gentle?: boolean
  readonly puffer?: number
}

/** A level or today's pool ends only when won: when nothing fits, the tide comes in. Endless ends stuck. */
export type Over = "won" | "stuck"

/** Endless: barnacles start drifting in at this score, hard ones later, and kelp takes root after that. */
export const BARNACLES_FROM = 300
export const HARD_FROM = 2500
export const KELP_FROM = 1500
export const KELP_STEP = 2500
/** A spawned cell that is kelp (the others are SLEEPER, PEARL, or a CRUST tile). */
export const KELP_ROOT = 9

/** A sea star's points, and what it washes free counts too. */
export const STAR_POINTS = 120
/** Endless: a line's points, before the swell and the lines with it. In a level it is 10. */
export const LINE_ENDLESS = 5
/** Moves with nothing put down in a quarter of the pool before kelp sprouts there; how many sprouts; and the open cells it always leaves. */
export const QUIET_MOVES = 3
const SPROUTS = 3
const QUIET_LEAVES = 2
/** For each sprout that a piece put down in its quarter sends away. */
export const SPROUT_POINTS = 10
/** No sprout takes root before this move: the first of a run is in sight for two hands. */
export const ROOTS_FROM = 9

/** Moves from one helping tide to the next, in a level gone on long. */
const RELIEF_EVERY = 5
/** It waits so long, and no longer, while a piece in the hand could win the pool: the last splash is the child's to make. */
const HAND_WAITS = 1

/** How far it washes, each way from where the row and the column cross. */
export const STAR_REACH = 2
/** Endless: until this score one of the three pieces can always clear a line, if any hand holds such a one. */
export const GENTLE_UNTIL = 600

/** A sea star that opened: where, which one of the run, its points and what it washed. */
export type StarBurst = Cell & { readonly n: number; readonly points: number; readonly outcome: Outcome }

/** What drifts in with a new hand in endless. */
export function driftFor(score: number, rng: Rng): { barnacles: number; kelp: number } {
  const barnacles = score >= BARNACLES_FROM && rng.next() < 0.45 ? 1 : 0
  // Kelp: one more every so many points, so a long run always meets its tide.
  const kelp = score < KELP_FROM ? 0 : Math.min(5, Math.floor((score - KELP_FROM) / KELP_STEP)) + (rng.next() < 0.5 ? 1 : 0)
  return { barnacles, kelp }
}

export const SWELL_MAX = 8
/** Placements without a clear before the swell falls. */
export const TIDE = 3
/** Undo keeps this many steps. */
export const UNDO_DEPTH = 5

export type MoveResult = {
  readonly outcome: Outcome
  readonly piece: number
  readonly slot: number
  readonly x: number
  readonly y: number
  readonly points: number
  /** Points from the clear alone (multiplied by the swell). */
  readonly clearPoints: number
  /** The swell after this move; whether it rose or fell. */
  readonly swell: number
  readonly swellRose: boolean
  readonly swellFell: boolean
  /** A new tray was dealt after this move. */
  readonly dealt: boolean
  readonly dealKind: DealKind | null
  /** Friends and pearls that washed in (endless). */
  readonly spawned: readonly (Cell & { readonly kind: number; readonly who: number })[]
  /** Endless: sprouts of kelp this piece sent away. */
  readonly shooed: readonly Cell[]
  /** Endless: the sea star this move finished. */
  readonly star: StarBurst | null
  /** A level or today's pool: nothing fit, so the tide came in (usually once) and did this. */
  readonly tide: readonly Outcome[]
  readonly over: Over | null
}

type Snapshot = {
  board: Board
  tray: (number | null)[]
  rng: number
  turn: number
  moves: number
  score: number
  swell: number
  tide: number
  lines: number
  freed: number
  bloomed: number
  crusts: number
  kelp: number
  pearls: number
  tides: number
  topSwell: number
  bestLines: number
  starRow: number
  starCol: number
  nextHand: number | null
  stars: number
  touched: number[]
  sprouts: Cell[]
  over: Over | null
  friends: number[]
}

export class Game {
  readonly mode: Mode
  readonly goals: readonly Goal[]
  readonly budget: number | null
  readonly relief: number | null
  private readonly finishers: number | null
  /** The move of the next helping tide. */
  private nextHand: number | null
  readonly basePool: Pool
  readonly script: readonly (readonly number[])[]
  readonly gentle: boolean
  readonly puffer: number
  board: Board
  tray: (number | null)[] = [null, null, null]
  rng: Rng
  /** Deals made so far. */
  turn = 0
  moves = 0
  score = 0
  swell = 0
  tide = 0
  lines = 0
  freed = 0
  bloomed = 0
  /** Crusts gone, kelp cut, pearls picked up. */
  crusts = 0
  kelp = 0
  pearls = 0
  /** Times the tide came in because nothing fit (each costs a shell). */
  tides = 0
  /** The highest swell reached, and the most lines cleared at once (endless goals). */
  topSwell = 0
  bestLines = 0
  /** Endless: the halves of a sea star, the row and the column splashed since the last one (-1: not yet), and the stars so far. */
  starRow = -1
  starCol = -1
  stars = 0
  /** Endless: the move that last put something down in each quarter of the pool (`quarterOf`). */
  touched = [0, 0, 0, 0]
  /** Endless: where kelp has sprouted, and takes root with the next hand if the water stays quiet. */
  sprouts: readonly Cell[] = []
  over: Over | null = null
  /** A wave was called this game (a revive). */
  revived = false
  /** The one free undo of this pool has been used. No undo gives it back. */
  undone = false
  /** Species freed this game, in order. */
  friends: number[] = []
  /** Counts the goals started from. */
  readonly start: { readonly sleepers: number; readonly buds: number; readonly crusts: number; readonly kelp: number }
  private readonly undoStack: Snapshot[] = []

  constructor(setup: Setup) {
    this.mode = setup.mode
    this.goals = setup.goals
    this.budget = setup.budget
    this.relief = setup.relief ?? null
    this.finishers = setup.finishers ?? null
    this.nextHand = this.relief
    this.basePool = setup.pool
    this.script = setup.script ?? []
    this.gentle = setup.gentle ?? false
    this.puffer = setup.puffer ?? 0
    this.board = setup.board
    this.rng = new Rng(setup.seed)
    this.start = { sleepers: setup.board.count(SLEEPER), buds: setup.board.count(2), crusts: setup.board.crusts(), kelp: setup.board.kelpCells() }
    this.refill()
  }

  /** The pool now: endless grows harder with the score. */
  pool(): Pool {
    if (this.mode !== "endless") return this.basePool
    if (this.score < 400) return POOLS.easy
    if (this.score < 2500) return POOLS.full
    return POOLS.deep
  }

  private refill(): DealKind {
    const result = deal(this.board.grid, this.rng, {
      pool: this.pool(),
      script: this.script[this.turn],
      gentle: this.gentle || (this.mode === "endless" && this.score < GENTLE_UNTIL),
      puffer: this.mode === "endless" ? (this.score > 600 ? 0.06 : 0) : this.puffer,
    })
    this.tray = [...result.pieces]
    if (this.lateOn()) this.bringFinisher()
    this.turn += 1
    return result.kind
  }

  /** Near the first helping tide, or past it, with something left that a piece can splash. */
  private lateOn(): boolean {
    return this.finishers !== null && this.moves >= this.finishers && !this.stillBuilding()
  }

  /** One of the hand becomes a piece that can, put in the right place now, do the most of what the pool asks for; the hand can still all be put down. */
  private bringFinisher(): void {
    let best = -1
    let most = 0
    for (const { shape: id } of poolShapes(this.pool())) {
      if (!clearsNow(this.board.grid, id)) continue
      const shape = SHAPES[id] as (typeof SHAPES)[number]
      for (const at of this.board.grid.placements(shape)) {
        const o = this.board.clone().place(shape, at & 15, at >> 4)
        const did = { free: o.freed.length, bloom: o.bloomed.length, pearl: o.pearls.length, kelp: o.kelpCut.length, crust: o.removed.filter((c) => c.mat === CRUST).length + o.cracked.length * 0.5, lines: 0, score: 0 }
        const n = this.goals.reduce((sum, g) => (this.progress(g.kind) >= g.need ? sum : sum + did[g.kind]), 0)
        if (n > most) {
          most = n
          best = id
        }
      }
    }
    if (best < 0 || this.tray.includes(best)) return
    for (const slot of [0, 1, 2]) {
      const hand = this.tray.map((id, i) => (i === slot ? best : (id as number)))
      if (!canPlaceAll(this.board.grid, hand)) continue
      this.tray = hand
      return
    }
  }

  /** A piece in the hand can win the pool now. */
  private canFinish(): boolean {
    return this.tray.some((id) => {
      if (id === null) return false
      const shape = SHAPES[id] as (typeof SHAPES)[number]
      return this.board.grid.placements(shape).some((at) => {
        const o = this.board.clone().place(shape, at & 15, at >> 4)
        const did: Record<GoalKind, number> = { free: o.freed.length, bloom: o.bloomed.length, pearl: o.pearls.length, kelp: o.kelpCut.length, crust: o.removed.filter((c) => c.mat === CRUST).length, lines: 0, score: 0 }
        return this.goals.every((g) => this.progress(g.kind) + did[g.kind] >= g.need)
      })
    })
  }

  /** Lines or points are still asked for. */
  private stillBuilding(): boolean {
    return this.goals.some((g) => (g.kind === "lines" || g.kind === "score") && this.progress(g.kind) < g.need)
  }

  progress(kind: GoalKind): number {
    switch (kind) {
      case "free":
        return this.freed
      case "bloom":
        return this.bloomed
      case "crust":
        return this.crusts
      case "kelp":
        return this.kelp
      case "pearl":
        return this.pearls
      case "score":
        return this.score
      case "lines":
        return this.lines
    }
  }

  goalsMet(): boolean {
    return this.goals.length > 0 && this.goals.every((g) => this.progress(g.kind) >= g.need)
  }

  movesLeft(): number | null {
    return this.budget === null ? null : Math.max(0, this.budget - this.moves)
  }

  canPlace(slot: number): boolean {
    const id = this.tray[slot]
    if (id === null || id === undefined) return false
    return this.board.grid.anyFit(SHAPES[id] as (typeof SHAPES)[number])
  }

  /** No piece in the tray fits anywhere. */
  stuck(): boolean {
    return this.tray.every((id, slot) => id === null || !this.canPlace(slot))
  }

  fits(slot: number, x: number, y: number): boolean {
    const id = this.tray[slot]
    if (id === null || id === undefined || this.over) return false
    return this.board.fits(SHAPES[id] as (typeof SHAPES)[number], x, y)
  }

  /** Place the piece in a tray slot. It must fit. */
  play(slot: number, x: number, y: number, keepUndo = true): MoveResult {
    const id = this.tray[slot]
    if (this.over) throw new Error("tidebloom: the game is over")
    if (id === null || id === undefined) throw new Error(`tidebloom: tray slot ${slot} is empty`)
    const shape = SHAPES[id] as (typeof SHAPES)[number]
    if (!this.board.fits(shape, x, y)) throw new Error(`tidebloom: ${shape.name} does not fit at ${x},${y}`)
    if (keepUndo) this.pushUndo()
    const outcome = this.board.place(shape, x, y)
    this.tray[slot] = null
    this.moves += 1

    const lineCount = outcome.rows.length + outcome.cols.length
    const cleared = lineCount > 0 || outcome.removed.length > 0 || outcome.cracked.length > 0
    const before = this.swell
    let clearPoints = 0
    this.bestLines = Math.max(this.bestLines, lineCount)
    if (cleared) {
      this.swell = Math.min(SWELL_MAX, this.swell + 1)
      this.topSwell = Math.max(this.topSwell, this.swell)
      this.tide = TIDE
      clearPoints = lineCount > 0 ? (this.mode === "endless" ? LINE_ENDLESS : 10) * lineCount * lineCount * this.swell : 3 * (outcome.removed.length + outcome.cracked.length) * this.swell
    } else {
      this.tide = Math.max(0, this.tide - 1)
      if (this.tide === 0) this.swell = 0
    }
    const star = this.mode === "endless" ? this.starFrom(outcome) : null
    const bonus = this.tally(outcome, lineCount) + (star?.points ?? 0)
    // In endless a piece is a point, whatever its size: a big one is no better than a small one.
    const points = shape.special ? 0 : this.mode === "endless" ? 1 : shape.cells.length
    for (const c of [...outcome.placed, ...(outcome.puff ? [outcome.puff] : [])]) this.touched[this.quarterOf(c)] = this.moves
    const shooed = this.sprouts.filter((c) => this.touched[this.quarterOf(c)] === this.moves)
    this.sprouts = this.sprouts.filter((c) => !shooed.includes(c))
    const shoo = shooed.length * SPROUT_POINTS
    this.score += points + clearPoints + bonus + shoo

    let dealt = false
    let dealKind: DealKind | null = null
    const spawned: (Cell & { kind: number; who: number })[] = []
    const tide: Outcome[] = []
    if (this.goalsMet()) this.over = "won"
    else {
      if (this.tray.every((t) => t === null)) {
        if (this.mode === "endless") spawned.push(...this.spawn())
        dealKind = this.refill()
        dealt = true
      }
      const hand = this.longGoing()
      if (hand && this.nextHand !== null) this.nextHand += RELIEF_EVERY
      if (this.stuck() || hand) {
        // A level or today's pool is never lost: the tide comes in by itself.
        if (this.mode !== "endless") {
          const tray = this.tray.join()
          tide.push(...this.tideIn(hand))
          if (this.tray.join() !== tray) dealt = true
        } else this.over = "stuck"
      }
    }
    return {
      outcome,
      piece: id,
      slot,
      x,
      y,
      points: points + clearPoints + bonus + shoo,
      shooed,
      clearPoints,
      swell: this.swell,
      swellRose: this.swell > before,
      swellFell: this.swell < before,
      dealt,
      dealKind,
      spawned,
      star,
      tide,
      over: this.over,
    }
  }

  /**
   * A level gone on so long that one shell is all it can bring: the sea lends a hand now and then, and it costs nothing.
   * Not where lines or points are still asked for: there the tide would wash away what the child is building.
   */
  private longGoing(): boolean {
    if (this.stillBuilding()) return false
    return this.nextHand !== null && this.moves >= this.nextHand && (this.moves >= this.nextHand + HAND_WAITS || !this.canFinish())
  }

  /** Which quarter of the pool a cell is in: 0 to 3, by reading. */
  quarterOf(c: Cell): number {
    return (c.x * 2 >= this.board.w ? 1 : 0) + (c.y * 2 >= this.board.h ? 2 : 0)
  }
  /** How many moves each quarter has been quiet. */
  get quiet(): readonly number[] {
    return this.touched.map((at) => this.moves - at)
  }

  /** A row splashed and a column splashed make a sea star, which washes around where they cross. */
  private starFrom(outcome: Outcome): StarBurst | null {
    this.starRow = outcome.rows[0] ?? this.starRow
    this.starCol = outcome.cols[0] ?? this.starCol
    if (this.starRow < 0 || this.starCol < 0) return null
    const x = this.starCol
    const y = this.starRow
    this.starRow = this.starCol = -1
    this.stars += 1
    const washed = this.board.sweep(starArea(this.board, x, y))
    return { x, y, n: this.stars, points: STAR_POINTS + this.tally(washed, 0), outcome: washed }
  }

  /** Endless: now and then a friend settles under the sand, or a pearl. */
  private spawn(): (Cell & { kind: number; who: number })[] {
    const out: (Cell & { kind: number; who: number })[] = []
    const b = this.board
    const open: Cell[] = []
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (!b.grid.isSolid(x, y) && !b.grid.isKelp(x, y) && b.under[b.index(x, y)] === 0) open.push({ x, y })
    if (open.length === 0) return out
    if (b.count(SLEEPER) < 2 && this.rng.next() < 0.5) {
      const cell = this.rng.pick(open)
      const wild = wildSpecies(this.rng)
      // Deep in a run a friend may wash in shimmering.
      const who = this.rng.next() < glowChance(this.score) ? wild + GLOW : wild
      b.setUnder(cell.x, cell.y, SLEEPER, who)
      out.push({ ...cell, kind: SLEEPER, who })
    }
    if (b.count(PEARL) < 2 && this.rng.next() < 0.2) {
      const free = open.filter((c) => b.under[b.index(c.x, c.y)] === 0)
      if (free.length > 0) {
        const cell = this.rng.pick(free)
        b.setUnder(cell.x, cell.y, PEARL)
        out.push({ ...cell, kind: PEARL, who: 0 })
      }
    }
    // Quiet water: what sprouted a hand ago takes root, and more sprouts. Always leaves a little open water there.
    const clear = (c: Cell) => !b.grid.isKelp(c.x, c.y) && b.under[b.index(c.x, c.y)] === 0
    const room = (quarter: number) => open.filter((c) => this.quarterOf(c) === quarter && clear(c))
    const waits = this.moves < ROOTS_FROM
    if (!waits) for (const c of this.sprouts) {
      if (!b.grid.isOpen(c.x, c.y) || !clear(c) || room(this.quarterOf(c)).length <= QUIET_LEAVES) continue
      b.setKelp(c.x, c.y)
      out.push({ ...c, kind: KELP_ROOT, who: 0 })
    }
    const sprouts: Cell[] = waits ? this.sprouts.filter((c) => b.grid.isOpen(c.x, c.y)) : []
    for (const [quarter, quiet] of this.quiet.entries()) {
      if (quiet < QUIET_MOVES || sprouts.some((c) => this.quarterOf(c) === quarter)) continue
      const sand = room(quarter)
      for (let k = 0; k < SPROUTS && sand.length > QUIET_LEAVES; k++) sprouts.push(...sand.splice(this.rng.int(sand.length), 1))
    }
    this.sprouts = sprouts
    // The tide rises with the score: barnacles settle on open sand, and kelp takes root.
    const drift = driftFor(this.score, this.rng)
    for (let k = 0; k < drift.barnacles + drift.kelp; k++) {
      const sand = open.filter((c) => !b.grid.isSolid(c.x, c.y) && !b.grid.isKelp(c.x, c.y) && b.under[b.index(c.x, c.y)] === 0)
      if (sand.length <= 10) break
      const cell = this.rng.pick(sand)
      if (k < drift.barnacles) {
        b.setTile(cell.x, cell.y, CRUST, b.nextPid++, this.score >= HARD_FROM && this.rng.next() < 0.3)
        out.push({ ...cell, kind: CRUST, who: 0 })
      } else {
        b.setKelp(cell.x, cell.y)
        out.push({ ...cell, kind: KELP_ROOT, who: 0 })
      }
    }
    return out
  }

  /**
   * A wave (a revive): the three neighbouring rows or columns with the most
   * tiles wash clean (crusts stay, and nothing under the sand wakes), and if
   * the tray still cannot all be placed, a fair tray washes in.
   */
  wave(): Outcome {
    this.revived = true
    if (this.over === "stuck") this.over = null
    return this.washIn()
  }

  /** The tide in a level: it washes until something fits, and counts. */
  private tideIn(kind = false): Outcome[] {
    this.tides += 1
    const out: Outcome[] = []
    for (let i = 0; i < 4; i++) {
      if (this.over === "stuck") this.over = null
      out.push(this.washIn(kind))
      if ((this.over as Over | null) !== "stuck") break
    }
    return out
  }

  /** Three lines wash clean and, if the tray still cannot all be placed, a fair tray washes in. */
  private washIn(kind = false): Outcome {
    const b = this.board
    const g = b.grid
    // The three neighbouring lines where the tide does most: tiles, and what sleeps under the sand.
    const worth = (x: number, y: number) => {
      if (g.isRock(x, y)) return 0
      const i = b.index(x, y)
      // In a pool gone on long it goes straight to what the pool still asks for, so that every one of them ends.
      if (kind && ((b.under[i] as number) !== 0 || b.mat[i] === CRUST || g.isKelp(x, y))) return 40
      return (g.isSolid(x, y) ? 1 : 0) + (g.isKelp(x, y) ? 1 : 0) + ((b.under[i] as number) !== 0 ? 3 : 0)
    }
    let best: { axis: "row" | "col"; at: number; n: number } | null = null
    for (const axis of ["row", "col"] as const) {
      const span = axis === "row" ? b.h : b.w
      const across = axis === "row" ? b.w : b.h
      for (let at = 0; at + 3 <= span; at++) {
        let n = 0
        for (let k = at; k < at + 3; k++) for (let j = 0; j < across; j++) n += axis === "row" ? worth(j, k) : worth(k, j)
        if (!best || n > best.n) best = { axis, at, n }
      }
    }
    const area = new Uint16Array(b.h)
    if (best) {
      for (let y = 0; y < b.h; y++) {
        if (best.axis === "row") area[y] = y >= best.at && y < best.at + 3 ? 0xffff : 0
        else area[y] = 0b111 << best.at
      }
    }
    const outcome = b.sweep(area)
    this.score += this.tally(outcome, 0)
    this.undoStack.length = 0
    if (this.goalsMet()) {
      this.over = "won"
      return outcome
    }
    const pieces = this.tray.filter((t): t is number => t !== null)
    if (pieces.length === 0 || !canPlaceAll(g, pieces)) this.refill()
    if (this.stuck()) this.over = "stuck"
    return outcome
  }

  /** Count what an outcome did toward the goals; its bonus points. */
  private tally(outcome: Outcome, lineCount: number): number {
    const crustsGone = outcome.removed.filter((c) => c.mat === CRUST).length
    this.lines += lineCount
    this.freed += outcome.freed.length
    this.bloomed += outcome.bloomed.length
    this.crusts += crustsGone
    this.kelp += outcome.kelpCut.length
    this.pearls += outcome.pearls.length
    for (const f of outcome.freed) this.friends.push(f.who)
    return outcome.freed.length * 25 + outcome.bloomed.length * 15 + crustsGone * 10 + outcome.kelpCut.length * 5 + outcome.pearls.length * 5
  }

  /** A copy to search ahead with (no undo history). */
  clone(): Game {
    const g = Object.create(Game.prototype) as Game
    const s = this.snapshot()
    Object.assign(g, {
      mode: this.mode,
      goals: this.goals,
      budget: this.budget,
      relief: this.relief,
      finishers: this.finishers,
      basePool: this.basePool,
      script: this.script,
      gentle: this.gentle,
      puffer: this.puffer,
      start: this.start,
      revived: this.revived,
      undoStack: [],
      board: s.board,
      tray: s.tray,
      rng: new Rng(s.rng),
      turn: s.turn,
      moves: s.moves,
      score: s.score,
      swell: s.swell,
      tide: s.tide,
      lines: s.lines,
      freed: s.freed,
      bloomed: s.bloomed,
      crusts: s.crusts,
      kelp: s.kelp,
      pearls: s.pearls,
      tides: s.tides,
      topSwell: s.topSwell,
      bestLines: s.bestLines,
      starRow: s.starRow,
      starCol: s.starCol,
      nextHand: s.nextHand,
      stars: s.stars,
      touched: s.touched,
      sprouts: s.sprouts,
      over: s.over,
      friends: s.friends,
    })
    return g
  }

  /** Play without keeping an undo step: the solver's and the hint's way. */
  playAhead(slot: number, x: number, y: number): MoveResult {
    return this.play(slot, x, y, false)
  }

  // ─── Undo ────────────────────────────────────────────────────────────────

  private snapshot(): Snapshot {
    return {
      board: this.board.clone(),
      tray: [...this.tray],
      rng: this.rng.state,
      turn: this.turn,
      moves: this.moves,
      score: this.score,
      swell: this.swell,
      tide: this.tide,
      lines: this.lines,
      freed: this.freed,
      bloomed: this.bloomed,
      crusts: this.crusts,
      kelp: this.kelp,
      pearls: this.pearls,
      tides: this.tides,
      topSwell: this.topSwell,
      bestLines: this.bestLines,
      starRow: this.starRow,
      starCol: this.starCol,
      nextHand: this.nextHand,
      stars: this.stars,
      touched: [...this.touched],
      sprouts: [...this.sprouts],
      over: this.over,
      friends: [...this.friends],
    }
  }

  private pushUndo(): void {
    this.undoStack.push(this.snapshot())
    if (this.undoStack.length > UNDO_DEPTH) this.undoStack.shift()
  }

  canUndo(): boolean {
    return this.undoStack.length > 0
  }

  /** Take back the last placement. Friends it freed go back to sleep. */
  undo(): boolean {
    const s = this.undoStack.pop()
    if (!s) return false
    this.board = s.board
    this.tray = s.tray
    this.rng.state = s.rng
    this.turn = s.turn
    this.moves = s.moves
    this.score = s.score
    this.swell = s.swell
    this.tide = s.tide
    this.lines = s.lines
    this.freed = s.freed
    this.bloomed = s.bloomed
    this.crusts = s.crusts
    this.kelp = s.kelp
    this.pearls = s.pearls
    this.tides = s.tides
    this.topSwell = s.topSwell
    this.bestLines = s.bestLines
    this.starRow = s.starRow
    this.starCol = s.starCol
    this.nextHand = s.nextHand
    this.stars = s.stars
    this.touched = s.touched
    this.sprouts = s.sprouts
    this.over = s.over
    this.friends = s.friends
    return true
  }

  // ─── Save and resume ─────────────────────────────────────────────────────

  toData(): GameData {
    return {
      board: this.board.toData(),
      tray: [...this.tray],
      rng: this.rng.state,
      turn: this.turn,
      moves: this.moves,
      score: this.score,
      swell: this.swell,
      tide: this.tide,
      lines: this.lines,
      freed: this.freed,
      bloomed: this.bloomed,
      crusts: this.crusts,
      kelp: this.kelp,
      pearls: this.pearls,
      tides: this.tides,
      topSwell: this.topSwell,
      bestLines: this.bestLines,
      star: [this.starRow, this.starCol, this.stars],
      ...(this.nextHand === null ? {} : { hand: this.nextHand }),
      touched: [...this.touched],
      sprouts: this.sprouts.map((c) => [c.x, c.y]),
      revived: this.revived,
      ...(this.undone ? { undone: true } : {}),
      friends: [...this.friends],
    }
  }

  /** Put a saved game back over this freshly set-up one. False if the data does not fit. */
  restore(data: unknown): boolean {
    if (typeof data !== "object" || data === null) return false
    const d = data as Record<string, unknown>
    const board = Board.fromData(d["board"])
    if (!board || board.w !== this.board.w || board.h !== this.board.h) return false
    const tray = d["tray"]
    if (!Array.isArray(tray) || tray.length !== 3) return false
    const t = tray.map((x) => (x === null ? null : typeof x === "number" && Number.isInteger(x) && x >= 0 && x < SHAPES.length ? x : -1))
    if (t.includes(-1)) return false
    const n = (key: string, max = 1e9) => {
      const v = d[key]
      return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0
    }
    this.board = board
    this.tray = t as (number | null)[]
    this.rng.state = n("rng", 0xffffffff) >>> 0
    this.turn = n("turn")
    this.moves = n("moves")
    this.score = n("score")
    this.swell = n("swell", SWELL_MAX)
    this.tide = n("tide", TIDE)
    this.lines = n("lines")
    this.freed = n("freed")
    this.bloomed = n("bloomed")
    this.crusts = n("crusts")
    this.kelp = n("kelp")
    this.pearls = n("pearls")
    this.tides = n("tides", 999)
    this.topSwell = n("topSwell", SWELL_MAX)
    this.bestLines = n("bestLines", 32)
    // A run kept from before there were stars has none.
    const star = Array.isArray(d["star"]) ? d["star"] : []
    const half = (v: unknown, most: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < most ? v : -1)
    this.starRow = half(star[0], board.h)
    this.starCol = half(star[1], board.w)
    // A pool kept before the tide could wait: its next hand is the next in turn.
    if (this.relief !== null) {
      const turn = this.moves < this.relief ? this.relief : this.relief + RELIEF_EVERY * (Math.floor((this.moves - this.relief) / RELIEF_EVERY) + 1)
      const kept = d["hand"]
      this.nextHand = typeof kept === "number" && Number.isInteger(kept) && kept >= this.relief && kept <= turn ? kept : turn
    }
    this.stars = Math.max(0, half(star[2], 1e6))
    const touched = Array.isArray(d["touched"]) ? d["touched"] : []
    const sprouts = Array.isArray(d["sprouts"]) ? (d["sprouts"] as unknown[]) : []
    this.sprouts = sprouts.flatMap((c) => (Array.isArray(c) && half(c[0], board.w) >= 0 && half(c[1], board.h) >= 0 && board.grid.isOpen(c[0], c[1]) ? [{ x: c[0] as number, y: c[1] as number }] : []))
    this.touched = [0, 1, 2, 3].map((i) => (typeof touched[i] === "number" && Number.isInteger(touched[i]) ? Math.max(0, Math.min(this.moves, touched[i])) : this.moves))
    this.revived = d["revived"] === true
    this.undone = d["undone"] === true
    const friends = d["friends"]
    this.friends = Array.isArray(friends) ? friends.filter((f): f is number => typeof f === "number" && Number.isInteger(f) && friendOf(f) !== undefined).slice(0, 200) : []
    this.undoStack.length = 0
    this.over = null
    if (this.tray.every((x) => x === null)) this.refill()
    if (this.goalsMet()) this.over = "won"
    else if (this.stuck()) {
      if (this.mode !== "endless") this.tideIn()
      else this.over = "stuck"
    }
    return true
  }
}

export type GameData = {
  board: ReturnType<Board["toData"]>
  tray: (number | null)[]
  rng: number
  turn: number
  moves: number
  score: number
  swell: number
  tide: number
  lines: number
  freed: number
  bloomed: number
  crusts: number
  kelp: number
  pearls: number
  tides?: number
  topSwell?: number
  bestLines?: number
  /** Its row, its column, and how many so far. */
  star?: number[]
  /** The move of the next helping tide. */
  hand?: number
  undone?: boolean
  touched?: number[]
  sprouts?: number[][]
  revived: boolean
  friends: number[]
}

/** The cells a sea star washes, as rows of bits. */
export function starArea(board: Board, x: number, y: number): Uint16Array {
  const area = new Uint16Array(board.h)
  for (let r = Math.max(0, y - STAR_REACH); r <= Math.min(board.h - 1, y + STAR_REACH); r++) {
    for (let c = Math.max(0, x - STAR_REACH); c <= Math.min(board.w - 1, x + STAR_REACH); c++) area[r] = (area[r] as number) | (1 << c)
  }
  return area
}

/** A friend from anywhere in the sea, the deep ones rarely. */
export function wildSpecies(rng: Rng): number {
  const total = SPECIES.reduce((s, sp) => s + (WILD_WEIGHT[sp.world] ?? 1), 0)
  let r = rng.next() * total
  for (const sp of SPECIES) {
    r -= WILD_WEIGHT[sp.world] ?? 1
    if (r < 0) return sp.id
  }
  return 0
}
