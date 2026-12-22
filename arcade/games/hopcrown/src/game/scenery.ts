// The pond itself: water, banks, reeds, lily pads and boulders. The backdrop
// is painted once a size and kept; pads are kept as pictures too, and only
// placed each frame.

import { Rng } from "../core/rng.ts"
import { fade, mix, type Theme } from "./themes.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

/** How far each bank reaches into the frame, in pixels; 0 for none. */
export type Banks = { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number }

export function paintBackdrop(g: G, w: number, h: number, theme: Theme, banks: Banks, dark: boolean, seed = 5): void {
  const rng = new Rng(seed)
  const water = g.createLinearGradient(0, 0, w * 0.25, h)
  water.addColorStop(0, theme.water[0])
  water.addColorStop(0.45, theme.water[1])
  water.addColorStop(1, theme.water[2])
  g.fillStyle = water
  g.fillRect(0, 0, w, h)
  const unit = Math.min(w, h)

  // Light through the water: soft pools, then thin wandering rings.
  for (let i = 0; i < 7; i++) {
    const x = rng.next() * w
    const y = rng.next() * h
    const r = unit * (0.2 + rng.next() * 0.3)
    const glow = g.createRadialGradient(x, y, 0, x, y, r)
    glow.addColorStop(0, fade(theme.shine, dark ? 0.08 : 0.2))
    glow.addColorStop(1, fade(theme.shine, 0))
    g.fillStyle = glow
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  g.lineCap = "round"
  for (let i = 0; i < 46; i++) {
    const x = rng.next() * w
    const y = rng.next() * h
    const r = unit * (0.02 + rng.next() * 0.05)
    g.strokeStyle = fade(theme.shine, (dark ? 0.05 : 0.13) + rng.next() * 0.07)
    g.lineWidth = 1 + rng.next() * 1.6
    g.beginPath()
    const from = rng.next() * TAU
    g.ellipse(x, y, r * 1.7, r * 0.6, 0, from, from + 1.4 + rng.next() * 2.4)
    g.stroke()
  }
  if (theme.air === "aurora") paintAurora(g, w, h, rng, dark)

  if (banks.top > 0) bank(g, w, h, theme, "top", banks.top, rng, dark)
  if (banks.bottom > 0) bank(g, w, h, theme, "bottom", banks.bottom, rng, dark)
  if (banks.left > 0) bank(g, w, h, theme, "left", banks.left, rng, dark)
  if (banks.right > 0) bank(g, w, h, theme, "right", banks.right, rng, dark)
}

function paintAurora(g: G, w: number, h: number, rng: Rng, dark: boolean): void {
  for (const [k, c] of ["#6dffc0", "#8d7bff", "#5fd6ff"].entries()) {
    const y = h * (0.2 + k * 0.24)
    const f = g.createLinearGradient(0, y - h * 0.14, 0, y + h * 0.16)
    f.addColorStop(0, fade(c, 0))
    f.addColorStop(0.5, fade(c, dark ? 0.24 : 0.26))
    f.addColorStop(1, fade(c, 0))
    g.fillStyle = f
    g.beginPath()
    g.moveTo(0, y)
    g.bezierCurveTo(w * 0.3, y - h * 0.18, w * 0.6, y + h * 0.16, w, y - h * 0.05)
    g.lineTo(w, y + h * 0.13)
    g.bezierCurveTo(w * 0.6, y + h * 0.3, w * 0.3, y - h * 0.02, 0, y + h * 0.16)
    g.fill()
  }
  g.fillStyle = "#ffffff"
  for (let i = 0; i < 60; i++) {
    g.globalAlpha = 0.25 + rng.next() * 0.5
    g.beginPath()
    g.arc(rng.next() * w, rng.next() * h, 0.6 + rng.next() * 1.1, 0, TAU)
    g.fill()
  }
  g.globalAlpha = 1
}

function bank(g: G, w: number, h: number, theme: Theme, side: "top" | "bottom" | "left" | "right", reach: number, rng: Rng, dark: boolean): void {
  // Drawn as if it were the top bank, then turned into place.
  const along = side === "top" || side === "bottom" ? w : h
  g.save()
  if (side === "bottom") {
    g.translate(0, h)
    g.scale(1, -1)
  } else if (side === "left") g.transform(0, 1, 1, 0, 0, 0)
  else if (side === "right") {
    g.translate(w, 0)
    g.transform(0, 1, -1, 0, 0, 0)
  }
  const a = rng.next() * 9
  const wave = (x: number) => reach + Math.sin(x * 0.021 + a) * 5 + Math.sin(x * 0.05 + a * 2) * 2.5
  const edge = (drop: number) => {
    g.beginPath()
    g.moveTo(-4, -4)
    g.lineTo(-4, wave(0) + drop)
    for (let x = 0; x <= along + 8; x += 8) g.lineTo(x, wave(x) + drop)
    g.lineTo(along + 8, -4)
    g.closePath()
  }
  g.fillStyle = fade(theme.water[2], dark ? 0.55 : 0.35)
  edge(9)
  g.fill()
  g.fillStyle = mix(theme.bank[1], "#1c1408", 0.32)
  edge(4)
  g.fill()
  const ground = g.createLinearGradient(0, 0, 0, reach)
  ground.addColorStop(0, theme.bank[1])
  ground.addColorStop(1, theme.bank[0])
  g.fillStyle = ground
  edge(0)
  g.fill()
  g.save()
  edge(-1)
  g.clip()
  for (let i = 0; i < along / 16; i++) {
    g.fillStyle = fade(i % 2 ? theme.grass[1] : "#ffffff", i % 2 ? 0.25 : dark ? 0.04 : 0.12)
    g.beginPath()
    g.ellipse(rng.next() * along, rng.next() * reach, 10 + rng.next() * 26, 5 + rng.next() * 9, rng.next() * 3, 0, TAU)
    g.fill()
  }
  g.restore()
  // Pebbles at the water's edge.
  for (let x = rng.next() * 30; x < along; x += 26 + rng.next() * 60) {
    const r = 2.5 + rng.next() * 5
    g.fillStyle = mix(theme.rock[1], theme.rock[0], rng.next())
    g.beginPath()
    g.ellipse(x, wave(x) - 1, r * 1.3, r * 0.9, 0, 0, TAU)
    g.fill()
  }
  g.restore()

  // Plants stand upright whichever way the bank lies.
  const place = (t: number, depth: number): [number, number] => {
    const x = t * along
    const y = wave(x) - depth
    return side === "top" ? [x, y] : side === "bottom" ? [x, h - y] : side === "left" ? [y, x] : [w - y, x]
  }
  const tufts = Math.round(along / 34)
  for (let i = 0; i < tufts; i++) {
    const [x, y] = place((i + rng.next()) / tufts, 3 + rng.next() * 10)
    tuft(g, x, y, 7 + rng.next() * 9, theme.grass, rng)
  }
  for (let i = 0; i < Math.round(along / 110); i++) {
    const [x, y] = place(rng.next(), 8 + rng.next() * Math.min(26, reach * 0.4))
    flower(g, x, y, 3 + rng.next() * 2.5, theme.bloom)
  }
}

function tuft(g: G, x: number, y: number, s: number, grass: readonly [string, string], rng: Rng): void {
  g.lineCap = "round"
  for (let k = -2; k <= 2; k++) {
    g.strokeStyle = k % 2 ? grass[1] : grass[0]
    g.lineWidth = Math.max(1.6, s * 0.18)
    g.beginPath()
    g.moveTo(x + k * s * 0.14, y + s * 0.2)
    g.quadraticCurveTo(x + k * s * 0.2, y - s * 0.5, x + k * s * 0.42 + rng.next() * 2, y - s * (0.75 + rng.next() * 0.4))
    g.stroke()
  }
}

export function flower(g: G, x: number, y: number, r: number, bloom: readonly [string, string]): void {
  g.fillStyle = bloom[0]
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - 0.3
    g.beginPath()
    g.arc(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, r * 0.62, 0, TAU)
    g.fill()
  }
  g.fillStyle = bloom[1]
  g.beginPath()
  g.arc(x, y, r * 0.55, 0, TAU)
  g.fill()
}

