// What is drawn: six jellies, each its own shape and its own manner; kites;
// sleepers; mist; ten skies; and what the wind has brought. Shapes tell
// everything apart; color only helps.

import { ALONG, UPDOWN, WHIRL } from "../core/board.ts"
import type { Find } from "../core/finds.ts"
import type { KiteId } from "../wardrobe.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2
export const INK = "#2b2350"

const dot = (g: G, x: number, y: number, r: number, color: string) => {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fillStyle = color
  g.fill()
}
const oval = (g: G, x: number, y: number, rx: number, ry: number, color: string, turn = 0) => {
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, TAU)
  g.fillStyle = color
  g.fill()
}
const path = (g: G, ...pts: readonly (readonly [number, number])[]) => {
  g.beginPath()
  pts.forEach(([x, y], i) => {
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  })
}
const both = (g: G, fill: string, width: number, edge = INK) => {
  g.fillStyle = fill
  g.fill()
  g.strokeStyle = edge
  g.lineWidth = width
  g.lineJoin = g.lineCap = "round"
  g.stroke()
}
const stroke = (g: G, color: string, width: number) => {
  g.strokeStyle = color
  g.lineWidth = width
  g.lineJoin = g.lineCap = "round"
  g.stroke()
}

// ─── Jellies ─────────────────────────────────────────────────────────────────

/** In the order of the levels' casts. Lightness differs as well as hue. */
export const JELLIES = [
  { name: "Bib", body: "#4aa8f0", lit: "#a9dcff" },
  { name: "Tuft", body: "#58c04f", lit: "#c2f0a0" },
  { name: "Sol", body: "#ffd23f", lit: "#fff3b4" },
  { name: "Mizzle", body: "#8a5be0", lit: "#cdb2ff" },
  { name: "Lumb", body: "#f0603c", lit: "#ffb798" },
  { name: "Flit", body: "#ff9fcb", lit: "#ffe1ef" },
  { name: "Pip", body: "#1f9d98", lit: "#b6f2e6" },
] as const

export type Mood = {
  /** Seconds, for its manner; hold it still for reduced motion. */
  readonly t: number
  /** Where it looks, -1 to 1 each way. */
  readonly gx: number
  readonly gy: number
  readonly glad: boolean
}
export const CALM: Mood = { t: 0, gx: 0, gy: 0, glad: false }

function face(g: G, r: number, y: number, apart: number, eye: number, m: Mood, shut: boolean): void {
  for (const s of [-1, 1]) {
    const x = s * apart * r
    if (shut || m.glad) {
      g.beginPath()
      if (m.glad) g.arc(x, y * r + eye * r * 0.4, eye * r, Math.PI * 1.1, Math.PI * 1.9)
      else g.arc(x, y * r - eye * r * 0.3, eye * r, Math.PI * 0.15, Math.PI * 0.85)
      stroke(g, INK, r * 0.09)
    } else {
      oval(g, x, y * r, eye * r, eye * r * 1.15, "#ffffff")
      dot(g, x + m.gx * eye * r * 0.36, y * r + m.gy * eye * r * 0.36, eye * r * 0.62, INK)
      dot(g, x + m.gx * eye * r * 0.36 - eye * r * 0.2, y * r + m.gy * eye * r * 0.36 - eye * r * 0.24, eye * r * 0.2, "#ffffff")
    }
  }
}
const smile = (g: G, r: number, y: number, w: number, open: boolean) => {
  g.beginPath()
  g.arc(0, y * r, w * r, 0.15, Math.PI - 0.15)
  if (open) {
    g.closePath()
    g.fillStyle = INK
    g.fill()
  } else stroke(g, INK, r * 0.08)
}

/** A jelly about 0, 0, as big as `r`. Each blinks and moves in its own time. */
export function drawJelly(g: G, kind: number, r: number, power: number, m: Mood): void {
  const { body, lit } = JELLIES[kind] as (typeof JELLIES)[number]
  const w = r * 0.085
  const shut = (m.t * 0.31 + kind * 0.37) % 1 > 0.965
  g.save()
  switch (kind) {
    case 0: {
      // Bib: a bell with four ribbons that trail and curl. It bobs.
      g.translate(0, Math.sin(m.t * 2.1) * r * 0.035 - r * 0.06)
      for (const [i, x] of [-0.54, -0.18, 0.18, 0.54].entries()) {
        const sway = Math.sin(m.t * 3 + i * 1.3) * r * 0.12
        g.beginPath()
        g.moveTo(x * r, r * 0.3)
        g.quadraticCurveTo(x * r + sway, r * 0.66, x * r - sway * 0.6, r * (i % 2 === 0 ? 0.92 : 1.04))
        stroke(g, INK, r * 0.25)
        stroke(g, body, r * 0.13)
      }
      g.beginPath()
      g.arc(0, 0, r * 0.88, Math.PI, 0)
      g.quadraticCurveTo(r * 0.92, r * 0.46, r * 0.6, r * 0.36)
      g.quadraticCurveTo(r * 0.3, r * 0.56, 0, r * 0.38)
      g.quadraticCurveTo(-r * 0.3, r * 0.56, -r * 0.6, r * 0.36)
      g.quadraticCurveTo(-r * 0.92, r * 0.46, -r * 0.88, 0)
      both(g, body, w)
      oval(g, -r * 0.36, -r * 0.52, r * 0.26, r * 0.13, lit, -0.6)
      face(g, r, -0.08, 0.3, 0.17, m, shut)
      smile(g, r, 0.12, 0.13, m.glad)
      break
    }
    case 1: {
      // Tuft: a cone that leans to listen, with two leaves on top.
      g.rotate(Math.sin(m.t * 1.4) * 0.06)
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(0, -r * 0.7)
        g.quadraticCurveTo(s * r * 0.16, -r * 1.12, s * r * 0.52, -r * 1.0)
        g.quadraticCurveTo(s * r * 0.4, -r * 0.7, 0, -r * 0.7)
        both(g, lit, w * 0.8)
      }
      g.beginPath()
      g.moveTo(0, -r * 0.82)
      g.quadraticCurveTo(r * 0.3, -r * 0.7, r * 0.86, r * 0.56)
      g.quadraticCurveTo(r * 0.94, r * 0.88, r * 0.6, r * 0.88)
      g.lineTo(-r * 0.6, r * 0.88)
      g.quadraticCurveTo(-r * 0.94, r * 0.88, -r * 0.86, r * 0.56)
      g.quadraticCurveTo(-r * 0.3, -r * 0.7, 0, -r * 0.82)
      both(g, body, w)
      oval(g, -r * 0.3, r * 0.02, r * 0.1, r * 0.28, lit, 0.44)
      face(g, r, 0.26, 0.24, 0.17, m, shut)
      smile(g, r, 0.5, 0.1, true)
      break
    }
    case 2: {
      // Sol: eight round points that turn a little, back and forth.
      g.save()
      g.rotate(Math.sin(m.t * 0.9) * 0.24)
      g.beginPath()
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8
        const b = a + TAU / 16
        const c = a + TAU / 8
        if (i === 0) g.moveTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66)
        g.quadraticCurveTo(Math.cos(b) * r * 1.34, Math.sin(b) * r * 1.34, Math.cos(c) * r * 0.66, Math.sin(c) * r * 0.66)
      }
      g.closePath()
      both(g, body, w)
      g.restore()
      dot(g, 0, 0, r * 0.56, lit)
      face(g, r, -0.08, 0.23, 0.15, m, shut)
      smile(g, r, 0.12, 0.2, m.glad)
      break
    }
    case 3: {
      // Mizzle: a drop with a curl for a tip, always about to fall. It stretches.
      const long = 1 + Math.sin(m.t * 1.7) * 0.045
      g.scale(1 / long, long)
      g.beginPath()
      g.moveTo(r * 0.24, -r * 0.98)
      g.quadraticCurveTo(r * 0.06, -r * 0.6, r * 0.5, -r * 0.16)
      g.quadraticCurveTo(r * 0.98, r * 0.46, r * 0.5, r * 0.82)
      g.quadraticCurveTo(0, r * 1.06, -r * 0.5, r * 0.82)
      g.quadraticCurveTo(-r * 0.98, r * 0.46, -r * 0.5, -r * 0.16)
      g.quadraticCurveTo(-r * 0.22, -r * 0.56, r * 0.24, -r * 0.98)
      both(g, body, w)
      oval(g, -r * 0.42, r * 0.34, r * 0.11, r * 0.25, lit, 0.3)
      // One big eye.
      if (shut || m.glad) {
        g.beginPath()
        g.arc(0, r * 0.24, r * 0.24, m.glad ? Math.PI * 1.1 : 0.4, m.glad ? Math.PI * 1.9 : Math.PI - 0.4)
        stroke(g, INK, r * 0.1)
      } else {
        dot(g, 0, r * 0.2, r * 0.31, "#ffffff")
        dot(g, m.gx * r * 0.11, r * 0.2 + m.gy * r * 0.11, r * 0.18, INK)
        dot(g, m.gx * r * 0.11 - r * 0.07, r * 0.13 + m.gy * r * 0.11, r * 0.06, "#ffffff")
      }
      smile(g, r, 0.58, 0.1, false)
      break
    }
    case 4: {
      // Lumb: a loaf with short feet and half-shut eyes. It breathes.
      const b = 1 + Math.sin(m.t * 1.1) * 0.03
      for (const s of [-1, 1]) {
        g.beginPath()
        g.roundRect(s * r * 0.42 - r * 0.2, r * 0.6, r * 0.4, r * 0.34, r * 0.14)
        both(g, body, w)
      }
      g.beginPath()
      g.roundRect(-r * 0.86, r * 0.78 - r * 1.5 * b, r * 1.72, r * 1.5 * b, r * 0.3)
      both(g, body, w)
      g.beginPath()
      g.roundRect(-r * 0.68, r * 0.92 - r * 1.5 * b, r * 0.74, r * 0.17, r * 0.08)
      g.fillStyle = lit
      g.fill()
      face(g, r, -0.1, 0.38, 0.18, m, shut)
      if (!m.glad && !shut) for (const s of [-1, 1]) {
        g.beginPath()
        g.rect(s * r * 0.38 - r * 0.21, -r * 0.34, r * 0.42, r * 0.2)
        g.fillStyle = body
        g.fill()
        path(g, [s * r * 0.38 - r * 0.2, -r * 0.13], [s * r * 0.38 + r * 0.2, -r * 0.13])
        stroke(g, INK, r * 0.08)
      }
      path(g, [-r * 0.34, r * 0.34], [r * 0.34, r * 0.34])
      if (m.glad) smile(g, r, 0.26, 0.3, true)
      else stroke(g, INK, r * 0.09)
      break
    }
    case 5: {
      // Flit: four wings about a small round body. It flutters.
      const beat = 0.9 + Math.abs(Math.sin(m.t * 4.2)) * 0.12
      for (const s of [-1, 1]) {
        g.save()
        g.scale(s * beat, 1)
        g.beginPath()
        g.ellipse(r * 0.56, -r * 0.36, r * 0.46, r * 0.5, -0.5, 0, TAU)
        both(g, body, w)
        g.beginPath()
        g.ellipse(r * 0.48, r * 0.44, r * 0.36, r * 0.4, 0.5, 0, TAU)
        both(g, body, w)
        oval(g, r * 0.62, -r * 0.42, r * 0.19, r * 0.22, lit, -0.5)
        g.restore()
      }
      g.beginPath()
      g.ellipse(0, r * 0.06, r * 0.32, r * 0.62, 0, 0, TAU)
      both(g, lit, w)
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * r * 0.08, -r * 0.5)
        g.quadraticCurveTo(s * r * 0.12, -r * 0.84, s * r * 0.3, -r * 0.92)
        stroke(g, INK, r * 0.07)
      }
      face(g, r, -0.16, 0.13, 0.11, m, shut)
      smile(g, r, 0.06, 0.09, m.glad)
      break
    }
    default: {
      // Pip: a heart that stands on its point, with freckles. It beats, twice and a rest.
      const beat = 1 + (Math.max(0, Math.sin(m.t * 5)) ** 8 + Math.max(0, Math.sin(m.t * 5 - 1.1)) ** 8 * 0.6) * (Math.sin(m.t * 2.5) > 0 ? 0.07 : 0)
      g.scale(beat, beat)
      g.beginPath()
      g.moveTo(0, r * 1.0)
      g.quadraticCurveTo(-r * 0.3, r * 0.72, -r * 0.8, r * 0.18)
      g.quadraticCurveTo(-r * 1.18, -r * 0.36, -r * 0.78, -r * 0.74)
      g.quadraticCurveTo(-r * 0.3, -r * 1.06, 0, -r * 0.5)
      g.quadraticCurveTo(r * 0.3, -r * 1.06, r * 0.78, -r * 0.74)
      g.quadraticCurveTo(r * 1.18, -r * 0.36, r * 0.8, r * 0.18)
      g.quadraticCurveTo(r * 0.3, r * 0.72, 0, r * 1.0)
      both(g, body, w)
      oval(g, -r * 0.54, -r * 0.58, r * 0.2, r * 0.11, lit, -0.5)
      for (const [x, y] of [[-0.58, 0.12], [0.58, 0.12], [-0.42, 0.3], [0.42, 0.3]] as const) dot(g, x * r, y * r, r * 0.06, lit)
      face(g, r, -0.14, 0.28, 0.18, m, shut)
      smile(g, r, 0.2, 0.17, true)
    }
  }
  g.restore()
  if (power > 0) drawPower(g, power, r, m.t)
}

