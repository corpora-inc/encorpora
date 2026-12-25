// Small pictures for the choices and the book, drawn in code onto canvases:
// modes, arenas, powers, trophies, the crate.

import { TROPHIES, type TrophyId } from "../career.ts"
import { pennantOf } from "../cup.ts"
import type { Goal } from "../goals.ts"
import { type ArenaId, ARENAS } from "../sim/arenas.ts"
import type { CastId } from "../sim/cast.ts"
import { GOLD, type Perk } from "../sim/sim.ts"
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
    case "duel":
      drawCritter(g, { cast: "you" }, { ...restPose(), mood: "fierce", face: 1 }, s * 0.28, s * 0.92, s * 0.2, false)
      drawCritter(g, { cast: "bonko" }, { ...restPose(), mood: "fierce", face: -1 }, s * 0.74, s * 0.92, s * 0.2, false)
      g.fillStyle = "#ffcf3a"
      star(g, s / 2, s * 0.26, s * 0.2, s * 0.09, 6)
      g.fill()
      break
    case "cup":
      paintCup(g, s, "#ffc21f", "#b67b00")
      drawJelly(g, 0, s / 2, s * 0.46, s * 0.3)
      break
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

function paintCup(g: CanvasRenderingContext2D, s: number, gold: string, deep: string): void {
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
}

const face = (g: CanvasRenderingContext2D, cast: CastId, x: number, y: number, r: number, mood: "happy" | "fierce" | "proud" = "happy") => drawCritter(g, { cast }, { ...restPose(0.4), mood }, x, y, r, false)

