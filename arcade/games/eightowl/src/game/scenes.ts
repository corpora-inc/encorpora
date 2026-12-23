// The twelve places, the lights that hang over the table, and the marks on
// the buttons. Each place is one far shape, one near shape and one thing that
// drifts, in its own three colors.

import { CREAM, dot, type G, INK, oval, slab } from "./cards.ts"
import type { Box } from "../card-table/index.ts"

type Scene = { readonly high: string; readonly low: string; readonly far: string; readonly near: string; readonly wood: string; readonly drift: "firefly" | "leaf" | "snow" | "spark" | "seed" | "note" }
export const SCENES: readonly Scene[] = [
  { high: "#16243f", low: "#2f5560", far: "#21413f", near: "#142c2e", wood: "#8a5f38", drift: "firefly" },
  { high: "#1d1f44", low: "#6a4168", far: "#38305a", near: "#1f3a33", wood: "#7a5a3c", drift: "leaf" },
  { high: "#132b3c", low: "#2b6a6c", far: "#5b6470", near: "#38424f", wood: "#6f6a62", drift: "firefly" },
  { high: "#10223f", low: "#3b6f94", far: "#1f4a68", near: "#5b4330", wood: "#94704a", drift: "firefly" },
  { high: "#2a2352", low: "#b06a6a", far: "#5c4a74", near: "#3c5a34", wood: "#a07238", drift: "seed" },
  { high: "#1c1620", low: "#7a3324", far: "#3a2630", near: "#251a22", wood: "#5f4a44", drift: "spark" },
  { high: "#241b36", low: "#5c4270", far: "#4a2f3a", near: "#33202a", wood: "#8c5a3a", drift: "seed" },
  { high: "#2b2440", low: "#c08038", far: "#6b4a3c", near: "#43301f", wood: "#b07c34", drift: "firefly" },
  { high: "#0f1a2c", low: "#23525c", far: "#2f5f70", near: "#16283a", wood: "#56636c", drift: "spark" },
  { high: "#1a2a50", low: "#7fa3c8", far: "#b9cde2", near: "#e6eef6", wood: "#6f7f98", drift: "snow" },
  { high: "#2b1238", low: "#9c3a5c", far: "#5a2048", near: "#3b1430", wood: "#7c3a3c", drift: "note" },
  { high: "#0d1430", low: "#4a4f84", far: "#2f3560", near: "#1c2044", wood: "#5a5470", drift: "snow" },
]

