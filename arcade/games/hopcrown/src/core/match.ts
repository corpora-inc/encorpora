// One game: the board, whose move it is, what has happened, and how it ends.
// Kept as the list of moves, so a save is short, a take-back is a replay, and
// a damaged save is refused by the rules themselves.

import { type Board, boardText, countOf, crowns, crownsOf, landing, type Move, movesFor, play, pondOf, readBoard, type Rules, type Side, startBoard } from "./rules.ts"
import { keyOf } from "./search.ts"

export type Why =
  /** The loser has no frogs. */
  | "cleared"
  /** The loser has frogs and no move. */
  | "stuck"
  /** Crown Dash: the first crown. */
  | "crown"
  /** The same position three times. */
  | "repeat"
  /** Forty moves each with no hop and no frog moved but crowned ones. */
  | "quiet"
  /** Both agreed. */
  | "hands"

export type Over = { readonly winner: Side | 0; readonly why: Why }

/** A game as saved: the start (when not the usual one), who began, and every move as pads. */
export type MatchData = { b?: string; f: Side; m: number[][]; h: number; t: number; e?: 1; i?: number; r?: number }

/** Moves of either side with nothing gained before the game is drawn: forty each. */
export const QUIET_DRAW = 80
/** From here both may shake hands on a draw. */
export const QUIET_HANDS = 20
/** From here the draw to come is said. */
export const QUIET_SAID = 56

export class Match {
  readonly rules: Rules
  readonly start: Board
  readonly first: Side
  board: Board
  turn: Side
  over: Over | null = null
  readonly log: Move[] = []
  /** This game and no other, on any device; 0 when it was begun before games had numbers. */
  id = 0
  /** Every position so far with its turn, the start first. */
  readonly keys: string[] = []
  quiet = 0
  hints = 0
  /** Moves of the child's own since the last hint; as good as any number before the first. */
  sinceHint = 99
  takebacks = 0
  // What the child did, for flowers and feats.
  bestHop = 0
  crowned = 0
  /** Frogs and toads crowned, by either side. */
  crownsMade = 0
  /** Crowned at the end of a hop. */
  hopCrown = false
  /** The longest hop by a crowned frog. */
  crownHop = 0
  /** The furthest behind, in frogs. */
  behind = 0
  private readonly custom: boolean

  constructor(rules: Rules, first: Side = 1, start?: Board) {
    this.rules = rules
    this.first = first
    this.custom = start !== undefined
    this.start = start ? start.slice() : startBoard(rules)
    this.board = this.start.slice()
    this.turn = first
    this.keys.push(keyOf(boardText(this.board), this.turn))
    this.judge()
  }

  moves(): Move[] {
    return this.over ? [] : movesFor(this.rules, this.board, this.turn)
  }

  frogs(side: Side): number {
    return countOf(this.board, side)
  }

  /** Frogs of this side hopped so far. */
  hopped(side: Side): number {
    return countOf(this.start, side) - countOf(this.board, side)
  }

  play(m: Move): void {
    if (this.over) return
    const kind = Math.abs(this.board[m.from] as number)
    const crowned = crowns(this.rules, this.board, m)
    this.quiet = m.caps.length > 0 || kind === 1 ? 0 : this.quiet + 1
    this.board = play(this.rules, this.board, m)
    if (crowned) this.crownsMade += 1
    if (this.turn === 1) {
      this.sinceHint = Math.min(99, this.sinceHint + 1)
      this.bestHop = Math.max(this.bestHop, m.caps.length)
      if (kind === 2) this.crownHop = Math.max(this.crownHop, m.caps.length)
      if (crowned) {
        this.crowned += 1
        if (m.caps.length > 0) this.hopCrown = true
      }
    }
    this.behind = Math.max(this.behind, this.frogs(-1) - this.frogs(1))
    this.log.push(m)
    if (crowned && this.rules.goal === "crown") {
      this.over = { winner: this.turn, why: "crown" }
      return
    }
    this.turn = this.turn === 1 ? -1 : 1
    this.keys.push(keyOf(boardText(this.board), this.turn))
    this.judge()
  }

