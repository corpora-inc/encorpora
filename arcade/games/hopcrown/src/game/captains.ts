// The eight rivals, drawn in code and always a little alive: they breathe,
// blink, watch the board, and show what they feel about a hop. Origin at the
// middle, one unit is half their height; they sit on y = 1.

import type { BotId } from "../core/bots.ts"
import { star } from "./frogs.ts"

type G = CanvasRenderingContext2D

export type Mood = "calm" | "think" | "happy" | "oops" | "wow" | "sleep"

export type Pose = {
  readonly t: number
  readonly mood: Mood
  /** Where it looks, -1 to 1. */
  readonly lookX: number
  readonly lookY: number
  /** 0 to 1: the mouth, while it speaks. */
  readonly talk: number
  /** 0 open, 1 shut. */
  readonly blink: number
}

export const STILL: Pose = { t: 0.6, mood: "calm", lookX: 0.25, lookY: 0.4, talk: 0, blink: 0 }

const TAU = Math.PI * 2
const oval = (g: G, x: number, y: number, rx: number, ry: number, turn = 0) => {
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, TAU)
}
const blob = (g: G, color: string | CanvasGradient, x: number, y: number, rx: number, ry: number, turn = 0) => {
  g.fillStyle = color
  oval(g, x, y, rx, ry, turn)
  g.fill()
}
const round = (g: G, light: string, dark: string, x: number, y: number, r: number): CanvasGradient => {
  const f = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.15)
  f.addColorStop(0, light)
  f.addColorStop(1, dark)
  return f
}
const line = (g: G, color: string, w: number, path: () => void) => {
  g.strokeStyle = color
  g.lineWidth = w
  g.lineCap = "round"
  g.lineJoin = "round"
  g.beginPath()
  path()
  g.stroke()
}

/** A pair of eyes: r is the white's radius, 0 for a plain dark eye. */
function eyes(g: G, p: Pose, at: readonly (readonly [number, number])[], r: number, pupil: number, ink = "#1b1626", white = "#ffffff", lid: string | null = null): void {
  const shut = p.mood === "sleep" || p.blink > 0.8
  for (const [i, [x, y]] of at.entries()) {
    const size = Math.max(r, pupil)
    if (shut || p.mood === "happy") {
      line(g, ink, size * 0.32, () => {
        if (p.mood === "happy" && !shut) g.arc(x, y + size * 0.3, size * 0.8, Math.PI * 1.12, Math.PI * 1.88)
        else g.arc(x, y - size * 0.25, size * 0.8, Math.PI * 0.12, Math.PI * 0.88)
      })
      continue
    }
    const grow = p.mood === "wow" ? 1.18 : 1
    if (r > 0) blob(g, white, x, y, r * grow, r * grow)
    const reach = r > 0 ? r - pupil * 0.8 : pupil * 0.2
    const px = x + p.lookX * reach * 0.75
    const py = y + p.lookY * reach * 0.75
    blob(g, ink, px, py, pupil * (p.mood === "wow" ? 0.86 : 1), pupil * (p.mood === "wow" ? 0.86 : 1.08))
    blob(g, "#ffffff", px - pupil * 0.32, py - pupil * 0.36, pupil * 0.32, pupil * 0.32)
    if (lid && r > 0) {
      const down = p.mood === "think" ? 0.5 : p.mood === "oops" ? 0.3 : p.blink
      if (down > 0.05) {
        g.save()
        oval(g, x, y, r * grow * 1.08, r * grow * 1.08)
        g.clip()
        g.fillStyle = lid
        g.translate(x, y - r * grow)
        if (p.mood === "think") g.rotate(i === 0 ? 0.16 : -0.16)
        if (p.mood === "oops") g.rotate(i === 0 ? -0.3 : 0.3)
        g.fillRect(-r * 2, -r, r * 4, r + r * grow * 2 * down)
        g.restore()
      }
    }
  }
}

