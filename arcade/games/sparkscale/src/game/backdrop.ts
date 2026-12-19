// What stands still: the sky, the mountains, the bathhouse, the geyser
// garden's rocks and the nest cliff. Drawn once per size, mountain and roof
// into bitmaps, then copied each frame.

import { ROOFS, type Palette } from "./theme.ts"
import { glow, mix, withAlpha } from "./sprites.ts"

export type Rect = { x: number; y: number; w: number; h: number }

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas")
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  const g = c.getContext("2d")
  if (!g) throw new Error("sparkscale needs a 2D canvas")
  return [c, g]
}

/** A seeded wobble, so the mountains are the same every time. */
function rnd(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function ridge(g: CanvasRenderingContext2D, w: number, base: number, height: number, color: string, seed: number, peaks: number, snow: string | null): void {
  const r = rnd(seed)
  const pts: [number, number][] = []
  const n = peaks * 2 + 2
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * w
    const up = i % 2 === 1
    pts.push([x + (r() - 0.5) * (w / n) * 0.6, base - (up ? height * (0.55 + r() * 0.45) : height * (0.1 + r() * 0.25))])
  }
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, base + 2000)
  for (const [x, y] of pts) g.lineTo(x, y)
  g.lineTo(w, base + 2000)
  g.closePath()
  g.fill()
  if (snow) {
    g.fillStyle = snow
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = pts[i] as [number, number]
      const [px, py] = pts[i - 1] as [number, number]
      const [nx, ny] = pts[i + 1] as [number, number]
      if (y > py || y > ny) continue
      const k = 0.28
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (nx - x) * k, y + (ny - y) * k)
      g.lineTo(x + (nx - x) * k * 0.5, y + (ny - y) * k * 0.8)
      g.lineTo(x, y + (ny - y) * k * 0.5)
      g.lineTo(x + (px - x) * k * 0.5, y + (py - y) * k * 0.8)
      g.lineTo(x + (px - x) * k, y + (py - y) * k)
      g.closePath()
      g.fill()
    }
  }
}

/** The sky and mountains behind every area, `w`×`h` device pixels. */
export function drawSky(pal: Palette, w: number, h: number, flags: number): HTMLCanvasElement {
  const [c, g] = canvas(w, h)
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, pal.skyTop)
  sky.addColorStop(0.55, pal.skyMid)
  sky.addColorStop(1, pal.skyLow)
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const r = rnd(7)
  // Stars in the upper sky.
  for (let i = 0; i < Math.min(160, (w * h) / 6000); i++) {
    const y = r() * h * 0.5
    g.fillStyle = withAlpha("#ffffff", 0.25 + r() * 0.6 * (1 - y / (h * 0.5)))
    const s = r() < 0.08 ? 2.2 : 1.2
    g.fillRect(r() * w, y, s, s)
  }
  // The moon.
  const m = Math.min(w, h)
  const mx = w * 0.8
  const my = h * 0.14
  g.drawImage(glow(pal.moon), mx - m * 0.25, my - m * 0.25, m * 0.5, m * 0.5)
  g.fillStyle = pal.moon
  g.beginPath()
  g.arc(mx, my, m * 0.055, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = withAlpha(mix(pal.moon, pal.skyMid, 0.4), 0.5)
  g.beginPath()
  g.arc(mx - m * 0.015, my + m * 0.012, m * 0.012, 0, Math.PI * 2)
  g.arc(mx + m * 0.02, my - m * 0.018, m * 0.008, 0, Math.PI * 2)
  g.fill()
  // Mountains, far to near.
  ridge(g, w, h * 0.5, h * 0.3, pal.far, 11, 3, pal.snow ? withAlpha(pal.snow, 0.8) : withAlpha("#ffffff", 0.12))
  // Flags on the far ridge: one for every mountain moved from (the springs' history).
  for (let i = 0; i < Math.min(flags, 14); i++) {
    const fx = w * (0.08 + (i % 7) * 0.13) + (i >= 7 ? w * 0.065 : 0)
    const fy = h * (0.36 + ((i * 37) % 9) / 100)
    g.strokeStyle = withAlpha("#fff6e0", 0.7)
    g.lineWidth = Math.max(1, h * 0.003)
    g.beginPath()
    g.moveTo(fx, fy)
    g.lineTo(fx, fy - h * 0.05)
    g.stroke()
    g.fillStyle = ["#ff7a5a", "#7fd3f5", "#8fe07a", "#ff9ad0", "#c9a8ff"][i % 5] as string
    g.beginPath()
    g.moveTo(fx, fy - h * 0.05)
    g.lineTo(fx + h * 0.03, fy - h * 0.04)
    g.lineTo(fx, fy - h * 0.03)
    g.closePath()
    g.fill()
  }
  ridge(g, w, h * 0.62, h * 0.22, pal.mid, 23, 4, null)
  // A soft haze where the hot springs steam.
  const haze = g.createLinearGradient(0, h * 0.45, 0, h * 0.75)
  haze.addColorStop(0, withAlpha("#ffffff", 0))
  haze.addColorStop(1, withAlpha("#ffffff", 0.12))
  g.fillStyle = haze
  g.fillRect(0, h * 0.45, w, h * 0.3)
  return c
}