/** A power is a white shape round the jelly: a comb along the row, one up and down, or a curl. */
export function drawPower(g: G, power: number, r: number, t: number): void {
  g.save()
  if (power === WHIRL) {
    g.rotate(t * 1.6)
    for (let i = 0; i < 3; i++) {
      g.rotate(TAU / 3)
      g.beginPath()
      g.arc(0, 0, r * 1.02, 0, 1.45)
      stroke(g, INK, r * 0.24)
      stroke(g, "#ffffff", r * 0.13)
      dot(g, r * 1.02, 0, r * 0.15, INK)
      dot(g, r * 1.02, 0, r * 0.1, "#ffffff")
    }
  } else {
    if (power === UPDOWN) g.rotate(Math.PI / 2)
    const out = Math.sin(t * 4) * r * 0.05
    for (const s of [-1, 1]) {
      path(g, [s * (r * 0.78 + out), -r * 0.34], [s * (r * 1.1 + out), 0], [s * (r * 0.78 + out), r * 0.34])
      stroke(g, INK, r * 0.28)
      stroke(g, "#ffffff", r * 0.15)
    }
  }
  g.restore()
}
export const isLine = (power: number): boolean => power === ALONG || power === UPDOWN

/** Curled up in a leaf, asleep; under a blanket too when it sleeps deep. */
export function drawSleeper(g: G, r: number, layers: number, t: number, awake = false): void {
  const breath = 1 + Math.sin(t * 1.5) * 0.04
  g.save()
  if (awake) {
    // Up, with its arms out.
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(s * r * 0.4, 0)
      g.quadraticCurveTo(s * r * 0.9, -r * 0.1, s * r * 0.8, -r * 0.7)
      stroke(g, INK, r * 0.28)
      stroke(g, "#fff4dc", r * 0.15)
    }
  } else {
    g.beginPath()
    g.moveTo(-r * 1.0, -r * 0.2)
    g.quadraticCurveTo(-r * 0.7, r * 1.0, r * 0.1, r * 0.92)
    g.quadraticCurveTo(r * 0.9, r * 0.8, r * 1.0, -r * 0.34)
    g.quadraticCurveTo(0, r * 0.36, -r * 1.0, -r * 0.2)
    both(g, "#2f8f63", r * 0.085)
  }
  g.beginPath()
  g.ellipse(0, awake ? 0 : r * 0.02, r * 0.66, r * 0.58 * breath, 0, 0, TAU)
  both(g, "#fff4dc", r * 0.085)
  for (const s of [-1, 1]) {
    g.beginPath()
    g.ellipse(s * r * 0.44, -r * 0.5, r * 0.17, r * 0.26, s * 0.5, 0, TAU)
    both(g, "#fff4dc", r * 0.08)
  }
  face(g, r, -0.06, 0.25, 0.13, { ...CALM, glad: awake }, true)
  oval(g, 0, r * 0.12, r * 0.08, r * 0.06, "#e8896b")
  if (!awake) {
    g.beginPath()
    g.moveTo(-r * 0.86, r * 0.1)
    g.quadraticCurveTo(0, r * (layers > 1 ? 0.02 : 0.62), r * 0.9, r * 0.02)
    g.quadraticCurveTo(r * 0.8, r * 0.84, r * 0.1, r * 0.92)
    g.quadraticCurveTo(-r * 0.62, r * 0.96, -r * 0.86, r * 0.1)
    both(g, layers > 1 ? "#e4577f" : "#46b27d", r * 0.085)
    if (layers > 1) for (const [x, y] of [[-0.42, 0.42], [0.02, 0.6], [0.46, 0.4]] as const) dot(g, x * r, y * r, r * 0.09, "#ffffff")
    // Zs that rise.
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.34 + i * 0.5) % 1
      const s = r * (0.13 + k * 0.1)
      const [x, y] = [r * (0.5 + k * 0.3), -r * (0.5 + k * 0.5)]
      g.save()
      g.globalAlpha *= Math.sin(k * Math.PI)
      path(g, [x - s, y - s], [x + s, y - s], [x - s, y + s], [x + s, y + s])
      stroke(g, INK, r * 0.16)
      stroke(g, "#ffffff", r * 0.08)
      g.restore()
    }
  }
  g.restore()
}

/** A bell, with the jelly it rings for on it. */
export function drawBell(g: G, kind: number, r: number, t: number): void {
  g.save()
  g.translate(0, -r * 1.02)
  g.rotate(Math.sin(t * 2) * 0.06)
  dot(g, 0, r * 1.86, r * 0.2, INK)
  dot(g, 0, 0, r * 0.18, INK)
  g.beginPath()
  g.moveTo(0, 0)
  g.quadraticCurveTo(r * 0.82, r * 0.02, r * 0.84, r * 1.0)
  g.lineTo(r * 1.06, r * 1.76)
  g.lineTo(-r * 1.06, r * 1.76)
  g.lineTo(-r * 0.84, r * 1.0)
  g.quadraticCurveTo(-r * 0.82, r * 0.02, 0, 0)
  both(g, "#fff1c2", r * 0.1)
  g.translate(0, r * 1.02)
  drawJelly(g, kind, r * 0.62, 0, CALM)
  g.restore()
}
/** A seed clock: a round white head, that only the wind can take. `gone` 0 to 1: its seeds fly off. */
export function drawClock(g: G, r: number, t: number, gone = 0, way = 1): void {
  g.save()
  g.beginPath()
  g.moveTo(0, r * 0.98)
  g.quadraticCurveTo(r * 0.1, r * 0.5, 0, -r * 0.1)
  stroke(g, INK, r * 0.2)
  stroke(g, "#4fa045", r * 0.1)
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12 + Math.sin(t) * 0.05
    const off = gone * r * (2 + (i % 4))
    const [x, y] = [Math.cos(a) * r * 0.72 + off * way, -r * 0.14 + Math.sin(a) * r * 0.72 - off * 0.2]
    if (gone === 0) {
      path(g, [0, -r * 0.14], [x, y])
      stroke(g, INK, r * 0.05)
    }
    dot(g, x, y, r * 0.2, INK)
    dot(g, x, y, r * 0.13, "#ffffff")
  }
  dot(g, 0, -r * 0.14, r * 0.17, "#8a5a3b")
  g.restore()
}

