// The rules, and the lattices they are played on. Place a finch so that a
// line of the other side's birds stands between it and another of yours, and
// they turn to your feather. Most birds at the end wins.
//
// Ours: nests. A bird in a nest never turns, whoever it belongs to; a line may
// still run through it. And lattices with gaps, where a line ends.
//
// Pure: a seed and the same moves make the same game.

import { Rng, stream } from "../../../../parts/rng/index.ts"
import type { SearchGame } from "../../../../parts/search/index.ts"
import type { Result, Side } from "../../../../parts/turns/index.ts"

/** A cell: nothing on it, a bird of side 0, one of side 1, or no perch at all. */
export const EMPTY = 0
export const GAP = 3
export const birdOf = (side: Side): 1 | 2 => (side === 0 ? 1 : 2)

/** The lattice itself, worked out once. */
export type Board = {
  readonly text: string
  readonly w: number
  readonly h: number
  readonly nest: readonly boolean[]
  readonly perches: readonly number[]
  /** From each cell, the cells one after another each of the ways there are. */
  readonly rays: readonly (readonly (readonly number[])[])[]
  /** A bird here can never be turned: nothing can stand on both sides of it, or it is in a nest. */
  readonly safe: readonly boolean[]
  /** The safe places a bird here touches: it may hand them over. */
  readonly beside: readonly (readonly number[])[]
}
/** What a move did: where, whose, who turned (nearest first), and along how many lines. */
export type Deed = { readonly at: number; readonly side: Side; readonly turned: readonly number[]; readonly ways: number }
export type State = {
  readonly board: Board
  readonly cells: Uint8Array
  readonly turn: Side
  /** What the side to move may do; none when it is over. */
  readonly moves: readonly number[]
  readonly counts: readonly [number, number]
  readonly last: Deed | null
  /** The other side had nowhere to go, and this one moves again. */
  readonly passed: boolean
  /** The position before the last landing: `null` at the start. */
  readonly before: State | null
}

const WAYS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const
const boards = new Map<string, Board>()

/** `rows`: "." a perch, "o" a nest, "#" no perch. */
export function boardOf(rows: readonly string[]): Board {
  const text = rows.join("/")
  const had = boards.get(text)
  if (had) return had
  const h = rows.length
  const w = (rows[0] as string).length
  const what = (x: number, y: number) => rows[y]?.[x] ?? "#"
  const all = Array.from({ length: w * h }, (_, i) => i)
  const real = (i: number) => what(i % w, Math.floor(i / w)) !== "#"
  const ray = (i: number, [dx, dy]: readonly [number, number]) => {
    const out: number[] = []
    for (let x = (i % w) + dx, y = Math.floor(i / w) + dy; what(x, y) !== "#"; x += dx, y += dy) out.push(y * w + x)
    return out
  }
  const nest = all.map((i) => what(i % w, Math.floor(i / w)) === "o")
  const eight = all.map((i) => (real(i) ? WAYS.map((d) => ray(i, d)) : []))
  const safe = all.map((i) => real(i) && (nest[i] === true || [0, 1, 2, 3].every((k) => eight[i]?.[k]?.length === 0 || eight[i]?.[k + 4]?.length === 0)))
  const board: Board = {
    text,
    w,
    h,
    nest,
    perches: all.filter(real),
    // One step is no line: there must be a bird to turn and one to close it.
    rays: eight.map((rs) => rs.filter((r) => r.length >= 2)),
    safe,
    beside: eight.map((rs, i) => (safe[i] ? [] : rs.flatMap(([c]) => (c !== undefined && safe[c] && !nest[c] ? [c] : [])))),
  }
  // The gardens are few, but the wild ones are not.
  if (boards.size > 200) boards.clear()
  boards.set(text, board)
  return board
}