/** Between two colors, 0 to 1. */
export function mix(a: string, b: string, t: number): string {
  const at = (c: string, i: number) => Number.parseInt(c.slice(1 + i * 2, 3 + i * 2), 16)
  return `#${[0, 1, 2].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t).toString(16).padStart(2, "0")).join("")}`
}
/** A fixed scatter: the same place is the same each time. */
const spot = (i: number, k: number): number => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Everything of a place that stands still. `day`: the light scheme, an hour earlier. */
export function drawPlace(g: G, place: number, w: number, h: number, table: Box, day: boolean): void {
  const s = SCENES[place] as Scene
  const sky = (c: string) => (day ? mix(c, "#f2c79a", 0.34) : c)
  const air = g.createLinearGradient(0, 0, 0, h * 0.7)
  air.addColorStop(0, sky(s.high))
  air.addColorStop(1, sky(s.low))
  g.fillStyle = air
  g.fillRect(0, 0, w, h)
  const line = table.y + table.h * 0.35
  const u = Math.min(w, h)
  const far = day ? mix(s.far, s.low, 0.25) : s.far
  if (![5, 6, 8].includes(place)) for (let i = 0; i < 40; i++) dot(g, spot(i, 1) * w, spot(i, 2) * line * 0.8, 0.7 + spot(i, 3) * 1.4, "rgba(255,246,214,0.7)")
  g.fillStyle = far
  g.strokeStyle = far
  g.lineCap = g.lineJoin = "round"
  const row = (n: number, draw: (x: number, i: number) => void) => {
    for (let i = 0; i < n; i++) draw(((i + 0.5 + (spot(i, 9) - 0.5) * 0.4) / n) * w, i)
  }
  switch (place) {
    case 0:
      row(9, (x, i) => {
        const k = u * (0.05 + spot(i, 4) * 0.03)
        g.fillRect(x - k / 2, 0, k, line)
        oval(g, x, -u * 0.02, k * 4, u * 0.13, far)
      })
      break
    case 1:
      row(14, (x, i) => dot(g, x, line, u * (0.12 + spot(i, 4) * 0.12), far))
      break
    case 2:
      for (let j = 0; j < 6; j++) row(8, (x, i) => {
        slab(g, x + (j % 2) * (w / 16) - w / 17, line - (j + 1) * u * 0.07, w / 8.6, u * 0.06, 6)
        g.fillStyle = mix(far, s.high, spot(i, j) * 0.4)
        g.fill()
      })
      break
    case 3:
      for (let j = 0; j < 7; j++) row(6, (x, i) => {
        g.lineWidth = 3
        g.beginPath()
        g.moveTo(x + spot(i, j) * 40 - w * 0.05, line * (0.5 + j * 0.08))
        g.lineTo(x + spot(i, j) * 40 + w * 0.05, line * (0.5 + j * 0.08))
        g.stroke()
      })
      break
    case 4:
      oval(g, w * 0.2, line, w * 0.5, u * 0.24, far)
      oval(g, w * 0.85, line, w * 0.5, u * 0.17, far)
      break
    case 5:
    case 6:
    case 10:
      g.lineWidth = u * 0.045
      for (const x of [0.04, 0.5, 0.96]) {
        g.beginPath()
        g.moveTo(w * x, 0)
        g.lineTo(w * x, line)
        g.stroke()
      }
      g.beginPath()
      g.moveTo(0, u * 0.17)
      g.lineTo(w, u * 0.17)
      g.stroke()
      if (place === 6) row(22, (x, i) => {
        g.fillStyle = ["#7a4a4a", "#4a6a6a", "#8a6a3a", "#5a4a7a"][i % 4] as string
        g.fillRect(x - w / 60, line - u * (0.16 + spot(i, 5) * 0.05), w / 34, u * 0.22)
      })
      if (place === 10) row(12, (x, i) => {
        g.beginPath()
        g.moveTo(x - w / 26, u * 0.18)
        g.lineTo(x + w / 26, u * 0.18)
        g.lineTo(x, u * 0.27)
        g.closePath()
        g.fillStyle = ["#e8a83a", "#c94a5a", "#4a9a8a"][i % 3] as string
        g.fill()
      })
      break
    case 7:
      row(4, (x) => {
        for (let j = 0; j < 5; j++) oval(g, x, line - j * u * 0.06, u * (0.15 - j * 0.022), u * 0.045, mix("#d99a3a", far, 0.45 + j * 0.05))
        dot(g, x, line - u * 0.02, u * 0.03, INK)
      })
      break
    case 8:
      row(10, (x, i) => {
        const k = u * (0.09 + spot(i, 4) * 0.16)
        const up = i % 2 === 0
        g.beginPath()
        g.moveTo(x - k * 0.3, up ? 0 : line)
        g.lineTo(x, up ? k * 1.5 : line - k)
        g.lineTo(x + k * 0.3, up ? 0 : line)
        g.closePath()
        g.fillStyle = up ? far : "#5fc0c4"
        g.fill()
      })
      break
    case 9:
      row(9, (x, i) => {
        const k = u * (0.09 + spot(i, 4) * 0.07)
        for (let j = 0; j < 3; j++) {
          g.beginPath()
          g.moveTo(x - k * (0.8 - j * 0.2), line - j * k * 0.55)
          g.lineTo(x, line - k - j * k * 0.55)
          g.lineTo(x + k * (0.8 - j * 0.2), line - j * k * 0.55)
          g.closePath()
          g.fillStyle = mix("#5f7fa4", far, 0.3 + j * 0.25)
          g.fill()
        }
      })
      break
    default:
      // Bells in their arches.
      row(5, (x) => {
        g.fillStyle = far
        g.beginPath()
        g.moveTo(x - w * 0.075, line)
        g.lineTo(x - w * 0.075, u * 0.2)
        g.arc(x, u * 0.2, w * 0.075, Math.PI, 0)
        g.lineTo(x + w * 0.075, line)
        g.closePath()
        g.fill()
        const k = w * 0.036
        g.beginPath()
        g.moveTo(x - k, u * 0.24)
        g.quadraticCurveTo(x - k * 0.7, u * 0.24 - k * 2, x, u * 0.24 - k * 2)
        g.quadraticCurveTo(x + k * 0.7, u * 0.24 - k * 2, x + k, u * 0.24)
        g.closePath()
        g.fillStyle = "#c79a4a"
        g.fill()
      })
  }
  // The near ground, and the table: a round slice of wood.
  g.fillStyle = day ? mix(s.near, s.low, 0.2) : s.near
  g.beginPath()
  g.moveTo(0, line)
  for (let i = 0; i <= 12; i++) g.lineTo((i / 12) * w, line - (i % 2) * u * 0.02)
  g.lineTo(w, h)
  g.lineTo(0, h)
  g.closePath()
  g.fill()
  const [cx, cy, rx, ry] = [table.x + table.w / 2, table.y + table.h / 2, table.w * 0.52, table.h * 0.56]
  oval(g, cx, cy + table.h * 0.09, rx, ry, mix(s.wood, "#000000", 0.5))
  oval(g, cx, cy, rx, ry, s.wood)
  g.strokeStyle = INK
  g.lineWidth = 2.5
  g.stroke()
  g.strokeStyle = mix(s.wood, "#000000", 0.16)
  g.lineWidth = 2
  for (const k of [0.9, 0.72, 0.52, 0.34]) {
    oval(g, cx, cy, rx * k, ry * k)
    g.stroke()
  }
}