function dabble(g: G, p: Pose): void {
  const flap = p.mood === "happy" || p.mood === "wow" ? Math.sin(p.t * 16) * 0.35 : Math.sin(p.t * 1.7) * 0.04
  // Body, wings, head.
  blob(g, round(g, "#ffe98a", "#f2b632", 0, 0.62, 0.7), 0, 0.62, 0.66, 0.46)
  for (const s of [-1, 1]) {
    g.save()
    g.translate(s * 0.52, 0.5)
    g.rotate(s * (0.35 - flap))
    blob(g, "#f7c443", s * 0.12, 0.1, 0.17, 0.32)
    line(g, "#dc9a22", 0.035, () => {
      g.moveTo(s * 0.08, 0.32)
      g.lineTo(s * 0.12, 0.14)
      g.moveTo(s * 0.18, 0.3)
      g.lineTo(s * 0.18, 0.14)
    })
    g.restore()
  }
  blob(g, "#fff6cf", 0, 0.74, 0.36, 0.3)
  blob(g, round(g, "#fff0a0", "#f6c23e", 0, -0.22, 0.62), 0, -0.22, 0.6, 0.56)
  line(g, "#f2b632", 0.09, () => {
    g.moveTo(-0.02, -0.76)
    g.quadraticCurveTo(-0.12, -0.96, -0.24, -0.9)
    g.moveTo(0.02, -0.77)
    g.quadraticCurveTo(0.04, -1, 0.18, -0.96)
  })
  eyes(g, p, [[-0.25, -0.32], [0.25, -0.32]], 0, 0.1)
  const open = p.mood === "wow" ? 0.12 : p.talk * 0.1 + (p.mood === "happy" ? 0.06 : 0)
  if (open > 0.01) blob(g, "#a3401f", 0, 0.02, 0.17, 0.05 + open)
  blob(g, "#ff9a3c", 0, 0.03 + open, 0.22, 0.07)
  g.fillStyle = "#ffab4f"
  g.beginPath()
  g.moveTo(-0.3, -0.03)
  g.quadraticCurveTo(0, -0.26, 0.3, -0.03)
  g.quadraticCurveTo(0, 0.1, -0.3, -0.03)
  g.fill()
  blob(g, "#c9601d", -0.07, -0.08, 0.02, 0.014)
  blob(g, "#c9601d", 0.07, -0.08, 0.02, 0.014)
  for (const s of [-1, 1]) blob(g, "rgba(255, 130, 90, 0.4)", s * 0.44, -0.1, 0.1, 0.065)
}