/** Whether a bird of `me` at `at` turns any. */
function turnsAny(b: Board, cells: Uint8Array, at: number, me: number): boolean {
  const them = 3 - me
  for (const ray of b.rays[at] as readonly (readonly number[])[]) {
    let any = false
    for (const c of ray) {
      const v = cells[c]
      if (v === them) any ||= !b.nest[c]
      else {
        if (v === me && any) return true
        break
      }
    }
  }
  return false
}
/** Who would turn, nearest first, and along how many lines. */
export function turning(s: State, at: number, side: Side = s.turn): Pick<Deed, "turned" | "ways"> {
  const { board: b, cells } = s
  const me = birdOf(side)
  const found: [cell: number, steps: number][] = []
  let ways = 0
  for (const ray of b.rays[at] as readonly (readonly number[])[]) {
    let n = 0
    while (n < ray.length && cells[ray[n] as number] === 3 - me) n += 1
    if (n === ray.length || cells[ray[n] as number] !== me) continue
    const line = ray.slice(0, n).flatMap((c, i): [number, number][] => (b.nest[c] ? [] : [[c, i]]))
    if (line.length > 0) ways += 1
    found.push(...line)
  }
  return { turned: found.sort((p, q) => p[1] - q[1]).map(([c]) => c), ways }
}
export const movesFor = (b: Board, cells: Uint8Array, side: Side): number[] => b.perches.filter((c) => cells[c] === EMPTY && turnsAny(b, cells, c, birdOf(side)))

export function begin(board: Board, birds: readonly (readonly [cell: number, side: Side])[]): State {
  const cells = new Uint8Array(board.w * board.h).fill(GAP)
  for (const c of board.perches) cells[c] = EMPTY
  const counts: [number, number] = [0, 0]
  for (const [c, side] of birds) {
    cells[c] = birdOf(side)
    counts[side] += 1
  }
  return { board, cells, turn: 0, moves: movesFor(board, cells, 0), counts, last: null, passed: false, before: null }
}

/** A side with nowhere to go is passed over: the child is never asked to press "pass". */
export function place(s: State, at: number): State {
  const { board, turn } = s
  const { turned, ways } = turning(s, at)
  const cells = s.cells.slice()
  cells[at] = birdOf(turn)
  for (const c of turned) cells[c] = birdOf(turn)
  const counts: [number, number] = [s.counts[0], s.counts[1]]
  const them: Side = turn === 0 ? 1 : 0
  counts[turn] += turned.length + 1
  counts[them] -= turned.length
  const last = { at, side: turn, turned, ways }
  const theirs = movesFor(board, cells, them)
  if (theirs.length > 0) return { board, cells, turn: them, moves: theirs, counts, last, passed: false, before: s }
  const again = movesFor(board, cells, turn)
  return { board, cells, turn, moves: again, counts, last, passed: again.length > 0, before: s }
}
export const outcome = (s: State): Result | null => (s.moves.length > 0 ? null : s.counts[0] === s.counts[1] ? "draw" : s.counts[0] > s.counts[1] ? 0 : 1)
export const emptyLeft = (s: State): number => s.board.perches.length - s.counts[0] - s.counts[1]

// ─── The gardens ─────────────────────────────────────────────────────────────

