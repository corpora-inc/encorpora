// The garden's plants, drawn from what each is: a kind of flower, its
// colours, and how far it has grown.

import type { Head, Plant, Stage } from "../core/plants.ts"
import { edgeOn, mix } from "./themes.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

/** One flower head, `r` across its middle, facing the reader. */
/** `edge`: drawn first, all of one colour and a little larger, where the petals would be lost on what is behind them. */
export function drawHead(g: G, head: Head, r: number, petal: string, heart: string, edge: string | null = null): void {
  if (edge) headIn(g, head, r, petal, heart, edge)
  headIn(g, head, r, petal, heart, null)
}
function headIn(g: G, head: Head, r: number, petal: string, heart: string, edge: string | null): void {
  const more = edge ? 0.055 : 0
  const dark = mix(petal, "#5a2a5a", 0.24)
  const light = mix(petal, "#ffffff", 0.42)
  const ring = (n: number, dist: number, a: number, b: number, c: string, turn = 0) => {
    g.fillStyle = edge ?? c
    for (let i = 0; i < n; i++) {
      const t = turn + (i / n) * TAU
      g.beginPath()
      g.ellipse(Math.cos(t) * dist * r, Math.sin(t) * dist * r, (a + more) * r, (b + more) * r, t, 0, TAU)
      g.fill()
    }
  }
  const dot = (x: number, y: number, s: number, c: string) => {
    g.fillStyle = edge ?? c
    g.beginPath()
    g.arc(x * r, y * r, (s + more) * r, 0, TAU)
    g.fill()
  }
  const shape = (c: string, draw: () => void) => {
    g.fillStyle = edge ?? c
    g.beginPath()
    draw()
    g.fill()
    if (!edge) return
    g.strokeStyle = edge
    g.lineWidth = more * 2 * r
    g.stroke()
  }
  switch (head) {
    case "daisy":
      ring(11, 0.58, 0.42, 0.17, dark, 0.14)
      ring(11, 0.56, 0.42, 0.17, petal)
      dot(0, 0, 0.32, heart)
      dot(-0.08, -0.09, 0.13, mix(heart, "#ffffff", 0.5))
      break
    case "sun":
      ring(15, 0.68, 0.36, 0.15, dark, 0.2)
      ring(15, 0.6, 0.38, 0.15, petal)
      dot(0, 0, 0.42, heart)
      for (let i = 0; i < 11; i++) dot(Math.cos(i * 2.4) * 0.1 * Math.sqrt(i), Math.sin(i * 2.4) * 0.1 * Math.sqrt(i), 0.045, mix(heart, "#ffffff", 0.35))
      break
    case "star":
      ring(5, 0.5, 0.52, 0.24, dark, -Math.PI / 2 + 0.6)
      ring(5, 0.5, 0.52, 0.25, petal, -Math.PI / 2)
      ring(5, 0.36, 0.26, 0.07, light, -Math.PI / 2)
      dot(0, 0, 0.2, heart)
      break
    case "lily":
      ring(3, 0.52, 0.56, 0.26, dark, Math.PI / 6)
      ring(3, 0.52, 0.56, 0.27, petal, -Math.PI / 2)
      ring(6, 0.34, 0.3, 0.05, light, -Math.PI / 2)
      for (let i = 0; i < 5; i++) dot(Math.cos((i / 5) * TAU) * 0.26, Math.sin((i / 5) * TAU) * 0.26, 0.06, heart)
      dot(0, 0, 0.1, heart)
      break
    case "rose":
      ring(5, 0.36, 0.5, 0.42, dark)
      ring(5, 0.28, 0.42, 0.36, petal, 0.6)
      dot(0.02, -0.02, 0.4, light)
      dot(-0.02, 0.03, 0.31, petal)
      dot(0.03, -0.02, 0.2, dark)
      dot(-0.01, 0.02, 0.1, heart)
      break
    case "puff":
      ring(9, 0.6, 0.28, 0.26, dark)
      ring(9, 0.42, 0.3, 0.28, petal, 0.3)
      ring(6, 0.2, 0.24, 0.22, light)
      dot(0, 0, 0.12, heart)
      break
    case "tulip":
    case "cup":
      shape(dark, () => {
        g.ellipse(0, -0.1 * r, 0.62 * r, 0.62 * r, 0, 0, TAU)
      })
      shape(petal, () => {
        const flare = head === "cup" ? 0.92 : 0.66
        g.moveTo(-flare * r, -0.62 * r)
        g.quadraticCurveTo(-0.36 * r, -0.5 * r, -0.3 * r, -0.3 * r)
        g.quadraticCurveTo(-0.16 * r, -0.76 * r, 0, -0.9 * r)
        g.quadraticCurveTo(0.16 * r, -0.76 * r, 0.3 * r, -0.3 * r)
        g.quadraticCurveTo(0.36 * r, -0.5 * r, flare * r, -0.62 * r)
        g.bezierCurveTo(0.9 * r, 0.2 * r, 0.5 * r, 0.62 * r, 0, 0.62 * r)
        g.bezierCurveTo(-0.5 * r, 0.62 * r, -0.9 * r, 0.2 * r, -flare * r, -0.62 * r)
      })
      shape(light, () => {
        g.ellipse(-0.3 * r, 0.02 * r, 0.12 * r, 0.32 * r, 0.25, 0, TAU)
      })
      if (head === "cup") for (const x of [-0.16, 0, 0.16]) dot(x, -0.5 - (x === 0 ? 0.1 : 0), 0.09, heart)
      break
    case "bell":
      shape(petal, () => {
        g.moveTo(0, -0.8 * r)
        g.bezierCurveTo(0.7 * r, -0.8 * r, 0.52 * r, 0.1 * r, 0.86 * r, 0.56 * r)
        g.quadraticCurveTo(0.56 * r, 0.42 * r, 0.42 * r, 0.7 * r)
        g.quadraticCurveTo(0.2 * r, 0.46 * r, 0, 0.72 * r)
        g.quadraticCurveTo(-0.2 * r, 0.46 * r, -0.42 * r, 0.7 * r)
        g.quadraticCurveTo(-0.56 * r, 0.42 * r, -0.86 * r, 0.56 * r)
        g.bezierCurveTo(-0.52 * r, 0.1 * r, -0.7 * r, -0.8 * r, 0, -0.8 * r)
      })
      shape(light, () => {
        g.ellipse(-0.28 * r, -0.2 * r, 0.1 * r, 0.36 * r, 0.2, 0, TAU)
      })
      dot(0, 0.72, 0.13, heart)
      break
    case "spire":
      for (let row = 0; row < 5; row++) {
        const w = 0.44 - row * 0.075
        for (const x of row === 4 ? [0] : [-w, 0, w]) {
          dot(x, 0.74 - row * 0.4 + (x === 0 ? 0.08 : 0), 0.24 - row * 0.02, row % 2 ? petal : dark)
          dot(x - 0.05, 0.68 - row * 0.4 + (x === 0 ? 0.08 : 0), 0.09, light)
        }
      }
      break
    case "berry":
      for (const [x, y] of [[-0.42, -0.1], [0.42, -0.1], [0, -0.34], [-0.22, 0.34], [0.24, 0.34], [0, 0.04]] as const) {
        dot(x, y, 0.32, dark)
        dot(x - 0.02, y - 0.03, 0.28, petal)
        dot(x - 0.1, y - 0.12, 0.08, heart)
      }
      break
    case "fan":
      for (let i = 0; i < 7; i++) {
        const t = -Math.PI + (i / 6) * Math.PI
        g.save()
        g.translate(0, 0.4 * r)
        g.rotate(t)
        g.fillStyle = edge ?? (i % 2 ? petal : dark)
        g.beginPath()
        g.ellipse(0.62 * r, 0, (0.6 + more) * r, (0.19 + more) * r, 0, 0, TAU)
        g.fill()
        g.fillStyle = edge ?? light
        g.beginPath()
        g.ellipse(0.98 * r, 0, 0.12 * r, 0.08 * r, 0, 0, TAU)
        g.fill()
        g.restore()
      }
      dot(0, 0.4, 0.2, heart)
      break
  }
}