function dozer(g: G, p: Pose): void {
  const breathe = Math.sin(p.t * 1.1) * 0.02
  // The shell behind, a spiral.
  g.save()
  g.translate(0.24, 0.14)
  g.scale(1 + breathe, 1 + breathe)
  blob(g, round(g, "#ffc7a2", "#b3576d", 0, 0, 0.72), 0, 0, 0.7, 0.68)
  line(g, "#7d3450", 0.075, () => {
    for (let a = 0; a < TAU * 2.3; a += 0.12) {
      const r = 0.6 * (1 - a / (TAU * 2.45))
      g.lineTo(Math.cos(a - 0.6) * r, Math.sin(a - 0.6) * r * 0.97)
    }
  })
  blob(g, "rgba(255, 255, 255, 0.35)", -0.3, -0.38, 0.16, 0.08, -0.6)
  g.restore()
  // The body in front.
  g.fillStyle = round(g, "#f4e2b8", "#cfa56c", -0.4, 0.4, 0.8)
  g.beginPath()
  g.moveTo(-0.98, 1)
  g.bezierCurveTo(-1.02, 0.5, -0.92, 0.04, -0.52, 0.04)
  g.bezierCurveTo(-0.12, 0.04, -0.06, 0.4, 0.02, 0.66)
  g.bezierCurveTo(0.3, 0.86, 0.8, 0.76, 1, 1)
  g.closePath()
  g.fill()
  const sway = Math.sin(p.t * 0.9) * 0.03
  const droop = p.mood === "sleep" ? 0.16 : p.mood === "wow" ? -0.1 : 0
  const tops: [number, number][] = [[-0.76 + sway, -0.38 + droop], [-0.3 + sway, -0.42 + droop]]
  for (const [i, [x, y]] of tops.entries()) line(g, "#dcb780", 0.12, () => {
    g.moveTo(i ? -0.42 : -0.62, 0.14)
    g.quadraticCurveTo(x, y + 0.3, x, y)
  })
  for (const [x, y] of tops) blob(g, "#e9cb93", x, y, 0.17, 0.17)
  const sleepy: Pose = p.mood === "calm" ? { ...p, mood: "oops" } : p
  eyes(g, sleepy, tops, 0.145, 0.075, "#2b1a2a", "#ffffff", "#dcb780")
  // A nightcap on one stalk.
  g.fillStyle = "#6a7fe0"
  g.beginPath()
  g.moveTo(-0.95 + sway, -0.44 + droop)
  g.quadraticCurveTo(-0.76 + sway, -0.72 + droop, -0.56 + sway, -0.46 + droop)
  g.quadraticCurveTo(-0.62, -0.96 + droop, -0.98 + sway, -0.86 + droop)
  g.quadraticCurveTo(-1.06 + sway, -0.6 + droop, -0.95 + sway, -0.44 + droop)
  g.fill()
  blob(g, "#ffffff", -1 + sway, -0.86 + droop, 0.075, 0.075)
  line(g, "#eef1ff", 0.07, () => {
    g.moveTo(-0.94 + sway, -0.46 + droop)
    g.quadraticCurveTo(-0.76 + sway, -0.6 + droop, -0.57 + sway, -0.48 + droop)
  })
  if (p.mood === "wow" || p.talk > 0.4) blob(g, "#7a3b34", -0.52, 0.44, 0.08, 0.08 + p.talk * 0.03)
  else line(g, "#8a5a3c", 0.045, () => g.arc(-0.52, 0.36, 0.14, Math.PI * 0.2, Math.PI * 0.8))
  blob(g, "rgba(255, 120, 100, 0.35)", -0.8, 0.38, 0.08, 0.055)
  blob(g, "rgba(255, 120, 100, 0.35)", -0.24, 0.38, 0.08, 0.055)
}

