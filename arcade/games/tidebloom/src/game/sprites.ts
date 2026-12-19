// Tiles drawn in code and kept as sprites. A piece is one thing: its cells
// are fused, so only its outside edge is bevelled and rounded, and a clear
// that breaks it leaves rounded fragments. Each material has a surface of
// its own: frosted glass, coral pores, shell ridges, star bumps, kelp veins,
// mussel rings, bubbles. Sprites are made on first use at the cell's size.

import { BUBBLE, CORAL, CRUST, GLASS, KELP, MUSSEL, SHELL, STAR } from "../core/shapes.ts"
import type { PieceSkin, Tone } from "./skins.ts"

export const UP = 1
export const RIGHT = 2
export const DOWN = 4
export const LEFT = 8

type Ctx = CanvasRenderingContext2D

function path(g: Ctx, x: number, y: number, w: number, h: number, r: readonly [number, number, number, number]): void {
  const [tl, tr, br, bl] = r
  g.beginPath()
  g.moveTo(x + tl, y)
  g.lineTo(x + w - tr, y)
  if (tr) g.arcTo(x + w, y, x + w, y + tr, tr)
  else g.lineTo(x + w, y)
  g.lineTo(x + w, y + h - br)
  if (br) g.arcTo(x + w, y + h, x + w - br, y + h, br)
  else g.lineTo(x + w, y + h)
  g.lineTo(x + bl, y + h)
  if (bl) g.arcTo(x, y + h, x, y + h - bl, bl)
  else g.lineTo(x, y + h)
  g.lineTo(x, y + tl)
  if (tl) g.arcTo(x, y, x + tl, y, tl)
  else g.lineTo(x, y)
  g.closePath()
}

export function roundRect(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  path(g, x, y, w, h, [r, r, r, r])
}

/** A tiny repeatable random from integers, for speckles that do not shimmer between draws. */
function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)
  h ^= h >>> 13
  h = Math.imul(h, 0x27d4eb2f)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** The outline of a cell of a fused piece: inset and rounded only where it has no neighbour. */
function cellBox(c: number, mask: number) {
  const i = c * 0.06
  const r = c * 0.26
  const top = mask & UP ? 0 : i
  const right = mask & RIGHT ? 0 : i
  const bottom = mask & DOWN ? 0 : i
  const left = mask & LEFT ? 0 : i
  const radii: [number, number, number, number] = [
    !(mask & UP) && !(mask & LEFT) ? r : 0,
    !(mask & UP) && !(mask & RIGHT) ? r : 0,
    !(mask & DOWN) && !(mask & RIGHT) ? r : 0,
    !(mask & DOWN) && !(mask & LEFT) ? r : 0,
  ]
  return { x: left, y: top, w: c - left - right, h: c - top - bottom, radii }
}

