// What flies when a family moves in: petals, bubbles, leaves, music, stars or
// butterflies, by the welcome chosen; dust from a door, a gust's streaks.
// Pooled, so a busy hill makes no garbage.

import { type G, heart, leaf, oval, star } from "../art/pen.ts"

export type Welcome = "petals" | "bubbles" | "leaves" | "notes" | "stars" | "butterflies"
type Kind = Welcome | "dust" | "wind" | "zed" | "flake"
type Bit = { on: boolean; kind: Kind; x: number; y: number; vx: number; vy: number; age: number; life: number; r: number; turn: number; spin: number; color: string }

const COLORS: Record<Kind, readonly string[]> = {
  petals: ["#ff9ec2", "#ffd0de", "#ffffff", "#ffd84a"],
  bubbles: ["#dff6ff", "#ffe6f7", "#eaffea"],
  leaves: ["#e2453a", "#f6a02e", "#d8c23a", "#8fc46a"],
  notes: ["#7d5bb0", "#d8495a", "#2f9c98", "#e08a1e"],
  stars: ["#ffd84a", "#fff3b8", "#ffb03a"],
  butterflies: ["#5a86c9", "#f0705a", "#a873c0", "#f6b83c"],
  dust: ["rgba(240,220,190,0.8)", "rgba(210,180,140,0.7)"],
  wind: ["rgba(255,255,255,0.75)"],
  zed: ["#ffffff"],
  flake: ["#ffffff"],
}

export class Fx {
  private readonly bits: Bit[] = Array.from({ length: 260 }, () => ({ on: false, kind: "dust", x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, r: 1, turn: 0, spin: 0, color: "#fff" }))
  private next = 0
  /** 1: all of it; less on a slow device. */
  budget = 1
  calm = false
  live = 0

  private add(kind: Kind, x: number, y: number, vx: number, vy: number, life: number, r: number): void {
    const b = this.bits[this.next] as Bit
    this.next = (this.next + 1) % this.bits.length
    const colors = COLORS[kind]
    Object.assign(b, { on: true, kind, x, y, vx, vy, age: 0, life, r, turn: Math.random() * 6.28, spin: (Math.random() - 0.5) * 6, color: colors[Math.floor(Math.random() * colors.length)] })
  }

