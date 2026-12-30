// What bursts and floats: shards and the splash of the child's choosing,
// ripples, numbers that rise, and freed friends swimming off to the cove.
// Particles live in flat arrays with a hard cap that the quality governor
// lowers on a slow device.

import type { Species } from "../core/creatures.ts"
import { drawCreature } from "./creatures-art.ts"

type Ctx = CanvasRenderingContext2D

export type SplashKind = "bubbles" | "sparkle" | "fish" | "petals" | "snow" | "embers" | "gold" | "rainbow"

const CAP = 700
const SHARD = 0
const BUBBLE = 1
const SPARK = 2
const FISH = 3
const PETAL = 4

const RAINBOW = ["#ff6f7a", "#ffb13b", "#ffe55c", "#6fe08a", "#5cc8ff", "#9a7bff"]

type Float = { text: string; x: number; y: number; t: number; life: number; color: string; size: number; big: boolean; key: string; wide: number }

/** A big word waits for the one showing to reach this share of its life (when it starts to fade). */
const BIG_TURN = 0.7
type Ripple = { x: number; y: number; t: number; life: number; r: number; color: string }
type Flyer = { sp: Species; x0: number; y0: number; x1: number; y1: number; t: number; life: number; r: number }

export class Fx {
  /** 0..1: the governor's share of particles. */
  budget = 1
  calm = false
  private n = 0
  private readonly x = new Float32Array(CAP)
  private readonly y = new Float32Array(CAP)
  private readonly vx = new Float32Array(CAP)
  private readonly vy = new Float32Array(CAP)
  private readonly life = new Float32Array(CAP)
  private readonly max = new Float32Array(CAP)
  private readonly size = new Float32Array(CAP)
  private readonly rot = new Float32Array(CAP)
  private readonly kind = new Uint8Array(CAP)
  private readonly color: string[] = new Array(CAP).fill("#fff")
  private floats: Float[] = []
  private ripples: Ripple[] = []
  private flyers: Flyer[] = []
  /** Calls when a flyer lands (for the counter's bump). */
  onLand: ((sp: Species) => void) | null = null

  get busy(): boolean {
    return this.n > 0 || this.floats.length > 0 || this.ripples.length > 0 || this.flyers.length > 0
  }

  /** Friends swimming off. */
  get flying(): number {
    return this.flyers.length
  }

  clear(): void {
    this.n = 0
    this.floats = []
    this.ripples = []
    this.flyers = []
  }

  private add(kind: number, x: number, y: number, vx: number, vy: number, life: number, size: number, color: string): void {
    const cap = Math.floor(CAP * this.budget)
    if (this.n >= cap) return
    const i = this.n++
    this.kind[i] = kind
    this.x[i] = x
    this.y[i] = y
    this.vx[i] = vx
    this.vy[i] = vy
    this.life[i] = life
    this.max[i] = life
    this.size[i] = size
    this.rot[i] = Math.random() * 6.28
    this.color[i] = color
  }

  /** A tile bursting: shards of its colour and the child's splash. */
  burst(x: number, y: number, c: number, color: string, splash: SplashKind, power = 1): void {
    const k = this.calm ? 0.35 : 1
    const shards = Math.round(5 * k * power)
    for (let i = 0; i < shards; i++) {
      const a = Math.random() * Math.PI * 2
      const s = c * (2 + Math.random() * 4) * power
      this.add(SHARD, x, y, Math.cos(a) * s, Math.sin(a) * s - c * 2, 0.5 + Math.random() * 0.35, c * (0.08 + Math.random() * 0.1), color)
    }
    const extra = Math.round(4 * k * power)
    for (let i = 0; i < extra; i++) {
      const a = Math.random() * Math.PI * 2
      const s = c * (1 + Math.random() * 3)
      switch (splash) {
        case "bubbles":
          this.add(BUBBLE, x + (Math.random() - 0.5) * c * 0.6, y, (Math.random() - 0.5) * c, -c * (1.5 + Math.random() * 2.5), 0.9 + Math.random() * 0.6, c * (0.06 + Math.random() * 0.1), "#ffffff")
          break
        case "sparkle":
          this.add(SPARK, x, y, Math.cos(a) * s, Math.sin(a) * s, 0.6 + Math.random() * 0.4, c * (0.1 + Math.random() * 0.12), Math.random() < 0.5 ? "#fff6c0" : "#ffffff")
          break
        case "fish":
          if (i % 2 === 0) this.add(FISH, x, y, Math.cos(a) * s * 1.6, Math.sin(a) * s * 1.6, 0.8 + Math.random() * 0.4, c * 0.16, RAINBOW[(i + 4) % RAINBOW.length] as string)
          else this.add(BUBBLE, x, y, (Math.random() - 0.5) * c, -c * 2, 0.8, c * 0.07, "#ffffff")
          break
        case "petals":
          this.add(PETAL, x, y, Math.cos(a) * s, Math.sin(a) * s - c, 1 + Math.random() * 0.5, c * (0.1 + Math.random() * 0.07), Math.random() < 0.5 ? "#ffb8d8" : "#ffe0ee")
          break
        case "embers":
          this.add(SPARK, x, y, Math.cos(a) * s * 0.8, Math.sin(a) * s * 0.8 - c * 1.4, 0.8 + Math.random() * 0.6, c * (0.06 + Math.random() * 0.09), Math.random() < 0.5 ? "#7affd8" : "#ff9ad5")
          break
        case "gold":
          if (i % 2 === 0) this.add(SPARK, x, y, Math.cos(a) * s, Math.sin(a) * s, 0.7 + Math.random() * 0.5, c * (0.09 + Math.random() * 0.1), "#ffe27a")
          else this.add(SHARD, x, y, Math.cos(a) * s * 1.2, Math.sin(a) * s * 1.2 - c, 0.7 + Math.random() * 0.4, c * (0.05 + Math.random() * 0.06), "#ffc83a")
          break
        case "snow":
          this.add(PETAL, x, y, Math.cos(a) * s * 0.7, Math.sin(a) * s * 0.5 - c * 0.6, 1.2 + Math.random() * 0.6, c * (0.05 + Math.random() * 0.06), Math.random() < 0.5 ? "#ffffff" : "#cfeeff")
          break
        case "rainbow":
          this.add(SHARD, x, y, Math.cos(a) * s * 1.3, Math.sin(a) * s * 1.3 - c, 0.7 + Math.random() * 0.4, c * (0.08 + Math.random() * 0.08), RAINBOW[i % RAINBOW.length] as string)
          break
      }
    }
  }

