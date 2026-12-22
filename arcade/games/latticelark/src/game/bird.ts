// The birds, drawn in code: one body with many looks. A bird stands on its
// feet at x, y; `s` is its height. Everything it does is a number in its pose,
// so any gesture can start from any other.

import { mix } from "./themes.ts"

export type BirdLook = {
  readonly body: string
  readonly belly: string
  readonly wing: string
  readonly tip: string
  readonly crest: string
  readonly crestKind: "tuft" | "none" | "shaggy" | "ears" | "plume" | "cap"
  readonly beak: string
  readonly beakLong: number
  readonly cheek: string
  readonly tail: "short" | "up" | "long" | "fan" | "stream"
  readonly marks: "specks" | "none" | "bib" | "discs" | "glow"
  readonly round: number
}

export const BIRDS: Readonly<Record<string, BirdLook>> = {
  lark: { body: "#e3a35f", belly: "#fff0d6", wing: "#b97439", tip: "#7d4a24", crest: "#b97439", crestKind: "tuft", beak: "#ffb42e", beakLong: 1, cheek: "#ff9b7d", tail: "short", marks: "specks", round: 1 },
  wren: { body: "#b86f45", belly: "#f6dcc0", wing: "#8d4c2b", tip: "#5f301b", crest: "#8d4c2b", crestKind: "none", beak: "#f3b04a", beakLong: 1.1, cheek: "#f28d6d", tail: "up", marks: "specks", round: 1.08 },
  finch: { body: "#ffd12f", belly: "#fff3b8", wing: "#3b3340", tip: "#fff7de", crest: "#e23c3c", crestKind: "cap", beak: "#ff9b52", beakLong: 0.8, cheek: "#ff9b52", tail: "short", marks: "none", round: 1 },
  kingfisher: { body: "#1f9ed1", belly: "#ff9a4a", wing: "#0e6fa8", tip: "#7be3ff", crest: "#0e6fa8", crestKind: "shaggy", beak: "#40352f", beakLong: 2.3, cheek: "#ffffff", tail: "short", marks: "bib", round: 0.96 },
  owl: { body: "#9a7a5e", belly: "#f3e2c8", wing: "#745642", tip: "#4f3a2c", crest: "#745642", crestKind: "ears", beak: "#f2b23a", beakLong: 0.7, cheek: "#e8b79a", tail: "short", marks: "discs", round: 1.14 },
  hummingbird: { body: "#17b487", belly: "#e9fff2", wing: "#5bdcc0", tip: "#0c7f6d", crest: "#17b487", crestKind: "none", beak: "#3a3440", beakLong: 2.6, cheek: "#ff4f8b", tail: "fan", marks: "bib", round: 0.88 },
  nightingale: { body: "#7a6bd6", belly: "#efe9ff", wing: "#5346ab", tip: "#2f2873", crest: "#b9acff", crestKind: "plume", beak: "#ffc65a", beakLong: 1, cheek: "#ff9ed2", tail: "long", marks: "specks", round: 1 },
  sunbird: { body: "#ff8a1f", belly: "#fff0a3", wing: "#e6463a", tip: "#ffd23f", crest: "#ffd23f", crestKind: "plume", beak: "#7a2f1d", beakLong: 1.5, cheek: "#ffe06b", tail: "stream", marks: "glow", round: 1 },
}

export type Pose = {
  /** Seconds, for breath and small sways. */
  readonly t: number
  /** 0 folded, 1 raised. */
  readonly wing?: number
  /** Beak open, 0 to 1. */
  readonly sing?: number
  /** Head turned to one side, in radians. */
  readonly tilt?: number
  /** Eyes: 0 shut, 1 open. */
  readonly eye?: number
  /** Eyes smiling. */
  readonly happy?: boolean
  /** Where it looks, each -1 to 1. */
  readonly lookX?: number
  readonly lookY?: number
  /** Lifted off its feet, as a share of its height. */
  readonly up?: number
  /** Squashed (below 0) or stretched. */
  readonly squash?: number
  readonly flip?: boolean
  readonly shadow?: boolean
}