/** Cattails growing from x, y; `sway` leans them. */
export function reeds(g: G, x: number, y: number, s: number, theme: Theme, sway: number, n = 4, flip = 1): void {
  g.lineCap = "round"
  for (let i = 0; i < n; i++) {
    const lean = flip * (0.06 + i * 0.07) + sway * (0.6 + i * 0.15)
    const tall = s * (1 - (i % 3) * 0.18)
    const bx = x + flip * i * s * 0.09
    const tx = bx + lean * tall
    const ty = y - tall
    g.strokeStyle = i % 2 ? theme.grass[1] : theme.grass[0]
    g.lineWidth = Math.max(2, s * 0.028)
    g.beginPath()
    g.moveTo(bx, y)
    g.quadraticCurveTo(bx + lean * tall * 0.3, y - tall * 0.6, tx, ty)
    g.stroke()
    if (i % 2 === 0) {
      g.strokeStyle = "#6b4128"
      g.lineWidth = Math.max(4, s * 0.075)
      g.beginPath()
      g.moveTo(tx - lean * tall * 0.06, ty + tall * 0.05)
      g.lineTo(tx + lean * tall * 0.05, ty - tall * 0.1)
      g.stroke()
    } else {
      g.lineWidth = Math.max(3, s * 0.05)
      g.beginPath()
      g.moveTo(bx + flip * s * 0.05, y)
      g.quadraticCurveTo(bx + flip * s * 0.12, y - tall * 0.5, bx + flip * s * 0.34 + sway * s, y - tall * 0.72)
      g.stroke()
    }
  }
}

