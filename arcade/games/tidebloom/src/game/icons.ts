// Small pictures for buttons and counters, drawn in code.

import { SPECIES, type Species } from "../core/creatures.ts"
import { drawCreature } from "./creatures-art.ts"
import { icon } from "./dom.ts"
import { drawBloom, drawBud, drawKelp, drawPearl } from "./scenery.ts"
import { drawTile } from "./sprites.ts"
import { PIECE_SKINS, type Tone } from "./skins.ts"

type Ctx = CanvasRenderingContext2D

export type IconName =
  | "friend"
  | "bud"
  | "crust"
  | "kelp"
  | "score"
  | "lines"
  | "multi"
  | "star"
  | "pearl"
  | "shell"
  | "shell-off"
  | "hint"
  | "undo"
  | "menu"
  | "map"
  | "endless"
  | "today"
  | "cove"
  | "style"
  | "home"
  | "play"
  | "again"
  | "lock"
  | "clam"
  | "clam-open"
  | "wave"
  | "close"
  | "next"
  | "prev"
  | "bloom"
  | "clock"

const INK = "#103a4f"

function shell(g: Ctx, s: number, on: boolean): void {
  const cx = s / 2
  const cy = s * 0.56
  const r = s * 0.42
  g.fillStyle = on ? "#ffd27a" : "rgba(255,255,255,0.28)"
  g.beginPath()
  g.moveTo(cx, cy + r * 0.7)
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI + (k / 8) * Math.PI
    const rr = k % 2 ? r * 0.92 : r
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.95)
  }
  g.closePath()
  g.fill()
  if (on) {
    g.strokeStyle = "#e08a2a"
    g.lineWidth = s * 0.05
    for (let k = 1; k < 4; k++) {
      const a = Math.PI + (k / 4) * Math.PI
      g.beginPath()
      g.moveTo(cx, cy + r * 0.6)
      g.lineTo(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.8)
      g.stroke()
    }
    g.fillStyle = "rgba(255,255,255,0.6)"
    g.beginPath()
    g.ellipse(cx - r * 0.35, cy - r * 0.45, r * 0.18, r * 0.08, -0.5, 0, Math.PI * 2)
    g.fill()
  }
}

/** A sea star with round arms. `half`: one not whole yet, pale. */
export function drawStar(g: Ctx, x: number, y: number, r: number, turn = 0, half = false): void {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.lineCap = "round"
  for (const [color, width] of [["#9a4a12", 0.62], [half ? "#ffe9b8" : "#ffb03a", 0.46], ["#ffe9b8", 0.12]] as const) {
    g.strokeStyle = color
    g.lineWidth = r * width
    g.beginPath()
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 5
      g.moveTo(0, 0)
      g.lineTo(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68)
    }
    g.stroke()
  }
  g.restore()
}

function stroke(g: Ctx, s: number, color = "#ffffff", width = 0.11): void {
  g.strokeStyle = color
  g.lineWidth = s * width
  g.lineCap = "round"
  g.lineJoin = "round"
}

function clam(g: Ctx, s: number, open: boolean): void {
  const cx = s / 2
  const cy = s * 0.6
  g.fillStyle = "#b88cff"
  g.beginPath()
  g.ellipse(cx, cy, s * 0.42, s * 0.2, 0, 0, Math.PI)
  g.fill()
  g.fillStyle = "#d8b8ff"
  g.beginPath()
  if (open) g.ellipse(cx, cy - s * 0.1, s * 0.42, s * 0.28, -0.25, Math.PI, Math.PI * 2)
  else g.ellipse(cx, cy, s * 0.42, s * 0.3, 0, Math.PI, Math.PI * 2)
  g.fill()
  stroke(g, s, "#8a5cd6", 0.05)
  for (let k = -1; k <= 1; k++) {
    g.beginPath()
    g.moveTo(cx, cy)
    g.lineTo(cx + k * s * 0.22, cy - s * (open ? 0.34 : 0.26))
    g.stroke()
  }
  if (open) {
    const p = g.createRadialGradient(cx - s * 0.04, cy - s * 0.05, 1, cx, cy, s * 0.12)
    p.addColorStop(0, "#ffffff")
    p.addColorStop(1, "#f0e2ff")
    g.fillStyle = p
    g.beginPath()
    g.arc(cx, cy - s * 0.02, s * 0.1, 0, Math.PI * 2)
    g.fill()
  }
}