/** The bathhouse behind the baths: a long hall with a curved roof and warm windows. Returns where the roof's ridge is. */
export function drawBathhouse(pal: Palette, roof: string, w: number, h: number, top: number, bottom: number, deckTop: number): { canvas: HTMLCanvasElement; ridgeY: number; eaveY: number } {
  const [c, g] = canvas(w, h)
  const colors = ROOFS[roof] ?? (ROOFS["cedar"] as { tile: string; edge: string; trim: string })
  const wallTop = top + (bottom - top) * 0.42
  const left = w * 0.04
  const right = w * 0.96
  // Wall.
  g.fillStyle = mix(pal.deck, "#ffffff", 0.35)
  g.fillRect(left + w * 0.03, wallTop, right - left - w * 0.06, bottom - wallTop)
  g.fillStyle = mix(pal.deckDark, pal.near, 0.3)
  const posts = Math.max(4, Math.round(w / 140))
  for (let i = 0; i <= posts; i++) {
    const x = left + w * 0.03 + ((right - left - w * 0.06) * i) / posts
    g.fillRect(x - w * 0.006, wallTop, w * 0.012, bottom - wallTop)
  }
  // Warm windows.
  for (let i = 0; i < posts; i++) {
    const x0 = left + w * 0.03 + ((right - left - w * 0.06) * i) / posts
    const ww = (right - left - w * 0.06) / posts
    const wy = wallTop + (bottom - wallTop) * 0.22
    const wh = (bottom - wallTop) * 0.42
    g.drawImage(glow(pal.glow), x0 + ww * 0.05, wy - wh * 0.6, ww * 0.9, wh * 2.2)
    g.fillStyle = mix(pal.glow, "#ffffff", 0.35)
    g.fillRect(x0 + ww * 0.22, wy, ww * 0.56, wh)
    g.strokeStyle = mix(pal.deckDark, "#000000", 0.2)
    g.lineWidth = Math.max(1, ww * 0.03)
    g.strokeRect(x0 + ww * 0.22, wy, ww * 0.56, wh)
    g.beginPath()
    g.moveTo(x0 + ww * 0.5, wy)
    g.lineTo(x0 + ww * 0.5, wy + wh)
    g.moveTo(x0 + ww * 0.22, wy + wh / 2)
    g.lineTo(x0 + ww * 0.78, wy + wh / 2)
    g.stroke()
  }
  // Roof: a sweeping curve with turned-up ends.
  const ridgeY = top + (bottom - top) * 0.06
  const eaveY = wallTop + (bottom - top) * 0.04
  g.fillStyle = colors.tile
  g.beginPath()
  g.moveTo(left - w * 0.02, eaveY - (bottom - top) * 0.1)
  g.quadraticCurveTo(left + w * 0.06, eaveY, left + w * 0.14, eaveY)
  g.lineTo(right - w * 0.14, eaveY)
  g.quadraticCurveTo(right - w * 0.06, eaveY, right + w * 0.02, eaveY - (bottom - top) * 0.1)
  g.quadraticCurveTo(right - w * 0.12, ridgeY + (bottom - top) * 0.12, right - w * 0.2, ridgeY)
  g.lineTo(left + w * 0.2, ridgeY)
  g.quadraticCurveTo(left + w * 0.12, ridgeY + (bottom - top) * 0.12, left - w * 0.02, eaveY - (bottom - top) * 0.1)
  g.closePath()
  g.fill()
  // Tile rows.
  g.strokeStyle = withAlpha(colors.edge, 0.55)
  g.lineWidth = Math.max(1, (bottom - top) * 0.012)
  for (let i = 1; i < 4; i++) {
    const y = ridgeY + ((eaveY - ridgeY) * i) / 4
    g.beginPath()
    g.moveTo(left + w * 0.1, y)
    g.lineTo(right - w * 0.1, y)
    g.stroke()
  }
  g.fillStyle = colors.edge
  g.fillRect(left + w * 0.12, eaveY - (bottom - top) * 0.025, right - left - w * 0.24, (bottom - top) * 0.04)
  g.fillStyle = colors.trim
  g.fillRect(left + w * 0.2, ridgeY - (bottom - top) * 0.02, right - left - w * 0.4, (bottom - top) * 0.035)
  // The sign board in the middle of the ridge.
  const sw = Math.min(w * 0.3, (bottom - top) * 1.1)
  const sh = (bottom - top) * 0.16
  g.fillStyle = colors.edge
  g.fillRect(w / 2 - sw / 2, ridgeY + (eaveY - ridgeY) * 0.25, sw, sh)
  g.strokeStyle = colors.trim
  g.lineWidth = Math.max(1, sh * 0.08)
  g.strokeRect(w / 2 - sw / 2, ridgeY + (eaveY - ridgeY) * 0.25, sw, sh)
  // Three steam marks on the sign: ♨-like waves, drawn not written.
  g.strokeStyle = colors.trim
  g.lineWidth = Math.max(1, sh * 0.1)
  for (let i = -1; i <= 1; i++) {
    const x = w / 2 + i * sh * 0.5
    const y0 = ridgeY + (eaveY - ridgeY) * 0.25 + sh * 0.8
    g.beginPath()
    g.moveTo(x, y0)
    g.bezierCurveTo(x - sh * 0.15, y0 - sh * 0.2, x + sh * 0.15, y0 - sh * 0.35, x, y0 - sh * 0.6)
    g.stroke()
  }
  // The deck.
  const deck = g.createLinearGradient(0, deckTop, 0, h)
  deck.addColorStop(0, pal.deck)
  deck.addColorStop(1, pal.deckDark)
  g.fillStyle = deck
  g.fillRect(0, deckTop, w, h - deckTop)
  g.strokeStyle = withAlpha(pal.deckDark, 0.6)
  g.lineWidth = Math.max(1, h * 0.003)
  for (let y = deckTop + h * 0.04; y < h; y += h * 0.045) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(w, y)
    g.stroke()
  }
  g.fillStyle = withAlpha("#ffffff", 0.12)
  g.fillRect(0, deckTop, w, Math.max(1, h * 0.006))
  return { canvas: c, ridgeY, eaveY }
}

