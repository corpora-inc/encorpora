// Everything with a face, drawn in code: the critters, their trays and
// towers, the jellies, the toppers. Sizes are in CSS pixels; the caller has
// already scaled the context for the device.

import { type CastId, RIVALS } from "../sim/cast.ts"
import { GOLD, STAR } from "../sim/sim.ts"

export type Paint = { readonly base: string; readonly light: string; readonly dark: string }

export const JELLIES: readonly Paint[] = [
  { base: "#ff4f7b", light: "#ffa3bb", dark: "#b8204d" },
  { base: "#ff9a2e", light: "#ffcb85", dark: "#bb5a08" },
  { base: "#ffd93b", light: "#fff3a6", dark: "#bf9000" },
  { base: "#69d84a", light: "#bdf6a6", dark: "#2a8c17" },
  { base: "#45a8ff", light: "#a6d7ff", dark: "#1762b8" },
  { base: "#a874ff", light: "#d8c0ff", dark: "#6331bd" },
]
export const GOLD_PAINT: Paint = { base: "#ffc21f", light: "#fff4b0", dark: "#b67b00" }
export const paintOf = (k: number): Paint => (k === GOLD || k === STAR ? GOLD_PAINT : (JELLIES[k % JELLIES.length] as Paint))

export const COATS: Record<string, { body: string; belly: string; dark: string; pattern?: "stripes" | "stars" | "shine" | "swirl" }> = {
  sunny: { body: "#ffd04a", belly: "#fff1c2", dark: "#b07a12" },
  mint: { body: "#74e2bf", belly: "#dcfff1", dark: "#22866a" },
  berry: { body: "#ff7aa8", belly: "#ffe0ea", dark: "#a83a64" },
  sky: { body: "#78bfff", belly: "#e2f2ff", dark: "#2c6aa8" },
  stripes: { body: "#ffb347", belly: "#fff0d6", dark: "#a35c10", pattern: "stripes" },
  night: { body: "#4c4fb8", belly: "#c9ccff", dark: "#1d1f5c", pattern: "stars" },
  gold: { body: "#f5c542", belly: "#fff6cf", dark: "#8f6a06", pattern: "shine" },
  jam: { body: "#e8447a", belly: "#ffd6e2", dark: "#8a1740", pattern: "swirl" },
}

export type Look = {
  readonly cast: CastId
  /** The child's coat (ignored for rivals). */
  readonly coat?: string
  readonly tray?: string
  readonly topper?: string
  /** A rival who is a friend wears a scarf in the colour of the child's coat. */
  readonly scarf?: string
  /** A golden rival. */
  readonly gold?: boolean
}

export type Pose = {
  /** Squash (crouch, landing): 0 none, + flatter, - taller. */
  readonly squash: number
  /** Facing on screen, right +1, left -1, and how far down (toward the viewer) 0..1. */
  readonly face: number
  /** Where the eyes look, -1..1 each way. */
  readonly lookX: number
  readonly lookY: number
  readonly mood: "happy" | "fierce" | "oof" | "dizzy" | "scared" | "proud" | "sleepy"
  /** Winding up a bonk, 0..1. */
  readonly charge: number
  /** Walk cycle phase, and how much it shows. */
  readonly step: number
  readonly stride: number
  readonly blink: boolean
  readonly time: number
}

export const restPose = (time = 0): Pose => ({ squash: 0, face: 0, lookX: 0, lookY: 0.2, mood: "happy", charge: 0, step: 0, stride: 0, blink: false, time })

type Colors = { body: string; belly: string; accent: string; dark: string; pattern?: string }

export function colorsOf(look: Look): Colors {
  if (look.cast === "you") {
    const c = COATS[look.coat ?? "sunny"] ?? (COATS["sunny"] as (typeof COATS)[string])
    return { body: c.body, belly: c.belly, accent: c.dark, dark: c.dark, ...(c.pattern ? { pattern: c.pattern } : {}) }
  }
  if (look.gold) return { body: "#f7c934", belly: "#fff6cf", accent: "#b67b00", dark: "#7a5600", pattern: "shine" }
  const r = RIVALS[look.cast as Exclude<CastId, "you">]
  return { body: r.colors.body, belly: r.colors.belly, accent: r.colors.accent, dark: r.colors.dark }
}

const TAU = Math.PI * 2

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  g.beginPath()
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU)
}

/** The soft shadow a thing casts on the floor. */
let shadowSprite: HTMLCanvasElement | null = null

/** A soft shadow under something standing at (x, y), `rx` wide either way. */
export function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, alpha = 0.22): void {
  if (typeof document === "undefined") {
    g.fillStyle = `rgba(20,30,40,${alpha})`
    ellipse(g, x, y, rx, rx * 0.42)
    g.fill()
    return
  }
  if (!shadowSprite) {
    shadowSprite = document.createElement("canvas")
    shadowSprite.width = 64
    shadowSprite.height = 64
    const sg = shadowSprite.getContext("2d") as CanvasRenderingContext2D
    const grad = sg.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, "rgba(16,26,40,1)")
    grad.addColorStop(0.5, "rgba(16,26,40,0.75)")
    grad.addColorStop(1, "rgba(16,26,40,0)")
    sg.fillStyle = grad
    sg.fillRect(0, 0, 64, 64)
  }
  const w = rx * 2.5
  const h = rx * 0.42 * 2.5
  const was = g.globalAlpha
  g.globalAlpha = was * Math.min(1, alpha * 1.7)
  g.drawImage(shadowSprite, x - w / 2, y - h / 2, w, h)
  g.globalAlpha = was
}

// ─── Jellies ─────────────────────────────────────────────────────────────────

/**
 * One jelly, its bottom middle at (x, y), `w` wide. A tier above 0 is a big
 * one set from ten (1) or fifty (2): taller, with ridges where they set.
 */