function zizz(g: G, p: Pose): void {
  const hover = Math.sin(p.t * 2.6) * 0.05
  g.save()
  g.translate(0, hover)
  // Wings, always beating.
  const beat = Math.sin(p.t * (p.mood === "sleep" ? 3 : 30)) * 0.12
  for (const s of [-1, 1]) {
    for (const [a, len] of [[-0.42, 0.98], [0.12, 0.84]] as const) {
      g.save()
      g.translate(s * 0.16, 0.14)
      g.rotate(s * (a + beat))
      g.globalAlpha = 0.62
      const f = g.createLinearGradient(0, 0, s * len, 0)
      f.addColorStop(0, "#c9fbff")
      f.addColorStop(1, "#7fd4ff")
      blob(g, f, (s * len) / 2, 0, len / 2, 0.15)
      g.globalAlpha = 0.8
      line(g, "#ffffff", 0.02, () => {
        g.moveTo(0, 0)
        g.lineTo(s * len * 0.92, 0)
        g.moveTo(s * len * 0.4, 0)
        g.lineTo(s * len * 0.7, -0.1)
      })
      g.restore()
    }
  }
  // Tail, body, a scarf in the wind.
  for (let i = 5; i >= 0; i--) blob(g, i % 2 ? "#1f9e9a" : "#36c9b4", Math.sin(p.t * 1.6 + i * 0.4) * 0.02 * i, 0.38 + i * 0.105, 0.12 - i * 0.008, 0.085)
  blob(g, round(g, "#7ff0d0", "#1f9e9a", 0, 0.2, 0.3), 0, 0.2, 0.25, 0.24)
  g.fillStyle = "#ff6a4d"
  g.beginPath()
  g.moveTo(-0.2, 0.02)
  g.quadraticCurveTo(0, 0.16, 0.2, 0.02)
  g.lineTo(0.2, 0.12)
  g.quadraticCurveTo(0, 0.26, -0.2, 0.12)
  g.fill()
  const wave = Math.sin(p.t * 7) * 0.05
  g.beginPath()
  g.moveTo(0.14, 0.1)
  g.quadraticCurveTo(0.36, 0.1 + wave, 0.52, 0.26 - wave)
  g.lineTo(0.44, 0.36 - wave)
  g.quadraticCurveTo(0.3, 0.22 + wave, 0.12, 0.2)
  g.fill()
  // Head: nearly all eyes.
  blob(g, "#2bb3a4", 0, -0.28, 0.42, 0.32)
  for (const s of [-1, 1]) blob(g, round(g, "#ffd07a", "#ef6a3a", s * 0.3, -0.4, 0.36), s * 0.3, -0.4, 0.34, 0.36, s * 0.2)
  eyes(g, p, [[-0.27, -0.38], [0.27, -0.38]], 0.2, 0.1, "#33142a", "#fff7e6", "#ef8a4a")
  line(g, "#17736f", 0.035, () => {
    g.moveTo(-0.08, -0.62)
    g.quadraticCurveTo(-0.14, -0.86, -0.28, -0.9)
    g.moveTo(0.08, -0.62)
    g.quadraticCurveTo(0.14, -0.86, 0.28, -0.9)
  })
  if (p.talk > 0.3 || p.mood === "wow") blob(g, "#7a2340", 0, -0.1, 0.09, 0.05 + p.talk * 0.04)
  else line(g, "#0f5a58", 0.04, () => g.arc(0, -0.17, 0.13, Math.PI * 0.15, Math.PI * 0.85))
  g.restore()
}

function nibble(g: G, p: Pose): void {
  const munch = p.mood === "calm" || p.mood === "think" ? Math.max(0, Math.sin(p.t * 9)) * 0.025 * (Math.sin(p.t * 0.8) > 0.2 ? 1 : 0) : 0
  blob(g, round(g, "#b98355", "#7c4d2c", 0, 0.62, 0.7), 0, 0.64, 0.66, 0.52)
  blob(g, "#e3bf94", 0, 0.76, 0.36, 0.36)
  for (const s of [-1, 1]) {
    blob(g, "#8d5933", s * 0.52, -0.52, 0.2, 0.19)
    blob(g, "#e5a08f", s * 0.52, -0.5, 0.11, 0.11)
  }
  blob(g, round(g, "#c8925f", "#875431", 0, -0.14, 0.72), 0, -0.14, 0.7, 0.58)
  // Cheeks that hold lunch.
  const cheek = 0.29 + (p.mood === "happy" ? 0.04 : 0) + munch
  for (const s of [-1, 1]) blob(g, "#e0b384", s * 0.32, 0.14, cheek, 0.24)
  blob(g, "#ecc9a0", 0, 0.1, 0.2, 0.16)
  eyes(g, p, [[-0.3, -0.24], [0.3, -0.24]], 0, 0.105)
  blob(g, "#5b2b26", 0, -0.02, 0.09, 0.06)
  const open = p.talk * 0.09 + (p.mood === "wow" ? 0.14 : p.mood === "happy" ? 0.08 : 0)
  if (open > 0.02) blob(g, "#7a2d2b", 0, 0.2, 0.12, 0.05 + open)
  g.fillStyle = "#fffbe9"
  g.strokeStyle = "#c9a57c"
  g.lineWidth = 0.02
  for (const s of [-1, 1]) {
    g.beginPath()
    g.roundRect(s < 0 ? -0.09 : 0.005, 0.13, 0.085, 0.15 + munch, 0.03)
    g.fill()
    g.stroke()
  }
  for (const s of [-1, 1]) line(g, "rgba(70, 38, 22, 0.55)", 0.018, () => {
    for (const k of [-0.05, 0.05]) {
      g.moveTo(s * 0.34, 0.08 + k)
      g.lineTo(s * 0.86, 0.02 + k * 3)
    }
  })
  // A reed to chew, held in both paws.
  line(g, "#5da24a", 0.075, () => {
    g.moveTo(-0.5, 0.74)
    g.lineTo(0.56, 0.44 + munch * 2)
  })
  blob(g, "#7cc05c", 0.58, 0.42 + munch * 2, 0.12, 0.05, -0.5)
  blob(g, "#8d5933", -0.22, 0.68, 0.13, 0.1, 0.3)
  blob(g, "#8d5933", 0.2, 0.57, 0.13, 0.1, -0.3)
}