/** What moves in the air of a place, by the clock alone. */
export function drawDrift(g: G, place: number, w: number, h: number, t: number, calm: boolean, share: number): void {
  const { drift } = SCENES[place] as Scene
  const n = Math.round((calm ? 5 : 15) * share)
  const now = calm ? 0 : t
  for (let i = 0; i < n; i++) {
    const a = spot(i, 21)
    const b = spot(i, 22)
    const down = drift === "snow" || drift === "leaf" || drift === "seed"
    const y = down ? ((b * h + now * (9 + a * 12)) % (h * 0.8)) : drift === "spark" ? h * 0.6 - ((b * h + now * (14 + a * 20)) % (h * 0.6)) : h * (0.08 + b * 0.5) + Math.sin(now * (0.3 + a) + i) * 14
    const x = a * w + Math.sin(now * (0.25 + b * 0.4) + i * 2) * 22
    g.save()
    g.translate(x, y)
    if (drift === "firefly" || drift === "spark") {
      g.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(now * (0.8 + b) + i * 1.7))
      dot(g, 0, 0, 5, "rgba(255,226,120,0.25)")
      dot(g, 0, 0, 2, drift === "spark" ? "#ff9a4a" : "#fff0a0")
    } else if (drift === "snow") dot(g, 0, 0, 1.4 + b * 2, "rgba(255,255,255,0.85)")
    else if (drift === "leaf") oval(g, 0, 0, 5, 2.6, i % 2 ? "#c9743a" : "#d8a83a", now * (0.5 + a) + i)
    else if (drift === "seed") {
      g.strokeStyle = "rgba(255,248,226,0.75)"
      g.lineWidth = 1.2
      for (const k of [-0.7, 0, 0.7]) {
        g.beginPath()
        g.moveTo(0, 5)
        g.lineTo(Math.sin(k) * 6, 5 - Math.cos(k) * 7)
        g.stroke()
      }
    } else {
      g.fillStyle = g.strokeStyle = "rgba(255,220,160,0.7)"
      oval(g, 0, 0, 3.4, 2.6, "rgba(255,220,160,0.7)", -0.4)
      g.lineWidth = 1.6
      g.beginPath()
      g.moveTo(3, -1)
      g.lineTo(3, -12)
      g.lineTo(8, -9)
      g.stroke()
    }
    g.restore()
  }
}

