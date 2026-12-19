// Bubbles, steam, soot, sparkles, hearts, drops and pearls: short-lived bits
// that make the place feel alive. A fixed pool; the quality governor thins
// them on a slow device.

import { bubble, glow, heart, pearl, soot, sparkle, steam } from "./sprites.ts"

export type Kind = "bubble" | "steam" | "soot" | "sparkle" | "heart" | "drop" | "pearl" | "confetti" | "ring" | "spark"

type P = { kind: Kind; x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; rot: number; spin: number }

const CAP = 420

export class Particles {
  private readonly list: P[] = []
  /** 0..1: the governor's share of particles to make. */
  budget = 1

  get count(): number {
    return this.list.length
  }

  add(kind: Kind, x: number, y: number, vx: number, vy: number, life: number, size: number, color = "#ffffff"): void {
    if (this.list.length >= CAP * this.budget) return
    if (this.budget < 1 && Math.random() > this.budget) return
    this.list.push({ kind, x, y, vx, vy, life, max: life, size, color, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 6 })
  }

  burst(kind: Kind, x: number, y: number, n: number, speed: number, size: number, color = "#ffffff", life = 0.9): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const v = speed * (0.4 + Math.random() * 0.6)
      this.add(kind, x, y, Math.cos(a) * v, Math.sin(a) * v - speed * 0.3, life * (0.7 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.6), color)
    }
  }

  update(dt: number): void {
    const l = this.list
    let w = 0
    for (let i = 0; i < l.length; i++) {
      const p = l[i] as P
      p.life -= dt
      if (p.life <= 0) continue
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.spin * dt
      switch (p.kind) {
        case "drop":
        case "confetti":
        case "pearl":
          p.vy += 520 * dt
          break
        case "steam":
        case "soot":
          p.vx *= 1 - 0.8 * dt
          p.size *= 1 + 0.6 * dt
          break
        case "bubble":
          p.vx += Math.sin(p.life * 7) * 20 * dt
          break
        case "heart":
          p.vx *= 1 - 1.5 * dt
          break
        case "spark":
          // A firework's spark: slows in the air, then droops.
          p.vx *= 1 - 1.8 * dt
          p.vy = p.vy * (1 - 1.8 * dt) + 90 * dt
          break
        default:
          break
      }
      l[w++] = p
    }
    l.length = w
  }

  draw(g: CanvasRenderingContext2D): void {
    for (const p of this.list) {
      const k = p.life / p.max
      const s = p.size
      switch (p.kind) {
        case "bubble":
          g.globalAlpha = Math.min(1, k * 2)
          g.drawImage(bubble(), p.x - s / 2, p.y - s / 2, s, s)
          break
        case "steam":
          g.globalAlpha = k * 0.8
          g.drawImage(steam(), p.x - s / 2, p.y - s / 2, s, s)
          break
        case "soot":
          g.globalAlpha = k * 0.9
          g.drawImage(soot(), p.x - s / 2, p.y - s / 2, s, s)
          break
        case "sparkle":
          g.globalAlpha = Math.min(1, k * 2)
          g.save()
          g.translate(p.x, p.y)
          g.rotate(p.rot * 0.3)
          g.drawImage(sparkle(p.color), -s / 2, -s / 2, s, s)
          g.restore()
          break
        case "heart":
          g.globalAlpha = Math.min(1, k * 2)
          g.drawImage(heart(p.color), p.x - s / 2, p.y - s / 2, s, s)
          break
        case "pearl":
          g.globalAlpha = Math.min(1, k * 3)
          g.drawImage(pearl(), p.x - s / 2, p.y - s / 2, s, s)
          break
        case "drop":
          g.globalAlpha = Math.min(1, k * 2)
          g.fillStyle = p.color
          g.beginPath()
          g.ellipse(p.x, p.y, s * 0.3, s * 0.5, Math.atan2(p.vy, p.vx) + Math.PI / 2, 0, Math.PI * 2)
          g.fill()
          break
        case "confetti":
          g.globalAlpha = Math.min(1, k * 2)
          g.save()
          g.translate(p.x, p.y)
          g.rotate(p.rot)
          g.fillStyle = p.color
          g.fillRect(-s / 2, -s / 4, s, s / 2)
          g.restore()
          break
        case "spark":
          g.globalAlpha = Math.min(1, k * 1.6)
          g.drawImage(glow(p.color), p.x - s, p.y - s, s * 2, s * 2)
          g.fillStyle = "#ffffff"
          g.fillRect(p.x - s * 0.15, p.y - s * 0.15, s * 0.3, s * 0.3)
          break
        case "ring":
          g.globalAlpha = k
          g.strokeStyle = p.color
          g.lineWidth = Math.max(1, s * 0.06 * k)
          g.beginPath()
          g.arc(p.x, p.y, s * (1.2 - k), 0, Math.PI * 2)
          g.stroke()
          break
      }
    }
    g.globalAlpha = 1
  }

  clear(): void {
    this.list.length = 0
  }
}

export { glow }
