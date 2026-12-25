// The board: jellies on a grid that fall when others go, and a gust that turns
// the falling sideways. Pure: a level, a seed and the same swaps make the same
// board, every chain with it. No screen, no clock.
//
//   `Board.play(a, b)`   a swap; `null` if it makes nothing. Else every step
//                        of what came of it, for the screen to show
//   `Board.moves()`      every swap that makes something: never none
//   `Board.foresee`      what a swap does at once, as a child can see it

import { type Rng, stream } from "../../../../parts/rng/index.ts"
import type { Level } from "./levels.ts"

export const COLS = 6
export const ROWS = 6
export const CELLS = COLS * ROWS
/** What is not a jelly but stands among them. Jellies are 0 to 5. */
export const KITE = 7
export const SLEEPER = 8
/** A seed clock: only a gust along its row takes it. */
export const CLOCK = 9
/** A bell: it rings for a match of its own kind beside it. Its `power` is that kind. */
export const BELL = 10
/** What stands where it is while others fall past. */
const FAST = new Set([SLEEPER, CLOCK, BELL])
/** Links after which a chain is let end: past anything ever met by chance. */
const LONGEST = 24
/** A jelly may carry a power: a breeze along its row, one along its column, or a whirl about it. */
export const ALONG = 1
export const UPDOWN = 2
export const WHIRL = 3
/** A sleeper's `power` is how many more times it must be stirred. */
export type Piece = { readonly id: number; readonly kind: number; readonly power: number }
export type Wind = -1 | 0 | 1
export type Swap = readonly [a: number, b: number]

export type Step = {
  /** 1 for the swap's own match, one more for each that follows of itself. */
  readonly chain: number
  readonly cleared: readonly { readonly cell: number; readonly piece: Piece }[]
  /** Four or more: one stays, with a power. */
  readonly made: readonly { readonly cell: number; readonly piece: Piece }[]
  readonly fired: readonly { readonly cell: number; readonly power: number }[]
  readonly mist: readonly { readonly cell: number; readonly left: number }[]
  /** Sleepers a match beside them stirred. `left` 0: awake, and away. */
  readonly stirred: readonly { readonly cell: number; readonly left: number; readonly id: number }[]
  /** Seed clocks blown, and bells rung. */
  readonly gone: readonly { readonly cell: number; readonly id: number; readonly kind: number }[]
  readonly landed: readonly { readonly cell: number; readonly piece: Piece }[]
  readonly slides: readonly { readonly id: number; readonly from: number; readonly to: number }[]
  /** Blown or fallen in: `back` cells beyond the end of its lane. */
  readonly fresh: readonly { readonly piece: Piece; readonly to: number; readonly from: number; readonly back: number }[]
}
export type Played = {
  readonly wind: Wind
  /** Things rose, and did not fall. */
  readonly up: boolean
  readonly steps: readonly Step[]
  /** Dusk came over one more cell: none of it was lifted by this swap. */
  readonly crept: number | null
  /** The bells changed their tune: which asks for which kind now. */
  readonly tuned: readonly { readonly id: number; readonly power: number }[]
  /** The mist went with the gust: how thick it lies in every cell now. */
  readonly drifted: readonly number[] | null
  /** No swap was left, so everyone changed places: where each is now. */
  readonly shuffled: readonly (Piece | null)[] | null
}
export type Left = { readonly mist: number; readonly kites: number; readonly sleepers: number; readonly basket: number; readonly bells: number; readonly clocks: number }
export type Foreseen = {
  readonly goals: number
  readonly cleared: number
  readonly power: number
  /** Mist lifted where few matches reach: by an edge or a hedge. */
  readonly rare: number
  readonly hit: readonly number[]
  /** Powers it sets off. */
  readonly fired: number
}
type Group = { readonly cells: readonly number[]; readonly kind: number; readonly flat: boolean }

