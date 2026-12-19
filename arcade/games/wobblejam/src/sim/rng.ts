// A small seeded random number generator whose whole state is one integer,
// so it lives inside the round's state and survives a save and a restore.

/** Mulberry32: the next value in [0, 1) and the next state. */
export function next(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) | 0
  let t = s
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s]
}

/** A holder for one stream, kept as `{ s }` inside plain data. */
export type Stream = { s: number }

export function rand(stream: Stream): number {
  const [value, s] = next(stream.s)
  stream.s = s
  return value
}

export function range(stream: Stream, lo: number, hi: number): number {
  return lo + rand(stream) * (hi - lo)
}

export function int(stream: Stream, n: number): number {
  return Math.floor(rand(stream) * n)
}

export function pick<T>(stream: Stream, list: readonly T[]): T {
  return list[int(stream, list.length)] as T
}

/** A seed from any string (a date, a name). */
export function hashSeed(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