/** One lily pad, painted at r = `r` pixels in a box of 2.2 r. The notch turns with `turn`. */
export function paintPad(r: number, theme: Theme, turn: number, bloom: boolean, scale: number): HTMLCanvasElement {
  const c = document.createElement("canvas")
  const px = Math.ceil(r * 2.3 * scale)
  c.width = c.height = px
  const g = c.getContext("2d")
  if (!g) return c
  g.scale(scale, scale)
  g.translate((r * 2.3) / 2, (r * 2.3) / 2)
  const shape = (k: number) => {
    g.beginPath()
    g.moveTo(Math.cos(turn) * r * 0.16, Math.sin(turn) * r * 0.16 * 0.94)
    for (let i = 0; i <= 40; i++) {
      const a = turn + 0.2 + (i / 40) * (TAU - 0.4)
      const wob = 1 + Math.sin(a * 5 + turn * 3) * 0.012
      g.lineTo(Math.cos(a) * r * k * wob, Math.sin(a) * r * k * 0.94 * wob)
    }
    g.closePath()
  }
  g.lineJoin = "round"
  // Its shadow on the water, its edge, its face.
  g.save()
  g.translate(0, r * 0.1)
  g.fillStyle = fade(theme.water[2], 0.5)
  shape(1.03)
  g.fill()
  g.restore()
  g.fillStyle = theme.pad[2]
  shape(1)
  g.fill()
  g.save()
  g.translate(0, -r * 0.035)
  const f = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05)
  f.addColorStop(0, theme.pad[0])
  f.addColorStop(1, theme.pad[1])
  g.fillStyle = f
  shape(0.955)
  g.fill()
  g.clip()
  g.strokeStyle = fade(theme.pad[3], 0.5)
  g.lineWidth = Math.max(1, r * 0.032)
  g.lineCap = "round"
  for (let i = 1; i < 10; i++) {
    const a = turn + 0.2 + (i / 10) * (TAU - 0.4)
    g.beginPath()
    g.moveTo(Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.15)
    g.quadraticCurveTo(Math.cos(a + 0.07) * r * 0.55, Math.sin(a + 0.07) * r * 0.52, Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.81)
    g.stroke()
  }
  g.strokeStyle = fade(theme.pad[3], 0.65)
  g.lineWidth = Math.max(1, r * 0.045)
  shape(0.93)
  g.stroke()
  g.restore()
  if (bloom) lotus(g, Math.cos(turn + 0.5) * r * 0.74, Math.sin(turn + 0.5) * r * 0.66, r * 0.24, theme.bloom)
  return c
}

export function lotus(g: G, x: number, y: number, s: number, bloom: readonly [string, string], open = 1): void {
  g.save()
  g.translate(x, y)
  for (const [ring, len, wide] of [[0, 1.15, 0.36], [1, 0.85, 0.32], [2, 0.5, 0.25]] as const) {
    const n = 7 - ring * 1
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.45
      const l = s * len * (0.45 + 0.55 * open)
      g.save()
      g.scale(1, 0.72)
      g.rotate(a)
      g.fillStyle = mix(bloom[1], bloom[0], 0.25 + ring * 0.3)
      g.beginPath()
      g.moveTo(0, 0)
      g.quadraticCurveTo(-s * wide, -l * 0.55, 0, -l)
      g.quadraticCurveTo(s * wide, -l * 0.55, 0, 0)
      g.fill()
      g.restore()
    }
  }
  g.fillStyle = "#ffd34d"
  g.beginPath()
  g.ellipse(0, 0, s * 0.2, s * 0.15, 0, 0, TAU)
  g.fill()
  g.restore()
}