function mossback(g: G, p: Pose): void {
  const breathe = Math.sin(p.t * 0.9) * 0.012
  // The shell, mossy, with one flower that has been there for years.
  g.save()
  g.scale(1 + breathe, 1 + breathe)
  blob(g, round(g, "#8fae55", "#47602c", 0, 0.24, 1), 0, 0.3, 0.98, 0.76)
  g.save()
  oval(g, 0, 0.3, 0.98, 0.76)
  g.clip()
  line(g, "rgba(38, 56, 24, 0.55)", 0.05, () => {
    for (const x of [-0.62, 0, 0.62]) {
      g.moveTo(x - 0.24, -0.1)
      g.lineTo(x, -0.3)
      g.lineTo(x + 0.24, -0.1)
      g.lineTo(x + 0.24, 0.2)
      g.moveTo(x - 0.24, -0.1)
      g.lineTo(x - 0.24, 0.2)
    }
  })
  g.restore()
  for (const [x, y, r] of [[-0.7, -0.14, 0.2], [-0.42, -0.36, 0.22], [-0.1, -0.44, 0.18], [0.5, -0.34, 0.24], [0.78, -0.08, 0.18]] as const) blob(g, "#6fbf4e", x, y, r, r * 0.55, x * 0.7)
  for (const [x, y] of [[-0.5, -0.42], [0.42, -0.4], [0.72, -0.16]] as const) blob(g, "#9be06a", x, y, 0.09, 0.05)
  const nod = Math.sin(p.t * 1.3) * 0.03
  line(g, "#4a8a3a", 0.035, () => {
    g.moveTo(-0.44, -0.44)
    g.quadraticCurveTo(-0.5, -0.62, -0.46 + nod, -0.74)
  })
  for (let i = 0; i < 5; i++) blob(g, "#ffffff", -0.46 + nod + Math.cos((i / 5) * TAU) * 0.08, -0.76 + Math.sin((i / 5) * TAU) * 0.08, 0.06, 0.06)
  blob(g, "#ffcf3f", -0.46 + nod, -0.76, 0.05, 0.05)
  g.restore()
  // Head and feet.
  for (const s of [-1, 1]) blob(g, "#8a9b52", s * 0.6, 0.9, 0.24, 0.13)
  const out = p.mood === "oops" ? 0.14 : 0
  g.save()
  g.translate(0, out)
  blob(g, round(g, "#c7d48a", "#7f9148", 0, 0.28, 0.5), 0, 0.3, 0.48, 0.46)
  eyes(g, p, [[-0.2, 0.18], [0.2, 0.18]], 0.13, 0.07, "#22260f", "#fdfbe8", "#9cab61")
  // Brows, white with age.
  for (const s of [-1, 1]) line(g, "#f3f1df", 0.075, () => {
    const up = p.mood === "wow" ? -0.12 : p.mood === "think" ? 0.03 : 0
    g.moveTo(s * 0.08, 0.02 + up)
    g.quadraticCurveTo(s * 0.24, -0.08 + up, s * 0.38, 0.06 + up)
  })
  blob(g, "#5f6d33", -0.05, 0.36, 0.018, 0.013)
  blob(g, "#5f6d33", 0.05, 0.36, 0.018, 0.013)
  if (p.talk > 0.3 || p.mood === "wow") blob(g, "#6b2f33", 0, 0.52, 0.12, 0.04 + p.talk * 0.05)
  else line(g, "#4d5a27", 0.04, () => {
    g.moveTo(-0.2, 0.48)
    g.quadraticCurveTo(0, p.mood === "happy" ? 0.64 : p.mood === "oops" ? 0.44 : 0.56, 0.2, 0.48)
  })
  g.restore()
}

