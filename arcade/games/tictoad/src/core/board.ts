// The board: pads in rows, two sides taking turns, so many in a row wins.
// Pure: no DOM, no clock. A seed and the same moves make the same game.
//
//   reeds       pads nobody can use
//   dragonfly   comes to a pad once each side has played; land there, go again
//   sinks       each side keeps three: the fourth sinks its oldest
//   nine        nine small boards in a big one: where you land in yours says
//               which one the other side plays in next; three boards in a row win

import { stream } from "../../../../parts/rng/index.ts"

/** 0 an open pad, 1 the child's blossom, 2 the toad's snail, 3 reeds. */
export type Cell = 0 | 1 | 2 | 3
export type Side = 1 | 2
export type Rules = { readonly size: number; readonly need: number; readonly reeds?: number; readonly dragonfly?: boolean; readonly sinks?: boolean; readonly nine?: boolean }
export const otherSide = (s: Side): Side => (s === 1 ? 2 : 1)

/** How many each side keeps where they sink. */
export const KEEPS = 3
/** Where pads empty again a game could go on for ever: here it is shared. */
export const LONGEST_SINKING = 40

export type Shape = { readonly cells: number; readonly across: number; readonly lines: readonly (readonly number[])[]; /** The lines through each cell. */ readonly through: readonly (readonly number[])[] }

/** Every straight run of `need` on a `size` by `size` board. */
function runs(size: number, need: number): number[][] {
  const out: number[][] = []
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
        const ex = x + dx * (need - 1)
        const ey = y + dy * (need - 1)
        if (ex < 0 || ex >= size || ey >= size) continue
        out.push(Array.from({ length: need }, (_, i) => (y + dy * i) * size + x + dx * i))
      }
  return out
}
/** The eight ways to win three by three. */
export const THREES: readonly (readonly number[])[] = runs(3, 3)

const shapes = new Map<string, Shape>()
export function shapeOf(rules: Rules): Shape {
  const key = `${rules.size}:${rules.need}:${rules.nine ? 9 : 1}`
  const had = shapes.get(key)
  if (had) return had
  const across = rules.nine ? 9 : rules.size
  const cells = across * across
  // On nine boards the cells are numbered board by board: board × 9 + place.
  const lines = rules.nine ? Array.from({ length: 9 }, (_, b) => THREES.map((l) => l.map((c) => b * 9 + c))).flat() : runs(rules.size, rules.need)
  const through: number[][] = Array.from({ length: cells }, () => [])
  lines.forEach((l, i) => {
    for (const c of l) through[c]?.push(i)
  })
  const made = { cells, across, lines, through }
  shapes.set(key, made)
  return made
}

export class Board {
  readonly rules: Rules
  readonly shape: Shape
  readonly seed: number
  readonly first: Side
  cells: Cell[]
  turn: Side
  /** 0: still playing; 3: shared. */
  winner: 0 | 1 | 2 | 3 = 0
  /** Where the dragonfly sits, or -1. */
  fly = -1
  /** Nine boards: the one to play in, or -1 for any. */
  target = -1
  /** Nine boards: who has each. 0 open, 3 full and nobody's. */
  boards: (0 | 1 | 2 | 3)[]
  /** How many moves so far, and the last. */
  count = 0
  last = -1
  /**
   * How many times running the child has pressed the first free pad, the last
   * one, or the next one along from its pad before: a hand going pad after pad.
   */
  private along = { first: 0, last: 0, next: 0, from: -1 }
  /** Pads each side holds, the oldest first. */
  private held: Record<Side, readonly number[]> = { 1: [], 2: [] }

  constructor(rules: Rules, seed: number, first: Side = 1) {
    this.rules = rules
    this.shape = shapeOf(rules)
    this.seed = seed
    this.first = first
    this.turn = first
    this.cells = new Array<Cell>(this.shape.cells).fill(0)
    this.boards = new Array<0>(rules.nine ? 9 : 0).fill(0)
    if (rules.reeds) {
      // Never the middle: it is the pad a child wants first.
      const middle = (this.shape.cells - 1) / 2
      const spots = stream(seed, "reeds").shuffle(this.cells.map((_, i) => i).filter((i) => i !== middle))
      for (const i of spots.slice(0, rules.reeds)) this.cells[i] = 3
    }
  }

  /**
   * The board after a move; this one is left as it was. `dream`: the toad
   * thinking, which cannot know where the dragonfly will come. A pad that
   * cannot be played is an error: ask `can`.
   */
  after(cell: number, dream = false): Board {
    if (!this.can(cell)) throw new Error(`pad ${cell} cannot be played`)
    const b = Object.create(Board.prototype) as Board
    Object.assign(b, this)
    b.cells = [...this.cells]
    b.boards = [...this.boards]
    b.held = { ...this.held }
    if (!dream && this.turn === 1) {
      const free = this.legal()
      const { first, last, next, from } = this.along
      b.along = { first: cell === free[0] ? first + 1 : 0, last: cell === free.at(-1) ? last + 1 : 0, next: from >= 0 && cell === (free.find((c) => c > from) ?? free[0]) ? next + 1 : 0, from: cell }
    }
    b.put(cell, dream)
    return b
  }
  can(cell: number): boolean {
    if (this.winner !== 0 || this.cells[cell] !== 0) return false
    if (!this.rules.nine) return true
    const board = Math.floor(cell / 9)
    return this.boards[board] === 0 && (this.target < 0 || this.target === board)
  }
  legal(): number[] {
    const out: number[] = []
    for (let i = 0; i < this.cells.length; i++) if (this.can(i)) out.push(i)
    return out
  }

