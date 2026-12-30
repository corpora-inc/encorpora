// A small seeded random source (mulberry32): the same seed, the same run.

export class Rng {
  private s: number

  constructor(seed: number) {
    this.s = seed >>> 0 || 0x9e3779b9
  }

  /** Where the source is now: a kept jar carries on from here. */
  get state(): number {
    return this.s
  }

  set state(state: number) {
    this.s = state >>> 0
  }

  /** 0 <= n < 1 */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** An integer, lo <= n <= hi. */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1))
  }

  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo)
  }

  /** An index chosen by weight. */
  pick(weights: readonly number[]): number {
    let total = 0
    for (const w of weights) total += w
    let roll = this.next() * total
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i] as number
      if (roll < 0) return i
    }
    return weights.length - 1
  }
}

/** A string to a seed (FNV-1a). */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}
