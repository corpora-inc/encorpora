// The nine animals, drawn in code. One unit is the head's radius; the head is
// at (0, 0) and the paws rest on a rail at y = RAIL. Whatever is below the
// rail stands behind the trellis (or the fence), so nobody needs legs.

import type { AnimalId } from "../core/animals.ts"

type Ctx = CanvasRenderingContext2D

export type Mood = "calm" | "think" | "happy" | "oh" | "worry" | "glum" | "sleepy" | "sly" | "laugh"

export type Pose = {
  /** Seconds, for breathing and swaying. 0 holds still. */
  readonly t: number
  /** Where the eyes go: -1..1 each way. */
  readonly lookX: number
  readonly lookY: number
  readonly mood: Mood
  /** 0 open, 1 shut. */
  readonly blink: number
  /** 0..1: the mouth while it speaks. */
  readonly talk: number
}

export const STILL: Pose = { t: 0, lookX: 0, lookY: 0.2, mood: "calm", blink: 0, talk: 0 }
export const RAIL = 1.12
/** The tallest of them, ears and hats and all, above the head's middle. */
export const TALL = 1.95

const TAU = Math.PI * 2

function ell(g: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0): void {
  g.fillStyle = fill
  g.beginPath()
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU)
  g.fill()
}

/** A closed curve through the middles of these points: soft corners, no compass. */
function soft(g: Ctx, points: readonly (readonly [number, number])[], fill: string | CanvasGradient): void {
  const n = points.length
  const at = (i: number) => points[((i % n) + n) % n] as readonly [number, number]
  g.fillStyle = fill
  g.beginPath()
  const [ax, ay] = at(0)
  const [zx, zy] = at(-1)
  g.moveTo((ax + zx) / 2, (ay + zy) / 2)
  for (let i = 0; i < n; i++) {
    const [x, y] = at(i)
    const [nx, ny] = at(i + 1)
    g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2)
  }
  g.closePath()
  g.fill()
}

const lit = (g: Ctx, light: string, mid: string, dark: string, x = -0.35, y = -0.5, r = 1.9) => {
  const grad = g.createRadialGradient(x, y, 0.1, x, y, r)
  grad.addColorStop(0, light)
  grad.addColorStop(0.5, mid)
  grad.addColorStop(1, dark)
  return grad
}

function line(g: Ctx, color: string, width: number, draw: () => void): void {
  g.strokeStyle = color
  g.lineWidth = width
  g.lineCap = "round"
  g.lineJoin = "round"
  g.beginPath()
  draw()
  g.stroke()
}

type EyeStyle = {
  /** The white (or colored) of the eye; none for a button eye. */
  readonly white?: string
  readonly pupil: string
  /** The fur over it, for lids. */
  readonly lid: string
  readonly brow: string
}

const squint = (mood: Mood) => mood === "happy" || mood === "laugh"

function eye(g: Ctx, pose: Pose, side: -1 | 1, x: number, y: number, r: number, style: EyeStyle): void {
  const { mood, blink } = pose
  if (squint(mood) || blink > 0.75) {
    const up = squint(mood) ? -1 : 0.6
    line(g, style.pupil, r * 0.42, () => {
      g.moveTo(x - r * 0.95, y - up * r * 0.25)
      g.quadraticCurveTo(x, y + up * r * 0.95, x + r * 0.95, y - up * r * 0.25)
    })
    return
  }
  const wide = mood === "oh" ? 1.16 : 1
  const dx = pose.lookX * r * (style.white ? 0.42 : 0.22)
  const dy = pose.lookY * r * (style.white ? 0.36 : 0.2)
  g.save()
  if (style.white) {
    ell(g, x, y, r * 1.04 * wide, r * 1.1 * wide, style.white)
    g.beginPath()
    g.ellipse(x, y, r * 1.04 * wide, r * 1.1 * wide, 0, 0, TAU)
    g.clip()
    ell(g, x + dx, y + dy, r * 0.64, r * 0.68, style.pupil)
    ell(g, x + dx - r * 0.2, y + dy - r * 0.24, r * 0.22, r * 0.22, "#fff")
    ell(g, x + dx + r * 0.24, y + dy + r * 0.24, r * 0.1, r * 0.1, "rgba(255,255,255,0.7)")
  } else {
    ell(g, x + dx * 0.5, y + dy * 0.5, r * wide, r * 1.1 * wide, style.pupil)
    ell(g, x + dx - r * 0.3, y + dy - r * 0.38, r * 0.32, r * 0.32, "#fff")
    ell(g, x + dx + r * 0.3, y + dy + r * 0.34, r * 0.15, r * 0.15, "rgba(255,255,255,0.65)")
  }
  // Lids: half down when sleepy or sly, and through a blink.
  const down = Math.max(mood === "sleepy" ? 0.52 : mood === "sly" ? 0.36 : mood === "think" ? 0.2 : mood === "glum" ? 0.3 : 0, blink)
  if (down > 0.02) {
    const tilt = mood === "sly" ? side * 0.28 : mood === "glum" ? -side * 0.26 : 0
    g.beginPath()
    g.ellipse(x + dx * 0.4, y + dy * 0.4, r * 1.22 * wide, r * 1.3 * wide, 0, 0, TAU)
    g.clip()
    g.translate(x, y)
    g.rotate(tilt)
    g.fillStyle = style.lid
    g.fillRect(-r * 1.6, -r * 1.7, r * 3.2, r * (0.55 + down * 2.3))
    line(g, style.pupil, r * 0.16, () => {
      g.moveTo(-r * 1.3, r * (-1.15 + down * 2.3))
      g.lineTo(r * 1.3, r * (-1.15 + down * 2.3))
    })
  }
  g.restore()
  if (mood === "worry" || mood === "oh" || mood === "sly" || mood === "glum") {
    const lift = mood === "oh" ? 0.5 : 0.2
    const slant = mood === "sly" ? 0.34 : mood === "oh" ? 0 : -0.36
    line(g, style.brow, r * 0.26, () => {
      g.moveTo(x - r * 0.8, y - r * (1.5 + lift) + side * slant * r * 0.8 * -1)
      g.quadraticCurveTo(x, y - r * (1.75 + lift), x + r * 0.8, y - r * (1.5 + lift) + side * slant * r * 0.8)
    })
  }
}

