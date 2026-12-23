// What lies behind a course, drawn once per place and screen size: a sky
// with its stars, moon, northern lights or comets, and three strips of land,
// the furthest nearly sky, each with what grows there: giant mushrooms in the
// meadow, falls and lantern trees, crystals, dandelions, snapdragons, red
// arches, snowy pines, floating islands. The strips scroll slower than the
// world and meet themselves without a seam: everything on one is drawn again
// a strip's width to either side, and nothing is taller than the strip.

import { type Look, PALETTES, type Palette } from "./theme.ts"

export type Strip = { readonly canvas: HTMLCanvasElement; /** Share of the world's speed. */ readonly factor: number; readonly foot: string }
export type Backdrop = {
  readonly look: Look
  readonly sky: HTMLCanvasElement
  /** Furthest first. Each is drawn with its foot at the bottom of the screen. */
  readonly strips: readonly Strip[]
}

/** A strip's height, as a share of the screen's. */
export const STRIP_TALL = 0.62

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

function canvas(w: number, h: number): [HTMLCanvasElement, G] {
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

const channel = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
/** Colour `a` turned `t` of the way to `b`. Both `#rrggbb`. */
export function mix(a: string, b: string, t: number): string {
  const part = (i: number) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t).toString(16).padStart(2, "0")
  return `#${part(0)}${part(1)}${part(2)}`
}

// ─── The sky ─────────────────────────────────────────────────────────────────

function makeSky(p: Palette, look: Look, w: number, h: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(w, h)
  const grad = g.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, p.sky[0])
  grad.addColorStop(0.55, p.sky[1])
  grad.addColorStop(0.92, p.sky[2])
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  const rand = rng(seed)
  const unit = Math.min(w, h)
  const n = Math.round(((w * h) / 2600) * p.stars)
  for (let i = 0; i < n; i++) {
    const x = rand() * w
    const y = rand() ** 1.7 * h * 0.75
    const s = (0.4 + rand() * 1.1) * Math.max(1, unit / 500)
    g.globalAlpha = (0.35 + rand() * 0.65) * (1 - y / (h * 0.8))
    g.fillStyle = rand() < 0.15 ? "#ffe9b0" : "#ffffff"
    g.beginPath()
    g.arc(x, y, s, 0, TAU)
    g.fill()
  }
  g.globalAlpha = 1
  if (p.aurora) northernLights(g, w, h, look === "peaks" ? ["#78ffd2", "#be8cff"] : look === "frost" ? ["#a8ffe8", "#8fb8ff"] : ["#ff9ce0", "#8fa8ff"], rand)
  if (look === "comet") for (let i = 0; i < 4; i++) comet(g, w * (0.12 + i * 0.24 + rand() * 0.1), h * (0.08 + rand() * 0.26), unit * (0.1 + rand() * 0.12))
  if (p.moon) moon(g, p.moon, w * 0.78, h * 0.2, unit * 0.075)
  clouds(g, p, w, h, rand)
  const low = g.createLinearGradient(0, h * 0.6, 0, h)
  low.addColorStop(0, "rgba(255, 255, 255, 0)")
  low.addColorStop(1, `${p.mistGlow}66`)
  g.fillStyle = low
  g.fillRect(0, h * 0.6, w, h * 0.4)
  return c
}

function moon(g: G, color: string, x: number, y: number, r: number): void {
  const halo = g.createRadialGradient(x, y, r * 0.8, x, y, r * 5.5)
  halo.addColorStop(0, `${color}66`)
  halo.addColorStop(0.35, `${color}22`)
  halo.addColorStop(1, `${color}00`)
  g.fillStyle = halo
  g.fillRect(x - r * 6, y - r * 6, r * 12, r * 12)
  const face = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r)
  face.addColorStop(0, "#ffffff")
  face.addColorStop(1, color)
  g.fillStyle = face
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
  g.fillStyle = "rgba(120, 90, 130, 0.1)"
  for (const [dx, dy, s] of [
    [-0.3, -0.2, 0.2],
    [0.36, 0.24, 0.15],
    [0.1, -0.52, 0.1],
    [-0.2, 0.46, 0.12],
  ] as const) {
    g.beginPath()
    g.arc(x + dx * r, y + dy * r, s * r, 0, TAU)
    g.fill()
  }
}