/** Small ones first: a first game is a minute. */
export const GARDENS = [
  { id: "sill", name: "Windowsill" },
  { id: "cradle", name: "Cradle" },
  { id: "kite", name: "Kite" },
  { id: "court", name: "Courtyard" },
  { id: "nests", name: "Four Nests" },
  { id: "pools", name: "Two Doors" },
  { id: "walk", name: "Long Stair" },
  { id: "star", name: "Star" },
  { id: "great", name: "Great Tower" },
  { id: "rose", name: "Rose Window" },
  { id: "wild", name: "New Tower" },
  { id: "glass", name: "Hourglass" },
  { id: "bridge", name: "Two Towers" },
  { id: "crown", name: "Crown" },
  { id: "full", name: "Full House" },
  // Past the end of the tour, one after another (`FAR` in ./tour.ts).
  { id: "wheel", name: "Wheel" },
  { id: "eggs", name: "Egg Basket" },
  { id: "steps", name: "Steps" },
  { id: "pair", name: "Four Doors" },
  { id: "wings", name: "Wings" },
  { id: "crowd", name: "Crowd" },
  { id: "sun", name: "Sun" },
  { id: "sieve", name: "Sieve" },
  { id: "arrow", name: "Arrow" },
  { id: "market", name: "Market Day" },
  { id: "moon", name: "Moon Gate" },
  { id: "palace", name: "Palace" },
  // A match near its end (`RIDDLES`).
  { id: "riddle", name: "Riddle" },
] as const
export type GardenId = (typeof GARDENS)[number]["id"]
export const gardenName = (id: GardenId): string => (GARDENS.find((g) => g.id === id) as (typeof GARDENS)[number]).name

const ROWS: Readonly<Record<Exclude<GardenId, "wild" | "riddle">, readonly string[]>> = {
  sill: ["....", "....", "....", "...."],
  cradle: ["....", "o...", "...o", "...."],
  kite: ["##..##", "#....#", "......", "......", "#....#", "##..##"],
  court: ["......", "......", "......", "......", "......", "......"],
  nests: ["......", ".o..o.", "......", "......", ".o..o.", "......"],
  pools: ["......", "......", "#....#", "#....#", "......", "......"],
  walk: ["....", "....", "o...", "....", "....", "...o", "....", "...."],
  star: ["#....#", "o.....", "......", "......", ".....o", "#....#"],
  great: ["........", "........", "........", "........", "........", "........", "........", "........"],
  rose: ["##....##", "#......#", "..o..o..", "........", "........", "..o..o..", "#......#", "##....##"],
  glass: ["......", "#....#", "#....#", "#....#", "#....#", "......"],
  bridge: ["......", "......", "##..##", "##..##", "......", "......"],
  crown: ["#.#..#.#", "........", "o......o", "........", "........", "o......o", "........", "#.#..#.#"],
  full: ["......", "......", "......", "......", "......", "......"],
  wheel: ["###..###", "#......#", "#.o..o.#", "........", "........", "#.o..o.#", "#......#", "###..###"],
  eggs: ["......", ".oooo.", "......", "......", ".oooo.", "......"],
  steps: ["...#####", "....####", ".....###", "......##", "##......", "###.....", "####....", "#####..."],
  pair: ["........", ".##..##.", "........", "........", "........", "........", ".##..##.", "........"],
  wings: ["...##...", "........", "o......o", "#......#", "#......#", "o......o", "........", "...##..."],
  crowd: ["........", "........", "........", "........", "........", "........"],
  sun: ["#.#..#.#", ".......#", "#......#", "........", "........", "#......#", "#.......", "#.#..#.#"],
  sieve: ["......", ".#..#.", "......", "......", ".#..#.", "......"],
  arrow: ["###..###", "##....##", "#......#", "........", "##....##", "##....##", "##....##", "##....##"],
  market: ["..o..o..", "........", "o......o", "........", "........", "o......o", "........", "..o..o.."],
  moon: ["##....##", "#......#", "...##...", "........", "........", "...##...", "#......#", "##....##"],
  palace: ["o......o", "........", "..#..#..", "........", "........", "..#..#..", "........", "o......o"],
}
/** More birds at the start than four: rows of side 0 ("x") and side 1 ("o") put down over the first four. */
const GUESTS: Readonly<Partial<Record<GardenId, readonly string[]>>> = {
  full: ["......", ".x..o.", "......", "......", ".o..x.", "......"],
  crowd: [".xo..ox.", "........", "........", "........", "........", ".ox..xo."],
  market: ["........", ".xx..oo.", "........", "........", "........", "........", ".oo..xx.", "........"],
}

