// Juice: particles, rings and words that pop up, in world space so they sit
// in the arena. Drawing only: nothing here touches the round.

import { star } from "./art.ts"
import { ellipseAt } from "./theme.ts"
import { project, TILT, type View } from "./view.ts"

type Kind = "spark" | "drop" | "dust" | "bit" | "confetti" | "star"

type Particle = { kind: Kind; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; color: string; spin: number }
type Ring = { x: number; y: number; r: number; grow: number; life: number; max: number; color: string; width: number }
type Word = { text: string; x: number; y: number; z: number; life: number; max: number; color: string; size: number; big: boolean; tell: boolean }
type Pow = { x: number; y: number; z: number; size: number; life: number; max: number; color: string; spin: number }

const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif'

export class Fx {
  private particles: Particle[] = []
  private rings: Ring[] = []
  private words: Word[] = []
  private pows: Pow[] = []
  /** A white flash over everything (a pin), 0 to 1; never with reduced motion. */
  flash = 0
  /** Words stay below this (the HUD's strip). */
  top = 0
  /** 0..1: fewer particles on a slow device or with reduced motion. */
  budget = 1
  calm = false
  private seed = 1

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  clear(): void {
    this.particles = []
    this.rings = []
    this.words = []
    this.pows = []
    this.flash = 0
  }

  /** A comic starburst behind a big word: the shape of a hit. */
  pow(x: number, y: number, z: number, size: number, color: string, life = 0.5): void {
    if (this.pows.length > 6) this.pows.shift()
    this.pows.push({ x, y, z, size, life, max: life, color, spin: this.rand() * 6 })
  }

  burst(kind: Kind, x: number, y: number, z: number, n: number, colors: readonly string[], speed = 3, up = 4): void {
    const count = Math.max(1, Math.round(n * this.budget * (this.calm ? 0.4 : 1)))
    for (let i = 0; i < count && this.particles.length < 600; i++) {
      const a = this.rand() * Math.PI * 2
      const s = speed * (0.4 + this.rand() * 0.8)
      const max = kind === "confetti" ? 1.6 + this.rand() : kind === "dust" ? 0.5 + this.rand() * 0.3 : 0.6 + this.rand() * 0.5
      this.particles.push({
        kind,
        x,
        y,
        z,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        vz: up * (0.5 + this.rand() * 0.8),
        life: max,
        max,
        size: kind === "confetti" ? 0.12 : kind === "dust" ? 0.18 + this.rand() * 0.12 : kind === "star" ? 0.16 : 0.1 + this.rand() * 0.08,
        color: colors[Math.floor(this.rand() * colors.length)] as string,
        spin: this.rand() * 6,
      })
    }
  }

  ring(x: number, y: number, r: number, grow: number, color: string, life = 0.45, width = 3): void {
    if (this.calm && grow > 6) return
    this.rings.push({ x, y, r, grow, life, max: life, color, width })
  }

  /** `tell`: it warns of what is coming, and no other word may take its place. */
  word(text: string, x: number, y: number, z: number, color = "#ffffff", big = false, life = 1, tell = false): void {
    if (this.words.length > 12) this.words.shift()
    this.words.push({ text, x, y, z, life, max: life, color, size: big ? 1 : 0.62, big, tell })
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt
      p.vz -= (p.kind === "confetti" ? 4 : p.kind === "dust" ? -0.5 : 14) * dt
      if (p.kind === "confetti") {
        p.vx *= 1 - 1.6 * dt
        p.vy *= 1 - 1.6 * dt
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (p.z < 0 && p.kind !== "dust") {
        p.z = 0
        p.vz = -p.vz * 0.3
        p.vx *= 0.5
        p.vy *= 0.5
      }
      p.spin += dt * 8
    }
    this.particles = this.particles.filter((p) => p.life > 0)
    for (const r of this.rings) {
      r.life -= dt
      r.r += r.grow * dt
    }
    this.rings = this.rings.filter((r) => r.life > 0)
    for (const w of this.words) {
      w.life -= dt
      w.z += dt * (w.big ? 0.6 : 1.2)
    }
    this.words = this.words.filter((w) => w.life > 0)
    for (const p of this.pows) p.life -= dt
    this.pows = this.pows.filter((p) => p.life > 0)
    this.flash = Math.max(0, this.flash - dt * 6)
  }

  /** Floor-level effects: rings. Drawn under the critters. */
  drawFloor(g: CanvasRenderingContext2D, v: View): void {
    for (const r of this.rings) {
      const [px, py] = project(v, r.x, r.y)
      g.globalAlpha = Math.max(0, r.life / r.max)
      g.strokeStyle = r.color
      g.lineWidth = r.width
      ellipseAt(g, px, py, r.r * v.scale, r.r * v.scale * TILT)
      g.stroke()
    }
    g.globalAlpha = 1
  }