/** A kite about 0, 0. Each is another thing in the air, not another color. */
export function drawKite(g: G, id: KiteId, r: number, t: number): void {
  const w = r * 0.085
  g.save()
  g.rotate(Math.sin(t * 1.8) * 0.07)
  const tail = (x: number, y: number, n = 3) => {
    g.beginPath()
    g.moveTo(x, y)
    for (let i = 1; i <= n; i++) g.quadraticCurveTo(x + (i % 2 === 0 ? -1 : 1) * r * 0.2 + Math.sin(t * 4 + i) * r * 0.05, y + (i - 0.5) * r * 0.16, x, y + i * r * 0.16)
    stroke(g, INK, r * 0.07)
  }
  switch (id) {
    case "diamond":
      tail(0, r * 0.62)
      path(g, [0, -r], [r * 0.72, -r * 0.16], [0, r * 0.7], [-r * 0.72, -r * 0.16])
      g.closePath()
      both(g, "#ffffff", w)
      path(g, [0, -r], [r * 0.72, -r * 0.16], [0, -r * 0.16])
      g.closePath()
      both(g, "#ef4f5f", w * 0.7)
      path(g, [0, r * 0.7], [-r * 0.72, -r * 0.16], [0, -r * 0.16])
      g.closePath()
      both(g, "#ef4f5f", w * 0.7)
      break
    case "fish":
      path(g, [r * 0.4, 0], [r * 1.0, -r * 0.5], [r * 0.86, 0], [r * 1.0, r * 0.5])
      g.closePath()
      both(g, "#ffb02e", w)
      g.beginPath()
      g.ellipse(-r * 0.16, 0, r * 0.8, r * 0.56, 0, 0, TAU)
      both(g, "#ffffff", w)
      for (const x of [-0.1, 0.22]) {
        g.beginPath()
        g.arc(x * r, 0, r * 0.4, -1, 1)
        stroke(g, "#ffb02e", r * 0.13)
      }
      dot(g, -r * 0.56, -r * 0.1, r * 0.12, INK)
      break
    case "moth":
      for (const s of [-1, 1]) {
        path(g, [0, -r * 0.3], [s * r * 0.98, -r * 0.8], [s * r * 0.8, r * 0.1], [s * r * 0.36, r * 0.2], [s * r * 0.5, r * 0.84], [0, r * 0.4])
        g.closePath()
        both(g, "#ffffff", w)
        dot(g, s * r * 0.6, -r * 0.36, r * 0.16, "#7a57d1")
      }
      oval(g, 0, 0, r * 0.13, r * 0.56, INK)
      break
    case "star":
      tail(0, r * 0.7, 2)
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2
        const l = i % 2 === 0 ? r : r * 0.45
        g.lineTo(Math.cos(a) * l, Math.sin(a) * l)
      }
      g.closePath()
      both(g, "#ffffff", w)
      dot(g, 0, 0, r * 0.28, "#23a6a0")
      break
    case "box":
      for (const y of [-0.62, 0.2]) {
        path(g, [-r * 0.66, y * r], [0, (y + 0.22) * r], [r * 0.66, y * r], [r * 0.66, (y + 0.42) * r], [0, (y + 0.64) * r], [-r * 0.66, (y + 0.42) * r])
        g.closePath()
        both(g, "#ffffff", w)
        path(g, [0, (y + 0.22) * r], [r * 0.66, y * r], [r * 0.66, (y + 0.42) * r], [0, (y + 0.64) * r])
        g.closePath()
        both(g, "#ef7a2f", w * 0.8)
      }
      for (const x of [-0.66, 0, 0.66]) {
        path(g, [x * r, x === 0 ? r * 0.02 : -r * 0.2], [x * r, x === 0 ? r * 0.42 : r * 0.2])
        stroke(g, INK, w)
      }
      break
    case "swallow":
      path(g, [0, -r * 0.98], [r * 0.2, -r * 0.62], [r * 0.66, -r * 0.5], [r * 1.04, r * 0.2], [r * 0.5, -r * 0.06], [r * 0.2, r * 0.06], [r * 0.4, r * 1.02], [0, r * 0.44], [-r * 0.4, r * 1.02], [-r * 0.2, r * 0.06], [-r * 0.5, -r * 0.06], [-r * 1.04, r * 0.2], [-r * 0.66, -r * 0.5], [-r * 0.2, -r * 0.62])
      g.closePath()
      both(g, "#3a63c9", w)
      oval(g, 0, -r * 0.1, r * 0.12, r * 0.34, "#ffffff")
      for (const s of [-1, 1]) dot(g, s * r * 0.08, -r * 0.7, r * 0.045, "#ffffff")
      break
    case "snake":
      for (let i = 5; i >= 0; i--) {
        const y = (-0.7 + i * 0.3) * r
        const x = Math.sin(t * 3 + i * 1.1) * r * 0.24
        g.beginPath()
        g.arc(x, y, r * (0.36 - i * 0.035), 0, TAU)
        both(g, i % 2 === 0 ? "#ffffff" : "#35a854", w * 0.8)
        if (i === 0) for (const s of [-1, 1]) dot(g, x + s * r * 0.14, y - r * 0.04, r * 0.07, INK)
      }
      break
    default:
      path(g, [r * 0.5, r * 0.04], [r * 1.02, -r * 0.56], [r * 0.98, r * 0.12])
      g.closePath()
      both(g, "#5b87d6", w)
      g.beginPath()
      g.moveTo(-r * 0.98, r * 0.1)
      g.quadraticCurveTo(-r * 0.9, -r * 0.72, -r * 0.1, -r * 0.62)
      g.quadraticCurveTo(r * 0.5, -r * 0.5, r * 0.8, r * 0.06)
      g.quadraticCurveTo(r * 0.2, r * 0.74, -r * 0.5, r * 0.6)
      g.quadraticCurveTo(-r * 0.94, r * 0.5, -r * 0.98, r * 0.1)
      both(g, "#5b87d6", w)
      g.beginPath()
      g.ellipse(-r * 0.36, r * 0.34, r * 0.46, r * 0.2, 0.1, 0, TAU)
      g.fillStyle = "#ffffff"
      g.fill()
      dot(g, -r * 0.56, -r * 0.12, r * 0.09, INK)
  }
  g.restore()
}

/** Mist in a cell: a heap of wool behind the jelly, with a rim; heaped twice when it is thick. `show` 1 to 0 as it lifts. */
export function drawMist(g: G, s: number, layers: number, show: number, t: number, seed: number, dusk = false): void {
  g.save()
  g.globalAlpha *= Math.min(1, show * 1.4)
  const grow = 1 + (1 - show) * 0.6
  g.scale(grow, grow)
  const puffs = [[-0.3, -0.26, 0.24], [0.02, -0.32, 0.25], [0.31, -0.22, 0.23], [-0.34, 0.06, 0.22], [0.34, 0.1, 0.22], [-0.22, 0.32, 0.23], [0.1, 0.34, 0.24], [0.33, 0.32, 0.19]] as const
  for (const [color, more] of [[dusk ? "#4a3278" : "#7d8fc4", 0.055], [dusk ? "#c4aeea" : layers > 1 ? "#c3cdf0" : "#ffffff", 0]] as const) {
    g.fillStyle = color
    g.beginPath()
    for (const [i, [x, y, r]] of puffs.entries()) {
      const d = Math.sin(t * 0.8 + i * 1.7 + seed) * 0.012
      g.moveTo((x + d + r + more) * s, y * s)
      g.arc((x + d) * s, y * s, (r + more) * s, 0, TAU)
    }
    g.rect(-0.36 * s, -0.3 * s, 0.72 * s, 0.62 * s)
    g.fill()
  }
  // Dusk has small stars in it.
  if (dusk) for (const [x, y] of [[-0.36, -0.34], [0.37, -0.3], [0.35, 0.36]] as const) {
    path(g, [x * s, (y - 0.08) * s], [(x + 0.025) * s, (y - 0.025) * s], [(x + 0.08) * s, y * s], [(x + 0.025) * s, (y + 0.025) * s], [x * s, (y + 0.08) * s], [(x - 0.025) * s, (y + 0.025) * s], [(x - 0.08) * s, y * s], [(x - 0.025) * s, (y - 0.025) * s])
    g.closePath()
    g.fillStyle = "#4a3278"
    g.fill()
  }
  if (layers > 1) for (const [x, y] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.38], [0.36, 0.38]] as const) {
    // Thick: a curl in each corner, so it is told from thin with no color.
    g.beginPath()
    g.arc(x * s, y * s, s * 0.085, 0.4, 5.2)
    stroke(g, "#5a6ba8", s * 0.035)
  }
  g.restore()
}

// ─── The skies ───────────────────────────────────────────────────────────────