export const colAt = (c: number): number => c % COLS
export const rowAt = (c: number): number => Math.floor(c / COLS)
export const beside = (a: number, b: number): boolean => Math.abs(colAt(a) - colAt(b)) + Math.abs(rowAt(a) - rowAt(b)) === 1
const around = (c: number): number[] => [...(colAt(c) > 0 ? [c - 1] : []), ...(colAt(c) < COLS - 1 ? [c + 1] : []), ...(rowAt(c) > 0 ? [c - COLS] : []), ...(rowAt(c) < ROWS - 1 ? [c + COLS] : [])]

/** All side-by-side pairs. A swap in a save is a place in this list: never change its order. */
export const PAIRS: readonly Swap[] = Array.from({ length: CELLS }, (_, c) => c).flatMap((c): Swap[] => [...(colAt(c) < COLS - 1 ? [[c, c + 1] as const] : []), ...(rowAt(c) < ROWS - 1 ? [[c, c + COLS] as const] : [])])
export const pairOf = (a: number, b: number): number => PAIRS.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a))

export class Board {
  readonly level: Level
  readonly seed: number
  readonly floor: readonly boolean[]
  readonly at: (Piece | null)[]
  readonly mist: number[]
  basket: number
  /** Swaps that made something. */
  used = 0
  /** Swaps given: the level's, and what was added. */
  given: number
  /** Jellies set free: the round's score. */
  freed = 0
  /** The longest chain so far. */
  best = 0
  /** The most one gust took, and the whirls made: what the card may tell of. */
  blew = 0
  whirls = 0
  private readonly falls: Rng
  private readonly winds: readonly Wind[]
  private readonly all: number
  private ids = 0
  /** Only thought of (`imagine`): what would fall in is not known, and is of no kind. */
  private thought = false

  constructor(level: Level, seed: number, extra = 0) {
    this.level = level
    this.seed = seed
    this.given = level.budget + extra
    this.falls = stream(seed, "falls")
    const winds = stream(seed, "wind")
    // Never three gusts running from one side.
    const list: Wind[] = []
    for (let i = 0; i < 40; i++) {
      const w: Wind = winds.chance(0.5) ? 1 : -1
      list.push(list.at(-1) === w && list.at(-2) === w ? (w > 0 ? -1 : 1) : w)
    }
    this.winds = list
    this.floor = level.shape.map((c) => c === "o")
    this.mist = [...level.mist]
    this.basket = level.basket?.count ?? 0
    this.at = this.floor.map(() => null)
    for (const s of level.sleepers) this.at[s.cell] = this.piece(SLEEPER, s.deep ? 2 : 1)
    for (const b of level.bells) this.at[b.cell] = this.piece(BELL, b.kind)
    for (const c of level.clocks) this.at[c] = this.piece(CLOCK)
    for (const k of level.kites) this.at[k] = this.piece(KITE)
    const open = this.floor.flatMap((f, c) => (f && !this.at[c] ? [c] : []))
    this.deal(open, stream(seed, "deal"))
    this.all = this.asked
  }

  private piece(kind: number, power = 0): Piece {
    this.ids += 1
    return { id: this.ids, kind, power }
  }

  /** Fill these cells so that nothing is matched already and something can be. */
  private deal(open: readonly number[], rng: Rng): void {
    for (let tries = 0; tries < 4000; tries++) {
      // A board so crowded that nothing comes of it is given fewer kinds.
      const cast = tries < 2000 ? this.level.cast : this.level.cast.slice(0, 3)
      for (const c of open) this.at[c] = null
      for (const c of open) {
        const may = cast.filter((k) => !this.wouldMatch(c, k))
        const from = may.length > 0 ? may : cast
        this.at[c] = this.piece(from[rng.int(from.length)] as number)
      }
      if (this.groups().length === 0 && this.moves().length > 0) return
    }
    throw new Error(`jellygust: level ${this.level.n + 1} has a board that cannot be dealt`)
  }
  private wouldMatch(c: number, kind: number): boolean {
    return this.run(c, kind, 1) >= 3 || this.run(c, kind, COLS) >= 3
  }
  /** How many of a kind in a line through a cell, itself counted, whatever stands on it. */
  private run(c: number, kind: number, by: number): number {
    let n = 1
    for (const d of [-by, by]) {
      let from = c
      for (;;) {
        const to = from + d
        if (to < 0 || to >= CELLS || (by === 1 && rowAt(to) !== rowAt(c)) || this.at[to]?.kind !== kind) break
        n += 1
        from = to
      }
    }
    return n
  }

