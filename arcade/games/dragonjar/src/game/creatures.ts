// The creatures, drawn in code: soft gummy bodies with a light from the upper
// left, a rim of reflected light below, and each kind's own features. A
// body's sprite (shape, shading, features, hat) is drawn once per size and
// cached; eyes and mouth are drawn live so they can look, blink and grin.

import { EGG } from "../sim/kinds.ts"

export type Palette = { readonly body: string; readonly light: string; readonly dark: string; readonly accent: string }

export const PALETTES: readonly Palette[] = [
  { body: "#5ad8ff", light: "#d4f8ff", dark: "#1e86c2", accent: "#ffffff" }, // Drip
  { body: "#a3e35a", light: "#ecffc2", dark: "#4f9520", accent: "#3f8a2a" }, // Bloop
  { body: "#c49bff", light: "#f2e6ff", dark: "#7a4fd0", accent: "#fff1a8" }, // Fuzzle
  { body: "#ffae86", light: "#fff0e4", dark: "#d06c46", accent: "#ff8fb0" }, // Bean
  { body: "#43d197", light: "#cff8e5", dark: "#178a5b", accent: "#e9ffd4" }, // Hoppit
  { body: "#ffa043", light: "#ffe6bd", dark: "#cf6116", accent: "#8a4a1f" }, // Prickle
  { body: "#5c9cff", light: "#d6e6ff", dark: "#2a58c8", accent: "#ffe9c4" }, // Snuffle
  { body: "#9b6bff", light: "#e6d9ff", dark: "#5531c4", accent: "#3b1f86" }, // Batling
  { body: "#ff5c74", light: "#ffd6dc", dark: "#bf2445", accent: "#ffe0a3" }, // Wyrmling
  { body: "#fff1cf", light: "#ffffff", dark: "#dcb062", accent: "#ff9a4a" }, // Dragon Egg
]

/** Where a kind's eyes sit and how big (in radii), and its mouth. */
export type Face = { readonly ex: number; readonly ey: number; readonly er: number; readonly my: number; readonly mw: number }

export const FACES: readonly Face[] = [
  { ex: 0.36, ey: 0.05, er: 0.21, my: 0.42, mw: 0.2 },
  { ex: 0.36, ey: -0.08, er: 0.2, my: 0.32, mw: 0.24 },
  { ex: 0.36, ey: -0.1, er: 0.22, my: 0.3, mw: 0.2 },
  { ex: 0.34, ey: -0.05, er: 0.18, my: 0.3, mw: 0.18 },
  { ex: 0.42, ey: -0.74, er: 0.21, my: 0.12, mw: 0.42 },
  { ex: 0.32, ey: -0.08, er: 0.17, my: 0.36, mw: 0.16 },
  { ex: 0.36, ey: -0.28, er: 0.16, my: 0.55, mw: 0.22 },
  { ex: 0.34, ey: -0.12, er: 0.17, my: 0.3, mw: 0.22 },
  { ex: 0.34, ey: -0.22, er: 0.15, my: 0.34, mw: 0.26 },
  { ex: 0.2, ey: -0.02, er: 0.11, my: 0.4, mw: 0 },
]

export const HAT_IDS = ["none", "party", "flowers", "beanie", "wizard", "crown", "bow", "chef", "pirate", "mushroom", "space", "horns"] as const
export type HatId = (typeof HAT_IDS)[number]

/** Sprites are drawn into a square this many radii across (room for wings and hats). */
export const SPRITE_SPAN = 3.4

const TAU = Math.PI * 2

function shade(g: CanvasRenderingContext2D, R: number, p: Palette): CanvasGradient {
  const grad = g.createRadialGradient(-0.38 * R, -0.45 * R, R * 0.05, -0.1 * R, -0.1 * R, R * 1.25)
  grad.addColorStop(0, p.light)
  grad.addColorStop(0.42, p.body)
  grad.addColorStop(1, p.dark)
  return grad
}

/** The gloss: a bright spot above, a soft rim of light below. */
function gloss(g: CanvasRenderingContext2D, R: number, p: Palette, rx = 1, ry = 1): void {
  g.save()
  g.globalAlpha = 0.85
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.ellipse(-0.36 * R * rx, -0.5 * R * ry, 0.26 * R, 0.13 * R, -0.55, 0, TAU)
  g.fill()
  g.globalAlpha = 0.55
  g.beginPath()
  g.arc(-0.06 * R * rx, -0.66 * R * ry, 0.05 * R, 0, TAU)
  g.fill()
  g.globalAlpha = 0.35
  g.strokeStyle = p.light
  g.lineWidth = R * 0.08
  g.lineCap = "round"
  g.beginPath()
  g.ellipse(0, 0, R * rx * 0.86, R * ry * 0.86, 0, 0.35, Math.PI - 0.35)
  g.stroke()
  g.restore()
}

function outline(g: CanvasRenderingContext2D, R: number, p: Palette): void {
  g.strokeStyle = p.dark
  g.globalAlpha = 0.55
  g.lineWidth = Math.max(1, R * 0.05)
  g.stroke()
  g.globalAlpha = 1
}

function circleBody(g: CanvasRenderingContext2D, R: number, p: Palette): void {
  g.beginPath()
  g.arc(0, 0, R, 0, TAU)
  g.fillStyle = shade(g, R, p)
  g.fill()
  outline(g, R, p)
}

function blush(g: CanvasRenderingContext2D, R: number, face: Face, color = "#ff7fa8"): void {
  g.save()
  g.globalAlpha = 0.45
  g.fillStyle = color
  for (const s of [-1, 1]) {
    g.beginPath()
    g.ellipse(s * (face.ex + 0.2) * R, (face.ey + 0.26) * R, 0.13 * R, 0.08 * R, 0, 0, TAU)
    g.fill()
  }
  g.restore()
}