  private put(cell: number, dream: boolean): void {
    const side = this.turn
    const nine = this.rules.nine === true
    const board = nine ? Math.floor(cell / 9) : 0
    const mine = this.held[side]
    const sunk = this.sinking(side)
    if (sunk >= 0) this.cells[sunk] = 0
    this.cells[cell] = side
    this.held[side] = [...(sunk >= 0 ? mine.slice(1) : mine), cell]
    this.count += 1
    this.last = cell
    const again = cell === this.fly
    if (again) this.fly = -1
    if (this.made(cell, side)) {
      if (nine) {
        this.boards[board] = side
        if (THREES.some((l) => l.includes(board) && l.every((b) => this.boards[b] === side))) this.winner = side
      } else this.winner = side
    } else if (nine && this.cells.slice(board * 9, board * 9 + 9).every((c) => c !== 0)) this.boards[board] = 3
    if (nine) {
      const next = cell % 9
      this.target = this.boards[next] === 0 ? next : -1
      if (this.winner === 0 && this.boards.every((b) => b !== 0)) this.winner = 3
    } else if (this.winner === 0 && (this.rules.sinks ? this.count >= LONGEST_SINKING : this.cells.every((c) => c !== 0))) this.winner = 3
    if (!again) this.turn = otherSide(side)
    if (this.rules.dragonfly && this.count === 2 && this.winner === 0 && !dream) this.fly = this.landing()
  }
  private made(cell: number, side: Side): boolean {
    return (this.shape.through[cell] as readonly number[]).some((l) => (this.shape.lines[l] as readonly number[]).every((c) => this.cells[c] === side))
  }
  /** The dragonfly's pad: by the seed, but never one that wins at a stroke. */
  private landing(): number {
    const open = stream(this.seed, "dragonfly").shuffle(this.legal())
    const { need } = this.rules
    const gift = (cell: number) =>
      (this.shape.through[cell] as readonly number[]).some((l) => {
        const line = this.shape.lines[l] as readonly number[]
        return ([1, 2] as const).some((s) => line.filter((c) => this.cells[c] === s).length >= need - 2 && line.every((c) => this.cells[c] === s || this.cells[c] === 0))
      })
    return open.find((c) => !gift(c)) ?? open[0] ?? -1
  }

  /** The pads of every line that won (two at once is a thing to be proud of). On nine boards, the last small one. */
  wins(): readonly (readonly number[])[] {
    const { last } = this
    if (last < 0) return []
    const side = this.cells[last]
    return (this.shape.through[last] as readonly number[]).map((l) => this.shape.lines[l] as readonly number[]).filter((l) => l.every((c) => this.cells[c] === side))
  }
  /** Nine boards: the three in a row that won the game; `null` on any other. */
  boardRow(): readonly number[] | null {
    return this.winner === 0 || this.winner === 3 ? null : (THREES.find((l) => l.every((b) => this.boards[b] === this.winner)) ?? null)
  }
  /** Pads where `side` would finish a row now. */
  threats(side: Side): number[] {
    return this.cells.flatMap((c, i) => (c === 0 && (!this.rules.nine || this.boards[Math.floor(i / 9)] === 0) && this.finishes(i, side) ? [i] : []))
  }
  finishes(cell: number, side: Side): boolean {
    const sinking = this.sinking(side)
    return (this.shape.through[cell] as readonly number[]).some((l) => (this.shape.lines[l] as readonly number[]).every((c) => c === cell || (this.cells[c] === side && c !== sinking)))
  }
  /** The pad a child who goes pad after pad will press next, or -1: twice running is enough to tell. On nine boards the pads move about, and nobody can say. */
  guess(): number {
    if (this.rules.nine || this.winner !== 0) return -1
    const { first, last, next, from } = this.along
    const free = this.legal()
    if (first >= 2) return free[0] ?? -1
    if (last >= 2) return free.at(-1) ?? -1
    return next >= 2 ? (free.find((c) => c > from) ?? free[0] ?? -1) : -1
  }
  /** Two boards with one key are worth the same. */
  key(): string {
    return `${this.cells.join("")}${this.turn}.${this.fly}.${this.target}${this.rules.sinks ? `.${this.held[1].join()}.${this.held[2].join()}` : ""}`
  }
  /** The pad that empties when `side` next plays, or -1. */
  sinking(side: Side): number {
    const mine = this.held[side]
    return this.rules.sinks && mine.length >= KEEPS ? (mine[0] as number) : -1
  }
}

/** Column and row, for drawing and for the arrows. */
export function placeOf(rules: Rules, cell: number): { readonly x: number; readonly y: number } {
  if (!rules.nine) return { x: cell % rules.size, y: Math.floor(cell / rules.size) }
  const b = Math.floor(cell / 9)
  const c = cell % 9
  return { x: (b % 3) * 3 + (c % 3), y: Math.floor(b / 3) * 3 + Math.floor(c / 3) }
}
export function cellAt(rules: Rules, x: number, y: number): number {
  if (!rules.nine) return y * rules.size + x
  return (Math.floor(y / 3) * 3 + Math.floor(x / 3)) * 9 + (y % 3) * 3 + (x % 3)
}