function tumble(g: G, p: Pose): void {
  // Three pebbles in the air, whatever else is going on.
  const speed = p.mood === "sleep" ? 0 : p.mood === "happy" ? 5 : 3
  for (let i = 0; i < 3; i++) {
    const a = p.t * speed + (i / 3) * TAU
    blob(g, ["#ffd35c", "#7fd8ff", "#ff8f9c"][i] as string, Math.cos(a) * 0.72, -0.3 + Math.sin(a) * 0.52 - 0.02, 0.095, 0.085)
  }
  blob(g, round(g, "#94674a", "#5c3b2a", 0, 0.62, 0.6), 0, 0.66, 0.5, 0.52)
  blob(g, "#d8b593", 0, 0.76, 0.28, 0.36)
  for (const s of [-1, 1]) {
    blob(g, "#5c3b2a", s * 0.42, -0.36, 0.12, 0.12)
    blob(g, "#a87a5c", s * 0.42, -0.35, 0.06, 0.06)
  }
  blob(g, round(g, "#a97a58", "#664330", 0, -0.08, 0.56), 0, -0.06, 0.54, 0.47)
  blob(g, "#ecd3b4", 0, 0.12, 0.34, 0.24)
  eyes(g, p, [[-0.23, -0.14], [0.23, -0.14]], 0, 0.09)
  blob(g, "#33201c", 0, 0, 0.1, 0.07)
  blob(g, "rgba(255, 255, 255, 0.5)", -0.03, -0.02, 0.03, 0.018)
  if (p.talk > 0.3 || p.mood === "wow" || p.mood === "happy") {
    blob(g, "#7a2b35", 0, 0.2, 0.12, 0.07 + p.talk * 0.05)
    blob(g, "#ff8f98", 0, 0.24, 0.07, 0.035)
  } else line(g, "#4a2e25", 0.035, () => {
    g.moveTo(-0.14, 0.13)
    g.quadraticCurveTo(-0.06, 0.22, 0, 0.12)
    g.quadraticCurveTo(0.1, 0.24, 0.18, 0.1)
  })
  for (const s of [-1, 1]) line(g, "rgba(255, 246, 230, 0.8)", 0.016, () => {
    for (const k of [-0.06, 0, 0.06]) {
      g.moveTo(s * 0.2, 0.1 + k * 0.6)
      g.lineTo(s * 0.62, 0.06 + k * 2)
    }
  })
  // A red scarf with a star, and two paws tossing.
  g.fillStyle = "#e5484d"
  g.beginPath()
  g.moveTo(-0.42, 0.3)
  g.quadraticCurveTo(0, 0.56, 0.42, 0.3)
  g.lineTo(0.42, 0.42)
  g.quadraticCurveTo(0, 0.7, -0.42, 0.42)
  g.fill()
  g.fillStyle = "#ffe08a"
  star(g, 0, 0.53, 0.09, 5)
  for (const s of [-1, 1]) blob(g, "#7a5039", s * 0.6, 0.36 + Math.sin(p.t * speed * 1.5 + s) * 0.06, 0.13, 0.17, s * 0.5)
}

