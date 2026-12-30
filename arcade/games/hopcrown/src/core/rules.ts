// Checkers (American, or English draughts), and the ways this pond bends it.
//
// Frogs sit on the dark squares only: pads, numbered row by row from the top
// left. Side 1 (the child) starts at the bottom and moves up; side -1 (the
// rival) starts at the top and moves down.
//
// The standard rules, which are the default:
//   * A frog steps one pad diagonally forward. A crowned one also back.
//   * It hops over a rival beside it to the empty pad beyond, and goes on
//     hopping while it can. The hopped frogs leave when the move is over.
//   * A hop must be taken when there is one (any of them).
//   * Reaching the far bank ends the move and crowns the frog.
//   * With no move, or no frogs, a side has lost.

export type Side = 1 | -1

export type Goal =
  /** The last side that can move wins. */
  | "last"
  /** The first side that cannot move (or has no frogs) wins. */
  | "lose"
  /** The first crown wins. */
  | "crown"

export type Rules = {
  readonly size: 6 | 8
  /** Rows of frogs each side starts with. */
  readonly rows: number
  /** A hop must be taken. */
  readonly must: boolean
  /** Frogs with no crown hop backward too (they still step forward only). */
  readonly back: boolean
  /** Crowned frogs glide any distance and hop from afar. */
  readonly fly: boolean
  readonly goal: Goal
  /** Pads that are boulders: nobody lands there. */
  readonly rocks: readonly number[]
}

export const AMERICAN: Rules = { size: 8, rows: 3, must: true, back: false, fly: false, goal: "last", rocks: [] }

export const EMPTY = 0
export const FROG = 1
export const CROWNED = 2

/** 0 empty, 1 and 2 the child's frog and crowned frog, -1 and -2 the rival's. */
export type Board = Int8Array

export type Move = {
  readonly from: number
  /** Every pad landed on, in order. */
  readonly path: readonly number[]
  /** Every frog hopped, in order. */
  readonly caps: readonly number[]
}

export const landing = (m: Move): number => m.path[m.path.length - 1] as number

/** Which pads touch which. Directions: 0 up left, 1 up right, 2 down left, 3 down right. */
export type Pond = {
  readonly size: number
  readonly count: number
  readonly near: Int8Array
  readonly row: Int8Array
  readonly col: Int8Array
  readonly rock: Uint8Array
}

const DX = [-1, 1, -1, 1]
const DY = [-1, -1, 1, 1]

/** The pad at a column and row, or -1 on open water or outside. */
export function padAt(size: number, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= size || y >= size || (x + y) % 2 === 0) return -1
  return y * (size / 2) + (x >> 1)
}

const ponds = new Map<string, Pond>()

export function pondOf(rules: Pick<Rules, "size" | "rocks">): Pond {
  const key = `${rules.size}:${rules.rocks.join(",")}`
  const known = ponds.get(key)
  if (known) return known
  const { size } = rules
  const count = (size * size) / 2
  const near = new Int8Array(count * 4).fill(-1)
  const row = new Int8Array(count)
  const col = new Int8Array(count)
  const rock = new Uint8Array(count)
  for (const r of rules.rocks) if (r >= 0 && r < count) rock[r] = 1
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = padAt(size, x, y)
      if (i < 0) continue
      row[i] = y
      col[i] = x
      if (rock[i]) continue
      for (let d = 0; d < 4; d++) {
        const j = padAt(size, x + (DX[d] as number), y + (DY[d] as number))
        if (j >= 0 && !rock[j]) near[i * 4 + d] = j
      }
    }
  }
  const pond: Pond = { size, count, near, row, col, rock }
  ponds.set(key, pond)
  return pond
}

/** The row that crowns this side. */
export const crownRow = (size: number, side: Side): number => (side === 1 ? 0 : size - 1)

export function startBoard(rules: Rules): Board {
  const pond = pondOf(rules)
  const b = new Int8Array(pond.count)
  for (let i = 0; i < pond.count; i++) {
    if (pond.rock[i]) continue
    const y = pond.row[i] as number
    if (y < rules.rows) b[i] = -1
    else if (y >= rules.size - rules.rows) b[i] = 1
  }
  return b
}

