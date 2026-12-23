// Particles in world metres: dust from the tyres, chunks on landing, boost
// flame, sparks, confetti at the finish. A fixed pool; nothing allocates
// while driving. Purely for show: never part of the simulation.

export const P = { dust: 0, chunk: 1, flame: 2, spark: 3, confetti: 4, puff: 5, star: 6 } as const
export type ParticleKind = (typeof P)[keyof typeof P]

type Particle = {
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
}

const CAP = 260

export class Particles {
  private readonly pool: Particle[] = []
  private next = 0
  /** Fewer, gentler particles with reduced motion. */
  calm = false
  private asked = 0

  constructor() {
    for (let i = 0; i < CAP; i++) {
      this.pool.push({ live: false, kind: P.dust, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 0.2, spin: 0, turn: 0, color: "#fff" })
    }
  }

  clear(): void {
    for (const p of this.pool) p.live = false
  }

  /** How many are in the air, of those that `count`. */
  live(count: (p: { readonly x: number; readonly y: number; readonly kind: ParticleKind }) => boolean): number {
    return this.pool.filter((p) => p.live && count(p)).length
  }

  spawn(kind: ParticleKind, x: number, y: number, vx: number, vy: number, life: number, size: number, color: string): void {
    // Two of every five, by count and not by chance: a calm finish is never an empty one.
    if (this.calm && (kind === P.spark || kind === P.confetti) && this.asked++ % 5 > 1) return
    const p = this.pool[this.next] as Particle
    this.next = (this.next + 1) % CAP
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
    p.spin = Math.random() * Math.PI * 2
    p.turn = (Math.random() - 0.5) * 14
  }

  update(dt: number, gravity: number): void {
    for (const p of this.pool) {
      if (!p.live) continue
      p.life -= dt
      if (p.life <= 0) {
        p.live = false
        continue
      }
      switch (p.kind) {
        case P.dust:
        case P.puff:
          p.vx *= 1 - 2.4 * dt
          p.vy = p.vy * (1 - 2.4 * dt) + 0.6 * dt
          break
        case P.chunk:
        case P.spark:
          p.vy -= gravity * dt
          break
        case P.flame:
          p.vx *= 1 - 5 * dt
          p.vy *= 1 - 5 * dt
          break
        case P.star:
        case P.confetti:
          p.vy -= gravity * 0.18 * dt
          p.vx *= 1 - 1.5 * dt
          p.vy *= 1 - 1.2 * dt
          p.spin += p.turn * dt
          break
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
  }

  /** Draw in a world-metre context. */
  draw(ctx: CanvasRenderingContext2D, left: number, right: number): void {
    for (const p of this.pool) {
      if (!p.live || p.x < left - 2 || p.x > right + 2) continue
      const t = p.life / p.max
      ctx.fillStyle = p.color
      switch (p.kind) {
        case P.dust:
        case P.puff: {
          const r = p.size * (1.6 - t * 0.9)
          ctx.globalAlpha = t * (p.kind === P.puff ? 0.9 : 0.55)
          ctx.beginPath()
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
          ctx.fill()
          break
        }
        case P.chunk: {
          ctx.globalAlpha = Math.min(1, t * 2)
          const r = p.size
          ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r)
          break
        }
        case P.flame: {
          ctx.globalAlpha = t
          const r = p.size * (0.4 + t * 0.6)
          ctx.beginPath()
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
          ctx.fill()
          break
        }
        case P.spark: {
          ctx.globalAlpha = t
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
          break
        }
        case P.star: {
          ctx.globalAlpha = Math.min(1, t * 3)
          ctx.beginPath()
          for (let k = 0; k < 10; k++) {
            const a = p.spin + (k * Math.PI) / 5
            const r = (k % 2 === 0 ? 0.6 : 0.26) * p.size
            ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r)
          }
          ctx.fill()
          break
        }
        case P.confetti: {
          ctx.globalAlpha = Math.min(1, t * 3)
          const c = Math.cos(p.spin)
          ctx.fillRect(p.x - (p.size * c) / 2, p.y - p.size * 0.3, p.size * Math.abs(c) + 0.02, p.size * 0.6)
          break
        }
      }
    }
    ctx.globalAlpha = 1
  }
}