/** A whole plant standing at x, y (its foot), `h` tall when grand. Stage 0 is a mound with a seed in it. */
export function drawPlant(g: G, plant: Plant, x: number, y: number, h: number, stage: Stage, t = 0, soil = "#8a6242", on?: string): void {
  const edge = on ? edgeOn(on, plant.petal, plant.heart) : null
  g.save()
  g.translate(x, y)
  g.lineCap = "round"
  g.fillStyle = soil
  g.beginPath()
  g.ellipse(0, 0, h * 0.3, h * 0.075, 0, 0, TAU)
  g.fill()
  g.fillStyle = mix(soil.startsWith("#") ? soil : "#8a6242", "#ffffff", 0.16)
  g.beginPath()
  g.ellipse(-h * 0.04, -h * 0.015, h * 0.2, h * 0.035, 0, 0, TAU)
  g.fill()
  if (stage === 0) {
    g.restore()
    return
  }
  const sway = Math.sin(t * 1.4 + x) * 0.025
  const stem = (dx: number, tall: number, bend: number, headR: number, bud: boolean) => {
    const tx = dx + bend + sway * tall * 2
    const ty = -tall
    g.strokeStyle = plant.leaf
    g.lineWidth = Math.max(1.5, h * 0.034)
    g.beginPath()
    g.moveTo(dx * 0.35, -h * 0.01)
    g.quadraticCurveTo(dx * 0.6, -tall * 0.6, tx, ty)
    g.stroke()
    g.save()
    g.translate(tx, ty)
    g.rotate(bend / h + sway)
    if (bud) {
      g.fillStyle = plant.petal
      g.beginPath()
      g.ellipse(0, -headR * 0.45, headR * 0.5, headR * 0.78, 0, 0, TAU)
      g.fill()
      g.fillStyle = plant.leaf
      g.beginPath()
      g.moveTo(-headR * 0.56, -headR * 0.5)
      g.quadraticCurveTo(-headR * 0.5, headR * 0.45, 0, headR * 0.45)
      g.quadraticCurveTo(headR * 0.5, headR * 0.45, headR * 0.56, -headR * 0.5)
      g.quadraticCurveTo(headR * 0.2, headR * 0.02, 0, -headR * 0.1)
      g.quadraticCurveTo(-headR * 0.2, headR * 0.02, -headR * 0.56, -headR * 0.5)
      g.fill()
    } else drawHead(g, plant.head, headR, plant.petal, plant.heart, edge)
    g.restore()
  }
  const leaf = (lx: number, ly: number, len: number, a: number) => {
    g.save()
    g.translate(lx, ly)
    g.rotate(a + sway * 2)
    g.fillStyle = plant.leaf
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(len * 0.45, -len * 0.42, len, -len * 0.05)
    g.quadraticCurveTo(len * 0.5, len * 0.24, 0, 0)
    g.fill()
    g.strokeStyle = mix(plant.leaf, "#ffffff", 0.3)
    g.lineWidth = Math.max(0.7, h * 0.011)
    g.beginPath()
    g.moveTo(len * 0.12, -len * 0.03)
    g.lineTo(len * 0.8, -len * 0.06)
    g.stroke()
    g.restore()
  }
  if (stage === 1) {
    leaf(0, -h * 0.06, h * 0.26, -0.5)
    leaf(0, -h * 0.06, h * 0.26, Math.PI + 0.5)
    stem(0, h * 0.44, h * 0.02, h * 0.15, true)
  } else if (stage === 2) {
    leaf(0, -h * 0.1, h * 0.33, -0.45)
    leaf(0, -h * 0.16, h * 0.3, Math.PI + 0.5)
    stem(0, h * 0.66, h * 0.02, h * 0.23, false)
  } else {
    stem(-h * 0.2, h * 0.5, -h * 0.08, h * 0.16, false)
    stem(h * 0.2, h * 0.46, h * 0.09, h * 0.16, false)
    leaf(0, -h * 0.08, h * 0.4, -0.3)
    leaf(0, -h * 0.1, h * 0.38, Math.PI + 0.35)
    leaf(0, -h * 0.26, h * 0.26, -0.75)
    stem(0, h * 0.76, 0, h * 0.24, false)
    if (stage === 4) {
      // Golden: dew that catches the light.
      g.fillStyle = "#ffd84d"
      for (const [sx, sy, s] of [[-0.34, -0.78, 0.075], [0.35, -0.72, 0.06], [0.3, -0.16, 0.05], [-0.38, -0.24, 0.05], [0.05, -1, 0.05]] as const) {
        const k = s * h * (0.85 + 0.15 * Math.sin(t * 3 + sx * 9))
        g.beginPath()
        g.moveTo(sx * h, sy * h - k)
        g.quadraticCurveTo(sx * h, sy * h, sx * h + k, sy * h)
        g.quadraticCurveTo(sx * h, sy * h, sx * h, sy * h + k)
        g.quadraticCurveTo(sx * h, sy * h, sx * h - k, sy * h)
        g.quadraticCurveTo(sx * h, sy * h, sx * h, sy * h - k)
        g.fill()
      }
    }
  }
  g.restore()
}

