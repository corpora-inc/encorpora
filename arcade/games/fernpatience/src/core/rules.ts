// The rules, pure: a deal, which moves are legal, and what a move does.
//
// A card is a number 0..51: `quarter * 13 + rank`, rank 0 the ace. Its suit is
// what its quarter wears in this patience (`suitOf`). Suits 0 and 2 (berry,
// maple) are warm, 1 and 3 (fern, mushroom) are cool.
//
// A move is a number too: from, to and how many cards, or DRAW, or DIG. A game
// is its seed and its list of moves, so undo and a saved game are a replay.

import { Rng } from "./rng.ts"
import type { Variant } from "./variants.ts"

/** Places: columns 0..7, the waste, four cells, four homes. */
export const WASTE = 8
export const CELL = 9
export const HOME = 13

export const DRAW = -1
/** The hedgehog digs out up to three cards that are wanted next. */
export const DIG = -2
export const DIG_CARDS = 3

export type State = {
  readonly v: Variant
  readonly cols: number[][]
  /** How many cards of each column, from its base, lie face down. */
  readonly down: number[]
  /** Next to turn is last. */
  readonly stock: number[]
  readonly waste: number[]
  /** Cards home, by suit (or, in the spider kind, 13 for each run finished). */
  readonly home: number[]
  /** The spider kind: the cards of each finished run, king first. */
  readonly runs: number[][]
  /** -1: empty. */
  readonly cells: number[]
}

/** What a move did, for the picture and the sound. */
export type Step = { readonly flipped: number; readonly home: number; readonly runs: number; readonly recycled: boolean; readonly dug: readonly number[] }

export const rankOf = (card: number) => card % 13
export const quarterOf = (card: number) => Math.floor(card / 13)
export const suitOf = (v: Variant, card: number) => v.suits[Math.floor(card / 13)] as number
export const warm = (suit: number) => (suit & 1) === 0

export const move = (from: number, to: number, n = 1): number => from | (to << 5) | (n << 10)
export const fromOf = (m: number) => m & 31
export const toOf = (m: number) => (m >> 5) & 31
export const countOf = (m: number) => m >> 10

const last = (list: readonly number[]) => (list.length > 0 ? (list[list.length - 1] as number) : -1)

export function shuffled(seed: number): number[] {
  const rng = new Rng(seed)
  const deck = Array.from({ length: 52 }, (_, i) => i)
  for (let i = 51; i > 0; i--) {
    const j = rng.int(i + 1)
    const t = deck[i] as number
    deck[i] = deck[j] as number
    deck[j] = t
  }
  return deck
}

/** Seeds from here on are shuffled loosely. */
export const LOOSE = 2_000_000_000
/** And from here on more loosely still. */
export const LOOSER = 2_100_000_000

/**
 * A loose shuffle, as an easy hand leaves the cards: small packets of up to
 * four (of up to ten, from `LOOSER` on) that follow each other in one suit
 * stay together, in any order.
 */
export function loose(seed: number): number[] {
  const most = seed >= LOOSER ? 10 : 4
  const rng = new Rng(seed - (seed >= LOOSER ? LOOSER : LOOSE))
  const packets: number[][] = []
  for (let quarter = 0; quarter < 4; quarter++) {
    let top = 12
    while (top >= 0) {
      const n = Math.min(top + 1, 1 + rng.int(most))
      packets.push(Array.from({ length: n }, (_, i) => quarter * 13 + top - i))
      top -= n
    }
  }
  for (let i = packets.length - 1; i > 0; i--) {
    const j = rng.int(i + 1)
    const t = packets[i] as number[]
    packets[i] = packets[j] as number[]
    packets[j] = t
  }
  return packets.flat()
}

