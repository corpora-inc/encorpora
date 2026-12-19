// One puzzle in play: the pool, the tray, the dealer, the score and the
// goals. Pure and deterministic: the same seed and the same moves give the
// same game, which is how the solver's proofs replay and a saved puzzle
// resumes.
//
// The swell: each placement that clears something raises it by one, and the
// clear's points are multiplied by it. Three placements in a row without a
// clear and it falls back to nothing. So the way to big points is to plan a
// clear into every tray.

import { Board, type Cell, type Outcome, PEARL, SLEEPER } from "./board.ts"
import { SPECIES, WILD_WEIGHT } from "./creatures.ts"
import { canPlaceAll, type DealKind, deal } from "./dealer.ts"
import { Rng } from "./rng.ts"
import { CRUST, type Pool, POOLS, SHAPES } from "./shapes.ts"

export type GoalKind = "free" | "bloom" | "crust" | "kelp" | "score" | "lines"
export type Goal = { readonly kind: GoalKind; readonly need: number }

export type Mode = "level" | "endless" | "daily"

export type Setup = {
  readonly mode: Mode
  readonly board: Board
  readonly goals: readonly Goal[]
  /** Placements allowed; null: as many as you like. */
  readonly budget: number | null
  readonly pool: Pool
  readonly seed: number
  /** Hand-made deals, by turn (shape ids). */
  readonly script?: readonly (readonly number[])[]
  readonly gentle?: boolean
  readonly puffer?: number
}

export type Over = "won" | "moves" | "stuck"

/** Endless: barnacles start drifting in at this score, hard ones later, and kelp takes root after that. */
export const BARNACLES_FROM = 300
export const HARD_FROM = 2500
export const KELP_FROM = 1500
export const KELP_STEP = 2500
/** A spawned cell that is kelp (the others are SLEEPER, PEARL, or a CRUST tile). */
export const KELP_ROOT = 9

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
  /** The first world: nothing fit, so the tide washed these cells clean. */
  readonly washed: readonly (Cell & { readonly mat: number })[]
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
  over: Over | null
  friends: number[]
}

export class Game {
  readonly mode: Mode
  readonly goals: readonly Goal[]
  readonly budget: number | null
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
  over: Over | null = null
  /** A wave was called this game (a revive). */
  revived = false
  /** Species freed this game, in order. */
  friends: number[] = []
  /** Counts the goals started from. */
  readonly start: { readonly sleepers: number; readonly buds: number; readonly crusts: number; readonly kelp: number }
  private readonly undoStack: Snapshot[] = []