  /** A welcome at a door of this size. */
  welcome(kind: Welcome, x: number, y: number, size: number, many = 1): void {
    const n = Math.round((this.calm ? 6 : 17) * this.budget * many)
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.9
      const v = size * (0.9 + Math.random() * 1.9) * (this.calm ? 0.4 : 1)
      const slow = kind === "bubbles" || kind === "butterflies" ? 0.55 : 1
      this.add(kind, x + (Math.random() - 0.5) * size * 0.6, y - size * 0.1, Math.cos(a) * v * slow, Math.sin(a) * v * slow, 0.9 + Math.random() * 0.8, size * (0.07 + Math.random() * 0.07))
    }
  }
  dust(x: number, y: number, size: number): void {
    if (this.calm) return
    const n = Math.round(5 * this.budget)
    for (let i = 0; i < n; i++) this.add("dust", x + (Math.random() - 0.5) * size * 0.8, y, (Math.random() - 0.5) * size * 0.7, -Math.random() * size * 0.3, 0.35 + Math.random() * 0.25, size * (0.05 + Math.random() * 0.05))
  }
  gust(w: number, y0: number, y1: number): void {
    const n = Math.round((this.calm ? 5 : 16) * this.budget)
    for (let i = 0; i < n; i++) this.add("wind", -w * 0.2 - Math.random() * w * 0.5, y0 + Math.random() * (y1 - y0), w * (1.1 + Math.random() * 0.7), 0, 1.3, 30 + Math.random() * 60)
  }
  flake(x: number, y: number, petal: boolean): void {
    this.add(petal ? "petals" : "flake", x, y, (Math.random() - 0.5) * 16, 18 + Math.random() * 16, 7, petal ? 3.5 : 1.4 + Math.random() * 1.6)
  }

  update(dt: number): void {
    this.live = 0
    for (const b of this.bits) {
      if (!b.on) continue
      b.age += dt
      if (b.age >= b.life) {
        b.on = false
        continue
      }
      this.live += 1
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.turn += b.spin * dt
      if (b.life >= 6 || b.kind === "wind") continue
      if (b.kind === "bubbles") {
        b.vx *= 1 - 1.6 * dt
        b.vy = b.vy * (1 - 1.6 * dt) - 22 * dt
      } else if (b.kind === "butterflies") {
        b.vx += Math.sin(b.age * 9 + b.r) * 160 * dt
        b.vy = b.vy * (1 - 1.2 * dt) - 26 * dt
      } else {
        b.vx *= 1 - 1.1 * dt
        b.vy += (b.kind === "stars" || b.kind === "dust" ? 170 : 120) * dt
      }
    }
  }

  draw(g: G): void {
    for (const b of this.bits) {
      if (!b.on) continue
      const t = b.age / b.life
      g.globalAlpha = Math.min(1, t < 0.1 ? t * 10 : (1 - t) * 2.4)
      if (b.kind === "wind") {
        g.strokeStyle = b.color
        g.lineWidth = 2
        g.lineCap = "round"
        g.beginPath()
        g.moveTo(b.x, b.y)
        g.quadraticCurveTo(b.x + b.r * 0.6, b.y - 6, b.x + b.r, b.y + 2)
        g.stroke()
        continue
      }
      if (b.kind === "flake" || b.kind === "dust") {
        oval(g, b.x, b.y, b.r, b.r, b.color, 0)
        continue
      }
      g.save()
      g.translate(b.x, b.y)
      if (b.kind === "bubbles") {
        oval(g, 0, 0, b.r * 1.2, b.r * 1.2, "rgba(255,255,255,0.28)", b.r * 0.18, 0, b.color)
        oval(g, -b.r * 0.4, -b.r * 0.45, b.r * 0.22, b.r * 0.3, "#ffffff", 0)
      } else if (b.kind === "notes") {
        g.rotate(Math.sin(b.turn) * 0.3)
        oval(g, 0, 0, b.r * 0.8, b.r * 0.6, b.color, 0, -0.3)
        g.fillStyle = b.color
        g.fillRect(b.r * 0.55, -b.r * 2.4, b.r * 0.26, b.r * 2.4)
        g.beginPath()
        g.moveTo(b.r * 0.6, -b.r * 2.4)
        g.quadraticCurveTo(b.r * 1.7, -b.r * 1.9, b.r * 1.4, -b.r)
        g.quadraticCurveTo(b.r * 1.3, -b.r * 1.6, b.r * 0.6, -b.r * 1.7)
        g.fill()
      } else if (b.kind === "butterflies") {
        const flap = 0.35 + Math.abs(Math.sin(b.age * 16 + b.r)) * 0.75
        g.rotate(b.vx * 0.003)
        for (const s of [-1, 1]) {
          oval(g, s * b.r * 0.8 * flap, -b.r * 0.35, b.r * 0.85 * flap, b.r * 0.8, b.color, 0)
          oval(g, s * b.r * 0.6 * flap, b.r * 0.6, b.r * 0.6 * flap, b.r * 0.55, b.color, 0)
        }
        oval(g, 0, 0, b.r * 0.16, b.r * 0.9, "#3b2420", 0)
      } else {
        g.rotate(b.turn)
        if (b.kind === "stars") star(g, 0, 0, b.r * 1.35, b.color, 0)
        else if (b.kind === "leaves") leaf(g, -b.r, 0, b.r * 2.3, b.r * 1.1, 0, b.color, 0)
        else if (b.color === "#ffd84a") heart(g, 0, 0, b.r, "#ff7f9b")
        else oval(g, 0, 0, b.r, b.r * 0.62, b.color, 0)
      }
      g.restore()
    }
    g.globalAlpha = 1
  }
  /** A welcome, still, for its place on the shelf. */
  sample(g: G, kind: Welcome, s: number): void {
    const one = new Fx()
    const spots = [[0.5, 0.3], [0.24, 0.42], [0.76, 0.44], [0.36, 0.66], [0.66, 0.7], [0.5, 0.5], [0.16, 0.72], [0.86, 0.72], [0.3, 0.2], [0.7, 0.18]] as const
    spots.forEach(([x, y], i) => {
      one.add(kind, x * s, y * s, 0, 0, 10, s * (0.055 + (i % 3) * 0.016))
      const b = one.bits[i] as Bit
      b.age = 2
      b.turn = i * 1.3
      b.color = COLORS[kind][i % COLORS[kind].length] as string
    })
    one.draw(g)
  }
  clear(): void {
    for (const b of this.bits) b.on = false
  }
}
