// Petals, pollen and notes on the air: a fixed pool, no allocation in play.

import { Rng } from "../core/rng.ts"
import { drawNote } from "./scene.ts"

type Kind = "petal" | "dot" | "note" | "leaf"
type Bit = { on: boolean; kind: Kind; x: number; y: number; vx: number; vy: number; turn: number; spin: number; size: number; life: number; age: number; color: string; double: boolean; wait: number }

const MAX = 260

export class Fx {
  calm = false
  /** 0 to 1: a slow device draws fewer. */
  budget = 1
  private readonly bits: Bit[] = Array.from({ length: MAX }, () => ({ on: false, kind: "dot", x: 0, y: 0, vx: 0, vy: 0, turn: 0, spin: 0, size: 0, life: 0, age: 0, color: "#fff", double: false, wait: 0 }))
  private next = 0
  private readonly rng = new Rng(20260)

  get busy(): boolean {
    return this.bits.some((b) => b.on)
  }
  clear(): void {
    for (const b of this.bits) b.on = false
  }

  private add(kind: Kind, x: number, y: number, vx: number, vy: number, size: number, life: number, color: string, wait = 0): void {
    const b = this.bits[this.next] as Bit
    this.next = (this.next + 1) % MAX
    Object.assign(b, { on: true, kind, x, y, vx, vy, size, life, age: 0, color, wait, turn: this.rng.next() * 6.3, spin: (this.rng.next() - 0.5) * 6, double: this.rng.int(2) === 1 })
  }

  petals(x: number, y: number, count: number, size: number, colors: readonly string[], wait = 0): void {
    const n = Math.ceil(count * this.budget * (this.calm ? 0.3 : 1))
    for (let i = 0; i < n; i++) {
      const a = this.rng.next() * Math.PI * 2
      const v = size * (2 + this.rng.next() * 5) * (this.calm ? 0.3 : 1)
      this.add(this.rng.int(4) === 0 ? "leaf" : "petal", x, y, Math.cos(a) * v, Math.sin(a) * v - size * 3, size * (0.5 + this.rng.next() * 0.6), 0.9 + this.rng.next() * 0.8, this.rng.pick(colors), wait)
    }
  }
  pollen(x: number, y: number, count: number, size: number, color: string): void {
    const n = Math.ceil(count * this.budget * (this.calm ? 0.4 : 1))
    for (let i = 0; i < n; i++) {
      const a = this.rng.next() * Math.PI * 2
      const v = size * (3 + this.rng.next() * 5) * (this.calm ? 0.25 : 1)
      this.add("dot", x + Math.cos(a) * size, y + Math.sin(a) * size, Math.cos(a) * v, Math.sin(a) * v, size * (0.12 + this.rng.next() * 0.14), 0.35 + this.rng.next() * 0.3, color)
    }
  }
  note(x: number, y: number, size: number, color: string): void {
    this.add("note", x, y, size * (0.5 + this.rng.next() * 1.4), -size * (1.6 + this.rng.next()), size * 0.4, 1.3 + this.rng.next() * 0.4, color)
  }

  update(dt: number): void {
    for (const b of this.bits) {
      if (!b.on) continue
      if (b.wait > 0) {
        b.wait -= dt
        continue
      }
      b.age += dt
      if (b.age >= b.life) {
        b.on = false
        continue
      }
      if (b.kind === "petal" || b.kind === "leaf") {
        b.vy += b.size * 16 * dt
        b.vx *= 1 - 1.6 * dt
        b.vy *= 1 - 1.6 * dt
      } else if (b.kind === "dot") {
        b.vx *= 1 - 4 * dt
        b.vy *= 1 - 4 * dt
      } else b.vx += Math.sin(b.age * 6 + b.turn) * b.size * 6 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.turn += b.spin * dt
    }
  }

  /** Petals fall behind `board`, when there is one, so that they never lie on a number a child is reading. */
  draw(g: CanvasRenderingContext2D, w: number, h: number, board: { readonly x: number; readonly y: number; readonly size: number } | null): void {
    if (!board) {
      this.some(g, () => true)
      return
    }
    this.some(g, (b) => b.kind === "dot" || b.kind === "note")
    g.save()
    g.beginPath()
    g.rect(0, 0, w, h)
    g.rect(board.x, board.y, board.size, board.size)
    g.clip("evenodd")
    this.some(g, (b) => b.kind === "petal" || b.kind === "leaf")
    g.restore()
  }
  private some(g: CanvasRenderingContext2D, which: (b: Bit) => boolean): void {
    for (const b of this.bits) {
      if (!b.on || b.wait > 0 || !which(b)) continue
      const p = b.age / b.life
      g.globalAlpha = p > 0.65 ? (1 - p) / 0.35 : 1
      if (b.kind === "note") {
        drawNote(g, b.x, b.y, b.size, b.color, b.double)
        continue
      }
      g.fillStyle = b.color
      g.beginPath()
      if (b.kind === "dot") g.arc(b.x, b.y, b.size, 0, Math.PI * 2)
      else g.ellipse(b.x, b.y, b.size, b.size * (b.kind === "leaf" ? 0.34 : 0.55) * (0.35 + 0.65 * Math.abs(Math.cos(b.turn * 1.3))), b.turn, 0, Math.PI * 2)
      g.fill()
    }
    g.globalAlpha = 1
  }
}
