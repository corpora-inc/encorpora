// The garden behind the board: sky, sun or moon, far hills, hedges, a gate of
// lattice, and flower beds along the bottom. Painted once for each size and
// garden; the small things that move are drawn over it each frame.

import { Rng } from "../core/rng.ts"
import { drawHead } from "./plant-art.ts"
import { fade, mix, type Theme } from "./themes.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

export function paintScene(g: G, w: number, h: number, t: Theme): void {
  const rng = new Rng(4711)
  const big = Math.max(w, h)
  const unit = Math.min(big / 9, Math.min(w, h) / 4.2)
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, t.sky[0])
  sky.addColorStop(0.5, t.sky[1])
  sky.addColorStop(1, t.sky[2])
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)

  // Sun by day, moon by night, with its light around it.
  const sx = w * 0.8
  const sy = Math.max(unit * 0.5, h * 0.1)
  const glow = g.createRadialGradient(sx, sy, unit * 0.2, sx, sy, unit * 4.2)
  glow.addColorStop(0, fade(t.sun, t.dark ? 0.42 : 0.9))
  glow.addColorStop(1, fade(t.sun, 0))
  g.fillStyle = glow
  g.fillRect(0, 0, w, h)
  g.fillStyle = t.sun
  g.beginPath()
  g.arc(sx, sy, unit * 0.42, 0, TAU)
  g.fill()
  if (t.dark) {
    g.fillStyle = fade(mix(t.sun, t.sky[1], 0.4), 0.6)
    for (const [x, y, r] of [[-0.12, -0.08, 0.09], [0.12, 0.1, 0.07], [0.02, 0.2, 0.05]] as const) {
      g.beginPath()
      g.arc(sx + x * unit, sy + y * unit, r * unit, 0, TAU)
      g.fill()
    }
    g.fillStyle = t.sun
    for (let i = 0; i < 70; i++) {
      g.globalAlpha = 0.25 + rng.next() * 0.6
      g.beginPath()
      g.arc(rng.next() * w, rng.next() * h * 0.55, 0.5 + rng.next() * 1.2, 0, TAU)
      g.fill()
    }
    g.globalAlpha = 1
  } else {
    for (const [cx, cy, s] of [[0.16, 0.1, 1], [0.52, 0.055, 0.7], [0.94, 0.24, 0.85], [0.04, 0.32, 0.75]] as const) cloud(g, cx * w, cy * h, unit * 0.36 * s, fade("#ffffff", 0.72))
  }

  // Hills, further away and paler.
  const ground = h * 0.62
  for (const [i, c] of t.hills.entries()) {
    const base = ground + i * h * 0.11
    const tall = unit * (0.95 - i * 0.18)
    const grad = g.createLinearGradient(0, base - tall, 0, h)
    grad.addColorStop(0, mix(c, t.sky[2], t.dark ? 0.08 : 0.22))
    grad.addColorStop(1, c)
    if (i === 1) for (let k = 0; k < 9; k++) topiary(g, (k + 0.2 + rng.next() * 0.6) * (w / 9), base - tall * 0.42, unit * (0.3 + rng.next() * 0.2), mix(c, t.dark ? "#000000" : "#1f5a3a", 0.14), k % 3)
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w + 12; x += 12) g.lineTo(x, base - tall * (0.5 + 0.32 * Math.sin((x / unit) * (0.55 + i * 0.17) + i * 2.1) + 0.18 * Math.sin((x / unit) * 1.37 + i)))
    g.lineTo(w, h)
    g.fill()
  }

  // Flower beds in the near corners.
  const petals = t.dark ? ["#8a7be0", "#e17aa8", "#e8b45a", "#6fc6d8"] : ["#ff7f9b", "#ffc247", "#8b7bf2", "#ffffff", "#ff9a5c"]
  const near = t.hills[2]
  for (let i = 0; i < Math.round(w / 26) + 10; i++) {
    const side = rng.next()
    const edge = Math.abs(side - 0.5) * 2
    const x = side * w
    const y = h - unit * (0.06 + rng.next() * 0.24 + edge * edge * 0.42)
    const r = unit * (0.045 + rng.next() * 0.05)
    g.strokeStyle = mix(near, t.vine, 0.6)
    g.lineWidth = Math.max(1.2, r * 0.3)
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + r * 0.5, y + unit * 0.2, x - r * 0.3, h + 4)
    g.stroke()
    g.save()
    g.translate(x, y)
    g.rotate(rng.next() - 0.5)
    const petal = rng.pick(petals)
    drawHead(g, rng.pick(["daisy", "tulip", "star", "puff"] as const), r, t.dark ? mix(petal, near, 0.25) : petal, "#ffd45e")
    g.restore()
  }
  for (let i = 0; i < w / 7; i++) {
    const x = i * 7 + rng.next() * 5
    const tall = unit * (0.06 + rng.next() * 0.14)
    g.strokeStyle = mix(near, t.dark ? "#000000" : "#1c5a3a", 0.12 + rng.next() * 0.18)
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(x, h + 2)
    g.quadraticCurveTo(x, h - tall * 0.6, x + (rng.next() - 0.5) * 8, h - tall)
    g.stroke()
  }
}