export function drawJelly(g: CanvasRenderingContext2D, k: number, x: number, y: number, w: number, squashX = 1, squashY = 1, tier = 0): void {
  const p = paintOf(k)
  const ww = w * squashX
  const hh = w * 0.46 * squashY
  const top = y - hh
  const bw = ww / 2
  const tw = bw * 0.84
  const r = hh * 0.42
  g.beginPath()
  g.moveTo(x - bw, y - r * 0.4)
  g.quadraticCurveTo(x - bw, y, x - bw + r, y)
  g.lineTo(x + bw - r, y)
  g.quadraticCurveTo(x + bw, y, x + bw, y - r * 0.4)
  g.lineTo(x + tw, top + r)
  g.quadraticCurveTo(x + tw, top, x + tw - r, top)
  g.lineTo(x - tw + r, top)
  g.quadraticCurveTo(x - tw, top, x - tw, top + r)
  g.closePath()
  g.fillStyle = p.base
  g.fill()
  g.lineWidth = Math.max(1, w * 0.05)
  g.strokeStyle = p.dark
  g.stroke()
  // The top face, seen from above.
  g.fillStyle = p.light
  ellipse(g, x, top + hh * 0.18, tw * 0.86, hh * 0.22)
  g.fill()
  // A ridge, and the shine.
  g.strokeStyle = "rgba(255,255,255,0.35)"
  g.lineWidth = Math.max(1, w * 0.04)
  g.beginPath()
  g.moveTo(x - bw * 0.62, y - hh * 0.28)
  g.lineTo(x + bw * 0.62, y - hh * 0.28)
  g.stroke()
  if (tier > 0) {
    // Where the ten (or fifty) set into one: ridges, and a darker band below each.
    const ridges = tier === 1 ? 2 : 4
    for (let i = 1; i <= ridges; i++) {
      const ry = y - (hh * i) / (ridges + 1)
      const rw = bw - (bw - tw) * (i / (ridges + 1))
      g.strokeStyle = "rgba(0,0,0,0.16)"
      g.lineWidth = Math.max(1, w * 0.035)
      g.beginPath()
      g.moveTo(x - rw * 0.92, ry + w * 0.02)
      g.quadraticCurveTo(x, ry + hh * 0.06, x + rw * 0.92, ry + w * 0.02)
      g.stroke()
      g.strokeStyle = "rgba(255,255,255,0.4)"
      g.beginPath()
      g.moveTo(x - rw * 0.85, ry)
      g.quadraticCurveTo(x, ry + hh * 0.05, x + rw * 0.85, ry)
      g.stroke()
    }
  }
  g.fillStyle = "rgba(255,255,255,0.75)"
  ellipse(g, x - bw * 0.48, top + hh * (tier > 0 ? 0.3 : 0.52), ww * 0.07, hh * (tier > 0 ? 0.12 : 0.2), -0.3)
  g.fill()
  if (k === GOLD || k === STAR || tier === 2) {
    g.fillStyle = "#fffbe0"
    const big = k === STAR ? 2.1 : tier === 2 ? 1.6 : 1
    star(g, x + (k === STAR ? 0 : bw * 0.3), top + hh * 0.45, w * 0.13 * big, w * 0.05 * big)
    g.fill()
    if (k === STAR) {
      g.strokeStyle = GOLD_PAINT.dark
      g.lineWidth = Math.max(1, w * 0.03)
      g.stroke()
    }
  }
}

export function star(g: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, points = 5, rot = -Math.PI / 2): void {
  g.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = rot + (i * Math.PI) / points
    const px = x + Math.cos(a) * r
    const py = y + Math.sin(a) * r
    if (i === 0) g.moveTo(px, py)
    else g.lineTo(px, py)
  }
  g.closePath()
}

/** How tall a jelly of each tier is, for its width. */
const TIER_TALL = [1, 1.75, 2.3] as const

/**
 * Cached jelly sprites, by kind, tier and width (to the half pixel), for the
 * many drawn every frame. Pieces on the floor, towers of every size and the
 * falling gold one each keep their own.
 */
export class JellySprites {
  private readonly sprites = new Map<string, HTMLCanvasElement>()
  private ratio = 0
  get(k: number, width: number, ratio: number, tier = 0): HTMLCanvasElement {
    if (ratio !== this.ratio || this.sprites.size > 400) {
      this.sprites.clear()
      this.ratio = ratio
    }
    const w2 = Math.max(4, Math.round(width * 2))
    const key = `${k}:${tier}:${w2}`
    let c = this.sprites.get(key)
    if (!c) {
      const w = w2 / 2
      const tall = TIER_TALL[tier as 0 | 1 | 2] ?? 1
      c = document.createElement("canvas")
      const pad = 3
      c.width = Math.ceil((w + pad * 2) * ratio)
      c.height = Math.ceil((w * 0.5 * tall + pad * 2) * ratio)
      const g = c.getContext("2d") as CanvasRenderingContext2D
      g.scale(ratio, ratio)
      drawJelly(g, k, w / 2 + pad, w * 0.5 * tall + pad - 1, w, 1, tall, tier)
      this.sprites.set(key, c)
    }
    return c
  }
  /** Draw a cached jelly: bottom middle at (x, y). */
  draw(g: CanvasRenderingContext2D, k: number, x: number, y: number, width: number, ratio: number, sx = 1, sy = 1, tier = 0): void {
    const c = this.get(k, width, ratio, tier)
    const w = c.width / ratio
    const h = c.height / ratio
    const pad = 3
    g.drawImage(c, x - (w / 2) * sx, y - (h - pad + 1) * sy, w * sx, h * sy)
  }
}

/**
 * A tower as it is drawn: every fifty jellies set into one huge jelly, every
 * ten of the rest into one big one, and the rest stand small on top. A tower
 * of 47 is four big ones and seven small; its number still shows above it.
 * A bonk that takes the small ones off cracks the top big one back into ten.
 */
export type Layer = { readonly k: number; readonly tier: 0 | 1 | 2; readonly from: number }

export function towerLayers(stack: readonly number[]): Layer[] {
  const n = stack.length
  const out: Layer[] = []
  const kind = (from: number, len: number) => {
    let gold = false
    for (let i = from; i < from + len; i++) if (stack[i] === GOLD || stack[i] === STAR) gold = true
    return gold ? GOLD : (stack[from] as number)
  }
  let i = 0
  const megas = Math.floor(n / 50)
  for (let m = 0; m < megas; m++, i += 50) out.push({ k: kind(i, 50), tier: 2, from: i })
  const bigs = Math.floor((n - i) / 10)
  for (let b = 0; b < bigs; b++, i += 10) out.push({ k: kind(i, 10), tier: 1, from: i })
  for (; i < n; i++) out.push({ k: stack[i] as number, tier: 0, from: i })
  return out
}