function tri(g: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void {
  g.beginPath()
  g.moveTo(ax, ay)
  g.lineTo(bx, by)
  g.lineTo(cx, cy)
  g.closePath()
  g.fill()
}

/** The body of a kind, centred on 0,0, radius R (px), without eyes or mouth. */
export function drawBody(g: CanvasRenderingContext2D, tier: number, R: number): void {
  const p = PALETTES[Math.min(EGG, tier)] as Palette
  const face = FACES[Math.min(EGG, tier)] as Face
  g.lineJoin = "round"
  switch (tier) {
    case 0: {
      // A drop, its tip up.
      g.beginPath()
      g.moveTo(0, -R * 1.32)
      g.bezierCurveTo(R * 0.35, -R * 0.95, R * 1.0, -R * 0.5, R, 0)
      g.arc(0, 0, R, 0, Math.PI)
      g.bezierCurveTo(-R, -R * 0.5, -R * 0.35, -R * 0.95, 0, -R * 1.32)
      g.fillStyle = shade(g, R, p)
      g.fill()
      outline(g, R, p)
      gloss(g, R, p)
      return
    }
    case 1: {
      circleBody(g, R, p)
      // A sprout.
      g.strokeStyle = p.accent
      g.lineWidth = R * 0.1
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(0, -R * 0.92)
      g.quadraticCurveTo(R * 0.05, -R * 1.2, -R * 0.02, -R * 1.34)
      g.stroke()
      g.fillStyle = "#7bd24a"
      for (const s of [-1, 1]) {
        g.beginPath()
        g.ellipse(s * R * 0.2, -R * 1.32, R * 0.22, R * 0.1, s * -0.5, 0, TAU)
        g.fill()
      }
      gloss(g, R, p)
      blush(g, R, face)
      return
    }
    case 2: {
      // Fluff all round.
      g.fillStyle = p.dark
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU
        g.beginPath()
        g.arc(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88, R * 0.2, 0, TAU)
        g.fill()
      }
      g.fillStyle = p.body
      for (let i = 0; i < 22; i++) {
        const a = ((i + 0.5) / 22) * TAU
        g.beginPath()
        g.arc(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, R * 0.17, 0, TAU)
        g.fill()
      }
      g.beginPath()
      g.arc(0, 0, R * 0.9, 0, TAU)
      g.fillStyle = shade(g, R * 0.95, p)
      g.fill()
      // A tuft on top.
      g.fillStyle = p.light
      for (const [x, r] of [
        [-0.16, 0.14],
        [0.02, 0.18],
        [0.18, 0.12],
      ] as const) {
        g.beginPath()
        g.arc(x * R, -R * 0.95, r * R, 0, TAU)
        g.fill()
      }
      gloss(g, R * 0.95, p)
      blush(g, R, face, "#ff8ad8")
      return
    }
    case 3: {
      // Round ears.
      for (const s of [-1, 1]) {
        g.beginPath()
        g.arc(s * R * 0.64, -R * 0.7, R * 0.3, 0, TAU)
        g.fillStyle = p.body
        g.fill()
        outline(g, R, p)
        g.beginPath()
        g.arc(s * R * 0.64, -R * 0.7, R * 0.16, 0, TAU)
        g.fillStyle = p.accent
        g.fill()
      }
      circleBody(g, R, p)
      gloss(g, R, p)
      blush(g, R, face)
      return
    }
    case 4: {
      // Eyes on bumps, a pale belly.
      for (const s of [-1, 1]) {
        g.beginPath()
        g.arc(s * face.ex * R, face.ey * R, R * 0.33, 0, TAU)
        g.fillStyle = p.body
        g.fill()
        outline(g, R, p)
      }
      circleBody(g, R, p)
      for (const s of [-1, 1]) {
        g.beginPath()
        g.arc(s * face.ex * R, face.ey * R + R * 0.06, R * 0.3, Math.PI * 1.1, Math.PI * 1.9)
        g.fillStyle = p.body
        g.fill()
      }
      g.beginPath()
      g.ellipse(0, R * 0.42, R * 0.62, R * 0.42, 0, 0, TAU)
      g.fillStyle = p.accent
      g.globalAlpha = 0.6
      g.fill()
      g.globalAlpha = 1
      // Spots.
      g.fillStyle = p.dark
      g.globalAlpha = 0.35
      for (const [x, y, r] of [
        [-0.55, 0.05, 0.09],
        [0.6, 0.15, 0.07],
        [0.5, -0.25, 0.06],
      ] as const) {
        g.beginPath()
        g.arc(x * R, y * R, r * R, 0, TAU)
        g.fill()
      }
      g.globalAlpha = 1
      gloss(g, R, p)
      return
    }
    case 5: {
      // Prickles over the back.
      g.fillStyle = p.accent
      const n = 13
      for (let i = 0; i < n; i++) {
        const a = Math.PI * 1.02 + (i / (n - 1)) * Math.PI * 0.96
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        const w = 0.16
        tri(
          g,
          Math.cos(a - w) * R * 0.86,
          Math.sin(a - w) * R * 0.86,
          ca * R * 1.32,
          sa * R * 1.32,
          Math.cos(a + w) * R * 0.86,
          Math.sin(a + w) * R * 0.86,
        )
      }
      circleBody(g, R, p)
      g.beginPath()
      g.ellipse(0, R * 0.25, R * 0.5, R * 0.45, 0, 0, TAU)
      g.fillStyle = p.light
      g.globalAlpha = 0.55
      g.fill()
      g.globalAlpha = 1
      g.fillStyle = "#5a2d12"
      g.beginPath()
      g.ellipse(0, R * 0.16, R * 0.1, R * 0.075, 0, 0, TAU)
      g.fill()
      gloss(g, R, p)
      blush(g, R, face)
      return
    }
    case 6: {
      // Two nub horns and a big snout.
      g.fillStyle = p.accent
      for (const s of [-1, 1]) {
        g.beginPath()
        g.ellipse(s * R * 0.42, -R * 0.86, R * 0.13, R * 0.24, s * 0.35, 0, TAU)
        g.fill()
      }
      circleBody(g, R, p)
      g.beginPath()
      g.ellipse(0, R * 0.26, R * 0.44, R * 0.3, 0, 0, TAU)
      g.fillStyle = p.light
      g.fill()
      g.fillStyle = p.dark
      for (const s of [-1, 1]) {
        g.beginPath()
        g.ellipse(s * R * 0.15, R * 0.22, R * 0.06, R * 0.09, 0, 0, TAU)
        g.fill()
      }
      gloss(g, R, p)
      return
    }
    case 7: {
      // Bat wings and pointed ears.
      g.fillStyle = p.accent
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * R * 0.7, -R * 0.35)
        g.quadraticCurveTo(s * R * 1.35, -R * 0.95, s * R * 1.62, -R * 0.42)
        g.quadraticCurveTo(s * R * 1.42, -R * 0.3, s * R * 1.46, -R * 0.06)
        g.quadraticCurveTo(s * R * 1.24, -R * 0.12, s * R * 1.18, R * 0.16)
        g.quadraticCurveTo(s * R * 1.0, R * 0.02, s * R * 0.8, R * 0.22)
        g.closePath()
        g.fill()
      }
      g.fillStyle = p.body
      for (const s of [-1, 1]) tri(g, s * R * 0.22, -R * 0.8, s * R * 0.58, -R * 1.28, s * R * 0.72, -R * 0.5)
      circleBody(g, R, p)
      g.fillStyle = "#ffffff"
      tri(g, R * 0.04, R * 0.33, R * 0.16, R * 0.33, R * 0.1, R * 0.46)
      gloss(g, R, p)
      blush(g, R, face, "#ff8ad8")
      return
    }
    case 8: {
      // Wings, curled horns, a ridge, belly plates.
      g.fillStyle = p.dark
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * R * 0.6, -R * 0.2)
        g.quadraticCurveTo(s * R * 1.2, -R * 1.1, s * R * 1.55, -R * 0.62)
        g.quadraticCurveTo(s * R * 1.25, -R * 0.4, s * R * 1.3, R * 0.02)
        g.quadraticCurveTo(s * R * 1.0, -R * 0.08, s * R * 0.8, R * 0.2)
        g.closePath()
        g.fill()
      }
      g.fillStyle = p.accent
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * R * 0.32, -R * 0.82)
        g.quadraticCurveTo(s * R * 0.5, -R * 1.42, s * R * 0.92, -R * 1.3)
        g.quadraticCurveTo(s * R * 0.6, -R * 1.18, s * R * 0.58, -R * 0.74)
        g.closePath()
        g.fill()
      }
      g.fillStyle = p.dark
      for (const x of [-0.2, 0, 0.2]) tri(g, (x - 0.1) * R, -R * 0.92, x * R, -R * (1.16 - Math.abs(x) * 0.4), (x + 0.1) * R, -R * 0.92)
      circleBody(g, R, p)
      g.save()
      g.beginPath()
      g.ellipse(0, R * 0.45, R * 0.46, R * 0.5, 0, 0, TAU)
      g.clip()
      g.fillStyle = p.accent
      g.fillRect(-R, -R, R * 2, R * 2)
      g.strokeStyle = "#e9b765"
      g.lineWidth = R * 0.05
      for (let i = 0; i < 4; i++) {
        g.beginPath()
        g.ellipse(0, R * (0.1 + i * 0.22), R * 0.5, R * 0.14, 0, 0.2, Math.PI - 0.2)
        g.stroke()
      }
      g.restore()
      g.fillStyle = p.dark
      for (const s of [-1, 1]) {
        g.beginPath()
        g.arc(s * R * 0.12, R * 0.14, R * 0.045, 0, TAU)
        g.fill()
      }
      gloss(g, R, p)
      return
    }
    default: {
      // The egg: speckled, with a crack across it and someone peeking out.
      const rx = 0.9
      g.save()
      g.globalCompositeOperation = "lighter"
      const halo = g.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 1.5)
      halo.addColorStop(0, "rgba(255, 210, 120, 0.4)")
      halo.addColorStop(1, "rgba(255, 210, 120, 0)")
      g.fillStyle = halo
      g.fillRect(-R * 1.6, -R * 1.6, R * 3.2, R * 3.2)
      g.restore()
      g.beginPath()
      g.ellipse(0, R * 0.02, R * rx, R * 1.0, 0, 0, TAU)
      g.fillStyle = shade(g, R, p)
      g.fill()
      outline(g, R, p)
      g.save()
      g.clip()
      const spots: readonly (readonly [number, number, number, string])[] = [
        [-0.45, -0.55, 0.14, "#ff9a4a"],
        [0.38, -0.62, 0.1, "#4cc3ff"],
        [0.55, 0.35, 0.16, "#ff9a4a"],
        [-0.6, 0.45, 0.12, "#a47bff"],
        [0.05, 0.7, 0.13, "#4cc3ff"],
        [-0.1, -0.85, 0.08, "#a47bff"],
        [0.7, -0.1, 0.07, "#a47bff"],
      ]
      for (const [x, y, r, c] of spots) {
        g.fillStyle = c
        g.globalAlpha = 0.75
        g.beginPath()
        g.arc(x * R, y * R, r * R, 0, TAU)
        g.fill()
      }
      g.globalAlpha = 1
      // The crack, dark inside.
      g.beginPath()
      const zig = [-0.95, -0.6, -0.35, -0.12, 0.12, 0.35, 0.6, 0.95]
      g.moveTo(zig[0] as number * R, -0.02 * R)
      zig.forEach((x, i) => {
      g.lineTo(x * R, (i % 2 ? -0.16 : 0.04) * R)
    })
      for (let i = zig.length - 1; i >= 0; i--) g.lineTo((zig[i] as number) * R, (i % 2 ? 0.02 : 0.18) * R)
      g.closePath()
      g.fillStyle = "#2a1640"
      g.fill()
      g.strokeStyle = p.dark
      g.lineWidth = R * 0.03
      g.stroke()
      g.restore()
      gloss(g, R, p, rx, 1)
      return
    }
  }
}

