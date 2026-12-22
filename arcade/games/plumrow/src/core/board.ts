// The trellis: fruit falls to the lowest free place of a column, and a row of
// `n` alike wins. One position class serves every twist (cones, a wider
// trellis, pulling from the bottom, a wild fruit) and every reader: the game,
// the animals' thinking and the puzzle prover.
//
// The trick that makes it quick: every line of `n` cells keeps a small key,
// how many of each side's fruit it holds. Putting a fruit in touches only the
// lines through its cell, and from the keys follow, at no further cost, the
// evaluation, the finished lines, and for every empty cell how many lines it
// would finish (its "threat"). So "can they win next move" is one look at the
// top of each column.
//
// Cells are numbered column by column from the bottom: cell = c * h + r.

import { Rng } from "./rng.ts"

export type Side = 0 | 1
export const other = (side: Side): Side => (side === 0 ? 1 : 0)

export type Rules = {
  readonly w: number
  readonly h: number
  /** How many in a row win. */
  readonly n: number
  /** Your own fruit at the bottom of a column may be pulled out. */
  readonly pop: boolean
  /** Each side has one wild fruit: it counts for both. */
  readonly wild: boolean
  /** Pine cones already resting at the foot of each column: nobody's. Empty: none. */
  readonly cones: readonly number[]
}

export const CLASSIC: Rules = { w: 7, h: 6, n: 4, pop: false, wild: false, cones: [] }

// What a cell holds.
export const EMPTY = 0
export const FIRST = 1
export const SECOND = 2
export const WILD = 3
export const CONE = 4

// A move is a column and a kind, in one number.
export const DROP = 0
export const POP = 1
export const DROP_WILD = 2
export const moveOf = (col: number, kind: number) => col + kind * 16
export const colOf = (move: number) => move & 15
export const kindOf = (move: number) => move >> 4

/** A game with pulling could go round for ever: it is shared out at this many moves. */
export const LONGEST = 120

type Shape = {
  readonly cells: number
  readonly lines: readonly (readonly number[])[]
  /** Lines through cell i: flat[start[i]] … flat[start[i + 1] - 1]. */
  readonly start: Int32Array
  readonly flat: Int32Array
  /** 0 a column, 1 a row, 2 slanting. */
  readonly dir: Uint8Array
  /** Columns from the middle out. */
  readonly order: readonly number[]
}

const shapes = new Map<string, Shape>()

export function shapeOf(w: number, h: number, n: number): Shape {
  const key = `${w}x${h}x${n}`
  const known = shapes.get(key)
  if (known) return known
  const lines: number[][] = []
  const dirs: number[] = []
  const steps = [
    [0, 1, 0],
    [1, 0, 1],
    [1, 1, 2],
    [1, -1, 2],
  ] as const
  for (let c = 0; c < w; c++) {
    for (let r = 0; r < h; r++) {
      for (const [dc, dr, d] of steps) {
        const ec = c + dc * (n - 1)
        const er = r + dr * (n - 1)
        if (ec < 0 || ec >= w || er < 0 || er >= h) continue
        lines.push(Array.from({ length: n }, (_, i) => (c + dc * i) * h + r + dr * i))
        dirs.push(d)
      }
    }
  }
  const through: number[][] = Array.from({ length: w * h }, () => [])
  for (const [i, line] of lines.entries()) for (const cell of line) (through[cell] as number[]).push(i)
  const start = new Int32Array(w * h + 1)
  const flat = new Int32Array(lines.length * n)
  let at = 0
  for (const [cell, list] of through.entries()) {
    start[cell] = at
    for (const i of list) flat[at++] = i
  }
  start[w * h] = at
  const mid = (w - 1) / 2
  const order = Array.from({ length: w }, (_, c) => c).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b)
  const shape: Shape = { cells: w * h, lines, start, flat, dir: Uint8Array.from(dirs), order }
  shapes.set(key, shape)
  return shape
}