/** Curtains of light, soft at every edge: thin columns, each fading up and down. */
function northernLights(g: G, w: number, h: number, colors: readonly string[], rand: () => number): void {
  g.globalCompositeOperation = "lighter"
  const step = Math.max(2, Math.round(w / 200))
  colors.forEach((color, k) => {
    const ph = rand() * TAU
    const base = h * (0.3 + k * 0.1)
    const column = g.createLinearGradient(0, 0, 0, 1)
    column.addColorStop(0, `${color}00`)
    column.addColorStop(0.7, `${color}3c`)
    column.addColorStop(1, `${color}00`)
    for (let x = 0; x < w; x += step) {
      const t = x / w
      const y = base + Math.sin(t * 5 + ph) * h * 0.05 + Math.sin(t * 11 + ph * 2) * h * 0.02
      const tall = h * (0.2 + 0.08 * Math.sin(t * 7 + ph * 3) + 0.02 * Math.sin(t * 60))
      g.save()
      g.translate(x, y - tall)
      g.scale(1, tall)
      g.globalAlpha = 0.5 + 0.4 * Math.sin(t * 9 + ph)
      g.fillStyle = column
      g.fillRect(0, 0, step, 1)
      g.restore()
    }
  })
  g.globalAlpha = 1
  g.globalCompositeOperation = "source-over"
}

function comet(g: G, x: number, y: number, len: number): void {
  const tail = g.createLinearGradient(x, y, x + len, y - len * 0.5)
  tail.addColorStop(0, "rgba(255, 255, 255, 0.9)")
  tail.addColorStop(1, "rgba(255, 210, 250, 0)")
  g.fillStyle = tail
  g.beginPath()
  g.moveTo(x - len * 0.012, y - len * 0.03)
  g.lineTo(x + len, y - len * 0.5)
  g.lineTo(x + len * 0.03, y + len * 0.02)
  g.closePath()
  g.fill()
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.arc(x, y, Math.max(1.2, len * 0.035), 0, TAU)
  g.fill()
}

/** Long low clouds catching the last of the light. */
function clouds(g: G, p: Palette, w: number, h: number, rand: () => number): void {
  for (let i = 0; i < 6; i++) {
    const x = rand() * w
    const y = h * (0.3 + rand() * 0.3)
    const rx = w * (0.14 + rand() * 0.2)
    const ry = h * (0.008 + rand() * 0.014)
    g.save()
    g.translate(x, y)
    g.scale(rx, ry)
    const soft = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    soft.addColorStop(0, `${p.rim}3a`)
    soft.addColorStop(1, `${p.rim}00`)
    g.fillStyle = soft
    g.fillRect(-1, -1, 2, 2)
    g.restore()
  }
}

// ─── The land ────────────────────────────────────────────────────────────────

/** One thing standing on the land: its foot at (x, y), `s` tall. `fill` is the land's colour; light is drawn over it. */
type Grow = (g: G, x: number, y: number, s: number, p: Palette, rand: () => number) => void

function light(g: G, p: Palette, x: number, y: number, r: number): void {
  const glow = g.createRadialGradient(x, y, 0, x, y, r * 4)
  glow.addColorStop(0, `${p.firefly}aa`)
  glow.addColorStop(1, `${p.firefly}00`)
  const land = g.fillStyle
  g.fillStyle = glow
  g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8)
  g.fillStyle = p.firefly
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
  g.fillStyle = land
}

/** A line of light along an edge. */
function rim(g: G, p: Palette, width: number, draw: () => void): void {
  g.strokeStyle = `${p.rim}55`
  g.lineWidth = Math.max(1, width)
  g.lineCap = "round"
  g.beginPath()
  draw()
  g.stroke()
}