/** Each trophy its own picture, on a plinth: what it was won for. */
const EMBLEMS: Record<TrophyId, (g: CanvasRenderingContext2D, s: number) => void> = {
  "first-win": (g, s) => {
    paintCup(g, s * 0.9, "#ffc21f", "#b67b00")
  },
  "hat-trick": (g, s) => {
    g.fillStyle = "#ffc21f"
    for (const [x, y] of [
      [0.25, 0.5],
      [0.5, 0.26],
      [0.75, 0.5],
    ] as const) {
      star(g, s * x, s * y, s * 0.19, s * 0.085)
      g.fill()
    }
  },
  pinner: (g, s) => {
    g.fillStyle = "#b0703c"
    g.fillRect(s * 0.74, s * 0.12, s * 0.14, s * 0.62)
    face(g, "fizz", s * 0.55, s * 0.74, s * 0.19)
    g.fillStyle = "#ff8a3d"
    star(g, s * 0.24, s * 0.42, s * 0.2, s * 0.09, 7)
    g.fill()
  },
  tall: (g, s) => {
    stackOf(g, s / 2, s * 0.76, s * 0.34, [0, 2, 4, 3, 5])
  },
  "sky-high": (g, s) => {
    g.fillStyle = "#cfe6ff"
    for (const [x, y, r] of [
      [0.3, 0.3, 0.16],
      [0.5, 0.24, 0.2],
      [0.7, 0.32, 0.15],
    ] as const) {
      ellipseAt(g, s * x, s * y, s * r, s * r * 0.6)
      g.fill()
    }
    stackOf(g, s / 2, s * 0.78, s * 0.24, [1, 0, 4, 3, 5, 2, 0, 1])
  },
  "gold-rush": (g, s) => {
    drawJelly(g, GOLD, s * 0.32, s * 0.72, s * 0.36)
    drawJelly(g, GOLD, s * 0.68, s * 0.72, s * 0.36)
    drawJelly(g, GOLD, s * 0.5, s * 0.55, s * 0.36)
  },
  "every-arena": (g, s) => {
    const cols = [PLACES.green.floor, PLACES.bloom.edgeTop, "#7cc4f4", "#c9d6fb", PLACES.factory.edgeTop]
    for (const [i, c] of cols.entries()) {
      const a = -Math.PI / 2 + (i / 5) * Math.PI * 2
      g.fillStyle = c
      ellipseAt(g, s / 2 + Math.cos(a) * s * 0.24, s * 0.44 + Math.sin(a) * s * 0.24, s * 0.13, s * 0.13)
      g.fill()
      g.strokeStyle = "rgba(42,24,64,0.6)"
      g.lineWidth = 1
      g.stroke()
    }
  },
  buddies: (g, s) => {
    face(g, "gobbo", s * 0.26, s * 0.74, s * 0.17)
    face(g, "clank", s * 0.75, s * 0.74, s * 0.17)
    face(g, "you", s * 0.5, s * 0.78, s * 0.2, "proud")
  },
  wob: (g, s) => {
    face(g, "wob", s / 2, s * 0.78, s * 0.32, "fierce")
  },
  "last-in": (g, s) => {
    g.fillStyle = "#4aa8ff"
    ellipseAt(g, s / 2, s * 0.66, s * 0.42, s * 0.14)
    g.fill()
    g.fillStyle = "#eaf7ff"
    ellipseAt(g, s / 2, s * 0.6, s * 0.26, s * 0.09)
    g.fill()
    face(g, "you", s / 2, s * 0.6, s * 0.2, "proud")
  },
  daily: (g, s) => {
    g.fillStyle = "#ffffff"
    g.strokeStyle = "#8a7aa8"
    g.lineWidth = 1.2
    g.beginPath()
    g.roundRect(s * 0.18, s * 0.14, s * 0.64, s * 0.6, s * 0.08)
    g.fill()
    g.stroke()
    g.fillStyle = "#ff5a7a"
    g.fillRect(s * 0.18, s * 0.17, s * 0.64, s * 0.14)
    g.fillStyle = "#ffc21f"
    for (const x of [0.32, 0.5, 0.68]) {
      star(g, s * x, s * 0.52, s * 0.09, s * 0.04)
      g.fill()
    }
  },
  "book-half": (g, s) => book(g, s, 0.5),
  "book-full": (g, s) => book(g, s, 1),
  smartest: (g, s) => {
    face(g, "zigzag", s / 2, s * 0.76, s * 0.24)
    g.fillStyle = "#7b4fd8"
    for (const x of [0.32, 0.5, 0.68]) {
      ellipseAt(g, s * x, s * 0.13, s * 0.06, s * 0.06)
      g.fill()
    }
  },
  comeback: (g, s) => {
    g.strokeStyle = "#4fb83a"
    g.lineWidth = s * 0.12
    g.lineCap = "round"
    g.lineJoin = "round"
    g.beginPath()
    g.moveTo(s * 0.16, s * 0.3)
    g.lineTo(s * 0.4, s * 0.64)
    g.lineTo(s * 0.76, s * 0.22)
    g.moveTo(s * 0.54, s * 0.2)
    g.lineTo(s * 0.78, s * 0.2)
    g.lineTo(s * 0.8, s * 0.44)
    g.stroke()
  },
  stars: (g, s) => {
    g.fillStyle = "#ffc21f"
    star(g, s / 2, s * 0.44, s * 0.34, s * 0.15)
    g.fill()
    g.fillStyle = "#fff4b0"
    star(g, s / 2, s * 0.44, s * 0.17, s * 0.08)
    g.fill()
  },
  pip: (g, s) => {
    g.fillStyle = "#2c2a6a"
    ellipseAt(g, s / 2, s * 0.44, s * 0.36, s * 0.34)
    g.fill()
    face(g, "pip", s / 2, s * 0.7, s * 0.17)
  },
  friend: (g, s) => {
    drawCritter(g, { cast: "gobbo", scarf: "#ffd04a" }, { ...restPose(0.4), mood: "proud" }, s * 0.5, s * 0.78, s * 0.24, false)
    heart(g, s * 0.8, s * 0.24, s * 0.13)
  },
  friends: (g, s) => {
    for (const [i, c] of (["fizz", "bonko", "gloop", "snoot"] as const).entries()) drawCritter(g, { cast: c, scarf: "#ffd04a" }, restPose(0.4), s * (0.17 + i * 0.22), s * 0.78, s * 0.13, false)
    heart(g, s * 0.5, s * 0.26, s * 0.2)
  },
  cup: (g, s) => {
    paintCup(g, s * 0.9, "#ffc21f", "#b67b00")
    drawJelly(g, 0, s * 0.45, s * 0.42, s * 0.28)
  },
}