export function deal(v: Variant, seed: number): State {
  const deck = seed >= LOOSE ? loose(seed) : shuffled(seed)
  const cols: number[][] = []
  const down: number[] = []
  for (let c = 0; c < v.cols; c++) {
    const under = v.family === "freecell" ? 0 : c
    const open = v.family === "freecell" ? (c < 4 ? 7 : 6) : v.family === "yukon" && c > 0 ? 5 : 1
    cols.push(deck.splice(0, under + open))
    down.push(under)
  }
  return { v, cols, down, stock: deck, waste: [], home: [0, 0, 0, 0], runs: [], cells: new Array<number>(v.cells).fill(-1) }
}

export function clone(s: State): State {
  return { v: s.v, cols: s.cols.map((c) => c.slice()), down: s.down.slice(), stock: s.stock.slice(), waste: s.waste.slice(), home: s.home.slice(), runs: s.runs.map((r) => r.slice()), cells: s.cells.slice() }
}

export const homeCount = (s: State) => (s.home[0] as number) + (s.home[1] as number) + (s.home[2] as number) + (s.home[3] as number)
export const isWon = (s: State) => homeCount(s) === 52
export const faceDown = (s: State) => s.down.reduce((n, d) => n + d, 0)

/** How far a deal has come: it goes up when a card comes home or is turned up, or a dealt pile gives its next row. */
export const reach = (s: State): number => homeCount(s) * 100 - faceDown(s) * 10 - (s.v.draw > 0 ? 0 : s.stock.length)

/** Whether `card` may lie on `on` in a column. */
export function stacks(v: Variant, card: number, on: number): boolean {
  if (card % 13 !== (on % 13) - 1) return false
  return v.family === "spider" || warm(suitOf(v, card)) !== warm(suitOf(v, on))
}

/** The longest run at a column's end that may be lifted together (before room is counted). */
export function liftable(s: State, c: number): number {
  const col = s.cols[c] as number[]
  const open = col.length - (s.down[c] as number)
  if (open === 0) return 0
  if (s.v.family === "yukon") return open
  let n = 1
  while (n < open) {
    const upper = col[col.length - n - 1] as number
    const lower = col[col.length - n] as number
    if (!stacks(s.v, lower, upper)) break
    if (s.v.family === "spider" && suitOf(s.v, lower) !== suitOf(s.v, upper)) break
    n++
  }
  return n
}

/** Burrows moves one card at a time; free burrows and empty columns say how many that makes at once. */
export function room(s: State, to: number): number {
  if (s.v.family !== "freecell") return 13 * 4
  let free = 1
  for (const c of s.cells) if (c < 0) free++
  let empty = 0
  for (let c = 0; c < s.cols.length; c++) if (c !== to && (s.cols[c] as number[]).length === 0) empty++
  return free << empty
}

/** The card that leads a lift of `n` from a place, or -1. */
export function leadOf(s: State, from: number, n = 1): number {
  if (from < WASTE) {
    const col = s.cols[from]
    return col && n >= 1 && n <= col.length ? (col[col.length - n] as number) : -1
  }
  if (n !== 1) return -1
  if (from === WASTE) return last(s.waste)
  if (from < HOME) return s.cells[from - CELL] ?? -1
  const suit = from - HOME
  return s.v.family === "spider" || !s.home[suit] ? -1 : suit * 13 + (s.home[suit] as number) - 1
}

export function canMove(s: State, m: number): boolean {
  if (m === DRAW) return s.v.family === "spider" ? s.stock.length > 0 : s.v.draw > 0 && s.stock.length + s.waste.length > 0
  if (m === DIG) return !isWon(s)
  if (m < 0) return false
  const from = fromOf(m)
  const to = toOf(m)
  const n = countOf(m)
  if (from === to || n < 1) return false
  const card = leadOf(s, from, n)
  if (card < 0) return false
  if (from < WASTE && n > liftable(s, from)) return false
  if (to < WASTE) {
    const col = s.cols[to]
    if (!col || n > room(s, to)) return false
    if (col.length > 0) return stacks(s.v, card, last(col))
    if (s.v.family === "klondike" || s.v.family === "yukon") return card % 13 === 12
    return true
  }
  if (n !== 1 || from >= HOME) return false
  if (to >= CELL && to < HOME) return s.cells[to - CELL] === -1
  if (to >= HOME && to < HOME + 4) return s.v.family !== "spider" && suitOf(s.v, card) === to - HOME && s.home[to - HOME] === card % 13
  return false
}

