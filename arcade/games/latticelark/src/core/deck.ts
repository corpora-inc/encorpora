// A deck of reactions that remembers: nothing comes back until most of the
// others have been, so the lark never sounds like a recording.

import type { Rng } from "./rng.ts"

export class Deck<T> {
  private readonly items: readonly T[]
  private readonly recent: number[] = []
  private readonly keep: number
  constructor(items: readonly T[], keep = Math.floor(items.length * 0.7)) {
    this.items = items
    this.keep = Math.min(keep, items.length - 1)
  }
  draw(rng: Rng): T {
    const free = this.items.flatMap((_, i) => (this.recent.includes(i) ? [] : [i]))
    const i = rng.pick(free)
    this.recent.push(i)
    if (this.recent.length > this.keep) this.recent.shift()
    return this.items[i] as T
  }
}
