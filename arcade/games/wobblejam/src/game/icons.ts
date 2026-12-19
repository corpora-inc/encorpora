// Small pictures for the choices and the book, drawn in code onto canvases:
// modes, arenas, powers, trophies, the crate.

import { type ArenaId, ARENAS } from "../sim/arenas.ts"
import type { Perk } from "../sim/sim.ts"
import { drawCritter, drawJelly, drawTopper, drawTray, type Look, restPose, star } from "./art.ts"
import { ellipseAt, PLACES } from "./theme.ts"

export function canvasFor(size: number, w = size): { c: HTMLCanvasElement; g: CanvasRenderingContext2D | null } {
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const c = document.createElement("canvas")
  c.width = Math.round(w * ratio)
  c.height = Math.round(size * ratio)
  c.style.width = `${w}px`
  c.style.height = `${size}px`
  const g = c.getContext("2d")
  g?.scale(ratio, ratio)
  return { c, g }
}

function stackOf(g: CanvasRenderingContext2D, x: number, y: number, w: number, kinds: readonly number[]): number {
  let h = 0
  for (const k of kinds) {
    drawJelly(g, k, x, y - h, w)
    h += w * 0.32
  }
  return h
}

export function modeIcon(mode: string, size = 34): HTMLCanvasElement {
  const { c, g } = canvasFor(size)
  if (!g) return c
  const s = size
  switch (mode) {
    case "scramble":
    case "first":
      stackOf(g, s / 2, s * 0.92, s * 0.6, [0, 2, 4, 3])
      break
    case "buddies":
      drawCritter(g, { cast: "you" }, restPose(), s * 0.34, s * 0.98, s * 0.22, false)
      drawCritter(g, { cast: "clank" }, restPose(), s * 0.68, s * 0.98, s * 0.22, false)
      break
    case "boss":
      drawCritter(g, { cast: "wob" }, { ...restPose(), mood: "fierce" }, s / 2, s * 0.98, s * 0.36, false)
      break
    case "splash": {
      g.fillStyle = "#4aa8ff"
      g.beginPath()
      g.moveTo(s / 2, s * 0.1)
      g.bezierCurveTo(s * 0.85, s * 0.5, s * 0.82, s * 0.92, s / 2, s * 0.92)
      g.bezierCurveTo(s * 0.18, s * 0.92, s * 0.15, s * 0.5, s / 2, s * 0.1)
      g.fill()
      g.fillStyle = "rgba(255,255,255,0.7)"
      ellipseAt(g, s * 0.4, s * 0.6, s * 0.07, s * 0.12, -0.3)
      g.fill()
      break
    }
    case "daily": {
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.roundRect(s * 0.12, s * 0.18, s * 0.76, s * 0.7, s * 0.12)
      g.fill()
      g.fillStyle = "#ff5a7a"
      g.beginPath()
      g.roundRect(s * 0.12, s * 0.18, s * 0.76, s * 0.22, [s * 0.12, s * 0.12, 0, 0])
      g.fill()
      g.fillStyle = "#ffc21f"
      star(g, s / 2, s * 0.62, s * 0.2, s * 0.09)
      g.fill()
      break
    }
  }
  return c
}

const PERK_COLORS: Record<Perk, string> = { sticky: "#ffb02e", zoomies: "#5fd0ff", bigbonk: "#ff6a5a", magnet: "#c06aff", quick: "#5fe08a", bouncy: "#ff8fc0" }