export type Sky = { readonly top: string; readonly low: string; readonly far: string; readonly near: string; readonly plot: string; readonly plot2: string; readonly rim: string; readonly hedge: string; /** Its clouds, where they are not white. */ readonly cloud?: string }
export const SKIES: readonly Sky[] = [
  { top: "#5cb8ee", low: "#d9f3ff", far: "#9fd8a4", near: "#62b56c", plot: "#e2f3c4", plot2: "#d2eab0", rim: "#4b8f4e", hedge: "#3f8a4b" },
  { top: "#3fa0dc", low: "#ffeec2", far: "#b7cf6d", near: "#7da63f", plot: "#f5efc6", plot2: "#ece2ae", rim: "#7a7a35", hedge: "#6d8f34" },
  { top: "#8f9be8", low: "#ffe0e6", far: "#a9b9d8", near: "#7388b8", plot: "#eeeafa", plot2: "#dfd9f2", rim: "#5d5f96", hedge: "#5e79a3" },
  { top: "#58b7b0", low: "#fff0b8", far: "#d8b95e", near: "#a97f35", plot: "#fbeccb", plot2: "#f3deb0", rim: "#8a5f2a", hedge: "#5d8a3a" },
  { top: "#86b2de", low: "#cfe2f2", far: "#a9c8a6", near: "#7fae86", plot: "#d5e6ef", plot2: "#c5dae6", rim: "#557f9b", hedge: "#6f9fb8" },
  { top: "#e58fa6", low: "#ffe7c9", far: "#cf8f9c", near: "#a3607a", plot: "#fde4dc", plot2: "#f6d2ca", rim: "#8a4560", hedge: "#7e6a45" },
  { top: "#3f7fc0", low: "#bfe6f5", far: "#8d9fb8", near: "#b5533f", plot: "#e8ecef", plot2: "#d9dfe4", rim: "#7d3a2e", hedge: "#8f4a3a" },
  { top: "#3b2f7a", low: "#f59a6b", far: "#6b4a8a", near: "#46306b", plot: "#e8d3e6", plot2: "#dabfda", rim: "#3a2560", hedge: "#5b3f7e" },
  { top: "#2f8f9c", low: "#d8f5e6", far: "#6fb7b8", near: "#2d7c88", plot: "#dcf2ec", plot2: "#c8e7e0", rim: "#1f5f6b", hedge: "#2f7f7a" },
  { top: "#131a4a", low: "#5561ad", far: "#38438a", near: "#262f6b", plot: "#ccd3f4", plot2: "#b9c2ea", rim: "#1a2154", hedge: "#3d4a94", cloud: "rgba(140,155,225,0.35)" },
  // The nine skies, in the order of `BEYOND`.
  { top: "#c98a72", low: "#ffe3b8", far: "#b9705c", near: "#8b4a45", plot: "#f8e6d4", plot2: "#efd6bd", rim: "#6e3634", hedge: "#7a5a4e", cloud: "rgba(255,238,222,0.7)" },
  { top: "#a9c9c4", low: "#f1f6ea", far: "#c3d6cb", near: "#7fa69a", plot: "#e4efe2", plot2: "#d3e4d6", rim: "#4f786f", hedge: "#6f9a86" },
  { top: "#6a4fa8", low: "#ffd98c", far: "#8f6fb8", near: "#5d4590", plot: "#f3e7fb", plot2: "#e6d4f3", rim: "#43306f", hedge: "#6d5a9c", cloud: "rgba(255,226,170,0.6)" },
  { top: "#37b6a6", low: "#fdf6a8", far: "#f0b843", near: "#d98a2b", plot: "#fdf3cf", plot2: "#f8e5a8", rim: "#94581c", hedge: "#3f9a7a" },
  { top: "#f48fae", low: "#fff0e2", far: "#e77f98", near: "#b84f74", plot: "#ffeaf0", plot2: "#fbd8e2", rim: "#8a3355", hedge: "#4f9a86", cloud: "rgba(255,244,248,0.8)" },
  { top: "#1f8fe0", low: "#c4f1ff", far: "#7fc9ea", near: "#3f96c4", plot: "#e6f8ff", plot2: "#cfeefb", rim: "#1f5f8a", hedge: "#4aa3b8" },
  { top: "#7dbb4a", low: "#fbf7c0", far: "#c8c24a", near: "#8f9a2c", plot: "#f6f6d0", plot2: "#e8ebae", rim: "#5d6a1c", hedge: "#6f8a2f" },
  { top: "#2c3a4c", low: "#93a9b5", far: "#52687a", near: "#374a5a", plot: "#dbe4ea", plot2: "#c8d4dd", rim: "#22303d", hedge: "#435c63", cloud: "rgba(40,54,70,0.6)" },
  { top: "#28306e", low: "#ff9fb0", far: "#5a4f9a", near: "#3a3778", plot: "#e2e0fa", plot2: "#d0ccf2", rim: "#272558", hedge: "#4a4a90", cloud: "rgba(255,190,205,0.4)" },
]
const cloud = (g: G, x: number, y: number, s: number, color: string) => {
  g.fillStyle = color
  g.beginPath()
  for (const [dx, dy, r] of [[-0.8, 0.1, 0.42], [-0.28, -0.18, 0.56], [0.34, -0.1, 0.5], [0.86, 0.14, 0.38]] as const) {
    g.moveTo(x + (dx + r) * s, y + dy * s)
    g.arc(x + dx * s, y + dy * s, r * s, 0, TAU)
  }
  g.rect(x - s, y + s * 0.1, s * 2, s * 0.42)
  g.fill()
}

/** The sky and the hills of a garden, with what stands on them there. `wind`: how the clouds and grasses lean, -1 to 1. */
export function drawSky(g: G, w: number, h: number, place: number, t: number, wind: number): void {
  const p = SKIES[place] as Sky
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, p.top)
  sky.addColorStop(0.8, p.low)
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const u = Math.min(w, h)
  if (place === 9) {
    const far = (n: number) => Math.abs((Math.sin(n * 127.1) * 43758.5) % 1)
    for (let i = 0; i < 40; i++) dot(g, far(i + 1) * w, far(i + 71) * h * 0.7, 0.9 + (i % 3) * 0.6 * (1 + Math.sin(t * 2 + i) * 0.4), "#fff8d6")
    const [mx, my, mr] = [w * 0.84, h * 0.12, u * 0.085]
    g.beginPath()
    g.arc(mx, my, mr, -1.9, 1.9)
    g.quadraticCurveTo(mx + mr * 0.72, my, mx + mr * Math.cos(-1.9), my + mr * Math.sin(-1.9))
    g.fillStyle = "#fff3c0"
    g.fill()
  } else if (place === 17) {
    // A storm: no sun, and rain that comes slantwise.
    g.beginPath()
    for (let i = 0; i < 34; i++) {
      const x = ((((i * 0.137 + t * 0.55) % 1) + 1) % 1) * (w + 60) - 30
      const y = (((i * 0.391 + t * 0.4) % 1) + 1) % 1 * h * 0.8
      g.moveTo(x, y)
      g.lineTo(x + u * 0.05, y + u * 0.018)
    }
    stroke(g, "rgba(214,230,240,0.45)", 2)
  } else if (place === 18) {
    // Lights that part in the middle and wave to both sides.
    for (const [k, color] of ["rgba(125,240,200,0.3)", "rgba(140,190,255,0.3)", "rgba(255,170,220,0.28)"].entries()) for (const side of [-1, 1]) {
      g.beginPath()
      g.moveTo(w / 2 + side * w * 0.05, h * (0.3 - k * 0.05))
      g.quadraticCurveTo(w / 2 + side * w * 0.26, h * (0.02 + k * 0.05 + Math.sin(t * 0.6 + k) * 0.02), w / 2 + side * w * 0.56, h * (0.22 - k * 0.04 + Math.sin(t * 0.5 + k * 2) * 0.02))
      stroke(g, color, u * 0.07)
    }
  } else dot(g, w * (place === 12 ? 0.16 : 0.84), h * (place === 7 || place === 12 ? 0.62 : 0.1), u * (place === 16 ? 0.12 : 0.085), place === 7 ? "#ffd9a0" : place === 11 ? "rgba(255,255,255,0.75)" : place === 10 ? "#ffcf8a" : "#fff3b8")
  for (let i = 0; i < 5; i++) {
    const s = u * (0.07 + (i % 3) * 0.025)
    const span = w + s * 5
    const x = ((((i * 0.29 + 0.1) * span + t * (5 + i * 2) + wind * t * 0) % span) + span) % span - s * 2.5
    cloud(g, x, h * (0.08 + ((i * 0.17) % 0.55)), s, p.cloud ?? (place === 7 ? "rgba(255,190,170,0.4)" : "rgba(255,255,255,0.72)"))
  }
  const hill = (base: number, high: number, off: number, color: string) => {
    g.beginPath()
    g.moveTo(0, h)
    for (let i = 0; i <= 12; i++) g.lineTo((i / 12) * w, h * base - Math.sin((i / 12) * 5 + off) * h * high)
    g.lineTo(w, h)
    g.closePath()
    g.fillStyle = color
    g.fill()
  }
  hill(0.84, 0.035, place * 1.3 + 1, p.far)
  for (let i = 0; i < 5; i++) {
    g.save()
    g.translate(w * (0.09 + i * 0.205), h * (0.845 - Math.sin((0.09 + i * 0.205) * 5 + place * 1.3 + 1) * 0.035))
    stands(g, place, u * (0.05 + (i % 2) * 0.014), t + i, wind, i)
    g.restore()
  }
  // Fog lies between the hills where the mist wanders.
  if (place === 11) for (let i = 0; i < 6; i++) cloud(g, ((((i * 0.21 + t * 0.012) % 1.2) + 1.2) % 1.2 - 0.1) * w, h * (0.8 + (i % 3) * 0.035), u * 0.13, "rgba(255,255,255,0.55)")
  hill(0.93, 0.022, place * 2.1, p.near)
}

/** How deep it hangs, from side to side. */
const UNDER: readonly (readonly number[])[] = [
  [0.55, 0.62, 0.99, 0.71, 0.84, 0.42],
  [0.35, 0.5, 0.66, 0.86, 1, 0.5],
  [0.6, 0.94, 0.66, 0.62, 0.98, 0.56],
  [0.42, 0.7, 0.78, 0.8, 0.7, 0.4],
  [0.8, 0.98, 0.7, 0.5, 0.36, 0.22],
  [0.5, 0.52, 0.76, 0.78, 1, 0.98, 0.5],
  [0.3, 0.56, 1, 0.56, 0.3],
  [0.7, 0.5, 0.92, 0.5, 0.92, 0.5, 0.7],
  [0.5, 0.86, 0.98, 0.86, 0.5],
  [0.28, 0.44, 0.7, 1, 0.62, 0.9, 0.36],
  [0.9, 0.9, 0.6, 0.6, 0.9, 0.9],
  [0.4, 0.46, 0.52, 0.5, 0.44, 0.4],
  [0.34, 0.6, 0.6, 1, 0.6, 0.6, 0.34],
  [0.98, 0.8, 0.62, 0.46, 0.32, 0.2],
  [0.6, 0.8, 0.94, 1, 0.94, 0.8, 0.6],
  [0.3, 0.34, 0.6, 0.98, 0.6, 0.34, 0.3],
  [0.8, 0.4, 0.8, 0.98, 0.8, 0.4, 0.8],
  [0.5, 0.98, 0.4, 0.86, 0.36, 0.7],
  [0.94, 0.9, 0.5, 0.3, 0.5, 0.9, 0.94],
]
/** The piece of ground that floats: grass on top, earth and roots under it. `y` is the top of the earth. */
export function drawIsland(g: G, x: number, y: number, w: number, deep: number, place: number, t: number): void {
  const p = SKIES[place] as Sky
  for (const k of [0.32, 0.6]) {
    g.beginPath()
    g.moveTo(x + w * k, y + deep * 0.4)
    g.quadraticCurveTo(x + w * k + Math.sin(t + k * 9) * w * 0.02, y + deep, x + w * k + Math.sin(t * 0.9 + k * 9) * w * 0.03, y + deep * 1.2)
    stroke(g, "#6b4630", 3)
  }
  g.beginPath()
  g.moveTo(x, y)
  // Each place hangs in the air in its own shape.
  const under = UNDER[place % UNDER.length] as readonly number[]
  for (const [i, d] of under.entries()) g.lineTo(x + (w * (i + 1)) / (under.length + 1), y + deep * d)
  g.lineTo(x + w, y)
  g.closePath()
  both(g, "#a8744a", 4, "#6b4630")
  for (const [k, s] of [[0.24, 0.3], [0.45, 0.42], [0.68, 0.34], [0.82, 0.2]] as const) oval(g, x + w * k, y + deep * s, w * 0.026, w * 0.016, "#c99a6c", k)
  g.beginPath()
  g.ellipse(x + w / 2, y, w * 0.53, Math.max(6, deep * 0.26), 0, 0, TAU)
  both(g, p.near, 4, p.rim)
}