function mouth(g: Ctx, pose: Pose, x: number, y: number, s: number, ink: string): void {
  const { mood, talk } = pose
  if (mood === "laugh" || mood === "happy" || talk > 0.15 || mood === "oh") {
    const open = mood === "laugh" ? 0.62 : mood === "oh" ? 0.5 : mood === "happy" ? 0.42 : 0.12 + talk * 0.38
    const w = mood === "oh" ? 0.26 : 0.46
    g.fillStyle = "#5b1f2b"
    g.beginPath()
    if (mood === "oh") g.ellipse(x, y + s * 0.2, s * w, s * open * 0.7, 0, 0, TAU)
    else {
      g.moveTo(x - s * w, y)
      g.quadraticCurveTo(x, y + s * 0.12, x + s * w, y)
      g.quadraticCurveTo(x + s * w * 0.7, y + s * open * 1.4, x, y + s * open * 1.4)
      g.quadraticCurveTo(x - s * w * 0.7, y + s * open * 1.4, x - s * w, y)
    }
    g.fill()
    if (mood !== "oh") ell(g, x, y + s * open * 1.12, s * w * 0.5, s * open * 0.26, "#e8788a")
    return
  }
  line(g, ink, s * 0.1, () => {
    if (mood === "glum" || mood === "worry") {
      g.moveTo(x - s * 0.3, y + s * 0.18)
      g.quadraticCurveTo(x, y - s * 0.04, x + s * 0.3, y + s * 0.18)
    } else if (mood === "think") {
      g.moveTo(x - s * 0.2, y + s * 0.08)
      g.quadraticCurveTo(x + s * 0.05, y, x + s * 0.24, y + s * 0.1)
    } else if (mood === "sly") {
      g.moveTo(x - s * 0.3, y + s * 0.06)
      g.quadraticCurveTo(x + s * 0.12, y + s * 0.26, x + s * 0.42, y - s * 0.1)
    } else {
      g.moveTo(x - s * 0.34, y)
      g.quadraticCurveTo(x - s * 0.17, y + s * 0.24, x, y + s * 0.02)
      g.quadraticCurveTo(x + s * 0.17, y + s * 0.24, x + s * 0.34, y)
    }
  })
}

const blush = (g: Ctx, x: number, y: number, r: number, color = "rgba(240, 110, 110, 0.35)") => {
  ell(g, -x, y, r, r * 0.7, color)
  ell(g, x, y, r, r * 0.7, color)
}

/** Two paws over the rail, with toes. */
function paws(g: Ctx, color: string, shade: string, spread = 0.72, size = 0.24): void {
  for (const s of [-1, 1]) {
    ell(g, s * spread, RAIL + 0.03, size * 1.05, size * 0.82, shade)
    ell(g, s * spread, RAIL - 0.01, size, size * 0.76, color)
    line(g, shade, 0.035, () => {
      for (const k of [-0.32, 0.32]) {
        g.moveTo(s * spread + k * size, RAIL + size * 0.2)
        g.lineTo(s * spread + k * size, RAIL + size * 0.58)
      }
    })
  }
}

function whiskers(g: Ctx, y: number, x: number, color: string): void {
  line(g, color, 0.022, () => {
    for (const s of [-1, 1]) {
      for (const k of [-0.1, 0.03, 0.16]) {
        g.moveTo(s * x, y + k * 0.5)
        g.quadraticCurveTo(s * (x + 0.3), y + k * 1.1, s * (x + 0.58), y + k * 2.2)
      }
    }
  })
}

type Draw = (g: Ctx, p: Pose, sway: number) => void

