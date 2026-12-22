// A memory, and how it plays. The friends across the hill and the simulated
// children in the tests are the same thing with different numbers: what each
// notices, how fast it fades, how often it points at the door next door, and
// whether it knows when to keep a new door to itself.

import type { Game } from "./game.ts"
import { Rng } from "../../../../parts/rng/index.ts"

export type Traits = {
  /** The chance that a door opened is noticed at all. */
  readonly notice: number
  /** The chance, each time another door opens, that something noticed is lost. */
  readonly fade: number
  /** The chance of pointing at a door beside the one remembered. */
  readonly muddle: number
  /** At most this many doors held in mind, the oldest lost first. */
  readonly hold: number
  /** Plays the odds: opens a known door on purpose when a new one would only help the other side. */
  readonly wise: boolean
}

export type MindData = { known: number[]; rng: number }

export class Mind {
  readonly traits: Traits
  /** Cards remembered, oldest first. */
  private known: number[] = []
  private readonly rng: Rng

  constructor(traits: Traits, seed: number) {
    this.traits = traits
    this.rng = new Rng(seed)
  }

  /** A door opened, by anyone: it may be noticed, and other things may fade. */
  saw(card: number): void {
    this.known = this.known.filter((c) => c === card || this.rng.next() >= this.traits.fade)
    if (this.known.includes(card)) return
    if (this.rng.next() < this.traits.notice) this.known.push(card)
    while (this.known.length > this.traits.hold) this.known.shift()
  }

  /** Doors moved: harder to hold on to. */
  stirred(cards: readonly number[]): void {
    const lost = Math.min(0.9, this.traits.fade * 4)
    this.known = this.known.filter((c) => !cards.includes(c) || this.rng.next() >= lost)
  }

  remembers(card: number): boolean {
    return this.known.includes(card)
  }

  /** The door to open now. */
  pick(game: Game): number {
    const closed = game.closed()
    this.known = this.known.filter((c) => game.done[c] === 0)
    const known = this.known.filter((c) => closed.includes(c))
    const fresh = closed.filter((c) => !known.includes(c))
    const mate = game.mateOf
    if (game.open.length === 0) {
      // A whole group in mind: take it.
      for (const c of known) if (known.filter((k) => mate[k] === mate[c]).length === game.setup.group) return c
      if (this.traits.wise && game.setup.group === 2 && best(game.left, known.length) === 0 && known.length >= 2) return this.rng.pick(known)
      if (game.setup.group === 3) {
        // Two of three in mind: begin there only if the third may turn up.
        const two = known.find((c) => known.filter((k) => mate[k] === mate[c]).length === 2)
        if (two !== undefined && fresh.length > 0 && this.rng.next() < 0.5) return two
      }
      return this.rng.pick(fresh.length > 0 ? fresh : closed)
    }
    const want = mate[game.open[0] as number]
    const there = known.find((c) => mate[c] === want)
    if (there !== undefined) return this.muddled(game, there, closed)
    if (this.traits.wise && game.setup.group === 2 && known.length > 0 && best(game.left, known.length + 1, true) === 1) return this.rng.pick(known)
    return this.rng.pick(fresh.length > 0 ? fresh : closed)
  }

  private muddled(game: Game, card: number, closed: readonly number[]): number {
    if (this.rng.next() >= this.traits.muddle) return card
    const cell = game.at[card] as number
    const near = closed.filter((c) => c !== card && Math.abs((game.at[c] as number) - cell) === 1)
    return near.length > 0 ? this.rng.pick(near) : card
  }

  toData(): MindData {
    return { known: [...this.known], rng: this.rng.state }
  }
  restore(data: unknown, cards: number): void {
    if (typeof data !== "object" || data === null) return
    const d = data as Record<string, unknown>
    if (Array.isArray(d["known"])) this.known = [...new Set(d["known"].filter((c): c is number => Number.isInteger(c) && c >= 0 && c < cards))].slice(0, this.traits.hold)
    if (typeof d["rng"] === "number" && Number.isFinite(d["rng"])) this.rng.state = d["rng"] >>> 0
  }
}

// ─── The odds ────────────────────────────────────────────────────────────────
//
// Between two perfect memories only the count matters: n pairs left, k of
// them with one door known. A turn can open two known doors (0), one new and
// one known (1), or two new (2). `value` is how many more pairs the one to
// move will win by; `best` is the move that gets it.

const values = new Map<number, { v: number; m: 0 | 1 | 2 }>()

function solve(n: number, k: number): { v: number; m: 0 | 1 | 2 } {
  if (n <= 0) return { v: 0, m: 2 }
  const key = n * 100 + k
  const kept = values.get(key)
  if (kept) return kept
  const u = 2 * n - k
  const p = k / u
  const take = p > 0 ? 1 + solve(n - 1, k - 1).v : 0
  // Two new doors.
  let two = p * take
  if (p < 1) {
    const mate = 1 / (u - 1)
    const theirs = k / (u - 1)
    const neither = 1 - mate - theirs
    two += (1 - p) * (mate * (1 + solve(n - 1, k).v) - theirs * (1 + solve(n - 1, k).v) - (neither > 1e-9 ? neither * solve(n, k + 2).v : 0))
  }
  let out: { v: number; m: 0 | 1 | 2 } = { v: two, m: 2 }
  if (k >= 1) {
    const one = p * take + (p < 1 ? (1 - p) * -solve(n, k + 1).v : 0)
    if (one > out.v) out = { v: one, m: 1 }
  }
  // Two known doors changes nothing: worth it only when every other move loses.
  if (k >= 2 && out.v < 0) out = { v: 0, m: 0 }
  values.set(key, out)
  return out
}

/** The best kind of turn with n pairs left and k doors known; `half`: one new door is already open (and counted in k). */
export function best(n: number, k: number, half = false): 0 | 1 | 2 {
  const known = Math.min(n, half ? k - 1 : k)
  const m = solve(n, known).m
  return half && m === 0 ? 1 : m
}
export const value = (n: number, k: number) => solve(n, k).v