export function paintIcon(g: Ctx, name: IconName, s: number, species?: Species): void {
  const tone = (PIECE_SKINS[0]?.tones ?? [])[1] as Tone
  switch (name) {
    case "friend":
      drawCreature(g, species ?? (SPECIES[0] as Species), s / 2, s / 2 + s * 0.04, s * 0.42, "happy")
      break
    case "bud":
      drawBud(g, 0, s * 0.05, s, "#ff6fa8")
      break
    case "bloom":
      drawBloom(g, 0, 0, s, "#ff7fb0", "#ffe0ee")
      break
    case "crust":
      g.save()
      g.translate(s * 0.08, s * 0.08)
      drawTile(g, s * 0.84, 8, ["#d8d2c4", "#a49c8c", "#6d665a", "#f4efe4"], 0, true)
      g.restore()
      break
    case "kelp":
      drawKelp(g, 0, 0, s, 0)
      break
    case "score": {
      // Points: a drop of the splash. Stars are the sea stars'.
      const drop = g.createLinearGradient(0, s * 0.1, 0, s * 0.9)
      drop.addColorStop(0, "#c9f7ff")
      drop.addColorStop(1, "#38b6e6")
      g.fillStyle = drop
      g.strokeStyle = "#ffffff"
      g.lineWidth = s * 0.05
      g.beginPath()
      g.moveTo(s * 0.5, s * 0.08)
      g.bezierCurveTo(s * 0.62, s * 0.32, s * 0.8, s * 0.46, s * 0.8, s * 0.63)
      g.arc(s * 0.5, s * 0.63, s * 0.3, 0, Math.PI)
      g.bezierCurveTo(s * 0.2, s * 0.46, s * 0.38, s * 0.32, s * 0.5, s * 0.08)
      g.fill()
      g.stroke()
      g.fillStyle = "rgba(255, 255, 255, 0.85)"
      g.beginPath()
      g.ellipse(s * 0.39, s * 0.62, s * 0.05, s * 0.11, 0.3, 0, Math.PI * 2)
      g.fill()
    }
      break
    case "lines":
      g.save()
      for (let k = 0; k < 3; k++) {
        g.save()
        g.translate(s * 0.1 + k * s * 0.27, s * 0.3)
        drawTile(g, s * 0.27, 1, tone, (k > 0 ? 8 : 0) | (k < 2 ? 2 : 0))
        g.restore()
      }
      g.restore()
      break
    case "multi":
      // Two lines that cross.
      for (const [k, x, y] of [[0, 0, 1], [1, 1, 0], [2, 1, 1], [3, 2, 1], [4, 1, 2]] as const) {
        g.save()
        g.translate(s * (0.1 + x * 0.27), s * (0.1 + y * 0.27))
        drawTile(g, s * 0.27, k % 2 ? 2 : 1, (PIECE_SKINS[0]?.tones ?? [])[k % 2 ? 2 : 1] as Tone, 0)
        g.restore()
      }
      break
    case "star":
      drawStar(g, s / 2, s * 0.53, s * 0.46)
      break
    case "pearl":
      drawPearl(g, -s * 0.05, -s * 0.12, s * 1.1)
      break
    case "shell":
      shell(g, s, true)
      break
    case "shell-off":
      shell(g, s, false)
      break
    case "hint": {
      const glow = g.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s * 0.5)
      glow.addColorStop(0, "rgba(255, 250, 200, 0.9)")
      glow.addColorStop(1, "rgba(255, 250, 200, 0)")
      g.fillStyle = glow
      g.fillRect(0, 0, s, s)
      g.fillStyle = "#fff6c0"
      g.beginPath()
      g.moveTo(s / 2, s * 0.12)
      g.quadraticCurveTo(s * 0.55, s * 0.45, s * 0.88, s / 2)
      g.quadraticCurveTo(s * 0.55, s * 0.55, s / 2, s * 0.88)
      g.quadraticCurveTo(s * 0.45, s * 0.55, s * 0.12, s / 2)
      g.quadraticCurveTo(s * 0.45, s * 0.45, s / 2, s * 0.12)
      g.fill()
      break
    }
    case "undo":
      stroke(g, s)
      g.beginPath()
      g.arc(s * 0.52, s * 0.55, s * 0.26, Math.PI * 1.1, Math.PI * 2.6)
      g.stroke()
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.moveTo(s * 0.1, s * 0.45)
      g.lineTo(s * 0.36, s * 0.28)
      g.lineTo(s * 0.34, s * 0.6)
      g.closePath()
      g.fill()
      break
    case "menu":
      stroke(g, s)
      for (const y of [0.3, 0.5, 0.7]) {
        g.beginPath()
        g.moveTo(s * 0.22, s * y)
        g.lineTo(s * 0.78, s * y)
        g.stroke()
      }
      break
    case "map":
      g.fillStyle = "#ffffff"
      for (let k = 0; k < 4; k++) {
        g.globalAlpha = k === 3 ? 0.55 : 1
        g.beginPath()
        g.arc(s * (0.2 + (k % 2) * 0.6), s * (0.3 + Math.floor(k / 2) * 0.4), s * 0.15, 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
      stroke(g, s, "#ffffff", 0.06)
      g.setLineDash([s * 0.06, s * 0.08])
      g.beginPath()
      g.moveTo(s * 0.2, s * 0.3)
      g.lineTo(s * 0.8, s * 0.3)
      g.lineTo(s * 0.2, s * 0.7)
      g.lineTo(s * 0.8, s * 0.7)
      g.stroke()
      g.setLineDash([])
      break
    case "endless":
      stroke(g, s, "#ffffff", 0.1)
      g.beginPath()
      for (let k = 0; k <= 40; k++) {
        const t = (k / 40) * Math.PI * 2
        const x = s / 2 + Math.sin(t) * s * 0.36
        const y = s / 2 + Math.sin(t * 2) * s * 0.16
        if (k === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
      break
    case "today": {
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.roundRect(s * 0.16, s * 0.22, s * 0.68, s * 0.62, s * 0.1)
      g.fill()
      g.fillStyle = "#ff8a7a"
      g.fillRect(s * 0.16, s * 0.22, s * 0.68, s * 0.16)
      g.fillStyle = INK
      g.font = `900 ${Math.round(s * 0.36)}px ui-rounded, system-ui, sans-serif`
      g.textAlign = "center"
      g.textBaseline = "middle"
      g.fillText(String(new Date().getDate()), s / 2, s * 0.62)
      break
    }
    case "cove":
      drawCreature(g, SPECIES[5] as Species, s / 2, s * 0.55, s * 0.38, "happy")
      break
    case "style":
      g.save()
      g.translate(s * 0.1, s * 0.1)
      drawTile(g, s * 0.4, 2, (PIECE_SKINS[0]?.tones ?? [])[2] as Tone, 0)
      g.translate(s * 0.4, 0)
      drawTile(g, s * 0.4, 1, tone, 0)
      g.translate(-s * 0.2, s * 0.4)
      drawTile(g, s * 0.4, 4, (PIECE_SKINS[0]?.tones ?? [])[4] as Tone, 0)
      g.restore()
      break
    case "home":
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.moveTo(s * 0.5, s * 0.16)
      g.lineTo(s * 0.86, s * 0.48)
      g.lineTo(s * 0.74, s * 0.48)
      g.lineTo(s * 0.74, s * 0.82)
      g.lineTo(s * 0.26, s * 0.82)
      g.lineTo(s * 0.26, s * 0.48)
      g.lineTo(s * 0.14, s * 0.48)
      g.closePath()
      g.fill()
      break
    case "play":
      g.fillStyle = INK
      g.beginPath()
      g.moveTo(s * 0.32, s * 0.2)
      g.lineTo(s * 0.82, s * 0.5)
      g.lineTo(s * 0.32, s * 0.8)
      g.closePath()
      g.fill()
      break
    case "prev":
      g.fillStyle = INK
      g.beginPath()
      g.moveTo(s * 0.7, s * 0.22)
      g.lineTo(s * 0.26, s * 0.5)
      g.lineTo(s * 0.7, s * 0.78)
      g.closePath()
      g.fill()
      break
    case "next":
      g.fillStyle = INK
      g.beginPath()
      g.moveTo(s * 0.3, s * 0.22)
      g.lineTo(s * 0.74, s * 0.5)
      g.lineTo(s * 0.3, s * 0.78)
      g.closePath()
      g.fill()
      break
    case "again":
      stroke(g, s, "#ffffff", 0.12)
      g.beginPath()
      g.arc(s / 2, s / 2, s * 0.28, Math.PI * 0.3, Math.PI * 1.9)
      g.stroke()
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.moveTo(s * 0.86, s * 0.28)
      g.lineTo(s * 0.86, s * 0.56)
      g.lineTo(s * 0.6, s * 0.46)
      g.closePath()
      g.fill()
      break
    case "lock":
      stroke(g, s, "rgba(255,255,255,0.85)", 0.1)
      g.beginPath()
      g.arc(s / 2, s * 0.42, s * 0.17, Math.PI, 0)
      g.stroke()
      g.fillStyle = "rgba(255,255,255,0.85)"
      g.beginPath()
      g.roundRect(s * 0.26, s * 0.42, s * 0.48, s * 0.38, s * 0.08)
      g.fill()
      break
    case "clam":
      clam(g, s, false)
      break
    case "clam-open":
      clam(g, s, true)
      break
    case "wave":
      g.fillStyle = "#bff6ff"
      g.beginPath()
      g.moveTo(s * 0.06, s * 0.8)
      g.quadraticCurveTo(s * 0.2, s * 0.3, s * 0.55, s * 0.24)
      g.quadraticCurveTo(s * 0.9, s * 0.2, s * 0.92, s * 0.5)
      g.quadraticCurveTo(s * 0.7, s * 0.36, s * 0.58, s * 0.5)
      g.quadraticCurveTo(s * 0.5, s * 0.62, s * 0.94, s * 0.8)
      g.closePath()
      g.fill()
      break
    case "close":
      stroke(g, s)
      g.beginPath()
      g.moveTo(s * 0.28, s * 0.28)
      g.lineTo(s * 0.72, s * 0.72)
      g.moveTo(s * 0.72, s * 0.28)
      g.lineTo(s * 0.28, s * 0.72)
      g.stroke()
      break
    case "clock":
      stroke(g, s, INK, 0.1)
      g.beginPath()
      g.arc(s / 2, s / 2, s * 0.34, 0, Math.PI * 2)
      g.moveTo(s / 2, s / 2)
      g.lineTo(s / 2, s * 0.28)
      g.moveTo(s / 2, s / 2)
      g.lineTo(s * 0.66, s * 0.58)
      g.stroke()
      break
  }
}

export const ic = (name: IconName, size: number, cls = "icon", species?: Species) => icon(size, (g, s) => paintIcon(g, name, s, species), cls)