const nodkin: Draw = (g, p, sway) => {
  const fur = lit(g, "#f3c48a", "#dba066", "#b87a45")
  soft(g, [[-0.95, 2.4], [-1.05, 1.1], [-0.6, 0.5], [0.6, 0.5], [1.05, 1.1], [0.95, 2.4]], lit(g, "#e8b57a", "#cf925a", "#a56a3a", -0.3, 0.8, 1.7))
  ell(g, 0, 1.7, 0.55, 0.8, "#fbe8cd")
  for (const s of [-1, 1]) {
    ell(g, s * 0.82, -0.62 + sway * 0.03 * s, 0.4, 0.42, "#c98a54", s * 0.3)
    ell(g, s * 0.82, -0.58 + sway * 0.03 * s, 0.26, 0.28, "#f0a9a0", s * 0.3)
  }
  soft(g, [[0, -1], [-0.85, -0.85], [-1.12, 0.05], [-0.85, 0.85], [0, 0.98], [0.85, 0.85], [1.12, 0.05], [0.85, -0.85]], fur)
  soft(g, [[0, 0.05], [-0.62, 0.12], [-0.72, 0.62], [0, 0.98], [0.72, 0.62], [0.62, 0.12]], "#fdf0db")
  blush(g, 0.68, 0.3, 0.17)
  const st: EyeStyle = { pupil: "#33201a", lid: "#dba066", brow: "#9a6236" }
  eye(g, p, -1, -0.42, 0, 0.19, st)
  eye(g, p, 1, 0.42, 0, 0.19, st)
  ell(g, 0, 0.26, 0.11, 0.08, "#d9707a")
  mouth(g, p, 0, 0.42, 0.42, "#7b4a30")
  whiskers(g, 0.36, 0.42, "rgba(120, 74, 44, 0.45)")
  // A nightcap that nods as it breathes.
  g.save()
  g.translate(0.02, -0.72)
  g.rotate(0.06 + sway * 0.03)
  soft(g, [[-0.78, 0.12], [-0.6, -0.62], [0.1, -1], [0.78, -0.86], [1.08, -0.34], [0.82, -0.5], [0.62, -0.3], [0.74, 0.12]], "#5b7fc4")
  g.save()
  g.beginPath()
  g.moveTo(-0.7, 0.05)
  g.quadraticCurveTo(-0.5, -0.8, 0.3, -0.95)
  g.lineTo(1, -0.6)
  g.lineTo(0.7, 0.05)
  g.clip()
  for (const k of [0, 1, 2]) line(g, "#dfe9ff", 0.09, () => {
    g.moveTo(-0.6 + k * 0.42, 0.1)
    g.quadraticCurveTo(-0.45 + k * 0.42, -0.5, 0.05 + k * 0.4, -1)
  })
  g.restore()
  ell(g, 1.04 + sway * 0.03, -0.3 + Math.abs(sway) * 0.03, 0.17, 0.17, "#fff6e2")
  soft(g, [[-0.84, 0], [-0.84, 0.24], [0, 0.1], [0.84, 0.24], [0.84, 0], [0, -0.14]], "#fff6e2")
  g.restore()
  paws(g, "#eab985", "#b87a45")
}

const pipwick: Draw = (g, p, sway) => {
  // A tail that never keeps still.
  g.save()
  g.translate(0.75, 0.5)
  g.rotate(-0.5 + sway * 0.1)
  soft(g, [[-0.1, 0.3], [0.1, -1.1], [0.42, -1.05], [0.36, 0.3]], "#6e4b34")
  for (const k of [-0.3, -0.6, -0.9]) line(g, "#a97a55", 0.06, () => {
    g.moveTo(0.06, k)
    g.lineTo(0.38, k + 0.04)
  })
  g.restore()
  soft(g, [[-0.95, 2.4], [-1.1, 1.0], [-0.7, 0.3], [0.7, 0.3], [1.1, 1.0], [0.95, 2.4]], lit(g, "#c19069", "#946445", "#6f4830", -0.3, 0.7, 1.7))
  soft(g, [[0, 0.5], [-0.62, 0.9], [-0.62, 2.4], [0.62, 2.4], [0.62, 0.9]], "#f4dfc0")
  soft(g, [[0, -1], [-0.8, -0.82], [-1.02, 0], [-0.78, 0.78], [0, 0.94], [0.78, 0.78], [1.02, 0], [0.8, -0.82]], lit(g, "#c9966d", "#a06f4c", "#754c33"))
  // Three feathers standing up.
  for (const [a, l] of [[-0.35, 0.44], [0, 0.6], [0.35, 0.44]] as const) {
    g.save()
    g.translate(a * 0.3, -0.86)
    g.rotate(a + sway * 0.05)
    soft(g, [[-0.09, 0.12], [-0.08, -l * 0.7], [0, -l], [0.08, -l * 0.7], [0.09, 0.12]], "#7a5036")
    g.restore()
  }
  soft(g, [[0, 0], [-0.58, 0.04], [-0.7, 0.5], [0, 0.94], [0.7, 0.5], [0.58, 0.04]], "#f8e6ca")
  // The pale stripes over a wren's eyes.
  for (const s of [-1, 1]) {
    line(g, "#fbeed6", 0.14, () => {
      g.moveTo(s * 0.18, -0.36)
      g.quadraticCurveTo(s * 0.52, -0.56, s * 0.9, -0.26)
    })
  }
  blush(g, 0.66, 0.3, 0.14, "rgba(235, 120, 80, 0.4)")
  const st: EyeStyle = { pupil: "#241812", lid: "#a06f4c", brow: "#5d3b27" }
  eye(g, p, -1, -0.44, -0.06, 0.17, st)
  eye(g, p, 1, 0.44, -0.06, 0.17, st)
  const open = p.mood === "laugh" || p.mood === "happy" ? 0.2 : p.mood === "oh" ? 0.24 : p.talk * 0.2
  soft(g, [[-0.2, 0.28], [0, 0.16], [0.2, 0.28], [0.06, 0.52 + open], [-0.06, 0.52 + open]], "#c9762b")
  if (open > 0.03) soft(g, [[-0.12, 0.34], [0.12, 0.34], [0.03, 0.5 + open], [-0.03, 0.5 + open]], "#5b1f2b")
  soft(g, [[-0.24, 0.26], [0, 0.1], [0.24, 0.26], [0, 0.48]], "#f2a541")
  // A red neckerchief.
  soft(g, [[-0.86, 0.8], [0, 1.06], [0.86, 0.8], [0.9, 0.98], [0, 1.28], [-0.9, 0.98]], "#d6453f")
  soft(g, [[-0.16, 1.08], [0.18, 1.08], [0.4, 1.56], [0.05, 1.42], [-0.22, 1.6]], "#b93431")
  for (const s of [-1, 1]) {
    for (const k of [-0.13, 0, 0.13]) line(g, "#e08a3c", 0.09, () => {
      g.moveTo(s * 0.6 + k, RAIL - 0.08)
      g.lineTo(s * 0.6 + k * 1.3, RAIL + 0.16)
    })
  }
}