/** Width of a layer, for a tower `w` wide. */
export const layerWidth = (tier: number, w: number) => w * (tier === 2 ? 1.45 : tier === 1 ? 1.26 : 1)

/** Height of the j-th layer drawn, in pixels, for `unit` pixels a metre. */
export function layerHeight(j: number, unit: number, tier = 0): number {
  return (unit * (tier === 2 ? 0.62 : tier === 1 ? 0.44 : 0.25)) / (1 + j / 40)
}

/** A tower's whole height in pixels. */
export function towerHeight(layers: readonly Layer[], unit: number): number {
  let h = 0
  for (let j = 0; j < layers.length; j++) h += layerHeight(j, unit, (layers[j] as Layer).tier)
  return h
}

// ─── Trays and toppers ───────────────────────────────────────────────────────

export function drawTray(g: CanvasRenderingContext2D, kind: string, x: number, y: number, w: number): void {
  const rx = w / 2
  const ry = w * 0.2
  switch (kind) {
    case "leaf": {
      g.fillStyle = "#4cbf52"
      g.beginPath()
      g.moveTo(x - rx * 1.1, y)
      g.quadraticCurveTo(x, y - ry * 2.2, x + rx * 1.1, y)
      g.quadraticCurveTo(x, y + ry * 2.2, x - rx * 1.1, y)
      g.fill()
      g.strokeStyle = "#2a7d33"
      g.lineWidth = Math.max(1, w * 0.04)
      g.stroke()
      g.beginPath()
      g.moveTo(x - rx * 0.9, y)
      g.lineTo(x + rx * 0.9, y)
      g.stroke()
      return
    }
    case "waffle": {
      g.fillStyle = "#e9b062"
      ellipse(g, x, y, rx, ry)
      g.fill()
      g.strokeStyle = "#a8692a"
      g.lineWidth = Math.max(1, w * 0.035)
      g.stroke()
      g.save()
      ellipse(g, x, y, rx, ry)
      g.clip()
      for (let i = -3; i <= 3; i++) {
        g.beginPath()
        g.moveTo(x + i * rx * 0.3 - ry, y - ry)
        g.lineTo(x + i * rx * 0.3 + ry, y + ry)
        g.moveTo(x + i * rx * 0.3 + ry, y - ry)
        g.lineTo(x + i * rx * 0.3 - ry, y + ry)
        g.stroke()
      }
      g.restore()
      return
    }
    case "shell": {
      g.fillStyle = "#ffb3c7"
      g.beginPath()
      const n = 7
      for (let i = 0; i <= n; i++) {
        const a = Math.PI + (i / n) * Math.PI
        const px = x + Math.cos(a) * rx
        const py = y + Math.sin(a) * ry * 1.2
        if (i === 0) g.moveTo(px, py)
        else g.quadraticCurveTo(x + Math.cos(a - Math.PI / n / 2) * rx * 1.15, y + Math.sin(a - Math.PI / n / 2) * ry * 1.5, px, py)
      }
      g.quadraticCurveTo(x, y + ry * 1.6, x - rx, y)
      g.fill()
      g.strokeStyle = "#c2607e"
      g.lineWidth = Math.max(1, w * 0.035)
      g.stroke()
      return
    }
    case "cloud": {
      g.fillStyle = "#ffffff"
      for (const [dx, dy, r] of [
        [-0.6, 0.1, 0.42],
        [-0.2, -0.15, 0.5],
        [0.25, -0.1, 0.48],
        [0.65, 0.12, 0.38],
        [0, 0.2, 0.5],
      ] as const) {
        ellipse(g, x + dx * rx, y + dy * ry * 2, r * rx, r * ry * 1.6)
        g.fill()
      }
      g.strokeStyle = "rgba(110,140,190,0.6)"
      g.lineWidth = Math.max(1, w * 0.03)
      ellipse(g, x, y + ry * 0.3, rx * 1.05, ry * 1.05)
      g.stroke()
      return
    }
    case "drum": {
      g.fillStyle = "#e2475f"
      g.strokeStyle = "#7a1c30"
      g.lineWidth = Math.max(1, w * 0.035)
      g.beginPath()
      g.moveTo(x - rx, y)
      g.lineTo(x - rx * 0.9, y + ry * 1.7)
      g.quadraticCurveTo(x, y + ry * 2.6, x + rx * 0.9, y + ry * 1.7)
      g.lineTo(x + rx, y)
      g.closePath()
      g.fill()
      g.stroke()
      g.strokeStyle = "#ffd84a"
      g.beginPath()
      for (let i = 0; i <= 6; i++) {
        const px = x - rx * 0.92 + (i / 6) * rx * 1.84
        const py = y + (i % 2 === 0 ? ry * 0.4 : ry * 1.9)
        if (i === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.stroke()
      g.fillStyle = "#fff6e6"
      ellipse(g, x, y, rx, ry)
      g.fill()
      g.strokeStyle = "#7a1c30"
      g.stroke()
      return
    }
    case "moon": {
      g.fillStyle = "#b9c0e6"
      ellipse(g, x, y + ry * 0.35, rx, ry * 1.1)
      g.fill()
      g.fillStyle = "#eef0ff"
      ellipse(g, x, y, rx, ry)
      g.fill()
      g.strokeStyle = "#6a70a8"
      g.lineWidth = Math.max(1, w * 0.035)
      g.stroke()
      g.fillStyle = "#cdd2f0"
      for (const [dx, dy, s] of [
        [-0.5, 0.1, 0.17],
        [0.1, 0.35, 0.13],
        [0.5, -0.2, 0.2],
        [-0.1, -0.4, 0.1],
      ] as const) {
        ellipse(g, x + dx * rx, y + dy * ry, s * rx, s * ry * 1.1)
        g.fill()
      }
      return
    }
    case "golden": {
      const grad = g.createLinearGradient(x - rx, y, x + rx, y)
      grad.addColorStop(0, "#c98d00")
      grad.addColorStop(0.45, "#fff0a0")
      grad.addColorStop(1, "#d79a00")
      g.fillStyle = grad
      ellipse(g, x, y + ry * 0.25, rx, ry)
      g.fill()
      g.fillStyle = "#ffd84a"
      ellipse(g, x, y, rx * 0.92, ry * 0.8)
      g.fill()
      g.strokeStyle = "#8a6000"
      g.lineWidth = Math.max(1, w * 0.035)
      ellipse(g, x, y + ry * 0.25, rx, ry)
      g.stroke()
      return
    }
    default: {
      // A plate.
      g.fillStyle = "#c9d3e0"
      ellipse(g, x, y + ry * 0.3, rx, ry)
      g.fill()
      g.fillStyle = "#ffffff"
      ellipse(g, x, y, rx, ry)
      g.fill()
      g.strokeStyle = "#8b97a8"
      g.lineWidth = Math.max(1, w * 0.035)
      g.stroke()
      g.strokeStyle = "#dfe6ef"
      ellipse(g, x, y, rx * 0.68, ry * 0.62)
      g.stroke()
    }
  }
}

export function drawTopper(g: CanvasRenderingContext2D, kind: string, x: number, y: number, w: number, time: number): void {
  switch (kind) {
    case "cherry": {
      g.strokeStyle = "#3b7a2a"
      g.lineWidth = Math.max(1, w * 0.07)
      g.beginPath()
      g.moveTo(x, y - w * 0.22)
      g.quadraticCurveTo(x + w * 0.1, y - w * 0.5, x + w * 0.24, y - w * 0.56)
      g.stroke()
      g.fillStyle = "#e3203f"
      ellipse(g, x, y - w * 0.16, w * 0.22, w * 0.2)
      g.fill()
      g.fillStyle = "rgba(255,255,255,0.7)"
      ellipse(g, x - w * 0.07, y - w * 0.22, w * 0.06, w * 0.05)
      g.fill()
      return
    }
    case "candle": {
      g.fillStyle = "#7fc4ff"
      g.fillRect(x - w * 0.07, y - w * 0.5, w * 0.14, w * 0.5)
      g.fillStyle = "#ffffff"
      for (let i = 0; i < 3; i++) g.fillRect(x - w * 0.07, y - w * (0.12 + i * 0.15), w * 0.14, w * 0.04)
      const f = 1 + Math.sin(time * 18) * 0.12
      g.fillStyle = "#ffb020"
      ellipse(g, x, y - w * 0.62, w * 0.09, w * 0.15 * f)
      g.fill()
      g.fillStyle = "#fff6b0"
      ellipse(g, x, y - w * 0.6, w * 0.04, w * 0.08 * f)
      g.fill()
      return
    }
    case "star": {
      g.fillStyle = "#ffd22e"
      star(g, x, y - w * 0.3, w * 0.3, w * 0.13, 5, -Math.PI / 2 + Math.sin(time * 2) * 0.15)
      g.fill()
      g.strokeStyle = "#b88400"
      g.lineWidth = Math.max(1, w * 0.04)
      g.stroke()
      return
    }
    case "pinwheel": {
      g.strokeStyle = "#6b4a2a"
      g.lineWidth = Math.max(1, w * 0.05)
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x, y - w * 0.5)
      g.stroke()
      const cols = ["#ff4f7b", "#45a8ff", "#ffd93b", "#69d84a"]
      for (let i = 0; i < 4; i++) {
        const a = time * 5 + (i * Math.PI) / 2
        g.fillStyle = cols[i] as string
        g.beginPath()
        g.moveTo(x, y - w * 0.5)
        g.lineTo(x + Math.cos(a) * w * 0.3, y - w * 0.5 + Math.sin(a) * w * 0.3)
        g.lineTo(x + Math.cos(a + 0.9) * w * 0.18, y - w * 0.5 + Math.sin(a + 0.9) * w * 0.18)
        g.closePath()
        g.fill()
      }
      return
    }
    case "sprout": {
      g.strokeStyle = "#3f8f2e"
      g.lineWidth = Math.max(1.5, w * 0.08)
      const lean = Math.sin(time * 2) * w * 0.04
      g.beginPath()
      g.moveTo(x, y)
      g.quadraticCurveTo(x, y - w * 0.2, x + lean, y - w * 0.36)
      g.stroke()
      g.fillStyle = "#7ed957"
      for (const side of [-1, 1]) {
        ellipse(g, x + lean + side * w * 0.17, y - w * 0.44, w * 0.2, w * 0.1, side * -0.5)
        g.fill()
        g.lineWidth = Math.max(1, w * 0.03)
        g.stroke()
      }
      return
    }
    case "flag": {
      g.strokeStyle = "#7a5230"
      g.lineWidth = Math.max(1.5, w * 0.06)
      g.beginPath()
      g.moveTo(x - w * 0.12, y)
      g.lineTo(x - w * 0.12, y - w * 0.66)
      g.stroke()
      const wave = Math.sin(time * 5) * w * 0.05
      g.fillStyle = "#ff4f7b"
      g.beginPath()
      g.moveTo(x - w * 0.12, y - w * 0.66)
      g.quadraticCurveTo(x + w * 0.1, y - w * 0.62 + wave, x + w * 0.34, y - w * 0.48 + wave)
      g.lineTo(x - w * 0.12, y - w * 0.3)
      g.closePath()
      g.fill()
      g.strokeStyle = "#8a1740"
      g.lineWidth = Math.max(1, w * 0.03)
      g.stroke()
      return
    }
    case "crown": {
      g.fillStyle = "#ffcf33"
      g.beginPath()
      g.moveTo(x - w * 0.3, y)
      g.lineTo(x - w * 0.32, y - w * 0.3)
      g.lineTo(x - w * 0.15, y - w * 0.16)
      g.lineTo(x, y - w * 0.36)
      g.lineTo(x + w * 0.15, y - w * 0.16)
      g.lineTo(x + w * 0.32, y - w * 0.3)
      g.lineTo(x + w * 0.3, y)
      g.closePath()
      g.fill()
      g.strokeStyle = "#a87800"
      g.lineWidth = Math.max(1, w * 0.04)
      g.stroke()
      g.fillStyle = "#ff4f7b"
      ellipse(g, x, y - w * 0.08, w * 0.05, w * 0.05)
      g.fill()
      return
    }
    default:
      return
  }
}

// ─── Critters ────────────────────────────────────────────────────────────────

export type Drawn = { readonly trayX: number; readonly trayY: number; readonly trayW: number }

/**
 * A critter standing at (x, y) (its feet), `r` its radius in pixels, its
 * arms up holding a tray. Returns where the tray is, for the tower.
 */
export function drawCritter(g: CanvasRenderingContext2D, look: Look, pose: Pose, x: number, y: number, r: number, withTray = true): Drawn {
  const c = colorsOf(look)
  const cast = look.cast
  const sq = pose.squash + pose.charge * 0.22
  const sx = 1 + sq * 0.55
  const sy = 1 - sq
  const bob = Math.abs(Math.sin(pose.step)) * pose.stride * r * 0.12
  const bodyH = r * (cast === "clank" ? 1.02 : cast === "fizz" ? 1.12 : 1.0) * sy
  const bodyW = r * sx
  const cy = y - bodyH - bob
  const outline = Math.max(1.2, r * 0.07)
  g.lineJoin = "round"
  g.lineCap = "round"

  // Feet.
  const footY = y - r * 0.05
  const swing = Math.sin(pose.step) * pose.stride * r * 0.22
  g.fillStyle = c.dark
  if (cast !== "gloop" && cast !== "fizz") {
    ellipse(g, x - r * 0.42 + swing, footY, r * 0.26, r * 0.14)
    g.fill()
    ellipse(g, x + r * 0.42 - swing, footY, r * 0.26, r * 0.14)
    g.fill()
  }

  // Tails and things behind the body.
  if (cast === "zigzag") {
    const dir = pose.face >= 0 ? -1 : 1
    g.fillStyle = c.accent
    g.beginPath()
    const tx = x + dir * bodyW * 0.8
    const ty = cy + bodyH * 0.5
    g.moveTo(tx, ty)
    g.lineTo(tx + dir * r * 0.5, ty - r * 0.35)
    g.lineTo(tx + dir * r * 0.32, ty - r * 0.45)
    g.lineTo(tx + dir * r * 0.82, ty - r * 0.95)
    g.lineTo(tx + dir * r * 0.18, ty - r * 0.55)
    g.lineTo(tx + dir * r * 0.36, ty - r * 0.45)
    g.closePath()
    g.fill()
    g.strokeStyle = c.dark
    g.lineWidth = outline
    g.stroke()
  }

  if (cast === "pip") {
    // Moth wings, fluttering, with a moon on each.
    const flap = 0.8 + Math.sin(pose.time * 14) * 0.2
    for (const side of [-1, 1]) {
      g.fillStyle = c.accent
      g.beginPath()
      g.ellipse(x + side * bodyW * 0.95, cy - bodyH * 0.35, r * 0.62 * flap, r * 0.82, side * 0.5, 0, TAU)
      g.fill()
      g.strokeStyle = c.dark
      g.lineWidth = outline
      g.stroke()
      g.fillStyle = c.belly
      ellipse(g, x + side * bodyW * 1.05, cy - bodyH * 0.45, r * 0.18 * flap, r * 0.18)
      g.fill()
    }
  }

  // Arms up to the tray.
  const trayY = cy - bodyH * 1.05 - r * 0.1
  const trayW = r * (cast === "wob" ? 2.1 : 1.95)
  if (withTray) {
    g.strokeStyle = c.dark
    g.lineWidth = r * 0.2 + outline
    g.beginPath()
    g.moveTo(x - bodyW * 0.78, cy - bodyH * 0.05)
    g.quadraticCurveTo(x - bodyW * 1.05, cy - bodyH * 0.7, x - trayW * 0.38, trayY + r * 0.06)
    g.moveTo(x + bodyW * 0.78, cy - bodyH * 0.05)
    g.quadraticCurveTo(x + bodyW * 1.05, cy - bodyH * 0.7, x + trayW * 0.38, trayY + r * 0.06)
    g.stroke()
    g.strokeStyle = c.body
    g.lineWidth = r * 0.2
    g.stroke()
  }

  // The body.
  g.beginPath()
  if (cast === "clank") {
    g.roundRect(x - bodyW, cy - bodyH, bodyW * 2, bodyH * 2, r * 0.45)
  } else if (cast === "fizz") {
    g.moveTo(x, cy - bodyH * 1.25)
    g.bezierCurveTo(x + bodyW * 0.9, cy - bodyH * 0.8, x + bodyW * 1.05, cy + bodyH * 0.2, x + bodyW * 0.8, cy + bodyH * 0.7)
    g.quadraticCurveTo(x, cy + bodyH * 1.15, x - bodyW * 0.8, cy + bodyH * 0.7)
    g.bezierCurveTo(x - bodyW * 1.05, cy + bodyH * 0.2, x - bodyW * 0.9, cy - bodyH * 0.8, x, cy - bodyH * 1.25)
  } else if (cast === "gloop") {
    const t = pose.time
    g.moveTo(x - bodyW, cy + bodyH * 0.6)
    g.bezierCurveTo(x - bodyW * 1.1, cy - bodyH * 0.6, x - bodyW * 0.5, cy - bodyH * 1.1, x, cy - bodyH * 1.05)
    g.bezierCurveTo(x + bodyW * 0.5, cy - bodyH * 1.1, x + bodyW * 1.1, cy - bodyH * 0.6, x + bodyW, cy + bodyH * 0.6)
    for (let i = 0; i <= 4; i++) {
      const px = x + bodyW - (i * bodyW * 2) / 4
      const drip = Math.sin(t * 3 + i * 1.7) * r * 0.06 + (i % 2 === 0 ? r * 0.12 : 0)
      g.lineTo(px, cy + bodyH * 0.95 + drip)
    }
    g.closePath()
  } else {
    ellipse(g, x, cy, bodyW, bodyH)
  }
  g.fillStyle = c.body
  g.fill()
  g.lineWidth = outline
  g.strokeStyle = c.dark
  g.stroke()

  // Patterns on the child's coat.
  if (c.pattern) {
    g.save()
    ellipse(g, x, cy, bodyW, bodyH)
    g.clip()
    if (c.pattern === "stripes") {
      g.strokeStyle = "rgba(160,70,0,0.45)"
      g.lineWidth = r * 0.16
      for (let i = -2; i <= 2; i++) {
        g.beginPath()
        g.moveTo(x - bodyW, cy + i * r * 0.42 - r * 0.2)
        g.quadraticCurveTo(x, cy + i * r * 0.42 + r * 0.1, x + bodyW, cy + i * r * 0.42 - r * 0.2)
        g.stroke()
      }
    } else if (c.pattern === "stars") {
      g.fillStyle = "#fff8c0"
      for (const [dx, dy, s] of [
        [-0.55, -0.4, 0.1],
        [0.5, -0.55, 0.08],
        [0.6, 0.25, 0.09],
        [-0.4, 0.45, 0.07],
        [0.1, -0.8, 0.06],
      ] as const) {
        star(g, x + dx * bodyW, cy + dy * bodyH, r * s * 1.4, r * s * 0.6)
        g.fill()
      }
    } else if (c.pattern === "swirl") {
      g.strokeStyle = "rgba(255,190,210,0.75)"
      g.lineWidth = r * 0.12
      for (const [dx, dy, s] of [
        [-0.5, -0.35, 0.3],
        [0.55, 0.1, 0.26],
      ] as const) {
        g.beginPath()
        for (let i = 0; i <= 18; i++) {
          const a = i * 0.6
          const rr = (i / 18) * s * r
          const px = x + dx * bodyW + Math.cos(a) * rr
          const py = cy + dy * bodyH + Math.sin(a) * rr
          if (i === 0) g.moveTo(px, py)
          else g.lineTo(px, py)
        }
        g.stroke()
      }
    } else if (c.pattern === "shine") {
      const grad = g.createLinearGradient(x - bodyW, cy - bodyH, x + bodyW, cy + bodyH)
      grad.addColorStop(0, "rgba(255,255,255,0)")
      grad.addColorStop(0.45 + Math.sin(pose.time * 1.5) * 0.1, "rgba(255,255,230,0.65)")
      grad.addColorStop(0.6, "rgba(255,255,255,0)")
      g.fillStyle = grad
      g.fillRect(x - bodyW, cy - bodyH, bodyW * 2, bodyH * 2)
    }
    g.restore()
  }

  // Belly.
  if (cast !== "clank" && cast !== "fizz") {
    g.fillStyle = c.belly
    ellipse(g, x, cy + bodyH * 0.34, bodyW * 0.58, bodyH * 0.5)
    g.fill()
  }
  if (cast === "fizz") {
    g.fillStyle = "rgba(255,255,255,0.55)"
    for (let i = 0; i < 5; i++) {
      const t = (pose.time * 0.6 + i * 0.23) % 1
      ellipse(g, x + Math.sin(i * 2.3) * bodyW * 0.45, cy + bodyH * (0.8 - t * 1.6), r * (0.06 + (i % 3) * 0.025), r * (0.06 + (i % 3) * 0.025))
      g.fill()
    }
  }
  if (cast === "bonko") {
    // Shell lines and a horn.
    g.strokeStyle = c.accent
    g.lineWidth = outline
    g.beginPath()
    g.moveTo(x - bodyW * 0.7, cy - bodyH * 0.45)
    g.quadraticCurveTo(x, cy - bodyH * 0.2, x + bodyW * 0.7, cy - bodyH * 0.45)
    g.stroke()
    const hx = x + pose.face * bodyW * 0.25
    g.fillStyle = "#fff4dc"
    g.beginPath()
    g.moveTo(hx - r * 0.2, cy - bodyH * 0.72)
    g.quadraticCurveTo(hx + r * 0.05, cy - bodyH * 1.45, hx + r * 0.32, cy - bodyH * 1.35)
    g.quadraticCurveTo(hx + r * 0.12, cy - bodyH * 1.0, hx + r * 0.2, cy - bodyH * 0.72)
    g.closePath()
    g.fill()
    g.strokeStyle = c.dark
    g.stroke()
  }

  // Ears.
  const earY = cy - bodyH * 0.78
  if (cast === "you" || cast === "gobbo" || cast === "zigzag") {
    for (const side of [-1, 1]) {
      const ex = x + side * bodyW * 0.62
      g.fillStyle = c.body
      g.beginPath()
      if (cast === "zigzag") {
        g.moveTo(ex - r * 0.22, earY + r * 0.15)
        g.lineTo(ex + side * r * 0.12, earY - r * 0.45)
        g.lineTo(ex + r * 0.25, earY + r * 0.1)
      } else {
        g.ellipse(ex, earY, r * (cast === "gobbo" ? 0.2 : 0.24), r * (cast === "gobbo" ? 0.2 : 0.27), side * 0.4, 0, TAU)
      }
      g.closePath()
      g.fill()
      g.strokeStyle = c.dark
      g.lineWidth = outline
      g.stroke()
      g.fillStyle = cast === "zigzag" ? c.dark : "#ffb3c1"
      ellipse(g, ex, earY + r * 0.02, r * 0.09, r * 0.11, side * 0.4)
      g.fill()
    }
  }
  if (cast === "pip") {
    // Feathery antennae.
    g.strokeStyle = c.dark
    g.lineWidth = outline
    for (const side of [-1, 1]) {
      g.beginPath()
      g.moveTo(x + side * bodyW * 0.25, cy - bodyH * 0.9)
      g.quadraticCurveTo(x + side * bodyW * 0.4, cy - bodyH * 1.45, x + side * bodyW * 0.75, cy - bodyH * 1.5)
      g.stroke()
      g.fillStyle = c.belly
      ellipse(g, x + side * bodyW * 0.75, cy - bodyH * 1.5, r * 0.11, r * 0.08)
      g.fill()
    }
  }
  if (cast === "clank") {
    // Antenna with a light.
    g.strokeStyle = c.dark
    g.lineWidth = outline
    g.beginPath()
    g.moveTo(x + bodyW * 0.5, cy - bodyH)
    g.lineTo(x + bodyW * 0.62, cy - bodyH - r * 0.35)
    g.stroke()
    g.fillStyle = Math.sin(pose.time * 6) > 0 ? "#ff5a5a" : "#ffd0d0"
    ellipse(g, x + bodyW * 0.62, cy - bodyH - r * 0.38, r * 0.09, r * 0.09)
    g.fill()
  }

  // The face.
  const fx = x + pose.face * bodyW * 0.16
  const fy = cy - bodyH * 0.12
  if (cast === "clank") {
    g.fillStyle = "#1d2a3a"
    g.beginPath()
    g.roundRect(fx - bodyW * 0.62, fy - bodyH * 0.38, bodyW * 1.24, bodyH * 0.72, r * 0.2)
    g.fill()
  }
  if (cast === "zigzag") {
    g.fillStyle = c.dark
    g.beginPath()
    g.roundRect(fx - bodyW * 0.68, fy - r * 0.26, bodyW * 1.36, r * 0.34, r * 0.17)
    g.fill()
  }
  drawFace(g, cast, pose, fx, fy, r, c)

  // Things in front of the face.
  if (cast === "snoot") {
    g.fillStyle = "#ff9fc0"
    ellipse(g, fx + pose.face * r * 0.18, fy + r * 0.3, r * 0.36, r * 0.22)
    g.fill()
    g.strokeStyle = c.dark
    g.lineWidth = outline
    g.stroke()
    g.fillStyle = "#c0507a"
    ellipse(g, fx + pose.face * r * 0.3, fy + r * 0.28, r * 0.08, r * 0.06)
    g.fill()
  }
  if (cast === "gobbo") {
    g.fillStyle = "#ffffff"
    g.fillRect(fx - r * 0.1, fy + r * 0.34, r * 0.2, r * 0.17)
    g.strokeStyle = c.dark
    g.lineWidth = Math.max(1, outline * 0.6)
    g.strokeRect(fx - r * 0.1, fy + r * 0.34, r * 0.2, r * 0.17)
    g.fillStyle = "rgba(255,190,140,0.7)"
    ellipse(g, fx - r * 0.52, fy + r * 0.28, r * 0.22, r * 0.18)
    g.fill()
    ellipse(g, fx + r * 0.52, fy + r * 0.28, r * 0.22, r * 0.18)
    g.fill()
  }
  if (cast === "wob") {
    // Tusks and whiskers.
    g.fillStyle = "#fffaf0"
    for (const side of [-1, 1]) {
      g.beginPath()
      g.moveTo(fx + side * r * 0.22, fy + r * 0.32)
      g.quadraticCurveTo(fx + side * r * 0.3, fy + r * 0.72, fx + side * r * 0.16, fy + r * 0.8)
      g.lineTo(fx + side * r * 0.12, fy + r * 0.36)
      g.closePath()
      g.fill()
      g.strokeStyle = c.dark
      g.lineWidth = Math.max(1, outline * 0.6)
      g.stroke()
    }
    g.fillStyle = c.dark
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      ellipse(g, fx + side * r * (0.32 + i * 0.09), fy + r * (0.25 + (i % 2) * 0.06), r * 0.025, r * 0.025)
      g.fill()
    }
  }
  if (cast === "fizz") {
    // A fizz of bubbles on top.
    g.fillStyle = "rgba(255,255,255,0.85)"
    for (let i = 0; i < 3; i++) {
      const t = (pose.time * 1.3 + i * 0.33) % 1
      ellipse(g, x + Math.sin(i * 4 + pose.time * 3) * r * 0.2, cy - bodyH * 1.3 - t * r * 0.6, r * 0.06 * (1 - t), r * 0.06 * (1 - t))
      g.fill()
    }
  }

  if (look.scarf) {
    // A friend's scarf: round the middle, an end hanging, swaying a little.
    const sy0 = cy + bodyH * 0.44
    const sway = Math.sin(pose.time * 3) * r * 0.05
    g.strokeStyle = "rgba(30,20,50,0.75)"
    g.lineWidth = r * 0.3 + outline
    const band = () => {
      g.beginPath()
      g.moveTo(x - bodyW * 0.86, sy0 - r * 0.1)
      g.quadraticCurveTo(x, sy0 + r * 0.22, x + bodyW * 0.86, sy0 - r * 0.1)
      g.moveTo(x + bodyW * 0.42, sy0 + r * 0.05)
      g.lineTo(x + bodyW * 0.5 + sway, sy0 + r * 0.42)
      g.stroke()
    }
    band()
    g.strokeStyle = look.scarf
    g.lineWidth = r * 0.3 - outline
    band()
  }

  // The tray, held up.
  if (withTray) drawTray(g, look.tray ?? (cast === "you" ? "plate" : "plate"), x, trayY, trayW)
  return { trayX: x, trayY, trayW }
}