  // ─── What is so ────────────────────────────────────────────────────────────

  get left(): Left {
    return { mist: this.mist.filter((m) => m > 0).length, kites: this.count(KITE), sleepers: this.count(SLEEPER), basket: this.basket, bells: this.count(BELL), clocks: this.count(CLOCK) }
  }
  private count(kind: number): number {
    return this.at.filter((p) => p?.kind === kind).length
  }
  get won(): boolean {
    return Object.values(this.left).every((n) => n === 0)
  }
  get movesLeft(): number {
    return Math.max(0, this.given - this.used)
  }
  get over(): boolean {
    return this.won || this.movesLeft === 0
  }
  /** Swaps before the one the gust comes with: 0, it is this one. `null`: still air. */
  get untilGust(): number | null {
    const every = this.level.gust
    return every === 0 ? null : every - 1 - (this.used % every)
  }
  /** Which way the next gust blows, known before it comes. */
  get nextWind(): Wind {
    const every = this.level.gust
    return every === 0 ? 0 : (this.winds[Math.floor(this.used / every) % this.winds.length] as Wind)
  }
  get wind(): Wind {
    return this.untilGust === 0 ? this.nextWind : 0
  }
  /** The way things go of themselves: down, or up on the moon; on a seesaw the other way after each gust. */
  get up(): boolean {
    const { floats, tips, gust } = this.level
    return floats !== (tips && gust > 0 && Math.floor(this.used / gust) % 2 === 1)
  }
  /** Where a kite is home: hedge or the garden's edge is under it; over it, where everything floats up. */
  lands(c: number): boolean {
    return this.level.floats ? rowAt(c) === 0 || !this.floor[c - COLS] : rowAt(c) === ROWS - 1 || !this.floor[c + COLS]
  }
  /** Which way a gust carries what is left: to a side, or nowhere where it only comes from above. */
  private side(wind: Wind): Wind {
    return this.level.takes === "column" ? 0 : wind
  }

  // ─── Matches ───────────────────────────────────────────────────────────────

  private groups(): Group[] {
    const of: number[] = new Array<number>(CELLS).fill(-1)
    const groups: { cells: number[]; kind: number; flat: boolean }[] = []
    const add = (cells: readonly number[], kind: number, flat: boolean) => {
      // Lines that cross are one.
      const met = [...new Set(cells.map((c) => of[c] as number).filter((g) => g >= 0))]
      const g = met[0] ?? groups.length
      const into = groups[g] ?? { cells: [], kind, flat }
      groups[g] = into
      const all = [...cells, ...met.slice(1).flatMap((m) => groups[m]?.cells.splice(0) ?? [])]
      for (const c of all) {
        of[c] = g
        if (!into.cells.includes(c)) into.cells.push(c)
      }
    }
    for (const flat of [true, false]) {
      const [lines, long, by] = flat ? [ROWS, COLS, 1] : [COLS, ROWS, COLS]
      for (let l = 0; l < lines; l++) {
        const start = flat ? l * COLS : l
        let i = 0
        while (i < long) {
          const kind = this.at[start + i * by]?.kind ?? -1
          let n = 1
          while (i + n < long && this.at[start + (i + n) * by]?.kind === kind) n += 1
          if (n >= 3 && kind >= 0 && kind < KITE) add(Array.from({ length: n }, (_, k) => start + (i + k) * by), kind, flat)
          i += n
        }
      }
    }
    return groups.filter((g) => g.cells.length > 0).map((g) => ({ ...g, cells: g.cells.sort((a, b) => a - b) }))
  }
  /** Whether anything on the board is matched as it stands: never, between swaps. */
  get matched(): boolean {
    return this.groups().length > 0
  }
  private loose(c: number): boolean {
    const p = this.at[c]
    return p !== null && p !== undefined && !FAST.has(p.kind)
  }
  private swapped<T>(a: number, b: number, look: () => T): T {
    const [x, y] = [this.at[a] ?? null, this.at[b] ?? null]
    this.at[a] = y
    this.at[b] = x
    const seen = look()
    this.at[a] = x
    this.at[b] = y
    return seen
  }
  /** Whether two could change places at all, match or none. */
  canTouch(a: number, b: number): boolean {
    return beside(a, b) && this.loose(a) && this.loose(b)
  }
  allows(a: number, b: number): boolean {
    if (!this.canTouch(a, b)) return false
    const [x, y] = [this.at[a] as Piece, this.at[b] as Piece]
    if (x.kind < 0 || y.kind < 0) return false
    if (x.power > 0 && y.power > 0) return true
    if (x.kind === y.kind) return false
    return this.swapped(a, b, () => [a, b].some((c) => (this.at[c] as Piece).kind < KITE && this.wouldMatch(c, (this.at[c] as Piece).kind)))
  }
  moves(): Swap[] {
    return PAIRS.filter(([a, b]) => this.allows(a, b))
  }

