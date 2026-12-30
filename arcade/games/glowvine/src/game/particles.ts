// Particles in world metres: sparks, petals, fluff, mist spray, the vine's
// trail, confetti at the gate. A fixed pool; nothing allocates while playing.
// For show only: never part of the simulation.

export const P = { spark: 0, petal: 1, fluff: 2, spray: 3, trail: 4, confetti: 5, ring: 6, star: 7, bubble: 8, note: 9, heart: 10, shard: 11, moonlet: 12 } as const
export type ParticleKind = (typeof P)[keyof typeof P]

export type Particle = {
  live: boolean
  kind: ParticleKind
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  spin: number
  turn: number
  color: string
  /** Falls with gravity (0..1). */
  weight: number
}

export const POOL_SIZE = 420

export class Particles {
  readonly pool: Particle[] = []
  private next = 0
  /** Fewer, gentler particles with reduced motion. */
  calm = false
  /** How many may be spawned, 0..1, from the effects governor. */
  budget = 1
  private seed = 1

  constructor() {
    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool.push({ live: false, kind: P.spark, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 0.2, spin: 0, turn: 0, color: "#fff", weight: 0 })
    }
  }

  /** A cheap repeatable random number, 0..1. */
  rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  clear(): void {
    for (const p of this.pool) p.live = false
  }

  get count(): number {
    let n = 0
    for (const p of this.pool) if (p.live) n++
    return n
  }

  spawn(kind: ParticleKind, x: number, y: number, vx: number, vy: number, life: number, size: number, color: string, weight = 0): void {
    if (this.budget < 1 && kind !== P.ring && this.rand() > this.budget) return
    if (this.calm && (kind === P.confetti || kind === P.spark) && this.rand() < 0.5) return
    const p = this.pool[this.next] as Particle
    this.next = (this.next + 1) % POOL_SIZE
    p.live = true
    p.kind = kind
    p.x = x
    p.y = y
    p.vx = vx
    p.vy = vy
    p.life = life
    p.max = life
    p.size = size
    p.color = color
    p.weight = weight
    p.spin = this.rand() * Math.PI * 2
    p.turn = (this.rand() - 0.5) * 10
  }

  /** A burst of `n` going every way at up to `speed`. */
  burst(kind: ParticleKind, x: number, y: number, n: number, speed: number, life: number, size: number, colors: readonly string[], weight = 0): void {
    for (let i = 0; i < n; i++) {
      const a = this.rand() * Math.PI * 2
      const s = speed * (0.35 + this.rand() * 0.65)
      this.spawn(kind, x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + this.rand() * 0.5), size * (0.6 + this.rand() * 0.6), colors[i % colors.length] as string, weight)
    }
  }

  update(dt: number, gravity: number): void {
    for (const p of this.pool) {
      if (!p.live) continue
      p.life -= dt
      if (p.life <= 0) {
        p.live = false
        continue
      }
      p.vy -= gravity * p.weight * dt
      const drag = p.kind === P.petal || p.kind === P.confetti ? 1.6 : p.kind === P.fluff ? 2.2 : 0.8
      p.vx -= p.vx * drag * dt
      p.vy -= p.vy * drag * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.spin += p.turn * dt
    }
  }
}