/** One thing that stands on the far hill, its foot at 0, 0. */
function stands(g: G, place: number, s: number, t: number, wind: number, i: number): void {
  const lean = Math.sin(t * 1.3) * 0.06 + wind * 0.3
  const pole = (high: number, color: string, width = 0.12) => {
    path(g, [0, s * 0.3], [0, -s * high])
    stroke(g, color, s * width)
  }
  g.rotate(place === 0 || place === 1 ? lean : 0)
  switch (place) {
    case 0:
      pole(1.5, "#4b8f4e")
      for (let k = 0; k < 11; k++) {
        path(g, [0, -s * 1.5], [Math.cos((k * TAU) / 11) * s * 0.62, -s * 1.5 + Math.sin((k * TAU) / 11) * s * 0.62])
        stroke(g, "#ffffff", s * 0.06)
        dot(g, Math.cos((k * TAU) / 11) * s * 0.62, -s * 1.5 + Math.sin((k * TAU) / 11) * s * 0.62, s * 0.09, "#ffffff")
      }
      break
    case 1:
      for (const k of [-0.5, -0.2, 0.1, 0.4]) {
        g.beginPath()
        g.moveTo(k * s, s * 0.3)
        g.quadraticCurveTo(k * s, -s * 0.5, (k + 0.3) * s, -s * (0.9 + (i % 2) * 0.4))
        stroke(g, "#8a7a2c", s * 0.09)
        oval(g, (k + 0.3) * s, -s * (1.0 + (i % 2) * 0.4), s * 0.08, s * 0.24, "#e0c25a", 0.3)
      }
      break
    case 2:
      for (const x of [-0.9, 0.9]) {
        path(g, [x * s, s * 0.3], [x * s, -s * 1.3])
        stroke(g, "#5d5f96", s * 0.12)
      }
      g.beginPath()
      g.moveTo(-s * 0.9, -s * 1.1)
      g.quadraticCurveTo(Math.sin(t * 1.4) * s * 0.2, s * 0.1, s * 0.9, -s * 1.1)
      stroke(g, i % 2 === 0 ? "#ffd1dc" : "#fff4dc", s * 0.26)
      break
    case 3:
      pole(1, "#7a5226", 0.24)
      for (const [x, y] of [[-0.45, -1.2], [0.45, -1.2], [0, -1.7]] as const) dot(g, x * s, y * s, s * 0.55, "#6a9a3f")
      for (const [x, y] of [[-0.5, -1.05], [0.25, -1.5], [0.5, -0.95]] as const) dot(g, x * s, y * s, s * 0.13, "#e4483c")
      break
    case 4:
      for (const x of [-0.35, 0.35]) {
        path(g, [x * s, s * 0.25], [x * s, -s * 0.2])
        stroke(g, "#3b4a63", s * 0.12)
      }
      cloud(g, 0, -s * 0.6, s * 0.62, "#ffffff")
      oval(g, s * 0.78, -s * 0.72, s * 0.22, s * 0.28, "#3b4a63", -0.3)
      break
    case 5:
      path(g, [-s * 0.6, s * 0.3], [-s * 0.6, -s * 1.5], [s * 0.6, -s * 1.5], [s * 0.6, s * 0.3])
      stroke(g, "#8a4560", s * 0.13)
      g.save()
      g.translate(0, -s * 1.45)
      g.rotate(Math.sin(t * 1.6) * 0.16)
      path(g, [-s * 0.14, 0], [s * 0.14, 0], [s * 0.36, s * 0.72], [-s * 0.36, s * 0.72])
      g.closePath()
      g.fillStyle = "#ffd76b"
      g.fill()
      dot(g, 0, s * 0.8, s * 0.11, "#8a4560")
      g.restore()
      break
    case 6:
      path(g, [-s * 0.9, s * 0.4], [-s * 0.9, -s * 0.5], [0, -s * 1.1], [s * 0.9, -s * 0.5], [s * 0.9, s * 0.4])
      g.closePath()
      g.fillStyle = "#c9654d"
      g.fill()
      path(g, [0, -s * 1.1], [0, -s * 1.8])
      stroke(g, "#33384a", s * 0.09)
      g.save()
      g.translate(0, -s * 1.8)
      g.scale(Math.cos(t * 0.7) + (wind === 0 ? 0 : wind * 0.4), 1)
      path(g, [-s * 0.5, 0], [s * 0.3, 0], [s * 0.3, -s * 0.2], [s * 0.62, 0.02 * s], [s * 0.3, s * 0.2])
      stroke(g, "#33384a", s * 0.1)
      g.restore()
      break
    case 7:
      pole(1.6, "#2b1c4a")
      dot(g, 0, -s * 1.7, s * (0.62 + Math.sin(t * 2) * 0.05), "rgba(255,205,110,0.3)")
      oval(g, 0, -s * 1.7, s * 0.32, s * 0.4, "#ffd36b")
      break
    case 8:
      g.translate(0, Math.sin(t * 1.2) * s * 0.08)
      path(g, [-s * 0.8, -s * 0.2], [s * 0.8, -s * 0.2], [s * 0.5, s * 0.3], [-s * 0.5, s * 0.3])
      g.closePath()
      g.fillStyle = "#e9594c"
      g.fill()
      path(g, [0, -s * 0.2], [0, -s * 1.6], [s * 0.76, -s * 0.5], [0, -s * 0.5])
      g.closePath()
      g.fillStyle = "#ffffff"
      g.fill()
      break
    case 10:
      // Chimneys, and what goes up them.
      path(g, [-s * 0.42, s * 0.4], [-s * 0.34, -s * 1.3], [s * 0.34, -s * 1.3], [s * 0.42, s * 0.4])
      g.closePath()
      g.fillStyle = "#a8564a"
      g.fill()
      path(g, [-s * 0.46, -s * 1.3], [s * 0.46, -s * 1.3])
      stroke(g, "#6e3634", s * 0.2)
      for (let k = 0; k < 3; k++) {
        const up = (t * 0.22 + k / 3) % 1
        dot(g, Math.sin(up * 5 + i) * s * 0.18, -s * (1.5 + up * 1.5), s * (0.16 + up * 0.22), `rgba(255,246,236,${0.75 * (1 - up)})`)
      }
      break
    case 11:
      // Reeds.
      for (const k of [-0.6, -0.25, 0.1, 0.5]) {
        g.beginPath()
        g.moveTo(k * s, s * 0.3)
        g.quadraticCurveTo(k * s, -s * 0.5, (k + 0.12 + lean) * s, -s * (1.1 + Math.abs(k)))
        stroke(g, "#4f786f", s * 0.08)
        oval(g, (k + 0.12 + lean) * s, -s * (1.15 + Math.abs(k)), s * 0.09, s * 0.26, "#8a6a4a")
      }
      break
    case 12:
      // A clock tower with its bell.
      path(g, [-s * 0.4, s * 0.4], [-s * 0.4, -s * 1.3], [0, -s * 2], [s * 0.4, -s * 1.3], [s * 0.4, s * 0.4])
      g.closePath()
      g.fillStyle = "#43306f"
      g.fill()
      dot(g, 0, -s * 1.05, s * 0.27, "#ffe9b0")
      path(g, [0, -s * 1.05], [Math.sin(t * 0.8 + i) * s * 0.18, -s * 1.05 - Math.cos(t * 0.8 + i) * s * 0.18])
      stroke(g, "#43306f", s * 0.07)
      g.save()
      g.translate(0, -s * 0.62)
      g.rotate(Math.sin(t * 2 + i) * 0.3)
      path(g, [-s * 0.08, 0], [s * 0.08, 0], [s * 0.2, s * 0.42], [-s * 0.2, s * 0.42])
      g.closePath()
      g.fillStyle = "#ffd76b"
      g.fill()
      g.restore()
      break
    case 13:
      // A seesaw, that goes.
      path(g, [-s * 0.3, s * 0.3], [0, -s * 0.4], [s * 0.3, s * 0.3])
      g.closePath()
      g.fillStyle = "#1f7f74"
      g.fill()
      g.save()
      g.translate(0, -s * 0.44)
      g.rotate(Math.sin(t * 1.2 + i) * 0.34)
      path(g, [-s * 1.1, 0], [s * 1.1, 0])
      stroke(g, "#c0392f", s * 0.16)
      dot(g, -s * 0.95, -s * 0.24, s * 0.2, "#fffbe0")
      dot(g, s * 0.95, -s * 0.24, s * 0.2, "#fffbe0")
      g.restore()
      break
    case 14:
      // Plants with leaves like Pip.
      pole(1.2, "#3f7f6e")
      for (const [x, y, k] of [[0, -1.4, 0.5], [-0.42, -0.6, 0.34], [0.42, -0.8, 0.34]] as const) {
        g.save()
        g.translate(x * s, y * s)
        g.scale(s * k * (1 + Math.sin(t * 2 + i + x) * 0.05), s * k)
        g.beginPath()
        g.moveTo(0, 1)
        g.quadraticCurveTo(-1.5, -0.1, -0.78, -0.74)
        g.quadraticCurveTo(-0.3, -1.06, 0, -0.5)
        g.quadraticCurveTo(0.3, -1.06, 0.78, -0.74)
        g.quadraticCurveTo(1.5, -0.1, 0, 1)
        g.fillStyle = "#1f9d98"
        g.fill()
        g.restore()
      }
      break
    case 15: {
      // Kites on long strings.
      const [x, y] = [Math.sin(t * 0.9 + i) * s * 0.5 + s * 0.4, -s * (2.5 + (i % 2) * 0.9)]
      g.beginPath()
      g.moveTo(0, s * 0.3)
      g.quadraticCurveTo(s * 0.5, -s * 0.9, x, y)
      stroke(g, "#ffffff", s * 0.05)
      path(g, [x, y - s * 0.5], [x + s * 0.36, y], [x, y + s * 0.44], [x - s * 0.36, y])
      g.closePath()
      g.fillStyle = ["#ef4f5f", "#ffd23f", "#8a5be0", "#ff8f3f", "#2f9f6a"][i % 5] as string
      g.fill()
      break
    }
    case 16:
      // A windmill.
      path(g, [-s * 0.42, s * 0.4], [-s * 0.2, -s * 1.2], [s * 0.2, -s * 1.2], [s * 0.42, s * 0.4])
      g.closePath()
      g.fillStyle = "#fffdf0"
      g.fill()
      g.save()
      g.translate(0, -s * 1.2)
      g.rotate(t * 0.8 + i)
      for (let k = 0; k < 4; k++) {
        g.rotate(TAU / 4)
        path(g, [0, 0], [s * 0.95, -s * 0.05], [s * 0.95, s * 0.22], [s * 0.2, s * 0.16])
        g.closePath()
        g.fillStyle = "#d9654d"
        g.fill()
      }
      dot(g, 0, 0, s * 0.12, "#5d6a1c")
      g.restore()
      break
    case 17: {
      // A pine that the gale has bent, and goes on bending.
      const bend = 0.7 + Math.sin(t * 3 + i) * 0.12
      g.beginPath()
      g.moveTo(0, s * 0.3)
      g.quadraticCurveTo(0, -s * 0.9, bend * s, -s * 1.5)
      stroke(g, "#22303d", s * 0.16)
      for (const [k, long] of [[0.4, 0.9], [0.65, 0.75], [0.9, 0.55]] as const) {
        const [x, y] = [bend * s * k * k, s * 0.3 - s * 1.8 * k]
        path(g, [x, y - s * 0.16], [x + s * long, y + s * 0.02], [x, y + s * 0.2])
        g.closePath()
        g.fillStyle = "#2d4a4c"
        g.fill()
      }
      break
    }
    case 18:
      // Two flags on one pole, one to each side.
      pole(1.9, "#272558", 0.1)
      for (const side of [-1, 1]) {
        g.beginPath()
        g.moveTo(0, -s * 1.9)
        g.quadraticCurveTo(side * s * 0.5, -s * (2.1 + Math.sin(t * 4 + i) * 0.1), side * s * 1.05, -s * 1.75)
        g.lineTo(side * s * 1.0, -s * 1.35)
        g.quadraticCurveTo(side * s * 0.5, -s * (1.65 + Math.sin(t * 4 + i) * 0.1), 0, -s * 1.42)
        g.closePath()
        g.fillStyle = side < 0 ? "#7df0c8" : "#ffaadc"
        g.fill()
      }
      break
    default:
      pole(1.1, "#8f9be0")
      g.beginPath()
      g.arc(0, -s * 1.1, s * 0.5, Math.PI, 0)
      g.closePath()
      g.fillStyle = "#c7a7ff"
      g.fill()
      for (const x of [-0.22, 0.16]) dot(g, x * s, -s * 1.28, s * 0.09, "#fff8d6")
  }
}

