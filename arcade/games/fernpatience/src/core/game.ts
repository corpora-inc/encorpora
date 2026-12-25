// One game of patience: its deal and the moves made. Undo is a replay, so it
// has no limit and is right by construction; a saved game is the same thing
// written down.

import { apply, canMove, deal, DIG, type State, type Step, clone, homeCount, isWon, reach, readMoves, writeMoves } from "./rules.ts"
import { isVariantId, variant, type VariantId } from "./variants.ts"

/** Gentle and kind deals are proven winnable; a wild one is any shuffle at all. */
export type Mood = "gentle" | "kind" | "wild"
export const MOODS: readonly Mood[] = ["gentle", "kind", "wild"]

export type Deal = { readonly variant: VariantId; readonly mood: Mood; readonly seed: number; /** Today's deal: its date. */ readonly day?: string }

export type GameData = { v: VariantId; m: Mood; s: number; d?: string; p: string; u: number; /** Cards of it that were counted when it was left (its being here says it was). */ c?: number; /** The most of its cards ever home, all counted. */ h?: number; /** Which game this is, among all a child ever began. */ i?: number; /** Hints asked for. */ a?: number; /** Leaves gone from the lamp. */ w?: number; /** Moves left in a stretch with the paw. */ l?: number; /** New things done alone toward a leaf. */ g?: number; /** Whole moves it has shown by itself. */ t?: number; /** 1: nothing was left to do in it, once. */ k?: number }

/** A save holds this many moves at most; past it the oldest can no longer be undone. */
export const KEEP_MOVES = 3000

export class Game {
  readonly deal: Deal
  state: State
  readonly moves: number[] = []
  /** Moves before this one stay made: the hedgehog's digging is not undone. */
  floor = 0
  undos = 0
  /** The most cards ever home in it: each has been counted, and counts once. */
  counted = 0
  /** Left once before, and taken back: it was counted as played. */
  left = false
  /** Tells this game from every other, so one that is over never comes back from an older save. 0: not kept yet. */
  id = 0
  /** The hedgehog dug in this game already. */
  dug = false
  /** Hints asked for, and the leaves gone from the lamp: kept with the game, so leaving it brings back no more. */
  asked = 0
  shown = 0
  /** Whole moves the paw has shown by itself. */
  taught = 0
  /** Moves left in the stretch the paw is leading; what was done alone toward the next leaf (help.ts); and how far the deal has ever come. */
  led = 0
  grown = 0
  far: number
  /** Nothing was left to do in it, once. */
  jammed = false

  constructor(d: Deal) {
    this.deal = d
    this.state = deal(variant(d.variant), d.seed)
    this.far = reach(this.state)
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

  /** The same deal from its first card, for a child who begins it again: what was counted, asked and taken back in it still was. */
  again(): Game {
    const g = new Game(this.deal)
    Object.assign(g, { counted: this.counted, left: this.left, undos: this.undos + 1, asked: this.asked, shown: this.shown, taught: this.taught, grown: this.grown, far: this.far, jammed: this.jammed })
    return g
  }

  /** No more moves can be kept: only taking one back, or another deal. */
  get full(): boolean {
    return this.moves.length >= KEEP_MOVES && !this.won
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
    return { v, m, s, ...(day ? { d: day } : {}), p: writeMoves(this.moves), u: this.undos, ...(this.left ? { c: this.counted } : {}), ...(this.counted > 0 ? { h: this.counted } : {}), ...(this.id > 0 ? { i: this.id } : {}), ...(this.asked > 0 ? { a: this.asked } : {}), ...(this.shown > 0 ? { w: this.shown } : {}), ...(this.led > 0 ? { l: this.led } : {}), ...(this.grown > 0 ? { g: this.grown } : {}), ...(this.taught > 0 ? { t: this.taught } : {}), ...(this.jammed ? { k: 1 } : {}) }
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
    const cards = (n: unknown) => (typeof n === "number" && n >= 0 ? Math.min(52, Math.floor(n)) : 0)
    game.left = typeof d["c"] === "number" && d["c"] >= 0
    game.counted = Math.max(cards(d["c"]), cards(d["h"]))
    const few = (n: unknown) => (typeof n === "number" && n > 0 ? Math.min(9999, Math.floor(n)) : 0)
    game.asked = few(d["a"])
    game.shown = few(d["w"])
    game.taught = few(d["t"])
    game.led = few(d["l"])
    // An older save counted new things, one of the two it took: half a leaf.
    game.grown = few(d["g"]) === 1 ? 15 : few(d["g"])
    game.far = reach(game.state)
    game.jammed = d["k"] === 1
    if (typeof d["i"] === "number" && Number.isInteger(d["i"]) && d["i"] > 0) game.id = d["i"]
    return game
  }
}