/** One no child has seen: gaps and nests by chance, the same from both ends, so neither side has the better of it. */
function wild(rng: Rng): readonly string[] {
  const w = rng.chance(0.6) ? 6 : 8
  const h = w === 8 ? 8 : rng.pick([6, 6, 8])
  const cells = Array.from({ length: h }, () => new Array<string>(w).fill("."))
  // The first four birds, and room round them.
  const middle = (x: number, y: number) => Math.abs(x - (w - 1) / 2) < 2 && Math.abs(y - (h - 1) / 2) < 2
  const put = (what: string, n: number) => {
    for (let left = n, tries = 0; left > 0 && tries < 60; tries++) {
      const [x, y] = [rng.int(w), rng.int(h)]
      if (middle(x, y) || cells[y]?.[x] !== ".") continue
      ;(cells[y] as string[])[x] = what
      ;(cells[h - 1 - y] as string[])[w - 1 - x] = what
      left -= 1
    }
  }
  put("#", rng.between(1, w === 8 ? 5 : 3))
  put("o", rng.between(0, 2))
  return cells.map((r) => r.join(""))
}

/**
 * Who begins. All three starts of the smallest are lost for whoever begins,
 * if nobody errs (./board.test.ts solves them): there the other side does.
 */
export const seat = (garden: GardenId, seed: number): Side => (garden === "riddle" ? deal(garden, seed).turn : garden === "sill" || !new Rng(seed ^ 0x5ea7).chance(0.5) ? 1 : 0)

/**
 * Riddles: a tower with a few places left and the child to move, where one
 * landing wins against anybody and every other does not (./riddles.test.ts
 * plays them all out). In the first ten it is also where the most birds turn,
 * so that looking pays; after them it is where fewer do. Which tower, from
 * which seed, how many places are left, and the answer.
 */
export const RIDDLES = [
  ["glass", 213, 5, 1], ["pools", 255, 5, 34], ["bridge", 104, 6, 5], ["star", 39, 5, 1],
  ["nests", 130, 6, 5], ["wheel", 78, 8, 38], ["kite", 589, 7, 3], ["court", 116, 6, 30],
  ["sill", 791, 5, 0], ["cradle", 1178, 6, 3], ["eggs", 3523, 8, 30], ["walk", 1051, 6, 28],
  ["steps", 639, 8, 58], ["rose", 190, 7, 58], ["crown", 292, 7, 3], ["great", 297, 8, 0],
] as const satisfies readonly (readonly [Exclude<GardenId, "wild" | "riddle">, number, number, number])[]
/** Played by nobody in particular until so many places are left. */
function riddleOf(n: number): State {
  const [garden, seed, left] = RIDDLES[n % RIDDLES.length] as (typeof RIDDLES)[number]
  const rng = stream(seed, "riddle")
  let s = deal(garden, seed)
  while (s.moves.length > 0 && emptyLeft(s) > left) s = place(s, rng.pick(s.moves))
  return { ...s, last: null, passed: false, before: null }
}
/** `seed`: which riddle, and above that a bit for each of its places that is shut: the first landing cannot be there. */
function riddle(seed: number): State {
  const s = riddleOf(seed)
  const shut = Math.floor(seed / RIDDLES.length)
  return { ...s, moves: s.moves.filter((_, i) => ((shut >> i) & 1) === 0) }
}
/** The places of this riddle that are shut. */
export const riddleShut = (seed: number): readonly number[] => {
  const open = riddle(seed).moves
  return riddleOf(seed).moves.filter((c) => !open.includes(c))
}
export const riddleAnswer = (seed: number): number => (RIDDLES[seed % RIDDLES.length] as (typeof RIDDLES)[number])[3]
/** The same riddle for another try, after `first` was tried and is not the answer: that place is shut. */
export function riddleAgain(seed: number, first: number | undefined): number {
  const i = first === undefined || first === riddleAnswer(seed) ? -1 : riddleOf(seed).moves.indexOf(first)
  return i < 0 ? seed : (Math.floor(seed / RIDDLES.length) | (1 << i)) * RIDDLES.length + (seed % RIDDLES.length)
}
/** Eggs for a riddle that is answered: three at the first try, one fewer for each miss, and never none. */
export const riddleEggs = (seed: number): number => Math.max(1, 3 - riddleShut(seed).length)
/** In the last six the most birds are a trap, and to say how many turn would point at it: there the lamp tells how many places the other side would have to go. */
export const riddleTurns = (seed: number): boolean => seed % RIDDLES.length < 10

