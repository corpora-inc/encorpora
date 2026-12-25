// One game against one animal, and one puzzle: whose turn it is, the animal's
// thinking a slice at a time, undo, hints and the second chance. No picture
// and no sound here; app.ts listens and shows. Time comes only from `tick`,
// which the game loop calls, so everything stops while the host has paused.

import { ANIMALS, type Animal, type AnimalId, DROWSY, Thinker } from "../core/animals.ts"
import { DROP, kindOf, moveOf, other, Position, type Side } from "../core/board.ts"
import { Hints, type HintsData } from "../../../../parts/search/index.ts"
import { isRight, type Puzzle, puzzlePosition, savingKeys, stubborn, wins } from "../core/puzzles.ts"
import { PROVEN, Search } from "../core/search.ts"
import { type Boards, rulesFor, type TwistId } from "../core/twists.ts"
import type { Resume } from "../save.ts"
import { CLOSE, HINTS, plain, rowOf, type Shown, shown } from "./hints.ts"
import type { Moment } from "./words.ts"

export type MatchStart = {
  readonly mode: "game" | "run"
  readonly who: AnimalId
  readonly twist: TwistId
  readonly seed: number
  readonly side: Side
  readonly ease?: number
  readonly moves?: readonly number[]
  readonly helped?: boolean
  readonly revived?: boolean
  readonly taken?: boolean
  readonly kind?: boolean
  readonly boards?: Boards
  readonly hints?: HintsData
  /** For the blossom that takes no help: no ladybirds, no hint, no undo, and nothing taken back. */
  readonly bare?: boolean
}

/** How long each animal seems to think, at least: seconds, and how much that varies. */
const PACE: Readonly<Record<AnimalId, readonly [number, number]>> = {
  nodkin: [0.75, 0.45],
  pipwick: [0.4, 0.2],
  mumble: [0.65, 0.3],
  bristlenub: [0.6, 0.25],
  thumpkin: [0.32, 0.12],
  hazelnip: [0.5, 0.3],
  brockle: [0.85, 0.35],
  russetail: [0.6, 0.35],
  hoolow: [0.7, 0.3],
}
/** The longest any of them thinks, in seconds of play, however slow the machine. */
const PATIENCE = 3.2
/** How far a hint looks, and the longest it takes. */
export const HINT_NODES = 160_000
const HINT_DEPTH = 40
const HINT_PATIENCE = 2

export class Match {
  readonly start: MatchStart
  readonly animal: Animal
  pos: Position
  readonly side: Side
  helped: boolean
  revived: boolean
  /** The drop that lost was taken back: once a game. */
  taken: boolean
  /** Just taken back: a row the child can stop or finish now is shown, free, and the next answer is the gentlest the animal has. */
  private kind = false
  private thinker: Thinker | null = null
  private thought = 0
  private hinting: Search | null = null
  private hintTime = 0
  private hint: Shown | null = null
  /** How many hints are left, and when the next may come. */
  readonly hints: Hints
  private least = 0
  /** Seconds the child has had this turn. */
  waited = 0

  constructor(start: MatchStart) {
    this.start = start
    this.animal = ANIMALS.find((a) => a.id === start.who) as Animal
    const rules = rulesFor(start.twist, start.seed, start.boards)
    this.pos = Position.replay(rules, start.moves ?? []) ?? new Position(rules)
    this.side = start.side
    this.helped = start.helped ?? false
    this.revived = start.revived ?? false
    this.taken = start.taken ?? false
    this.hints = new Hints(HINTS, start.hints ?? null)
    // Left between a drop taken back and the answer to it: both kindnesses are still to come.
    this.kind = start.kind ?? false
    if (this.kind && this.mine) this.hint = plain(this.pos, this.side)
  }

  get over(): boolean {
    return this.pos.result !== -1
  }
  get mine(): boolean {
    return !this.over && this.pos.turn === this.side
  }
  get theirs(): boolean {
    return !this.over && this.pos.turn !== this.side
  }

  /** How sleepy the animal is for its next answer. */
  get sleepy(): number {
    return this.kind ? DROWSY : (this.start.ease ?? 0)
  }
  /** The animal has answered. */
  private answered(): void {
    this.kind = false
  }

  /** The column the animal is weighing. */
  get looking(): number {
    return this.thinker?.looking ?? Math.floor(this.pos.w / 2)
  }

  /** The child's move. False if it cannot be. */
  play(move: number): boolean {
    if (!this.mine || !this.pos.play(move)) return false
    this.waited = 0
    this.thinker = null
    this.hinting = null
    this.hint = null
    this.hints.moved()
    return true
  }

