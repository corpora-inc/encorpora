// Small moving things: petals, juice, leaves, snow, fireflies. A fixed pool,
// so nothing is made while a game plays.

import { Rng } from "../core/rng.ts"
import type { Drift } from "./scenery.ts"
import { blossom } from "./shapes.ts"

type Ctx = CanvasRenderingContext2D
type Kind = "petal" | "spark" | "leaf" | "juice" | "blossom"
type Bit = { on: boolean; kind: Kind; x: number; y: number; vx: number; vy: number; turn: number; spin: number; size: number; color: string; age: number; life: number; fall: number }

const POOL = 170

export class Fx {
  /** Fewer on a slow machine. */
  budget = 1
  calm = false
  private readonly bits: Bit[] = Array.from({ length: POOL }, () => ({ on: false, kind: "petal", x: 0, y: 0, vx: 0, vy: 0, turn: 0, spin: 0, size: 1, color: "#fff", age: 0, life: 1, fall: 0 }))
  private next = 0
  private readonly rng = new Rng(8)

  get busy(): boolean {
    return this.bits.some((b) => b.on)
  }

  clear(): void {
    for (const b of this.bits) b.on = false
  }

  private add(kind: Kind, x: number, y: number, vx: number, vy: number, size: number, color: string, life: number, fall: number): void {
    const b = this.bits[this.next] as Bit
    this.next = (this.next + 1) % POOL
    const r = this.rng
    Object.assign(b, { on: true, kind, x, y, vx, vy, size, color, life: life * (0.8 + r.next() * 0.4), fall, age: 0, turn: r.next() * 6.3, spin: (r.next() - 0.5) * 6 })
  }

  private count(n: number): number {
    return Math.max(1, Math.round(n * this.budget * (this.calm ? 0.35 : 1)))
  }

  /** A fruit landing: a little juice and a leaf shaken loose. */
  land(x: number, y: number, cell: number, color: string, force: number): void {
    const r = this.rng
    for (let i = 0; i < this.count(3 + force * 5); i++) {
      const side = r.next() < 0.5 ? -1 : 1
      this.add("juice", x + side * cell * 0.3, y + cell * 0.36, side * (0.6 + r.next() * 1.8) * cell, -(0.6 + r.next() * 2) * cell, cell * (0.03 + r.next() * 0.035), color, 0.42, 9 * cell)
    }
    if (r.next() < 0.4) this.add("leaf", x, y - cell * 0.4, (r.next() - 0.5) * cell, -cell * 0.4, cell * 0.13, "#7fb547", 1.6, 1.1 * cell)
  }

  /** One place of a finished row bursts into flower. */
  bloom(x: number, y: number, cell: number, color: string): void {
    const r = this.rng
    for (let i = 0; i < this.count(11); i++) {
      const a = r.next() * Math.PI * 2
      const v = (1.4 + r.next() * 3.2) * cell
      this.add(i % 3 === 0 ? "spark" : "petal", x, y, Math.cos(a) * v, Math.sin(a) * v - cell, cell * (0.08 + r.next() * 0.06), i % 2 ? color : "#fff3e8", 0.95, 3.4 * cell)
    }
  }

  /** Petals over the whole place, for a win. */
  shower(w: number, cell: number, colors: readonly string[]): void {
    const r = this.rng
    for (let i = 0; i < this.count(46); i++) {
      this.add(i % 7 === 0 ? "blossom" : "petal", r.next() * w, -r.next() * cell * 5, (r.next() - 0.5) * cell * 1.4, (1.4 + r.next() * 1.8) * cell, cell * (0.1 + r.next() * 0.09), colors[i % colors.length] as string, 4.2, 0.25 * cell)
    }
  }

  /** Up out of the row that was made, and down again over it. */
  fountain(from: readonly (readonly [number, number])[], cell: number, colors: readonly string[]): void {
    const r = this.rng
    for (let i = 0; i < this.count(52); i++) {
      const [x, y] = from[i % from.length] as readonly [number, number]
      this.add(i % 6 === 0 ? "blossom" : i % 3 === 0 ? "spark" : "petal", x, y, (r.next() - 0.5) * cell * 7, -(7 + r.next() * 7) * cell, cell * (0.1 + r.next() * 0.09), colors[i % colors.length] as string, 2.9, 8 * cell)
    }
  }