/** The first position of a garden for this seed: which way round it lies, and how the first four birds stand. */
export function deal(garden: GardenId, seed: number): State {
  if (garden === "riddle") return riddle(seed)
  const rng = new Rng(seed)
  const plain = garden === "wild" ? wild(rng) : ROWS[garden]
  const turned = rng.chance(0.5)
  const way = (rows: readonly string[]) => (turned ? rows : rows.map((r) => [...r].reverse().join("")))
  const board = boardOf(way(plain))
  const at = (dx: number, dy: number) => (board.h / 2 - 1 + dy) * board.w + board.w / 2 - 1 + dx
  // Crossed, either way, or side by side.
  const stands = [[0, 1, 1, 0], [1, 0, 0, 1], [0, 0, 1, 1]] as const
  const [a, b, c, d] = stands[rng.weighted([4, 4, 2])] as readonly [Side, Side, Side, Side]
  const guests = way(GUESTS[garden] ?? []).flatMap((row, gy) => [...row].flatMap((v, gx): [number, Side][] => (v === "." ? [] : [[gy * board.w + gx, v === "x" ? 0 : 1]])))
  return begin(board, [[at(0, 0), a], [at(1, 0), b], [at(0, 1), c], [at(1, 1), d], ...guests])
}

// ─── How a position looks ────────────────────────────────────────────────────

/** What a mind cares about, each in tenths of a bird. A manner is a lopsided one. */
export type Taste = {
  /** Birds now. A beginner sees nothing else; late in the game they count for everyone. */
  readonly birds: number
  /** Places to go. */
  readonly room: number
  /** Birds that cannot be turned. */
  readonly safe: number
  /** Standing beside an empty safe place. */
  readonly beside: number
}
/** What something that matters is worth to `judge`: a bird. */
export const UNIT = 10
/** All of it, in proportion: the hint's, and the strongest rival's. */
export const WISE: Taste = { birds: 2, room: 9, safe: 90, beside: 30 }

export function judge(s: State, side: Side, taste: Taste): number {
  const { board, cells, counts } = s
  const me = birdOf(side)
  const full = 1 - emptyLeft(s) / board.perches.length
  let v = (counts[side] - counts[side === 0 ? 1 : 0]) * (taste.birds + (full > 0.8 ? 6 : 0))
  for (const c of board.perches) {
    const who = cells[c]
    if (who === EMPTY) continue
    const sign = who === me ? 1 : -1
    if (board.safe[c]) v += sign * taste.safe
    else if (taste.beside > 0) for (const n of board.beside[c] as readonly number[]) if (cells[n] === EMPTY) v -= sign * taste.beside
  }
  if (taste.room > 0) {
    const other = movesFor(board, cells, s.turn === 0 ? 1 : 0).length
    v += (s.turn === side ? 1 : -1) * (s.moves.length - other) * taste.room
  }
  return v
}

/** The rules of one garden, as `turns` and `search` want them, judged by one taste. */
export const rulesOf = (garden: GardenId, taste: Taste = WISE): SearchGame<State, number> => ({
  start: (seed) => deal(garden, seed),
  turn: (s) => s.turn,
  moves: (s) => s.moves,
  play: place,
  over: outcome,
  key: (s) => String.fromCharCode(s.turn + 65, ...s.cells),
  judge: (s, side) => judge(s, side, taste),
})
