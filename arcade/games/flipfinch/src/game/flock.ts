// The birds on the lattice as they are seen: who sits where, who is landing,
// who is turning over. It follows the rules a moment behind, one bird after
// another, and says when each has turned, so sound and sight are one thing.

import { ease, Squash } from "../../../../parts/fx/index.ts"
import type { Side } from "../../../../parts/turns/index.ts"
import { birdOf, type Deed, type State } from "../core/board.ts"

/** Seconds from a landing to the first turn, from one turn to the next, and for one of them. */
const FIRST = 0.13
const NEXT = 0.085
const TURN = 0.3
const LAND = 0.16

export type Perch = {
  /** 0 nobody, 1 or 2 whose bird is seen. */
  bird: number
  /** Turning over: 0 to 1; below 0 waiting its turn. `null`: sitting. */
  turn: number | null
  to: number
  /** Coming down: 1 high to 0 on the perch. */
  fall: number
  readonly squash: Squash
  /** The n-th of its line, for the sound. */
  n: number
}
export type FlockTold = { readonly landed: (cell: number, side: Side) => void; readonly turned: (cell: number, n: number, side: Side) => void }

export class Flock {
  perches: Perch[] = []
  private readonly told: FlockTold
  private falling: { cell: number; side: Side } | null = null
  /** A tap while they turn: let them be quick. */
  private rate = 1
  constructor(told: FlockTold) {
    this.told = told
  }
  /** As the position is, at once. */
  set(s: State): void {
    this.falling = null
    this.rate = 1
    this.perches = Array.from(s.cells, (v) => ({ bird: v === 1 || v === 2 ? v : 0, turn: null, to: 0, fall: 0, squash: new Squash(380, 0.32), n: 0 }))
  }
  /** A bird comes down and its line turns. */
  play(deed: Deed, calm: boolean): void {
    this.rate = 1
    const p = this.perches[deed.at]
    if (!p) return
    p.bird = birdOf(deed.side)
    p.fall = calm ? 0.01 : 1
    this.falling = { cell: deed.at, side: deed.side }
    deed.turned.forEach((c, i) => {
      const q = this.perches[c] as Perch
      q.to = birdOf(deed.side)
      q.n = i
      q.turn = -(LAND + FIRST + i * NEXT) / TURN
    })
  }
  /** Taken back: only those that differ change, all at once. */
  back(s: State): void {
    this.falling = null
    s.cells.forEach((v, c) => {
      const p = this.perches[c] as Perch
      const bird = v === 1 || v === 2 ? v : 0
      p.turn = null
      p.fall = 0
      if (p.bird === bird) return
      p.bird = bird
      p.squash.hit(0.3)
    })
  }
  get busy(): boolean {
    return this.falling !== null || this.perches.some((p) => p.turn !== null)
  }
  hurry(): void {
    this.rate = 3
  }
  /** Something said to a bird: it bobs. */
  nudge(cell: number, by = 0.18): void {
    this.perches[cell]?.squash.hit(by)
  }
  /** How many of each are seen now: the numbers on screen climb as the birds turn. */
  count(): readonly [number, number] {
    let [a, b] = [0, 0]
    for (const p of this.perches) {
      if (p.bird === 1) a += 1
      else if (p.bird === 2) b += 1
    }
    return [a, b]
  }
  update(dt: number, calm: boolean): void {
    const step = dt * this.rate
    for (const [c, p] of this.perches.entries()) {
      p.squash.update(dt, calm)
      if (p.fall > 0) {
        p.fall = Math.max(0, p.fall - step / LAND)
        if (p.fall === 0 && this.falling?.cell === c) {
          const { side } = this.falling
          this.falling = null
          p.squash.hit(0.34)
          this.told.landed(c, side)
        }
      }
      if (p.turn === null) continue
      const was = p.turn
      p.turn += step / TURN
      if (was < 0.5 && p.turn >= 0.5) {
        p.bird = p.to
        this.told.turned(c, p.n, p.to === 1 ? 0 : 1)
      }
      if (p.turn >= 1) {
        p.turn = null
        p.squash.hit(0.22)
      }
    }
  }
}
/** How a turning bird is drawn: how wide it is seen, how high it hops, how far its wing is out. */
export function turnPose(turn: number | null, calm: boolean): { readonly wide: number; readonly up: number; readonly wing: number } {
  if (turn === null || turn < 0 || calm) return { wide: 1, up: 0, wing: 0 }
  return { wide: Math.max(0.16, Math.abs(Math.cos(turn * Math.PI))), up: Math.sin(turn * Math.PI), wing: ease.inOut(Math.sin(turn * Math.PI)) }
}