// A line's key: first's fruit + 6 × second's + 36 × wild. At most two wilds.
const KEYS = 36 * 3
type Tables = { readonly value: Int16Array; readonly threat: Uint8Array; readonly full: Uint8Array }
const tables = new Map<number, Tables>()

function tablesOf(n: number): Tables {
  const known = tables.get(n)
  if (known) return known
  const worth = n === 4 ? [0, 1, 4, 14, 0] : [0, 1, 3, 9, 24, 0]
  const value = new Int16Array(KEYS)
  const threat = new Uint8Array(KEYS)
  const full = new Uint8Array(KEYS)
  for (let key = 0; key < KEYS; key++) {
    const a = key % 6
    const b = Math.floor(key / 6) % 6
    const w = Math.floor(key / 36)
    if (a > 0 && b > 0) continue
    const count = Math.min(n, a + b + w)
    if (a + b === 0) continue
    value[key] = (worth[count] as number) * (a > 0 ? 1 : -1)
    if (count === n - 1) threat[key] = a > 0 ? 1 : 2
    if (count === n) full[key] = a > 0 ? 1 : 2
  }
  const t = { value, threat, full }
  tables.set(n, t)
  return t
}

const INC = [0, 1, 6, 36, 0] as const

// Hash words: for each cell and content, and for the side to move and the wilds left.
const HASH_A = new Int32Array(128 * 5)
const HASH_B = new Int32Array(128 * 5)
{
  const rng = new Rng(20261221)
  for (let i = 0; i < HASH_A.length; i++) {
    HASH_A[i] = Math.floor(rng.next() * 4294967296) | 0
    HASH_B[i] = Math.floor(rng.next() * 4294967296) | 0
  }
}
const TURN_A = 0x5bd1e995 | 0
const TURN_B = 0x2c1b3c6d | 0

/** -1: still playing. 0 or 1: that side won. 2: shared, nobody's. */
export type Result = -1 | Side | 2

export class Position {
  readonly rules: Rules
  readonly shape: Shape
  readonly w: number
  readonly h: number
  readonly cells: Uint8Array
  readonly height: Uint8Array
  /** By side: for each empty cell, how many lines that side would finish there. */
  readonly threats: readonly [Uint8Array, Uint8Array]
  /** Finished lines by side. */
  readonly full: [number, number] = [0, 0]
  readonly wilds: [number, number]
  /** The evaluation, from the first side's view. */
  value = 0
  turn: Side = 0
  hashA = 0
  hashB = 0
  /** Every move played, in order. */
  readonly moves: number[] = []
  result: Result = -1

  private readonly key: Uint8Array
  private readonly left: Int32Array
  private readonly t: Tables
  private readonly seen = new Map<string, number>()

  constructor(rules: Rules) {
    this.rules = rules
    this.w = rules.w
    this.h = rules.h
    this.shape = shapeOf(rules.w, rules.h, rules.n)
    this.t = tablesOf(rules.n)
    this.cells = new Uint8Array(this.shape.cells)
    this.height = new Uint8Array(rules.w)
    this.threats = [new Uint8Array(this.shape.cells), new Uint8Array(this.shape.cells)]
    this.key = new Uint8Array(this.shape.lines.length)
    this.left = Int32Array.from(this.shape.lines, (line) => line.reduce((a, b) => a + b, 0))
    this.wilds = rules.wild ? [1, 1] : [0, 0]
    for (const [c, count] of rules.cones.entries()) {
      for (let r = 0; r < count; r++) {
        const cell = c * this.h + r
        this.cells[cell] = CONE
        // A line through a cone is dead: a key both sides share.
        for (let i = this.shape.start[cell] as number; i < (this.shape.start[cell + 1] as number); i++) this.key[this.shape.flat[i] as number] = 7
      }
      this.height[c] = count
    }
  }

  // ─── Quick, unchecked: for thinking ────────────────────────────────────────