/** Turn a column's end up if it lies face down. */
function turnUp(s: State, c: number): boolean {
  const col = s.cols[c] as number[]
  if (col.length > 0 && (s.down[c] as number) >= col.length) {
    s.down[c] = col.length - 1
    return true
  }
  return false
}

/** The spider kind: a whole run of one suit at a column's end goes home. */
function takeRun(s: State, c: number): boolean {
  if (s.v.family !== "spider" || liftable(s, c) < 13) return false
  const col = s.cols[c] as number[]
  s.home[s.runs.length] = 13
  s.runs.push(col.splice(col.length - 13, 13))
  return true
}

/** Do a legal move, in place. */
export function apply(s: State, m: number): Step {
  let flipped = 0
  let home = 0
  let runs = 0
  if (m === DRAW) {
    if (s.v.family === "spider") {
      for (let c = 0; c < s.cols.length && s.stock.length > 0; c++) {
        ;(s.cols[c] as number[]).push(s.stock.pop() as number)
        if (takeRun(s, c)) {
          runs++
          if (turnUp(s, c)) flipped++
        }
      }
      return { flipped, home, runs, recycled: false, dug: [] }
    }
    if (s.stock.length === 0) {
      while (s.waste.length > 0) s.stock.push(s.waste.pop() as number)
      return { flipped, home, runs, recycled: true, dug: [] }
    }
    for (let i = 0; i < s.v.draw && s.stock.length > 0; i++) s.waste.push(s.stock.pop() as number)
    return { flipped, home, runs, recycled: false, dug: [] }
  }
  if (m === DIG) return dig(s)
  const from = fromOf(m)
  const to = toOf(m)
  const n = countOf(m)
  let cards: number[]
  if (from < WASTE) {
    const col = s.cols[from] as number[]
    cards = col.splice(col.length - n, n)
    if (turnUp(s, from)) flipped++
  } else if (from === WASTE) cards = [s.waste.pop() as number]
  else if (from < HOME) {
    cards = [s.cells[from - CELL] as number]
    s.cells[from - CELL] = -1
  } else {
    const suit = from - HOME
    s.home[suit] = (s.home[suit] as number) - 1
    cards = [suit * 13 + (s.home[suit] as number)]
  }
  if (to < WASTE) {
    ;(s.cols[to] as number[]).push(...cards)
    if (takeRun(s, to)) {
      runs++
      if (turnUp(s, to)) flipped++
    }
  } else if (to < HOME) s.cells[to - CELL] = cards[0] as number
  else {
    s.home[to - HOME] = (s.home[to - HOME] as number) + 1
    home++
  }
  return { flipped, home, runs, recycled: false, dug: [] }
}

/** Take one card out of wherever it lies. */
function pull(s: State, card: number): boolean {
  for (const pile of [s.waste, s.stock]) {
    const i = pile.indexOf(card)
    if (i >= 0) {
      pile.splice(i, 1)
      return false
    }
  }
  const cell = s.cells.indexOf(card)
  if (cell >= 0) {
    s.cells[cell] = -1
    return false
  }
  for (let c = 0; c < s.cols.length; c++) {
    const col = s.cols[c] as number[]
    const i = col.indexOf(card)
    if (i < 0) continue
    col.splice(i, 1)
    if (i < (s.down[c] as number)) s.down[c] = (s.down[c] as number) - 1
    return turnUp(s, c)
  }
  return false
}

