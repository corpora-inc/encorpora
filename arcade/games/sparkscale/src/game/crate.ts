// The crate that floats in on a balloon: the same one on the dock, on its card
// and in the moment after. It has a face, for it naps until it is opened.

import { glow } from "./sprites.ts"

type G = CanvasRenderingContext2D

export type CrateMood = "waiting" | "asleep" | "open"

/** The crate, its foot at (0, 0) and `s` wide. */
export function paintCrateBox(g: G, s: number, mood: CrateMood, t = 0): void {
  const top = -s * 0.9
  g.fillStyle = "#d2924f"
  g.beginPath()
  g.roundRect(-s * 0.5, top, s, s * 0.9, s * 0.06)
  g.fill()
  // Planks.
  g.fillStyle = "rgba(120,70,30,0.28)"
  for (const k of [0.33, 0.66]) g.fillRect(-s * 0.5, top + s * 0.9 * k, s, s * 0.035)
  g.strokeStyle = "#7d4c22"
  g.lineWidth = s * 0.08
  g.beginPath()
  g.roundRect(-s * 0.5, top, s, s * 0.9, s * 0.06)
  g.stroke()
  // Gold corners.
  g.fillStyle = "#ffcf5a"
  for (const [x, y] of [
    [-0.54, -0.94],
    [0.36, -0.94],
    [-0.54, -0.14],
    [0.36, -0.14],
  ] as const) {
    g.beginPath()
    g.roundRect(s * x, s * y, s * 0.18, s * 0.18, s * 0.04)
    g.fill()
  }
  g.lineCap = "round"
  if (mood === "asleep") {
    // Eyes shut, a small smile.
    g.strokeStyle = "#3a2012"
    g.lineWidth = s * 0.055
    g.beginPath()
    g.moveTo(-s * 0.3, -s * 0.5)
    g.quadraticCurveTo(-s * 0.2, -s * 0.4, -s * 0.1, -s * 0.5)
    g.moveTo(s * 0.1, -s * 0.5)
    g.quadraticCurveTo(s * 0.2, -s * 0.4, s * 0.3, -s * 0.5)
    g.moveTo(-s * 0.08, -s * 0.28)
    g.quadraticCurveTo(0, -s * 0.22, s * 0.08, -s * 0.28)
    g.stroke()
    g.fillStyle = "rgba(255,120,130,0.55)"
    g.beginPath()
    g.ellipse(-s * 0.32, -s * 0.33, s * 0.07, s * 0.045, 0, 0, Math.PI * 2)
    g.ellipse(s * 0.32, -s * 0.33, s * 0.07, s * 0.045, 0, 0, Math.PI * 2)
    g.fill()
    return
  }
  if (mood === "open") return
  g.fillStyle = "#fff4e0"
  g.font = `900 ${Math.round(s * 0.6)}px ui-rounded, system-ui, sans-serif`
  g.textAlign = "center"
  g.textBaseline = "middle"
  g.save()
  g.rotate(Math.sin(t * 2) * 0.03)
  g.fillText("?", 0, -s * 0.43)
  g.restore()
}

/** The balloon it hangs from, its strings tied to the crate's corners; `up` is how high it floats. */
export function paintBalloon(g: G, s: number, up: number): void {
  g.strokeStyle = "rgba(120,80,90,0.7)"
  g.lineWidth = Math.max(1, s * 0.035)
  g.beginPath()
  g.moveTo(-s * 0.4, -s * 0.9)
  g.lineTo(-s * 0.05, -up + s * 0.4)
  g.moveTo(s * 0.4, -s * 0.9)
  g.lineTo(s * 0.05, -up + s * 0.4)
  g.stroke()
  g.fillStyle = "#ff7a8a"
  g.beginPath()
  g.ellipse(0, -up, s * 0.42, s * 0.48, 0, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.moveTo(-s * 0.08, -up + s * 0.54)
  g.lineTo(0, -up + s * 0.44)
  g.lineTo(s * 0.08, -up + s * 0.54)
  g.closePath()
  g.fill()
  g.fillStyle = "rgba(255,255,255,0.55)"
  g.beginPath()
  g.ellipse(-s * 0.15, -up - s * 0.18, s * 0.09, s * 0.15, -0.4, 0, Math.PI * 2)
  g.fill()
}

/** Three z's rising from (x, y), dark enough to be seen on a pale card. */
export function paintZs(g: G, x: number, y: number, s: number): void {
  g.textAlign = "center"
  g.textBaseline = "middle"
  g.lineJoin = "round"
  for (const [dx, dy, k] of [
    [0, 0, 0.2],
    [0.2, -0.22, 0.27],
    [0.46, -0.5, 0.35],
  ] as const) {
    g.font = `900 ${Math.round(s * k)}px ui-rounded, system-ui, sans-serif`
    g.strokeStyle = "#ffffff"
    g.lineWidth = s * 0.06
    g.strokeText("z", x + s * dx, y + s * dy)
    g.fillStyle = "#2f3f8f"
    g.fillText("z", x + s * dx, y + s * dy)
  }
}

export const crateGlow = (g: G, s: number, open: boolean): void => {
  g.drawImage(glow(open ? "#ffe9a0" : "#9fb4ff"), 0, 0, s, s)
}