  private change(cell: number, content: number, by: 1 | -1): void {
    const { value, threat, full } = this.t
    const { start, flat } = this.shape
    const inc = (INC[content] as number) * by
    const step = cell * by
    const end = start[cell + 1] as number
    for (let i = start[cell] as number; i < end; i++) {
      const line = flat[i] as number
      let k = this.key[line] as number
      let t = threat[k] as number
      if (t !== 0) {
        const list = this.threats[(t - 1) as Side]
        const at = this.left[line] as number
        list[at] = (list[at] as number) - 1
      }
      let f = full[k] as number
      if (f !== 0) this.full[(f - 1) as Side] -= 1
      this.value -= value[k] as number
      k += inc
      this.key[line] = k
      this.left[line] = (this.left[line] as number) - step
      this.value += value[k] as number
      t = threat[k] as number
      if (t !== 0) {
        const list = this.threats[(t - 1) as Side]
        const at = this.left[line] as number
        list[at] = (list[at] as number) + 1
      }
      f = full[k] as number
      if (f !== 0) this.full[(f - 1) as Side] += 1
    }
    this.hashA ^= HASH_A[cell * 5 + content] as number
    this.hashB ^= HASH_B[cell * 5 + content] as number
  }

  private flip(): void {
    this.turn = other(this.turn)
    this.hashA ^= TURN_A
    this.hashB ^= TURN_B
  }

  /** Play a legal move, with no look at whether the game is over. */
  make(move: number): void {
    const c = move & 15
    const kind = move >> 4
    const base = c * this.h
    const height = this.height[c] as number
    if (kind === POP) {
      this.lift(base, height)
      for (let r = 1; r < height; r++) {
        const content = this.carried[r] as number
        this.cells[base + r - 1] = content
        this.change(base + r - 1, content, 1)
      }
      this.height[c] = height - 1
    } else {
      const content = kind === DROP_WILD ? WILD : this.turn + 1
      this.cells[base + height] = content
      this.change(base + height, content, 1)
      this.height[c] = height + 1
      if (kind === DROP_WILD) this.useWild(this.turn, -1)
    }
    this.flip()
  }

  unmake(move: number): void {
    this.flip()
    const c = move & 15
    const kind = move >> 4
    const base = c * this.h
    const height = this.height[c] as number
    if (kind === POP) {
      this.lift(base, height)
      this.cells[base] = this.turn + 1
      for (let r = 0; r < height; r++) this.cells[base + r + 1] = this.carried[r] as number
      for (let r = 0; r <= height; r++) this.change(base + r, this.cells[base + r] as number, 1)
      this.height[c] = height + 1
    } else {
      const cell = base + height - 1
      const content = this.cells[cell] as number
      this.change(cell, content, -1)
      this.cells[cell] = EMPTY
      this.height[c] = height - 1
      if (kind === DROP_WILD) this.useWild(this.turn, 1)
    }
  }

  private readonly carried = new Uint8Array(16)

  /** Take a column out, into `carried`. */
  private lift(base: number, height: number): void {
    for (let r = 0; r < height; r++) {
      const content = this.cells[base + r] as number
      this.carried[r] = content
      this.change(base + r, content, -1)
      this.cells[base + r] = EMPTY
    }
  }

  private useWild(side: Side, by: 1 | -1): void {
    this.wilds[side] += by
    this.hashA ^= HASH_A[600 + side] as number
    this.hashB ^= HASH_B[600 + side] as number
  }

  // ─── Reading ───────────────────────────────────────────────────────────────

  canDrop(c: number): boolean {
    return c >= 0 && c < this.w && (this.height[c] as number) < this.h
  }

  canPop(c: number): boolean {
    return this.rules.pop && (this.height[c] as number) > 0 && this.cells[c * this.h] === this.turn + 1
  }

  /** Every legal move, from the middle out: fruit, then pulls, then the wild one. */
  legal(): number[] {
    if (this.result !== -1) return []
    return this.every()
  }