  /**
   * Time passes. On the animal's turn it thinks for up to `budget`
   * milliseconds; when its mind is made up, its move is played and returned.
   */
  tick(dt: number, budget: number, clock: () => number = () => performance.now()): number | null {
    if (this.mine) this.waited += dt
    if (this.hinting && !this.hinting.done) {
      this.hintTime += dt
      const until = clock() + budget
      while (!this.hinting.step(600) && clock() < until) {
        // Carrying on.
      }
    }
    if (!this.theirs) return null
    if (!this.thinker) {
      this.thinker = new Thinker(this.pos, this.animal, this.start.seed, this.sleepy)
      const [base, more] = PACE[this.start.who]
      // The same pause each time would feel like a machine; one from the position is as good as chance.
      this.least = base + more * (((this.pos.hashA >>> 0) % 100) / 100)
      this.thought = 0
    }
    this.thought += dt
    if (!this.thinker.done) {
      const until = clock() + budget
      do {
        if (this.thinker.step(600)) break
      } while (clock() < until)
      if (!this.thinker.done && this.thought > PATIENCE) this.thinker.decide()
    }
    if (!this.thinker.done || this.thought < this.least) return null
    const { move } = this.thinker
    this.thinker = null
    if (!this.pos.play(move)) throw new Error("plumrow: an animal made a move that is not allowed")
    this.answered()
    this.waited = 0
    return move
  }

  /** Whether this game has help in it at all: the harvest run and a game for the last blossom have none. */
  get helpful(): boolean {
    return this.start.mode === "game" && !this.start.bare
  }

  canUndo(): boolean {
    return !this.over && this.helpful && this.pos.moves.some((_, i) => i % 2 === this.side)
  }

  /** Back to the child's last turn. How many moves came out. */
  undo(): number {
    if (!this.canUndo()) return 0
    const count = this.pos.turn === this.side ? 2 : 1
    this.back(count)
    this.helped = true
    return count
  }

  /** Lost just now, where undo is allowed at all: the last turn may come back once. */
  canTakeBack(): boolean {
    return this.helpful && !this.taken && this.pos.result === other(this.side)
  }

  /** Whether taking it back is worth a child's while: the turn it returns to is not lost already, whatever is dropped. */
  backHelps(): boolean {
    if (!this.canTakeBack()) return false
    const p = this.pos.before(this.lastTurn())
    const best = new Search(p, { depth: 8, nodes: 6_000 }).finish().scores[0]
    return best !== undefined && best.score > -PROVEN
  }

  /** Their row, or (pulling) a row of theirs the child's own move finished. */
  private lastTurn(): number {
    return (this.pos.moves.length - 1) % 2 === this.side ? 1 : 2
  }

  /** The drop that lost comes back out, and the child is to move. How many moves came out. */
  takeBack(): number {
    if (!this.canTakeBack()) return 0
    const count = this.lastTurn()
    this.back(count)
    this.taken = true
    this.helped = true
    this.kind = true
    // A row to stop, or one to finish: seen at once.
    this.hint = plain(this.pos, this.side)
    return count
  }

  private back(count: number): void {
    this.pos = this.pos.before(count)
    this.thinker = null
    this.hinting = null
    this.hint = null
    this.waited = 0
  }

  /** Whether a hint may be asked for now. */
  get canHint(): boolean {
    return this.helpful && this.mine && this.hinting === null && this.hints.ready
  }

  /**
   * Spend a hint. What anybody could see is shown at once; for the rest it
   * looks ahead: `tick` thinks, `hinted` tells. False if there is none to have.
   */
  askHint(): boolean {
    if (!this.canHint || !this.hints.ask()) return false
    this.helped = true
    this.hint = plain(this.pos, this.side)
    if (this.hint) return true
    this.hinting = new Search(this.pos, { depth: HINT_DEPTH, nodes: HINT_NODES, margin: CLOSE, farsight: true })
    this.hintTime = 0
    return true
  }

  /** The hint, once, when it has been found. */
  hinted(): Shown | null {
    const s = this.hinting
    if (s && (s.done || (this.hintTime > HINT_PATIENCE && s.reached > 0))) {
      this.hinting = null
      this.hint = shown(this.pos, this.side, s.scores, this.start.seed + this.pos.moves.length)
    }
    const { hint } = this
    this.hint = null
    return hint
  }

  /**
   * A second chance after a lost game: back to the latest of the child's turns
   * from which it is not already lost, at least two and at most six of them.
   * How many moves came out.
   */
  secondChance(): number {
    const total = this.pos.moves.length
    let back = 0
    for (let turns = 1; turns <= 6; turns++) {
      const count = turns * 2
      if (count > total) break
      const p = this.pos.before(count)
      if (p.turn !== this.side) break
      back = count
      if (turns < 2) continue
      const best = new Search(p, { depth: 8, nodes: 6_000 }).finish().scores[0]
      if (best && best.score > -PROVEN) break
    }
    this.back(back)
    this.revived = true
    this.helped = true
    return back
  }