  /** Dust and bubbles where a piece lands. */
  thud(x: number, y: number, c: number): void {
    if (this.calm) return
    for (let i = 0; i < 3; i++) this.add(BUBBLE, x + (Math.random() - 0.5) * c, y, (Math.random() - 0.5) * c, -c * (0.8 + Math.random()), 0.6, c * (0.05 + Math.random() * 0.05), "#ffffff")
  }

  ripple(x: number, y: number, r: number, color = "rgba(255,255,255,0.8)", life = 0.5): void {
    this.ripples.push({ x, y, t: 0, life: this.calm ? life * 0.6 : life, r, color })
  }

  /** A word that rises and fades. One with a `key` replaces the last with that key, so they never pile up. */
  /**
   * A word that rises and fades. A big one is a headline: one shows at a
   * time, so a new one waits for the one showing to start fading, and a
   * keyed one replaces the last of its key. `wide`: the most width it may
   * take; a longer word is drawn smaller.
   */
  float(text: string, x: number, y: number, color: string, size: number, big = false, key = "", wide = 0): void {
    if (key) this.floats = this.floats.filter((f) => f.key !== key)
    let wait = 0
    if (big) for (const f of this.floats) if (f.big) wait = Math.max(wait, f.life * BIG_TURN - f.t)
    this.floats.push({ text, x, y, t: -wait, life: big ? 1.3 : 0.95, color, size, big, key, wide })
  }

  fly(sp: Species, x0: number, y0: number, x1: number, y1: number, r: number): void {
    this.flyers.push({ sp, x0, y0, x1, y1, t: 0, life: this.calm ? 0.6 : 1.25, r })
  }

  update(dt: number, gravity: number): void {
    let w = 0
    for (let i = 0; i < this.n; i++) {
      const life = (this.life[i] as number) - dt
      if (life <= 0) continue
      const k = this.kind[i] as number
      let vx = this.vx[i] as number
      let vy = this.vy[i] as number
      if (k === SHARD || k === PETAL) vy += gravity * dt * (k === PETAL ? 0.15 : 1)
      if (k === BUBBLE) {
        vx += Math.sin(life * 9 + i) * gravity * 0.02 * dt
        vy -= gravity * 0.05 * dt
      }
      const drag = k === SPARK || k === FISH ? 0.9 : 0.985
      vx *= drag ** (dt * 60)
      vy *= drag ** (dt * 60)
      this.x[w] = (this.x[i] as number) + vx * dt
      this.y[w] = (this.y[i] as number) + vy * dt
      this.vx[w] = vx
      this.vy[w] = vy
      this.life[w] = life
      this.max[w] = this.max[i] as number
      this.size[w] = this.size[i] as number
      this.rot[w] = (this.rot[i] as number) + dt * 6
      this.kind[w] = k
      this.color[w] = this.color[i] as string
      w++
    }
    this.n = w
    for (const f of this.floats) f.t += dt
    this.floats = this.floats.filter((f) => f.t < f.life)
    for (const r of this.ripples) r.t += dt
    this.ripples = this.ripples.filter((r) => r.t < r.life)
    for (const f of this.flyers) {
      f.t += dt
      if (f.t >= f.life) this.onLand?.(f.sp)
    }
    this.flyers = this.flyers.filter((f) => f.t < f.life)
  }