/** Draw one cell of a tile at 0,0, size c. */
export function drawTile(g: Ctx, c: number, mat: number, tone: Tone, mask: number, hard = false): void {
  const [light, base, dark, glint] = tone
  if (mat === BUBBLE) {
    drawBubble(g, c, tone)
    return
  }
  const box = cellBox(c, mask)
  // The slab's side, seen below its top face.
  g.fillStyle = dark
  path(g, box.x, box.y, box.w, box.h, box.radii)
  g.fill()
  const bevel = c * 0.11
  const fx = box.x + (mask & LEFT ? 0 : bevel * 0.35)
  const fy = box.y + (mask & UP ? 0 : bevel * 0.2)
  const fw = box.w - (mask & LEFT ? 0 : bevel * 0.35) - (mask & RIGHT ? 0 : bevel * 0.35)
  const fh = box.h - (mask & UP ? 0 : bevel * 0.2) - (mask & DOWN ? 0 : bevel)
  const fr = box.radii.map((r) => (r ? Math.max(0, r - bevel * 0.3) : 0)) as [number, number, number, number]
  g.save()
  path(g, fx, fy, fw, fh, fr)
  g.clip()
  const grad = g.createLinearGradient(0, 0, 0, c)
  grad.addColorStop(0, mask & UP ? base : light)
  grad.addColorStop(0.45, base)
  grad.addColorStop(1, base)
  g.fillStyle = grad
  g.fillRect(0, 0, c, c)
  surface(g, c, mat, tone, mask, hard)
  // A soft gloss along an open top edge, and a glint where the top-left corner is open.
  if (!(mask & UP)) {
    const gl = g.createLinearGradient(0, fy, 0, fy + c * 0.3)
    gl.addColorStop(0, "rgba(255,255,255,0.55)")
    gl.addColorStop(1, "rgba(255,255,255,0)")
    g.fillStyle = gl
    g.fillRect(0, fy, c, c * 0.3)
  }
  if (!(mask & UP) && !(mask & LEFT)) {
    g.fillStyle = glint
    g.globalAlpha = 0.9
    g.beginPath()
    g.ellipse(fx + c * 0.24, fy + c * 0.17, c * 0.11, c * 0.055, -0.5, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 1
  }
  g.restore()
}

function surface(g: Ctx, c: number, mat: number, tone: Tone, mask: number, hard: boolean): void {
  const [light, , dark, glint] = tone
  const seed = mat * 31 + mask
  switch (mat) {
    case GLASS: {
      // Frosted, with a light streak and a few trapped bubbles.
      g.fillStyle = "rgba(255,255,255,0.22)"
      g.beginPath()
      g.moveTo(c * 0.15, c)
      g.lineTo(c * 0.42, c)
      g.lineTo(c * 0.95, c * 0.12)
      g.lineTo(c * 0.72, c * 0.12)
      g.closePath()
      g.fill()
      for (let k = 0; k < 4; k++) {
        g.fillStyle = `rgba(255,255,255,${0.25 + hash(seed, k) * 0.35})`
        g.beginPath()
        g.arc(c * (0.2 + hash(seed, k + 10) * 0.6), c * (0.25 + hash(seed, k + 20) * 0.5), c * (0.025 + hash(seed, k + 30) * 0.035), 0, Math.PI * 2)
        g.fill()
      }
      break
    }
    case CORAL: {
      for (let k = 0; k < 5; k++) {
        const px = c * (0.18 + hash(seed, k) * 0.64)
        const py = c * (0.22 + hash(seed, k + 7) * 0.5)
        const pr = c * (0.045 + hash(seed, k + 3) * 0.03)
        g.fillStyle = light
        g.globalAlpha = 0.7
        g.beginPath()
        g.arc(px, py - pr * 0.3, pr * 1.25, 0, Math.PI * 2)
        g.fill()
        g.globalAlpha = 0.55
        g.fillStyle = dark
        g.beginPath()
        g.arc(px, py, pr, 0, Math.PI * 2)
        g.fill()
        g.globalAlpha = 1
      }
      break
    }
    case SHELL: {
      const sheen = g.createLinearGradient(0, 0, c, c)
      sheen.addColorStop(0, "rgba(255, 190, 220, 0.28)")
      sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.05)")
      sheen.addColorStop(1, "rgba(170, 220, 255, 0.3)")
      g.fillStyle = sheen
      g.fillRect(0, 0, c, c)
      g.strokeStyle = dark
      g.globalAlpha = 0.22
      g.lineWidth = Math.max(1, c * 0.03)
      for (let k = 1; k <= 3; k++) {
        g.beginPath()
        g.arc(c * 0.5, c * 1.1, c * (0.28 + k * 0.17), Math.PI * 1.15, Math.PI * 1.85)
        g.stroke()
      }
      g.globalAlpha = 1
      break
    }
    case STAR: {
      for (let yy = 0; yy < 3; yy++) {
        for (let xx = 0; xx < 3; xx++) {
          const px = c * (0.25 + xx * 0.25 + (yy % 2) * 0.06)
          const py = c * (0.27 + yy * 0.22)
          g.fillStyle = glint
          g.globalAlpha = 0.75
          g.beginPath()
          g.arc(px, py, c * 0.045, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = dark
          g.globalAlpha = 0.25
          g.beginPath()
          g.arc(px + c * 0.012, py + c * 0.02, c * 0.04, 0, Math.PI * 2)
          g.fill()
        }
      }
      g.globalAlpha = 1
      break
    }
    case KELP: {
      g.strokeStyle = light
      g.globalAlpha = 0.6
      g.lineWidth = Math.max(1, c * 0.045)
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(c * 0.5, c * 0.95)
      g.bezierCurveTo(c * 0.3, c * 0.65, c * 0.7, c * 0.4, c * 0.5, c * 0.08)
      g.stroke()
      g.lineWidth = Math.max(1, c * 0.025)
      for (let k = 0; k < 3; k++) {
        const yy = c * (0.3 + k * 0.2)
        g.beginPath()
        g.moveTo(c * 0.5, yy)
        g.quadraticCurveTo(c * (k % 2 ? 0.75 : 0.25), yy - c * 0.05, c * (k % 2 ? 0.85 : 0.15), yy - c * 0.14)
        g.stroke()
      }
      g.globalAlpha = 1
      break
    }
    case MUSSEL: {
      g.strokeStyle = light
      g.globalAlpha = 0.4
      g.lineWidth = Math.max(1, c * 0.035)
      for (let k = 1; k <= 4; k++) {
        g.beginPath()
        g.arc(c * 0.1, c * 0.95, c * k * 0.22, -Math.PI / 2, 0)
        g.stroke()
      }
      g.globalAlpha = 1
      break
    }
    case CRUST: {
      // Barnacle-crusted stone: more cones when hard, cracks when it has taken a clear.
      const n = hard ? 5 : 3
      for (let k = 0; k < n; k++) {
        const px = c * (0.2 + hash(seed + (hard ? 5 : 0), k) * 0.6)
        const py = c * (0.24 + hash(seed + (hard ? 5 : 0), k + 9) * 0.5)
        const pr = c * (0.08 + hash(seed, k + 4) * 0.05)
        g.fillStyle = light
        g.beginPath()
        g.arc(px, py, pr, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = dark
        g.beginPath()
        g.arc(px + pr * 0.1, py + pr * 0.15, pr * 0.45, 0, Math.PI * 2)
        g.fill()
      }
      if (!hard) {
        g.strokeStyle = dark
        g.lineWidth = Math.max(1, c * 0.035)
        g.lineCap = "round"
        g.beginPath()
        g.moveTo(c * 0.15, c * 0.35)
        g.lineTo(c * 0.42, c * 0.52)
        g.lineTo(c * 0.36, c * 0.7)
        g.lineTo(c * 0.62, c * 0.88)
        g.moveTo(c * 0.42, c * 0.52)
        g.lineTo(c * 0.7, c * 0.45)
        g.stroke()
      }
      break
    }
  }
}

function drawBubble(g: Ctx, c: number, tone: Tone): void {
  const [light, base, dark] = tone
  const cx = c / 2
  const cy = c / 2
  const r = c * 0.42
  const body = g.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r)
  body.addColorStop(0, "rgba(255,255,255,0.95)")
  body.addColorStop(0.35, light)
  body.addColorStop(0.85, base)
  body.addColorStop(1, dark)
  g.fillStyle = body
  g.beginPath()
  g.arc(cx, cy, r, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = "rgba(255,255,255,0.85)"
  g.lineWidth = Math.max(1, c * 0.04)
  g.beginPath()
  g.arc(cx, cy, r * 0.78, Math.PI * 1.1, Math.PI * 1.45)
  g.stroke()
  g.fillStyle = "rgba(255,255,255,0.9)"
  g.beginPath()
  g.arc(cx + r * 0.42, cy + r * 0.38, r * 0.09, 0, Math.PI * 2)
  g.fill()
}

/** The shadow a cell of a tile casts on the sand, drawn before the tiles. */
export function drawTileShadow(g: Ctx, x: number, y: number, c: number, mask: number, mat: number): void {
  if (mat === BUBBLE) {
    g.beginPath()
    g.ellipse(x + c * 0.54, y + c * 0.62, c * 0.4, c * 0.36, 0, 0, Math.PI * 2)
    g.fill()
    return
  }
  const box = cellBox(c, mask)
  path(g, x + box.x + c * 0.04, y + box.y + c * 0.09, box.w, box.h, box.radii)
  g.fill()
}

export class SpriteCache {
  private readonly cache = new Map<string, HTMLCanvasElement>()

  /** A cell of a tile, `size` device pixels across. */
  tile(skin: PieceSkin, mat: number, mask: number, size: number, hard = false): HTMLCanvasElement {
    const px = Math.max(4, Math.round(size))
    const key = `${skin.id}|${mat}|${mask}|${hard ? 1 : 0}|${px}`
    let sprite = this.cache.get(key)
    if (!sprite) {
      if (this.cache.size > 900) this.cache.clear()
      sprite = document.createElement("canvas")
      sprite.width = px
      sprite.height = px
      const g = sprite.getContext("2d")
      if (g) drawTile(g, px, mat, skin.tones[mat] ?? (skin.tones[1] as Tone), mat === BUBBLE ? 0 : mask, hard)
      this.cache.set(key, sprite)
    }
    return sprite
  }

  clear(): void {
    this.cache.clear()
  }
}
