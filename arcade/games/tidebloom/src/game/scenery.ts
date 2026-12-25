// The world around the pool and the pool itself, drawn once per size and
// kept: water and light, the world's own things (dunes and sea stars, coral
// fans, barnacled rocks, kelp under the moon), the stone rim, the sand floor
// with its grooves and the rocks inside it. And the small things on the
// sand: buds, blooms, pearls and kelp.

import type { Board } from "../core/board.ts"
import type { Look } from "../core/levels.ts"
import type { Rect } from "./layout.ts"
import { SCENERY, type PoolSkin } from "./skins.ts"
import { roundRect } from "./sprites.ts"

type Ctx = CanvasRenderingContext2D

function rand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The water and the world's things, filling w × h device pixels. */
export function paintWorld(g: Ctx, look: Look, w: number, h: number, unit: number): void {
  const s = SCENERY[look]
  const r = rand(look.length * 977 + 5)
  const water = g.createLinearGradient(0, 0, 0, h)
  water.addColorStop(0, s.water[0])
  water.addColorStop(0.55, s.water[1])
  water.addColorStop(1, s.water[2])
  g.fillStyle = water
  g.fillRect(0, 0, w, h)

  if (look === "kelp") {
    // The moon through the water: soft, and low enough in contrast to sit behind the bar and the tray.
    const mx = w > h ? w * 0.1 : w * 0.32
    const my = w > h ? h * 0.52 : 0
    const glow = g.createRadialGradient(mx, my, 0, mx, my, unit * 7)
    glow.addColorStop(0, "rgba(230, 235, 255, 0.55)")
    glow.addColorStop(0.2, "rgba(200, 210, 255, 0.22)")
    glow.addColorStop(1, "rgba(200, 210, 255, 0)")
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
    g.fillStyle = "rgba(225, 230, 255, 0.3)"
    g.beginPath()
    g.arc(mx, my, unit * 0.9, 0, Math.PI * 2)
    g.fill()
  }

  // Light shafts from the surface.
  g.save()
  g.globalCompositeOperation = "lighter"
  for (let k = 0; k < 6; k++) {
    const x = w * (0.05 + r() * 0.9)
    const spread = unit * (1 + r() * 2.5)
    const grad = g.createLinearGradient(0, 0, 0, h * 0.85)
    grad.addColorStop(0, s.rays)
    grad.addColorStop(1, "rgba(255,255,255,0)")
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(x - spread * 0.3, 0)
    g.lineTo(x + spread * 0.3, 0)
    g.lineTo(x + spread * 1.6 + unit, h * 0.85)
    g.lineTo(x - spread * 0.4 + unit, h * 0.85)
    g.closePath()
    g.fill()
  }
  g.restore()

  // Drifting motes.
  for (let k = 0; k < 40; k++) {
    g.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.18})`
    g.beginPath()
    g.arc(r() * w, r() * h, unit * (0.03 + r() * 0.07), 0, Math.PI * 2)
    g.fill()
  }

  // The sea floor: two soft dunes.
  for (let layer = 0; layer < 2; layer++) {
    g.fillStyle = layer === 0 ? shade(s.floor, -0.12) : s.floor
    g.beginPath()
    g.moveTo(0, h)
    const base = h * (layer === 0 ? 0.82 : 0.9)
    for (let x = 0; x <= w; x += w / 8) g.lineTo(x, base + Math.sin(x / (w / 3) + layer * 2) * unit * 0.6)
    g.lineTo(w, h)
    g.closePath()
    g.fill()
  }

  // The world's own things, along the edges where the pool does not cover them.
  for (let k = 0; k < 9; k++) {
    const side = k % 2 === 0 ? r() * w * 0.22 : w - r() * w * 0.22
    const y = h * (0.15 + r() * 0.8)
    const size = unit * (0.6 + r() * 1.2)
    switch (s.kind) {
      case "grass":
        if (k % 3 === 0) starfish(g, side, y, size * 0.6, s.deco)
        else seagrass(g, side, h * (0.86 + r() * 0.1), size * 2, s.deco2)
        break
      case "coral":
        coralFan(g, side, h * (0.75 + r() * 0.2), size * 1.6, k % 2 ? s.deco : s.deco2)
        break
      case "boulders":
        boulder(g, side, h * (0.7 + r() * 0.25), size * 1.3, s.deco, s.deco2)
        break
      case "kelp":
        kelpStrand(g, side, h, size * 0.5, h * (0.5 + r() * 0.4), s.deco)
        break
      case "stars":
        if (k % 2) starfish(g, side, h * (0.84 + r() * 0.12), size * 0.5, s.deco)
        else coralFan(g, side, h * (0.8 + r() * 0.16), size * 1.4, s.deco2)
        break
      case "wreck":
        if (k < 4) rib(g, side, h * (0.84 + r() * 0.1), size * 2.2, k % 2 === 0, s.deco)
        else boulder(g, side, h * (0.88 + r() * 0.1), size * 0.6, s.deco2, s.floor)
        break
      case "ice":
        iceberg(g, side, k < 4 ? 0 : h, size * (k < 4 ? 1.8 : 1.1), k < 4, s.deco, s.deco2)
        break
      case "vents":
        if (k % 3 === 0) boulder(g, side, h * (0.86 + r() * 0.12), size, s.deco, "#40608c")
        else glowDots(g, side, y, size, s.deco2, r)
        break
      case "whales":
        if (k < 3) whale(g, k === 1 ? w * 0.72 : w * (0.2 + k * 0.1), h * (0.13 + k * 0.36), unit * (2.4 - k * 0.5), k === 1, s.deco)
        else seagrass(g, side, h * (0.9 + r() * 0.08), size * 1.2, "#3f9a7a")
        break
    }
  }
}

function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + 255 * amount)))
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`
}