/** A hat on top of a kind of radius R. */
export function drawHat(g: CanvasRenderingContext2D, tier: number, R: number, hat: HatId): void {
  if (hat === "none") return
  g.save()
  const lift = tier === 4 ? -R * 0.62 : tier === 9 ? -R * 0.95 : -R * 0.88
  const s = R * (tier === 0 ? 0.66 : 0.8)
  g.translate(tier === 4 ? 0 : R * 0.08, lift)
  g.rotate(tier === 4 ? 0 : 0.18)
  g.lineJoin = "round"
  switch (hat) {
    case "party": {
      g.fillStyle = "#ff5fa2"
      tri(g, -s * 0.55, s * 0.1, 0, -s * 1.3, s * 0.55, s * 0.1)
      g.strokeStyle = "#ffe066"
      g.lineWidth = s * 0.14
      for (const t of [0.3, 0.62]) {
        g.beginPath()
        g.moveTo(-s * 0.55 * (1 - t), s * 0.1 - s * 1.4 * t)
        g.lineTo(s * 0.55 * (1 - t), s * 0.1 - s * 1.4 * t + s * 0.05)
        g.stroke()
      }
      g.fillStyle = "#ffe066"
      g.beginPath()
      g.arc(0, -s * 1.32, s * 0.2, 0, TAU)
      g.fill()
      break
    }
    case "flowers": {
      const colors = ["#ff7fb0", "#ffe066", "#8fd3ff", "#c79bff", "#ff9f5a"]
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (1.15 + i * 0.175)
        const x = Math.cos(a) * s * 1.1
        const y = Math.sin(a) * s * 0.5 + s * 0.45
        g.fillStyle = colors[i] as string
        for (let k = 0; k < 5; k++) {
          const b = (k / 5) * TAU
          g.beginPath()
          g.arc(x + Math.cos(b) * s * 0.16, y + Math.sin(b) * s * 0.16, s * 0.13, 0, TAU)
          g.fill()
        }
        g.fillStyle = "#fff6c8"
        g.beginPath()
        g.arc(x, y, s * 0.1, 0, TAU)
        g.fill()
      }
      break
    }
    case "beanie": {
      g.fillStyle = "#3fb6ff"
      g.beginPath()
      g.arc(0, s * 0.2, s * 0.85, Math.PI, 0)
      g.fill()
      g.fillStyle = "#1f7fd0"
      g.fillRect(-s * 0.9, s * 0.05, s * 1.8, s * 0.3)
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(0, -s * 0.68, s * 0.26, 0, TAU)
      g.fill()
      break
    }
    case "wizard": {
      g.fillStyle = "#4b3bd6"
      g.beginPath()
      g.ellipse(0, s * 0.12, s * 0.95, s * 0.22, 0, 0, TAU)
      g.fill()
      g.beginPath()
      g.moveTo(-s * 0.5, s * 0.1)
      g.quadraticCurveTo(-s * 0.1, -s * 0.8, s * 0.35, -s * 1.55)
      g.quadraticCurveTo(s * 0.25, -s * 0.6, s * 0.5, s * 0.1)
      g.closePath()
      g.fill()
      g.fillStyle = "#ffe066"
      for (const [x, y, r] of [
        [-0.1, -0.3, 0.12],
        [0.18, -0.8, 0.09],
      ] as const) {
        g.beginPath()
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * TAU - Math.PI / 2
          const rr = k % 2 ? r * 0.45 : r
          g.lineTo(x * s + Math.cos(a) * rr * s, y * s + Math.sin(a) * rr * s)
        }
        g.closePath()
        g.fill()
      }
      break
    }
    case "crown": {
      g.fillStyle = "#ffcf3a"
      g.beginPath()
      g.moveTo(-s * 0.7, s * 0.2)
      g.lineTo(-s * 0.78, -s * 0.55)
      g.lineTo(-s * 0.38, -s * 0.15)
      g.lineTo(0, -s * 0.75)
      g.lineTo(s * 0.38, -s * 0.15)
      g.lineTo(s * 0.78, -s * 0.55)
      g.lineTo(s * 0.7, s * 0.2)
      g.closePath()
      g.fill()
      g.strokeStyle = "#c98a12"
      g.lineWidth = s * 0.06
      g.stroke()
      g.fillStyle = "#ff4f7a"
      g.beginPath()
      g.arc(0, -s * 0.05, s * 0.12, 0, TAU)
      g.fill()
      g.fillStyle = "#4cc3ff"
      for (const x of [-0.42, 0.42]) {
        g.beginPath()
        g.arc(x * s, s * 0.02, s * 0.08, 0, TAU)
        g.fill()
      }
      break
    }
    case "bow": {
      g.fillStyle = "#ff5f7e"
      g.strokeStyle = "#a82448"
      g.lineWidth = s * 0.07
      for (const side of [-1, 1]) {
        g.beginPath()
        g.moveTo(0, -s * 0.05)
        g.quadraticCurveTo(side * s * 0.45, -s * 0.75, side * s * 0.95, -s * 0.42)
        g.quadraticCurveTo(side * s * 0.8, 0, side * s * 0.92, s * 0.3)
        g.quadraticCurveTo(side * s * 0.4, s * 0.42, 0, -s * 0.05)
        g.fill()
        g.stroke()
      }
      g.fillStyle = "#ffb3c4"
      g.beginPath()
      g.arc(0, -s * 0.05, s * 0.2, 0, TAU)
      g.fill()
      g.stroke()
      break
    }
    case "chef": {
      g.fillStyle = "#ffffff"
      g.strokeStyle = "#c9c2dc"
      g.lineWidth = s * 0.06
      for (const [x, y, rr] of [
        [-0.42, -0.62, 0.4],
        [0.42, -0.62, 0.4],
        [0, -0.86, 0.48],
      ] as const) {
        g.beginPath()
        g.arc(x * s, y * s, rr * s, 0, TAU)
        g.stroke()
        g.fill()
      }
      g.beginPath()
      g.roundRect(-s * 0.56, -s * 0.6, s * 1.12, s * 0.8, s * 0.1)
      g.fill()
      g.fillStyle = "#ece7f6"
      g.fillRect(-s * 0.6, s * 0.0, s * 1.2, s * 0.24)
      break
    }
    case "pirate": {
      g.fillStyle = "#33264f"
      g.strokeStyle = "#ffd34a"
      g.lineWidth = s * 0.09
      g.beginPath()
      g.moveTo(-s * 1.08, s * 0.16)
      g.quadraticCurveTo(-s * 0.72, -s * 0.5, -s * 0.36, -s * 0.52)
      g.quadraticCurveTo(0, -s * 1.12, s * 0.36, -s * 0.52)
      g.quadraticCurveTo(s * 0.72, -s * 0.5, s * 1.08, s * 0.16)
      g.quadraticCurveTo(0, -s * 0.22, -s * 1.08, s * 0.16)
      g.closePath()
      g.fill()
      g.stroke()
      // A little star where the skull would be.
      g.fillStyle = "#fff6c8"
      g.beginPath()
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU - Math.PI / 2
        const rr = (k % 2 ? 0.1 : 0.23) * s
        g.lineTo(Math.cos(a) * rr, -s * 0.46 + Math.sin(a) * rr)
      }
      g.closePath()
      g.fill()
      break
    }
    case "mushroom": {
      const cap = g.createLinearGradient(0, -s, 0, s * 0.3)
      cap.addColorStop(0, "#ff7a6a")
      cap.addColorStop(1, "#d8344a")
      g.fillStyle = cap
      g.beginPath()
      g.moveTo(-s * 1.05, s * 0.2)
      g.bezierCurveTo(-s * 1.0, -s * 1.15, s * 1.0, -s * 1.15, s * 1.05, s * 0.2)
      g.quadraticCurveTo(0, s * 0.42, -s * 1.05, s * 0.2)
      g.fill()
      g.fillStyle = "#fff4e2"
      for (const [x, y, rr] of [
        [-0.5, -0.2, 0.2],
        [0.12, -0.5, 0.22],
        [0.6, -0.08, 0.15],
        [0.02, 0.06, 0.12],
      ] as const) {
        g.beginPath()
        g.ellipse(x * s, y * s, rr * s, rr * s * 0.85, 0, 0, TAU)
        g.fill()
      }
      break
    }
    case "space": {
      // A clear dome over the whole head, on a white collar, with a red lamp.
      g.fillStyle = "rgba(200, 235, 255, 0.28)"
      g.strokeStyle = "rgba(240, 250, 255, 0.95)"
      g.lineWidth = s * 0.1
      g.beginPath()
      g.arc(0, s * 0.62, s * 1.12, Math.PI * 1.04, Math.PI * 1.96)
      g.stroke()
      g.fill()
      g.lineWidth = s * 0.09
      g.beginPath()
      g.moveTo(0, -s * 0.5)
      g.lineTo(0, -s * 0.92)
      g.stroke()
      g.fillStyle = "#ff5f6d"
      g.beginPath()
      g.arc(0, -s * 1.0, s * 0.17, 0, TAU)
      g.fill()
      g.strokeStyle = "rgba(255,255,255,0.85)"
      g.lineWidth = s * 0.12
      g.beginPath()
      g.arc(0, s * 0.62, s * 0.86, Math.PI * 1.14, Math.PI * 1.36)
      g.stroke()
      break
    }
    case "horns": {
      g.strokeStyle = "#b8762a"
      g.lineWidth = s * 0.06
      const horn = g.createLinearGradient(0, -s * 1.1, 0, s * 0.2)
      horn.addColorStop(0, "#fff3b0")
      horn.addColorStop(1, "#ffb347")
      g.fillStyle = horn
      for (const side of [-1, 1]) {
        g.beginPath()
        g.moveTo(side * s * 0.22, s * 0.18)
        g.quadraticCurveTo(side * s * 0.4, -s * 0.5, side * s * 1.0, -s * 1.02)
        g.quadraticCurveTo(side * s * 1.0, -s * 0.25, side * s * 0.72, s * 0.22)
        g.closePath()
        g.fill()
        g.stroke()
      }
      break
    }
  }
  g.restore()
}