/** A hedge where the garden is not: a bush in its cell. */
export function drawHedge(g: G, s: number, p: Sky, seed: number): void {
  for (const [color, d] of [[p.rim, 0.035], [p.hedge, 0]] as const) {
    g.fillStyle = color
    g.beginPath()
    for (const [x, y, r] of [[-0.24, 0.12, 0.25], [0.22, 0.14, 0.26], [0, -0.14, 0.28], [-0.02, 0.2, 0.26]] as const) {
      g.moveTo((x + r + d) * s, y * s)
      g.arc(x * s, y * s, (r + d) * s, 0, TAU)
    }
    g.fill()
  }
  if (seed % 3 === 0) for (const [x, y] of [[-0.14, -0.08], [0.16, 0.12]] as const) {
    dot(g, x * s, y * s, s * 0.055, "#ffffff")
    dot(g, x * s, y * s, s * 0.022, "#ffcf4a")
  }
}

// ─── What the wind brought ───────────────────────────────────────────────────

/** One of the thirty, in a box from -1 to 1, its foot at 0.9. */
export function drawFind(g: G, id: Find, r: number, t: number): void {
  g.save()
  g.scale(r, r)
  const w = 0.075
  const poly = (fill: string, ...pts: readonly (readonly [number, number])[]) => {
    path(g, ...pts)
    g.closePath()
    both(g, fill, w)
  }
  const ball = (x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => {
    g.beginPath()
    g.ellipse(x, y, rx, ry, turn, 0, TAU)
    both(g, fill, w)
  }
  const line = (color: string, width: number, ...pts: readonly (readonly [number, number])[]) => {
    path(g, ...pts)
    stroke(g, color, width)
  }
  const eyes = (x: number, y: number, apart: number, s = 0.06) => {
    for (const k of [-1, 1]) dot(g, x + k * apart, y, s, INK)
  }
  switch (id) {
    case "pinwheel":
      line(INK, 0.12, [0, 0], [0, 0.9])
      g.translate(0, -0.15)
      g.rotate(t * 1.4)
      for (let i = 0; i < 4; i++) {
        g.rotate(TAU / 4)
        poly(i % 2 === 0 ? "#ff6f91" : "#ffd23f", [0, 0], [0.66, -0.1], [0.36, -0.5])
      }
      dot(g, 0, 0, 0.12, INK)
      break
    case "birdhouse":
      line(INK, 0.16, [0, 0.4], [0, 0.9])
      poly("#f6c177", [-0.46, 0.44], [-0.46, -0.24], [0.46, -0.24], [0.46, 0.44])
      poly("#e4577f", [-0.7, -0.18], [0, -0.86], [0.7, -0.18])
      dot(g, 0, 0.06, 0.18, INK)
      break
    case "watering can":
      line(INK, 0.2, [0.34, 0.2], [0.86, -0.3])
      line("#5fb4e8", 0.1, [0.34, 0.2], [0.86, -0.3])
      g.beginPath()
      g.arc(-0.4, 0.1, 0.42, 1.6, 4.9)
      stroke(g, INK, 0.12)
      poly("#5fb4e8", [-0.46, -0.3], [0.36, -0.3], [0.44, 0.8], [-0.54, 0.8])
      for (const k of [0, 0.5]) dot(g, 0.9 + ((t * 0.4 + k) % 1) * 0.06, -0.2 + ((t * 0.7 + k) % 1) * 0.9, 0.05, "#5fb4e8")
      break
    case "snail":
      ball(0, 0.66, 0.82, 0.2, "#ffd9a8")
      ball(-0.66, 0.36, 0.2, 0.32, "#ffd9a8")
      ball(0.16, 0.12, 0.56, 0.56, "#b07be0")
      g.beginPath()
      g.arc(0.16, 0.12, 0.28, 0, 4.6)
      stroke(g, INK, w)
      eyes(-0.66, 0.24, 0.09, 0.045)
      break
    case "bell":
      line(INK, 0.12, [-0.6, 0.9], [-0.6, -0.8], [0.6, -0.8], [0.6, 0.9])
      g.translate(0, -0.76)
      g.rotate(Math.sin(t * 2) * 0.16)
      poly("#ffd23f", [-0.16, 0.06], [0.16, 0.06], [0.42, 0.9], [-0.42, 0.9])
      dot(g, 0, 1.0, 0.12, INK)
      break
    case "swing":
      line(INK, 0.12, [-0.8, 0.9], [-0.6, -0.8], [0.6, -0.8], [0.8, 0.9])
      g.translate(0, -0.8)
      g.rotate(Math.sin(t * 1.8) * 0.28)
      line("#8a5a2b", 0.07, [-0.26, 0], [-0.26, 1.2])
      line("#8a5a2b", 0.07, [0.26, 0], [0.26, 1.2])
      line(INK, 0.2, [-0.34, 1.2], [0.34, 1.2])
      line("#ff8f5a", 0.1, [-0.34, 1.2], [0.34, 1.2])
      break
    case "mushroom":
      poly("#fff4dc", [-0.24, 0], [0.24, 0], [0.32, 0.88], [-0.32, 0.88])
      g.beginPath()
      g.arc(0, 0.06, 0.8, Math.PI, 0)
      g.closePath()
      both(g, "#e4483c", w)
      for (const [x, y, s] of [[-0.4, -0.2, 0.13], [0.08, -0.46, 0.15], [0.46, -0.16, 0.11]] as const) dot(g, x, y, s, "#ffffff")
      break
    case "beehive": {
      for (const [y, rx] of [[0.6, 0.6], [0.24, 0.66], [-0.14, 0.54], [-0.46, 0.34]] as const) ball(0, y, rx, 0.26, "#f3b43f")
      dot(g, 0, 0.5, 0.16, INK)
      const [x, y] = [Math.cos(t * 1.5) * 0.86, -0.3 + Math.sin(t * 3) * 0.24]
      oval(g, x, y, 0.13, 0.09, "#ffd23f")
      line(INK, 0.05, [x, y - 0.08], [x, y + 0.08])
      break
    }
    case "lantern":
      line(INK, 0.1, [-0.7, 0.9], [-0.7, -0.8], [0.1, -0.8], [0.1, -0.5])
      dot(g, 0.1, 0.02, 0.74 + Math.sin(t * 3) * 0.04, "rgba(255,210,90,0.28)")
      ball(0.1, 0, 0.42, 0.5, "#ff9a4a")
      line(INK, 0.05, [0.1, -0.5], [0.1, 0.5])
      break
    case "teapot":
      g.beginPath()
      g.arc(-0.6, 0.24, 0.28, 1.2, 5)
      stroke(g, INK, 0.12)
      line(INK, 0.22, [0.5, 0.36], [0.88, -0.12])
      ball(0, 0.32, 0.62, 0.5, "#9be0d2")
      ball(0, -0.2, 0.26, 0.1, "#9be0d2")
      dot(g, 0, -0.36, 0.1, INK)
      line("#ffffff", 0.07, [0.9, -0.3 - (t % 1) * 0.2], [0.98, -0.5 - (t % 1) * 0.2])
      break
    case "nest":
      for (const [x, c] of [[-0.3, "#bfe6f5"], [0.04, "#ffffff"], [0.36, "#ffe1ef"]] as const) ball(x, 0.12, 0.2, 0.28, c)
      g.beginPath()
      g.arc(0, 0.2, 0.78, 0.1, Math.PI - 0.1)
      g.closePath()
      both(g, "#b98a4a", w)
      line("#7a5226", 0.05, [-0.5, 0.5], [0.1, 0.36], [0.5, 0.56])
      break
    case "weathercock":
      line(INK, 0.1, [0, 0.9], [0, -0.1])
      line(INK, 0.08, [-0.6, 0.3], [0.6, 0.3])
      g.scale(Math.cos(t * 0.6) > 0 ? 1 : -1, 1)
      poly("#e4483c", [-0.7, -0.5], [-0.3, -0.2], [0.2, -0.3], [0.44, -0.8], [0.66, -0.5], [0.3, 0], [-0.2, 0.04])
      dot(g, 0.42, -0.56, 0.05, INK)
      break
    case "paper boat":
      g.rotate(Math.sin(t * 1.4) * 0.08)
      poly("#ffffff", [-0.3, 0.2], [0.02, -0.6], [0.34, 0.2])
      poly("#ffffff", [-0.9, 0.1], [0.9, 0.1], [0.5, 0.66], [-0.5, 0.66])
      line("#4aa8f0", 0.09, [-0.8, 0.86], [-0.4, 0.78], [0, 0.86], [0.4, 0.78], [0.8, 0.86])
      break
    case "umbrella":
      line(INK, 0.1, [0, -0.5], [0, 0.72], [0.12, 0.86], [0.26, 0.74])
      g.beginPath()
      g.arc(0, 0, 0.84, Math.PI, 0)
      g.closePath()
      both(g, "#8a5be0", w)
      poly("#cdb2ff", [-0.28, 0], [0, -0.84], [0.28, 0])
      break
    case "balloon":
      ball(0, -0.3 + Math.sin(t) * 0.03, 0.54, 0.6, "#ff6f91")
      line(INK, 0.045, [-0.28, 0.24], [-0.18, 0.54])
      line(INK, 0.045, [0.28, 0.24], [0.18, 0.54])
      poly("#c98a4a", [-0.22, 0.54], [0.22, 0.54], [0.18, 0.88], [-0.18, 0.88])
      line("#ffffff", 0.09, [-0.24, -0.5], [-0.3, -0.24])
      break
    case "drum":
      poly("#e4577f", [-0.66, 0], [0.66, 0], [0.66, 0.7], [-0.66, 0.7])
      ball(0, 0, 0.66, 0.24, "#fff4dc")
      line("#ffd23f", 0.07, [-0.6, 0.3], [-0.3, 0.66], [0, 0.3], [0.3, 0.66], [0.6, 0.3])
      line(INK, 0.09, [-0.7, -0.6], [-0.1, -0.04 - Math.abs(Math.sin(t * 3)) * 0.12])
      line(INK, 0.09, [0.7, -0.6], [0.14, -0.04 - Math.abs(Math.cos(t * 3)) * 0.12])
      break
    case "ladder":
      for (const x of [-0.34, 0.34]) line(INK, 0.17, [x, 0.9], [x * 0.7, -0.9])
      for (const x of [-0.34, 0.34]) line("#d9a05b", 0.08, [x, 0.9], [x * 0.7, -0.9])
      for (const y of [-0.6, -0.2, 0.2, 0.6]) line(INK, 0.1, [-0.28, y], [0.28, y])
      break
    case "telescope":
      line(INK, 0.1, [0, 0.1], [-0.4, 0.9])
      line(INK, 0.1, [0, 0.1], [0.4, 0.9])
      g.rotate(-0.5)
      poly("#3a63c9", [-0.6, -0.14], [0.2, -0.18], [0.2, 0.2], [-0.6, 0.12])
      poly("#ffd23f", [0.2, -0.26], [0.8, -0.3], [0.8, 0.3], [0.2, 0.26])
      break
    case "owl":
      poly("#a9774a", [-0.5, -0.8], [-0.2, -0.56], [0.2, -0.56], [0.5, -0.8], [0.56, 0.5], [0, 0.88], [-0.56, 0.5])
      for (const k of [-1, 1]) {
        ball(k * 0.24, -0.2, 0.22, 0.22, "#ffffff")
        dot(g, k * 0.24 + Math.sin(t) * 0.05, -0.2, 0.1, INK)
      }
      poly("#ffb02e", [-0.08, 0], [0.08, 0], [0, 0.18])
      break
    case "fountain":
      for (const k of [-1, 1]) {
        g.beginPath()
        g.moveTo(0, -0.5)
        g.quadraticCurveTo(k * 0.5, -0.9 + Math.sin(t * 4) * 0.05, k * 0.56, 0.2)
        stroke(g, "#7fd0ff", 0.12)
      }
      poly("#cfd6e6", [-0.12, -0.3], [0.12, -0.3], [0.16, 0.5], [-0.16, 0.5])
      poly("#cfd6e6", [-0.84, 0.3], [0.84, 0.3], [0.6, 0.86], [-0.6, 0.86])
      break
    case "scarecrow":
      line(INK, 0.14, [0, 0], [0, 0.9])
      line(INK, 0.14, [-0.8, 0.02], [0.8, 0.02])
      poly("#58a6d6", [-0.4, -0.1], [0.4, -0.1], [0.34, 0.56], [-0.34, 0.56])
      ball(0, -0.36, 0.28, 0.28, "#ffe0a3")
      eyes(0, -0.38, 0.1, 0.045)
      poly("#c9654d", [-0.5, -0.56], [0.5, -0.56], [0.2, -0.64], [0.1, -0.96], [-0.18, -0.96], [-0.22, -0.64])
      break
    case "hedgehog":
      g.beginPath()
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI + (i / 14) * Math.PI
        const l = i % 2 === 0 ? 0.62 : 0.84
        g.lineTo(0.08 + Math.cos(a) * l, 0.6 + Math.sin(a) * l)
      }
      g.closePath()
      both(g, "#8a5a3b", w)
      ball(-0.56, 0.5, 0.32, 0.22, "#ffd9a8")
      dot(g, -0.88, 0.48, 0.08, INK)
      dot(g, -0.58, 0.4, 0.05, INK)
      break
    case "cake":
      poly("#fff4dc", [-0.7, 0.2], [0.7, 0.2], [0.7, 0.84], [-0.7, 0.84])
      poly("#ff9fcb", [-0.46, -0.3], [0.46, -0.3], [0.46, 0.2], [-0.46, 0.2])
      line("#ffffff", 0.1, [-0.6, 0.32], [-0.2, 0.42], [0.2, 0.32], [0.6, 0.42])
      line(INK, 0.09, [0, -0.3], [0, -0.62])
      oval(g, 0, -0.76, 0.07, 0.13 + Math.sin(t * 9) * 0.015, "#ffb02e")
      break
    case "bridge":
      g.beginPath()
      g.moveTo(-0.95, 0.8)
      g.quadraticCurveTo(0, -0.5, 0.95, 0.8)
      stroke(g, INK, 0.34)
      stroke(g, "#d9654d", 0.2)
      for (const x of [-0.5, 0, 0.5]) line(INK, 0.09, [x, 0.3 - (0.25 - x * x) * 0.7], [x, -0.24 - (0.25 - x * x) * 0.7])
      g.beginPath()
      g.moveTo(-0.9, 0.3)
      g.quadraticCurveTo(0, -0.96, 0.9, 0.3)
      stroke(g, INK, 0.1)
      break
    case "swan":
      g.beginPath()
      g.moveTo(-0.4, 0.3)
      g.quadraticCurveTo(-0.86, -0.3, -0.5, -0.6)
      stroke(g, INK, 0.32)
      stroke(g, "#ffffff", 0.18)
      ball(0.16, 0.36, 0.66, 0.36, "#ffffff")
      ball(0.3, 0.24, 0.4, 0.22, "#ffffff", -0.4)
      poly("#ffb02e", [-0.64, -0.6], [-0.94, -0.44], [-0.6, -0.44])
      dot(g, -0.5, -0.62, 0.045, INK)
      break
    case "moon lamp":
      line(INK, 0.1, [0, 0.4], [0, 0.86])
      line(INK, 0.16, [-0.34, 0.88], [0.34, 0.88])
      g.beginPath()
      g.arc(0, -0.2, 0.64, 0.7, 5.1)
      g.quadraticCurveTo(-0.24, -0.2, 0.49, 0.21)
      both(g, "#fff3b0", w)
      break
    case "treehouse":
      line(INK, 0.32, [0, 0.9], [0, 0])
      line("#8a5a2b", 0.18, [0, 0.9], [0, 0])
      for (const [x, y] of [[-0.46, -0.3], [0.46, -0.3], [0, -0.6]] as const) ball(x, y, 0.42, 0.36, "#58c04f")
      poly("#f6c177", [-0.36, 0.2], [-0.36, -0.2], [0, -0.5], [0.36, -0.2], [0.36, 0.2])
      dot(g, 0, -0.06, 0.12, INK)
      break
    case "rocket":
      g.translate(0, Math.sin(t * 2) * 0.03)
      poly("#e4483c", [-0.26, 0.2], [-0.62, 0.74], [-0.2, 0.56])
      poly("#e4483c", [0.26, 0.2], [0.62, 0.74], [0.2, 0.56])
      g.beginPath()
      g.moveTo(0, -0.94)
      g.quadraticCurveTo(0.44, -0.4, 0.26, 0.58)
      g.lineTo(-0.26, 0.58)
      g.quadraticCurveTo(-0.44, -0.4, 0, -0.94)
      both(g, "#ffffff", w)
      dot(g, 0, -0.24, 0.16, "#4aa8f0")
      break
    case "seed clock":
      line("#4b8f4e", 0.1, [0, 0.9], [0, -0.1])
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12
        line(INK, 0.05, [0, -0.2], [Math.cos(a) * 0.52, -0.2 + Math.sin(a) * 0.52])
        dot(g, Math.cos(a) * 0.6, -0.2 + Math.sin(a) * 0.6, 0.1, "#ffffff")
      }
      line("#e4483c", 0.08, [0, -0.2], [Math.cos(t * 0.5) * 0.4, -0.2 + Math.sin(t * 0.5) * 0.4])
      dot(g, 0, -0.2, 0.12, INK)
      break
    case "rainbow":
      for (const [i, c] of ["#e4483c", "#ffb02e", "#58c04f", "#4aa8f0"].entries()) {
        g.beginPath()
        g.arc(0, 0.6, 0.86 - i * 0.15, Math.PI, 0)
        stroke(g, c, 0.16)
      }
      for (const x of [-0.64, 0.64]) cloud(g, x, 0.6, 0.24, "#ffffff")
      break
  }
  g.restore()
}