export function perkIcon(perk: Perk | "none", size = 34): HTMLCanvasElement {
  const { c, g } = canvasFor(size)
  if (!g) return c
  const s = size
  if (perk === "none") return c
  const col = PERK_COLORS[perk]
  g.lineCap = "round"
  g.lineJoin = "round"
  switch (perk) {
    case "sticky":
      g.fillStyle = col
      g.beginPath()
      g.moveTo(s * 0.2, s * 0.25)
      g.lineTo(s * 0.8, s * 0.25)
      g.lineTo(s * 0.8, s * 0.45)
      g.quadraticCurveTo(s * 0.7, s * 0.5, s * 0.66, s * 0.7)
      g.quadraticCurveTo(s * 0.62, s * 0.85, s * 0.56, s * 0.7)
      g.quadraticCurveTo(s * 0.5, s * 0.5, s * 0.4, s * 0.55)
      g.quadraticCurveTo(s * 0.34, s * 0.9, s * 0.28, s * 0.6)
      g.quadraticCurveTo(s * 0.24, s * 0.47, s * 0.2, s * 0.45)
      g.closePath()
      g.fill()
      g.fillStyle = "rgba(255,255,255,0.6)"
      ellipseAt(g, s * 0.32, s * 0.33, s * 0.08, s * 0.04)
      g.fill()
      break
    case "zoomies":
      g.fillStyle = col
      g.beginPath()
      g.moveTo(s * 0.58, s * 0.08)
      g.lineTo(s * 0.24, s * 0.56)
      g.lineTo(s * 0.48, s * 0.56)
      g.lineTo(s * 0.4, s * 0.92)
      g.lineTo(s * 0.78, s * 0.42)
      g.lineTo(s * 0.54, s * 0.42)
      g.closePath()
      g.fill()
      break
    case "bigbonk":
      g.fillStyle = col
      star(g, s / 2, s / 2, s * 0.44, s * 0.2, 8)
      g.fill()
      g.fillStyle = "#fff4c0"
      star(g, s / 2, s / 2, s * 0.22, s * 0.1, 8)
      g.fill()
      break
    case "magnet":
      g.strokeStyle = col
      g.lineWidth = s * 0.18
      g.beginPath()
      g.arc(s / 2, s * 0.45, s * 0.24, Math.PI, 0, true)
      g.stroke()
      g.strokeStyle = "#ffffff"
      g.lineWidth = s * 0.18
      g.beginPath()
      g.moveTo(s * 0.26, s * 0.42)
      g.lineTo(s * 0.26, s * 0.28)
      g.moveTo(s * 0.74, s * 0.42)
      g.lineTo(s * 0.74, s * 0.28)
      g.stroke()
      g.strokeStyle = col
      g.lineWidth = s * 0.18
      g.beginPath()
      g.moveTo(s * 0.26, s * 0.45)
      g.lineTo(s * 0.26, s * 0.42)
      g.moveTo(s * 0.74, s * 0.45)
      g.lineTo(s * 0.74, s * 0.42)
      g.stroke()
      break
    case "quick": {
      g.strokeStyle = col
      g.lineWidth = s * 0.12
      g.beginPath()
      g.arc(s / 2, s / 2, s * 0.32, -Math.PI * 0.35, Math.PI * 1.35)
      g.stroke()
      g.fillStyle = col
      g.beginPath()
      g.moveTo(s * 0.72, s * 0.12)
      g.lineTo(s * 0.86, s * 0.34)
      g.lineTo(s * 0.62, s * 0.34)
      g.closePath()
      g.fill()
      g.lineWidth = s * 0.09
      g.beginPath()
      g.moveTo(s / 2, s / 2)
      g.lineTo(s / 2, s * 0.32)
      g.moveTo(s / 2, s / 2)
      g.lineTo(s * 0.64, s * 0.56)
      g.stroke()
      break
    }
    case "bouncy":
      g.strokeStyle = col
      g.lineWidth = s * 0.1
      g.beginPath()
      for (let i = 0; i <= 6; i++) {
        const y = s * (0.85 - i * 0.1)
        const x = s * (i % 2 === 0 ? 0.3 : 0.7)
        if (i === 0) g.moveTo(s * 0.5, y)
        else g.lineTo(x, y)
      }
      g.stroke()
      g.fillStyle = col
      ellipseAt(g, s / 2, s * 0.18, s * 0.16, s * 0.1)
      g.fill()
      break
  }
  return c
}