const mushroom: Grow = (g, x, y, s, p, rand) => {
  const top = y - s * 0.74
  const lean = (rand() - 0.5) * s * 0.12
  g.beginPath()
  g.moveTo(x - s * 0.075, y + s * 0.05)
  g.quadraticCurveTo(x - s * 0.03, y - s * 0.4, x + lean - s * 0.045, top)
  g.lineTo(x + lean + s * 0.045, top)
  g.quadraticCurveTo(x + s * 0.05, y - s * 0.4, x + s * 0.085, y + s * 0.05)
  g.fill()
  const cx = x + lean
  g.beginPath()
  g.moveTo(cx - s * 0.4, top + s * 0.02)
  g.bezierCurveTo(cx - s * 0.36, top - s * 0.32, cx + s * 0.36, top - s * 0.32, cx + s * 0.4, top + s * 0.02)
  g.quadraticCurveTo(cx, top + s * 0.1, cx - s * 0.4, top + s * 0.02)
  g.fill()
  rim(g, p, s * 0.014, () => {
    g.moveTo(cx - s * 0.37, top - s * 0.03)
    g.bezierCurveTo(cx - s * 0.3, top - s * 0.26, cx + s * 0.05, top - s * 0.24, cx + s * 0.12, top - s * 0.215)
  })
  light(g, p, cx - s * 0.14, top + s * 0.075, s * 0.012)
  light(g, p, cx + s * 0.17, top + s * 0.07, s * 0.01)
}

const ball = (g: G, x: number, y: number, r: number) => {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}

const tree: Grow = (g, x, y, s, p, rand) => {
  g.beginPath()
  g.moveTo(x - s * 0.05, y + s * 0.05)
  g.quadraticCurveTo(x - s * 0.02, y - s * 0.3, x - s * 0.018, y - s * 0.6)
  g.lineTo(x + s * 0.018, y - s * 0.6)
  g.quadraticCurveTo(x + s * 0.02, y - s * 0.3, x + s * 0.05, y + s * 0.05)
  g.fill()
  const wide = 0.85 + rand() * 0.3
  for (const [dx, dy, r] of [
    [-0.2, 0.52, 0.17],
    [0.21, 0.54, 0.16],
    [0, 0.62, 0.22],
    [-0.1, 0.75, 0.17],
    [0.11, 0.77, 0.155],
  ] as const) ball(g, x + dx * s * wide, y - dy * s, r * s)
  rim(g, p, s * 0.014, () => g.arc(x - 0.1 * s * wide, y - 0.75 * s, 0.163 * s, Math.PI * 1.02, Math.PI * 1.6))
}

const lanternTree: Grow = (g, x, y, s, p, rand) => {
  tree(g, x, y, s, p, rand)
  for (const [dx, len] of [
    [-0.26, 0.1],
    [-0.08, 0.16],
    [0.12, 0.12],
    [0.27, 0.08],
  ] as const) {
    const from = y - s * 0.44
    g.strokeStyle = `${p.rim}40`
    g.lineWidth = Math.max(1, s * 0.006)
    g.beginPath()
    g.moveTo(x + dx * s, from)
    g.lineTo(x + dx * s, from + len * s)
    g.stroke()
    light(g, p, x + dx * s, from + len * s + s * 0.015, s * 0.017)
  }
}

/** A cliff with a fall over its lip. */
const fall: Grow = (g, x, y, s, p, rand) => {
  const w = s * (0.34 + rand() * 0.12)
  const top = y - s * 0.86
  g.beginPath()
  g.moveTo(x - w * 1.25, y + s * 0.06)
  g.bezierCurveTo(x - w * 0.95, y - s * 0.3, x - w * 1.05, top + s * 0.06, x - w * 0.7, top)
  g.quadraticCurveTo(x, top - s * 0.05, x + w * 0.7, top + s * 0.02)
  g.bezierCurveTo(x + w * 1.05, top + s * 0.1, x + w * 0.9, y - s * 0.3, x + w * 1.3, y + s * 0.06)
  g.fill()
  const land = g.fillStyle
  const water = g.createLinearGradient(0, top, 0, y)
  water.addColorStop(0, `${p.mist}cc`)
  water.addColorStop(0.6, `${p.mist}66`)
  water.addColorStop(1, `${p.mist}22`)
  g.fillStyle = water
  g.beginPath()
  g.moveTo(x - w * 0.2, top - s * 0.018)
  g.quadraticCurveTo(x - w * 0.26, y - s * 0.4, x - w * 0.34, y)
  g.lineTo(x + w * 0.34, y)
  g.quadraticCurveTo(x + w * 0.24, y - s * 0.4, x + w * 0.2, top - s * 0.015)
  g.fill()
  g.fillStyle = land
  g.strokeStyle = `${p.mist}66`
  g.lineWidth = Math.max(1, s * 0.008)
  for (const k of [-0.11, 0.02, 0.12]) {
    g.beginPath()
    g.moveTo(x + k * w, top + s * 0.03)
    g.lineTo(x + k * w * 1.6, y - s * 0.1)
    g.stroke()
  }
}

