// What stands still: the sky, the mountains, the bathhouse, the geyser
// garden's rocks and the nest cliff. Drawn once per size, mountain and roof
// into bitmaps, then copied each frame.

import { dressRoof } from "./roofs.ts"
import { ROOFS, type Palette, type RoofCut } from "./theme.ts"
import type { Stars } from "../model/places.ts"
import { paintLandmark, paintProp } from "./looks.ts"
import { hallEave as eaveAt, hallEnds, hallRidge as ridgeAt } from "./spots.ts"
import { glow, mix, withAlpha } from "./sprites.ts"

export type { Rect } from "./spots.ts"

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
export function drawSky(pal: Palette, w: number, h: number, flags: number, look = "ember", stars: readonly Stars[] = []): HTMLCanvasElement {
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
  // The star pictures the Sleeper hung, in rows across the upper sky; the newest is brightest.
  const day = look.includes(":")
  // The sky holds four rows: past that, the oldest make way.
  stars.slice(-24).forEach((pic, k, up) => {
    const n = 6
    const box = Math.min(w / (n + 0.6), h * 0.095)
    const px = w * 0.03 + ((k % n) * (w * 0.94)) / n
    const py = h * 0.13 + Math.floor(k / n) * box * 1.05
    const bright = k === up.length - 1 ? 1 : 0.6
    const ink = day ? "#5a5a9a" : "#ffffff"
    g.strokeStyle = withAlpha(ink, 0.35 * bright)
    g.lineWidth = Math.max(1, box * 0.012)
    g.beginPath()
    for (const [a, b] of pic.at) g.lineTo(px + a * box * 0.85, py + b * box * 0.85)
    g.stroke()
    for (const [a, b] of pic.at) {
      g.fillStyle = withAlpha(day ? ink : "#fff6c8", bright)
      g.beginPath()
      g.arc(px + a * box * 0.85, py + b * box * 0.85, Math.max(1.2, box * 0.026), 0, Math.PI * 2)
      g.fill()
    }
  })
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
  // The landmark; on an upright frame a volcano stands taller, or it is all foot.
  const place = look.split(":")[0] as string
  const ls = Math.min(h * 0.3, w * 0.4)
  g.save()
  g.translate(w * 0.16, h * 0.45)
  if (h > w && (place === "ember" || place === "lava")) g.scale(0.85, 1.4)
  paintLandmark(g, place, 0, 0, ls, pal)
  g.restore()
  ridge(g, w, h * 0.62, h * 0.22, pal.mid, 23, 4, null)
  // A soft haze where the hot springs steam.
  const haze = g.createLinearGradient(0, h * 0.45, 0, h * 0.75)
  haze.addColorStop(0, withAlpha("#ffffff", 0))
  haze.addColorStop(1, withAlpha("#ffffff", 0.12))
  g.fillStyle = haze
  g.fillRect(0, h * 0.45, w, h * 0.3)
  return c
}

/** A lantern line along an eave, in device pixels. */
export type Eave = { x0: number; x1: number; y: number }

export type House = {
  canvas: HTMLCanvasElement
  /** The highest ridge. */
  ridgeY: number
  /** The main hall's eave (its lantern line). */
  eaveY: number
  /** The main hall's ridge, from x0 to x1: where washed dragons sit when there is a Roof Garden. */
  seats: Eave
  /** Every eave that hangs lanterns. */
  eaves: Eave[]
}

type RoofColors = { tile: string; edge: string; trim: string; cut: RoofCut }