const thumbs = new Map<string, HTMLCanvasElement>()

/** A little picture of an arena from above: its floor, edge and features. */
export function arenaIcon(id: ArenaId, w = 52, hgt = 34): HTMLCanvasElement {
  const key = `${id}:${w}x${hgt}`
  const { c, g } = canvasFor(hgt, w)
  if (!g) return c
  const known = thumbs.get(key)
  if (known) {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.drawImage(known, 0, 0)
    return c
  }
  const a = ARENAS[id]
  const p = PLACES[id]
  const sx = (w - 4) / (a.w + 2)
  const sy = (hgt - 4) / (a.d + 2)
  const s = Math.min(sx, sy)
  const X = (x: number) => w / 2 + x * s
  const Y = (y: number) => hgt / 2 + y * s
  g.fillStyle = id === "pond" ? "#3a95dc" : id === "clouds" ? "#9ccaff" : p.outsideTop
  g.beginPath()
  g.roundRect(0, 0, w, hgt, 8)
  g.fill()
  g.fillStyle = p.edgeTop
  g.beginPath()
  if (a.shape === "oval") g.ellipse(X(0), Y(0), (a.w / 2 + 0.6) * s, (a.d / 2 + 0.6) * s, 0, 0, Math.PI * 2)
  else g.roundRect(X(-a.w / 2 - 0.6), Y(-a.d / 2 - 0.6), (a.w + 1.2) * s, (a.d + 1.2) * s, (a.corner + 0.6) * s)
  g.fill()
  g.fillStyle = p.floor
  g.beginPath()
  if (a.shape === "oval") g.ellipse(X(0), Y(0), (a.w / 2) * s, (a.d / 2) * s, 0, 0, Math.PI * 2)
  else g.roundRect(X(-a.w / 2), Y(-a.d / 2), a.w * s, a.d * s, a.corner * s)
  g.fill()
  for (const o of a.obstacles) {
    g.fillStyle = o.kind === "stump" ? "#a8703c" : "#ff4d5e"
    ellipseAt(g, X(o.x), Y(o.y), o.r * s * 1.2, o.r * s * 1.2)
    g.fill()
  }
  for (const b of a.belts) {
    g.fillStyle = "#3b3f4a"
    g.fillRect(X(b.x - b.w / 2), Y(b.y - b.d / 2), b.w * s, b.d * s)
  }
  if (a.spoon > 0) {
    g.strokeStyle = "#8a5a2a"
    g.lineWidth = Math.max(2, s * 0.6)
    g.beginPath()
    g.moveTo(X(-a.spoon), Y(0))
    g.lineTo(X(a.spoon), Y(0))
    g.stroke()
  }
  if (a.wind) {
    g.strokeStyle = "rgba(120,160,230,0.9)"
    g.lineWidth = 2
    for (const dy of [-0.25, 0.1]) {
      g.beginPath()
      g.moveTo(X(-a.w * 0.3), Y(a.d * dy))
      g.quadraticCurveTo(X(0), Y(a.d * dy - 1.5), X(a.w * 0.3), Y(a.d * dy))
      g.stroke()
    }
  }
  if (a.ice) {
    g.fillStyle = "rgba(255,255,255,0.9)"
    ellipseAt(g, X(-a.w * 0.15), Y(-a.d * 0.1), a.w * 0.12 * s, 1.5)
    g.fill()
  }
  const keep = document.createElement("canvas")
  keep.width = c.width
  keep.height = c.height
  keep.getContext("2d")?.drawImage(c, 0, 0)
  thumbs.set(key, keep)
  return c
}

