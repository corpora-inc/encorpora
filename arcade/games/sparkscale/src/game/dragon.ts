// A dragon, drawn in code: a round body, a big head with a snout and two
// horns, bright eyes, small wings that flap, a curling tail, and the thing
// that makes its kind its own (a flame, a leaf, a crown, a pair of glasses).
// Soot greys it over until the baths wash it off.

import type { Feature, Species } from "../model/dragons.ts"
import { glow, mix, withAlpha } from "./sprites.ts"
import { RAINBOW } from "./theme.ts"

export type DragonLook = Pick<Species, "body" | "belly" | "wing" | "horn" | "feature">

export type Mood = "calm" | "happy" | "wait" | "sleep" | "wow"

export type DragonPose = {
  /** 1 faces right, -1 left. */
  f: number
  /** Seconds, for blinking, bobbing and flapping. */
  t: number
  mood: Mood
  /** 0 clean .. 1 sooty. */
  soot: number
  /** Wings: 0 folded, 1 flapping in flight. */
  flap: number
  /** A shine on a freshly polished dragon, 0..1. */
  shine: number
  /** Squash and stretch: 1 is round. */
  squash: number
}

export const restPose = (f = 1): DragonPose => ({ f, t: 0, mood: "calm", soot: 0, flap: 0, shine: 0, squash: 1 })

const INK = "#2a1d3a"