function dig(s: State): Step {
  const dug: number[] = []
  let flipped = 0
  let home = 0
  let runs = 0
  for (let k = 0; k < DIG_CARDS; k++) {
    if (s.v.family !== "spider") {
      // The lowest card that any pile wants next.
      let suit = -1
      for (let i = 0; i < 4; i++) if ((s.home[i] as number) < 13 && (suit < 0 || (s.home[i] as number) < (s.home[suit] as number))) suit = i
      if (suit < 0) break
      const card = suit * 13 + (s.home[suit] as number)
      if (pull(s, card)) flipped++
      s.home[suit] = (s.home[suit] as number) + 1
      home++
      dug.push(card)
      continue
    }
    // The card the longest run waits for, from the stock or under other cards.
    let best = -1
    let at = -1
    let length = 0
    for (let c = 0; c < s.cols.length; c++) {
      const end = last(s.cols[c] as number[])
      const n = liftable(s, c)
      if (end < 0 || end % 13 === 0 || n <= length) continue
      const card = wanted(s, end)
      if (card < 0) continue
      best = card
      at = c
      length = n
    }
    if (best < 0) break
    if (pull(s, best)) flipped++
    ;(s.cols[at] as number[]).push(best)
    dug.push(best)
    if (takeRun(s, at)) {
      runs++
      if (turnUp(s, at)) flipped++
    }
  }
  return { flipped, home, runs, recycled: false, dug }
}

/** The spider kind: a card that would lengthen the run ending in `end` and is not already part of one. */
function wanted(s: State, end: number): number {
  const fits = (card: number) => card % 13 === (end % 13) - 1 && suitOf(s.v, card) === suitOf(s.v, end)
  for (const card of s.stock) if (fits(card)) return card
  let open = -1
  for (const [c, col] of s.cols.entries()) {
    for (const [i, card] of col.entries()) {
      if (!fits(card)) continue
      if (i < (s.down[c] as number)) return card
      const on = i > (s.down[c] as number) ? (col[i - 1] as number) : -1
      if (on < 0 || on % 13 !== (card % 13) + 1 || suitOf(s.v, on) !== suitOf(s.v, card)) open = card
    }
  }
  return open
}

/** Every legal move but DIG, columns' lifts in every length that fits. */
export function legalMoves(s: State): number[] {
  const out: number[] = []
  if (canMove(s, DRAW)) out.push(DRAW)
  const from = (place: number, n: number) => {
    for (let to = 0; to < s.cols.length; to++) if (canMove(s, move(place, to, n))) out.push(move(place, to, n))
    if (n !== 1 || place >= HOME) return
    for (let h = HOME; h < HOME + 4; h++) if (canMove(s, move(place, h))) out.push(move(place, h))
    if (place >= CELL && place < HOME) return
    const cell = s.cells.indexOf(-1)
    if (cell >= 0 && place < WASTE) out.push(move(place, CELL + cell))
  }
  for (let c = 0; c < s.cols.length; c++) for (let n = liftable(s, c); n >= 1; n--) from(c, n)
  if (s.waste.length > 0) from(WASTE, 1)
  for (let c = 0; c < s.cells.length; c++) if ((s.cells[c] as number) >= 0) from(CELL + c, 1)
  if (s.v.family !== "spider") for (let h = 0; h < 4; h++) if ((s.home[h] as number) > 0) from(HOME + h, 1)
  return out
}

// ─── Moves as text, for a save and for the proofs ────────────────────────────

const PLACES = "01234567wabcdABCD"
const COUNTS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

export function writeMoves(moves: readonly number[]): string {
  let out = ""
  for (const m of moves) out += m === DRAW ? "." : m === DIG ? "!" : `${PLACES[fromOf(m)]}${PLACES[toOf(m)]}${COUNTS[countOf(m)]}`
  return out
}

/** The moves a text holds, or null if it is not one. */
export function readMoves(text: string): number[] | null {
  const out: number[] = []
  for (let i = 0; i < text.length; ) {
    if (text[i] === "." || text[i] === "!") {
      out.push(text[i] === "." ? DRAW : DIG)
      i++
      continue
    }
    const from = PLACES.indexOf(text[i] ?? "?")
    const to = PLACES.indexOf(text[i + 1] ?? "?")
    const n = COUNTS.indexOf(text[i + 2] ?? "?")
    if (from < 0 || to < 0 || n < 1) return null
    out.push(move(from, to, n))
    i += 3
  }
  return out
}