  private judge(): void {
    if (movesFor(this.rules, this.board, this.turn).length === 0) {
      const other: Side = this.turn === 1 ? -1 : 1
      const winner = this.rules.goal === "lose" ? this.turn : other
      this.over = { winner, why: countOf(this.board, this.turn) === 0 ? "cleared" : "stuck" }
      return
    }
    if (this.seenBefore >= 3) this.over = { winner: 0, why: "repeat" }
    else if (this.quiet >= QUIET_DRAW) this.over = { winner: 0, why: "quiet" }
  }

  /** How many times this very position has been on the pond, now included: at the third it is a draw. */
  get seenBefore(): number {
    const now = this.keys[this.keys.length - 1]
    return this.keys.filter((k) => k === now).length
  }

  /** Whether the two may call it even: a while with nothing gained. */
  get canShake(): boolean {
    return this.over === null && this.quiet >= QUIET_HANDS
  }

  shake(): void {
    if (this.canShake) this.over = { winner: 0, why: "hands" }
  }

  /** Whether there is a move of the child's to take back. */
  get canTakeBack(): boolean {
    return this.log.some((_, i) => this.sideAt(i) === 1)
  }

  private sideAt(i: number): Side {
    return i % 2 === 0 ? this.first : this.first === 1 ? -1 : 1
  }

  /** Back to before the child's last move. */
  takeBack(): boolean {
    let keep = this.log.length - 1
    while (keep >= 0 && this.sideAt(keep) !== 1) keep -= 1
    if (keep < 0) return false
    this.rewind(keep)
    this.takebacks += 1
    return true
  }

  private rewind(keep: number): void {
    const log = this.log.slice(0, keep)
    const since = this.sinceHint
    this.board = this.start.slice()
    this.turn = this.first
    this.over = null
    this.quiet = this.bestHop = this.crowned = this.crownHop = this.behind = this.crownsMade = 0
    this.hopCrown = false
    this.log.length = 0
    this.keys.length = 0
    this.keys.push(keyOf(boardText(this.board), this.turn))
    for (const m of log) this.play(m)
    // Taking back does not hurry the lamp.
    this.sinceHint = since
  }

  /** What a side has on the pond, a crown for half a frog more. */
  strength(side: Side): number {
    return this.frogs(side) + this.crowns(side) / 2
  }

  /** How much more the rival has than the child, of the frogs a side began with; null where frogs left are not what counts. */
  get lostBy(): number | null {
    if (this.rules.goal !== "last") return null
    const began = this.start.reduce((n: number, v) => n + (v > 0 ? 1 : 0), 0)
    return (this.strength(-1) - this.strength(1)) / Math.max(1, began)
  }

  crowns(side: Side): number {
    return crownsOf(this.board, side)
  }

  toData(): MatchData {
    const d: MatchData = { f: this.first, m: this.log.map((m) => [m.from, ...m.path]), h: this.hints, t: this.takebacks }
    if (this.custom) d.b = boardText(this.start)
    if (!this.rules.must) d.e = 1
    if (this.id) d.i = this.id
    if (this.hints > 0) d.r = this.sinceHint
    return d
  }

  /** A saved game, played again move by move; `null` if any move is not one the rules allow. */
  static from(rules: Rules, data: unknown): Match | null {
    if (typeof data !== "object" || data === null) return null
    const d = data as Partial<Record<keyof MatchData, unknown>>
    if (!Array.isArray(d.m) || d.m.length > 600) return null
    let start: Board | undefined
    if (d.b !== undefined) {
      const read = typeof d.b === "string" ? readBoard(d.b, pondOf(rules).count) : null
      if (!read) return null
      start = read
    }
    const match = new Match(rules, d.f === -1 ? -1 : 1, start)
    for (const pads of d.m as unknown[]) {
      if (!Array.isArray(pads) || match.over) return null
      const m = match.moves().find((x) => x.path.length === pads.length - 1 && x.from === pads[0] && x.path.every((p, i) => p === pads[i + 1]))
      if (!m) return null
      match.play(m)
    }
    const n = (v: unknown) => (typeof v === "number" && v >= 0 && v < 1e6 ? Math.floor(v) : 0)
    match.hints = n(d.h)
    match.takebacks = n(d.t)
    match.sinceHint = d.r === undefined ? 99 : Math.min(99, n(d.r))
    if (typeof d.i === "number" && Number.isSafeInteger(d.i) && d.i > 0) match.id = d.i
    return match
  }
}

export { landing }