/** Crystals: a tall one and two that lean on it, each with a lit side. */
const crystal: Grow = (g, x, y, s, p) => {
  const spike = (cx: number, tall: number, wide: number, lean: number) => {
    const tip = [cx + lean, y - tall] as const
    const land = g.fillStyle
    g.beginPath()
    g.moveTo(cx - wide, y + s * 0.05)
    g.lineTo(cx - wide * 0.8 + lean * 0.7, y - tall * 0.78)
    g.lineTo(...tip)
    g.lineTo(cx + wide * 0.85 + lean * 0.7, y - tall * 0.72)
    g.lineTo(cx + wide, y + s * 0.05)
    g.fill()
    const lit = g.createLinearGradient(0, y - tall, 0, y)
    lit.addColorStop(0, `${p.rim}70`)
    lit.addColorStop(1, `${p.rim}00`)
    g.fillStyle = lit
    g.beginPath()
    g.moveTo(cx - wide, y)
    g.lineTo(cx - wide * 0.8 + lean * 0.7, y - tall * 0.78)
    g.lineTo(...tip)
    g.lineTo(cx - wide * 0.1 + lean * 0.6, y - tall * 0.7)
    g.lineTo(cx - wide * 0.1, y)
    g.fill()
    g.fillStyle = land
  }
  spike(x - s * 0.16, s * 0.52, s * 0.08, -s * 0.1)
  spike(x + s * 0.17, s * 0.62, s * 0.085, s * 0.09)
  spike(x, s * 0.92, s * 0.1, s * 0.015)
}

/** A dandelion clock on a bending stalk. */
const dandelion: Grow = (g, x, y, s, p, rand) => {
  const bend = (rand() - 0.4) * s * 0.3
  const hx = x + bend
  const hy = y - s * 0.78
  g.strokeStyle = g.fillStyle
  g.lineWidth = Math.max(1.5, s * 0.022)
  g.lineCap = "round"
  g.beginPath()
  g.moveTo(x, y + s * 0.05)
  g.quadraticCurveTo(x, y - s * 0.45, hx, hy)
  g.stroke()
  const r = s * 0.16
  const puff = g.createRadialGradient(hx, hy, r * 0.1, hx, hy, r)
  puff.addColorStop(0, `${p.rim}88`)
  puff.addColorStop(1, `${p.rim}18`)
  const land = g.fillStyle
  g.fillStyle = puff
  ball(g, hx, hy, r)
  g.strokeStyle = `${p.rim}80`
  g.lineWidth = Math.max(0.8, s * 0.005)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU
    g.beginPath()
    g.moveTo(hx, hy)
    g.lineTo(hx + Math.cos(a) * r, hy + Math.sin(a) * r)
    g.stroke()
  }
  g.fillStyle = land
  ball(g, hx, hy, s * 0.03)
  // A leaf at the foot.
  g.beginPath()
  g.moveTo(x, y + s * 0.03)
  g.quadraticCurveTo(x + s * 0.14, y - s * 0.16, x + s * 0.24, y - s * 0.13)
  g.quadraticCurveTo(x + s * 0.12, y - s * 0.02, x, y + s * 0.03)
  g.fill()
}