const mumble: Draw = (g, p, sway) => {
  const velvet = lit(g, "#8a7f9c", "#5d5470", "#3c354c")
  soft(g, [[-1.05, 2.4], [-1.2, 1.1], [-0.7, 0.4], [0.7, 0.4], [1.2, 1.1], [1.05, 2.4]], lit(g, "#7c718f", "#544b66", "#372f46", -0.3, 0.8, 1.7))
  soft(g, [[0, -0.98], [-0.8, -0.84], [-1.1, 0.05], [-0.88, 0.82], [0, 1], [0.88, 0.82], [1.1, 0.05], [0.8, -0.84]], velvet)
  // A tuft, and a smear of earth it has not noticed.
  soft(g, [[-0.2, -0.86], [-0.16, -1.16], [0, -1], [0.1, -1.24], [0.2, -0.88]], "#5d5470")
  ell(g, 0.52, -0.6, 0.18, 0.09, "rgba(120, 82, 50, 0.75)", 0.5)
  soft(g, [[0, 0.02], [-0.5, 0.16], [-0.62, 0.62], [0, 0.96], [0.62, 0.62], [0.5, 0.16]], "#b9a9c4")
  const st: EyeStyle = { pupil: "#1d1826", lid: "#6a607e", brow: "#322b40" }
  eye(g, p, -1, -0.42, -0.14, 0.1, st)
  eye(g, p, 1, 0.42, -0.14, 0.1, st)
  // Round spectacles that do not help much.
  for (const s of [-1, 1]) {
    ell(g, s * 0.42, -0.12, 0.33, 0.33, "rgba(214, 238, 255, 0.28)")
    line(g, "#e9b64a", 0.07, () => g.ellipse(s * 0.42, -0.12, 0.33, 0.33, 0, 0, TAU))
    line(g, "rgba(255,255,255,0.75)", 0.05, () => g.arc(s * 0.42, -0.12, 0.24, 3.6, 4.4))
  }
  line(g, "#e9b64a", 0.07, () => {
    g.moveTo(-0.1, -0.16)
    g.quadraticCurveTo(0, -0.24, 0.1, -0.16)
  })
  const sniff = Math.sin(p.t * 5) * 0.015
  soft(g, [[-0.32, 0.3 + sniff], [0, 0.14 + sniff], [0.32, 0.3 + sniff], [0.24, 0.54], [0, 0.6], [-0.24, 0.54]], lit(g, "#ffb9bd", "#f08c98", "#cf6778", -0.08, 0.24, 0.5))
  ell(g, -0.1, 0.29, 0.09, 0.05, "rgba(255,255,255,0.7)")
  mouth(g, p, 0, 0.68, 0.36, "#3c354c")
  blush(g, 0.76, 0.34, 0.15, "rgba(250, 130, 150, 0.35)")
  void sway
  // Great pink digging hands.
  for (const s of [-1, 1]) {
    ell(g, s * 0.78, RAIL - 0.02, 0.36, 0.27, "#d97f8b")
    ell(g, s * 0.78, RAIL - 0.06, 0.33, 0.24, "#f3a5ab")
    for (const k of [-0.24, -0.08, 0.08, 0.24]) ell(g, s * 0.78 + k, RAIL + 0.17, 0.055, 0.1, "#fff3e6")
  }
}