/** Every hop a frog on `at` can make, whole paths. The board is left as it was. */
function hopsFrom(pond: Pond, rules: Rules, b: Board, side: Side, at: number, out: Move[]): void {
  const kind = b[at] as number
  const king = kind === CROWNED * side
  const path: number[] = []
  const caps: number[] = []
  b[at] = 0
  const canHop = (sq: number): boolean => {
    for (let d = 0; d < 4; d++) if (target(sq, d) >= 0) return true
    return false
  }
  /** The frog that would be hopped going this way, or -1. */
  const target = (sq: number, d: number): number => {
    if (!king && !rules.back && (d < 2 ? 1 : -1) !== side) return -1
    let over = pond.near[sq * 4 + d] as number
    if (king && rules.fly) while (over >= 0 && b[over] === 0) over = pond.near[over * 4 + d] as number
    if (over < 0 || (b[over] as number) * side >= 0 || caps.includes(over)) return -1
    const land = pond.near[over * 4 + d] as number
    return land >= 0 && b[land] === 0 ? over : -1
  }
  const go = (sq: number): void => {
    let any = false
    for (let d = 0; d < 4; d++) {
      const over = target(sq, d)
      if (over < 0) continue
      any = true
      caps.push(over)
      const lands: number[] = []
      let land = pond.near[over * 4 + d] as number
      while (land >= 0 && b[land] === 0) {
        lands.push(land)
        if (!king || !rules.fly) break
        land = pond.near[land * 4 + d] as number
      }
      // A gliding frog must land where it can hop on, if any such pad is there.
      const on = lands.length > 1 ? lands.filter(canHop) : lands
      for (const l of on.length > 0 ? on : lands) {
        path.push(l)
        go(l)
        path.pop()
      }
      caps.pop()
    }
    if (!any && caps.length > 0) out.push({ from: at, path: [...path], caps: [...caps] })
  }
  go(at)
  b[at] = kind
}

function stepsFrom(pond: Pond, rules: Rules, b: Board, side: Side, at: number, out: Move[]): void {
  const king = b[at] === CROWNED * side
  for (let d = 0; d < 4; d++) {
    if (!king && (d < 2 ? 1 : -1) !== side) continue
    let to = pond.near[at * 4 + d] as number
    while (to >= 0 && b[to] === 0) {
      out.push({ from: at, path: [to], caps: [] })
      if (!king || !rules.fly) break
      to = pond.near[to * 4 + d] as number
    }
  }
}

/** Every move the side may make. */
export function movesFor(rules: Rules, b: Board, side: Side): Move[] {
  const pond = pondOf(rules)
  const out: Move[] = []
  for (let i = 0; i < pond.count; i++) if ((b[i] as number) * side > 0) hopsFrom(pond, rules, b, side, i, out)
  if (out.length > 0 && rules.must) return out
  for (let i = 0; i < pond.count; i++) if ((b[i] as number) * side > 0) stepsFrom(pond, rules, b, side, i, out)
  return out
}

/** Whether the move crowns the frog that makes it. */
export function crowns(rules: Rules, b: Board, m: Move): boolean {
  const kind = b[m.from] as number
  if (Math.abs(kind) !== FROG) return false
  return pondOf(rules).row[landing(m)] === crownRow(rules.size, kind > 0 ? 1 : -1)
}

/** The board after a move, as a new board. */
export function play(rules: Rules, b: Board, m: Move): Board {
  const out = b.slice()
  const kind = b[m.from] as number
  const crowned = crowns(rules, b, m)
  out[m.from] = 0
  for (const c of m.caps) out[c] = 0
  out[landing(m)] = crowned ? kind * 2 : kind
  return out
}

/** Whether the other side can hop a frog of this one after the move: what a turned pond is won by. */
export const givesAway = (rules: Rules, b: Board, m: Move): boolean => movesFor(rules, play(rules, b, m), (b[m.from] as number) > 0 ? -1 : 1).some((x) => x.caps.length > 0)

export const countOf = (b: Board, side: Side): number => {
  let n = 0
  for (const v of b) if (v * side > 0) n += 1
  return n
}

export const crownsOf = (b: Board, side: Side): number => {
  let n = 0
  for (const v of b) if (v === CROWNED * side) n += 1
  return n
}

/** Leaves of the tree of moves: what move generators are checked by. */
export function perft(rules: Rules, b: Board, side: Side, depth: number): number {
  const moves = movesFor(rules, b, side)
  if (depth <= 1) return moves.length
  let n = 0
  for (const m of moves) n += perft(rules, play(rules, b, m), side === 1 ? -1 : 1, depth - 1)
  return n
}

// ─── A board as text, for saves, puzzles and tests ───────────────────────────

const LETTER: Record<string, string> = { "0": ".", "1": "m", "2": "M", "-1": "r", "-2": "R" }
const VALUE: Record<string, number> = { ".": 0, m: 1, M: 2, r: -1, R: -2 }

/** One letter a pad: m and M the child's, r and R the rival's, a dot empty. */
export const boardText = (b: Board): string => [...b].map((v) => LETTER[String(v)] ?? ".").join("")

export function readBoard(text: string, count: number): Board | null {
  if (text.length !== count) return null
  const b = new Int8Array(count)
  for (let i = 0; i < count; i++) {
    const v = VALUE[text[i] as string]
    if (v === undefined) return null
    b[i] = v
  }
  return b
}