/** The light over the table, hung from above 0, 0. `t` moves it. */
export function drawLight(g: G, id: string, r: number, t: number): void {
  const glow = 0.85 + 0.15 * Math.sin(t * 2.3) * Math.sin(t * 1.1)
  const halo = (color: string, k = 1) => {
    for (const s of [3, 2.2, 1.5]) {
      g.globalAlpha = 0.1 * glow
      dot(g, 0, 0, r * s * k, color)
    }
    g.globalAlpha = 1
  }
  g.save()
  g.rotate(Math.sin(t * 0.7) * 0.05)
  g.strokeStyle = INK
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(0, -r * 5)
  g.lineTo(0, -r)
  g.stroke()
  switch (id) {
    case "firefly":
      halo("#eaff8a")
      slab(g, -r * 0.7, -r * 0.9, r * 1.4, r * 1.8, r * 0.4)
      g.fillStyle = "rgba(210,235,220,0.35)"
      g.fill()
      g.stroke()
      for (let i = 0; i < 5; i++) dot(g, Math.sin(t * (0.6 + i * 0.13) + i * 2) * r * 0.45, Math.cos(t * (0.5 + i * 0.11) + i) * r * 0.6, r * 0.13, "#f4ff9a")
      break
    case "lantern":
      halo("#ffb45a")
      slab(g, -r * 0.62, -r * 0.8, r * 1.24, r * 1.6, r * 0.12)
      g.fillStyle = "#ffcf7a"
      g.fill()
      g.stroke()
      g.beginPath()
      g.moveTo(0, -r * 0.8)
      g.lineTo(0, r * 0.8)
      g.moveTo(-r * 0.62, 0)
      g.lineTo(r * 0.62, 0)
      g.stroke()
      break
    case "acorn":
      halo("#ffd27a")
      oval(g, 0, r * 0.3, r * 0.6, r * 0.75, "#ffdf8a")
      g.stroke()
      g.beginPath()
      g.arc(0, -r * 0.1, r * 0.85, Math.PI, 0)
      g.closePath()
      g.fillStyle = "#7a4a22"
      g.fill()
      g.stroke()
      break
    case "shell":
      halo("#ffc8a0")
      dot(g, 0, 0, r * 0.9, "#ffd8b4")
      g.stroke()
      g.beginPath()
      for (let a = 0; a < 14; a += 0.3) g.lineTo(Math.cos(a) * r * a * 0.06, Math.sin(a) * r * a * 0.06)
      g.stroke()
      break
    case "moonlamp":
      halo("#fff4c4", 1.2)
      dot(g, 0, 0, r, "#fff3c0")
      g.stroke()
      for (const [x, y, k] of [[-0.3, -0.2, 0.2], [0.35, 0.1, 0.15], [-0.05, 0.45, 0.13]] as const) dot(g, x * r, y * r, k * r, "#ecd890")
      break
    case "chimes":
      halo("#a8f0ff")
      for (let i = -2; i <= 2; i++) {
        const x = i * r * 0.42 + Math.sin(t * 1.3 + i) * 1.5
        g.beginPath()
        g.moveTo(i * r * 0.42, -r)
        g.lineTo(x, r * 0.1)
        g.stroke()
        oval(g, x, r * 0.35 + (i % 2) * r * 0.25, r * 0.16, r * 0.34, ["#8fe0ff", "#ffd0f0", "#d0ffd8"][Math.abs(i)] as string)
        g.stroke()
      }
      break
    case "comet":
      halo("#c8b8ff", 1.1)
      for (let i = 0; i < 3; i++) {
        g.beginPath()
        g.moveTo(-r * 0.3, (i - 1) * r * 0.35)
        g.quadraticCurveTo(-r * 1.4, (i - 1) * r * 0.5 - r * 0.2, -r * 2.1, (i - 1) * r * 0.8 - r * 0.6 + Math.sin(t * 2 + i) * 3)
        g.strokeStyle = ["#8fd0ff", "#ffffff", "#ffb0e0"][i] as string
        g.lineWidth = 4
        g.stroke()
      }
      dot(g, 0, 0, r * 0.62, "#ffffff")
      g.strokeStyle = INK
      g.lineWidth = 2
      g.stroke()
      break
    default:
      halo("#ffcf6a")
      slab(g, -r * 0.3, -r * 0.1, r * 0.6, r, r * 0.08)
      g.fillStyle = CREAM
      g.fill()
      g.stroke()
      g.beginPath()
      g.moveTo(0, -r * 0.95)
      g.quadraticCurveTo(r * 0.4 * glow, -r * 0.3, 0, -r * 0.12)
      g.quadraticCurveTo(-r * 0.4 * glow, -r * 0.3, 0, -r * 0.95)
      g.fillStyle = "#ff9a2e"
      g.fill()
  }
  g.restore()
}