export type FaceState = {
  /** Where the eyes look, as a unit-ish vector. */
  lookX: number
  lookY: number
  /** 0 open .. 1 shut. */
  blink: number
  /** Eyes wide (a match is coming). */
  wide: boolean
  mood: "happy" | "oh" | "worried" | "grin" | "tongue" | "smirk"
  /** One eye shut: -1 the left, 1 the right. */
  wink?: number
}

/** Eyes and mouth, live. Drawn in the body's frame. */
export function drawFace(g: CanvasRenderingContext2D, tier: number, R: number, f: FaceState): void {
  const face = FACES[Math.min(EGG, tier)] as Face
  const er = face.er * R * (f.wide ? 1.18 : 1)
  const egg = tier >= EGG
  for (const s of [-1, 1]) {
    const x = s * face.ex * R
    const y = face.ey * R
    if (f.blink > 0.6 || f.wink === s) {
      g.strokeStyle = "#2a1640"
      g.lineWidth = Math.max(1, er * 0.32)
      g.lineCap = "round"
      g.beginPath()
      g.arc(x, y - er * 0.2, er * 0.8, Math.PI * 0.15, Math.PI * 0.85)
      g.stroke()
      continue
    }
    const open = 1 - f.blink
    g.fillStyle = egg ? "#ffd86a" : "#ffffff"
    g.beginPath()
    g.ellipse(x, y, er, er * 1.08 * open, 0, 0, TAU)
    g.fill()
    if (!egg) {
      g.strokeStyle = "rgba(42, 22, 64, 0.35)"
      g.lineWidth = Math.max(0.6, er * 0.1)
      g.stroke()
    }
    const px = x + f.lookX * er * 0.38
    const py = y + f.lookY * er * 0.38
    g.fillStyle = "#2a1640"
    g.beginPath()
    g.ellipse(px, py, er * (egg ? 0.45 : 0.62), er * (egg ? 0.7 : 0.66) * open, 0, 0, TAU)
    g.fill()
    if (!egg) {
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(px - er * 0.22, py - er * 0.26 * open, er * 0.22, 0, TAU)
      g.fill()
    }
    if (f.mood === "worried" && !egg) {
      g.strokeStyle = "#2a1640"
      g.lineWidth = Math.max(1, er * 0.22)
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(x - s * er * 0.9, y - er * 1.45)
      g.lineTo(x + s * er * 0.5, y - er * 1.15)
      g.stroke()
    }
  }
  if (face.mw <= 0) return
  const my = face.my * R
  const mw = face.mw * R
  g.strokeStyle = "#2a1640"
  g.fillStyle = "#7a2448"
  g.lineWidth = Math.max(1, R * 0.07)
  g.lineCap = "round"
  g.beginPath()
  if (f.mood === "oh") {
    g.ellipse(0, my + mw * 0.15, mw * 0.32, mw * 0.42, 0, 0, TAU)
    g.fill()
  } else if (f.mood === "grin") {
    g.moveTo(-mw, my - mw * 0.2)
    g.quadraticCurveTo(0, my + mw * 1.3, mw, my - mw * 0.2)
    g.closePath()
    g.fill()
    g.stroke()
  } else if (f.mood === "tongue") {
    g.moveTo(-mw * 0.9, my)
    g.quadraticCurveTo(0, my + mw * 0.5, mw * 0.9, my)
    g.stroke()
    g.fillStyle = "#ff7fa0"
    g.beginPath()
    g.ellipse(mw * 0.25, my + mw * 0.45, mw * 0.3, mw * 0.36, 0, 0, TAU)
    g.fill()
  } else if (f.mood === "smirk") {
    g.moveTo(-mw * 0.6, my + mw * 0.25)
    g.quadraticCurveTo(mw * 0.3, my + mw * 0.5, mw * 0.85, my - mw * 0.2)
    g.stroke()
  } else if (f.mood === "worried") {
    g.moveTo(-mw * 0.7, my + mw * 0.3)
    g.quadraticCurveTo(0, my - mw * 0.3, mw * 0.7, my + mw * 0.3)
    g.stroke()
  } else {
    g.moveTo(-mw * 0.8, my)
    g.quadraticCurveTo(0, my + mw * 0.75, mw * 0.8, my)
    g.stroke()
  }
}