/** One building: a wall with posts and warm windows under a sweeping roof with turned-up ends. */
function block(g: CanvasRenderingContext2D, pal: Palette, colors: RoofColors, x0: number, x1: number, ridgeY: number, eaveY: number, floorY: number, gold: boolean): void {
  const w = x1 - x0
  const H = floorY - ridgeY
  const wallTop = eaveY - H * 0.04
  // Wall.
  g.fillStyle = mix(pal.deck, "#ffffff", 0.35)
  g.fillRect(x0 + w * 0.04, wallTop, w * 0.92, floorY - wallTop)
  g.fillStyle = mix(pal.deckDark, pal.near, 0.3)
  const posts = Math.max(2, Math.round(w / Math.max(60, H * 0.9)))
  for (let i = 0; i <= posts; i++) {
    const x = x0 + w * 0.04 + (w * 0.92 * i) / posts
    g.fillRect(x - w * 0.006 - 1, wallTop, w * 0.012 + 2, floorY - wallTop)
  }
  // Warm windows.
  for (let i = 0; i < posts; i++) {
    const wx = x0 + w * 0.04 + (w * 0.92 * i) / posts
    const ww = (w * 0.92) / posts
    const wy = wallTop + (floorY - wallTop) * 0.22
    const wh = (floorY - wallTop) * 0.46
    g.drawImage(glow(pal.glow), wx + ww * 0.05, wy - wh * 0.6, ww * 0.9, wh * 2.2)
    g.fillStyle = mix(pal.glow, "#ffffff", 0.35)
    g.fillRect(wx + ww * 0.22, wy, ww * 0.56, wh)
    g.strokeStyle = mix(pal.deckDark, "#000000", 0.2)
    g.lineWidth = Math.max(1, ww * 0.03)
    g.strokeRect(wx + ww * 0.22, wy, ww * 0.56, wh)
    g.beginPath()
    g.moveTo(wx + ww * 0.5, wy)
    g.lineTo(wx + ww * 0.5, wy + wh)
    g.moveTo(wx + ww * 0.22, wy + wh / 2)
    g.lineTo(wx + ww * 0.78, wy + wh / 2)
    g.stroke()
  }
  // Roof.
  const lift = (eaveY - ridgeY) * 0.28
  g.fillStyle = colors.tile
  g.beginPath()
  g.moveTo(x0 - w * 0.03, eaveY - lift)
  g.quadraticCurveTo(x0 + w * 0.05, eaveY, x0 + w * 0.13, eaveY)
  g.lineTo(x1 - w * 0.13, eaveY)
  g.quadraticCurveTo(x1 - w * 0.05, eaveY, x1 + w * 0.03, eaveY - lift)
  g.quadraticCurveTo(x1 - w * 0.11, ridgeY + (eaveY - ridgeY) * 0.35, x1 - w * 0.19, ridgeY)
  g.lineTo(x0 + w * 0.19, ridgeY)
  g.quadraticCurveTo(x0 + w * 0.11, ridgeY + (eaveY - ridgeY) * 0.35, x0 - w * 0.03, eaveY - lift)
  g.closePath()
  g.fill()
  g.strokeStyle = withAlpha(colors.edge, 0.55)
  g.lineWidth = Math.max(1, (eaveY - ridgeY) * 0.035)
  for (let i = 1; i < 4; i++) {
    const y = ridgeY + ((eaveY - ridgeY) * i) / 4
    g.beginPath()
    g.moveTo(x0 + w * (0.17 - i * 0.02), y)
    g.lineTo(x1 - w * (0.17 - i * 0.02), y)
    g.stroke()
  }
  const band = Math.max(2, (eaveY - ridgeY) * 0.1)
  g.fillStyle = gold ? "#f2c03a" : colors.edge
  g.fillRect(x0 + w * 0.11, eaveY - band * 0.6, w * 0.78, band)
  g.fillStyle = gold ? "#fff0a0" : colors.trim
  g.fillRect(x0 + w * 0.19, ridgeY - band * 0.5, w * 0.62, band)
  dressRoof(g, colors.cut, x0 + w * 0.08, x1 - w * 0.08, ridgeY, eaveY, w * 0.11, colors.edge, colors.trim)
  if (gold) {
    // Gilded ridge ends.
    for (const ex of [x0 + w * 0.19, x1 - w * 0.19]) {
      g.beginPath()
      g.arc(ex, ridgeY, band * 0.9, 0, Math.PI * 2)
      g.fill()
    }
  }
}

/** The steam sign on the main ridge. */
function sign(g: CanvasRenderingContext2D, colors: RoofColors, cx: number, y: number, sw: number, sh: number): void {
  g.fillStyle = colors.edge
  g.fillRect(cx - sw / 2, y, sw, sh)
  g.strokeStyle = colors.trim
  g.lineWidth = Math.max(1, sh * 0.08)
  g.strokeRect(cx - sw / 2, y, sw, sh)
  g.lineWidth = Math.max(1, sh * 0.1)
  for (let i = -1; i <= 1; i++) {
    const x = cx + i * sh * 0.5
    const y0 = y + sh * 0.8
    g.beginPath()
    g.moveTo(x, y0)
    g.bezierCurveTo(x - sh * 0.15, y0 - sh * 0.2, x + sh * 0.15, y0 - sh * 0.35, x, y0 - sh * 0.6)
    g.stroke()
  }
}

/**
 * The bathhouse behind the baths. It grows with the springs (`grand`, the
 * mountains moved to, 0..10): a small hall at first; then the full hall, an
 * upper floor, a west wing, an east wing with a roof garden rail, a kitchen
 * chimney, a pagoda top, festival bunting, gilded roofs, a great gate, a star.
 */