const bristlenub: Draw = (g, p, sway) => {
  // The coat of spines, two rows deep, leaning as it sways.
  const spines = (n: number, r1: number, r2: number, color: string, turn: number) => {
    g.fillStyle = color
    g.beginPath()
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * 0.86 + (i / n) * Math.PI * 1.28 + turn
      const b = a + (Math.PI * 1.28) / n / 2
      g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.98 + 0.05)
      g.lineTo(Math.cos(b) * r2, Math.sin(b) * r2 * 0.98 + 0.05)
    }
    g.quadraticCurveTo(r1 * 0.98, 1.6, 0.9, 2.4)
    g.lineTo(-0.9, 2.4)
    g.quadraticCurveTo(-r1 * 0.98, 1.6, -r1 * 0.9, r1 * 0.42)
    g.closePath()
    g.fill()
  }
  spines(19, 1.16, 1.5, "#4d3627", sway * 0.012)
  spines(17, 1.02, 1.34, "#7a573c", sway * 0.02)
  spines(15, 0.9, 1.16, "#a37a52", sway * 0.03)
  soft(g, [[-0.8, 2.4], [-0.88, 1.2], [-0.4, 0.7], [0.4, 0.7], [0.88, 1.2], [0.8, 2.4]], "#f1d6b0")
  soft(g, [[0, -0.62], [-0.38, -0.78], [-0.86, -0.36], [-0.96, 0.24], [-0.66, 0.82], [0, 0.98], [0.66, 0.82], [0.96, 0.24], [0.86, -0.36], [0.38, -0.78]], lit(g, "#fff0d8", "#f3dab4", "#d8b184"))
  for (const s of [-1, 1]) {
    ell(g, s * 0.88, -0.42, 0.2, 0.22, "#c9996a")
    ell(g, s * 0.88, -0.4, 0.11, 0.13, "#8f6442")
  }
  const st: EyeStyle = { pupil: "#2a1c15", lid: "#f3dab4", brow: "#7a573c" }
  eye(g, p, -1, -0.38, -0.02, 0.16, st)
  eye(g, p, 1, 0.38, -0.02, 0.16, st)
  ell(g, 0, 0.32, 0.17, 0.13, "#33231c")
  ell(g, -0.05, 0.28, 0.05, 0.035, "rgba(255,255,255,0.75)")
  mouth(g, p, 0, 0.52, 0.4, "#7b4a30")
  blush(g, 0.64, 0.32, 0.16)
  // A leaf and a mirabelle it is carrying home, stuck fast.
  g.save()
  g.translate(-0.72, -1.02)
  g.rotate(-0.6 + sway * 0.03)
  soft(g, [[0, 0.16], [-0.32, 0.02], [0, -0.3], [0.32, 0.02]], "#7fa83e")
  line(g, "#557a26", 0.035, () => {
    g.moveTo(0, 0.14)
    g.lineTo(0, -0.18)
  })
  g.restore()
  ell(g, 0.62, -1.14, 0.2, 0.21, lit(g, "#fff0a0", "#f5bf3b", "#cf8a1e", 0.55, -1.22, 0.4))
  paws(g, "#f1d6b0", "#c39b6c", 0.62, 0.2)
}

const thumpkin: Draw = (g, p, sway) => {
  const ear = (s: -1 | 1, fold: number) => {
    g.save()
    g.translate(s * 0.42, -0.7)
    g.rotate(s * (0.14 + fold) + sway * 0.04 * s)
    soft(g, [[-0.24, 0.2], [-0.3, -0.7], [0, -1.22], [0.3, -0.7], [0.24, 0.2]], "#cdbfae")
    soft(g, [[-0.12, 0.14], [-0.16, -0.62], [0, -1.0], [0.16, -0.62], [0.12, 0.14]], "#f3b3ac")
    g.restore()
  }
  ear(-1, 0)
  // One ear has never stood up in its life.
  g.save()
  g.translate(0.42, -0.7)
  g.rotate(0.2 + sway * 0.05)
  soft(g, [[-0.24, 0.2], [-0.24, -0.56], [0.06, -0.84], [0.3, -0.5], [0.24, 0.2]], "#cdbfae")
  soft(g, [[-0.05, -0.8], [0.4, -0.92], [0.92, -0.42], [0.86, -0.12], [0.42, -0.36], [0.1, -0.46]], "#b8a895")
  soft(g, [[0.2, -0.7], [0.5, -0.74], [0.8, -0.38], [0.74, -0.26], [0.44, -0.48]], "#f3b3ac")
  g.restore()
  soft(g, [[-0.95, 2.4], [-1.05, 1.1], [-0.6, 0.5], [0.6, 0.5], [1.05, 1.1], [0.95, 2.4]], "#c2b3a0")
  ell(g, 0, 1.7, 0.55, 0.8, "#f7efe4")
  soft(g, [[0, -0.96], [-0.76, -0.82], [-1.02, 0], [-0.9, 0.78], [0, 0.98], [0.9, 0.78], [1.02, 0], [0.76, -0.82]], lit(g, "#efe5d8", "#d5c7b5", "#a99884"))
  soft(g, [[0, 0.1], [-0.54, 0.24], [-0.6, 0.72], [0, 0.98], [0.6, 0.72], [0.54, 0.24]], "#fffaf2")
  const st: EyeStyle = { pupil: "#3a2621", lid: "#d5c7b5", brow: "#8d7c69" }
  eye(g, p, -1, -0.45, -0.1, 0.19, st)
  eye(g, p, 1, 0.45, -0.1, 0.19, st)
  const twitch = Math.sin(p.t * 9) * 0.012
  soft(g, [[-0.15, 0.2 + twitch], [0.15, 0.2 + twitch], [0, 0.36 + twitch]], "#e98a94")
  // Two proud teeth.
  g.fillStyle = "#fff"
  g.fillRect(-0.12, 0.5, 0.11, 0.2)
  g.fillRect(0.01, 0.5, 0.11, 0.2)
  line(g, "rgba(120, 96, 80, 0.4)", 0.02, () => g.rect(-0.12, 0.5, 0.24, 0.2))
  mouth(g, p, 0, 0.46, 0.4, "#7a6353")
  whiskers(g, 0.4, 0.46, "rgba(110, 92, 78, 0.5)")
  blush(g, 0.7, 0.24, 0.15)
  // A runner's green headband.
  g.save()
  g.beginPath()
  g.rect(-1.2, -0.72, 2.4, 0.26)
  g.clip()
  soft(g, [[0, -0.98], [-0.78, -0.84], [-1.04, 0], [-0.9, 0.78], [0, 0.98], [0.9, 0.78], [1.04, 0], [0.78, -0.84]], "#3f9a6b")
  g.fillStyle = "rgba(255,255,255,0.75)"
  g.fillRect(-0.8, -0.62, 1.6, 0.05)
  g.restore()
  paws(g, "#efe5d8", "#a99884")
}