export function heart(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.fillStyle = "#ff4f7b"
  g.beginPath()
  g.moveTo(x, y + r)
  g.bezierCurveTo(x - r * 1.6, y - r * 0.1, x - r * 0.8, y - r * 1.2, x, y - r * 0.35)
  g.bezierCurveTo(x + r * 0.8, y - r * 1.2, x + r * 1.6, y - r * 0.1, x, y + r)
  g.fill()
}

function book(g: CanvasRenderingContext2D, s: number, full: number): void {
  g.fillStyle = "#7b4fd8"
  g.beginPath()
  g.roundRect(s * 0.14, s * 0.16, s * 0.72, s * 0.56, s * 0.06)
  g.fill()
  g.fillStyle = "#fff8ec"
  g.fillRect(s * 0.19, s * 0.21, s * 0.29, s * 0.46)
  g.fillRect(s * 0.52, s * 0.21, s * 0.29, s * 0.46)
  for (let i = 0; i < 8; i++) {
    const on = i < 8 * full
    g.fillStyle = on ? "#ffc21f" : "rgba(123,79,216,0.25)"
    ellipseAt(g, s * ((i < 4 ? 0.26 : 0.59) + (i % 2) * 0.15), s * (0.32 + (Math.floor(i / 2) % 2) * 0.22), s * 0.05, s * 0.05)
    g.fill()
  }
}

/** A trophy: its own picture on a plinth; not yet won, the same picture, faint. */
export function trophyIcon(index: number, won: boolean, size = 40): HTMLCanvasElement {
  const { c, g } = canvasFor(size)
  if (!g) return c
  const id = TROPHIES[index]?.id
  g.fillStyle = won ? "#b67b00" : "#c9c0d8"
  g.beginPath()
  g.roundRect(size * 0.24, size * 0.84, size * 0.52, size * 0.12, size * 0.04)
  g.fill()
  if (id) EMBLEMS[id](g, size)
  // Not yet won: the same picture, pale and without its colours (style.css).
  if (!won) c.classList.add("unwon")
  return c
}

const PENNANT_COLORS = ["#ff4f7b", "#ffd04a", "#45a8ff", "#69d84a", "#ff9a2e", "#a874ff"]