/** How long a find that was touched goes on. */
export const POKE_S = 1.4
/** What each does when it is touched, beside what it does of itself. */
const DOES: Readonly<Record<Find, "spin" | "hop" | "nod" | "ring" | "creep" | "grow" | "fly" | "beat">> = {
  pinwheel: "spin", birdhouse: "nod", "watering can": "nod", snail: "creep", bell: "ring", swing: "ring", mushroom: "grow", beehive: "beat", lantern: "ring", teapot: "nod",
  nest: "beat", weathercock: "spin", "paper boat": "creep", umbrella: "spin", balloon: "fly", drum: "beat", ladder: "nod", telescope: "nod", owl: "hop", fountain: "grow",
  scarecrow: "ring", hedgehog: "creep", cake: "hop", bridge: "beat", swan: "creep", "moon lamp": "ring", treehouse: "grow", rocket: "fly", "seed clock": "spin", rainbow: "grow",
}
/** A find `t` seconds after it was touched; at 0 it stands as it always does. */
export function moveFind(g: G, id: Find, r: number, t: number, calm: boolean): void {
  const k = Math.min(1, t / POKE_S)
  const much = Math.sin(k * Math.PI)
  const quick = Math.sin(t * 16) * (1 - k)
  g.save()
  if (calm) g.scale(1 - much * 0.12, 1 - much * 0.12)
  else {
    g.translate(0, r * 0.9)
    switch (DOES[id]) {
      case "spin":
        g.scale(Math.cos(k * TAU * 2), 1)
        break
      case "hop":
        g.translate(0, -Math.abs(Math.sin(t * 7)) * r * 0.22 * (1 - k))
        break
      case "nod":
        g.rotate(much * 0.3)
        break
      case "ring":
        g.rotate(quick * 0.2)
        break
      case "creep":
        g.translate(-much * r * 0.24, -Math.abs(quick) * r * 0.06)
        break
      case "grow":
        g.scale(1 - much * 0.24, 1 - much * 0.24 + quick * 0.05)
        break
      case "fly":
        g.translate(Math.sin(t * 9) * r * 0.05 * much, -much * r * 0.34)
        break
      case "beat":
        g.scale(1 - quick * 0.07, 1 + quick * 0.07 - 0.04 * much)
        break
    }
    g.translate(0, -r * 0.9)
  }
  // Its own small life runs faster while it is awake.
  drawFind(g, id, r, 0.6 + (calm ? 0 : t * 2.4))
  g.restore()
}