function drawFace(g: CanvasRenderingContext2D, cast: CastId, pose: Pose, fx: number, fy: number, r: number, c: Colors): void {
  const robot = cast === "clank"
  const eyeGap = r * (cast === "snoot" ? 0.22 : cast === "wob" ? 0.32 : 0.3)
  const eyeR = r * (cast === "snoot" ? 0.1 : cast === "gloop" ? 0.22 : cast === "wob" ? 0.15 : 0.19)
  const ey = fy - r * 0.04
  const lx = Math.max(-1, Math.min(1, pose.lookX)) * eyeR * 0.45
  const ly = Math.max(-1, Math.min(1, pose.lookY)) * eyeR * 0.4
  const lw = Math.max(1.2, r * 0.07)
  for (const side of [-1, 1]) {
    const ex = fx + side * eyeGap
    if (pose.mood === "dizzy") {
      g.strokeStyle = robot ? "#5ff5ff" : c.dark
      g.lineWidth = lw
      g.beginPath()
      for (let i = 0; i < 14; i++) {
        const a = pose.time * 9 * side + i * 0.6
        const rr = (i / 14) * eyeR
        const px = ex + Math.cos(a) * rr
        const py = ey + Math.sin(a) * rr
        if (i === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.stroke()
      continue
    }
    if (robot) {
      g.fillStyle = pose.mood === "fierce" ? "#ff6a5a" : "#5ff5ff"
      const h = pose.blink ? eyeR * 0.25 : pose.mood === "fierce" ? eyeR * 0.7 : eyeR * 1.3
      g.fillRect(ex - eyeR * 0.55 + lx, ey - h / 2 + ly, eyeR * 1.1, h)
      continue
    }
    if (pose.blink || pose.mood === "sleepy") {
      g.strokeStyle = c.dark
      g.lineWidth = lw
      g.beginPath()
      g.moveTo(ex - eyeR * 0.8, ey)
      g.quadraticCurveTo(ex, ey + eyeR * 0.6, ex + eyeR * 0.8, ey)
      g.stroke()
      continue
    }
    if (pose.mood === "proud" || pose.mood === "happy") {
      if (pose.mood === "proud") {
        g.strokeStyle = c.dark
        g.lineWidth = lw * 1.2
        g.beginPath()
        g.moveTo(ex - eyeR * 0.8, ey + eyeR * 0.2)
        g.quadraticCurveTo(ex, ey - eyeR * 0.9, ex + eyeR * 0.8, ey + eyeR * 0.2)
        g.stroke()
        continue
      }
    }
    g.fillStyle = "#ffffff"
    ellipse(g, ex, ey, eyeR, eyeR * (pose.mood === "scared" ? 1.25 : 1.1))
    g.fill()
    g.strokeStyle = c.dark
    g.lineWidth = Math.max(1, lw * 0.6)
    g.stroke()
    g.fillStyle = "#1b1b2a"
    const pr = eyeR * (pose.mood === "scared" ? 0.38 : pose.mood === "oof" ? 0.42 : 0.58)
    ellipse(g, ex + lx, ey + ly, pr, pr * 1.1)
    g.fill()
    g.fillStyle = "#ffffff"
    ellipse(g, ex + lx - pr * 0.35, ey + ly - pr * 0.4, pr * 0.32, pr * 0.32)
    g.fill()
  }
  // Brows: a fierce one frowns, a scared one lifts.
  if (pose.mood === "fierce" || pose.mood === "scared" || cast === "bonko") {
    g.strokeStyle = c.dark
    g.lineWidth = lw * 1.3
    for (const side of [-1, 1]) {
      const ex = fx + side * eyeGap
      const tilt = pose.mood === "scared" ? -0.5 : pose.mood === "fierce" || cast === "bonko" ? 0.55 : 0
      g.beginPath()
      g.moveTo(ex - side * eyeR * 0.9, ey - eyeR * 1.5 - tilt * eyeR * 0.6 * -1)
      g.lineTo(ex + side * eyeR * 0.9, ey - eyeR * 1.5 - tilt * eyeR * 0.6)
      g.stroke()
    }
  }
  // Cheeks.
  if (!robot && cast !== "gobbo") {
    g.fillStyle = "rgba(255,120,150,0.35)"
    ellipse(g, fx - eyeGap * 1.45, ey + r * 0.24, r * 0.13, r * 0.08)
    g.fill()
    ellipse(g, fx + eyeGap * 1.45, ey + r * 0.24, r * 0.13, r * 0.08)
    g.fill()
  }
  // The mouth.
  const my = fy + r * (cast === "snoot" ? 0.52 : 0.3)
  g.strokeStyle = robot ? "#5ff5ff" : c.dark
  g.lineWidth = lw
  g.beginPath()
  if (pose.mood === "oof" || pose.mood === "scared") {
    g.fillStyle = robot ? "#5ff5ff" : "#5a1a2a"
    ellipse(g, fx, my + r * 0.04, r * 0.1, r * 0.13)
    g.fill()
  } else if (pose.mood === "fierce") {
    g.moveTo(fx - r * 0.16, my + r * 0.04)
    g.lineTo(fx + r * 0.16, my - r * 0.02)
    g.stroke()
  } else if (pose.mood === "proud" || (pose.mood === "happy" && cast !== "gobbo")) {
    g.fillStyle = robot ? "#5ff5ff" : "#5a1a2a"
    g.moveTo(fx - r * 0.18, my - r * 0.03)
    g.quadraticCurveTo(fx, my + r * (pose.mood === "proud" ? 0.28 : 0.18), fx + r * 0.18, my - r * 0.03)
    g.closePath()
    if (pose.mood === "proud") g.fill()
    else g.stroke()
  } else {
    g.moveTo(fx - r * 0.12, my)
    g.quadraticCurveTo(fx, my + r * 0.1, fx + r * 0.12, my)
    g.stroke()
  }
}

/** A face for a chip or a card: the critter alone, no tray, looking out. */
export function paintPortrait(canvas: HTMLCanvasElement, look: Look, size: number, mood: Pose["mood"] = "happy"): void {
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.round(size * ratio)
  canvas.height = Math.round(size * ratio)
  const g = canvas.getContext("2d")
  if (!g) return
  g.scale(ratio, ratio)
  g.clearRect(0, 0, size, size)
  const r = size * (look.cast === "wob" ? 0.34 : 0.36)
  drawCritter(g, look, { ...restPose(0.4), mood }, size / 2, size * 0.92, r, false)
}

/** A tower of `n` jellies on its own, its bottom at (x, y), no taller than `tall`. Returns its height. */
export function drawTower(g: CanvasRenderingContext2D, stack: readonly number[], x: number, y: number, w: number, tall: number, sway = 0): number {
  const layers = towerLayers(stack)
  const heights = layers.map((l) => w * 0.32 * (l.tier === 2 ? 2 : l.tier === 1 ? 1.5 : 1))
  const total = heights.reduce((a, b) => a + b, 0)
  const fit = total > tall ? tall / total : 1
  let h = 0
  for (const [i, l] of layers.entries()) {
    const t = h / Math.max(1, total * fit)
    drawJelly(g, l.k, x + sway * t * t, y - h, layerWidth(l.tier, w), 1, fit * (l.tier === 0 ? 1 : 1.3), l.tier)
    h += (heights[i] as number) * fit
  }
  return h
}
