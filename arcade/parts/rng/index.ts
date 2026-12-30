// Chance from a seed. Integer arithmetic only, so a seed plays the same on
// every engine: a deal, today's puzzle and a saved round all come back
// exactly. The whole state is one integer (`state`), so it lives in a save.

/** One step of mulberry32: the next state, and a number in [0, 1). */
export function step(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) >>> 0
  let t = s
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [s, ((t ^ (t >>> 14)) >>> 0) / 4294967296]
}

export class Rng {
  /** Keep this in the save to go on from here. */
  state: number
  constructor(seed: number) {
    this.state = seed >>> 0
  }
  /** In [0, 1). */
  next(): number {
    const [s, v] = step(this.state)
    this.state = s
    return v
  }
  /** An integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n)
  }
  /** An integer from `lo` to `hi`, both possible. */
  between(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1))
  }
  /** Any number from `lo` up to `hi`. */
  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo)
  }
  chance(p: number): boolean {
    return this.next() < p
  }
  pick<T>(list: readonly T[]): T {
    return list[this.int(list.length)] as T
  }
  /** An index, each as likely as its weight. */
  weighted(weights: readonly number[]): number {
    let roll = this.next() * weights.reduce((a, b) => a + b, 0)
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i] as number
      if (roll < 0) return i
    }
    return weights.length - 1
  }
  /** About normal: mean 0, deviation 1. Six draws. */
  normal(): number {
    let sum = -3
    for (let i = 0; i < 6; i++) sum += this.next()
    return sum * Math.SQRT2
  }
  /** Shuffled in place, and returned. */
  shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.int(i + 1)
      const t = list[i] as T
      list[i] = list[j] as T
      list[j] = t
    }
    return list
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

/**
 * A stream of its own for each thing chance decides: with the deal and the
 * weather on separate streams, one more gust does not change the next deal.
 */
export const stream = (seed: number, name: string): Rng => new Rng(hashSeed(`${seed >>> 0}:${name}`))

// ─── Days ────────────────────────────────────────────────────────────────────

/** A local calendar day, "2027-03-01": the key of today's puzzle. */
export function dayKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}
export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number]
  return dayKey(new Date(y, m - 1, d - 1))
}
/** Today's seed: every child's puzzle of the day is the same one, and no two games share it. */
export const dailySeed = (game: string, day: string): number => hashSeed(`${game}:${day}`)

// ─── No droughts, nothing canned ─────────────────────────────────────────────

/** Deals each of a list once before any comes again, and never the same twice across the join. */
export class Bag<T> {
  private readonly list: readonly T[]
  private readonly rng: Rng
  private left: T[] = []
  private last: T | undefined
  constructor(list: readonly T[], rng: Rng) {
    if (list.length === 0) throw new Error("a bag needs something in it")
    this.list = list
    this.rng = rng
  }
  draw(): T {
    if (this.left.length === 0) {
      this.left = this.rng.shuffle([...this.list])
      if (this.left.length > 1 && this.left.at(-1) === this.last) this.left.unshift(this.left.pop() as T)
    }
    this.last = this.left.pop() as T
    return this.last
  }
}

/**
 * What is said and seen often: nothing comes again until the others have
 * been. One `Fresh` can serve many lists; it remembers the last `memory`
 * things given from any of them.
 */
export class Fresh<T = string> {
  private readonly given: T[] = []
  private readonly memory: number
  private readonly random: () => number
  constructor(memory = 26, random: () => number = Math.random) {
    this.memory = memory
    this.random = random
  }
  from(list: readonly T[]): T {
    const unsaid = list.filter((x) => !this.given.includes(x))
    // All given lately: one of those given longest ago.
    const pool = unsaid.length > 0 ? unsaid : [...list].sort((a, b) => this.given.lastIndexOf(a) - this.given.lastIndexOf(b)).slice(0, Math.ceil(list.length / 3))
    const one = pool[Math.floor(this.random() * pool.length)] as T
    this.given.push(one)
    while (this.given.length > this.memory) this.given.shift()
    return one
  }
}