const hazelnip: Draw = (g, p, sway) => {
  // The tail: as big as the rest of it.
  g.save()
  g.translate(0.7, 1.4)
  g.rotate(sway * 0.05)
  soft(g, [[0, 0.8], [0.2, -0.4], [0.05, -1.5], [0.3, -2.7], [1.05, -2.9], [1.45, -2.2], [1.15, -1.75], [1.4, -0.9], [1.1, 0.4]], lit(g, "#f08b4a", "#cf5f2a", "#9a3f1b", 0.6, -2, 2.4))
  soft(g, [[0.5, 0.3], [0.62, -0.7], [0.5, -1.6], [0.75, -2.4], [1.05, -2.3], [0.9, -1.6], [1.02, -0.7]], "rgba(255, 190, 130, 0.55)")
  g.restore()
  for (const s of [-1, 1]) {
    g.save()
    g.translate(s * 0.6, -0.72)
    g.rotate(s * 0.3 + sway * 0.03 * s)
    soft(g, [[-0.26, 0.24], [-0.18, -0.42], [0.02, -0.86], [0.14, -0.4], [0.28, 0.24]], "#b84f22")
    soft(g, [[-0.12, 0.2], [-0.06, -0.28], [0.03, -0.4], [0.14, 0.2]], "#f6b48e")
    line(g, "#7d3214", 0.05, () => {
      for (const k of [-0.08, 0.02, 0.12]) {
        g.moveTo(k * 0.5, -0.6)
        g.lineTo(k * 1.4, -0.98)
      }
    })
    g.restore()
  }
  soft(g, [[-0.88, 2.4], [-1, 1.1], [-0.55, 0.5], [0.55, 0.5], [1, 1.1], [0.88, 2.4]], "#c4592a")
  ell(g, 0, 1.7, 0.52, 0.8, "#fff1dd")
  soft(g, [[0, -0.96], [-0.78, -0.8], [-1.04, 0.05], [-0.92, 0.8], [0, 0.98], [0.92, 0.8], [1.04, 0.05], [0.78, -0.8]], lit(g, "#f59a5b", "#d96a31", "#a5451d"))
  soft(g, [[0, 0.02], [-0.6, 0.18], [-0.78, 0.6], [0, 0.98], [0.78, 0.6], [0.6, 0.18]], "#fff1dd")
  // Cheeks with something in them.
  ell(g, -0.72, 0.42, 0.26, 0.24, "#ffe3c4")
  ell(g, 0.72, 0.42, 0.26, 0.24, "#ffe3c4")
  blush(g, 0.72, 0.36, 0.14)
  const st: EyeStyle = { pupil: "#2b1710", lid: "#d96a31", brow: "#8a3a17" }
  eye(g, p, -1, -0.42, -0.06, 0.19, st)
  eye(g, p, 1, 0.42, -0.06, 0.19, st)
  ell(g, 0, 0.26, 0.1, 0.08, "#5c2413")
  mouth(g, p, 0, 0.42, 0.4, "#7b3a1e")
  whiskers(g, 0.36, 0.46, "rgba(130, 60, 30, 0.4)")
  // An acorn cap for a hat.
  g.save()
  g.translate(0.06, -0.86)
  g.rotate(-0.12 + sway * 0.02)
  soft(g, [[-0.56, 0.14], [-0.5, -0.24], [0, -0.44], [0.5, -0.24], [0.56, 0.14], [0, 0.22]], "#8a6a3a")
  g.save()
  g.beginPath()
  g.ellipse(0, -0.02, 0.5, 0.36, 0, 0, TAU)
  g.clip()
  line(g, "#6b4f28", 0.035, () => {
    for (let k = -5; k <= 5; k++) {
      g.moveTo(k * 0.17 - 0.3, -0.5)
      g.lineTo(k * 0.17 + 0.3, 0.3)
      g.moveTo(k * 0.17 + 0.3, -0.5)
      g.lineTo(k * 0.17 - 0.3, 0.3)
    }
  })
  g.restore()
  line(g, "#6b4f28", 0.1, () => {
    g.moveTo(0, -0.38)
    g.quadraticCurveTo(0.02, -0.55, 0.14, -0.62)
  })
  g.restore()
  paws(g, "#e98347", "#a5451d", 0.68, 0.21)
}