// ─── Marks ───────────────────────────────────────────────────────────────────

export type Mark = "play" | "levels" | "garden" | "close" | "menu" | "home" | "again" | "sun" | "sun-off" | "lock" | "basket" | "check" | "clock" | "leaf" | "seed" | "prev" | "next" | "chain" | "wind"
/** A small mark in an s × s box. */
export function drawMark(g: G, name: Mark, s: number, color: string): void {
  g.scale(s / 24, s / 24)
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = 2.6
  g.lineCap = g.lineJoin = "round"
  const line = (...pts: readonly (readonly [number, number])[]) => path(g, ...pts)
  switch (name) {
    case "play":
      g.beginPath()
      g.moveTo(7, 5)
      g.quadraticCurveTo(7, 3, 9, 4)
      g.lineTo(20, 11)
      g.quadraticCurveTo(21.4, 12, 20, 13)
      g.lineTo(9, 20)
      g.quadraticCurveTo(7, 21, 7, 19)
      g.closePath()
      g.fill()
      break
    case "levels":
      for (const [x, y] of [[4, 18], [10, 13], [15, 15], [20, 6]] as const) {
        g.beginPath()
        g.arc(x, y, 2.4, 0, TAU)
        g.fill()
      }
      g.lineWidth = 1.6
      line([4, 18], [10, 13], [15, 15], [20, 6])
      g.stroke()
      break
    case "garden":
      line([12, 21], [12, 11])
      g.stroke()
      for (let i = 0; i < 5; i++) {
        const a = (i * TAU) / 5 - Math.PI / 2
        g.beginPath()
        g.arc(12 + Math.cos(a) * 4.4, 8 + Math.sin(a) * 4.4, 2.9, 0, TAU)
        g.fill()
      }
      g.beginPath()
      g.ellipse(16.5, 17, 4, 2, -0.5, 0, TAU)
      g.fill()
      break
    case "close":
      line([6, 6], [18, 18])
      g.stroke()
      line([18, 6], [6, 18])
      g.stroke()
      break
    case "menu":
      for (const y of [6, 12, 18]) {
        g.beginPath()
        g.moveTo(5, y)
        g.quadraticCurveTo(9, y - 2.4, 12, y)
        g.quadraticCurveTo(15, y + 2.4, 19, y)
        g.stroke()
      }
      break
    case "home":
      line([4, 12], [12, 4.5], [20, 12])
      g.stroke()
      line([7, 12], [7, 19], [17, 19], [17, 12])
      g.stroke()
      break
    case "again":
      g.beginPath()
      g.arc(12, 12, 7, -0.6, 4.6)
      g.stroke()
      line([13, 2], [18.5, 7], [12, 9.5])
      g.stroke()
      break
    case "sun":
    case "sun-off":
      g.beginPath()
      g.arc(12, 12, 5.2, 0, TAU)
      if (name === "sun") g.fill()
      else {
        g.lineWidth = 1.7
        g.stroke()
      }
      if (name === "sun") for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8
        line([12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8], [12 + Math.cos(a) * 10.4, 12 + Math.sin(a) * 10.4])
        g.stroke()
      }
      break
    case "lock":
      g.beginPath()
      g.roundRect(6, 11, 12, 9, 2.5)
      g.fill()
      g.beginPath()
      g.arc(12, 11, 4, Math.PI, 0)
      g.stroke()
      break
    case "basket":
      g.beginPath()
      g.arc(12, 11, 7, Math.PI, 0)
      g.stroke()
      line([3.5, 11], [20.5, 11], [18, 20], [6, 20])
      g.closePath()
      g.fill()
      break
    case "check":
      line([5, 13], [10, 18], [19, 6])
      g.stroke()
      break
    case "clock":
      g.beginPath()
      g.arc(12, 12, 8.5, 0, TAU)
      g.stroke()
      line([12, 7], [12, 12], [15.5, 14])
      g.stroke()
      break
    case "leaf":
      g.beginPath()
      g.moveTo(4, 20)
      g.quadraticCurveTo(3, 5, 20, 4)
      g.quadraticCurveTo(21, 19, 7, 18)
      g.fill()
      break
    case "seed":
      line([12, 21], [12, 12])
      g.stroke()
      g.lineWidth = 1.7
      for (const x of [4, 8, 12, 16, 20]) {
        line([12, 12], [x, 4 + Math.abs(12 - x) * 0.3])
        g.stroke()
      }
      break
    case "prev":
      line([15, 5], [8, 12], [15, 19])
      g.stroke()
      break
    case "next":
      line([9, 5], [16, 12], [9, 19])
      g.stroke()
      break
    case "chain":
      for (const [x, y] of [[6, 18], [12, 12], [18, 6]] as const) {
        g.beginPath()
        g.arc(x, y, 3.2, 0, TAU)
        g.fill()
      }
      break
    case "wind":
      g.beginPath()
      g.moveTo(3, 9)
      g.lineTo(14, 9)
      g.quadraticCurveTo(19, 9, 18, 5.6)
      g.quadraticCurveTo(16.6, 3, 14, 5)
      g.stroke()
      g.beginPath()
      g.moveTo(3, 14)
      g.lineTo(18, 14)
      g.quadraticCurveTo(22, 15, 20, 18)
      g.quadraticCurveTo(18, 20, 16, 18)
      g.stroke()
      break
  }
}

/** The windsock: limp in still air, fuller each swap, straight out when the gust is next. `dir` is where it will blow. */
export function drawSock(g: G, s: number, until: number, every: number, dir: number, t: number): void {
  const full = every <= 1 ? 1 : 1 - until / (every - 1)
  g.save()
  g.translate(s / 2, s * 0.24)
  if (dir < 0) g.scale(-1, 1)
  path(g, [-s * 0.34, s * 0.7], [-s * 0.34, -s * 0.16])
  stroke(g, INK, s * 0.07)
  g.translate(-s * 0.34, -s * 0.02)
  g.rotate((1 - full) * 1.25 + Math.sin(t * (2 + full * 8)) * 0.05)
  for (let i = 0; i < 4; i++) {
    const [a, b] = [i * 0.19 * s, (i + 1) * 0.19 * s]
    const [ha, hb] = [(0.17 - i * 0.02) * s, (0.15 - i * 0.02) * s]
    path(g, [a, -ha], [b, -hb], [b, hb], [a, ha])
    g.closePath()
    both(g, i % 2 === 0 ? "#ef4f5f" : "#ffffff", s * 0.035)
  }
  g.restore()
}
/** Which way the wind will take things: an arrow that fills its own box and touches no edge of it. */
export type Way = "left" | "right" | "down" | "up"
export function drawWay(g: G, s: number, way: Way, color = "#4db4f2"): void {
  g.save()
  g.translate(s / 2, s / 2)
  g.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[way])
  // Nothing past 0.44 of the box from its middle, the rim's half counted.
  path(g, [-s * 0.4, -s * 0.13], [0, -s * 0.13], [0, -s * 0.36], [s * 0.4, 0], [0, s * 0.36], [0, s * 0.13], [-s * 0.4, s * 0.13])
  g.closePath()
  both(g, color, s * 0.08)
  g.restore()
}