function starfish(g: Ctx, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color
  g.globalAlpha = 0.75
  g.beginPath()
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5
    const rr = k % 2 ? r * 0.42 : r
    if (k === 0) g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    else g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
  g.globalAlpha = 1
}

function seagrass(g: Ctx, x: number, y: number, h: number, color: string): void {
  g.strokeStyle = color
  g.globalAlpha = 0.6
  g.lineCap = "round"
  for (let k = -1; k <= 1; k++) {
    g.lineWidth = h * 0.06
    g.beginPath()
    g.moveTo(x + k * h * 0.08, y)
    g.quadraticCurveTo(x + k * h * 0.3, y - h * 0.5, x + k * h * 0.15 + h * 0.1, y - h)
    g.stroke()
  }
  g.globalAlpha = 1
}

function coralFan(g: Ctx, x: number, y: number, h: number, color: string): void {
  g.strokeStyle = color
  g.globalAlpha = 0.55
  g.lineCap = "round"
  const branch = (bx: number, by: number, ang: number, len: number, depth: number) => {
    const ex = bx + Math.cos(ang) * len
    const ey = by + Math.sin(ang) * len
    g.lineWidth = Math.max(1, len * 0.18)
    g.beginPath()
    g.moveTo(bx, by)
    g.lineTo(ex, ey)
    g.stroke()
    if (depth > 0) {
      branch(ex, ey, ang - 0.45, len * 0.72, depth - 1)
      branch(ex, ey, ang + 0.4, len * 0.7, depth - 1)
    }
  }
  branch(x, y, -Math.PI / 2, h * 0.35, 3)
  g.globalAlpha = 1
}

function boulder(g: Ctx, x: number, y: number, r: number, color: string, light: string): void {
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = light
  for (let k = 0; k < 4; k++) {
    const bx = x + (k - 1.5) * r * 0.35
    const by = y - r * 0.35 + (k % 2) * r * 0.15
    g.beginPath()
    g.arc(bx, by, r * 0.12, 0, Math.PI * 2)
    g.fill()
  }
}