export function drawBathhouse(pal: Palette, roof: string, fullW: number, h: number, top: number, bottom: number, deckTop: number, grand = 0, x0 = 0, x1 = fullW, look = "ember", deckEnd = h): House {
  const [c, g] = canvas(fullW, h)
  // The building stands over the baths' own width (x0..x1); the deck runs the whole canvas.
  const w = x1 - x0
  g.save()
  g.translate(x0, 0)
  const colors = ROOFS[roof] ?? (ROOFS["cedar"] as RoofColors)
  const B = bottom - top
  const gold = grand >= 8
  const eaves: Eave[] = []
  // The hall: small at first, then wide, then lower to make room for floors above.
  const ends = hallEnds(grand)
  const hx0 = w * ends[0]
  const hx1 = w * ends[1]
  const hallRidge = top + B * ridgeAt(grand)
  const hallEave = top + B * eaveAt(grand)
  // Wings, behind the hall's ends.
  const wingRidge = top + B * 0.52
  const wingEave = top + B * 0.7
  if (grand >= 3) {
    block(g, pal, colors, -w * 0.02, w * 0.2, wingRidge, wingEave, bottom, gold)
    eaves.push({ x0: w * 0.01, x1: w * 0.17, y: wingEave })
  }
  if (grand >= 4) {
    block(g, pal, colors, w * 0.8, w * 1.02, wingRidge, wingEave, bottom, gold)
    eaves.push({ x0: w * 0.83, x1: w * 0.99, y: wingEave })
  }
  if (grand >= 5) {
    // The kitchen's chimney on the east wing.
    const cx = w * 0.92
    g.fillStyle = mix(pal.stoneDark, "#000000", 0.1)
    g.fillRect(cx - B * 0.035, wingRidge - B * 0.16, B * 0.07, B * 0.22)
    g.fillStyle = pal.stone
    g.fillRect(cx - B * 0.045, wingRidge - B * 0.17, B * 0.09, B * 0.03)
  }
  let ridgeY = hallRidge
  if (grand >= 2) {
    // The upper floor (and, later, a pagoda top above it).
    const ur = top + B * (grand >= 6 ? 0.2 : 0.08)
    const ue = top + B * (grand >= 6 ? 0.33 : 0.27)
    block(g, pal, colors, w * 0.3, w * 0.7, ur, ue, hallRidge + B * 0.06, gold)
    eaves.push({ x0: w * 0.36, x1: w * 0.64, y: ue })
    ridgeY = ur
    if (grand >= 6) {
      block(g, pal, colors, w * 0.42, w * 0.58, top + B * 0.03, top + B * 0.13, ur + B * 0.03, gold)
      ridgeY = top + B * 0.03
    }
  }
  block(g, pal, colors, hx0, hx1, hallRidge, hallEave, bottom, gold)
  eaves.unshift({ x0: hx0 + (hx1 - hx0) * 0.06, x1: hx1 - (hx1 - hx0) * 0.06, y: hallEave })
  const sw = Math.min((hx1 - hx0) * 0.32, B * 0.9)
  const sh = (hallEave - hallRidge) * 0.38
  sign(g, colors, w / 2, hallRidge + (hallEave - hallRidge) * 0.22, sw, sh)
  const seats: Eave = { x0: hx0 + (hx1 - hx0) * 0.2, x1: hx1 - (hx1 - hx0) * 0.2, y: hallRidge }
  if (grand >= 4) {
    // The roof garden's rail and pots along the hall's ridge.
    g.strokeStyle = mix(colors.trim, "#ffffff", 0.2)
    g.lineWidth = Math.max(1, B * 0.008)
    const railY = hallRidge - B * 0.03
    g.beginPath()
    g.moveTo(seats.x0, railY)
    g.lineTo(seats.x1, railY)
    for (let x = seats.x0; x <= seats.x1 + 1; x += (seats.x1 - seats.x0) / 10) {
      g.moveTo(x, railY)
      g.lineTo(x, hallRidge)
    }
    g.stroke()
    for (const k of [0.04, 0.96]) {
      const px = seats.x0 + (seats.x1 - seats.x0) * k
      g.fillStyle = "#b8643a"
      g.fillRect(px - B * 0.02, hallRidge - B * 0.04, B * 0.04, B * 0.04)
      g.fillStyle = "#6fcf6a"
      g.beginPath()
      g.arc(px, hallRidge - B * 0.06, B * 0.035, 0, Math.PI * 2)
      g.fill()
    }
  }
  if (grand >= 7) {
    // Festival bunting from the hall's corners to the upper floor.
    const flags = ["#ff6b6b", "#ffe36b", "#6bc8ff", "#7ee08a", "#ff9ad0"]
    const lines: [number, number, number, number][] = [
      [hx0 + (hx1 - hx0) * 0.05, hallEave - B * 0.12, w * 0.36, ridgeY + B * 0.12],
      [w * 0.64, ridgeY + B * 0.12, hx1 - (hx1 - hx0) * 0.05, hallEave - B * 0.12],
    ]
    for (const [ax, ay, bx, by] of lines) {
      g.strokeStyle = "rgba(255,255,255,0.6)"
      g.lineWidth = Math.max(1, B * 0.005)
      g.beginPath()
      g.moveTo(ax, ay)
      g.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + B * 0.06, bx, by)
      g.stroke()
      for (let i = 1; i < 9; i++) {
        const k = i / 9
        const x = ax + (bx - ax) * k
        const y = (1 - k) * (1 - k) * ay + 2 * (1 - k) * k * (Math.max(ay, by) + B * 0.06) + k * k * by
        g.fillStyle = flags[i % flags.length] as string
        g.beginPath()
        g.moveTo(x - B * 0.018, y)
        g.lineTo(x + B * 0.018, y)
        g.lineTo(x, y + B * 0.045)
        g.closePath()
        g.fill()
      }
    }
  }
  if (grand >= 10) {
    // A star on the very top.
    g.drawImage(glow("#fff3a0"), w / 2 - B * 0.12, ridgeY - B * 0.16, B * 0.24, B * 0.24)
    g.fillStyle = "#ffe36a"
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 === 0 ? B * 0.05 : B * 0.02
      g.lineTo(w / 2 + Math.cos(a) * r, ridgeY - B * 0.04 + Math.sin(a) * r)
    }
    g.closePath()
    g.fill()
  }
  g.restore()
  // The deck.
  const deck = g.createLinearGradient(0, deckTop, 0, h)
  deck.addColorStop(0, pal.deck)
  deck.addColorStop(1, pal.deckDark)
  g.fillStyle = deck
  g.fillRect(0, deckTop, fullW, h - deckTop)
  g.strokeStyle = withAlpha(pal.deckDark, 0.6)
  g.lineWidth = Math.max(1, h * 0.003)
  for (let y = deckTop + h * 0.04; y < h; y += h * 0.045) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(fullW, y)
    g.stroke()
  }
  g.fillStyle = withAlpha("#ffffff", 0.12)
  g.fillRect(0, deckTop, fullW, Math.max(1, h * 0.006))
  // The place's own things about the deck: down its edges and in its open corners, clear of the stations.
  const [place = "ember", light = ""] = look.split(":")
  const deckH = deckEnd - deckTop
  const tall = w < deckH * 1.6
  const spots = tall
    ? [[0.93, 0.2], [0.06, 0.42], [0.94, 0.5], [0.05, 0.68], [0.93, 0.78], [0.6, 0.94], [0.94, 0.95]]
    : [[0.22, 0.3], [0.5, 0.95], [0.4, 0.3], [0.68, 0.3], [0.97, 0.6], [0.22, 0.97], [0.76, 0.97]]
  const ps = Math.min(w * 0.11, deckH * 0.13)
  for (const [k, [px, py]] of spots.entries()) paintProp(g, place, light, x0 + w * (px as number), deckTop + deckH * (py as number), ps * (0.8 + (k % 3) * 0.15), k, pal)
  g.save()
  g.translate(x0, 0)
  if (grand >= 9) {
    // The great gate where dragons land.
    const gx = w * 0.09
    const gw = B * 0.5
    const gy = deckTop + (h - deckTop) * 0.02
    const gh = B * 0.42
    g.fillStyle = "#d8402a"
    g.fillRect(gx - gw / 2 + gw * 0.08, gy - gh, gw * 0.08, gh)
    g.fillRect(gx + gw / 2 - gw * 0.16, gy - gh, gw * 0.08, gh)
    g.fillRect(gx - gw / 2, gy - gh * 0.8, gw, gh * 0.07)
    g.fillStyle = "#2a1d1a"
    g.beginPath()
    g.moveTo(gx - gw * 0.62, gy - gh * 0.98)
    g.quadraticCurveTo(gx, gy - gh * 1.08, gx + gw * 0.62, gy - gh * 0.98)
    g.lineTo(gx + gw * 0.56, gy - gh * 0.9)
    g.lineTo(gx - gw * 0.56, gy - gh * 0.9)
    g.closePath()
    g.fill()
  }
  g.restore()
  for (const e of eaves) {
    e.x0 += x0
    e.x1 += x0
  }
  seats.x0 += x0
  seats.x1 += x0
  return { canvas: c, ridgeY, eaveY: hallEave, seats, eaves }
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