  /** Everything in the air, over the critters. */
  drawAir(g: CanvasRenderingContext2D, v: View): void {
    const s = v.scale
    for (const p of this.particles) {
      const [px, py] = project(v, p.x, p.y, p.z)
      const a = Math.min(1, p.life / (p.max * 0.35))
      g.globalAlpha = a
      g.fillStyle = p.color
      const size = p.size * s
      if (p.kind === "confetti") {
        g.save()
        g.translate(px, py)
        g.rotate(p.spin)
        g.fillRect(-size / 2, -size / 4, size, size / 2 * Math.abs(Math.cos(p.spin)) + 1)
        g.restore()
      } else if (p.kind === "star" || p.kind === "spark") {
        star(g, px, py, size, size * 0.42, p.kind === "spark" ? 4 : 5, p.spin)
        g.fill()
      } else if (p.kind === "dust") {
        g.globalAlpha = a * 0.5
        ellipseAt(g, px, py, size * (1.4 - p.life / p.max * 0.4), size * 0.8)
        g.fill()
      } else {
        ellipseAt(g, px, py, size, size * 0.9)
        g.fill()
      }
    }
    g.globalAlpha = 1
    this.drawWords(g, v)
  }

  /** Starbursts: behind what stands, so the hit critters show in front of them. */
  drawPows(g: CanvasRenderingContext2D, v: View): void {
    const s = v.scale
    for (const p of this.pows) {
      const [px, py] = project(v, p.x, p.y, p.z)
      const t = 1 - p.life / p.max
      const grow = t < 0.2 ? 0.5 + (t / 0.2) * 0.7 : 1.2 - (t - 0.2) * 0.25
      const r = p.size * s * grow
      g.globalAlpha = Math.min(1, (p.life / p.max) * 2.2)
      g.fillStyle = p.color
      star(g, px, py, r, r * 0.55, 11, p.spin)
      g.fill()
      g.lineWidth = Math.max(2, r * 0.06)
      g.strokeStyle = "rgba(30,20,50,0.85)"
      g.stroke()
      g.fillStyle = "#ffffff"
      star(g, px, py, r * 0.62, r * 0.36, 11, p.spin + 0.15)
      g.fill()
    }
    g.globalAlpha = 1
  }

  private drawWords(g: CanvasRenderingContext2D, v: View): void {
    const s = v.scale
    g.textAlign = "center"
    g.textBaseline = "middle"
    const placed: { readonly w: Word; readonly px: number; readonly py: number; readonly size: number }[] = []
    const boxes: { readonly l: number; readonly r: number; readonly t: number; readonly b: number }[] = []
    // A warning first, what was won or lost, the big ones, then the newest: one that would lie on another is let go.
    const rank = (w: Word) => (w.tell ? 3 : /^[+-]\d/.test(w.text) ? 2 : w.big ? 1 : 0)
    for (const w of this.words.toReversed().sort((a, b) => rank(b) - rank(a))) {
      const [wx, wy] = project(v, w.x, w.y, w.z)
      const size = Math.max(13, Math.min(w.big ? 42 : 30, s * w.size * 0.85))
      g.font = `900 ${size}px ${FONT}`
      // A word never runs off the screen's edge.
      const half = g.measureText(w.text).width / 2 + size * 0.2
      const px = Math.max(half + 4, Math.min(v.width - half - 4, wx))
      const py = Math.max(this.top + size, Math.min(v.height - size, wy))
      const box = { l: px - half, r: px + half, t: py - size * 0.5, b: py + size * 0.5 }
      if (rank(w) < 2 && boxes.some((o) => o.l < box.r && o.r > box.l && o.t < box.b && o.b > box.t)) {
        w.life = 0
        continue
      }
      boxes.push(box)
      placed.push({ w, px, py, size })
    }
    for (const { w, px, py, size: full } of placed.reverse()) {
      const t = 1 - w.life / w.max
      const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.5 : t < 0.25 ? 1.1 - ((t - 0.15) / 0.1) * 0.1 : 1
      const size = full * pop
      g.globalAlpha = Math.min(1, w.life / (w.max * 0.3))
      g.font = `900 ${size}px ${FONT}`
      g.lineWidth = Math.max(3, size * 0.22)
      g.strokeStyle = "rgba(30,20,50,0.85)"
      g.strokeText(w.text, px, py)
      g.fillStyle = w.color
      g.fillText(w.text, px, py)
    }
    g.globalAlpha = 1
    if (this.flash > 0 && !this.calm) {
      g.fillStyle = `rgba(255,252,235,${this.flash * 0.45})`
      g.fillRect(0, 0, v.width, v.height)
    }
  }

  get busy(): boolean {
    return this.particles.length > 0 || this.rings.length > 0 || this.words.length > 0 || this.pows.length > 0
  }
}