function duskwing(g: G, p: Pose): void {
  const breathe = Math.sin(p.t * 1.2) * 0.012
  const lift = p.mood === "wow" || p.mood === "happy" ? 0.35 : 0
  for (const s of [-1, 1]) {
    g.save()
    g.translate(s * 0.58, 0.2)
    g.rotate(s * (0.12 - lift + Math.sin(p.t * 1.2) * 0.02))
    blob(g, "#4b3f86", s * 0.1, 0.3, 0.24, 0.5)
    line(g, "#7a6bc0", 0.04, () => {
      for (const k of [0.36, 0.52, 0.66]) {
        g.moveTo(s * 0.02, k)
        g.quadraticCurveTo(s * 0.12, k + 0.08, s * 0.24, k - 0.02)
      }
    })
    g.restore()
  }
  g.save()
  g.scale(1 + breathe, 1)
  blob(g, round(g, "#8c7bd6", "#4f4192", 0, 0.24, 0.9), 0, 0.3, 0.68, 0.72)
  blob(g, "#cfc3f2", 0, 0.52, 0.42, 0.46)
  line(g, "#8f80cc", 0.035, () => {
    for (const [x, y] of [[-0.2, 0.38], [0, 0.38], [0.2, 0.38], [-0.1, 0.54], [0.1, 0.54], [-0.2, 0.7], [0, 0.7], [0.2, 0.7]] as const) {
      g.moveTo(x - 0.06, y)
      g.quadraticCurveTo(x, y + 0.08, x + 0.06, y)
    }
  })
  g.restore()
  // The head turns a little further than heads do.
  g.save()
  g.translate(p.lookX * 0.05, -0.28)
  g.rotate(p.mood === "think" ? 0.22 : p.lookX * 0.06)
  g.fillStyle = "#5b4ca3"
  for (const s of [-1, 1]) {
    g.beginPath()
    g.moveTo(s * 0.62, -0.62)
    g.quadraticCurveTo(s * 0.7, -0.2, s * 0.5, -0.02)
    g.lineTo(s * 0.12, -0.36)
    g.quadraticCurveTo(s * 0.36, -0.4, s * 0.62, -0.62)
    g.fill()
  }
  blob(g, round(g, "#8c7bd6", "#5546a0", 0, 0, 0.62), 0, 0, 0.62, 0.46)
  for (const s of [-1, 1]) blob(g, "#e8dfff", s * 0.26, 0.02, 0.3, 0.3)
  for (const s of [-1, 1]) blob(g, "#ffc53d", s * 0.26, 0.02, 0.21, 0.21)
  eyes(g, p, [[-0.26, 0.02], [0.26, 0.02]], 0.2, 0.12, "#1c1433", "#ffc53d", "#7869c6")
  const open = Math.max(p.talk * 0.06, p.mood === "wow" ? 0.07 : 0)
  g.fillStyle = "#f08a3c"
  g.beginPath()
  g.moveTo(-0.08, 0.12)
  g.lineTo(0.08, 0.12)
  g.lineTo(0, 0.3 + open)
  g.closePath()
  g.fill()
  g.restore()
  // The moon on a thread.
  g.fillStyle = "#fff0b8"
  g.beginPath()
  g.arc(0, 0.3, 0.12, 0.3, Math.PI * 1.5)
  g.quadraticCurveTo(-0.02, 0.3, 0.115, 0.335)
  g.fill()
}

