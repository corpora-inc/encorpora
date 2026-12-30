// Sparks, stars, rings, shell bits, confetti, fireworks and floating numbers.
// One pool, no allocation in play, drawn in jar units. `budget` (0..1) thins
// them out on a slow device.

export const Kind = {
  Spark: 0,
  Star: 1,
  Ring: 2,
  Shard: 3,
  Text: 4,
  Confetti: 5,
  Heart: 6,
  Bubble: 7,
  Glint: 8,
  Rocket: 9,
  Flame: 10,
  /** Drawn by whoever made it (`shape`). */
  Shape: 11,
} as const
export type Kind = (typeof Kind)[keyof typeof Kind]

type P = {
  kind: Kind
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  rot: number
  vr: number
  grav: number
  text: string
  paint: ((g: CanvasRenderingContext2D, rot: number) => void) | null
  alive: boolean
}

const MAX = 900
const TAU = Math.PI * 2

export class Particles {
  private readonly pool: P[] = []
  private live = 0
  /** 0..1: how many of the asked-for particles are made. */
  budget = 1
  private skip = 0

  constructor() {
    for (let i = 0; i < MAX; i++) {
      this.pool.push({ kind: Kind.Spark, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, color: "#fff", rot: 0, vr: 0, grav: 0, text: "", paint: null, alive: false })
    }
  }

  get count(): number {
    return this.live
  }

  clear(): void {
    for (const p of this.pool) p.alive = false
    this.live = 0
  }

  /** One particle, or none when the budget says so. Always makes text and rings. */
  add(kind: Kind, x: number, y: number, vx: number, vy: number, life: number, size: number, color: string, grav = 0, text = "", paint: P["paint"] = null): void {
    if (kind !== Kind.Text && kind !== Kind.Ring && this.budget < 1) {
      this.skip += 1 - this.budget
      if (this.skip >= 1) {
        this.skip -= 1
        return
      }
    }
    let slot: P | undefined
    for (let i = 0; i < MAX; i++) {
      const p = this.pool[(this.cursor + i) % MAX] as P
      if (!p.alive) {
        slot = p
        this.cursor = (this.cursor + i + 1) % MAX
        break
      }
    }
    if (!slot) return
    slot.kind = kind
    slot.x = x
    slot.y = y
    slot.vx = vx
    slot.vy = vy
    slot.life = life
    slot.max = life
    slot.size = size
    slot.color = color
    slot.rot = Math.random() * TAU
    slot.vr = (Math.random() - 0.5) * 10
    slot.grav = grav
    slot.text = text
    slot.paint = paint
    slot.alive = true
    this.live++
  }

  private cursor = 0

  /** Something with a drawing of its own, falling and turning. */
  shape(paint: NonNullable<P["paint"]>, x: number, y: number, vx: number, vy: number, life: number): void {
    this.add(Kind.Shape, x, y, vx, vy, life, 1, "", 2, "", paint)
  }

