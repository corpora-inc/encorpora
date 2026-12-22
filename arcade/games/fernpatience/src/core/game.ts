// One game of patience: its deal and the moves made. Undo is a replay, so it
// has no limit and is right by construction; a saved game is the same thing
// written down.

import { apply, canMove, deal, DIG, type State, type Step, clone, homeCount, isWon, readMoves, writeMoves } from "./rules.ts"
import { isVariantId, variant, type VariantId } from "./variants.ts"

/** Gentle and kind deals are proven winnable; a wild one is any shuffle at all. */
export type Mood = "gentle" | "kind" | "wild"
export const MOODS: readonly Mood[] = ["gentle", "kind", "wild"]

export type Deal = { readonly variant: VariantId; readonly mood: Mood; readonly seed: number; /** Today's deal: its date. */ readonly day?: string }

export type GameData = { v: VariantId; m: Mood; s: number; d?: string; p: string; u: number; /** Cards of it that were counted when it was left. */ c?: number }

/** A save holds this many moves at most; past it the oldest can no longer be undone. */
export const KEEP_MOVES = 3000

export class Game {
  readonly deal: Deal
  state: State
  readonly moves: number[] = []
  /** Moves before this one stay made: the hedgehog's digging is not undone. */
  floor = 0
  undos = 0
  /** Cards home that were counted when this game was left once before; -1: never left. */
  counted = -1
  /** The hedgehog dug in this game already. */
  dug = false

  constructor(d: Deal) {
    this.deal = d
    this.state = deal(variant(d.variant), d.seed)
  }

  get won(): boolean {
    return isWon(this.state)
  }

  get home(): number {
    return homeCount(this.state)
  }

  can(m: number): boolean {
    return this.moves.length < KEEP_MOVES && canMove(this.state, m)
  }

  play(m: number): Step | null {
    if (!this.can(m)) return null
    // A new state each time: whoever holds the old one (a search, the picture) keeps it whole.
    const next = clone(this.state)
    const step = apply(next, m)
    this.state = next
    this.moves.push(m)
    if (m === DIG) {
      this.dug = true
      this.floor = this.moves.length
    }
    return step
  }

  get canUndo(): boolean {
    return this.moves.length > this.floor && !this.won
  }

  undo(): boolean {
    return this.back(this.moves.length - 1)
  }

  /** Go back to how it was after `n` moves. */
  back(n: number): boolean {
    if (n < this.floor || n >= this.moves.length || this.won) return false
    this.undos++
    this.moves.length = n
    this.state = this.at(n)
    return true
  }

  /** The position after the first `n` moves. */
  at(n: number): State {
    const s = deal(variant(this.deal.variant), this.deal.seed)
    for (let i = 0; i < n; i++) apply(s, this.moves[i] as number)
    return s
  }

  toData(): GameData {
    const { variant: v, mood: m, seed: s, day } = this.deal
    return { v, m, s, ...(day ? { d: day } : {}), p: writeMoves(this.moves), u: this.undos, ...(this.counted >= 0 ? { c: this.counted } : {}) }
  }

  /** A game from a save, or null where the save is no game: every move is checked again. */
  static from(data: unknown): Game | null {
    if (typeof data !== "object" || data === null) return null
    const d = data as Record<string, unknown>
    const seed = d["s"]
    const mood = d["m"]
    if (!isVariantId(d["v"]) || typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || !MOODS.includes(mood as Mood)) return null
    if (typeof d["p"] !== "string" || d["p"].length > KEEP_MOVES * 3) return null
    const moves = readMoves(d["p"])
    if (!moves) return null
    const day = d["d"]
    const game = new Game({ variant: d["v"], mood: mood as Mood, seed, ...(typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? { day } : {}) })
    for (const m of moves) {
      if (!canMove(game.state, m)) return null
      apply(game.state, m)
      game.moves.push(m)
      if (m === DIG) {
        game.dug = true
        game.floor = game.moves.length
      }
    }
    if (game.won) return null
    game.undos = typeof d["u"] === "number" && d["u"] > 0 ? Math.floor(Math.min(1e6, d["u"])) : 0
    const c = d["c"]
    if (typeof c === "number" && c >= 0) game.counted = Math.min(52, Math.floor(c))
    return game
  }
}