  /** Round and out from the middle of the row, blossoms in two arms. */
  swirl(from: readonly (readonly [number, number])[], cell: number, colors: readonly string[]): void {
    const r = this.rng
    const x = from.reduce((n, p) => n + p[0], 0) / from.length
    const y = from.reduce((n, p) => n + p[1], 0) / from.length
    const n = this.count(54)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 5 + (i % 2) * Math.PI
      const v = (1.5 + (i / n) * 6.5) * cell
      this.add(i % 5 === 0 ? "blossom" : "petal", x + Math.cos(a) * cell * 0.4, y + Math.sin(a) * cell * 0.4, Math.cos(a) * v, Math.sin(a) * v, cell * (0.1 + r.next() * 0.09), colors[i % colors.length] as string, 2.6, 0.7 * cell)
    }
  }

  /** Dandelion seeds let go from the row, and up. */
  seeds(from: readonly (readonly [number, number])[], cell: number): void {
    const r = this.rng
    for (let i = 0; i < this.count(18); i++) {
      const [x, y] = from[i % from.length] as readonly [number, number]
      this.add("spark", x + (r.next() - 0.5) * cell, y, (r.next() - 0.5) * cell * 0.9, -(0.9 + r.next() * 1.3) * cell, cell * (0.05 + r.next() * 0.04), "#fffbe8", 3.4, 0)
    }
  }

  /** A breeze takes a few leaves across. */
  leaves(w: number, y: number, cell: number): void {
    const r = this.rng
    for (let i = 0; i < this.count(18); i++) this.add("leaf", -r.next() * w * 0.4, y + (r.next() - 0.2) * cell * 5, (3.2 + r.next() * 3) * cell, r.next() * cell * 0.8, cell * (0.11 + r.next() * 0.06), i % 3 === 0 ? "#e0a23c" : i % 3 === 1 ? "#8cc152" : "#c9763f", 3.6, 0.35 * cell)
  }

  puff(x: number, y: number, cell: number, color: string): void {
    const r = this.rng
    for (let i = 0; i < this.count(7); i++) {
      const a = r.next() * Math.PI * 2
      this.add("spark", x, y, Math.cos(a) * cell * 1.6, Math.sin(a) * cell * 1.6, cell * 0.08, color, 0.5, 0)
    }
  }

  update(dt: number): void {
    for (const b of this.bits) {
      if (!b.on) continue
      b.age += dt
      if (b.age >= b.life) {
        b.on = false
        continue
      }
      b.vy += b.fall * dt
      if (b.kind !== "juice") {
        b.vx *= 1 - 1.4 * dt
        b.vx += Math.sin(b.age * 4 + b.turn) * b.size * 9 * dt
      }
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.turn += b.spin * dt
    }
  }

  draw(g: Ctx): void {
    for (const b of this.bits) {
      if (!b.on) continue
      const left = 1 - b.age / b.life
      g.globalAlpha = Math.min(1, left * 2.6)
      if (b.kind === "blossom") blossom(g, b.x, b.y, b.size, b.color, "#ffd257", b.turn)
      else if (b.kind === "juice") {
        g.fillStyle = b.color
        g.beginPath()
        g.arc(b.x, b.y, b.size * (0.5 + left * 0.5), 0, Math.PI * 2)
        g.fill()
      } else if (b.kind === "spark") {
        g.fillStyle = b.color
        const s = b.size * (0.5 + left)
        g.beginPath()
        g.moveTo(b.x, b.y - s * 1.5)
        g.quadraticCurveTo(b.x, b.y, b.x + s * 1.5, b.y)
        g.quadraticCurveTo(b.x, b.y, b.x, b.y + s * 1.5)
        g.quadraticCurveTo(b.x, b.y, b.x - s * 1.5, b.y)
        g.quadraticCurveTo(b.x, b.y, b.x, b.y - s * 1.5)
        g.fill()
      } else {
        g.save()
        g.translate(b.x, b.y)
        g.rotate(b.turn)
        g.scale(1, 0.45 + Math.abs(Math.sin(b.age * 5 + b.spin)) * 0.55)
        g.fillStyle = b.color
        g.beginPath()
        g.moveTo(-b.size, 0)
        g.quadraticCurveTo(0, -b.size * 0.95, b.size, 0)
        g.quadraticCurveTo(0, b.size * 0.95, -b.size, 0)
        g.fill()
        g.restore()
      }
    }
    g.globalAlpha = 1
  }
}