/** A finished picture of a kind (body, hat, a happy face), for cards and the Book. */
export function drawPortrait(g: CanvasRenderingContext2D, tier: number, R: number, hat: HatId = "none", silhouette = false): void {
  if (silhouette) {
    g.save()
    drawBody(g, tier, R)
    g.globalCompositeOperation = "source-atop"
    g.fillStyle = "#7a66b0"
    g.fillRect(-R * 2, -R * 2, R * 4, R * 4)
    g.restore()
    return
  }
  drawBody(g, tier, R)
  drawHat(g, tier, R, hat)
  drawFace(g, tier, R, { lookX: 0.2, lookY: 0.1, blink: 0, wide: false, mood: tier >= EGG ? "happy" : "happy" })
}

// ─── Dragons ──────────────────────────────────────────────────────────────────

/** Each jar's dragon has its own make: fire, leaves, moonlight or lightning. */
export type DragonKind = "ember" | "jade" | "moon" | "storm" | "honey" | "frost"

export type DragonLook = {
  readonly kind: DragonKind
  readonly body: string
  readonly light: string
  readonly dark: string
  readonly belly: string
  readonly wing: string
  /** Its crest, horns and tail tip. */
  readonly trim: string
  /** What it breathes when it roars. */
  readonly breath: readonly string[]
}

export const DRAGONS: Readonly<Record<string, DragonLook>> = {
  pantry: { kind: "ember", body: "#ff7a3d", light: "#ffd2a8", dark: "#c2421a", belly: "#ffe1a0", wing: "#ff4f5e", trim: "#ffd34a", breath: ["#ffe45c", "#ffb347", "#ff6a3d"] },
  teacup: { kind: "jade", body: "#35c98a", light: "#c9ffe6", dark: "#13865a", belly: "#f1ffd0", wing: "#1fa3a0", trim: "#9be86a", breath: ["#9be86a", "#ffd1e8", "#ffffff"] },
  moon: { kind: "moon", body: "#9db4ff", light: "#f0f4ff", dark: "#5068c8", belly: "#ffffff", wing: "#c7a8ff", trim: "#fff6c8", breath: ["#fff6c8", "#dfe6ff", "#c7a8ff"] },
  storm: { kind: "storm", body: "#8f5bff", light: "#e2d2ff", dark: "#4b23b8", belly: "#ffe45c", wing: "#ffcf3a", trim: "#ffe45c", breath: ["#ffffff", "#ffe45c", "#8fd8ff"] },
  honey: { kind: "honey", body: "#f2a51e", light: "#fff0b8", dark: "#a4560e", belly: "#fff3cf", wing: "#ffd97a", trim: "#7a3d12", breath: ["#ffd34a", "#ffb01e", "#fff0b8"] },
  globe: { kind: "frost", body: "#58c4ea", light: "#f0fdff", dark: "#1f6fae", belly: "#ffffff", wing: "#bdeeff", trim: "#ffffff", breath: ["#ffffff", "#d6f6ff", "#8fdcff"] },
}

export const dragonOf = (jar: string): DragonLook => DRAGONS[jar] ?? (DRAGONS["pantry"] as DragonLook)

/** A dragon not yet hatched: its shape, in shadow. */
export function shadowOf(jar: string): DragonLook {
  const kind = dragonOf(jar).kind
  return { kind, body: "#7a66b0", light: "#8f7cc4", dark: "#5a4790", belly: "#7a66b0", wing: "#7a66b0", trim: "#7a66b0", breath: [] }
}