export type Mark = "play" | "close" | "menu" | "home" | "again" | "hint" | "lock" | "nest" | "check" | "clock" | "places" | "keeps" | "looks" | "trophy" | "round"
/** A small mark in an s × s box. */
export function drawMark(g: G, name: Mark, s: number, color: string): void {
  g.scale(s / 24, s / 24)
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = 2.6
  g.lineCap = g.lineJoin = "round"
  const line = (...pts: readonly (readonly [number, number])[]) => {
    g.beginPath()
    for (const [x, y] of pts) g.lineTo(x, y)
  }
  switch (name) {
    case "play":
      line([7, 4], [20, 12], [7, 20])
      g.closePath()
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
        line([5, y], [19, y])
        g.stroke()
      }
      break
    case "home":
      // A hole in a tree.
      line([5, 21], [6, 3], [18, 3], [19, 21])
      g.stroke()
      dot(g, 12, 11, 4, color)
      break
    case "again":
      g.beginPath()
      g.arc(12, 13, 7, -0.6, 4.4)
      g.stroke()
      line([13, 2.6], [18.6, 7.6], [12, 10.4])
      g.stroke()
      break
    case "hint":
      // An open eye.
      g.beginPath()
      g.moveTo(2.5, 12)
      g.quadraticCurveTo(12, 1.5, 21.5, 12)
      g.quadraticCurveTo(12, 22.5, 2.5, 12)
      g.closePath()
      g.stroke()
      dot(g, 12, 12, 3.8, color)
      break
    case "lock":
      slab(g, 5, 11, 14, 10, 2)
      g.fill()
      g.beginPath()
      g.arc(12, 11, 4.4, Math.PI, 0)
      g.stroke()
      break
    case "nest":
      for (const [y, k] of [[14, 9], [17, 7.6], [20, 5]] as const) {
        g.beginPath()
        g.moveTo(12 - k, y)
        g.quadraticCurveTo(12, y + 4, 12 + k, y)
        g.stroke()
      }
      oval(g, 9, 9.6, 3, 4, color, -0.2)
      oval(g, 15, 9.6, 3, 4, color, 0.2)
      break
    case "check":
      line([5, 13], [10, 18], [19, 6])
      g.stroke()
      break
    case "clock":
      dot(g, 12, 12, 8.5)
      g.stroke()
      line([12, 7], [12, 12], [15.5, 14])
      g.stroke()
      break
    case "places":
      // A path to a hill.
      line([2, 20], [9, 7], [14, 15], [17, 10], [22, 20])
      g.closePath()
      g.stroke()
      dot(g, 18, 4.6, 2, color)
      break
    case "keeps":
      slab(g, 3, 5, 18, 15, 2)
      g.stroke()
      line([3, 12.5], [21, 12.5])
      g.stroke()
      dot(g, 8, 9, 1.8, color)
      dot(g, 15.5, 16.4, 1.8, color)
      break
    case "looks":
      for (const [x, a] of [[8, -0.25], [15.5, 0.2]] as const) {
        g.save()
        g.translate(x, 12)
        g.rotate(a)
        slab(g, -5, -7.5, 10, 15, 2)
        g.stroke()
        dot(g, 0, 0, 2, color)
        g.restore()
      }
      break
    case "trophy":
      // An empty wing, up.
      g.beginPath()
      g.moveTo(3, 19)
      g.quadraticCurveTo(4, 5, 21, 3)
      g.quadraticCurveTo(20, 9, 15, 10)
      g.quadraticCurveTo(16, 14, 11, 14)
      g.quadraticCurveTo(10, 19, 3, 19)
      g.closePath()
      g.fill()
      break
    case "round":
      slab(g, 6, 3, 12, 18, 2.4)
      g.stroke()
      dot(g, 12, 12, 3, color)
      break
  }
}

// ─── Keepsakes ───────────────────────────────────────────────────────────────
//
// Each a few cuts of paper in a 24-box:
//   o x y r color          a round one
//   e x y rx ry color      an oval
//   p color x y x y ...    cut with straight sides
//   s color w x y x y ...  a line

