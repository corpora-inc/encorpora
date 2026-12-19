// What lies behind a level, drawn once per world and screen size: the sky
// with its stars, moon or aurora, and two strips of hills with giant
// mushrooms and lantern trees that scroll slower than the world.

import { type Look, PALETTES, type Palette } from "./theme.ts"

export type Backdrop = {
  readonly look: Look
  readonly sky: HTMLCanvasElement
  /** Tileable strips, far then near, each `strip.height` tall, drawn with their bottom on the horizon. */
  readonly strips: readonly { readonly canvas: HTMLCanvasElement; readonly factor: number; readonly rise: number }[]
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas")
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  const g = c.getContext("2d")
  if (!g) throw new Error("glowvine needs a 2D canvas")
  return [c, g]
}

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The sky at the canvas's pixel size. */
function makeSky(p: Palette, w: number, h: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(w, h)
  const grad = g.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, p.sky[0])
  grad.addColorStop(0.62, p.sky[1])
  grad.addColorStop(1, p.sky[2])
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  const rand = rng(seed)
  const unit = Math.min(w, h)
  // Stars, more toward the top.
  const n = Math.round(((w * h) / 2600) * p.stars)
  for (let i = 0; i < n; i++) {
    const x = rand() * w
    const y = rand() ** 1.7 * h * 0.75
    const s = (0.4 + rand() * 1.2) * Math.max(1, unit / 500)
    g.globalAlpha = (0.35 + rand() * 0.65) * (1 - y / (h * 0.8))
    g.fillStyle = rand() < 0.15 ? "#ffe9b0" : "#ffffff"
    g.beginPath()
    g.arc(x, y, s, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
  if (p.aurora) {
    for (let band = 0; band < 3; band++) {
      const baseY = h * (0.18 + band * 0.09)
      const color = band === 1 ? "rgba(120, 255, 210, 0.16)" : "rgba(190, 140, 255, 0.14)"
      g.fillStyle = color
      g.beginPath()
      g.moveTo(0, baseY)
      for (let x = 0; x <= w; x += w / 24) g.lineTo(x, baseY + Math.sin(x / (w / 5) + band * 2) * h * 0.05)
      for (let x = w; x >= 0; x -= w / 24) g.lineTo(x, baseY + h * 0.1 + Math.sin(x / (w / 4) + band) * h * 0.04)
      g.closePath()
      g.fill()
    }
  }
  if (p.moon) {
    const mx = w * 0.78
    const my = h * 0.2
    const mr = unit * 0.07
    const halo = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 5)
    halo.addColorStop(0, "rgba(255, 245, 220, 0.35)")
    halo.addColorStop(1, "rgba(255, 245, 220, 0)")
    g.fillStyle = halo
    g.fillRect(mx - mr * 5, my - mr * 5, mr * 10, mr * 10)
    g.fillStyle = p.moon
    g.beginPath()
    g.arc(mx, my, mr, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "rgba(0, 0, 0, 0.06)"
    g.beginPath()
    g.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.22, 0, Math.PI * 2)
    g.arc(mx + mr * 0.35, my + mr * 0.25, mr * 0.15, 0, Math.PI * 2)
    g.fill()
  }
  // A warm glow at the horizon.
  const low = g.createLinearGradient(0, h * 0.6, 0, h)
  low.addColorStop(0, "rgba(255, 255, 255, 0)")
  low.addColorStop(1, `${p.mistGlow}55`)
  g.fillStyle = low
  g.fillRect(0, h * 0.6, w, h * 0.4)
  return c
}

/** A strip of hills with giant mushrooms and round trees, tileable left to right. */
function makeStrip(p: Palette, w: number, h: number, color: string, seed: number, tall: number): HTMLCanvasElement {
  const [c, g] = canvas(w, h)
  const rand = rng(seed)
  g.fillStyle = color
  // Rolling hills that meet themselves at the edges.
  g.beginPath()
  g.moveTo(0, h)
  const k1 = 2 + Math.floor(rand() * 2)
  const k2 = 5 + Math.floor(rand() * 3)
  const ph = rand() * Math.PI * 2
  for (let x = 0; x <= w; x += w / 64) {
    const t = (x / w) * Math.PI * 2
    const y = h * (0.62 - 0.16 * Math.sin(t * k1 + ph) - 0.06 * Math.sin(t * k2 + ph * 2))
    g.lineTo(x, y)
  }
  g.lineTo(w, h)
  g.closePath()
  g.fill()
  // Giant mushrooms and lantern trees, kept away from the seam.
  const count = 5 + Math.floor(rand() * 3)
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.2 + rand() * 0.6) / count) * w
    const t = (x / w) * Math.PI * 2
    const ground = h * (0.62 - 0.16 * Math.sin(t * k1 + ph) - 0.06 * Math.sin(t * k2 + ph * 2))
    const size = h * tall * (0.6 + rand() * 0.5)
    if (rand() < 0.55) {
      // A mushroom: stem and a domed cap.
      const sw = size * 0.12
      g.fillRect(x - sw / 2, ground - size, sw, size)
      g.beginPath()
      g.ellipse(x, ground - size, size * 0.42, size * 0.26, 0, Math.PI, 0)
      g.closePath()
      g.fill()
    } else {
      // A round tree on a thin trunk.
      g.fillRect(x - size * 0.03, ground - size * 0.8, size * 0.06, size * 0.8)
      g.beginPath()
      g.arc(x, ground - size * 0.85, size * 0.28, 0, Math.PI * 2)
      g.arc(x - size * 0.2, ground - size * 0.72, size * 0.2, 0, Math.PI * 2)
      g.arc(x + size * 0.22, ground - size * 0.74, size * 0.19, 0, Math.PI * 2)
      g.fill()
    }
    // Tiny lights on the far hills.
    if (rand() < 0.7) {
      g.save()
      g.fillStyle = p.firefly
      g.globalAlpha = 0.7
      g.beginPath()
      g.arc(x + size * 0.1, ground - size * 0.5, Math.max(1, h * 0.006), 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
  }
  return c
}

export function makeBackdrop(look: Look, w: number, h: number): Backdrop {
  const p = PALETTES[look]
  const seed = look === "meadow" ? 11 : look === "falls" ? 23 : 37
  const sh = h * 0.55
  return {
    look,
    sky: makeSky(p, w, h, seed),
    strips: [
      { canvas: makeStrip(p, Math.max(w, h) * 1.6, sh, p.far, seed + 1, 0.55), factor: 0.12, rise: 0.06 },
      { canvas: makeStrip(p, Math.max(w, h) * 1.3, sh * 0.8, p.near, seed + 2, 0.5), factor: 0.3, rise: 0.12 },
    ],
  }
}