const brockle: Draw = (g, p, sway) => {
  soft(g, [[-1.15, 2.4], [-1.25, 1.1], [-0.7, 0.45], [0.7, 0.45], [1.25, 1.1], [1.15, 2.4]], lit(g, "#9aa0a8", "#6f757e", "#4b5058", -0.3, 0.8, 1.8))
  for (const s of [-1, 1]) {
    ell(g, s * 0.82, -0.62, 0.26, 0.26, "#2d3036")
    ell(g, s * 0.82, -0.64, 0.17, 0.15, "#f6f3ec")
  }
  soft(g, [[0, -0.98], [-0.76, -0.84], [-1.1, 0], [-0.92, 0.84], [0, 1.02], [0.92, 0.84], [1.1, 0], [0.76, -0.84]], lit(g, "#ffffff", "#f3efe6", "#cbc4b6"))
  // The two dark bands, through the eyes.
  for (const s of [-1, 1]) soft(g, [[s * 0.2, -0.96], [s * 0.62, -0.9], [s * 0.82, -0.2], [s * 0.6, 0.42], [s * 0.3, 0.56], [s * 0.16, 0.1], [s * 0.2, -0.5]], "#33363d")
  const st: EyeStyle = { white: "#f9f3e4", pupil: "#1c1a1a", lid: "#33363d", brow: "#f3efe6" }
  eye(g, p, -1, -0.44, -0.06, 0.16, st)
  eye(g, p, 1, 0.44, -0.06, 0.16, st)
  ell(g, 0, 0.42, 0.24, 0.17, "#26282d")
  ell(g, -0.07, 0.36, 0.07, 0.045, "rgba(255,255,255,0.7)")
  mouth(g, p, 0, 0.66, 0.42, "#4b4640")
  blush(g, 0.8, 0.36, 0.15)
  // A straw hat, with a feather in the band.
  g.save()
  g.translate(0, -0.78)
  g.rotate(-0.05 + sway * 0.015)
  ell(g, 0, 0.1, 1.16, 0.22, "#c99a45")
  ell(g, 0, 0.05, 1.12, 0.19, "#efc66c")
  soft(g, [[-0.62, 0.1], [-0.6, -0.52], [0, -0.68], [0.6, -0.52], [0.62, 0.1], [0, 0.2]], lit(g, "#ffe19a", "#eec063", "#c4923c", -0.2, -0.5, 1))
  soft(g, [[-0.64, 0.12], [-0.62, -0.16], [0, -0.04], [0.62, -0.16], [0.64, 0.12], [0, 0.24]], "#7c3f58")
  soft(g, [[0.4, 0.06], [0.56, -0.5], [0.84, -0.78], [0.8, -0.34], [0.52, 0.08]], "#8fb4c9")
  g.restore()
  paws(g, "#575c65", "#33363d", 0.8, 0.27)
}

const russetail: Draw = (g, p, sway) => {
  for (const s of [-1, 1]) {
    g.save()
    g.translate(s * 0.64, -0.62)
    g.rotate(s * 0.2 + sway * 0.03 * s)
    soft(g, [[-0.42, 0.3], [-0.24, -0.5], [0.05 * s, -1.02], [0.24, -0.5], [0.42, 0.3]], "#c9551f")
    soft(g, [[-0.2, 0.2], [-0.1, -0.36], [0.03 * s, -0.62], [0.12, -0.36], [0.22, 0.2]], "#3b2420")
    g.restore()
  }
  soft(g, [[-0.95, 2.4], [-1.1, 1.15], [-0.6, 0.5], [0.6, 0.5], [1.1, 1.15], [0.95, 2.4]], "#c4551f")
  soft(g, [[-1.12, -0.02], [-0.72, -0.8], [0, -0.94], [0.72, -0.8], [1.12, -0.02], [0.82, 0.52], [0.3, 0.86], [0, 1.02], [-0.3, 0.86], [-0.82, 0.52]], lit(g, "#ff9a4d", "#e96f27", "#b54a16"))
  // White cheeks that sweep to the nose.
  for (const s of [-1, 1]) soft(g, [[s * 1.06, 0.08], [s * 0.62, 0.12], [s * 0.2, 0.42], [0, 0.6], [0, 1.0], [s * 0.4, 0.82], [s * 0.86, 0.5]], "#fff6ea")
  const st: EyeStyle = { white: "#fffbe8", pupil: "#3c2208", lid: "#e2691f", brow: "#7d3310" }
  eye(g, p, -1, -0.44, -0.08, 0.19, st)
  eye(g, p, 1, 0.44, -0.08, 0.19, st)
  ell(g, 0, 0.5, 0.14, 0.11, "#2a1a18")
  ell(g, -0.04, 0.46, 0.045, 0.03, "rgba(255,255,255,0.8)")
  mouth(g, p, 0, 0.68, 0.4, "#6b3a26")
  // A violet scarf, one end thrown over a shoulder.
  soft(g, [[-0.86, 0.82], [0, 1.1], [0.86, 0.82], [0.96, 1.08], [0, 1.4], [-0.96, 1.08]], "#6a4bab")
  g.save()
  g.translate(0.68, 1.06)
  g.rotate(-0.24 + sway * 0.06)
  soft(g, [[-0.16, -0.06], [0.2, -0.06], [0.28, 0.72], [-0.1, 0.72]], "#5a3d97")
  line(g, "#e9c75b", 0.05, () => {
    g.moveTo(-0.1, 0.5)
    g.lineTo(0.24, 0.5)
  })
  g.restore()
  paws(g, "#3b2420", "#251512", 0.7, 0.22)
}

