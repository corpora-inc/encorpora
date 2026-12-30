// A deck of reactions that remembers: all of it is dealt before any of it
// comes back, and what ended one round of it does not begin the next, so the
// bird never sounds like a recording.

import type { Rng } from "./rng.ts"

export class Deck<T> {
  private readonly items: readonly T[]
  private left: number[] = []
  private readonly recent: number[] = []
  constructor(items: readonly T[]) {
    this.items = items
  }
  draw(rng: Rng): T {
    if (this.left.length === 0) this.left = this.items.map((_, i) => i)
    const late = this.recent.slice(-Math.floor(this.items.length / 2))
    const free = this.left.filter((i) => !late.includes(i))
    const i = rng.pick(free.length > 0 ? free : this.left)
    this.left.splice(this.left.indexOf(i), 1)
    this.recent.push(i)
    if (this.recent.length > this.items.length) this.recent.shift()
    return this.items[i] as T
  }
}