export function drawBird(g: CanvasRenderingContext2D, look: BirdLook, x: number, y: number, s: number, p: Pose): void {
  const wing = p.wing ?? 0
  const sing = p.sing ?? 0
  const eye = p.eye ?? 1
  const up = p.up ?? 0
  const breath = Math.sin(p.t * 2.2) * 0.012
  const sq = (p.squash ?? 0) + breath
  g.save()
  g.translate(x, y - up * s)
  g.scale(p.flip ? -s : s, s)
  g.lineCap = "round"
  g.lineJoin = "round"

  if (look.marks === "glow") {
    const glow = g.createRadialGradient(0, -0.45, 0.1, 0, -0.45, 0.85)
    glow.addColorStop(0, "rgba(255,220,110,0.55)")
    glow.addColorStop(1, "rgba(255,220,110,0)")
    g.fillStyle = glow
    g.fillRect(-0.9, -1.35, 1.8, 1.8)
  }

  // Legs, which stay on the perch while the body squashes.
  g.strokeStyle = mix(look.beak, "#5a3a20", 0.35)
  g.lineWidth = 0.028
  for (const lx of [-0.06, 0.08]) {
    g.beginPath()
    g.moveTo(lx, -0.14)
    g.lineTo(lx + (up > 0.02 ? -0.03 : 0), up > 0.02 ? -0.02 : -0.02)
    if (up <= 0.02) {
      g.moveTo(lx - 0.05, -0.008)
      g.lineTo(lx, -0.02)
      g.lineTo(lx + 0.055, -0.008)
    }
    g.stroke()
  }

  g.scale(1 - sq * 0.6, 1 + sq)
  const R = 0.3 * look.round

  // Tail, behind.
  g.save()
  g.translate(-R * 0.72, -0.3)
  const sway = Math.sin(p.t * 1.7) * 0.05
  const tail = (len: number, w: number, angle: number, color: string) => {
    g.save()
    g.rotate(angle + sway)
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0.06, -w)
    g.quadraticCurveTo(-len * 0.6, -w * 1.15, -len, -w * 0.35)
    g.quadraticCurveTo(-len * 1.05, w * 0.4, -len * 0.92, w * 0.6)
    g.quadraticCurveTo(-len * 0.4, w * 1.1, 0.06, w)
    g.fill()
    g.restore()
  }
  if (look.tail === "short") {
    tail(0.3, 0.065, -0.32, look.tip)
    tail(0.27, 0.055, -0.12, look.wing)
  } else if (look.tail === "up") {
    tail(0.32, 0.06, 0.95, look.tip)
    tail(0.29, 0.05, 1.12, look.wing)
  } else if (look.tail === "long") {
    tail(0.5, 0.06, -0.36, look.tip)
    tail(0.44, 0.05, -0.2, look.wing)
  } else if (look.tail === "fan") {
    for (const [i, a] of [-0.55, -0.3, -0.05, 0.2].entries()) tail(0.27, 0.05, a, i % 2 ? look.wing : look.tip)
  } else {
    for (const [i, a] of [-0.62, -0.42, -0.2].entries()) tail(0.66 - i * 0.09, 0.045, a, [look.wing, look.body, look.tip][i] as string)
  }
  g.restore()

  // The far wing shows when it is raised.
  if (wing > 0.05) feather(g, look, -0.02, -0.5, R, wing, true)

  // Body and head in one soft shape.
  const headX = 0.09
  const headY = -0.7
  const tilt = p.tilt ?? 0
  const coat = g.createLinearGradient(-R, -0.7, R, -0.05)
  coat.addColorStop(0, mix(look.body, "#ffffff", 0.16))
  coat.addColorStop(1, mix(look.body, look.wing, 0.35))
  g.fillStyle = coat
  g.beginPath()
  g.ellipse(0, -0.37, R * 1.04, R * 0.94, -0.18, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.moveTo(-R * 0.86, -0.5)
  g.quadraticCurveTo(-R * 0.55, -0.8, headX - 0.12, headY - 0.02)
  g.lineTo(headX + 0.2, headY + 0.1)
  g.quadraticCurveTo(R * 1.05, -0.5, R, -0.36)
  g.fill()
  // Belly.
  g.fillStyle = look.belly
  g.beginPath()
  g.ellipse(R * 0.3, -0.33, R * 0.72, R * 0.74, -0.25, 0, Math.PI * 2)
  g.fill()
  if (look.marks === "specks") {
    g.fillStyle = mix(look.belly, look.wing, 0.6)
    for (const [sx, sy] of [[0.06, -0.46], [0.16, -0.43], [0.24, -0.38], [0.1, -0.38], [0.19, -0.33]] as const) {
      g.beginPath()
      g.ellipse(sx, sy, 0.012, 0.022, 0.3, 0, Math.PI * 2)
      g.fill()
    }
  }

  // The near wing.
  feather(g, look, -R * 0.42, -0.46, R, wing, false)

  // Head, which turns.
  g.save()
  g.translate(headX, headY + 0.06)
  g.rotate(tilt)
  g.translate(0, -0.06)
  const HR = 0.225 * (look.crestKind === "ears" ? 1.16 : 1)
  crest(g, look, HR, p.t, sing)
  const skull = g.createRadialGradient(-0.07, -0.1, 0.03, 0, 0, HR * 1.25)
  skull.addColorStop(0, mix(look.body, "#ffffff", 0.28))
  skull.addColorStop(1, look.body)
  g.fillStyle = skull
  g.beginPath()
  g.arc(0, 0, HR, 0, Math.PI * 2)
  g.fill()
  if (look.crestKind === "cap") {
    g.fillStyle = look.crest
    g.beginPath()
    g.arc(0, 0, HR * 1.01, Math.PI * 1.1, Math.PI * 1.98)
    g.quadraticCurveTo(0.02, -0.08, -HR * 0.94, -HR * 0.3)
    g.fill()
  }
  // Face.
  if (look.marks === "discs") {
    g.fillStyle = look.belly
    for (const ex of [-0.075, 0.115]) {
      g.beginPath()
      g.arc(ex, 0, 0.115, 0, Math.PI * 2)
      g.fill()
    }
  } else {
    g.fillStyle = look.belly
    g.beginPath()
    g.ellipse(0.075, 0.085, 0.13, 0.1, -0.15, 0, Math.PI * 2)
    g.fill()
  }
  if (look.marks === "bib") {
    g.fillStyle = look.cheek
    g.beginPath()
    g.ellipse(0.06, 0.19, 0.11, 0.055, -0.1, 0, Math.PI * 2)
    g.fill()
  }
  const lx = (p.lookX ?? 0) * 0.016
  const ly = (p.lookY ?? 0) * 0.016
  const eyes: readonly (readonly [number, number])[] = look.marks === "discs" ? [[-0.075, 0.066], [0.115, 0.066]] : [[-0.035, 0.052], [0.142, 0.045]]
  for (const [ex, r] of eyes) {
    g.save()
    g.translate(ex, -0.012)
    if (p.happy) {
      g.strokeStyle = "#2a1c22"
      g.lineWidth = 0.026
      g.beginPath()
      g.arc(0, 0.018, r * 0.78, Math.PI * 1.12, Math.PI * 1.88)
      g.stroke()
    } else if (eye < 0.15) {
      g.strokeStyle = "#2a1c22"
      g.lineWidth = 0.022
      g.beginPath()
      g.arc(0, -0.012, r * 0.78, Math.PI * 0.14, Math.PI * 0.86)
      g.stroke()
    } else {
      g.scale(1, Math.max(0.15, eye))
      g.fillStyle = look.marks === "discs" ? "#ffcf4a" : "#ffffff"
      g.beginPath()
      g.arc(0, 0, r, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#2a1c22"
      g.beginPath()
      g.arc(lx, ly, r * 0.74, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(lx - r * 0.24, ly - r * 0.3, r * 0.27, 0, Math.PI * 2)
      g.arc(lx + r * 0.25, ly + r * 0.25, r * 0.12, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  }
  // Cheeks.
  if (look.marks !== "bib") {
    g.globalAlpha = 0.55
    g.fillStyle = look.cheek
    g.beginPath()
    g.ellipse(-0.098, 0.07, 0.042, 0.028, 0, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 1
  }
  // Beak: two halves that open to sing.
  const bl = 0.115 * look.beakLong
  const bh = look.beakLong > 1.8 ? 0.032 : 0.05
  g.save()
  g.translate(0.075 + (look.beakLong > 1.8 ? 0.06 : 0), 0.055)
  g.fillStyle = mix(look.beak, "#6b2a10", 0.35)
  g.save()
  g.rotate(0.12 + sing * 0.5)
  g.beginPath()
  g.moveTo(-0.025, -0.012)
  g.quadraticCurveTo(bl * 0.6, 0, bl * 0.9, 0.012)
  g.quadraticCurveTo(bl * 0.4, bh, -0.02, bh * 0.75)
  g.fill()
  g.restore()
  g.save()
  g.rotate(-sing * 0.28)
  g.fillStyle = look.beak
  g.beginPath()
  g.moveTo(-0.045, -0.012)
  g.quadraticCurveTo(bl * 0.35, -bh * 1.35, bl, 0.012)
  g.quadraticCurveTo(bl * 0.4, bh * 0.45, -0.035, 0.026)
  g.closePath()
  g.fill()
  g.restore()
  g.restore()
  g.restore()
  g.restore()
}

function feather(g: CanvasRenderingContext2D, look: BirdLook, x: number, y: number, R: number, raise: number, far: boolean): void {
  g.save()
  g.translate(x, y)
  g.rotate(0.5 + raise * 1.9)
  const w = R * 1.25
  const l = R * (1.45 + raise * 0.35)
  g.fillStyle = far ? mix(look.wing, "#000000", 0.18) : look.tip
  g.beginPath()
  g.moveTo(0, -w * 0.18)
  g.bezierCurveTo(-l * 0.4, -w * 0.62, -l * 1.02, -w * 0.32, -l * 1.08, w * 0.12)
  g.bezierCurveTo(-l * 0.8, w * 0.16, -l * 0.86, w * 0.34, -l * 0.66, w * 0.34)
  g.bezierCurveTo(-l * 0.5, w * 0.36, -l * 0.5, w * 0.5, -l * 0.3, w * 0.46)
  g.bezierCurveTo(-l * 0.02, w * 0.42, l * 0.12, w * 0.12, 0, -w * 0.18)
  g.fill()
  if (!far) {
    g.fillStyle = look.wing
    g.beginPath()
    g.moveTo(0.01, -w * 0.18)
    g.bezierCurveTo(-l * 0.35, -w * 0.58, -l * 0.8, -w * 0.32, -l * 0.86, w * 0.02)
    g.bezierCurveTo(-l * 0.62, w * 0.06, -l * 0.66, w * 0.22, -l * 0.48, w * 0.22)
    g.bezierCurveTo(-l * 0.32, w * 0.24, -l * 0.3, w * 0.36, -l * 0.14, w * 0.32)
    g.bezierCurveTo(l * 0.06, w * 0.26, l * 0.1, w * 0.02, 0.01, -w * 0.18)
    g.fill()
    g.strokeStyle = mix(look.wing, "#ffffff", 0.28)
    g.lineWidth = 0.012
    g.beginPath()
    g.moveTo(-l * 0.12, -w * 0.16)
    g.quadraticCurveTo(-l * 0.5, -w * 0.3, -l * 0.7, -w * 0.04)
    g.stroke()
  }
  g.restore()
}

function crest(g: CanvasRenderingContext2D, look: BirdLook, r: number, t: number, sing: number): void {
  if (look.crestKind === "none" || look.crestKind === "cap") return
  const lift = 0.1 + sing * 0.25 + Math.sin(t * 1.3) * 0.03
  g.fillStyle = look.crest
  const plume = (x: number, len: number, a: number, w: number, color = look.crest) => {
    g.save()
    g.translate(x, -r * 0.82)
    g.rotate(a - lift)
    g.fillStyle = color
    g.beginPath()
    g.moveTo(-w, 0.04)
    g.quadraticCurveTo(-w * 1.5, -len * 0.6, w * 0.2, -len)
    g.quadraticCurveTo(w * 1.4, -len * 0.5, w, 0.04)
    g.fill()
    g.restore()
  }
  if (look.crestKind === "tuft") {
    plume(-0.08, 0.13, -0.75, 0.035)
    plume(-0.035, 0.17, -0.45, 0.038)
    plume(0.02, 0.15, -0.12, 0.034)
  } else if (look.crestKind === "shaggy") {
    for (let i = 0; i < 5; i++) plume(-0.14 + i * 0.05, 0.13 + (i % 2) * 0.03, -1 + i * 0.22, 0.03)
  } else if (look.crestKind === "ears") {
    plume(-0.15, 0.16, -0.28, 0.05)
    plume(0.17, 0.16, 0.62, 0.05)
  } else {
    plume(-0.08, 0.24, -1.05, 0.03)
    plume(-0.04, 0.3, -0.7, 0.032, mix(look.crest, look.wing, 0.35))
    plume(0.01, 0.24, -0.34, 0.03)
  }
}
