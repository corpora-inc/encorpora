// Small pictures that say a thing without words: why a game ended, and what is
// different about a pond. Pads, a frog, a toad and an arrow, on a square.

import type { Reason } from "../core/endings.ts"
import type { KindId } from "../core/kinds.ts"
import { drawCrown, drawFrog, type Face, FROG_SKINS, type Skin, TOAD_SKINS } from "./frogs.ts"

type G = CanvasRenderingContext2D
export type Picture = Reason | KindId
const TAU = Math.PI * 2
const LOOK: Face = { lookX: 0, lookY: 0, blink: 0, mood: "calm" }

export function drawPicture(g: G, id: Picture, s: number, skin: Skin = FROG_SKINS["leaf"] as Skin, toad: Skin = TOAD_SKINS.nibble, lost = false): void {
  g.save()
  g.scale(s, s)
  g.lineCap = "round"
  g.lineJoin = "round"
  const pad = (x: number, y: number, r = 0.17) => {
    g.fillStyle = "#2f8a63"
    g.strokeStyle = "#17503f"
    g.lineWidth = 0.025
    g.beginPath()
    g.moveTo(x, y)
    g.ellipse(x, y, r, r * 0.86, 0, -0.95, TAU - 1.45)
    g.closePath()
    g.fill()
    g.stroke()
  }
  const frog = (x: number, y: number, r = 0.17, mine = true, mood: Face["mood"] = "calm", crown: string | null = null) => drawFrog(g, mine ? skin : toad, x, y, r, { ...LOOK, mood }, { scale: s * 2, crown })
  const arrow = (x0: number, y0: number, x1: number, y1: number, bend = 0.2, both = false) => {
    const mx = (x0 + x1) / 2
    const my = (y0 + y1) / 2 - bend
    const head = (x: number, y: number, fx: number, fy: number) => {
      const a = Math.atan2(y - fy, x - fx)
      for (const k of [-0.65, 0.65]) {
        g.moveTo(x, y)
        g.lineTo(x - Math.cos(a + k) * 0.11, y - Math.sin(a + k) * 0.11)
      }
    }
    for (const [color, w] of [["#5a3a06", 0.085], ["#ffd84a", 0.05]] as const) {
      g.strokeStyle = color
      g.lineWidth = w
      g.beginPath()
      g.moveTo(x0, y0)
      g.quadraticCurveTo(mx, my, x1, y1)
      head(x1, y1, mx, my)
      if (both) head(x0, y0, mx, my)
      g.stroke()
    }
  }
  const stop = (x: number, y: number, r = 0.13) => {
    for (const [color, w] of [["#4a1d10", 0.085], ["#ff9a5c", 0.05]] as const) {
      g.strokeStyle = color
      g.lineWidth = w
      g.beginPath()
      g.arc(x, y, r, 0, TAU)
      g.moveTo(x - r * 0.7, y + r * 0.7)
      g.lineTo(x + r * 0.7, y - r * 0.7)
      g.stroke()
    }
  }
  const log = (y: number) => {
    g.fillStyle = "#8d5e36"
    g.strokeStyle = "#54341b"
    g.lineWidth = 0.03
    g.beginPath()
    g.roundRect(0.06, y, 0.88, 0.2, 0.1)
    g.fill()
    g.stroke()
  }
  const rock = (x: number, y: number) => {
    g.fillStyle = "#93a2aa"
    g.strokeStyle = "#4d5b63"
    g.lineWidth = 0.03
    g.beginPath()
    g.moveTo(x - 0.17, y + 0.13)
    g.bezierCurveTo(x - 0.18, y - 0.16, x + 0.02, y - 0.2, x + 0.1, y - 0.1)
    g.quadraticCurveTo(x + 0.2, y, x + 0.17, y + 0.13)
    g.closePath()
    g.fill()
    g.stroke()
  }
  switch (id) {
    case "cleared":
      log(0.62)
      for (const x of [0.22, 0.5, 0.78]) frog(x, 0.5, 0.17, lost, lost ? "calm" : "glad")
      break
    case "stuck":
      pad(0.5, 0.74, 0.22)
      pad(0.22, 0.28)
      pad(0.78, 0.28)
      frog(0.5, 0.66, 0.21, lost, "wow")
      frog(0.22, 0.24, 0.15, !lost, "glad")
      frog(0.78, 0.24, 0.15, !lost, "glad")
      stop(0.31, 0.46, 0.08)
      stop(0.69, 0.46, 0.08)
      break
    case "jammed":
      pad(0.5, 0.74, 0.22)
      pad(0.22, 0.3)
      pad(0.78, 0.3)
      frog(0.5, 0.68, 0.2, !lost, "glad", "gold")
      frog(0.22, 0.26, 0.15, lost)
      frog(0.78, 0.26, 0.15, lost)
      break
    case "crown":
    case "dash":
      pad(0.68, 0.28, 0.24)
      pad(0.24, 0.8, 0.17)
      frog(0.68, 0.28, 0.2, !lost, "glad", "gold")
      arrow(0.22, 0.72, 0.42, 0.34, 0.02)
      break
    case "topsy":
    case "puddle":
      log(0.66)
      for (const x of id === "topsy" ? [0.22, 0.5, 0.78] : [0.34, 0.66]) frog(x, 0.54, 0.16, !lost, "glad")
      drawCrown(g, "gold", 0.5, 0.24, 0.16)
      break
    case "repeat":
      for (const [i, a] of [-1.57, 0.52, 2.62].entries()) {
        pad(0.5 + Math.cos(a) * 0.3, 0.52 + Math.sin(a) * 0.3, 0.13)
        if (i === 0) frog(0.5, 0.18, 0.14, true)
      }
      arrow(0.68, 0.24, 0.84, 0.56, -0.06)
      arrow(0.66, 0.84, 0.34, 0.84, -0.1)
      arrow(0.16, 0.56, 0.32, 0.24, 0.04)
      break
    case "quiet":
      pad(0.27, 0.66)
      pad(0.73, 0.66)
      frog(0.27, 0.6, 0.18, true, "sleepy")
      frog(0.73, 0.6, 0.18, false, "sleepy")
      g.fillStyle = "#ffe9a8"
      g.beginPath()
      g.arc(0.52, 0.2, 0.12, -0.6, Math.PI * 1.1)
      g.quadraticCurveTo(0.52, 0.19, 0.62, 0.13)
      g.fill()
      break
    case "hands":
      pad(0.27, 0.7)
      pad(0.73, 0.7)
      g.strokeStyle = skin.shade
      g.lineWidth = 0.08
      g.beginPath()
      g.moveTo(0.36, 0.66)
      g.lineTo(0.5, 0.5)
      g.stroke()
      g.strokeStyle = toad.shade
      g.beginPath()
      g.moveTo(0.64, 0.66)
      g.lineTo(0.5, 0.5)
      g.stroke()
      frog(0.25, 0.62, 0.19, true, "glad")
      frog(0.75, 0.62, 0.19, false, "glad")
      break
    case "little":
    case "classic":
      for (const [x, y] of id === "little" ? [[0.34, 0.34], [0.66, 0.34], [0.34, 0.7], [0.66, 0.7]] : [[0.2, 0.24], [0.5, 0.24], [0.8, 0.24], [0.2, 0.52], [0.5, 0.52], [0.8, 0.52], [0.2, 0.8], [0.5, 0.8], [0.8, 0.8]]) {
        const r = id === "little" ? 0.15 : 0.12
        pad(x as number, y as number, r)
        if ((y as number) > 0.6 || (y as number) < 0.4) frog(x as number, (y as number) - 0.03, r * 0.95, (y as number) > 0.5)
      }
      break
    case "leaps":
      pad(0.16, 0.8, 0.14)
      pad(0.84, 0.2, 0.14)
      frog(0.5, 0.55, 0.14, false)
      arrow(0.22, 0.66, 0.78, 0.24, 0.26)
      frog(0.16, 0.74, 0.15, true, "glad", "gold")
      break
    case "whirl":
      pad(0.24, 0.24, 0.15)
      pad(0.76, 0.78, 0.15)
      frog(0.52, 0.56, 0.14, false)
      frog(0.24, 0.2, 0.16, true, "glad")
      arrow(0.4, 0.22, 0.78, 0.6, 0.2)
      break
    case "boulder":
    case "islets":
      pad(0.24, 0.8, 0.15)
      pad(0.76, 0.22, 0.15)
      rock(0.38, 0.42)
      rock(0.66, 0.6)
      if (id === "islets") {
        rock(0.2, 0.2)
        rock(0.82, 0.88)
      }
      frog(0.24, 0.76, 0.16)
      break
  }
  g.restore()
}