/** Draw a dragon standing with its feet at (x, y), `s` tall. */
export function drawDragon(g: CanvasRenderingContext2D, x: number, y: number, s: number, look: DragonLook, p: DragonPose): void {
  const f = p.f >= 0 ? 1 : -1
  const t = p.t
  g.save()
  g.translate(x, y)
  if (p.flap < 0.5) {
    g.fillStyle = "rgba(20,10,30,0.22)"
    g.beginPath()
    g.ellipse(0, 0, s * 0.36, s * 0.07, 0, 0, Math.PI * 2)
    g.fill()
  }
  const bob = p.flap > 0.5 ? Math.sin(t * 7) * s * 0.05 : Math.sin(t * 2.6) * s * 0.012
  g.translate(0, bob)
  g.scale(f * (2 - p.squash), p.squash)
  // From here on, +x is the way the dragon faces.
  if (p.shine > 0) {
    g.globalAlpha = Math.min(1, p.shine)
    g.drawImage(glow(look.horn === "#ffffff" ? "#fff6c0" : look.belly), -s * 0.8, -s * 1.4, s * 1.6, s * 1.6)
    g.globalAlpha = 1
  }
  const body = look.body
  const dark = mix(body, INK, 0.28)
  const wingFlap = p.flap > 0.5 ? Math.sin(t * 16) * 0.5 : Math.sin(t * 1.7) * 0.06
  const wingColor = look.feature === "rainbow" ? RAINBOW[4] : look.wing

  // Tail.
  g.strokeStyle = body
  g.lineCap = "round"
  g.lineWidth = s * 0.16
  const sway = Math.sin(t * 2.2) * s * 0.04
  g.beginPath()
  g.moveTo(-s * 0.2, -s * 0.28)
  g.quadraticCurveTo(-s * 0.62, -s * 0.18 + sway, -s * 0.6, -s * 0.5 + sway)
  g.stroke()
  g.lineWidth = s * 0.08
  g.beginPath()
  g.moveTo(-s * 0.6, -s * 0.5 + sway)
  g.quadraticCurveTo(-s * 0.58, -s * 0.66 + sway, -s * 0.48, -s * 0.68 + sway)
  g.stroke()
  tailTip(g, look.feature, -s * 0.48, -s * 0.68 + sway, s, t)

  // The far wing.
  wing(g, s, -s * 0.12, -s * 0.6, wingFlap + 0.15, mix(wingColor, INK, 0.25), 0.9)

  // Feet.
  g.fillStyle = dark
  for (const fx of [-0.14, 0.16]) {
    g.beginPath()
    g.ellipse(s * fx, -s * 0.04, s * 0.1, s * 0.065, 0, 0, Math.PI * 2)
    g.fill()
  }

  // Body and belly.
  g.fillStyle = body
  g.beginPath()
  g.ellipse(0, -s * 0.36, s * 0.35, s * 0.33, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = look.belly
  g.beginPath()
  g.ellipse(s * 0.1, -s * 0.31, s * 0.21, s * 0.23, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = withAlpha(mix(look.belly, INK, 0.3), 0.35)
  g.lineWidth = s * 0.02
  for (let i = 0; i < 3; i++) {
    g.beginPath()
    g.arc(s * 0.1, -s * (0.44 - i * 0.09), s * 0.16, 0.35 * Math.PI, 0.65 * Math.PI)
    g.stroke()
  }
  if (look.feature === "stars" || look.feature === "star") {
    g.fillStyle = "#fff6c8"
    for (const [sx, sy] of [
      [-0.2, -0.45],
      [-0.08, -0.56],
      [-0.24, -0.3],
      [0.02, -0.62],
    ] as const) {
      g.beginPath()
      g.arc(s * sx, s * sy, s * 0.022, 0, Math.PI * 2)
      g.fill()
    }
  }
  if (look.feature === "cloud" || look.feature === "fluff") {
    g.fillStyle = "#ffffff"
    for (const [cx, cy, r] of [
      [-0.22, -0.58, 0.1],
      [-0.08, -0.66, 0.11],
      [-0.3, -0.45, 0.08],
    ] as const) {
      g.beginPath()
      g.arc(s * cx, s * cy, s * r, 0, Math.PI * 2)
      g.fill()
    }
  }

  // The near wing.
  wing(g, s, -s * 0.02, -s * 0.56, wingFlap, wingColor, 0.75)

  // Head.
  const hx = s * 0.2
  const hy = -s * 0.8
  g.fillStyle = body
  g.beginPath()
  g.arc(hx, hy, s * 0.29, 0, Math.PI * 2)
  g.fill()
  // Snout.
  g.fillStyle = mix(body, look.belly, 0.45)
  g.beginPath()
  g.ellipse(hx + s * 0.22, hy + s * 0.08, s * 0.16, s * 0.12, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = withAlpha(INK, 0.55)
  g.beginPath()
  g.arc(hx + s * 0.31, hy + s * 0.04, s * 0.018, 0, Math.PI * 2)
  g.fill()

  // Horns.
  g.fillStyle = look.feature === "crystal" ? "#e6fbff" : look.horn
  for (const [ox, lean] of [
    [-0.08, -0.25],
    [0.1, 0.1],
  ] as const) {
    g.beginPath()
    g.moveTo(hx + s * (ox - 0.05), hy - s * 0.2)
    g.quadraticCurveTo(hx + s * (ox + lean * 0.3), hy - s * 0.46, hx + s * (ox + lean * 0.5), hy - s * 0.42)
    g.lineTo(hx + s * (ox + 0.06), hy - s * 0.22)
    g.closePath()
    g.fill()
  }
  headFeature(g, look, hx, hy, s, t)

  // Eyes.
  const blink = p.mood !== "sleep" && Math.sin(t * 1.3 + body.length) > 0.985
  eye(g, hx + s * 0.06, hy - s * 0.04, s * 0.085, p.mood, blink)
  eye(g, hx - s * 0.11, hy - s * 0.06, s * 0.07, p.mood, blink)
  // Cheek.
  g.fillStyle = "rgba(255,120,150,0.4)"
  g.beginPath()
  g.ellipse(hx + s * 0.12, hy + s * 0.12, s * 0.06, s * 0.035, 0, 0, Math.PI * 2)
  g.fill()
  // Mouth.
  g.strokeStyle = INK
  g.lineWidth = s * 0.022
  g.beginPath()
  if (p.mood === "happy" || p.mood === "wow") {
    g.fillStyle = "#ff8aa0"
    g.moveTo(hx + s * 0.18, hy + s * 0.13)
    g.quadraticCurveTo(hx + s * 0.27, hy + s * 0.25, hx + s * 0.35, hy + s * 0.12)
    g.closePath()
    g.fill()
    g.stroke()
  } else {
    g.moveTo(hx + s * 0.2, hy + s * 0.14)
    g.quadraticCurveTo(hx + s * 0.27, hy + (p.mood === "wait" ? s * 0.15 : s * 0.19), hx + s * 0.34, hy + s * 0.13)
    g.stroke()
  }
  if (look.feature === "glasses") {
    g.strokeStyle = "#3a2a1a"
    g.lineWidth = s * 0.025
    g.beginPath()
    g.arc(hx + s * 0.06, hy - s * 0.04, s * 0.1, 0, Math.PI * 2)
    g.moveTo(hx - s * 0.01, hy - s * 0.05)
    g.arc(hx - s * 0.11, hy - s * 0.06, s * 0.085, 0, Math.PI * 2)
    g.stroke()
  }

  // Soot: blotches, then a grey wash.
  if (p.soot > 0.02) {
    g.globalAlpha = Math.min(1, p.soot)
    g.fillStyle = "rgba(60,54,70,0.55)"
    for (const [bx, by, r] of [
      [-0.12, -0.42, 0.14],
      [0.12, -0.24, 0.1],
      [0.26, -0.9, 0.11],
      [0.04, -0.7, 0.09],
      [-0.26, -0.3, 0.08],
    ] as const) {
      g.beginPath()
      g.arc(s * bx, s * by, s * r, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = "rgba(70,64,80,0.35)"
    g.beginPath()
    g.ellipse(0, -s * 0.36, s * 0.36, s * 0.34, 0, 0, Math.PI * 2)
    g.arc(hx, hy, s * 0.3, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 1
  }
  g.restore()
}

function wing(g: CanvasRenderingContext2D, s: number, x: number, y: number, flap: number, color: string, size: number): void {
  g.save()
  g.translate(x, y)
  g.rotate(-0.5 - flap)
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(-s * 0.12 * size, -s * 0.42 * size)
  g.quadraticCurveTo(-s * 0.3 * size, -s * 0.36 * size, -s * 0.42 * size, -s * 0.16 * size)
  g.quadraticCurveTo(-s * 0.3 * size, -s * 0.12 * size, -s * 0.32 * size, -s * 0.02 * size)
  g.quadraticCurveTo(-s * 0.16 * size, -s * 0.04 * size, 0, 0)
  g.fill()
  g.strokeStyle = withAlpha("#ffffff", 0.25)
  g.lineWidth = s * 0.015
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(-s * 0.26 * size, -s * 0.28 * size)
  g.stroke()
  g.restore()
}

function eye(g: CanvasRenderingContext2D, x: number, y: number, r: number, mood: Mood, blink: boolean): void {
  if (mood === "happy" || mood === "sleep" || blink) {
    g.strokeStyle = INK
    g.lineWidth = r * 0.38
    g.lineCap = "round"
    g.beginPath()
    if (mood === "happy") g.arc(x, y + r * 0.3, r * 0.75, Math.PI * 1.15, Math.PI * 1.85)
    else g.arc(x, y - r * 0.2, r * 0.7, Math.PI * 0.15, Math.PI * 0.85)
    g.stroke()
    return
  }
  const big = mood === "wow" ? 1.15 : 1
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.ellipse(x, y, r * big, r * 1.15 * big, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = INK
  g.beginPath()
  g.ellipse(x + r * 0.22, y + r * 0.08, r * 0.62, r * 0.78, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.arc(x + r * 0.42, y - r * 0.3, r * 0.26, 0, Math.PI * 2)
  g.fill()
}

function tailTip(g: CanvasRenderingContext2D, feature: Feature, x: number, y: number, s: number, t: number): void {
  switch (feature) {
    case "flame": {
      const k = 1 + Math.sin(t * 12) * 0.12
      g.fillStyle = "#ffb03a"
      g.beginPath()
      g.ellipse(x, y - s * 0.05 * k, s * 0.07, s * 0.11 * k, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#fff0a0"
      g.beginPath()
      g.ellipse(x, y - s * 0.03, s * 0.035, s * 0.06 * k, 0, 0, Math.PI * 2)
      g.fill()
      break
    }
    case "leaf":
      g.fillStyle = "#8fe07a"
      g.beginPath()
      g.ellipse(x + s * 0.04, y - s * 0.04, s * 0.09, s * 0.045, -0.7, 0, Math.PI * 2)
      g.fill()
      break
    case "bolt":
    case "storm":
      g.fillStyle = "#ffe36a"
      g.beginPath()
      g.moveTo(x, y - s * 0.14)
      g.lineTo(x + s * 0.06, y - s * 0.04)
      g.lineTo(x + s * 0.01, y - s * 0.04)
      g.lineTo(x + s * 0.05, y + s * 0.06)
      g.lineTo(x - s * 0.05, y - s * 0.06)
      g.lineTo(x, y - s * 0.06)
      g.closePath()
      g.fill()
      break
    case "star":
    case "gem":
      star(g, x, y - s * 0.03, s * 0.08, feature === "gem" ? "#ffffff" : "#ffe36a")
      break
    case "crystal":
      g.fillStyle = "#e6fbff"
      g.beginPath()
      g.moveTo(x, y - s * 0.14)
      g.lineTo(x + s * 0.05, y - s * 0.02)
      g.lineTo(x, y + s * 0.03)
      g.lineTo(x - s * 0.05, y - s * 0.02)
      g.closePath()
      g.fill()
      break
    case "fin":
    case "sand":
    case "flower":
      g.fillStyle = feature === "flower" ? "#fff0a0" : feature === "fin" ? "#ffd0de" : "#fff0c4"
      g.beginPath()
      g.arc(x, y - s * 0.02, s * 0.05, 0, Math.PI * 2)
      g.fill()
      break
    default:
      break
  }
}

function headFeature(g: CanvasRenderingContext2D, look: DragonLook, hx: number, hy: number, s: number, t: number): void {
  switch (look.feature) {
    case "leaf":
      g.fillStyle = "#8fe07a"
      g.beginPath()
      g.ellipse(hx - s * 0.02, hy - s * 0.33, s * 0.11, s * 0.05, -0.4, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = "#4f9a48"
      g.lineWidth = s * 0.012
      g.beginPath()
      g.moveTo(hx - s * 0.12, hy - s * 0.29)
      g.lineTo(hx + s * 0.08, hy - s * 0.37)
      g.stroke()
      break
    case "fin":
      g.fillStyle = mix(look.body, "#ffffff", 0.35)
      g.beginPath()
      g.moveTo(hx - s * 0.24, hy - s * 0.08)
      g.quadraticCurveTo(hx - s * 0.36, hy - s * 0.2, hx - s * 0.3, hy - s * 0.3)
      g.quadraticCurveTo(hx - s * 0.22, hy - s * 0.18, hx - s * 0.14, hy - s * 0.22)
      g.closePath()
      g.fill()
      break
    case "flower":
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + t * 0.3
        g.fillStyle = "#ffffff"
        g.beginPath()
        g.arc(hx - s * 0.12 + Math.cos(a) * s * 0.06, hy - s * 0.27 + Math.sin(a) * s * 0.06, s * 0.045, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = "#ffd23a"
      g.beginPath()
      g.arc(hx - s * 0.12, hy - s * 0.27, s * 0.04, 0, Math.PI * 2)
      g.fill()
      break
    case "crown":
      g.fillStyle = "#ffd23a"
      g.beginPath()
      g.moveTo(hx - s * 0.12, hy - s * 0.26)
      g.lineTo(hx - s * 0.14, hy - s * 0.42)
      g.lineTo(hx - s * 0.06, hy - s * 0.33)
      g.lineTo(hx + s * 0.01, hy - s * 0.45)
      g.lineTo(hx + s * 0.07, hy - s * 0.33)
      g.lineTo(hx + s * 0.14, hy - s * 0.41)
      g.lineTo(hx + s * 0.12, hy - s * 0.25)
      g.closePath()
      g.fill()
      g.fillStyle = "#ff5a7a"
      g.beginPath()
      g.arc(hx, hy - s * 0.31, s * 0.025, 0, Math.PI * 2)
      g.fill()
      break
    case "halo":
      g.strokeStyle = "#fff3b0"
      g.lineWidth = s * 0.035
      g.globalAlpha = 0.85 + Math.sin(t * 3) * 0.15
      g.beginPath()
      g.ellipse(hx, hy - s * 0.45, s * 0.17, s * 0.05, 0, 0, Math.PI * 2)
      g.stroke()
      g.globalAlpha = 1
      break
    case "gem":
      g.fillStyle = "#ff4f7a"
      g.beginPath()
      g.moveTo(hx, hy - s * 0.24)
      g.lineTo(hx + s * 0.05, hy - s * 0.17)
      g.lineTo(hx, hy - s * 0.1)
      g.lineTo(hx - s * 0.05, hy - s * 0.17)
      g.closePath()
      g.fill()
      break
    case "storm":
      g.fillStyle = "#5a5280"
      for (const [cx, r] of [
        [-0.1, 0.09],
        [0.04, 0.11],
        [0.16, 0.08],
      ] as const) {
        g.beginPath()
        g.arc(hx + s * cx, hy - s * 0.45, s * r, 0, Math.PI * 2)
        g.fill()
      }
      break
    case "fluff":
      g.fillStyle = "#ffffff"
      for (const [cx, cy] of [
        [-0.08, -0.3],
        [0.02, -0.34],
        [0.1, -0.29],
      ] as const) {
        g.beginPath()
        g.arc(hx + s * cx, hy + s * cy, s * 0.07, 0, Math.PI * 2)
        g.fill()
      }
      break
    case "rainbow":
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = RAINBOW[i * 2] as string
        g.lineWidth = s * 0.03
        g.beginPath()
        g.arc(hx - s * 0.05, hy - s * 0.2, s * (0.16 - i * 0.035), Math.PI * 1.1, Math.PI * 1.9)
        g.stroke()
      }
      break
    default:
      break
  }
}

export function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 === 0 ? r : r * 0.45
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
}