function moonfin(g: G, p: Pose): void {
  const sway = Math.sin(p.t * 0.8) * 0.05
  // The tail breaks the water behind.
  g.save()
  g.translate(0.62, 0.4)
  g.rotate(sway * 1.6 + 0.2)
  const tail = g.createLinearGradient(0, -0.6, 0, 0.3)
  tail.addColorStop(0, "rgba(255, 170, 120, 0.95)")
  tail.addColorStop(1, "#f2643d")
  g.fillStyle = tail
  g.beginPath()
  g.moveTo(-0.1, 0.4)
  g.bezierCurveTo(-0.12, -0.1, -0.3, -0.4, -0.16, -0.76)
  g.bezierCurveTo(0, -0.5, 0.1, -0.44, 0.14, -0.3)
  g.bezierCurveTo(0.24, -0.44, 0.34, -0.5, 0.4, -0.42)
  g.bezierCurveTo(0.4, -0.1, 0.2, 0.1, 0.14, 0.4)
  g.fill()
  g.restore()
  for (const s of [-1, 1]) {
    g.save()
    g.translate(s * 0.5, 0.5)
    g.rotate(s * (0.5 + sway * 2 + (p.mood === "happy" ? Math.sin(p.t * 9) * 0.25 : 0)))
    g.globalAlpha = 0.9
    blob(g, "#ffc9ad", s * 0.24, 0.04, 0.32, 0.17)
    line(g, "#f29a78", 0.025, () => {
      for (const k of [-0.07, 0, 0.07]) {
        g.moveTo(s * 0.04, k * 0.5)
        g.lineTo(s * 0.48, k + 0.04)
      }
    })
    g.restore()
  }
  // The great head, white and flame, with the moon for a mark.
  g.save()
  g.translate(sway * 0.6, 0)
  g.fillStyle = round(g, "#ffffff", "#d3dcec", 0, 0.2, 0.95)
  g.beginPath()
  g.moveTo(-0.6, 1)
  g.bezierCurveTo(-0.84, 0.4, -0.6, -0.56, 0, -0.56)
  g.bezierCurveTo(0.6, -0.56, 0.84, 0.4, 0.6, 1)
  g.closePath()
  g.fill()
  g.save()
  g.clip()
  blob(g, "#f2643d", -0.42, -0.22, 0.42, 0.34, 0.5)
  blob(g, "#f2643d", 0.54, 0.62, 0.3, 0.42, -0.3)
  blob(g, "#2c3a63", 0.42, -0.42, 0.2, 0.14, 0.4)
  g.restore()
  g.fillStyle = "#ffe9a8"
  g.beginPath()
  g.arc(0.02, -0.28, 0.13, -0.5, Math.PI * 1.15)
  g.quadraticCurveTo(0, -0.27, 0.135, -0.345)
  g.fill()
  eyes(g, p, [[-0.44, 0.06], [0.44, 0.06]], 0.13, 0.085, "#16203c", "#fff4d6", "#e5e9f2")
  // The mouth, and four long barbels that never stop moving.
  const open = 0.05 + p.talk * 0.07 + (p.mood === "wow" ? 0.09 : 0) + Math.max(0, Math.sin(p.t * 1.5)) * 0.025
  blob(g, "#f7b7a2", 0, 0.42, 0.2, 0.09 + open)
  blob(g, "#8d3b42", 0, 0.42, 0.13, 0.03 + open)
  for (const s of [-1, 1]) {
    line(g, "#f2d7b0", 0.035, () => {
      g.moveTo(s * 0.18, 0.4)
      g.bezierCurveTo(s * 0.42, 0.34 + sway, s * 0.6, 0.56, s * (0.78 + sway), 0.36 + Math.sin(p.t * 1.7 + s) * 0.08)
      g.moveTo(s * 0.16, 0.48)
      g.bezierCurveTo(s * 0.3, 0.6, s * 0.36, 0.74, s * (0.5 - sway), 0.72 + Math.sin(p.t * 1.4 + s) * 0.05)
    })
  }
  g.restore()
}

const DRAW: Record<BotId, (g: G, p: Pose) => void> = { dabble, dozer, zizz, nibble, mossback, tumble, duskwing, moonfin }

/** A rival with its middle at x, y and r half its height. */
export function drawCaptain(g: G, id: BotId, x: number, y: number, r: number, pose: Pose): void {
  g.save()
  g.translate(x, y)
  // Surprise and joy lift it a little.
  const jump = pose.mood === "happy" ? Math.abs(Math.sin(pose.t * 7)) * 0.07 : pose.mood === "wow" ? 0.05 : 0
  g.scale(r, r)
  g.translate(0, -jump)
  DRAW[id](g, pose)
  g.restore()
}