function kelpStrand(g: Ctx, x: number, bottom: number, w: number, h: number, color: string): void {
  g.strokeStyle = color
  g.fillStyle = color
  g.globalAlpha = 0.5
  g.lineWidth = w * 0.4
  g.lineCap = "round"
  g.beginPath()
  g.moveTo(x, bottom)
  g.bezierCurveTo(x + w * 3, bottom - h * 0.3, x - w * 3, bottom - h * 0.6, x + w, bottom - h)
  g.stroke()
  for (let k = 1; k < 6; k++) {
    const t = k / 6
    const py = bottom - h * t
    const px = x + Math.sin(t * 6) * w * 1.5
    g.beginPath()
    g.ellipse(px + w * (k % 2 ? 1 : -1), py, w * 1.1, w * 0.4, k % 2 ? 0.5 : -0.5, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
}

/** A rib of an old boat, standing out of the sand. */
function rib(g: Ctx, x: number, y: number, r: number, left: boolean, color: string): void {
  const side = left ? 1 : -1
  g.strokeStyle = color
  g.globalAlpha = 0.65
  g.lineCap = "round"
  for (let k = 0; k < 3; k++) {
    g.lineWidth = r * (0.16 - k * 0.03)
    g.beginPath()
    g.moveTo(x + side * k * r * 0.45, y)
    g.quadraticCurveTo(x + side * (k * 0.45 - 0.5) * r, y - r * (0.9 - k * 0.15), x + side * (k * 0.45 + 0.25) * r, y - r * (1.5 - k * 0.25))
    g.stroke()
  }
  g.globalAlpha = 1
}

/** Ice: hanging from above, or standing below. */
function iceberg(g: Ctx, x: number, y: number, r: number, hangs: boolean, light: string, dark: string): void {
  const d = hangs ? 1 : -1
  g.globalAlpha = 0.6
  g.fillStyle = dark
  g.beginPath()
  g.moveTo(x - r, y)
  g.lineTo(x - r * 0.45, y + d * r * 0.8)
  g.lineTo(x + r * 0.1, y + d * r * 1.25)
  g.lineTo(x + r * 0.6, y + d * r * 0.6)
  g.lineTo(x + r, y)
  g.closePath()
  g.fill()
  g.globalAlpha = 0.7
  g.fillStyle = light
  g.beginPath()
  g.moveTo(x - r, y)
  g.lineTo(x - r * 0.45, y + d * r * 0.8)
  g.lineTo(x - r * 0.1, y + d * r * 0.3)
  g.lineTo(x + r * 0.2, y)
  g.closePath()
  g.fill()
  g.globalAlpha = 1
}

/** Small living lights in the dark. */
function glowDots(g: Ctx, x: number, y: number, r: number, color: string, rnd: () => number): void {
  g.fillStyle = color
  for (let k = 0; k < 5; k++) {
    const px = x + (rnd() - 0.5) * r * 3
    const py = y + (rnd() - 0.5) * r * 3
    for (const [size, alpha] of [[0.22, 0.12], [0.07, 0.75]] as const) {
      g.globalAlpha = alpha
      g.beginPath()
      g.arc(px, py, r * size, 0, Math.PI * 2)
      g.fill()
    }
  }
  g.globalAlpha = 1
}

/** A whale far off: a shape and no more. */
function whale(g: Ctx, x: number, y: number, r: number, left: boolean, color: string): void {
  g.save()
  g.translate(x, y)
  g.scale(left ? -1 : 1, 1)
  g.globalAlpha = 0.4
  g.fillStyle = color
  g.beginPath()
  g.moveTo(r * 1.1, 0)
  g.bezierCurveTo(r * 1, -r * 0.55, -r * 0.2, -r * 0.5, -r * 1, -r * 0.05)
  g.quadraticCurveTo(-r * 1.25, -r * 0.4, -r * 1.55, -r * 0.35)
  g.quadraticCurveTo(-r * 1.35, 0, -r * 1.5, r * 0.25)
  g.quadraticCurveTo(-r * 1.2, r * 0.25, -r * 0.95, r * 0.08)
  g.bezierCurveTo(-r * 0.2, r * 0.45, r * 0.9, r * 0.5, r * 1.1, 0)
  g.fill()
  g.beginPath()
  g.moveTo(r * 0.35, r * 0.25)
  g.quadraticCurveTo(r * 0.1, r * 0.75, -r * 0.25, r * 0.7)
  g.quadraticCurveTo(-r * 0.05, r * 0.4, 0, r * 0.25)
  g.fill()
  g.restore()
}

/** The pool: rim, sand, grooves and rocks, in device pixels. */
export function paintPool(g: Ctx, board: Board, rect: Rect, cell: number, skin: PoolSkin, look: Look): void {
  const { x, y, w, h } = rect
  const rim = cell * 0.3
  const s = SCENERY[look]
  // Shadow under the pool, then the stone rim.
  g.fillStyle = "rgba(0, 20, 40, 0.28)"
  roundRect(g, x - rim + cell * 0.08, y - rim + cell * 0.22, w + rim * 2, h + rim * 2, rim * 1.6)
  g.fill()
  const stone = g.createLinearGradient(0, y - rim, 0, y + h + rim)
  stone.addColorStop(0, skin.rim[0])
  stone.addColorStop(0.5, skin.rim[1])
  stone.addColorStop(1, skin.rim[2])
  g.fillStyle = stone
  roundRect(g, x - rim, y - rim, w + rim * 2, h + rim * 2, rim * 1.6)
  g.fill()
  // Pebbles along the rim.
  const r = rand(board.w * 31 + board.h)
  for (let k = 0; k < 40; k++) {
    const t = r()
    const edge = Math.floor(r() * 4)
    const px = edge < 2 ? x - rim / 2 + t * (w + rim) : edge === 2 ? x - rim / 2 : x + w + rim / 2
    const py = edge === 0 ? y - rim / 2 : edge === 1 ? y + h + rim / 2 : y - rim / 2 + t * (h + rim)
    g.fillStyle = k % 3 === 0 ? skin.rim[0] : k % 3 === 1 ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.12)"
    g.beginPath()
    g.ellipse(px, py, rim * (0.18 + r() * 0.2), rim * (0.12 + r() * 0.14), r() * 3, 0, Math.PI * 2)
    g.fill()
  }
  g.strokeStyle = "rgba(255,255,255,0.35)"
  g.lineWidth = Math.max(1, cell * 0.04)
  roundRect(g, x - rim + 1, y - rim + 1, w + rim * 2 - 2, h + rim * 2 - 2, rim * 1.6)
  g.stroke()

  // The sand.
  g.save()
  roundRect(g, x, y, w, h, cell * 0.22)
  g.clip()
  const sand = g.createLinearGradient(0, y, 0, y + h)
  sand.addColorStop(0, skin.sand[0])
  sand.addColorStop(1, skin.sand[1])
  g.fillStyle = sand
  g.fillRect(x, y, w, h)
  for (let k = 0; k < board.w * board.h * 3; k++) {
    g.fillStyle = k % 2 ? skin.speck : skin.groove
    g.beginPath()
    g.arc(x + r() * w, y + r() * h, cell * (0.01 + r() * 0.02), 0, Math.PI * 2)
    g.fill()
  }
  // Grooves: each cell a soft hollow.
  for (let cy = 0; cy < board.h; cy++) {
    for (let cx = 0; cx < board.w; cx++) {
      if (board.grid.isRock(cx, cy)) continue
      const px = x + cx * cell
      const py = y + cy * cell
      g.fillStyle = skin.groove
      roundRect(g, px + cell * 0.07, py + cell * 0.07, cell * 0.86, cell * 0.86, cell * 0.2)
      g.fill()
      g.fillStyle = skin.sand[0]
      g.globalAlpha = 0.55
      roundRect(g, px + cell * 0.1, py + cell * 0.12, cell * 0.8, cell * 0.8, cell * 0.18)
      g.fill()
      g.globalAlpha = 1
    }
  }
  // Light rippling on the floor.
  g.strokeStyle = "rgba(255,255,255,0.16)"
  g.lineWidth = Math.max(1, cell * 0.05)
  g.lineCap = "round"
  for (let k = 0; k < board.h + 3; k++) {
    g.beginPath()
    const yy = y + (k - 1) * cell * 0.9 + r() * cell * 0.4
    g.moveTo(x - cell, yy)
    for (let xx = x - cell; xx < x + w + cell; xx += cell * 0.5) g.quadraticCurveTo(xx + cell * 0.25, yy + (r() - 0.5) * cell * 0.5, xx + cell * 0.5, yy + (r() - 0.5) * cell * 0.3)
    g.stroke()
  }
  g.fillStyle = skin.water
  g.fillRect(x, y, w, h)
  g.restore()

  // Rocks: boulders that stand in the pool.
  for (let cy = 0; cy < board.h; cy++) {
    for (let cx = 0; cx < board.w; cx++) {
      if (!board.grid.isRock(cx, cy)) continue
      rock(g, x + cx * cell, y + cy * cell, cell, skin, s.ink, r)
    }
  }
}

function rock(g: Ctx, x: number, y: number, c: number, skin: PoolSkin, ink: string, r: () => number): void {
  g.fillStyle = skin.rim[1]
  g.fillRect(x, y, c, c)
  g.fillStyle = "rgba(0,0,0,0.18)"
  g.fillRect(x, y, c, c)
  const bumps = 3
  for (let k = 0; k < bumps; k++) {
    const bx = x + c * (0.25 + r() * 0.5)
    const by = y + c * (0.3 + r() * 0.45)
    const br = c * (0.28 + r() * 0.12)
    const grad = g.createRadialGradient(bx - br * 0.35, by - br * 0.4, br * 0.1, bx, by, br)
    grad.addColorStop(0, skin.rim[0])
    grad.addColorStop(1, skin.rim[2])
    g.fillStyle = grad
    g.beginPath()
    g.ellipse(bx, by, br, br * 0.85, 0, 0, Math.PI * 2)
    g.fill()
  }
  void ink
}

// ─── Small things on the sand ─────────────────────────────────────────────

export function drawBud(g: Ctx, x: number, y: number, c: number, color: string): void {
  const cx = x + c / 2
  const cy = y + c * 0.62
  g.fillStyle = "rgba(255, 120, 170, 0.22)"
  g.beginPath()
  g.arc(cx, cy - c * 0.1, c * 0.34, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = color
  g.lineCap = "round"
  g.lineWidth = c * 0.09
  g.beginPath()
  g.moveTo(cx, cy + c * 0.12)
  g.lineTo(cx, cy - c * 0.12)
  g.moveTo(cx, cy)
  g.lineTo(cx - c * 0.14, cy - c * 0.16)
  g.moveTo(cx, cy)
  g.lineTo(cx + c * 0.14, cy - c * 0.14)
  g.stroke()
  g.fillStyle = "#fff0f6"
  for (const [dx, dy] of [
    [0, -0.16],
    [-0.15, -0.19],
    [0.15, -0.17],
  ] as const) {
    g.beginPath()
    g.arc(cx + dx * c, cy + dy * c, c * 0.06, 0, Math.PI * 2)
    g.fill()
  }
}

export function drawBloom(g: Ctx, x: number, y: number, c: number, color: string, light: string): void {
  const cx = x + c / 2
  const cy = y + c * 0.78
  g.strokeStyle = color
  g.lineCap = "round"
  const branch = (bx: number, by: number, ang: number, len: number, depth: number) => {
    const ex = bx + Math.cos(ang) * len
    const ey = by + Math.sin(ang) * len
    g.lineWidth = Math.max(1, len * 0.32)
    g.beginPath()
    g.moveTo(bx, by)
    g.lineTo(ex, ey)
    g.stroke()
    if (depth > 0) {
      branch(ex, ey, ang - 0.55, len * 0.72, depth - 1)
      branch(ex, ey, ang + 0.5, len * 0.72, depth - 1)
    } else {
      g.fillStyle = light
      g.beginPath()
      g.arc(ex, ey, len * 0.3, 0, Math.PI * 2)
      g.fill()
    }
  }
  branch(cx, cy, -Math.PI / 2, c * 0.22, 2)
}

export function drawPearl(g: Ctx, x: number, y: number, c: number): void {
  const cx = x + c / 2
  const cy = y + c * 0.6
  g.fillStyle = "#e8d8f0"
  g.beginPath()
  g.ellipse(cx, cy + c * 0.04, c * 0.3, c * 0.13, 0, 0, Math.PI)
  g.fill()
  g.fillStyle = "#cdb6e0"
  g.beginPath()
  g.ellipse(cx, cy - c * 0.02, c * 0.3, c * 0.2, 0, Math.PI * 1.05, Math.PI * 1.95)
  g.fill()
  const p = g.createRadialGradient(cx - c * 0.04, cy - c * 0.05, c * 0.01, cx, cy, c * 0.12)
  p.addColorStop(0, "#ffffff")
  p.addColorStop(1, "#e6dcf5")
  g.fillStyle = p
  g.beginPath()
  g.arc(cx, cy, c * 0.11, 0, Math.PI * 2)
  g.fill()
}

export function drawKelp(g: Ctx, x: number, y: number, c: number, sway: number): void {
  g.fillStyle = "rgba(20, 80, 40, 0.35)"
  g.beginPath()
  g.ellipse(x + c / 2, y + c * 0.85, c * 0.38, c * 0.1, 0, 0, Math.PI * 2)
  g.fill()
  const greens = ["#2f8a4a", "#3fae5a", "#5cc768"]
  g.lineCap = "round"
  for (let k = 0; k < 3; k++) {
    const bx = x + c * (0.3 + k * 0.2)
    g.strokeStyle = greens[k] as string
    g.lineWidth = c * 0.12
    g.beginPath()
    g.moveTo(bx, y + c * 0.88)
    g.bezierCurveTo(bx + c * (0.25 + sway), y + c * 0.6, bx - c * (0.25 - sway), y + c * 0.35, bx + c * 0.05 + sway * c, y + c * 0.1)
    g.stroke()
  }
  g.strokeStyle = "#1f6a3a"
  g.lineWidth = c * 0.05
  g.beginPath()
  g.moveTo(x + c * 0.2, y + c * 0.5)
  g.bezierCurveTo(x + c * 0.45, y + c * 0.3, x + c * 0.6, y + c * 0.7, x + c * 0.82, y + c * 0.45)
  g.stroke()
}

/** Kelp about to root: a pale shoot with two round leaves in a ring of sand. Nothing like the kelp it may become, for its cell is free. `bow`: a piece held over its water. */
export function drawSprout(g: Ctx, x: number, y: number, c: number, sway: number, bow = false): void {
  const cx = x + c / 2
  const base = y + c * 0.8
  g.strokeStyle = "rgba(255, 255, 255, 0.85)"
  g.lineWidth = Math.max(1, c * 0.035)
  g.setLineDash([c * 0.09, c * 0.07])
  g.beginPath()
  g.ellipse(cx, base, c * 0.3, c * 0.11, 0, 0, Math.PI * 2)
  g.stroke()
  g.setLineDash([])
  const tall = c * (bow ? 0.16 : 0.34)
  const tx = cx + c * (sway + (bow ? 0.14 : 0))
  const ty = base - tall
  g.lineCap = "round"
  for (const [color, width] of [["#2c6b3a", 0.13], ["#c9f29b", 0.07]] as const) {
    g.strokeStyle = color
    g.lineWidth = c * width
    g.beginPath()
    g.moveTo(cx, base)
    g.quadraticCurveTo(cx, base - tall * 0.6, tx, ty)
    g.stroke()
  }
  for (const side of [-1, 1]) {
    g.fillStyle = "#dcf9ae"
    g.strokeStyle = "#2c6b3a"
    g.lineWidth = Math.max(1, c * 0.04)
    g.beginPath()
    g.ellipse(tx + side * c * 0.12, ty - c * 0.03, c * 0.13, c * 0.08, side * -0.5, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  }
}