  constructor(setup: Setup) {
    this.mode = setup.mode
    this.goals = setup.goals
    this.budget = setup.budget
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
      gentle: this.gentle || (this.mode === "endless" && this.score < 200),
      puffer: this.mode === "endless" ? (this.score > 600 ? 0.06 : 0) : this.puffer,
    })
    this.tray = [...result.pieces]
    this.turn += 1
    return result.kind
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
    if (cleared) {
      this.swell = Math.min(SWELL_MAX, this.swell + 1)
      this.tide = TIDE
      clearPoints = lineCount > 0 ? 10 * lineCount * lineCount * this.swell : 3 * (outcome.removed.length + outcome.cracked.length) * this.swell
    } else {
      this.tide = Math.max(0, this.tide - 1)
      if (this.tide === 0) this.swell = 0
    }
    const crustsGone = outcome.removed.filter((c) => c.mat === CRUST).length
    this.lines += lineCount
    this.freed += outcome.freed.length
    this.bloomed += outcome.bloomed.length
    this.crusts += crustsGone
    this.kelp += outcome.kelpCut.length
    this.pearls += outcome.pearls.length
    for (const f of outcome.freed) this.friends.push(f.who)
    const points = shape.special ? 0 : shape.cells.length
    const bonus = outcome.freed.length * 25 + outcome.bloomed.length * 15 + crustsGone * 10 + outcome.kelpCut.length * 5 + outcome.pearls.length * 5
    this.score += points + clearPoints + bonus

    let dealt = false
    let dealKind: DealKind | null = null
    const spawned: (Cell & { kind: number; who: number })[] = []
    const washed: (Cell & { mat: number })[] = []
    if (this.goalsMet()) this.over = "won"
    else {
      if (this.tray.every((t) => t === null)) {
        if (this.mode === "endless") spawned.push(...this.spawn())
        dealKind = this.refill()
        dealt = true
      }
      if (this.budget !== null && this.moves >= this.budget) this.over = "moves"
      else if (this.stuck()) {
        // The first world cannot be lost: the tide comes in by itself.
        if (this.gentle && this.mode === "level") {
          const tray = this.tray.join()
          washed.push(...this.washIn())
          if (this.tray.join() !== tray) dealt = true
        }
        else this.over = "stuck"
      }
    }
    return {
      outcome,
      piece: id,
      slot,
      x,
      y,
      points: points + clearPoints + bonus,
      clearPoints,
      swell: this.swell,
      swellRose: this.swell > before,
      swellFell: this.swell < before,
      dealt,
      dealKind,
      spawned,
      washed,
      over: this.over,
    }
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
      const who = wildSpecies(this.rng)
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
  wave(): Cell[] {
    this.revived = true
    if (this.over === "stuck") this.over = null
    return this.washIn()
  }

  /** Three lines wash clean and, if the tray still cannot all be placed, a fair tray washes in. */
  private washIn(): (Cell & { mat: number })[] {
    const b = this.board
    const g = b.grid
    let best: { axis: "row" | "col"; at: number; n: number } | null = null
    const tiles = (x: number, y: number) => (g.isSolid(x, y) && !g.isRock(x, y) && b.mat[b.index(x, y)] !== CRUST ? 1 : 0)
    for (const axis of ["row", "col"] as const) {
      const span = axis === "row" ? b.h : b.w
      for (let at = 0; at + 3 <= span; at++) {
        let n = 0
        for (let k = at; k < at + 3; k++) {
          const across = axis === "row" ? b.w : b.h
          for (let j = 0; j < across; j++) n += axis === "row" ? tiles(j, k) : tiles(k, j)
        }
        if (!best || n > best.n) best = { axis, at, n }
      }
    }
    const washed: (Cell & { mat: number })[] = []
    if (best) {
      for (let k = best.at; k < best.at + 3; k++) {
        const across = best.axis === "row" ? b.w : b.h
        for (let j = 0; j < across; j++) {
          const x = best.axis === "row" ? j : k
          const y = best.axis === "row" ? k : j
          if (!tiles(x, y)) continue
          const i = b.index(x, y)
          washed.push({ x, y, mat: b.mat[i] as number })
          b.mat[i] = 0
          b.pid[i] = 0
          g.solid[y] = (g.solid[y] as number) & ~(1 << x)
        }
      }
    }
    this.undoStack.length = 0
    const pieces = this.tray.filter((t): t is number => t !== null)
    if (pieces.length === 0 || !canPlaceAll(g, pieces)) this.refill()
    if (this.stuck()) this.over = "stuck"
    return washed
  }

  /** A copy to search ahead with (no undo history). */
  clone(): Game {
    const g = Object.create(Game.prototype) as Game
    const s = this.snapshot()
    Object.assign(g, {
      mode: this.mode,
      goals: this.goals,
      budget: this.budget,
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
      revived: this.revived,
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
    this.revived = d["revived"] === true
    const friends = d["friends"]
    this.friends = Array.isArray(friends) ? friends.filter((f): f is number => typeof f === "number" && Number.isInteger(f) && f >= 0 && f < SPECIES.length).slice(0, 200) : []
    this.undoStack.length = 0
    this.over = null
    if (this.tray.every((x) => x === null)) this.refill()
    if (this.goalsMet()) this.over = "won"
    else if (this.budget !== null && this.moves >= this.budget) this.over = "moves"
    else if (this.stuck()) this.over = "stuck"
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
  revived: boolean
  friends: number[]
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