/** A Jam Cup pennant, hanging from (x, y): `n` counts from 1. */
export function drawPennant(g: CanvasRenderingContext2D, n: number, x: number, y: number, w: number, sway = 0): void {
  const p = pennantOf(n)
  const h = w * 1.35
  g.save()
  g.translate(x, y)
  g.transform(1, 0, sway, 1, 0, 0)
  g.beginPath()
  g.moveTo(-w / 2, 0)
  g.lineTo(w / 2, 0)
  if (p.cut === 0) g.lineTo(0, h)
  else if (p.cut === 1) {
    g.lineTo(w / 2, h * 0.92)
    g.lineTo(0, h * 0.68)
    g.lineTo(-w / 2, h * 0.92)
  } else {
    g.lineTo(w / 2, h * 0.55)
    g.quadraticCurveTo(w * 0.45, h * 0.95, 0, h * 0.95)
    g.quadraticCurveTo(-w * 0.45, h * 0.95, -w / 2, h * 0.55)
  }
  g.closePath()
  g.fillStyle = PENNANT_COLORS[p.a] as string
  g.fill()
  g.strokeStyle = "rgba(42,24,64,0.7)"
  g.lineWidth = Math.max(1, w * 0.05)
  g.stroke()
  g.fillStyle = PENNANT_COLORS[p.b] as string
  g.fillRect(-w / 2, 0, w, h * 0.13)
  const my = h * 0.38
  if (p.mark === 0) star(g, 0, my, w * 0.2, w * 0.09)
  else if (p.mark === 1) ellipseAt(g, 0, my, w * 0.16, w * 0.16)
  else if (p.mark === 2) {
    g.beginPath()
    g.rect(-w * 0.22, my - w * 0.13, w * 0.44, w * 0.09)
    g.rect(-w * 0.17, my + w * 0.05, w * 0.34, w * 0.09)
  } else if (p.mark === 3) star(g, 0, my, w * 0.2, w * 0.12, 4)
  else {
    g.beginPath()
    g.moveTo(-w * 0.2, my + w * 0.13)
    g.lineTo(0, my - w * 0.17)
    g.lineTo(w * 0.2, my + w * 0.13)
    g.closePath()
  }
  g.fill()
  g.strokeStyle = "rgba(42,24,64,0.5)"
  g.stroke()
  g.restore()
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

/** A hand with one finger out, its tip at the top: what to do, shown and not told. */
export function handPicture(size: number): HTMLElement {
  const { c, g } = canvasFor(size)
  if (!g) return c
  const u = size / 60
  g.scale(u, u)
  g.fillStyle = "#ffffff"
  g.strokeStyle = "#2a1f3d"
  g.lineWidth = 3.5
  g.lineJoin = "round"
  g.beginPath()
  // The finger, three knuckles, the palm, the thumb.
  g.moveTo(16, 32)
  g.lineTo(16, 9)
  g.quadraticCurveTo(16, 3, 22, 3)
  g.quadraticCurveTo(28, 3, 28, 9)
  g.lineTo(28, 24)
  g.quadraticCurveTo(33, 20, 37, 26)
  g.quadraticCurveTo(42, 23, 45, 29)
  g.quadraticCurveTo(51, 27, 52, 35)
  g.lineTo(51, 45)
  g.quadraticCurveTo(48, 57, 35, 57)
  g.lineTo(29, 57)
  g.quadraticCurveTo(21, 57, 16, 49)
  g.lineTo(6, 37)
  g.quadraticCurveTo(4, 31, 10, 30)
  g.closePath()
  g.fill()
  g.stroke()
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(37, 27)
  g.lineTo(37, 34)
  g.moveTo(45, 30)
  g.lineTo(45, 36)
  g.stroke()
  return c
}

// ─── Goals ───────────────────────────────────────────────────────────────────

/** A comic burst: the mark of a bonk in every goal that asks for one. */
function burst(g: CanvasRenderingContext2D, x: number, y: number, r: number, color = "#ff4f7b"): void {
  g.fillStyle = color
  star(g, x, y, r, r * 0.52, 8)
  g.fill()
}

function crown(g: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  g.fillStyle = "#ffc21f"
  g.strokeStyle = "#8a5f00"
  g.lineWidth = Math.max(1, w * 0.06)
  g.beginPath()
  g.moveTo(x - w / 2, y + w * 0.32)
  g.lineTo(x - w / 2, y - w * 0.18)
  g.lineTo(x - w / 4, y + w * 0.05)
  g.lineTo(x, y - w * 0.34)
  g.lineTo(x + w / 4, y + w * 0.05)
  g.lineTo(x + w / 2, y - w * 0.18)
  g.lineTo(x + w / 2, y + w * 0.32)
  g.closePath()
  g.fill()
  g.stroke()
}

/** What a goal asks, drawn: a tower, a face with a burst on it, a wall, a crown. The number is beside it (hud.ts). */
export function paintGoal(g: CanvasRenderingContext2D, goal: Goal, cloud: boolean, s: number): void {
  const who = (cast: CastId, y = 0.98, r = 0.3, x = 0.5) => drawCritter(g, { cast }, { ...restPose(0.4), mood: "oof" }, s * x, s * y, s * r, false)
  switch (goal.kind) {
    case "carry":
      stackOf(g, s / 2, s * 0.95, s * 0.66, [0, 2, 3, 1])
      break
    case "bonks":
      burst(g, s / 2, s / 2, s * 0.48)
      burst(g, s / 2, s / 2, s * 0.27, "#fff3b0")
      break
    case "pins":
      // Squashed against a wall of bricks.
      g.fillStyle = "#8a4a2a"
      g.fillRect(s * 0.66, s * 0.04, s * 0.32, s * 0.92)
      g.fillStyle = "#d98a5a"
      for (let i = 0; i < 4; i++) g.fillRect(s * (i % 2 ? 0.69 : 0.76), s * (0.08 + i * 0.22), s * 0.19, s * 0.17)
      drawCritter(g, { cast: "gobbo" }, { ...restPose(0.4), mood: "oof", squash: -0.2 }, s * 0.42, s * 0.96, s * 0.27, false)
      break
    case "golds":
      drawJelly(g, GOLD, s / 2, s * 0.76, s * 0.8)
      break
    case "star":
      burst(g, s / 2, s / 2, s * 0.5, "#fff0a0")
      drawJelly(g, GOLD, s / 2, s * 0.74, s * 0.72, 1, 1.3)
      break
    case "rush":
      // The bell, and jellies under it.
      g.fillStyle = "#e09a00"
      g.beginPath()
      g.roundRect(s * 0.3, s * 0.06, s * 0.4, s * 0.36, [s * 0.2, s * 0.2, s * 0.04, s * 0.04])
      g.fill()
      ellipseAt(g, s / 2, s * 0.46, s * 0.07, s * 0.07)
      g.fill()
      drawJelly(g, 0, s * 0.28, s * 0.95, s * 0.44)
      drawJelly(g, 2, s * 0.72, s * 0.95, s * 0.44)
      break
    case "snatch":
      // Off one tower and onto another.
      stackOf(g, s * 0.26, s * 0.95, s * 0.42, [2, 2, 2])
      stackOf(g, s * 0.76, s * 0.95, s * 0.42, [0])
      g.strokeStyle = "#5a32b0"
      g.lineWidth = s * 0.09
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(s * 0.3, s * 0.3)
      g.quadraticCurveTo(s * 0.62, s * 0.0, s * 0.76, s * 0.46)
      g.moveTo(s * 0.6, s * 0.38)
      g.lineTo(s * 0.76, s * 0.5)
      g.lineTo(s * 0.88, s * 0.34)
      g.stroke()
      break
    case "rival":
    case "wob":
      who(goal.kind === "wob" ? "wob" : (goal.target ?? "gobbo"), 0.98, goal.kind === "wob" ? 0.34 : 0.36, 0.46)
      burst(g, s * 0.8, s * 0.22, s * 0.21)
      break
    case "topple":
      // The crown, knocked off.
      stackOf(g, s * 0.36, s * 0.95, s * 0.5, [2, 0, 3])
      g.save()
      g.translate(s * 0.7, s * 0.3)
      g.rotate(0.6)
      crown(g, 0, 0, s * 0.5)
      g.restore()
      break
    case "top3":
      // The steps, as many lit as will do.
      for (const [i, [x, h]] of ([[0.37, 0.62], [0.06, 0.42], [0.68, 0.28]] as const).entries()) {
        g.fillStyle = i < goal.n ? "#ffc21f" : "#c9c0d8"
        g.fillRect(s * x, s * (0.95 - h), s * 0.28, s * h)
      }
      break
    case "win":
      crown(g, s / 2, s * 0.52, s * 0.84)
      break
    case "lead":
      stackOf(g, s / 2, s * 0.97, s * 0.5, [2, 0])
      crown(g, s / 2, s * 0.36, s * 0.6)
      break
    case "splash":
      who("bonko", 0.72, 0.28)
      g.fillStyle = cloud ? "#ffffff" : "#3f9cf0"
      g.strokeStyle = cloud ? "#7aa6d0" : "#1f64a8"
      g.lineWidth = s * 0.05
      for (const [x, r] of [[0.2, 0.17], [0.8, 0.17], [0.5, 0.2]] as const) {
        ellipseAt(g, s * x, s * 0.82, s * r, s * r * 0.8)
        g.fill()
        g.stroke()
      }
      break
    case "dry":
      // Feet on the floor, a tick beside it.
      drawCritter(g, { cast: "you" }, { ...restPose(0.4), mood: "proud" }, s * 0.4, s * 0.84, s * 0.29, false)
      g.fillStyle = cloud ? "#7aa6d0" : "#3f9cf0"
      g.fillRect(s * 0.04, s * 0.86, s * 0.92, s * 0.1)
      g.strokeStyle = "#2a8a1e"
      g.lineWidth = s * 0.11
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(s * 0.68, s * 0.3)
      g.lineTo(s * 0.78, s * 0.42)
      g.lineTo(s * 0.94, s * 0.14)
      g.stroke()
      break
  }
}

export function goalIcon(goal: Goal, arena: ArenaId, size: number): HTMLCanvasElement {
  const { c, g } = canvasFor(size)
  if (g) paintGoal(g, goal, ARENAS[arena].edge === "cloud", size)
  return c
}