export function paintRock(r: number, theme: Theme, scale: number, flip: boolean): HTMLCanvasElement {
  const c = document.createElement("canvas")
  const px = Math.ceil(r * 2.3 * scale)
  c.width = c.height = px
  const g = c.getContext("2d")
  if (!g) return c
  g.scale(scale, scale)
  g.translate((r * 2.3) / 2, (r * 2.3) / 2)
  if (flip) g.scale(-1, 1)
  g.fillStyle = fade(theme.water[2], 0.55)
  g.beginPath()
  g.ellipse(0, r * 0.34, r * 0.98, r * 0.56, 0, 0, TAU)
  g.fill()
  const shape = () => {
    g.beginPath()
    g.moveTo(-r * 0.84, r * 0.34)
    g.bezierCurveTo(-r * 0.96, -r * 0.24, -r * 0.5, -r * 0.8, -r * 0.05, -r * 0.76)
    g.bezierCurveTo(r * 0.5, -r * 0.74, r * 0.94, -r * 0.2, r * 0.84, r * 0.34)
    g.bezierCurveTo(r * 0.5, r * 0.66, -r * 0.5, r * 0.66, -r * 0.84, r * 0.34)
    g.closePath()
  }
  const f = g.createLinearGradient(-r * 0.4, -r * 0.8, r * 0.3, r * 0.6)
  f.addColorStop(0, theme.rock[0])
  f.addColorStop(1, theme.rock[1])
  g.fillStyle = f
  shape()
  g.fill()
  g.save()
  shape()
  g.clip()
  g.fillStyle = fade(mix(theme.rock[1], "#101820", 0.4), 0.5)
  g.beginPath()
  g.moveTo(r * 0.1, -r * 0.8)
  g.quadraticCurveTo(r * 0.36, 0, r * 0.1, r * 0.8)
  g.lineTo(r, r * 0.8)
  g.lineTo(r, -r * 0.8)
  g.fill()
  g.fillStyle = theme.grass[1]
  for (const [x, y, s] of [[-0.5, -0.5, 0.3], [-0.2, -0.7, 0.28], [0.16, -0.7, 0.2]] as const) {
    g.beginPath()
    g.ellipse(x * r, y * r, s * r, s * r * 0.5, -0.4, 0, TAU)
    g.fill()
  }
  g.restore()
  // Water laps at it.
  g.strokeStyle = fade(theme.shine, 0.55)
  g.lineWidth = Math.max(1, r * 0.05)
  g.lineCap = "round"
  g.beginPath()
  g.ellipse(0, r * 0.36, r * 0.95, r * 0.4, 0, 0.25, Math.PI - 0.25)
  g.stroke()
  return c
}

/** The log where frogs dry off after a swim. */
export function paintLog(g: G, x: number, y: number, w: number, h: number, dark: boolean): void {
  const r = h / 2
  g.fillStyle = "rgba(20, 14, 8, 0.25)"
  g.beginPath()
  g.roundRect(x, y + 3, w, h, r)
  g.fill()
  const f = g.createLinearGradient(0, y, 0, y + h)
  f.addColorStop(0, dark ? "#7d5a3c" : "#b98a5c")
  f.addColorStop(1, dark ? "#4a3220" : "#7f5634")
  g.fillStyle = f
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
  g.strokeStyle = dark ? "rgba(30, 18, 8, 0.4)" : "rgba(80, 48, 22, 0.35)"
  g.lineWidth = 1.4
  g.lineCap = "round"
  for (const [a, b, k] of [[0.1, 0.42, 0.4], [0.5, 0.9, 0.34], [0.2, 0.66, 0.68], [0.74, 0.88, 0.7]] as const) {
    g.beginPath()
    g.moveTo(x + w * a, y + h * k)
    g.lineTo(x + w * b, y + h * k)
    g.stroke()
  }
  g.fillStyle = dark ? "#a8835d" : "#e3bd8c"
  g.beginPath()
  g.ellipse(x + w - r * 0.55, y + r, r * 0.55, r * 0.9, 0, 0, TAU)
  g.fill()
  g.strokeStyle = dark ? "#7d5a3c" : "#b98a5c"
  g.beginPath()
  g.ellipse(x + w - r * 0.55, y + r, r * 0.28, r * 0.5, 0, 0, TAU)
  g.stroke()
}
