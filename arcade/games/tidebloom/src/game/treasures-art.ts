// The cove's treasures, drawn in code. Each stands on the sand at cx, foot,
// about r in half its height.

import type { TreasureKey } from "../core/treasures.ts"

type Ctx = CanvasRenderingContext2D
type P = readonly (readonly [number, number])[]

export function drawTreasure(g: Ctx, key: TreasureKey, cx: number, foot: number, r: number, t = 0): void {
  g.save()
  g.translate(cx, foot - r)
  g.scale(r, r)
  g.lineJoin = "round"
  g.lineCap = "round"
  const trace = (points: P) => {
    for (const [i, [x, y]] of points.entries()) {
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
  }
  const poly = (fill: string, points: P) => {
    g.fillStyle = fill
    g.beginPath()
    trace(points)
    g.closePath()
    g.fill()
  }
  const oval = (fill: string, x: number, y: number, rx: number, ry = rx, from = 0, to = Math.PI * 2) => {
    g.fillStyle = fill
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, from, to)
    g.fill()
  }
  const line = (color: string, width: number, points: P) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.beginPath()
    trace(points)
    g.stroke()
  }
  const ring = (color: string, width: number, x: number, y: number, rad: number, from = 0, to = Math.PI * 2) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.beginPath()
    g.arc(x, y, rad, from, to)
    g.stroke()
  }
  const box = (fill: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = fill
    g.fillRect(x, y, w, h)
  }
  const glow = (color: string, x: number, y: number, rad: number, power: number) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, rad)
    grad.addColorStop(0, color)
    grad.addColorStop(1, "rgba(255,255,255,0)")
    const was = g.globalAlpha
    g.globalAlpha = was * power
    g.fillStyle = grad
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    g.globalAlpha = was
  }
  const pulse = 0.75 + 0.25 * Math.sin(t * 2)
  oval("rgba(0, 20, 40, 0.25)", 0, 1, 0.8, 0.13)
  switch (key) {
    case "castle":
      box("#e2b56a", -0.8, 0.1, 1.6, 0.9)
      for (const x of [-0.8, -0.2, 0.4]) {
        box("#f2cd86", x, -0.4, 0.4, 1.4)
        for (const k of [0, 0.16, 0.32]) box("#f2cd86", x + k, -0.52, 0.09, 0.14)
      }
      oval("#8a5f2c", 0, 0.98, 0.2, 0.4, Math.PI)
      line("#7a5230", 0.05, [[0, -0.5], [0, -0.98]])
      poly("#ff6f61", [[0, -0.98], [0.36 + 0.04 * Math.sin(t * 3), -0.84], [0, -0.7]])
      break
    case "ball":
      oval("#fff8ec", 0, 0.2, 0.78)
      for (const [k, color] of [[0, "#ff6f61"], [1, "#ffb13b"], [2, "#2ec9bf"]] as const) {
        g.fillStyle = color
        g.beginPath()
        g.moveTo(0, -0.1)
        g.arc(0, 0.2, 0.78, k * 2.09 - 0.6, k * 2.09 + 0.45)
        g.closePath()
        g.fill()
      }
      oval("#ffffff", 0, -0.12, 0.13)
      oval("rgba(255,255,255,0.5)", -0.3, -0.22, 0.2, 0.1)
      break
    case "bucket":
      poly("#ff8a6e", [[-0.6, -0.15], [0.4, -0.15], [0.25, 0.98], [-0.45, 0.98]])
      oval("#ffc2b0", -0.1, -0.15, 0.5, 0.13)
      ring("#fff0ea", 0.07, -0.1, -0.15, 0.48, Math.PI, 0)
      oval("#ffd98f", -0.1, 0.4, 0.2)
      line("#a8774f", 0.1, [[0.55, 0.9], [0.8, -0.5]])
      poly("#2ec9bf", [[0.62, -0.35], [1, -0.28], [1.02, -0.85], [0.84, -1], [0.7, -0.92]])
      break
    case "boat": {
      const rock = Math.sin(t * 1.4) * 0.06
      g.rotate(rock)
      poly("#ffffff", [[-0.95, 0.4], [0.95, 0.4], [0.5, 0.95], [-0.5, 0.95]])
      poly("#e2ecf5", [[0, -0.75], [0.55, 0.4], [0, 0.4]])
      poly("#ffffff", [[0, -0.75], [-0.55, 0.4], [0, 0.4]])
      poly("#c6d8e8", [[-0.95, 0.4], [-0.3, 0.62], [0.3, 0.62], [0.95, 0.4]])
      break
    }
    case "parasol":
      line("#fff0d8", 0.09, [[0.05, 1], [-0.1, -0.7]])
      for (let k = 0; k < 5; k++) {
        g.fillStyle = k % 2 ? "#fff8ec" : "#ff6fa8"
        g.beginPath()
        g.moveTo(-0.12, -0.95)
        g.arc(-0.05, 0.1, 1.02, Math.PI + (k * Math.PI) / 5, Math.PI + ((k + 1) * Math.PI) / 5)
        g.closePath()
        g.fill()
      }
      break
    case "arch":
      ring("#ff7fb0", 0.34, 0, 0.75, 0.7, Math.PI, 0)
      for (const [x, y] of [[-0.86, 0.3], [-0.55, -0.1], [0, -0.22], [0.5, -0.08], [0.88, 0.35]] as const) {
        oval("#ffb8d8", x, y, 0.15)
        oval("#fff0f6", x, y, 0.06)
      }
      break
    case "mirror":
      line("#d9a441", 0.14, [[0, 0.4], [0, 1]])
      oval("#ffd98a", 0, -0.2, 0.62, 0.74)
      oval("#bfeeff", 0, -0.2, 0.47, 0.6)
      line("#ffffff", 0.08, [[-0.2, 0], [0.12, -0.5]])
      oval("#ff6fa8", 0, -0.95, 0.12)
      break
    case "harp":
      g.strokeStyle = "#ffcf4a"
      g.lineWidth = 0.17
      g.beginPath()
      g.moveTo(-0.5, 0.95)
      g.quadraticCurveTo(-0.85, -0.6, -0.4, -0.85)
      g.quadraticCurveTo(0.05, -0.4, 0.7, -0.75)
      g.quadraticCurveTo(0.55, 0.4, -0.5, 0.95)
      g.stroke()
      for (let k = 0; k < 5; k++) line("rgba(255,255,255,0.85)", 0.035, [[-0.4 + k * 0.2, -0.65 + Math.min(k, 2) * 0.08], [-0.45 + k * 0.21, 0.82 - k * 0.24]])
      break
    case "teapot":
      ring("#5fb0a8", 0.13, 0.68, 0.3, 0.28)
      line("#5fb0a8", 0.2, [[-0.5, 0.45], [-0.95, 0]])
      oval("#8fd8cc", 0, 0.4, 0.68, 0.58)
      oval("#5fb0a8", 0, -0.14, 0.36, 0.12)
      oval("#ffd98a", 0, -0.32, 0.12)
      oval("rgba(255,255,255,0.45)", -0.25, 0.15, 0.2, 0.1)
      for (let k = 0; k < 2; k++) ring("rgba(255,255,255,0.7)", 0.04, -1 + k * 0.08, -0.3 - ((t * 0.3 + k * 0.5) % 1) * 0.6, 0.08)
      break
    case "swing": {
      line("#2f8a5a", 0.13, [[-0.75, 1], [-0.6, -0.9], [0.6, -0.9], [0.75, 1]])
      const s = Math.sin(t * 1.6) * 0.14
      line("#5cc768", 0.05, [[-0.35, -0.88], [-0.35 + s, 0.45]])
      line("#5cc768", 0.05, [[0.35, -0.88], [0.35 + s, 0.45]])
      line("#ffd98f", 0.16, [[-0.42 + s, 0.45], [0.42 + s, 0.45]])
      for (const x of [-0.6, 0, 0.6]) oval("#7be08c", x, -0.95, 0.2, 0.1)
      break
    }
    case "anchor":
      ring("#8fa3b8", 0.12, 0, -0.75, 0.18)
      line("#8fa3b8", 0.17, [[0, -0.55], [0, 0.85]])
      line("#8fa3b8", 0.14, [[-0.4, -0.3], [0.4, -0.3]])
      ring("#8fa3b8", 0.17, 0, 0.15, 0.72, 0.25, Math.PI - 0.25)
      line("#ffd98f", 0.06, [[0.1, -0.8], [0.5, -0.4], [0.2, 0.1], [0.55, 0.5]])
      break
    case "barrel":
      oval("#a86a3a", 0, 0.25, 0.66, 0.75)
      box("#a86a3a", -0.5, -0.45, 1, 1.4)
      for (const x of [-0.3, 0, 0.3]) line("#7d4a24", 0.04, [[x, -0.4], [x * 1.25, 0.25], [x, 0.9]])
      for (const y of [-0.2, 0.68]) line("#c8d0d8", 0.11, [[-0.56, y], [0.56, y]])
      oval("#c98a54", 0, -0.45, 0.5, 0.14)
      break
    case "wheel": {
      g.translate(0, 0.1)
      g.rotate(Math.sin(t * 0.7) * 0.3)
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4
        line("#8a5a30", 0.11, [[0, 0], [Math.cos(a) * 0.95, Math.sin(a) * 0.95]])
      }
      ring("#b87a40", 0.17, 0, 0, 0.62)
      oval("#ffd98a", 0, 0, 0.17)
      break
    }
    case "chest":
      box("#a8602e", -0.8, 0.15, 1.6, 0.82)
      oval("#c47a3e", 0, 0.15, 0.8, 0.55, Math.PI, 0)
      glow("rgba(255, 226, 122, 0.9)", 0, 0.12, 0.8, pulse)
      for (const x of [-0.5, -0.2, 0.12, 0.42]) oval("#ffd24a", x, 0.13, 0.16, 0.1)
      for (const x of [-0.62, 0.5]) box("#ffd98a", x, -0.28, 0.12, 1.25)
      box("#ffd98a", -0.13, 0.22, 0.26, 0.28)
      break
    case "bell": {
      line("#8a5a30", 0.13, [[-0.7, 1], [-0.7, -0.85], [0.7, -0.85], [0.7, 1]])
      g.translate(0, -0.75)
      g.rotate(Math.sin(t * 1.8) * 0.1)
      g.fillStyle = "#ffcf5a"
      g.beginPath()
      g.moveTo(-0.45, 0.85)
      g.quadraticCurveTo(-0.32, 0.1, 0, 0.05)
      g.quadraticCurveTo(0.32, 0.1, 0.45, 0.85)
      g.closePath()
      g.fill()
      oval("#c98a18", 0, 0.92, 0.13)
      line("#fff4c0", 0.06, [[-0.2, 0.65], [-0.1, 0.3]])
      break
    }
    case "lantern":
      glow("rgba(255, 220, 120, 0.95)", 0, 0.15, 1.1, pulse)
      ring("#c8d0ff", 0.08, 0, -0.6, 0.26, Math.PI, 0)
      box("#4a3f86", -0.4, -0.6, 0.8, 0.18)
      box("rgba(255, 236, 160, 0.95)", -0.34, -0.42, 0.68, 1.15)
      for (const x of [-0.34, 0, 0.34]) line("#4a3f86", 0.07, [[x, -0.42], [x, 0.73]])
      box("#4a3f86", -0.46, 0.73, 0.92, 0.24)
      break
    case "crystal":
      glow("rgba(170, 200, 255, 0.8)", 0, 0.1, 1.1, pulse)
      poly("#8f9cff", [[-0.65, 1], [-0.75, 0.2], [-0.45, -0.2], [-0.2, 0.3], [-0.2, 1]])
      poly("#c6d0ff", [[-0.25, 1], [-0.32, -0.5], [0, -1], [0.3, -0.5], [0.25, 1]])
      poly("#a8b4ff", [[0.2, 1], [0.25, 0.3], [0.55, 0], [0.78, 0.45], [0.65, 1]])
      poly("rgba(255,255,255,0.6)", [[-0.2, 0.7], [-0.22, -0.45], [0, -0.85], [-0.02, 0.7]])
      break
    case "telescope":
      line("#7a5a3a", 0.09, [[0, 0.2], [-0.5, 1]])
      line("#7a5a3a", 0.09, [[0, 0.2], [0.45, 1]])
      g.rotate(-0.5)
      box("#e8b84a", -0.75, -0.2, 0.75, 0.34)
      box("#c98a18", 0, -0.27, 0.6, 0.48)
      box("#ffe08a", 0.6, -0.33, 0.22, 0.6)
      oval("#bfeeff", 0.82, -0.03, 0.07, 0.28)
      break
    case "submarine":
      line("#c98a18", 0.1, [[0.05, -0.3], [0.05, -0.85], [0.35, -0.85]])
      box("#ffb52e", -0.25, -0.45, 0.55, 0.45)
      oval("#ffcf4a", 0, 0.35, 0.85, 0.5)
      for (const x of [-0.38, 0.02, 0.42]) {
        oval("#c98a18", x, 0.32, 0.17)
        oval("#bfeeff", x, 0.32, 0.12)
      }
      g.translate(-0.9, 0.35)
      g.scale(1, Math.cos(t * 5))
      oval("#ff6f61", 0, -0.2, 0.08, 0.22)
      oval("#ff6f61", 0, 0.2, 0.08, 0.22)
      break
    case "lighthouse": {
      glow("rgba(255, 244, 190, 0.95)", 0, -0.68, 0.95, pulse)
      poly("#ffffff", [[-0.28, -0.5], [0.28, -0.5], [0.44, 1], [-0.44, 1]])
      poly("#ff6f61", [[-0.32, -0.15], [0.32, -0.15], [0.36, 0.2], [-0.36, 0.2]])
      poly("#ff6f61", [[-0.4, 0.55], [0.4, 0.55], [0.43, 0.88], [-0.43, 0.88]])
      box("#4a5a86", -0.36, -0.56, 0.72, 0.1)
      box("#ffe98a", -0.2, -0.82, 0.4, 0.28)
      poly("#c43a46", [[-0.28, -0.82], [0, -1.06], [0.28, -0.82]])
      break
    }
  }
  g.restore()
}
