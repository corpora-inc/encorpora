// What flies and spreads: drops, rings on the water, petals, stars, words
// over the pond, and the air of each pond (rain, leaves, fireflies). Pools of
// a fixed size: nothing is made while a frog is in the air.

import type { Air, Theme } from "./themes.ts"
import { star } from "./frogs.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

type Bit = { on: boolean; kind: "drop" | "petal" | "star" | "dust"; x: number; y: number; vx: number; vy: number; g: number; age: number; life: number; size: number; spin: number; turn: number; color: string }
type Ring = { on: boolean; x: number; y: number; r: number; age: number; life: number; color: string; wide: number }
type Word = { on: boolean; text: string; x: number; y: number; age: number; life: number; size: number; color: string }
type Mote = { x: number; y: number; z: number; s: number; p: number }

const BITS = 220
const RINGS = 40

export class Fx {
  calm = false
  /** 1 for all of it, less on a slow device. */
  budget = 1
  private readonly bits: Bit[] = Array.from({ length: BITS }, () => ({ on: false, kind: "drop", x: 0, y: 0, vx: 0, vy: 0, g: 0, age: 0, life: 1, size: 1, spin: 0, turn: 0, color: "#fff" }))
  private readonly rings: Ring[] = Array.from({ length: RINGS }, () => ({ on: false, x: 0, y: 0, r: 0, age: 0, life: 1, color: "#fff", wide: 2 }))
  private readonly words: Word[] = Array.from({ length: 4 }, () => ({ on: false, text: "", x: 0, y: 0, age: 0, life: 1, size: 20, color: "#fff" }))
  private readonly motes: Mote[] = Array.from({ length: 34 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, z: 0.4 + ((i * 0.271) % 1) * 0.6, s: ((i * 0.733) % 1) * TAU, p: (i * 0.149) % 1 }))
  private nextBit = 0
  private nextRing = 0
  private nextWord = 0
  private t = 0

  get busy(): boolean {
    return this.bits.some((b) => b.on) || this.rings.some((r) => r.on) || this.words.some((w) => w.on)
  }

  clear(): void {
    for (const list of [this.bits, this.rings, this.words]) for (const x of list) x.on = false
  }

  ring(x: number, y: number, r: number, color: string, life = 0.8, wide = 2): void {
    const o = this.rings[this.nextRing] as Ring
    this.nextRing = (this.nextRing + 1) % RINGS
    Object.assign(o, { on: true, x, y, r, age: 0, life, color, wide })
  }

  private bit(b: Omit<Bit, "on" | "age">): void {
    const o = this.bits[this.nextBit] as Bit
    this.nextBit = (this.nextBit + 1) % BITS
    Object.assign(o, b, { on: true, age: 0 })
  }

  /** Drops thrown up by a landing or a splash. */
  splash(x: number, y: number, s: number, n: number, color: string): void {
    const count = Math.round(n * this.budget * (this.calm ? 0.4 : 1))
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2
      const v = s * (3 + Math.random() * 5)
      this.bit({ kind: "drop", x: x + (Math.random() - 0.5) * s * 0.7, y, vx: Math.cos(a) * v * 0.7, vy: Math.sin(a) * v, g: s * 17, life: 0.4 + Math.random() * 0.35, size: s * (0.05 + Math.random() * 0.075), spin: 0, turn: 0, color })
    }
  }

  burst(kind: "petal" | "star", x: number, y: number, s: number, n: number, colors: readonly string[]): void {
    const count = Math.round(n * this.budget * (this.calm ? 0.35 : 1))
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU
      const v = s * (1.5 + Math.random() * 5)
      this.bit({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - s * 2.4, g: s * (kind === "petal" ? 4 : 6), life: 0.9 + Math.random() * 0.8, size: s * (0.1 + Math.random() * 0.12), spin: (Math.random() - 0.5) * 9, turn: Math.random() * TAU, color: colors[i % colors.length] as string })
    }
  }

  word(text: string, x: number, y: number, size: number, color = "#ffffff"): void {
    const o = this.words[this.nextWord] as Word
    this.nextWord = (this.nextWord + 1) % this.words.length
    for (const w of this.words) if (w.on && w.age > 0.1) w.age = Math.max(w.age, w.life - 0.18)
    Object.assign(o, { on: true, text, x, y, age: 0, life: 1.15, size, color })
  }

  update(dt: number): void {
    this.t += dt
    for (const b of this.bits) {
      if (!b.on) continue
      b.age += dt
      if (b.age >= b.life) b.on = false
      b.vy += b.g * dt
      if (b.kind === "petal") b.vx *= 1 - dt * 1.6
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.turn += b.spin * dt
    }
    for (const list of [this.rings, this.words]) for (const o of list) {
      if (!o.on) continue
      o.age += dt
      if (o.age >= o.life) o.on = false
    }
  }

  /** Rings lie on the water, under pads. */
  drawRings(g: G): void {
    for (const o of this.rings) {
      if (!o.on) continue
      const k = o.age / o.life
      const ease = 1 - (1 - k) * (1 - k)
      g.globalAlpha = (1 - k) * 0.8
      g.strokeStyle = o.color
      g.lineWidth = o.wide * (1 - k * 0.6)
      g.beginPath()
      g.ellipse(o.x, o.y, o.r * (0.5 + ease * 0.75), o.r * (0.5 + ease * 0.75) * 0.8, 0, 0, TAU)
      g.stroke()
    }
    g.globalAlpha = 1
  }

  drawBits(g: G): void {
    for (const b of this.bits) {
      if (!b.on) continue
      const k = b.age / b.life
      g.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1
      g.fillStyle = b.color
      if (b.kind === "drop") {
        g.beginPath()
        g.arc(b.x, b.y, b.size, 0, TAU)
        g.fill()
      } else if (b.kind === "star") star(g, b.x, b.y, b.size * 1.3, 5)
      else {
        g.beginPath()
        g.ellipse(b.x, b.y, b.size * 1.2, b.size * (0.35 + Math.abs(Math.sin(b.turn)) * 0.4), b.turn, 0, TAU)
        g.fill()
      }
    }
    g.globalAlpha = 1
  }

  drawWords(g: G, width: number): void {
    g.textAlign = "center"
    g.textBaseline = "middle"
    for (const w of this.words) {
      if (!w.on) continue
      const k = w.age / w.life
      const pop = this.calm ? 1 : k < 0.14 ? 0.6 + (k / 0.14) * 0.52 : k < 0.24 ? 1.12 - ((k - 0.14) / 0.1) * 0.12 : 1
      g.globalAlpha = Math.min(1, k < 0.08 ? k / 0.08 : k > 0.75 ? (1 - k) / 0.25 : 1)
      g.font = `900 ${w.size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
      const half = (g.measureText(w.text).width / 2) * 1.12 + 10
      const x = Math.max(half, Math.min(width - half, w.x))
      g.save()
      g.translate(x, w.y - (this.calm ? 0 : k * w.size * 0.7))
      g.scale(pop, pop)
      g.lineJoin = "round"
      g.lineWidth = w.size * 0.26
      g.strokeStyle = "rgba(9, 36, 46, 0.92)"
      g.strokeText(w.text, 0, 0)
      g.fillStyle = w.color
      g.fillText(w.text, 0, 0)
      g.restore()
    }
    g.globalAlpha = 1
  }

  /** The pond's air. Still in calm mode. */
  drawAir(g: G, air: Air, theme: Theme, w: number, h: number, dark: boolean): void {
    const t = this.calm ? 3 : this.t
    const n = Math.round(this.motes.length * this.budget)
    for (let i = 0; i < n; i++) {
      const m = this.motes[i] as Mote
      const wrap = (v: number) => ((v % 1.1) + 1.1) % 1.1 - 0.05
      if (air === "fireflies") {
        if (i > 16) break
        const x = w * (m.x + Math.sin(t * 0.3 * m.z + m.s) * 0.05)
        const y = h * (m.y + Math.cos(t * 0.24 * m.z + m.s * 2) * 0.04)
        const glow = Math.max(0, Math.sin(t * 1.3 + m.s * 3))
        g.fillStyle = "#e8ff8a"
        g.globalAlpha = glow * 0.16
        g.beginPath()
        g.arc(x, y, 9 * m.z, 0, TAU)
        g.fill()
        g.globalAlpha = glow * 0.9
        g.beginPath()
        g.arc(x, y, 1.9 * m.z, 0, TAU)
        g.fill()
      } else if (air === "rain") {
        if (i % 2) {
          // A drop's ring on the water, over and over.
          const k = (t * 0.7 + m.p * 3) % 1
          const turn = Math.floor(t * 0.7 + m.p * 3)
          g.globalAlpha = (1 - k) * 0.5
          g.strokeStyle = theme.shine
          g.lineWidth = 1.3
          g.beginPath()
          const x = w * ((m.x + turn * 0.37) % 1)
          const y = h * ((m.y + turn * 0.23) % 1)
          g.ellipse(x, y, 3 + k * 13, 2 + k * 8, 0, 0, TAU)
          g.stroke()
        } else {
          const y = h * wrap(m.y + t * (1.1 + m.z * 0.5))
          const x = w * wrap(m.x - t * 0.06)
          g.globalAlpha = 0.3
          g.strokeStyle = theme.shine
          g.lineWidth = 1.2
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x - 2, y + 13 * m.z)
          g.stroke()
        }
      } else if (air === "bubbles") {
        const y = h * wrap(m.y - t * 0.035 * m.z)
        const x = w * (m.x + Math.sin(t * 0.8 + m.s) * 0.012)
        g.globalAlpha = 0.45
        g.strokeStyle = theme.shine
        g.lineWidth = 1.2
        g.beginPath()
        g.arc(x, y, 1.6 + 3.6 * m.z * m.p, 0, TAU)
        g.stroke()
      } else {
        const fall = air === "snow" ? 0.05 : air === "motes" || air === "aurora" ? -0.012 : 0.035
        const x = w * wrap(m.x + Math.sin(t * 0.5 + m.s) * 0.03 + t * (air === "leaves" ? 0.014 : 0.006))
        const y = h * wrap(m.y + t * fall * m.z)
        g.globalAlpha = air === "motes" || air === "aurora" ? 0.35 + 0.3 * Math.sin(t + m.s) : 0.8
        if (i > 20 && air !== "snow") break
        g.fillStyle = air === "petals" ? (i % 2 ? theme.bloom[0] : theme.bloom[1]) : air === "leaves" ? (["#e8743b", "#f2b13f", "#c9482f"][i % 3] as string) : air === "aurora" && dark ? "#b8ffe2" : "#ffffff"
        g.beginPath()
        if (air === "petals" || air === "leaves") g.ellipse(x, y, 4.6 * m.z, 2.4 * m.z * (0.5 + Math.abs(Math.sin(t + m.s)) * 0.5), t * 0.7 + m.s, 0, TAU)
        else g.arc(x, y, (air === "snow" ? 2.4 : 1.6) * m.z, 0, TAU)
        g.fill()
      }
    }
    g.globalAlpha = 1
  }
}