const KEEPS: readonly (readonly [string, string, string])[] = [
  ["o 12 13 7 #fff3d8;o 8 9 3.4 #fff8e8;o 16 9 3.4 #fff8e8;o 7 16 3 #fff8e8;o 17 16 3 #fff8e8", "e 12 14 7 7.5 #cfe6ea;p #fbf1da 4 12 7 8 10 12 13 8 16 12 20 8 20 3 4 3;s #1f2438 1.4 5 13 8 10 11 13 14 10 17 13 19 11", "o 12 12 8.5 #d9483a;o 12 12 5.6 #f0705a;o 10 10 1.2 #1f2438;o 14 10 1.2 #1f2438;o 10 14 1.2 #1f2438;o 14 14 1.2 #1f2438"],
  ["p #7a9a4a 3 20 8 14 12 3 14 14 21 20 12 17;s #4a6a2a 1.4 12 5 12 18", "o 9 14 4.4 #6a2a7a;o 15 15 4.4 #7f3a92;o 12 9 4.4 #8f4aa2;s #4a7a3a 2 12 6 15 2", "p #c9743a 12 2 16 8 21 9 17 13 18 19 12 17 6 19 7 13 3 9 8 8;s #7a3a1a 1.4 12 6 12 22"],
  ["o 12 12 8 #1f2438;o 9 9 2.2 #ffffff", "o 12 12 8 #2a9ab0;o 12 12 3 #fbf1da;s #ffffff 1.6 7 9 9 7", "e 12 14 8 7 #d9382a;o 12 6 3.6 #1f2438;s #1f2438 1.6 12 8 12 21;o 8 12 1.6 #1f2438;o 16 12 1.6 #1f2438;o 8.6 17 1.4 #1f2438;o 15.4 17 1.4 #1f2438"],
  ["p #f3b8a0 12 21 2 9 6 4 12 3 18 4 22 9;s #b06a5a 1.4 12 20 6 6;s #b06a5a 1.4 12 20 12 4;s #b06a5a 1.4 12 20 18 6", "s #c9a86a 3.4 3 8 14 8 19 13 14 18 8 14 12 9 21 16", "e 11 12 7.5 4.6 #5aa0c0;p #3f7f9f 17 12 22 7 22 17;o 7 11 1.2 #1f2438;s #cfe8f2 1.2 11 9 13 12 11 15"],
  ["e 12 12 5 9 #f0a0b8;s #c86a88 1.4 12 5 12 19", "e 12 13 5 7 #7a5a2a;s #a8843a 1.4 10 8 10 18;s #a8843a 1.4 14 8 14 18;s #6a9a4a 1.8 12 6 12 2", "p #6f8fd0 6 17 7 8 12 4 17 8 18 17;s #4f6fb0 1.8 5 17.5 19 17.5;o 12 20 2 #ffd46e;s #4a8a4a 2 12 4 15 1"],
  ["p #3a3438 5 16 8 8 14 5 20 11 17 19 9 20;p #ff8a3a 10 14 12 10 15 13 13 16", "s #9aa0ac 3.4 12 6 12 21;s #7a808c 4 7 5 17 5", "e 11 15 7.5 6 #5a6470;s #5a6470 2.6 17 13 22 9;s #3a424c 2.2 6 9 11 4 16 9;o 11 8.6 1.8 #ffcf4a"],
  ["p #2a3a7a 7 21 5 11 9 9 9 4 15 4 15 9 19 11 17 21;s #fbf1da 1.8 8 15 16 15", "p #fbf1da 5 3 16 3 20 7 20 21 5 21;s #7a6a5a 1.4 8 9 16 9;s #7a6a5a 1.4 8 13 17 13;s #7a6a5a 1.4 8 17 14 17", "o 7 8 5 #d9a53a;o 7 8 2 #fbf1da;s #d9a53a 2.8 10.5 11.5 20 21;s #d9a53a 2.4 16 17 19 14"],
  ["o 8 9 4.4 #4f9a4a;o 16 9 4.4 #4f9a4a;o 12 15.5 4.4 #5fae56;s #3a7a3a 1.8 12 13 15 22", "e 12 13 6 8.6 #8a5a2e;s #5a3618 1.4 7 9 17 9;s #5a3618 1.4 6.4 13 17.6 13;s #5a3618 1.4 7.4 17 16.6 17", "p #e8a82a 5 9 19 9 18 21 6 21;p #fbf1da 4 5 20 5 20 9 4 9;p #ffd46e 8 9 11 9 10 15 8.6 15"],
  ["e 12 14 8.5 5.6 #8a929c;e 10 12 3 1.4 #b8c0ca", "p #8fe8dc 12 2 17 8 15 21 9 21 7 8;s #4fb0a4 1.4 12 3 12 20;s #4fb0a4 1.4 7 8 17 8", "p #ffcf4a 12 1 14 9 22 7 16 13 21 20 12 16 4 21 8 13 2 8 10 9"],
  ["e 12 5 6 2 #c08a4a;e 12 19 6 2 #c08a4a;p #dfe6f4 8 6 16 6 15 18 9 18;s #8fa0c0 1.2 8 10 16 9;s #8fa0c0 1.2 8.6 14 15.6 13", "s #6fb8f0 2 12 2 12 22;s #6fb8f0 2 3.4 7 20.6 17;s #6fb8f0 2 20.6 7 3.4 17;o 12 12 2.4 #ffffff", "e 12 9 6.4 7.4 #cfeafa;s #7a5aa0 2.2 12 17 12 23;s #ffffff 1.8 9 9 12 5"],
  ["p #e85a8a 12 11 3 5 3 17;p #e85a8a 12 11 21 5 21 17;o 12 11 2.8 #b03a64;s #e85a8a 2.4 12 12 9 21;s #e85a8a 2.4 12 12 15 21", "p #ffb84a 12 20 2 10 6 5 12 3 18 5 22 10;s #b0702a 1.3 12 20 7 5;s #b0702a 1.3 12 20 12 3;s #b0702a 1.3 12 20 17 5", "p #7a8aa8 12 20 2 13 5 9 12 12 19 9 22 13;o 12 9.6 5 #fff4ea;o 10.4 8 1.4 #ffffff"],
  ["o 12 14 7 #ffcf4a;o 12 14 4.2 #33405f;p #8ff0ff 9 6 12 2 15 6 12 9", "p #fff0a8 12 1 14.6 9 23 9 16.4 14 19 22 12 17 5 22 7.6 14 1 9 9.4 9", "p #ffcf4a 3 19 2 7 8 12 12 3 16 12 22 7 21 19;o 12 15 1.8 #d9382a;o 7 15.6 1.4 #3b479c;o 17 15.6 1.4 #0d6e63"],
]
export function drawKeep(g: G, owl: number, k: number, s: number): void {
  g.save()
  g.scale(s / 24, s / 24)
  g.lineJoin = g.lineCap = "round"
  for (const part of ((KEEPS[owl] as readonly string[])[k] as string).split(";")) {
    const [kind, ...rest] = part.split(" ")
    const cut = (at: number) => {
      g.beginPath()
      for (let i = at; i < rest.length; i += 2) g.lineTo(Number(rest[i]), Number(rest[i + 1]))
    }
    g.strokeStyle = INK
    g.lineWidth = 1.1
    if (kind === "o") {
      dot(g, Number(rest[0]), Number(rest[1]), Number(rest[2]), rest[3] as string)
      g.stroke()
    } else if (kind === "e") {
      oval(g, Number(rest[0]), Number(rest[1]), Number(rest[2]), Number(rest[3]), rest[4] as string)
      g.stroke()
    } else if (kind === "p") {
      cut(1)
      g.closePath()
      g.fillStyle = rest[0] as string
      g.fill()
      g.stroke()
    } else {
      cut(2)
      g.strokeStyle = rest[0] as string
      g.lineWidth = Number(rest[1])
      g.stroke()
    }
  }
  g.restore()
}
/** The same turned to gold: on a sunburst, with a glint that goes round. */
export function drawGilt(g: G, owl: number, k: number, s: number, t: number): void {
  g.save()
  g.translate(s / 2, s / 2)
  g.save()
  g.rotate(t * 0.25)
  g.beginPath()
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    g.lineTo(Math.cos(a) * s * (i % 2 ? 0.4 : 0.5), Math.sin(a) * s * (i % 2 ? 0.4 : 0.5))
  }
  g.closePath()
  g.fillStyle = "#ffcf4a"
  g.fill()
  g.lineWidth = s * 0.03
  g.strokeStyle = "#a96f0c"
  g.stroke()
  g.restore()
  dot(g, 0, 0, s * 0.36, "#fff0b8")
  g.save()
  g.translate(-s * 0.31, -s * 0.31)
  drawKeep(g, owl, k, s * 0.62)
  g.restore()
  const a = t * 1.3 + owl
  dot(g, Math.cos(a) * s * 0.4, Math.sin(a) * s * 0.4, s * 0.045, "#ffffff")
  g.restore()
}
export const KEEP_ART = KEEPS