const hoolow: Draw = (g, p, sway) => {
  soft(g, [[-1.15, 2.4], [-1.25, 1.0], [-0.8, 0.3], [0.8, 0.3], [1.25, 1.0], [1.15, 2.4]], lit(g, "#a98a68", "#7d6147", "#54402f", -0.3, 0.8, 1.8))
  soft(g, [[0, 0.6], [-0.7, 0.95], [-0.72, 2.4], [0.72, 2.4], [0.7, 0.95]], "#ecd9b8")
  for (let row = 0; row < 3; row++) {
    for (let k = -2; k <= 2; k++) line(g, "#a98a68", 0.05, () => {
      const x = k * 0.26 + (row % 2) * 0.13
      const y = 1.02 + row * 0.24
      g.moveTo(x - 0.08, y)
      g.quadraticCurveTo(x, y + 0.1, x + 0.08, y)
    })
  }
  for (const s of [-1, 1]) {
    g.save()
    g.translate(s * 0.68, -0.72)
    g.rotate(s * (0.42 + (p.mood === "oh" ? -0.2 : 0)) + sway * 0.02 * s)
    soft(g, [[-0.26, 0.34], [-0.12, -0.5], [0.02, -0.72], [0.14, -0.4], [0.26, 0.34]], "#6b513b")
    g.restore()
  }
  soft(g, [[0, -0.94], [-0.78, -0.86], [-1.12, 0], [-0.86, 0.82], [0, 0.98], [0.86, 0.82], [1.12, 0], [0.78, -0.86]], lit(g, "#b89672", "#8b6c4f", "#5e4835"))
  for (const s of [-1, 1]) {
    ell(g, s * 0.46, 0, 0.56, 0.58, "#dcc29b")
    ell(g, s * 0.46, 0, 0.47, 0.49, "#f4e4c6")
    line(g, "rgba(150, 115, 78, 0.5)", 0.03, () => {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU
        g.moveTo(s * 0.46 + Math.cos(a) * 0.4, Math.sin(a) * 0.42)
        g.lineTo(s * 0.46 + Math.cos(a) * 0.5, Math.sin(a) * 0.52)
      }
    })
  }
  soft(g, [[0, -0.86], [-0.22, -0.52], [-0.06, 0.02], [0.06, 0.02], [0.22, -0.52]], "#6b513b")
  const st: EyeStyle = { white: "#ffc93d", pupil: "#1d140c", lid: "#a98462", brow: "#5e4835" }
  eye(g, p, -1, -0.45, 0, 0.29, st)
  eye(g, p, 1, 0.45, 0, 0.29, st)
  const open = p.mood === "laugh" ? 0.16 : p.mood === "oh" || p.mood === "happy" ? 0.1 : p.talk * 0.14
  if (open > 0.02) soft(g, [[-0.1, 0.34], [0.1, 0.34], [0, 0.62 + open]], "#5b1f2b")
  soft(g, [[-0.15, 0.24], [0, 0.12], [0.15, 0.24], [0.02, 0.62], [-0.02, 0.62]], "#e9a23b")
  // A cloak the color of the night, with the night on it.
  soft(g, [[-0.94, 0.72], [-0.3, 1.0], [-0.5, 2.4], [-1.4, 2.4], [-1.3, 1.1]], "#2f3e75")
  soft(g, [[0.94, 0.72], [0.3, 1.0], [0.5, 2.4], [1.4, 2.4], [1.3, 1.1]], "#2f3e75")
  for (const [x, y, r] of [[-0.98, 1.0, 0.05], [-0.72, 1.04, 0.03], [1.02, 0.98, 0.04], [0.76, 1.06, 0.05]] as const) ell(g, x, y, r, r, "#ffe59a")
  ell(g, 0, 0.98, 0.13, 0.13, "#f2c14b")
  ell(g, 0.04, 0.95, 0.1, 0.1, "#2f3e75")
  for (const s of [-1, 1]) for (const k of [-0.16, 0, 0.16]) ell(g, s * 0.6 + k, RAIL + 0.04, 0.075, 0.15, "#e9a23b")
}

const DRAW: Readonly<Record<AnimalId, Draw>> = { nodkin, pipwick, mumble, bristlenub, thumpkin, hazelnip, brockle, russetail, hoolow }

/** Draw an animal with its head's middle at (x, y) and radius r. */
export function drawAnimal(g: Ctx, id: AnimalId, x: number, y: number, r: number, pose: Pose): void {
  const sway = Math.sin(pose.t * 1.7)
  g.save()
  g.translate(x, y)
  g.scale(r, r)
  // A breath: from the paws up.
  g.translate(0, RAIL)
  g.scale(1 - sway * 0.006, 1 + sway * 0.012)
  if (pose.mood === "laugh") g.translate(0, -Math.abs(Math.sin(pose.t * 11)) * 0.05)
  g.translate(0, -RAIL)
  g.rotate((pose.mood === "think" ? 0.05 : 0) + pose.lookX * 0.03)
  DRAW[id](g, pose, sway)
  g.restore()
}

/** A shadow of one not met yet. */
export function drawUnmet(g: Ctx, id: AnimalId, x: number, y: number, r: number, color: string): void {
  const c = document.createElement("canvas")
  const size = Math.ceil(r * 5)
  c.width = size
  c.height = size
  const k = c.getContext("2d")
  if (!k) return
  drawAnimal(k, id, size / 2, size / 2, r, STILL)
  k.globalCompositeOperation = "source-in"
  k.fillStyle = color
  k.fillRect(0, 0, size, size)
  g.drawImage(c, x - size / 2, y - size / 2)
}