function cloud(g: G, x: number, y: number, r: number, c: string): void {
  g.fillStyle = c
  g.beginPath()
  g.arc(x - r * 1.1, y + r * 0.2, r * 0.62, 0, TAU)
  g.arc(x - r * 0.25, y - r * 0.18, r * 0.92, 0, TAU)
  g.arc(x + r * 0.85, y + r * 0.08, r * 0.74, 0, TAU)
  g.rect(x - r * 1.1, y + r * 0.1, r * 1.95, r * 0.72)
  g.fill()
}

function topiary(g: G, x: number, y: number, s: number, c: string, kind: number): void {
  g.fillStyle = mix(c, "#5a3a22", 0.5)
  g.fillRect(x - s * 0.05, y - s * 0.4, s * 0.1, s * 1.3)
  g.fillStyle = c
  g.beginPath()
  if (kind === 0) g.ellipse(x, y - s * 0.6, s * 0.4, s * 0.72, 0, 0, TAU)
  else if (kind === 1) {
    g.arc(x, y - s * 0.2, s * 0.42, 0, TAU)
    g.arc(x, y - s * 0.86, s * 0.28, 0, TAU)
  } else {
    g.moveTo(x, y - s * 1.5)
    g.quadraticCurveTo(x + s * 0.2, y - s * 0.6, x + s * 0.46, y + s * 0.1)
    g.lineTo(x - s * 0.46, y + s * 0.1)
    g.quadraticCurveTo(x - s * 0.2, y - s * 0.6, x, y - s * 1.5)
  }
  g.fill()
}

/** A butterfly, wings beating. */
export function drawButterfly(g: G, x: number, y: number, s: number, t: number, a: string, b: string): void {
  const open = 0.35 + 0.65 * Math.abs(Math.sin(t * 7))
  g.save()
  g.translate(x, y)
  g.rotate(Math.sin(t * 1.1) * 0.35)
  for (const side of [-1, 1]) {
    g.save()
    g.scale(side * open, 1)
    g.fillStyle = a
    g.beginPath()
    g.ellipse(s * 0.5, -s * 0.26, s * 0.5, s * 0.38, -0.5, 0, TAU)
    g.fill()
    g.fillStyle = b
    g.beginPath()
    g.ellipse(s * 0.38, s * 0.3, s * 0.34, s * 0.28, 0.5, 0, TAU)
    g.fill()
    g.restore()
  }
  g.fillStyle = "#3a2c3f"
  g.beginPath()
  g.ellipse(0, 0, s * 0.08, s * 0.42, 0, 0, TAU)
  g.fill()
  g.restore()
}

export function drawNote(g: G, x: number, y: number, s: number, c: string, double: boolean): void {
  g.save()
  g.translate(x, y)
  g.scale(s, s)
  g.fillStyle = c
  g.strokeStyle = c
  g.lineWidth = 0.14
  g.lineCap = "round"
  g.beginPath()
  g.ellipse(-0.3, 0.5, 0.3, 0.22, -0.35, 0, TAU)
  if (double) g.ellipse(0.42, 0.34, 0.3, 0.22, -0.35, 0, TAU)
  g.fill()
  g.beginPath()
  g.moveTo(-0.04, 0.42)
  g.lineTo(-0.04, -0.64)
  if (double) {
    g.lineTo(0.68, -0.82)
    g.lineTo(0.68, 0.26)
  } else g.quadraticCurveTo(0.42, -0.5, 0.36, -0.06)
  g.stroke()
  g.restore()
}