/** A patch of clover at a bed's foot, for boards finished with a great deal of help: one, and up to seven, however many there have been. */
export const CLOVERS_SEEN = 7
/** Where each stands from the plant's foot, by its own height: out where they are seen first, then in between. */
const STANDS = [-1.3, 1.3, -0.8, 0.85, -1.62, 1.62, -0.3]
export function drawClover(g: G, x: number, y: number, s: number, count: number, t = 0, alone = false): void {
  const n = Math.min(CLOVERS_SEEN, count)
  for (let i = 0; i < n; i++) {
    const k = s * (0.8 + ((i * 7) % 5) * 0.08)
    const px = x + (alone ? 0 : (STANDS[i] as number) * s)
    const sway = Math.sin(t * 1.6 + i) * 0.06
    g.save()
    g.translate(px, y)
    g.rotate(sway)
    g.strokeStyle = "#2f7d44"
    g.lineWidth = k * 0.1
    g.lineCap = "round"
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, -k * 0.6)
    g.stroke()
    for (const [color, r] of [["#1f6b3b", 0.27], ["#4fbf6c", 0.22]] as const) {
      g.fillStyle = color
      for (const a of [-Math.PI / 2, Math.PI * 0.12, Math.PI * 0.88]) {
        g.beginPath()
        g.arc(Math.cos(a) * k * 0.24, -k * 0.72 + Math.sin(a) * k * 0.24, k * r, 0, TAU)
        g.fill()
      }
    }
    g.restore()
  }
}