  /**
   * What anyone looking can see a swap do, before anything falls. `calm`: as a
   * child sees it who has not thought of the wind.
   */
  foresee(a: number, b: number, wind: Wind = this.wind): Foreseen {
    return this.swapped(a, b, () => {
      const groups = this.groups()
      const cells = groups.flatMap((g) => g.cells)
      const both = (this.at[a] as Piece).power > 0 && (this.at[b] as Piece).power > 0
      const { hit, fired } = this.fire(this.blown(both ? [a, b, ...cells] : cells, wind))
      const { basket } = this.level
      let goals = 0
      let rare = 0
      const near = new Set<number>()
      for (const c of hit) {
        if ((this.mist[c] ?? 0) > 0) {
          goals += 1
          if (around(c).filter((n) => this.floor[n]).length < 4) rare += 1
        }
        if (this.at[c]?.kind === CLOCK && wind !== 0) goals += 2
        for (const n of [c, ...around(c)]) if (this.at[n]?.kind === SLEEPER) near.add(n)
        const back = this.level.floats ? COLS : -COLS
        for (let k = c + back; k >= 0 && k < CELLS && this.floor[k]; k += back) if (this.at[k]?.kind === KITE) goals += 1.5
      }
      for (const g of groups) {
        if (basket && this.basket > 0 && g.kind === basket.kind) goals += g.cells.length
        for (const n of new Set(g.cells.flatMap(around))) if (this.at[n]?.kind === BELL && this.at[n]?.power === g.kind) goals += 2
      }
      // A kite moved down by the swap itself.
      if (rowAt(a) !== rowAt(b) && this.at[this.level.floats ? Math.min(a, b) : Math.max(a, b)]?.kind === KITE) goals += 1.5
      const cleared = [...hit].filter((c) => (this.at[c]?.kind ?? KITE) < KITE).length
      return { goals: goals + near.size * 2, rare, cleared, power: groups.filter((g) => g.cells.length > 3).length, hit: [...hit], fired: fired.length }
    })
  }

  /**
   * A swap to show a child who has waited long: the plainest there is. It
   * makes a match and no more is promised, so waiting is never the best play.
   */
  hint(): Swap {
    const worth = (s: Swap) => {
      const { goals, cleared, power } = this.foresee(...s)
      return power * 100 + cleared * 10 + goals
    }
    return this.moves().sort((p, q) => worth(p) - worth(q))[0] as Swap
  }

  /** For the hand that teaches: the plainest match that does what the garden asks. */
  lesson(): Swap {
    const seen = this.moves().map((s) => ({ s, ...this.foresee(...s) })).filter((x) => x.goals > 0)
    return seen.sort((p, q) => p.power - q.power || p.cleared - q.cleared || q.goals - p.goals)[0]?.s ?? this.hint()
  }