  draw(g: Ctx, time: number): void {
    for (const r of this.ripples) {
      const p = r.t / r.life
      g.strokeStyle = r.color
      g.globalAlpha = 1 - p
      g.lineWidth = Math.max(1, r.r * 0.12 * (1 - p))
      g.beginPath()
      g.arc(r.x, r.y, r.r * (0.3 + p), 0, Math.PI * 2)
      g.stroke()
    }
    g.globalAlpha = 1
    for (let i = 0; i < this.n; i++) {
      const a = Math.min(1, (this.life[i] as number) / ((this.max[i] as number) * 0.5))
      const x = this.x[i] as number
      const y = this.y[i] as number
      const s = this.size[i] as number
      g.globalAlpha = a
      switch (this.kind[i]) {
        case SHARD:
          g.fillStyle = this.color[i] as string
          g.save()
          g.translate(x, y)
          g.rotate(this.rot[i] as number)
          g.fillRect(-s, -s * 0.6, s * 2, s * 1.2)
          g.restore()
          break
        case BUBBLE:
          g.strokeStyle = "rgba(255,255,255,0.9)"
          g.lineWidth = Math.max(1, s * 0.3)
          g.beginPath()
          g.arc(x, y, s, 0, Math.PI * 2)
          g.stroke()
          break
        case SPARK: {
          g.fillStyle = this.color[i] as string
          const r = s * (0.6 + 0.4 * Math.sin((this.rot[i] as number) * 2))
          g.beginPath()
          g.moveTo(x, y - r * 2)
          g.quadraticCurveTo(x, y, x + r * 2, y)
          g.quadraticCurveTo(x, y, x, y + r * 2)
          g.quadraticCurveTo(x, y, x - r * 2, y)
          g.quadraticCurveTo(x, y, x, y - r * 2)
          g.fill()
          break
        }
        case FISH: {
          const ang = Math.atan2(this.vy[i] as number, this.vx[i] as number)
          g.fillStyle = this.color[i] as string
          g.save()
          g.translate(x, y)
          g.rotate(ang)
          g.beginPath()
          g.ellipse(0, 0, s * 1.4, s * 0.7, 0, 0, Math.PI * 2)
          g.moveTo(-s * 1.1, 0)
          g.lineTo(-s * 2, -s * 0.7)
          g.lineTo(-s * 2, s * 0.7)
          g.closePath()
          g.fill()
          g.restore()
          break
        }
        case PETAL:
          g.fillStyle = this.color[i] as string
          g.save()
          g.translate(x, y)
          g.rotate(this.rot[i] as number)
          g.beginPath()
          g.ellipse(0, 0, s * 1.3, s * 0.6, 0, 0, Math.PI * 2)
          g.fill()
          g.restore()
          break
      }
    }
    g.globalAlpha = 1
    for (const f of this.flyers) {
      const p = Math.min(1, f.t / f.life)
      // Up out of the sand with a happy spin, then off in an arc to the cove.
      const up = Math.min(1, p / 0.35)
      const go = Math.max(0, (p - 0.35) / 0.65)
      const ease = go * go * (3 - 2 * go)
      const hop = Math.sin(up * Math.PI * 0.5) * f.r * 2.2
      const x = f.x0 + (f.x1 - f.x0) * ease
      const y = f.y0 - hop * (1 - ease) + (f.y1 - f.y0) * ease - Math.sin(ease * Math.PI) * f.r * 3
      const scale = (0.6 + up * 0.6) * (1 - ease * 0.55)
      g.save()
      g.translate(x, y)
      g.rotate(up < 1 ? up * Math.PI * 2 : Math.sin(time * 10) * 0.12)
      drawCreature(g, f.sp, 0, 0, f.r * scale, "happy", time)
      g.restore()
    }
    for (const f of this.floats) {
      if (f.t < 0) continue
      const p = f.t / f.life
      const pop = f.big ? Math.min(1, p * 6) : 1
      let scale = f.big ? 0.6 + 0.55 * pop - 0.15 * Math.max(0, p - 0.2) : 1
      g.globalAlpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1
      g.font = `900 ${Math.round(f.size * scale)}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
      if (f.wide > 0) {
        const w = g.measureText(f.text).width
        if (w > f.wide) {
          scale *= f.wide / w
          g.font = `900 ${Math.round(f.size * scale)}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
        }
      }
      g.textAlign = "center"
      g.textBaseline = "middle"
      const y = f.y - p * f.size * (f.big ? 0.8 : 1.6)
      g.lineWidth = Math.max(2, f.size * scale * 0.16)
      g.strokeStyle = "rgba(10, 30, 60, 0.75)"
      g.lineJoin = "round"
      g.strokeText(f.text, f.x, y)
      g.fillStyle = f.color
      g.fillText(f.text, f.x, y)
    }
    g.globalAlpha = 1
  }
}