  /** A burst of sparks and stars in a colour, from a point. */
  burst(x: number, y: number, color: string, n: number, speed: number, size = 0.12): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU
      const s = speed * (0.35 + Math.random() * 0.75)
      this.add(i % 3 === 0 ? Kind.Star : Kind.Spark, x, y, Math.cos(a) * s, Math.sin(a) * s - speed * 0.25, 0.45 + Math.random() * 0.45, size * (0.6 + Math.random() * 0.8), color, 9)
    }
  }

  ring(x: number, y: number, r: number, color: string, life = 0.4): void {
    this.add(Kind.Ring, x, y, 0, 0, life, r, color)
  }

  /** A firework: a rocket that climbs and bursts. */
  firework(x: number, y: number, color: string, height: number): void {
    this.add(Kind.Rocket, x, y, (Math.random() - 0.5) * 2, -height * 2.2, height * 0.22 + 0.25, 0.12, color, 6)
  }

  text(x: number, y: number, text: string, color: string, size: number): void {
    this.add(Kind.Text, x, y, 0, -1.6, 1.0, size, color, 0, text)
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.alive) continue
      p.life -= dt
      if (p.life <= 0) {
        p.alive = false
        this.live--
        if (p.kind === Kind.Rocket) this.burst(p.x, p.y, p.color, 22, 7, 0.14)
        continue
      }
      p.vy += p.grav * dt
      if (p.kind === Kind.Bubble) p.vx += Math.sin(p.life * 9) * dt * 2
      if (p.kind === Kind.Confetti || p.kind === Kind.Shard) {
        p.vx *= 1 - dt * 1.2
        p.vy *= 1 - dt * 0.6
      }
      if (p.kind === Kind.Rocket && Math.random() < 0.7) this.add(Kind.Glint, p.x, p.y, (Math.random() - 0.5) * 0.6, 0.6, 0.3, 0.07, p.color, 0)
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
    }
  }

  /** Draw in jar units (the caller has set the jar's transform; `px` is one jar unit in pixels). */
  draw(g: CanvasRenderingContext2D, px: number, calm: boolean): void {
    if (this.live === 0) return
    g.save()
    for (const p of this.pool) {
      if (!p.alive) continue
      const t = p.life / p.max
      const a = Math.min(1, t * 2.2)
      g.globalAlpha = a
      switch (p.kind) {
        case Kind.Spark:
        case Kind.Glint:
        case Kind.Rocket: {
          g.fillStyle = p.color
          g.beginPath()
          g.arc(p.x, p.y, p.size * (0.4 + t * 0.6), 0, TAU)
          g.fill()
          break
        }
        case Kind.Star: {
          g.fillStyle = p.color
          const r = p.size * (0.5 + t * 0.7)
          g.beginPath()
          for (let k = 0; k < 8; k++) {
            const ang = p.rot + (k / 8) * TAU
            const rr = k % 2 ? r * 0.38 : r
            g.lineTo(p.x + Math.cos(ang) * rr, p.y + Math.sin(ang) * rr)
          }
          g.closePath()
          g.fill()
          break
        }
        case Kind.Ring: {
          g.strokeStyle = p.color
          g.lineWidth = (0.04 + 0.14 * t) * Math.max(1, p.size * 0.6)
          g.beginPath()
          g.arc(p.x, p.y, p.size * (1.25 - t * 0.6), 0, TAU)
          g.stroke()
          break
        }
        case Kind.Shard: {
          g.fillStyle = p.color
          g.save()
          g.translate(p.x, p.y)
          g.rotate(p.rot)
          g.beginPath()
          g.moveTo(-p.size, -p.size * 0.6)
          g.lineTo(p.size * 0.9, -p.size * 0.3)
          g.lineTo(p.size * 0.2, p.size * 0.8)
          g.closePath()
          g.fill()
          g.restore()
          break
        }
        case Kind.Confetti: {
          g.fillStyle = p.color
          g.save()
          g.translate(p.x, p.y)
          g.rotate(p.rot)
          g.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9 * Math.abs(Math.cos(p.rot * 2)))
          g.restore()
          break
        }
        case Kind.Heart: {
          g.fillStyle = p.color
          const s = p.size
          g.beginPath()
          g.moveTo(p.x, p.y + s * 0.8)
          g.bezierCurveTo(p.x - s * 1.4, p.y - s * 0.2, p.x - s * 0.5, p.y - s * 1.2, p.x, p.y - s * 0.35)
          g.bezierCurveTo(p.x + s * 0.5, p.y - s * 1.2, p.x + s * 1.4, p.y - s * 0.2, p.x, p.y + s * 0.8)
          g.fill()
          break
        }
        case Kind.Bubble: {
          g.strokeStyle = p.color
          g.lineWidth = p.size * 0.18
          g.beginPath()
          g.arc(p.x, p.y, p.size, 0, TAU)
          g.stroke()
          g.fillStyle = "rgba(255,255,255,0.7)"
          g.beginPath()
          g.arc(p.x - p.size * 0.35, p.y - p.size * 0.35, p.size * 0.22, 0, TAU)
          g.fill()
          break
        }
        case Kind.Shape: {
          g.save()
          g.translate(p.x, p.y)
          p.paint?.(g, p.rot)
          g.restore()
          break
        }
        case Kind.Flame: {
          g.fillStyle = p.color
          g.beginPath()
          g.arc(p.x, p.y, p.size * (0.3 + t * 0.9), 0, TAU)
          g.fill()
          break
        }
        case Kind.Text: {
          const grow = calm ? 1 : t > 0.82 ? 0.7 + (1 - t) * 1.7 : 1
          const size = Math.max(10, p.size * px * grow)
          g.font = `900 ${size.toFixed(0)}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
          g.textAlign = "center"
          g.textBaseline = "middle"
          g.save()
          g.translate(p.x, p.y)
          g.scale(1 / px, 1 / px)
          g.lineWidth = Math.max(3, size * 0.18)
          g.strokeStyle = "rgba(30, 12, 48, 0.85)"
          g.lineJoin = "round"
          g.strokeText(p.text, 0, 0)
          g.fillStyle = p.color
          g.fillText(p.text, 0, 0)
          g.restore()
          break
        }
      }
    }
    g.restore()
  }
}