/** A flame, a leaf, a crescent or a bolt, centred at (x, y), pointing along `a`, `r` long. */
function charm(g: CanvasRenderingContext2D, kind: DragonKind, x: number, y: number, r: number, a: number, fill: string, edge: string): void {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.fillStyle = fill
  g.beginPath()
  if (kind === "ember") {
    // A flame: round at the root, a flicking tip.
    g.moveTo(-r * 0.45, 0)
    g.quadraticCurveTo(-r * 0.5, -r * 0.55, 0, -r * 0.42)
    g.quadraticCurveTo(r * 0.55, -r * 0.4, r, -r * 0.05)
    g.quadraticCurveTo(r * 0.5, r * 0.45, -r * 0.1, r * 0.4)
    g.quadraticCurveTo(-r * 0.5, r * 0.35, -r * 0.45, 0)
    g.fill()
    g.fillStyle = "rgba(255, 250, 220, 0.8)"
    g.beginPath()
    g.ellipse(-r * 0.05, 0, r * 0.25, r * 0.15, 0, 0, TAU)
    g.fill()
  } else if (kind === "jade") {
    // A leaf with its vein.
    g.moveTo(-r * 0.5, 0)
    g.quadraticCurveTo(0, -r * 0.55, r, 0)
    g.quadraticCurveTo(0, r * 0.55, -r * 0.5, 0)
    g.fill()
    g.strokeStyle = edge
    g.lineWidth = Math.max(0.6, r * 0.08)
    g.beginPath()
    g.moveTo(-r * 0.45, 0)
    g.lineTo(r * 0.8, 0)
    g.stroke()
  } else if (kind === "moon") {
    // A crescent: the outer half round, the inner a narrower curve back (no erasing: this is the play canvas).
    g.arc(0, 0, r * 0.62, -Math.PI / 2, Math.PI / 2, false)
    g.ellipse(0, 0, r * 0.28, r * 0.62, 0, Math.PI / 2, -Math.PI / 2, true)
    g.closePath()
    g.fill()
  } else if (kind === "honey") {
    // A drop of honey, fat at the root, with a light in it.
    g.moveTo(r, 0)
    g.quadraticCurveTo(r * 0.2, -r * 0.18, -r * 0.05, -r * 0.42)
    g.arc(-r * 0.15, 0, r * 0.42, -Math.PI * 0.42, Math.PI * 0.42, true)
    g.quadraticCurveTo(r * 0.2, r * 0.18, r, 0)
    g.fill()
    g.fillStyle = "rgba(255, 226, 150, 0.75)"
    g.beginPath()
    g.ellipse(-r * 0.25, -r * 0.12, r * 0.16, r * 0.1, 0.5, 0, TAU)
    g.fill()
  } else if (kind === "frost") {
    // A long crystal, one side in shade.
    g.moveTo(-r * 0.5, -r * 0.18)
    g.lineTo(r * 0.45, -r * 0.3)
    g.lineTo(r, 0)
    g.lineTo(r * 0.45, r * 0.3)
    g.lineTo(-r * 0.5, r * 0.18)
    g.closePath()
    g.fill()
    g.strokeStyle = edge
    g.lineWidth = Math.max(0.6, r * 0.06)
    g.stroke()
    g.beginPath()
    g.moveTo(-r * 0.45, 0)
    g.lineTo(r * 0.95, 0)
    g.stroke()
  } else {
    // A bolt.
    g.moveTo(-r * 0.5, -r * 0.2)
    g.lineTo(r * 0.15, -r * 0.32)
    g.lineTo(r * 0.02, -r * 0.05)
    g.lineTo(r, -r * 0.1)
    g.lineTo(-r * 0.05, r * 0.38)
    g.lineTo(r * 0.08, r * 0.08)
    g.lineTo(-r * 0.55, r * 0.15)
    g.closePath()
    g.fill()
    g.strokeStyle = edge
    g.lineWidth = Math.max(0.6, r * 0.06)
    g.stroke()
  }
  g.restore()
}

/** A small four-point star. */
function twinkle(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath()
  g.moveTo(x, y - r)
  g.quadraticCurveTo(x, y, x + r, y)
  g.quadraticCurveTo(x, y, x, y + r)
  g.quadraticCurveTo(x, y, x - r, y)
  g.quadraticCurveTo(x, y, x, y - r)
  g.fill()
}

/** How a dragon is just now: how open its mouth, its eye shut, and its age (0 a hatchling … 3 crowned). */
export type DragonMood = { readonly mouth?: number; readonly blink?: boolean; readonly age?: 0 | 1 | 2 | 3 }

/**
 * A dragon, facing right, centred on its body, `size` about its height in px.
 * `flap` is the wing's phase (radians); `t` seconds for the tail's sway. Glossy
 * and edged like the creatures in the jar: the same light falls on both.
 */