/** A trophy: a cup, gold when won, a shadow when not yet. */
export function trophyIcon(index: number, won: boolean, size = 40): HTMLCanvasElement {
  const { c, g } = canvasFor(size)
  if (!g) return c
  const s = size
  const gold = won ? "#ffc21f" : "rgba(60,40,90,0.35)"
  const deep = won ? "#b67b00" : "rgba(60,40,90,0.25)"
  g.fillStyle = deep
  g.beginPath()
  g.roundRect(s * 0.3, s * 0.78, s * 0.4, s * 0.12, s * 0.04)
  g.fill()
  g.fillRect(s * 0.45, s * 0.6, s * 0.1, s * 0.2)
  g.fillStyle = gold
  g.beginPath()
  g.moveTo(s * 0.22, s * 0.12)
  g.lineTo(s * 0.78, s * 0.12)
  g.quadraticCurveTo(s * 0.78, s * 0.62, s / 2, s * 0.64)
  g.quadraticCurveTo(s * 0.22, s * 0.62, s * 0.22, s * 0.12)
  g.fill()
  g.strokeStyle = gold
  g.lineWidth = s * 0.06
  g.beginPath()
  g.arc(s * 0.2, s * 0.3, s * 0.1, Math.PI * 0.5, Math.PI * 1.5)
  g.arc(s * 0.8, s * 0.3, s * 0.1, Math.PI * 1.5, Math.PI * 0.5)
  g.stroke()
  if (won) {
    // Each trophy's own mark: a jelly of its colour on the cup.
    drawJelly(g, index % 6, s / 2, s * 0.46, s * 0.26)
  }
  return c
}

/** The crate a problem opens. */
export function drawCrate(g: CanvasRenderingContext2D, x: number, y: number, w: number, open: boolean): void {
  const h = w * 0.7
  g.fillStyle = "#c98a4a"
  g.beginPath()
  g.roundRect(x - w / 2, y - h, w, h, w * 0.08)
  g.fill()
  g.strokeStyle = "#7a4a1e"
  g.lineWidth = Math.max(2, w * 0.05)
  g.stroke()
  g.beginPath()
  g.moveTo(x - w / 2, y - h * 0.5)
  g.lineTo(x + w / 2, y - h * 0.5)
  g.moveTo(x - w * 0.2, y - h)
  g.lineTo(x - w * 0.2, y)
  g.moveTo(x + w * 0.2, y - h)
  g.lineTo(x + w * 0.2, y)
  g.stroke()
  // The lid: on, or flipped up.
  g.fillStyle = "#e0a464"
  g.save()
  if (open) {
    g.translate(x - w / 2, y - h)
    g.rotate(-0.9)
    g.beginPath()
    g.roundRect(0, -w * 0.16, w * 1.02, w * 0.16, w * 0.05)
    g.fill()
    g.stroke()
  } else {
    g.beginPath()
    g.roundRect(x - w * 0.54, y - h - w * 0.14, w * 1.08, w * 0.16, w * 0.05)
    g.fill()
    g.stroke()
  }
  g.restore()
  if (!open) {
    g.fillStyle = "#ffd24a"
    star(g, x, y - h * 0.5, w * 0.12, w * 0.05)
    g.fill()
  }
}

/** A wardrobe item on its own: a coat on the critter, a tray with jellies on it, a topper on a short stack. */
export function paintItem(g: CanvasRenderingContext2D, shelf: string, id: string, look: Look, cx: number, cy: number, r: number, time = 0): void {
  if (shelf === "coat") {
    drawCritter(g, { ...look, coat: id }, { ...restPose(time), mood: "happy" }, cx, cy + r * 0.95, r * 0.6, false)
    return
  }
  if (shelf === "tray") {
    drawTray(g, id, cx, cy + r * 0.3, r * 1.5)
    stackOf(g, cx, cy + r * 0.28, r * 0.8, [0, 3])
    return
  }
  const h = stackOf(g, cx, cy + r * 0.7, r * 0.9, [4, 1])
  drawTopper(g, id, cx, cy + r * 0.7 - h + 2, r * 0.9, time)
}