/** What always drifts through an orchard: a pure function of time, so it needs no keeping. */
export function drawDrift(g: Ctx, kind: Drift, t: number, w: number, h: number, share: number): void {
  const u = Math.min(w, h)
  const n = Math.round((kind === "snow" ? 34 : kind === "fireflies" ? 16 : 12) * share)
  for (let i = 0; i < n; i++) {
    const a = ((i * 0.6180339) % 1) + 0.0001
    const b = (i * 0.7548776) % 1
    const speed = 0.6 + ((i * 0.5698402) % 1) * 0.8
    if (kind === "fireflies") {
      const x = (a + Math.sin(t * 0.21 * speed + i * 2.4) * 0.07) * w
      const y = h * (0.28 + b * 0.62) + Math.sin(t * 0.33 * speed + i) * u * 0.05
      const glow = Math.max(0, Math.sin(t * 1.3 * speed + i * 1.7))
      if (glow < 0.03) continue
      const r = u * 0.022
      const halo = g.createRadialGradient(x, y, 0, x, y, r)
      halo.addColorStop(0, `rgba(248, 255, 170, ${0.9 * glow})`)
      halo.addColorStop(0.25, `rgba(230, 255, 120, ${0.42 * glow})`)
      halo.addColorStop(1, "rgba(220, 255, 110, 0)")
      g.fillStyle = halo
      g.fillRect(x - r, y - r, r * 2, r * 2)
      continue
    }
    const fall = (kind === "snow" ? 0.05 : kind === "seeds" ? 0.018 : 0.04) * speed
    const y = ((((b + t * fall) % 1.1) + 1.1) % 1.1) * h - h * 0.05
    const x = ((((a + t * 0.012 * speed + Math.sin(t * 0.7 * speed + i) * 0.018) % 1.1) + 1.1) % 1.1) * w - w * 0.05
    if (kind === "snow") {
      g.fillStyle = `rgba(255, 255, 255, ${0.5 + b * 0.4})`
      g.beginPath()
      g.arc(x, y, u * (0.003 + a * 0.004), 0, Math.PI * 2)
      g.fill()
    } else if (kind === "seeds") {
      // A dandelion seed under its parachute.
      const s = u * 0.012
      g.strokeStyle = "rgba(255, 255, 255, 0.75)"
      g.lineWidth = Math.max(0.7, s * 0.09)
      g.beginPath()
      g.moveTo(x, y + s * 1.3)
      g.lineTo(x, y)
      for (let k = -2; k <= 2; k++) {
        g.moveTo(x, y)
        g.lineTo(x + k * s * 0.42, y - s * (0.95 - Math.abs(k) * 0.16))
      }
      g.stroke()
    } else {
      const s = u * (0.008 + a * 0.006)
      g.save()
      g.translate(x, y)
      g.rotate(t * speed + i)
      g.scale(1, 0.4 + Math.abs(Math.sin(t * 1.6 * speed + i)) * 0.6)
      g.fillStyle = kind === "petals" ? (i % 2 ? "rgba(255, 205, 224, 0.9)" : "rgba(255, 240, 246, 0.9)") : i % 2 ? "rgba(226, 120, 44, 0.9)" : "rgba(240, 180, 70, 0.9)"
      g.beginPath()
      g.moveTo(-s, 0)
      g.quadraticCurveTo(0, -s, s, 0)
      g.quadraticCurveTo(0, s, -s, 0)
      g.fill()
      g.restore()
    }
  }
}