export function drawDragon(g: CanvasRenderingContext2D, look: DragonLook, size: number, flap: number, t: number, mood: DragonMood = {}): void {
  const S = size / 2
  const kind = look.kind
  const mouthOpen = mood.mouth ?? 0
  const age = mood.age ?? 2
  // A dragon not met yet is a shape: no light on it, no eye.
  const shadow = look.breath.length === 0
  g.save()
  g.lineJoin = "round"
  g.lineCap = "round"
  /** A limb: its dark edge, its colour, and a light along its upper side. */
  const limb = (path: () => void, width: number) => {
    for (const [w, color] of [
      [width + S * 0.08, look.dark],
      [width, look.body],
    ] as const) {
      g.strokeStyle = color
      g.lineWidth = w
      g.beginPath()
      path()
      g.stroke()
    }
    if (shadow) return
    g.save()
    g.translate(-S * 0.03, -width * 0.24)
    g.globalAlpha *= 0.55
    g.strokeStyle = look.light
    g.lineWidth = width * 0.2
    g.beginPath()
    path()
    g.stroke()
    g.restore()
  }
  /** The shine on a round part. */
  const shine = (x: number, y: number, rx: number, ry: number, a: number) => {
    if (shadow) return
    g.fillStyle = "rgba(255, 255, 255, 0.5)"
    g.beginPath()
    g.ellipse(x, y, rx, ry, a, 0, TAU)
    g.fill()
  }
  const edge = () => {
    g.strokeStyle = look.dark
    g.lineWidth = S * 0.045
    g.stroke()
  }
  // Wings beat by folding: from a sliver to full spread. The storm's are jagged, the jade's leafy, the frost's cut like ice.
  const spread = (0.28 + 0.72 * (0.5 + 0.5 * Math.sin(flap))) * ([0.72, 0.88, 1, 1.06][age] as number)
  const wing = (dx: number, alpha: number) => {
    g.save()
    g.globalAlpha *= alpha
    g.translate(-S * 0.1 + dx * S, -S * 0.35)
    g.scale([0.74, 0.9, 1, 1.05][age] as number, spread)
    const skin = g.createLinearGradient(-S * 1.1, -S * 1.1, 0, 0)
    skin.addColorStop(0, look.wing)
    skin.addColorStop(0.6, look.wing)
    skin.addColorStop(1, look.dark)
    g.fillStyle = skin
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(-S * 0.5, -S * 1.25, -S * 1.25, -S * 1.15)
    if (kind === "storm" || kind === "frost") {
      g.lineTo(-S * 1.0, -S * 0.86)
      g.lineTo(-S * 1.18, -S * 0.62)
      g.lineTo(-S * 0.86, -S * 0.48)
      g.lineTo(-S * 0.9, -S * 0.2)
      g.lineTo(-S * 0.5, -S * 0.22)
    } else if (kind === "jade" || kind === "honey") {
      g.quadraticCurveTo(-S * 1.25, -S * 0.82, -S * 1.02, -S * 0.7)
      g.quadraticCurveTo(-S * 1.12, -S * 0.42, -S * 0.82, -S * 0.36)
      g.quadraticCurveTo(-S * 0.82, -S * 0.08, -S * 0.5, -S * 0.12)
    } else {
      g.quadraticCurveTo(-S * 0.95, -S * 0.75, -S * 1.1, -S * 0.42)
      g.quadraticCurveTo(-S * 0.75, -S * 0.5, -S * 0.75, -S * 0.12)
    }
    g.quadraticCurveTo(-S * 0.45, -S * 0.3, -S * 0.3, S * 0.05)
    g.closePath()
    g.fill()
    g.strokeStyle = look.dark
    g.lineWidth = S * 0.05
    g.stroke()
    // The fingers of the wing.
    g.save()
    g.globalAlpha *= 0.45
    g.lineWidth = S * 0.035
    for (const [x, y] of [
      [-0.98, -0.78],
      [-0.8, -0.42],
    ] as const) {
      g.beginPath()
      g.moveTo(-S * 0.08, -S * 0.12)
      g.quadraticCurveTo(-S * 0.45, y * S - S * 0.12, x * S, y * S)
      g.stroke()
    }
    g.restore()
    if (kind === "moon") {
      g.fillStyle = "rgba(255, 255, 255, 0.85)"
      twinkle(g, -S * 0.78, -S * 0.78, S * 0.09)
      twinkle(g, -S * 0.5, -S * 0.45, S * 0.06)
    }
    g.restore()
  }
  wing(-0.22, 0.72)
  // Tail, and its tip.
  const sway = Math.sin(t * 3 + 1) * 0.2
  const tx = -S * 1.5
  const ty = S * (0.05 + sway)
  limb(() => {
    g.moveTo(-S * 0.5, S * 0.2)
    g.quadraticCurveTo(-S * 1.2, S * (0.4 + Math.sin(t * 3) * 0.15), tx, ty)
  }, S * 0.3)
  charm(g, kind, tx - S * 0.12, ty, S * 0.42, Math.PI + sway * 0.6, look.trim, look.dark)
  // Legs, behind the body.
  g.fillStyle = look.dark
  for (const x of [-0.3, 0.25]) {
    g.beginPath()
    g.ellipse(x * S, S * 0.66, S * 0.16, S * 0.11, 0, 0, TAU)
    g.fill()
  }
  // Body.
  const grad = g.createRadialGradient(-S * 0.25, -S * 0.3, S * 0.05, 0, S * 0.05, S * 0.95)
  grad.addColorStop(0, look.light)
  grad.addColorStop(0.4, look.body)
  grad.addColorStop(0.75, look.body)
  grad.addColorStop(1, look.dark)
  g.fillStyle = grad
  g.beginPath()
  g.ellipse(0, S * 0.1, S * 0.72, S * 0.6, -0.15, 0, TAU)
  g.fill()
  edge()
  g.fillStyle = look.belly
  g.beginPath()
  g.ellipse(S * 0.18, S * 0.3, S * 0.38, S * 0.36, -0.3, 0, TAU)
  g.fill()
  if (!shadow) {
    // Its belly's plates.
    g.save()
    g.globalAlpha *= 0.28
    g.strokeStyle = look.dark
    g.lineWidth = S * 0.035
    for (const y of [0.16, 0.32, 0.48]) {
      g.beginPath()
      g.moveTo(-S * 0.1, y * S)
      g.quadraticCurveTo(S * 0.2, (y + 0.1) * S, S * 0.5, (y - 0.05) * S)
      g.stroke()
    }
    g.restore()
  }
  shine(-S * 0.32, -S * 0.2, S * 0.2, S * 0.09, -0.6)
  // Marks of its own.
  if (kind === "moon") {
    g.fillStyle = shadow ? look.light : "rgba(255, 255, 255, 0.9)"
    twinkle(g, -S * 0.35, S * 0.1, S * 0.08)
    twinkle(g, -S * 0.5, S * 0.28, S * 0.05)
  } else if (kind === "jade" || kind === "frost") {
    g.fillStyle = kind === "jade" ? "rgba(220, 255, 200, 0.45)" : "rgba(255, 255, 255, 0.55)"
    for (const [x, y, r] of [
      [-0.38, 0.06, 0.09],
      [-0.52, 0.22, 0.06],
      [-0.34, 0.34, 0.06],
    ] as const) {
      g.beginPath()
      g.arc(x * S, y * S, r * S, 0, TAU)
      g.fill()
    }
  } else if (kind === "honey") {
    // Stripes, like the bees it stole from.
    g.save()
    g.globalAlpha *= 0.55
    g.strokeStyle = look.trim
    g.lineWidth = S * 0.1
    for (const x of [-0.5, -0.28]) {
      g.beginPath()
      g.moveTo(x * S, -S * 0.2)
      g.quadraticCurveTo((x - 0.1) * S, S * 0.12, x * S, S * 0.42)
      g.stroke()
    }
    g.restore()
  } else if (kind === "storm") {
    g.strokeStyle = look.dark
    g.lineWidth = S * 0.05
    g.beginPath()
    g.moveTo(S * 0.0, S * 0.05)
    g.lineTo(S * 0.14, S * 0.22)
    g.lineTo(S * 0.06, S * 0.32)
    g.lineTo(S * 0.22, S * 0.52)
    g.stroke()
  } else if (!shadow) {
    g.save()
    g.globalCompositeOperation = "lighter"
    const ember = g.createRadialGradient(S * 0.18, S * 0.3, 0, S * 0.18, S * 0.3, S * 0.38)
    ember.addColorStop(0, "rgba(255, 200, 80, 0.45)")
    ember.addColorStop(1, "rgba(255, 200, 80, 0)")
    g.fillStyle = ember
    g.fillRect(-S * 0.25, -S * 0.1, S * 0.9, S * 0.8)
    g.restore()
  }
  // The crest along its back: a hatchling has none yet.
  if (age > 0) {
    for (let i = 0; i < 4; i++) {
      const x = -S * 0.45 + i * S * 0.22
      const y = -S * 0.42 + Math.abs(i - 1.5) * S * 0.06
      if (kind === "moon") {
        g.fillStyle = look.trim
        twinkle(g, x, y - S * 0.04, S * 0.1)
      } else if (kind === "storm") {
        g.fillStyle = look.trim
        tri(g, x - S * 0.08, y + S * 0.08, x + S * 0.03, y - S * 0.16, x + S * 0.02, y + S * 0.02)
        tri(g, x - S * 0.02, y - S * 0.02, x + S * 0.08, y + S * 0.08, x - S * 0.04, y + S * 0.1)
      } else charm(g, kind, x, y - S * 0.05, S * (kind === "frost" ? 0.24 : 0.2), -Math.PI / 2 - 0.3, look.trim, look.dark)
    }
  }
  // Neck and head.
  limb(() => {
    g.moveTo(S * 0.35, -S * 0.15)
    g.quadraticCurveTo(S * 0.62, -S * 0.5, S * 0.68, -S * 0.78)
  }, S * 0.34)
  const hx = S * 0.78
  const hy = -S * 0.9
  g.save()
  // The young have big heads.
  const big = [1.28, 1.12, 1, 1][age] as number
  g.translate(hx, hy)
  g.scale(big, big)
  g.translate(-hx, -hy)
  // Horns: the ember's short and curved, the jade's antlers, the moon's long crescents, the storm's spikes, the honey's feelers, the frost's crystals.
  g.fillStyle = look.trim
  g.strokeStyle = look.trim
  const horn = [0.55, 0.8, 1, 1.1][age] as number
  g.save()
  g.translate(hx, hy - S * 0.08)
  g.scale(horn, horn)
  g.translate(-hx, -(hy - S * 0.08))
  if (kind === "jade") {
    g.lineWidth = S * 0.07
    for (const dx of [-0.16, 0.04]) {
      const bx = hx + dx * S
      const by = hy - S * 0.2
      g.beginPath()
      g.moveTo(bx, by + S * 0.1)
      g.quadraticCurveTo(bx - S * 0.05, by - S * 0.15, bx - S * 0.2, by - S * 0.32)
      g.moveTo(bx - S * 0.06, by - S * 0.1)
      g.lineTo(bx + S * 0.08, by - S * 0.26)
      g.moveTo(bx - S * 0.14, by - S * 0.24)
      g.lineTo(bx - S * 0.3, by - S * 0.22)
      g.stroke()
    }
  } else if (kind === "moon") {
    for (const dx of [-0.2, 0.0]) {
      g.beginPath()
      g.moveTo(hx + dx * S, hy - S * 0.08)
      g.quadraticCurveTo(hx + (dx - 0.1) * S, hy - S * 0.55, hx + (dx - 0.5) * S, hy - S * 0.5)
      g.quadraticCurveTo(hx + (dx - 0.05) * S, hy - S * 0.38, hx + (dx + 0.12) * S, hy - S * 0.08)
      g.fill()
    }
  } else if (kind === "storm") {
    for (const dx of [-0.18, 0.02]) tri(g, hx + (dx - 0.06) * S, hy - S * 0.1, hx + (dx - 0.16) * S, hy - S * 0.62, hx + (dx + 0.08) * S, hy - S * 0.12)
  } else if (kind === "honey") {
    g.lineWidth = S * 0.055
    for (const dx of [-0.14, 0.08]) {
      g.beginPath()
      g.moveTo(hx + dx * S, hy - S * 0.15)
      g.quadraticCurveTo(hx + (dx - 0.04) * S, hy - S * 0.45, hx + (dx - 0.18) * S, hy - S * 0.54)
      g.stroke()
      g.beginPath()
      g.arc(hx + (dx - 0.2) * S, hy - S * 0.55, S * 0.075, 0, TAU)
      g.fill()
    }
  } else if (kind === "frost") {
    for (const dx of [-0.2, 0.0]) charm(g, "frost", hx + dx * S, hy - S * 0.3, S * 0.3, -Math.PI / 2 - 0.4, look.trim, look.dark)
  } else {
    for (const [dx, dy] of [
      [-0.18, -0.3],
      [0.02, -0.34],
    ] as const) {
      g.beginPath()
      g.moveTo(hx + dx * S, hy - S * 0.05)
      g.quadraticCurveTo(hx + (dx - 0.12) * S, hy + dy * S, hx + (dx - 0.22) * S, hy + (dy - 0.12) * S)
      g.quadraticCurveTo(hx + (dx + 0.02) * S, hy + (dy + 0.02) * S, hx + (dx + 0.12) * S, hy - S * 0.05)
      g.fill()
    }
  }
  g.restore()
  const hg = g.createRadialGradient(hx - S * 0.1, hy - S * 0.12, S * 0.05, hx, hy, S * 0.46)
  hg.addColorStop(0, look.light)
  hg.addColorStop(0.45, look.body)
  hg.addColorStop(1, look.dark)
  // Snout, open to roar; then the head over it, so they are one shape.
  g.fillStyle = hg
  g.beginPath()
  g.ellipse(hx + S * 0.32, hy + S * 0.08 + mouthOpen * S * 0.05, S * 0.22, S * 0.15 + mouthOpen * S * 0.05, 0.15, 0, TAU)
  g.fill()
  edge()
  g.beginPath()
  g.ellipse(hx, hy, S * 0.36, S * 0.3, 0.1, 0, TAU)
  g.fill()
  edge()
  // The seam between them, painted over.
  g.fillStyle = look.body
  g.beginPath()
  g.ellipse(hx + S * 0.22, hy + S * 0.05, S * 0.16, S * 0.12, 0.15, 0, TAU)
  g.fill()
  shine(hx - S * 0.12, hy - S * 0.17, S * 0.11, S * 0.055, -0.4)
  if (!shadow) {
    if (mouthOpen > 0.05) {
      g.fillStyle = "#5a1430"
      g.beginPath()
      g.ellipse(hx + S * 0.4, hy + S * 0.17, S * 0.13, S * 0.09 * mouthOpen + S * 0.01, 0.2, 0, TAU)
      g.fill()
      g.fillStyle = "#ffffff"
      tri(g, hx + S * 0.33, hy + S * 0.1, hx + S * 0.37, hy + S * 0.17, hx + S * 0.41, hy + S * 0.1)
    } else {
      // A small smile.
      g.strokeStyle = look.dark
      g.lineWidth = S * 0.035
      g.beginPath()
      g.moveTo(hx + S * 0.2, hy + S * 0.15)
      g.quadraticCurveTo(hx + S * 0.34, hy + S * 0.21, hx + S * 0.47, hy + S * 0.12)
      g.stroke()
    }
    g.fillStyle = look.dark
    g.beginPath()
    g.arc(hx + S * 0.46, hy + S * 0.03, S * 0.035, 0, TAU)
    g.fill()
    if (mood.blink) {
      g.strokeStyle = "#2a1640"
      g.lineWidth = S * 0.045
      g.beginPath()
      g.arc(hx + S * 0.05, hy - S * 0.09, S * 0.1, Math.PI * 0.15, Math.PI * 0.85)
      g.stroke()
    } else {
      // Eye: wide while it roars.
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.ellipse(hx + S * 0.05, hy - S * 0.06, S * 0.12, S * (0.13 + mouthOpen * 0.02), 0, 0, TAU)
      g.fill()
      g.fillStyle = "#2a1640"
      g.beginPath()
      g.ellipse(hx + S * 0.09, hy - S * 0.05, S * 0.07, S * 0.09, 0, 0, TAU)
      g.fill()
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(hx + S * 0.06, hy - S * 0.09, S * 0.03, 0, TAU)
      g.fill()
    }
    // Cheek.
    g.fillStyle = "rgba(255, 120, 160, 0.4)"
    g.beginPath()
    g.ellipse(hx + S * 0.12, hy + S * 0.14, S * 0.08, S * 0.05, 0, 0, TAU)
    g.fill()
  }
  if (age === 3) {
    // Fully grown: a crown.
    g.save()
    g.translate(hx - S * 0.04, hy - S * 0.27)
    g.rotate(-0.12)
    g.fillStyle = "#ffcf3a"
    g.strokeStyle = "#a4660e"
    g.lineWidth = S * 0.03
    g.beginPath()
    g.moveTo(-S * 0.2, S * 0.05)
    g.lineTo(-S * 0.23, -S * 0.2)
    g.lineTo(-S * 0.1, -S * 0.07)
    g.lineTo(0, -S * 0.27)
    g.lineTo(S * 0.1, -S * 0.07)
    g.lineTo(S * 0.23, -S * 0.2)
    g.lineTo(S * 0.2, S * 0.05)
    g.closePath()
    g.fill()
    g.stroke()
    g.fillStyle = "#ff4f7a"
    g.beginPath()
    g.arc(0, -S * 0.03, S * 0.045, 0, TAU)
    g.fill()
    g.restore()
  }
  g.restore()
  wing(0, 1)
  g.restore()
}
