// The rules: nine lamps, one lit. Press it before it goes out. Pure: a seed
// and the same presses make the same round.

import { Bag, Rng } from "../../../../parts/rng/index.ts"

export const LAMPS = 9
/** Lamps lit in a round. */
export const LIGHTS = 12
export const LEVELS = 16

/** Seconds a lamp stays lit: quicker by level, and quietly slower for a child who keeps missing. */
export const litFor = (level: number, misses: number): number => Math.max(0.6, 2.3 - level * 0.105) * (1 + Math.min(0.5, misses * 0.08))
export const starsFor = (score: number): 0 | 1 | 2 | 3 => (score >= LIGHTS - 1 ? 3 : score >= LIGHTS * 0.7 ? 2 : score >= LIGHTS * 0.35 ? 1 : 0)

export class Round {
  readonly level: number
  score = 0
  misses = 0
  /** Lamps lit so far, this one with them. */
  count = 0
  lit = -1
  /** Of the lit one's time, 1 to 0. */
  left = 0
  over = false
  private readonly bag: Bag<number>
  constructor(level: number, seed: number) {
    this.level = level
    // Every lamp has its turn before any has another.
    this.bag = new Bag(Array.from({ length: LAMPS }, (_, i) => i), new Rng(seed))
    this.next()
  }
  private next(): void {
    if (this.count === LIGHTS) {
      this.over = true
      this.lit = -1
      return
    }
    this.count += 1
    this.lit = this.bag.draw()
    this.left = 1
  }
  /** Pressing a dark lamp costs nothing. */
  press(lamp: number): boolean {
    if (this.over || lamp !== this.lit) return false
    this.score += 1
    this.next()
    return true
  }
  /** True when one went out. */
  update(dt: number): boolean {
    if (this.over) return false
    this.left -= dt / litFor(this.level, this.misses)
    if (this.left > 0) return false
    this.misses += 1
    this.next()
    return true
  }
}

/** A child, simulated: how long until the hand is there, and how often it goes astray. */
export type Child = { readonly slow: number; readonly wander: number; readonly astray: number }
export const CHILDREN = {
  careless: { slow: 1.15, wander: 0.75, astray: 0.12 },
  middling: { slow: 0.85, wander: 0.45, astray: 0.05 },
  careful: { slow: 0.6, wander: 0.25, astray: 0.01 },
} as const satisfies Record<string, Child>

/** The child's hand: call it every step; it says what it presses now, if anything. */
export class Hand {
  private readonly child: Child
  private readonly rng: Rng
  private seen = -1
  private wait = 0
  constructor(child: Child, seed: number) {
    this.child = child
    this.rng = new Rng(seed)
  }
  update(round: Round, dt: number): number | null {
    if (round.count !== this.seen) {
      this.seen = round.count
      this.wait = this.child.slow + (this.rng.next() - 0.5) * 2 * this.child.wander
    }
    this.wait -= dt
    if (this.wait > 0 || round.over) return null
    this.wait = 0.4
    return this.rng.chance(this.child.astray) ? this.rng.int(LAMPS) : round.lit
  }
}

export function playRound(level: number, seed: number, child: Child): Round {
  const round = new Round(level, seed)
  const hand = new Hand(child, seed ^ 0x51ed)
  while (!round.over) {
    const lamp = hand.update(round, 1 / 60)
    if (lamp !== null) round.press(lamp)
    round.update(1 / 60)
  }
  return round
}