/** The geyser garden: rocks, moss and warm pools. */
export function drawGarden(pal: Palette, w: number, h: number, groundTop: number): HTMLCanvasElement {
  const [c, g] = canvas(w, h)
  const r = rnd(41)
  const ground = g.createLinearGradient(0, groundTop, 0, h)
  ground.addColorStop(0, pal.stone)
  ground.addColorStop(1, pal.stoneDark)
  g.fillStyle = ground
  g.beginPath()
  g.moveTo(0, groundTop + h * 0.04)
  for (let i = 0; i <= 8; i++) g.lineTo((i / 8) * w, groundTop + (r() - 0.5) * h * 0.05)
  g.lineTo(w, h)
  g.lineTo(0, h)
  g.closePath()
  g.fill()
  // Pebbles and moss.
  for (let i = 0; i < Math.min(90, w / 6); i++) {
    const x = r() * w
    const y = groundTop + h * 0.03 + r() * (h - groundTop)
    g.fillStyle = r() < 0.3 ? withAlpha("#8fe07a", 0.35) : withAlpha(mix(pal.stone, "#ffffff", r() * 0.4), 0.7)
    g.beginPath()
    g.ellipse(x, y, h * (0.006 + r() * 0.01), h * (0.004 + r() * 0.006), 0, 0, Math.PI * 2)
    g.fill()
  }
  return c
}

/** The nest cliff: a tall rock face with ledges. */
export function drawCliff(pal: Palette, w: number, h: number, top: number): HTMLCanvasElement {
  const [c, g] = canvas(w, h)
  const r = rnd(77)
  const face = g.createLinearGradient(0, top, 0, h)
  face.addColorStop(0, mix(pal.stone, pal.mid, 0.3))
  face.addColorStop(1, pal.stoneDark)
  g.fillStyle = face
  g.beginPath()
  g.moveTo(0, h)
  g.lineTo(0, top + h * 0.06)
  for (let i = 0; i <= 10; i++) g.lineTo((i / 10) * w, top + (r() - 0.3) * h * 0.08)
  g.lineTo(w, h)
  g.closePath()
  g.fill()
  g.strokeStyle = withAlpha(pal.stoneDark, 0.6)
  g.lineWidth = Math.max(1, h * 0.004)
  for (let i = 0; i < 14; i++) {
    const x = r() * w
    const y = top + r() * (h - top)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (r() - 0.5) * w * 0.1, y + h * 0.06)
    g.stroke()
  }
  // Vines.
  for (let i = 0; i < 6; i++) {
    const x = r() * w
    g.strokeStyle = withAlpha("#6fcf6a", 0.5)
    g.lineWidth = Math.max(1, h * 0.006)
    g.beginPath()
    g.moveTo(x, top)
    g.bezierCurveTo(x + w * 0.03, top + h * 0.1, x - w * 0.03, top + h * 0.2, x, top + h * (0.25 + r() * 0.2))
    g.stroke()
  }
  return c
}