/** A tall spike of bells, smaller toward the tip. */
const snapSpike: Grow = (g, x, y, s, p, rand) => {
  const lean = (rand() - 0.5) * s * 0.14
  g.strokeStyle = g.fillStyle
  g.lineWidth = Math.max(1.5, s * 0.03)
  g.beginPath()
  g.moveTo(x, y + s * 0.05)
  g.quadraticCurveTo(x, y - s * 0.5, x + lean, y - s * 0.95)
  g.stroke()
  const n = 9
  for (let i = 0; i < n; i++) {
    const t = 0.36 + (i / n) * 0.6
    const bx = x + lean * t * t
    const by = y - s * 0.97 * t
    const r = s * 0.085 * (1.25 - t * 0.85)
    for (const side of i === n - 1 ? [0] : [-1, 1]) {
      g.beginPath()
      g.ellipse(bx + side * r * 1.05, by + r * 0.2, r, r * 0.78, side * 0.5, 0, TAU)
      g.fill()
    }
    rim(g, p, s * 0.008, () => g.arc(bx - r * 1.05, by + r * 0.1, r * 0.9, Math.PI * 0.95, Math.PI * 1.55))
  }
  for (const side of [-1, 1]) {
    g.beginPath()
    g.moveTo(x, y - s * 0.02)
    g.quadraticCurveTo(x + side * s * 0.16, y - s * 0.3, x + side * s * 0.2, y - s * 0.26)
    g.quadraticCurveTo(x + side * s * 0.1, y - s * 0.06, x, y + s * 0.03)
    g.fill()
  }
}

/** Layered rock: a flat-topped hill, or an arch with the sky through it. */
const mesa: Grow = (g, x, y, s, p, rand) => {
  const w = s * (0.34 + rand() * 0.14)
  const top = y - s * 0.8
  const arch = rand() < 0.55
  g.beginPath()
  g.moveTo(x - w * 1.2, y + s * 0.08)
  g.bezierCurveTo(x - w, y - s * 0.2, x - w * 0.92, top + s * 0.2, x - w * 0.8, top + s * 0.03)
  g.quadraticCurveTo(x - w * 0.7, top, x, top + s * 0.012)
  g.quadraticCurveTo(x + w * 0.76, top - s * 0.012, x + w * 0.84, top + s * 0.05)
  g.bezierCurveTo(x + w * 0.92, top + s * 0.2, x + w, y - s * 0.2, x + w * 1.24, y + s * 0.08)
  g.closePath()
  if (arch) {
    g.moveTo(x - w * 0.5, y + s * 0.08)
    g.bezierCurveTo(x - w * 0.52, y - s * 0.62, x + w * 0.42, y - s * 0.66, x + w * 0.46, y + s * 0.08)
    g.closePath()
  }
  g.fill("evenodd")
  g.strokeStyle = `${p.rim}30`
  g.lineWidth = Math.max(1, s * 0.012)
  for (const t of arch ? [0.08, 0.16] : [0.1, 0.2, 0.36, 0.5]) {
    g.beginPath()
    g.moveTo(x - w * (0.8 + t * 0.2), top + s * t)
    g.quadraticCurveTo(x, top + s * (t + 0.018), x + w * (0.82 + t * 0.2), top + s * (t + 0.004))
    g.stroke()
  }
}

/** A pine with snow on its shoulders. */
const pine: Grow = (g, x, y, s, p) => {
  g.fillRect(x - s * 0.025, y - s * 0.16, s * 0.05, s * 0.2)
  for (let i = 0; i < 4; i++) {
    const by = y - s * (0.1 + i * 0.2)
    const w = s * (0.27 - i * 0.055)
    const tall = s * 0.34
    const land = g.fillStyle
    g.beginPath()
    g.moveTo(x, by - tall)
    g.quadraticCurveTo(x + w * 0.35, by - tall * 0.35, x + w, by)
    g.quadraticCurveTo(x, by + s * 0.045, x - w, by)
    g.quadraticCurveTo(x - w * 0.35, by - tall * 0.35, x, by - tall)
    g.fill()
    g.fillStyle = `${p.rim}78`
    g.beginPath()
    g.moveTo(x, by - tall)
    g.quadraticCurveTo(x - w * 0.35, by - tall * 0.35, x - w, by)
    g.quadraticCurveTo(x - w * 0.5, by - tall * 0.2, x - w * 0.24, by - tall * 0.3)
    g.quadraticCurveTo(x - w * 0.1, by - tall * 0.42, x + w * 0.1, by - tall * 0.62)
    g.fill()
    g.fillStyle = land
  }
}