  /** The board a swap would leave, as far as anyone looking can tell: what comes in has no kind yet. */
  imagine(a: number, b: number): Board {
    const next = Object.assign(Object.create(Board.prototype) as object, this, { at: [...this.at], mist: [...this.mist], thought: true }) as unknown as Board
    next.play(a, b)
    return next
  }
  /** All that is still asked for, every layer and step of it counted. */
  get asked(): number {
    let sum = this.basket
    for (const m of this.mist) sum += m
    for (const [c, p] of this.at.entries()) {
      if (!p) continue
      if (p.kind === SLEEPER) sum += 2 * p.power
      else if (p.kind === BELL || p.kind === CLOCK) sum += 2
      else if (p.kind === KITE) {
        const by = this.level.floats ? -COLS : COLS
        sum += 1.5
        for (let k = c + by; k >= 0 && k < CELLS && this.floor[k]; k += by) sum += 1.5
      }
    }
    return sum
  }

  /** The powers a swap itself sets off: those it matches, or two that change places. Not what a gust or another power sweeps up. */
  setsOff(a: number, b: number): Piece[] {
    return this.swapped(a, b, () => {
      const [x, y] = [this.at[a] as Piece, this.at[b] as Piece]
      const cells = new Set([...(x.power > 0 && y.power > 0 ? [a, b] : []), ...this.groups().flatMap((g) => g.cells)])
      return [...cells].flatMap((c) => {
        const p = this.at[c]
        return p && p.kind < KITE && p.power > 0 ? [p] : []
      })
    })
  }
  /** A swap that sets off one of these kinds of power, for the hand that shows what they do; `null`: none does now. */
  usesPower(kinds: ReadonlySet<number>): Swap | null {
    return this.moves().find((s) => this.setsOff(...s).some((p) => kinds.has(p.power))) ?? null
  }
  /** How much of all it asked for is done, 0 to 1. */
  get done(): number {
    return this.all === 0 ? 1 : Math.max(0, 1 - this.asked / this.all)
  }

  // ─── A swap, and what comes of it ──────────────────────────────────────────

  /** A gust takes the whole row of every jelly the swap matched: a match that stands takes three rows, one that lies takes one. From above it takes columns, and a crosswind both. */
  private blown(cells: readonly number[], wind: Wind): number[] {
    if (wind === 0 || cells.length === 0) return [...cells]
    const { takes } = this.level
    const rows = new Set(takes === "column" ? [] : cells.map(rowAt))
    const cols = new Set(takes === "row" ? [] : cells.map(colAt))
    return [...cells, ...this.floor.flatMap((f, c) => (f && (rows.has(rowAt(c)) || cols.has(colAt(c))) && !cells.includes(c) ? [c] : []))]
  }
  /** Everything those cells take with them, powers setting off powers. */
  private fire(cells: readonly number[]): { readonly hit: Set<number>; readonly fired: { cell: number; power: number }[] } {
    const hit = new Set<number>()
    const fired: { cell: number; power: number }[] = []
    const queue = [...cells]
    for (let c = queue.shift(); c !== undefined; c = queue.shift()) {
      if (hit.has(c)) continue
      hit.add(c)
      const p = this.at[c]
      if (!p || p.kind >= KITE || p.power === 0) continue
      fired.push({ cell: c, power: p.power })
      for (let k = 0; k < CELLS; k++) {
        const met = p.power === ALONG ? rowAt(k) === rowAt(c) : p.power === UPDOWN ? colAt(k) === colAt(c) : Math.abs(colAt(k) - colAt(c)) <= 1 && Math.abs(rowAt(k) - rowAt(c)) <= 1
        if (met && this.floor[k]) queue.push(k)
      }
    }
    return { hit, fired }
  }