  resume(): Resume | null {
    if (this.over || this.pos.moves.length === 0) return null
    const { mode, who, twist, seed, ease = 0, boards = 2 } = this.start
    return { mode, who, twist, seed, side: this.side, moves: [...this.pos.moves], helped: this.helped, revived: this.revived, ...(this.taken ? { taken: true } : {}), ...(this.kind ? { kind: true } : {}), ...(ease > 0 ? { ease } : {}), ...(this.hints.used > 0 ? { hints: this.hints.data() } : {}), ...(this.start.bare ? { bare: true } : {}), ...(twist === "wide" || twist === "mix" ? { boards } : {}) }
  }

  /** The animal's answer at once, with no pause: for the tools. */
  answer(): number {
    const move = new Thinker(this.pos, this.animal, this.start.seed, this.sleepy).finish()
    this.pos.play(move)
    this.answered()
    return move
  }

  /** What there is to remark on, after a move by `mover`. */
  remark(mover: Side, move: number, before: { readonly mine: number; readonly foes: number }): Moment | null {
    if (this.over) return null
    const mine = this.pos.winsNow(this.side).length
    const foes = this.pos.winsNow(other(this.side)).length
    if (kindOf(move) === 1) return "pull"
    if (kindOf(move) === 2) return "dew"
    if (mover === this.side) {
      if (mine >= 2) return "two"
      if (before.foes > foes) return "blocked"
      if (mine > before.mine) return "ready"
      return null
    }
    if (before.mine > mine) return "stopped"
    if (foes > before.foes) return "near"
    return null
  }

  threats(): { mine: number; foes: number } {
    return { mine: this.pos.winsNow(this.side).length, foes: this.pos.winsNow(other(this.side)).length }
  }
}

// ─── A puzzle ────────────────────────────────────────────────────────────────

export type PuzzleStep = "right" | "solved" | "wrong"

/** Seconds before the other side answers, and before a drop that does not do it comes back out. */
const REPLY = 0.7
const RETURN = 0.75

export class PuzzleMatch {
  readonly puzzle: Puzzle
  pos: Position
  readonly side: Side
  /** The child's moves still allowed. */
  left: number
  tries = 1
  solved = false
  private pending: "reply" | "return" | null = null
  private clock = 0
  waited = 0
  /** Drops that came back out since the last right one. */
  private missed = 0
  /** A drop was pointed at: finding it is not all the child's own. */
  shown = false

  constructor(puzzle: Puzzle) {
    this.puzzle = puzzle
    this.pos = puzzlePosition(puzzle)
    this.side = this.pos.turn
    this.left = puzzle.kind === "save" ? 1 : puzzle.n
  }

  get mine(): boolean {
    return !this.solved && this.pending === null
  }

  play(move: number): PuzzleStep | null {
    if (!this.mine || kindOf(move) !== DROP || !this.pos.isLegal(move)) return null
    const right = isRight(this.pos, this.puzzle, move, this.left)
    this.pos.play(move)
    this.waited = 0
    if (!right) {
      this.missed += 1
      this.pending = "return"
      this.clock = RETURN
      return "wrong"
    }
    this.left -= 1
    this.missed = 0
    if (this.puzzle.kind === "save" || this.pos.result === this.side) {
      this.solved = true
      return "solved"
    }
    this.pending = "reply"
    this.clock = REPLY
    return "right"
  }

  /** Time passes: the answer to a right move, or a wrong one coming back out. */
  tick(dt: number): { reply: number } | "returned" | null {
    if (this.mine) this.waited += dt
    if (this.pending === null) return null
    this.clock -= dt
    if (this.clock > 0) return null
    if (this.pending === "reply") {
      this.pending = null
      const reply = moveOf(stubborn(this.pos, this.left), DROP)
      this.pos.play(reply)
      return { reply }
    }
    this.pending = null
    this.pos = this.pos.before(1)
    this.tries += 1
    return "returned"
  }

  /** From the first position again. */
  again(): number {
    const start = puzzlePosition(this.puzzle)
    const out = this.pos.moves.length - start.moves.length
    this.pos = start
    this.left = this.puzzle.kind === "save" ? 1 : this.puzzle.n
    this.pending = null
    return out
  }

  /** The fruit to think about; and after two drops that came back out, the drop. */
  hint(): Shown {
    const key = this.key()
    if (this.missed < 2) {
      const mine = this.puzzle.kind === "win"
      const side = mine ? this.side : other(this.side)
      for (const cells of [rowOf(this.pos, side, 2, this.pos.landing(key)), rowOf(this.pos, side, 2)]) if (cells.length > 0) return { kind: "look", cells, mine }
    }
    this.shown = true
    return { kind: "move", move: moveOf(key, DROP) }
  }

  /** A right move here: for the game playing itself, and the tests. */
  key(): number {
    // The first move is known: no need to prove it again.
    if (this.left === this.puzzle.n) return this.puzzle.key
    if (this.puzzle.kind === "save") return savingKeys(this.pos, this.puzzle.n)[0] ?? this.puzzle.key
    return this.pos.shape.order.find((c) => wins(this.pos, c, this.left)) ?? this.puzzle.key
  }
}