/** An island in the air, a tree or two on it and roots below. */
const island: Grow = (g, x, y, s, p, rand) => {
  const iy = y - s * (0.42 + rand() * 0.16)
  const w = s * 0.32
  g.beginPath()
  g.moveTo(x - w, iy)
  g.quadraticCurveTo(x, iy - s * 0.06, x + w, iy)
  g.bezierCurveTo(x + w * 0.7, iy + s * 0.13, x + w * 0.2, iy + s * 0.15, x + w * 0.05, iy + s * 0.27)
  g.bezierCurveTo(x - w * 0.15, iy + s * 0.14, x - w * 0.7, iy + s * 0.12, x - w, iy)
  g.fill()
  rim(g, p, s * 0.012, () => {
    g.moveTo(x - w * 0.95, iy - s * 0.002)
    g.quadraticCurveTo(x, iy - s * 0.062, x + w * 0.95, iy - s * 0.002)
  })
  tree(g, x - w * 0.36, iy, s * 0.36, p, rand)
  if (rand() < 0.6) mushroom(g, x + w * 0.44, iy, s * 0.26, p, rand)
  light(g, p, x + w * 0.08, iy + s * 0.3, s * 0.012)
}

const LAND: Record<Look, readonly Grow[]> = {
  meadow: [mushroom, tree, mushroom],
  falls: [lanternTree, fall, lanternTree, tree],
  peaks: [crystal, crystal, mushroom],
  moor: [dandelion, dandelion, tree],
  dell: [snapSpike, tree, snapSpike],
  canyon: [mesa, mesa, mushroom],
  frost: [pine, pine, pine],
  comet: [island, crystal, island, tree],
}

function makeStrip(p: Palette, look: Look, w: number, h: number, layer: number, color: string, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(w, h)
  const W = c.width
  const H = c.height
  const rand = rng(seed)
  // Mist gathers in the hollows: each strip pales toward its foot.
  const fill = g.createLinearGradient(0, H * 0.25, 0, H)
  fill.addColorStop(0, color)
  fill.addColorStop(1, mix(color, p.mist, 0.42 - layer * 0.1))
  const k1 = 1 + layer
  const k2 = 3 + layer * 2
  const ph = rand() * TAU
  const level = [0.5, 0.62, 0.76][layer] as number
  const ground = (x: number) => {
    const t = (x / W) * TAU
    return H * (level - 0.075 * Math.sin(t * k1 + ph) - 0.03 * Math.sin(t * k2 + ph * 2))
  }
  // What grows, back to front of the hill line, each thing again a strip's width either way.
  const count = Math.max(4, Math.round((W / H) * ([2.6, 2.1, 1.7][layer] as number)))
  const kinds = LAND[look]
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.15 + rand() * 0.7) / count) * W
    const y = ground(x) + H * 0.02
    const tall = H * ([0.3, 0.46, 0.56][layer] as number) * (0.62 + rand() * 0.5)
    // Room above for the crown and its light: never cut off by the strip's top.
    const s = Math.min(tall, (y - H * 0.04) / 1.05)
    const grow = kinds[Math.floor(rand() * kinds.length)] as Grow
    const own = Math.floor(rand() * 1e9)
    for (const dx of [-W, 0, W]) {
      if (x + dx + s < 0 || x + dx - s > W) continue
      g.fillStyle = fill
      grow(g, x + dx, y, s, p, rng(own))
    }
  }
  g.fillStyle = fill
  g.beginPath()
  g.moveTo(0, H)
  const steps = 128
  for (let i = 0; i <= steps; i++) g.lineTo((i / steps) * W, ground((i / steps) * W))
  g.lineTo(W, H)
  g.closePath()
  g.fill()
  rim(g, p, H * 0.004, () => {
    for (let i = 0; i <= steps; i++) g.lineTo((i / steps) * W, ground((i / steps) * W))
  })
  return c
}

export function makeBackdrop(look: Look, w: number, h: number): Backdrop {
  const p = PALETTES[look]
  const seed = 11 + Object.keys(PALETTES).indexOf(look) * 13
  const sh = h * STRIP_TALL
  const wide = Math.max(w, h * 0.9)
  const strip = (layer: number, color: string, factor: number, w2: number): Strip => ({ canvas: makeStrip(p, look, w2, sh, layer, color, seed + 1 + layer), factor, foot: mix(color, p.mist, 0.42 - layer * 0.1) })
  return { look, sky: makeSky(p, look, w, h, seed), strips: [strip(0, p.dim, 0.06, wide * 1.25), strip(1, p.far, 0.13, wide * 1.4), strip(2, p.near, 0.28, wide * 1.55)] }
}