  play(a: number, b: number): Played | null {
    if (this.over || !this.allows(a, b)) return null
    const { wind, up } = this
    const [x, y] = [this.at[a] as Piece, this.at[b] as Piece]
    this.at[a] = y
    this.at[b] = x
    this.used += 1
    const steps: Step[] = []
    let first: number[] = x.power > 0 && y.power > 0 ? [a, b] : []
    let chain = 0
    let lifted = false
    for (;;) {
      const groups = this.groups()
      const landed = this.at.flatMap((p, cell) => (p?.kind === KITE && this.lands(cell) ? [{ cell, piece: p }] : []))
      if (groups.length === 0 && landed.length === 0 && first.length === 0) break
      if (groups.length > 0 || first.length > 0) chain += 1
      const made = groups.flatMap((g): { cell: number; piece: Piece }[] => {
        if (g.cells.length < 4) return []
        const cell = g.cells.find((c) => steps.length === 0 && (c === a || c === b)) ?? (g.cells[g.cells.length >> 1] as number)
        return [{ cell, piece: { id: (this.at[cell] as Piece).id, kind: g.kind, power: g.cells.length > 4 ? WHIRL : g.flat ? ALONG : UPDOWN } }]
      })
      const { hit, fired } = this.fire(this.blown([...first, ...groups.flatMap((g) => g.cells)], steps.length === 0 ? wind : 0))
      first = []
      const cleared: { cell: number; piece: Piece }[] = []
      const mist: { cell: number; left: number }[] = []
      const near = new Set<number>()
      for (const c of [...hit].sort((p, q) => p - q)) {
        for (const n of [c, ...around(c)]) if (this.at[n]?.kind === SLEEPER) near.add(n)
        const p = this.at[c]
        if (!p || p.kind >= KITE) continue
        if ((this.mist[c] ?? 0) > 0) {
          this.mist[c] = (this.mist[c] as number) - 1
          mist.push({ cell: c, left: this.mist[c] as number })
        }
        this.freed += 1
        if (!made.some((m) => m.cell === c)) cleared.push({ cell: c, piece: p })
      }
      if (mist.length > 0) lifted = true
      // The basket takes what was matched as its own, not what a breeze swept up.
      for (const g of groups) if (g.kind === this.level.basket?.kind) this.basket = Math.max(0, this.basket - g.cells.length)
      const gone: { cell: number; id: number; kind: number }[] = []
      this.at.forEach((p, cell) => {
        if (p?.kind === CLOCK && wind !== 0 && steps.length === 0 && hit.has(cell)) gone.push({ cell, id: p.id, kind: CLOCK })
        if (p?.kind === BELL && groups.some((g) => g.kind === p.power && g.cells.some((c) => around(c).includes(cell)))) gone.push({ cell, id: p.id, kind: BELL })
      })
      for (const { cell } of gone) this.at[cell] = null
      for (const { cell } of cleared) this.at[cell] = null
      for (const m of made) this.at[m.cell] = m.piece
      const stirred = [...near].map((cell) => {
        const s = this.at[cell] as Piece
        const left = s.power - 1
        this.at[cell] = left > 0 ? { ...s, power: left } : null
        return { cell, left, id: s.id }
      })
      for (const { cell } of landed) this.at[cell] = null
      if (wind !== 0 && steps.length === 0) this.blew = Math.max(this.blew, cleared.length + made.length)
      this.whirls += made.filter((m) => m.piece.power === WHIRL).length
      steps.push({ chain, cleared, made, fired, mist, stirred, gone, landed, ...this.fall(this.side(wind), up) })
      if (steps.length >= LONGEST) break
    }
    this.best = Math.max(this.best, chain)
    const crept = !this.thought && this.level.creeps && !lifted && !this.won ? this.creep() : null
    const drifted = this.level.drifts && !this.won ? this.drift(this.side(wind)) : null
    const tuned = this.level.tunes && !this.won ? this.tune() : []
    return { wind, up, steps, crept, drifted, tuned, shuffled: !this.thought && !this.won && (this.groups().length > 0 || this.moves().length === 0) ? this.shuffle() : null }
  }

  /** Dusk spreads to a cell beside it, when a swap has lifted none. */
  private creep(): number | null {
    const next = this.mist.flatMap((m, c) => (m === 0 && this.floor[c] && this.loose(c) && around(c).some((n) => (this.mist[n] ?? 0) > 0) ? [c] : []))
    if (next.length === 0 || !this.mist.some((m) => m > 0)) return null
    const c = next[this.falls.int(next.length)] as number
    this.mist[c] = 1
    return c
  }