  every(): number[] {
    const out: number[] = []
    for (const c of this.shape.order) if (this.canDrop(c)) out.push(moveOf(c, DROP))
    if (this.rules.pop) for (const c of this.shape.order) if (this.canPop(c)) out.push(moveOf(c, POP))
    if (this.wilds[this.turn] > 0) for (const c of this.shape.order) if (this.canDrop(c)) out.push(moveOf(c, DROP_WILD))
    return out
  }

  isLegal(move: number): boolean {
    if (!Number.isInteger(move) || move < 0 || this.result !== -1) return false
    const c = colOf(move)
    const kind = kindOf(move)
    if (c >= this.w) return false
    if (kind === DROP) return this.canDrop(c)
    if (kind === POP) return this.canPop(c)
    return kind === DROP_WILD && this.wilds[this.turn] > 0 && this.canDrop(c)
  }

  /** The cell a fruit would come to rest in, or -1. */
  landing(c: number): number {
    return this.canDrop(c) ? c * this.h + (this.height[c] as number) : -1
  }

  /** The columns where `side` would finish a row by dropping now. */
  winsNow(side: Side): number[] {
    const out: number[] = []
    for (let c = 0; c < this.w; c++) {
      const cell = this.landing(c)
      if (cell >= 0 && (this.threats[side][cell] as number) > 0) out.push(c)
    }
    return out
  }

  /** Which way the lines run that `side` would finish at this cell: bit 0 a column, 1 a row, 2 slanting. */
  threatDirs(side: Side, cell: number): number {
    let bits = 0
    for (let i = this.shape.start[cell] as number; i < (this.shape.start[cell + 1] as number); i++) {
      const line = this.shape.flat[i] as number
      if (this.t.threat[this.key[line] as number] === side + 1) bits |= 1 << (this.shape.dir[line] as number)
    }
    return bits
  }

  /** Finished lines of a side: their cells and which way each runs. */
  linesOf(side: Side): { cells: readonly number[]; dir: number }[] {
    const out: { cells: readonly number[]; dir: number }[] = []
    for (const [i, line] of this.shape.lines.entries()) {
      if (this.t.full[this.key[i] as number] === side + 1) out.push({ cells: line, dir: this.shape.dir[i] as number })
    }
    return out
  }

  empties(): number {
    let n = 0
    for (let c = 0; c < this.w; c++) n += this.h - (this.height[c] as number)
    return n
  }

  // ─── Playing ───────────────────────────────────────────────────────────────

  /** Play a move in the game proper: false if it is not legal. */
  play(move: number): boolean {
    if (!this.isLegal(move)) return false
    const mover = this.turn
    this.make(move)
    this.moves.push(move)
    this.settle(mover)
    return true
  }

  private settle(mover: Side): void {
    // A pull or a wild fruit can finish a row for both: whoever moved has it.
    if (this.full[mover] > 0) this.result = mover
    else if (this.full[other(mover)] > 0) this.result = other(mover)
    else {
      const key = `${this.hashA}:${this.hashB}`
      const times = (this.seen.get(key) ?? 0) + 1
      this.seen.set(key, times)
      if (this.every().length === 0 || this.moves.length >= LONGEST || (this.rules.pop && times >= 3)) this.result = 2
    }
  }

  /** A new position of the same rules after these moves; null if any is not legal. */
  static replay(rules: Rules, moves: readonly number[]): Position | null {
    const p = new Position(rules)
    for (const m of moves) if (!p.play(m)) return null
    return p
  }

  clone(): Position {
    const p = Position.replay(this.rules, this.moves)
    if (!p) throw new Error("plumrow: a position did not replay")
    return p
  }

  /** The same with the last `count` moves not played. */
  before(count: number): Position {
    const p = Position.replay(this.rules, this.moves.slice(0, Math.max(0, this.moves.length - count)))
    if (!p) throw new Error("plumrow: a position did not replay")
    return p
  }
}
