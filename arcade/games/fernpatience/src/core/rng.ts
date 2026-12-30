// A small seeded random source. Integer arithmetic only, so a seed plays the
// same on every engine: a level's deals, a daily puzzle and a saved run all
// come back exactly.

/** One step of mulberry32: the next state and a number in [0, 1). */
export function step(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) >>> 0
  let t = s
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [s, ((t ^ (t >>> 14)) >>> 0) / 4294967296]
}

export class Rng {
  state: number
  constructor(seed: number) {
    this.state = seed >>> 0
  }
  next(): number {
    const [s, v] = step(this.state)
    this.state = s
    return v
  }
  /** An integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n)
  }
  pick<T>(list: readonly T[]): T {
    return list[this.int(list.length)] as T
  }
}

/** A seed from text (a date, a name): FNV-1a. */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}