  /** A gust takes the mist along, a cell its way, wherever there is room for it. */
  private drift(way: Wind): readonly number[] | null {
    if (way === 0) return null
    let moved = false
    for (let y = 0; y < ROWS; y++) for (let i = 1; i < COLS; i++) {
      // From the side it blows to, so that each makes room for the next.
      const from = y * COLS + (way > 0 ? COLS - 1 - i : i)
      const to = from + way
      if ((this.mist[from] ?? 0) === 0 || this.mist[to] !== 0 || !this.floor[to] || FAST.has(this.at[to]?.kind ?? -1)) continue
      this.mist[to] = this.mist[from] as number
      this.mist[from] = 0
      moved = true
    }
    return moved ? [...this.mist] : null
  }
  /** After every swap each bell asks for the next kind in the garden's own order. */
  private tune(): { id: number; power: number }[] {
    const { cast } = this.level
    return this.at.flatMap((p, c) => {
      if (p?.kind !== BELL) return []
      const power = cast[(cast.indexOf(p.power) + 1) % cast.length] as number
      this.at[c] = { ...p, power }
      return [{ id: p.id, power }]
    })
  }

  /** The ways things fall, each from where they come to rest back to where they come in. */
  private lanes(wind: Wind, up: boolean): number[][] {
    const lanes: number[][] = []
    const lines =
      wind === 0
        ? Array.from({ length: COLS }, (_, x) => Array.from({ length: ROWS }, (__, i) => (up ? i : ROWS - 1 - i) * COLS + x))
        : this.level.parts
          ? Array.from({ length: ROWS }, (_, y) => [[0, 1, 2], [5, 4, 3]].map((half) => half.map((x) => y * COLS + x))).flat()
          : Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (__, i) => y * COLS + (wind > 0 ? COLS - 1 - i : i)))
    for (const line of lines) {
      let lane: number[] = []
      for (const c of line) {
        if (this.floor[c] && !FAST.has(this.at[c]?.kind ?? -1)) lane.push(c)
        else {
          lanes.push(lane)
          lane = []
        }
      }
      lanes.push(lane)
    }
    return lanes.filter((l) => l.length > 0)
  }
  private fall(wind: Wind, up: boolean): Pick<Step, "slides" | "fresh"> {
    const slides: { id: number; from: number; to: number }[] = []
    const fresh: { piece: Piece; to: number; from: number; back: number }[] = []
    for (const lane of this.lanes(wind, up)) {
      let rest = 0
      for (const from of lane) {
        const p = this.at[from]
        if (!p) continue
        const to = lane[rest] as number
        rest += 1
        if (to === from) continue
        this.at[from] = null
        this.at[to] = p
        slides.push({ id: p.id, from, to })
      }
      for (let back = 1; rest < lane.length; rest++, back++) {
        const piece = this.piece(this.thought ? -1 : this.level.cast[this.falls.int(this.level.cast.length)] as number)
        const to = lane[rest] as number
        this.at[to] = piece
        fresh.push({ piece, to, from: lane.at(-1) as number, back })
      }
    }
    return { slides, fresh }
  }

  /** Nobody can move: the same jellies change places until somebody can. If they never could, new ones come. */
  private shuffle(): (Piece | null)[] {
    const open = this.at.flatMap((p, c) => (p && p.kind < KITE ? [c] : []))
    const jellies = open.map((c) => this.at[c] as Piece)
    for (let tries = 0; tries < 300; tries++) {
      this.falls.shuffle(jellies)
      open.forEach((c, i) => {
        this.at[c] = jellies[i] as Piece
      })
      if (this.groups().length === 0 && this.moves().length > 0) return [...this.at]
    }
    this.deal(open, this.falls)
    return [...this.at]
  }

  /** The same board from what a save keeps: its seed and the swaps made. `null`: they are not swaps of this board. */
  static replay(level: Level, seed: number, extra: number, swaps: readonly number[]): Board | null {
    const board = new Board(level, seed, extra)
    for (const s of swaps) {
      const pair = PAIRS[s]
      if (!pair || !board.play(...pair)) return null
    }
    return board
  }
}
