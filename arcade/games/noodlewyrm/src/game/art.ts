// The soup garden, drawn: noodles, heads, dumplings, guests, bowls. One hand:
// round brushed shapes, a brown ink line, flat color with one light on it.

import { pathOf } from "../core/knots.ts"
import type { Mood } from "./moods.ts"

type G = CanvasRenderingContext2D
export type P = { readonly x: number; readonly y: number }
export const INK = "#4a2318"
const TAU = Math.PI * 2

const dot = (g: G, x: number, y: number, r: number, color?: string) => {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  if (color) {
    g.fillStyle = color
    g.fill()
  }
}
const oval = (g: G, x: number, y: number, rx: number, ry: number, turn: number, color?: string) => {
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, TAU)
  if (color) {
    g.fillStyle = color
    g.fill()
  }
}
const line = (g: G, pts: readonly (readonly [number, number])[], close = false) => {
  g.beginPath()
  pts.forEach(([x, y], i) => {
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  })
  if (close) g.closePath()
}

// ─── The gardens ─────────────────────────────────────────────────────────────

export type Soup = { readonly broth: string; readonly pool: string; readonly line: string; readonly bit: string; readonly dark?: boolean }
export const SOUPS: Readonly<Record<string, Soup>> = {
  broth: { broth: "#f2bd57", pool: "#f7cd78", line: "#dfa23c", bit: "#5d9440" },
  stones: { broth: "#d8c48a", pool: "#e5d6a6", line: "#bfa866", bit: "#4f8a5a" },
  hop: { broth: "#f0a06a", pool: "#f6b688", line: "#d98348", bit: "#7a9a36" },
  friend: { broth: "#a9cf9a", pool: "#bfdeb1", line: "#86b377", bit: "#3f7f4b" },
  moon: { broth: "#27305c", pool: "#303b6e", line: "#3a467f", bit: "#7f8fd0", dark: true },
  whirl: { broth: "#8ccbc9", pool: "#a5dad7", line: "#69afae", bit: "#3c7f6d" },
  drift: { broth: "#8fbce0", pool: "#a7cdea", line: "#6d9fc7", bit: "#3f7f6d" },
  wall: { broth: "#d99ab0", pool: "#e6b1c3", line: "#bd788f", bit: "#5d8b4a" },
  ringpot: { broth: "#e9b48f", pool: "#f3c8a8", line: "#cf946b", bit: "#4f7f4a" },
  clover: { broth: "#b9cf7c", pool: "#cbdd97", line: "#98b05a", bit: "#3d6f3a" },
  round: { broth: "#c9b3dc", pool: "#d8c6e7", line: "#a78fbd", bit: "#5a7f4a" },
  twin: { broth: "#9fd0b8", pool: "#b6decb", line: "#7bb096", bit: "#3c7458" },
}

/** The soup itself, still: pools of oil, scallion rings, herbs. `n` cells of `c` pixels from 0, 0. */
export function drawSoup(g: G, soup: Soup, n: number, c: number, seed: number): void {
  const w = n * c
  g.fillStyle = soup.broth
  g.fillRect(0, 0, w, w)
  // Soft pools, one in every other cell: a way to count cells with no lines.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + y) % 2 === 0) dot(g, (x + 0.5) * c, (y + 0.5) * c, c * 0.46, soup.pool)
  let s = seed * 7919 + 13
  const next = () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
  for (let i = 0; i < 9; i++) {
    const [x, y, r] = [next() * w, next() * w, c * (0.1 + next() * 0.08)]
    g.globalAlpha = 0.5
    if (i % 3 === 0) {
      g.save()
      g.translate(x, y)
      g.rotate(next() * TAU)
      oval(g, 0, 0, r * 2, r * 0.8, 0, soup.bit)
      g.restore()
    } else {
      dot(g, x, y, r)
      g.strokeStyle = soup.bit
      g.lineWidth = r * 0.55
      g.stroke()
    }
    g.globalAlpha = 1
  }
}
/** Where the bowl itself comes up through the soup, in one piece: the field has the shape that is left. */
export function drawClay(g: G, id: string, cells: readonly number[], n: number, c: number): void {
  const z = GLAZES[id] ?? (GLAZES["clay"] as Glaze)
  const has = new Set(cells)
  const layer = (grow: number, down: number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    for (const cell of cells) {
      const [x, y] = [cell % n, Math.floor(cell / n)]
      g.roundRect(x * c - grow, y * c - grow + down, c + grow * 2, c + grow * 2, c * 0.3)
      // No gap between two that touch.
      if (has.has(cell + 1) && x + 1 < n) g.rect((x + 0.5) * c, y * c - grow + down, c, c + grow * 2)
      if (has.has(cell + n)) g.rect(x * c - grow, (y + 0.5) * c + down, c + grow * 2, c)
    }
    g.fill()
  }
  layer(c * 0.02, c * 0.1, INK)
  layer(c * 0.02, 0, INK)
  layer(-c * 0.09, 0, z.edge)
  layer(-c * 0.15, -c * 0.03, z.rim)
  cells.forEach((cell, i) => {
    g.save()
    g.translate(((cell % n) + 0.5) * c, (Math.floor(cell / n) + 0.5) * c)
    glaze(g, id, c * 0.15, i, z)
    g.restore()
  })
}
export function drawStone(g: G, x: number, y: number, r: number, soup: Soup): void {
  oval(g, x, y + r * 0.16, r * 0.98, r * 0.86, 0, "rgba(60,30,20,0.28)")
  oval(g, x, y, r * 0.94, r * 0.82, 0, INK)
  oval(g, x, y - r * 0.05, r * 0.82, r * 0.68, 0, soup.dark ? "#7d86a8" : "#8d8a86")
  oval(g, x - r * 0.2, y - r * 0.28, r * 0.42, r * 0.2, -0.2, soup.dark ? "#98a1c4" : "#b3b0aa")
  // Moss: a stone is not a dumpling, in shape or in color.
  for (const [dx, dy] of [[0.36, 0.14], [0.14, 0.32], [0.5, -0.1]] as const) dot(g, x + dx * r, y + dy * r, r * 0.13, "#5c8a47")
}
export function drawWhirl(g: G, x: number, y: number, r: number, t: number): void {
  dot(g, x, y, r, "#2f7f86")
  g.strokeStyle = "#e8fbf7"
  g.lineCap = "round"
  for (let k = 0; k < 3; k++) {
    g.beginPath()
    for (let i = 0; i <= 12; i++) {
      const a = t * -2.4 + (k * TAU) / 3 + i * 0.22
      const q = r * (0.12 + 0.07 * i)
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
    }
    g.lineWidth = r * 0.11
    g.stroke()
  }
}

// ─── The bowl ────────────────────────────────────────────────────────────────

type Glaze = { readonly rim: string; readonly edge: string; readonly mark: string }
const GLAZES: Readonly<Record<string, Glaze>> = {
  clay: { rim: "#c5653f", edge: "#8f3f24", mark: "#e08a60" },
  wave: { rim: "#f3efe2", edge: "#2f5f9a", mark: "#2f5f9a" },
  wood: { rim: "#a5713f", edge: "#6d4522", mark: "#c79259" },
  dots: { rim: "#3f7f73", edge: "#235148", mark: "#f6e3b0" },
  tile: { rim: "#e8d9b8", edge: "#a14432", mark: "#a14432" },
  vine: { rim: "#f1e8cf", edge: "#4c7a3b", mark: "#4c7a3b" },
  gold: { rim: "#4b4a52", edge: "#2a292f", mark: "#e9b949" },
  stars: { rim: "#2f3a6b", edge: "#1b2247", mark: "#ffe39a" },
  fish: { rim: "#f3efe2", edge: "#c2482f", mark: "#c2482f" },
}
/** The rim round a square of soup: `w` across the soup, `r` thick. */
export function drawBowl(g: G, id: string, w: number, r: number): void {
  const z = GLAZES[id] ?? (GLAZES["clay"] as Glaze)
  g.fillStyle = z.edge
  g.beginPath()
  g.roundRect(-r - 2, -r + 3, w + r * 2 + 4, w + r * 2 + 3, r * 1.9)
  g.fill()
  g.fillStyle = z.rim
  g.beginPath()
  g.roundRect(-r, -r, w + r * 2, w + r * 2, r * 1.7)
  g.fill()
  const n = Math.round(w / (r * 2.6))
  for (let side = 0; side < 4; side++) for (let i = 0; i < n; i++) {
    g.save()
    g.translate(w / 2, w / 2)
    g.rotate((side * Math.PI) / 2)
    g.translate(((i + 0.5) / n - 0.5) * w, -w / 2 - r * 0.5)
    glaze(g, id, r * 0.32, i, z)
    g.restore()
  }
}
function glaze(g: G, id: string, s: number, i: number, z: Glaze): void {
  g.strokeStyle = g.fillStyle = z.mark
  g.lineWidth = s * 0.5
  g.lineCap = "round"
  g.beginPath()
  if (id === "wave") {
    g.arc(0, s * 0.5, s, Math.PI, 0)
    g.stroke()
  } else if (id === "wood") {
    g.moveTo(-s * 2.4, (i % 2) * s - s * 0.5)
    g.lineTo(s * 2, (i % 2) * s - s * 0.3)
    g.stroke()
  } else if (id === "tile") {
    g.rect(-s * 0.75, -s * 0.75, s * 1.5, s * 1.5)
    if (i % 2 === 0) g.fill()
    else g.stroke()
  } else if (id === "vine") {
    g.ellipse(0, i % 2 === 0 ? -s * 0.4 : s * 0.4, s * 1.2, s * 0.5, i % 2 === 0 ? 0.5 : -0.5, 0, TAU)
    g.fill()
  } else if (id === "gold") {
    if (i % 3 !== 0) return
    g.moveTo(-s, -s * 1.4)
    g.lineTo(s * 0.2, -s * 0.2)
    g.lineTo(-s * 0.3, s * 0.4)
    g.lineTo(s, s * 1.4)
    g.stroke()
  } else if (id === "stars") {
    for (let k = 0; k < 8; k++) g.lineTo(Math.cos((k * TAU) / 8) * s * (k % 2 ? 0.4 : 1.1), Math.sin((k * TAU) / 8) * s * (k % 2 ? 0.4 : 1.1))
    g.fill()
  } else if (id === "fish") {
    g.ellipse(0, 0, s * 1.1, s * 0.6, 0, 0, TAU)
    g.fill()
    line(g, [[s * 0.8, 0], [s * 1.8, -s * 0.7], [s * 1.8, s * 0.7]], true)
    g.fill()
  } else {
    g.arc(0, 0, id === "dots" ? s * 0.7 : s * 0.5, 0, TAU)
    g.fill()
  }
}
/** One of the eight lanterns on the rim: lit, it is larger and has a flame; not, it is a ring. */
export function drawLantern(g: G, x: number, y: number, r: number, lit: number): void {
  dot(g, x, y, r * (0.8 + 0.3 * lit), INK)
  dot(g, x, y, r * (0.52 + 0.32 * lit), lit > 0 ? "#ffd75e" : "#7a4a38")
  if (lit <= 0) return
  g.beginPath()
  g.moveTo(x, y - r * 0.62 * lit)
  g.quadraticCurveTo(x + r * 0.6, y + r * 0.2, x, y + r * 0.5)
  g.quadraticCurveTo(x - r * 0.6, y + r * 0.2, x, y - r * 0.62 * lit)
  g.fillStyle = "#e2572b"
  g.fill()
}

// ─── The wyrm ────────────────────────────────────────────────────────────────

type Kind = "smooth" | "wavy" | "tube" | "ribbon" | "bead" | "bow" | "twist" | "star" | "stripe"
type Dough = { readonly main: string; readonly light: string; readonly dark: string; readonly kind: Kind }
export const DOUGHS: Readonly<Record<string, Dough>> = {
  udon: { main: "#fff4d8", light: "#ffffff", dark: "#e3c591", kind: "smooth" },
  soba: { main: "#b98e6b", light: "#d5b08e", dark: "#7f5a3f", kind: "stripe" },
  ramen: { main: "#ffe06a", light: "#fff2ad", dark: "#d9a62a", kind: "wavy" },
  spinach: { main: "#8ecb62", light: "#b9e592", dark: "#4f8f36", kind: "stripe" },
  tube: { main: "#ffc27a", light: "#ffdfb0", dark: "#d98a3a", kind: "tube" },
  beet: { main: "#e2638f", light: "#f7a3bf", dark: "#a83361", kind: "stripe" },
  ribbon: { main: "#fff0b8", light: "#ffffff", dark: "#dcae4c", kind: "ribbon" },
  bead: { main: "#f4eefc", light: "#ffffff", dark: "#b9a6d8", kind: "bead" },
  bow: { main: "#ffd3b8", light: "#fff0e4", dark: "#e08a64", kind: "bow" },
  ink: { main: "#4a4668", light: "#7f7aa8", dark: "#e9e4ff", kind: "smooth" },
  twist: { main: "#f6c85e", light: "#fff0bd", dark: "#c4552f", kind: "twist" },
  star: { main: "#ffe58f", light: "#fffbe2", dark: "#e0962c", kind: "star" },
}
const dough = (id: string): Dough => DOUGHS[id] ?? (DOUGHS["udon"] as Dough)

/** What is in the belly, by its place along the body in points; and how it is. */
export type BodyOptions = { readonly bulges?: readonly number[]; readonly glow?: boolean; readonly t: number; readonly calm?: boolean; readonly gilt?: number; /** This stretch's first point, and how many there are in all. */ readonly from?: number; readonly total?: number }

/** The body: `pts` from the neck to the tail, `per` of them to a cell, `w` thick. */
export function drawBody(g: G, id: string, pts: readonly P[], per: number, w: number, o: BodyOptions): void {
  if (pts.length < 2) return
  const d = dough(id)
  const n = pts.length
  const from = o.from ?? 0
  const total = o.total ?? n
  const way = (i: number): readonly [number, number] => {
    const a = pts[Math.max(0, i - 1)] as P
    const b = pts[Math.min(n - 1, i + 1)] as P
    const m = Math.hypot(b.x - a.x, b.y - a.y) || 1
    return [(b.x - a.x) / m, (b.y - a.y) / m]
  }
  const thin = (i: number) => Math.min(1, 0.42 + ((total - 1 - from - i) / per) * 0.36)
  const fat = (i: number) => 1 + (o.bulges ?? []).reduce((s, b) => s + 0.42 * Math.max(0, 1 - Math.abs(b - from - i) / (per * 0.7)), 0)
  const wave = d.kind === "wavy" ? w * 0.17 : 0
  const at = (i: number): P => {
    const p = pts[i] as P
    if (wave === 0) return p
    const [x, y] = way(i)
    const s = Math.sin(((from + i) / per) * 6.3 - (o.calm ? 0 : o.t * 2)) * wave * Math.min(1, (from + i) / per)
    return { x: p.x - y * s, y: p.y + x * s }
  }
  // The outline first, all of it; then the dough, so it is one body.
  const blobs = (grow: number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    for (let i = n - 1; i >= 0; i--) {
      const p = at(i)
      const k = d.kind === "bead" ? 0.78 + 0.26 * Math.abs(Math.cos(((from + i) / per) * Math.PI)) : d.kind === "bow" ? 0.62 + 0.5 * Math.abs(Math.cos(((from + i) / per) * Math.PI)) : d.kind === "ribbon" ? 1.12 : 1
      const r = (w / 2) * thin(i) * fat(i) * k + grow
      g.moveTo(p.x + r, p.y)
      g.arc(p.x, p.y, r, 0, TAU)
    }
    g.fill()
  }
  if (o.glow) {
    g.globalAlpha = 0.16
    blobs(w * 0.55, "#ffe9a0")
    g.globalAlpha = 0.24
    blobs(w * 0.25, "#ffe9a0")
    g.globalAlpha = 1
  }
  blobs(Math.max(1.6, w * 0.11), INK)
  blobs(0, d.main)
  g.lineCap = g.lineJoin = "round"
  if (o.gilt && o.gilt > from) {
    // The part of the wish that is drawn already.
    g.beginPath()
    for (let i = 0; i < Math.min(n, o.gilt - from); i++) g.lineTo(at(i).x, at(i).y)
    g.strokeStyle = "#ff8a1f"
    g.lineWidth = w * 0.34
    g.stroke()
  }
  for (let i = 0; i < n; i++) {
    const p = at(i)
    const [x, y] = way(i)
    const r = (w / 2) * thin(i) * fat(i)
    g.fillStyle = d.dark
    if (d.kind === "stripe" && (from + i) % per === Math.floor(per / 2)) oval(g, p.x, p.y, r * 0.2, r * 0.72, Math.atan2(y, x), d.dark)
    else if (d.kind === "tube" && (from + i) % per === 0 && from + i > 0) {
      oval(g, p.x, p.y, r * 0.3, r * 1.02, Math.atan2(y, x), INK)
      oval(g, p.x, p.y, r * 0.16, r * 0.76, Math.atan2(y, x), d.dark)
    } else if (d.kind === "twist" && (from + i) % 2 === 0) {
      line(g, [[p.x - y * r * 0.85 - x * r * 0.3, p.y + x * r * 0.85 - y * r * 0.3], [p.x + y * r * 0.85 + x * r * 0.3, p.y - x * r * 0.85 + y * r * 0.3]])
      g.strokeStyle = d.dark
      g.lineWidth = w * 0.09
      g.stroke()
    } else if (d.kind === "star" && (from + i) % per === Math.floor(per / 2)) {
      star(g, p.x, p.y, r * 0.8, ((from + i) / per) * 0.7)
      g.fill()
    } else if (d.kind === "ribbon" && (from + i) % 2 === 0) {
      for (const s of [-1, 1]) dot(g, p.x - y * r * 0.92 * s, p.y + x * r * 0.92 * s, r * 0.24, d.dark)
    } else if (d.kind === "smooth" && id === "ink" && (from + i) % per === 0) dot(g, p.x, p.y, r * 0.24, d.dark)
  }
  // The light along its back.
  if (d.kind === "smooth" || d.kind === "wavy" || d.kind === "bead" || d.kind === "bow") {
    g.fillStyle = d.light
    g.globalAlpha = 0.9
    for (let i = (per * 2 - (from % per) + Math.floor(per / 2)) % per; i < n; i += per) {
      const p = at(i)
      dot(g, p.x - w * 0.12, p.y - w * 0.16, w * 0.1, d.light)
    }
    g.globalAlpha = 1
  }
}
function star(g: G, x: number, y: number, r: number, turn = 0): void {
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / 5
    const q = i % 2 === 0 ? r : r * 0.48
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
  }
  g.closePath()
}

export type Face = { /** Which way it looks, -1 to 1. */ readonly lookX: number; readonly lookY: number; /** 0 shut to 1 wide. */ readonly mouth: number; readonly mood: "glad" | "blink" | Mood | "cross" | "swirl" | "odd"; readonly t: number }
/** The head, upright, so its face can always be read; `way` turns what grows from it. */
export function drawHead(g: G, id: string, hat: string, r: number, way: number, f: Face): void {
  const d = dough(id)
  const lw = Math.max(1.6, r * 0.16)
  g.lineJoin = g.lineCap = "round"
  const both = (path: () => void, color: string) => {
    path()
    g.strokeStyle = INK
    g.lineWidth = lw * 2
    g.stroke()
    g.fillStyle = color
    g.fill()
  }
  const back = way + Math.PI
  // What each has of its own, behind the face.
  for (const s of [-1, 1]) {
    if (id === "soba") both(() => oval(g, s * r * 0.95, r * 0.1, r * 0.34, r * 0.66, -s * 0.35), d.dark)
    else if (id === "ramen") for (const [x, y] of [[0.5, -0.85], [0.95, -0.45]] as const) both(() => dot(g, s * r * x, r * y, r * 0.32), d.light)
    else if (id === "spinach") both(() => line(g, [[s * r * 0.5, -r * 0.5], [s * r * 1.5, -r * 1.05], [s * r * 1, r * 0.15]], true), d.dark)
    else if (id === "beet") both(() => line(g, [[s * r * 0.2, -r * 0.7], [s * r * 0.75, -r * 1.55], [s * r * 0.85, -r * 0.45]], true), "#6aa544")
    else if (id === "ribbon") for (const a of [0.2, 0.75, -0.35]) both(() => dot(g, s * Math.cos(a) * r * 1.05, -Math.sin(a) * r * 1.05, r * 0.27), d.dark)
    else if (id === "bow") both(() => line(g, [[Math.cos(back) * r * 0.8, Math.sin(back) * r * 0.8], [Math.cos(back + s * 0.55) * r * 1.75, Math.sin(back + s * 0.55) * r * 1.75], [Math.cos(back + s * 0.12) * r * 1.5, Math.sin(back + s * 0.12) * r * 1.5]], true), "#d9482f")
    else if (id === "ink") for (const x of [0.25, 0.75]) both(() => oval(g, s * r * x, r * 0.95, r * 0.2, r * 0.38, -s * x * 0.7), d.main)
    else if (id === "twist") {
      g.beginPath()
      g.moveTo(s * r * 0.45, -r * 0.7)
      g.bezierCurveTo(s * r * 0.6, -r * 1.6, s * r * 1.6, -r * 1.5, s * r * 1.25, -r * 0.85)
      g.strokeStyle = INK
      g.lineWidth = r * 0.42
      g.stroke()
      g.strokeStyle = d.dark
      g.lineWidth = r * 0.2
      g.stroke()
    }
  }
  both(() => {
    if (id === "star") star(g, 0, r * 0.08, r * 1.5)
    else if (id === "tube") {
      g.beginPath()
      g.roundRect(-r * 0.98, -r * 0.92, r * 1.96, r * 1.86, r * 0.45)
    } else if (id === "bead") {
      dot(g, 0, 0, r * 0.88)
      for (let i = 0; i < 9; i++) {
        const a = (i * TAU) / 9
        g.moveTo(Math.cos(a) * r * 0.86 + r * 0.3, Math.sin(a) * r * 0.86)
        g.arc(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, r * 0.3, 0, TAU)
      }
    } else if (id === "soba") oval(g, 0, 0, r * 1.12, r * 0.92, 0)
    else if (id === "spinach") oval(g, 0, 0, r * 0.92, r * 1.06, 0)
    else dot(g, 0, 0, r)
  }, d.main)
  if (id === "beet" || id === "udon") for (const s of [-1, 1]) oval(g, s * r * 0.62, r * 0.3, r * 0.2, r * 0.13, 0, id === "beet" ? "#ffb9d0" : "#ffb59a")
  // The eyes.
  const white = id === "ink" ? "#f4f0ff" : "#ffffff"
  for (const s of [-1, 1]) {
    const x = s * r * 0.38 + f.lookX * r * 0.14
    const y = -r * 0.14 + f.lookY * r * 0.12
    g.strokeStyle = INK
    g.lineWidth = r * 0.13
    if (f.mood === "swirl") {
      g.beginPath()
      for (let k = 0; k < 15; k++) g.lineTo(x + Math.cos(k * 0.75 + f.t * 5) * r * 0.021 * k, y + Math.sin(k * 0.75 + f.t * 5) * r * 0.021 * k)
      g.lineWidth = r * 0.09
      g.stroke()
    } else if (f.mood === "odd") {
      const q = s < 0 ? 0.36 : 0.2
      dot(g, x, y, r * (q + 0.07), INK)
      dot(g, x, y, r * q, white)
      dot(g, x + s * r * 0.05, y - r * 0.05, r * q * 0.4, INK)
    } else if (f.mood === "star") {
      star(g, x, y, r * 0.36, f.t * 1.5)
      g.stroke()
      g.fillStyle = "#ffb21f"
      g.fill()
    } else if (f.mood === "yum" || (f.mood === "wink" && s > 0)) {
      g.beginPath()
      g.arc(x, y + r * 0.12, r * 0.22, Math.PI + 0.25, -0.25)
      g.stroke()
    } else if (f.mood === "cross") {
      const q = r * 0.2
      line(g, [[x - q, y - q], [x + q, y + q]])
      g.stroke()
      line(g, [[x + q, y - q], [x - q, y + q]])
      g.stroke()
    } else if (f.mood === "blink") {
      g.beginPath()
      g.arc(x, y - r * 0.05, r * 0.2, 0.2, Math.PI - 0.2)
      g.stroke()
    } else {
      const wide = f.mood === "wide" ? 1.32 : 1
      dot(g, x, y, r * (0.26 * wide + 0.07), INK)
      dot(g, x, y, r * 0.26 * wide, white)
      dot(g, x + f.lookX * r * 0.1, y + f.lookY * r * 0.1, r * 0.16, INK)
      dot(g, x + f.lookX * r * 0.1 - r * 0.06, y + f.lookY * r * 0.1 - r * 0.07, r * 0.055, "#ffffff")
    }
  }
  const my = r * 0.4 + f.lookY * r * 0.1
  if (f.mood === "puff") {
    // Cheeks full, and a small round mouth.
    for (const s of [-1, 1]) both(() => oval(g, s * r * 0.7, r * 0.44, r * 0.24, r * 0.2, 0), "#ffc9a8")
    dot(g, 0, my, r * 0.11, INK)
  } else if (f.mood === "tongue") {
    g.beginPath()
    g.roundRect(-r * 0.02, my - r * 0.02, r * 0.27, r * 0.38, r * 0.13)
    g.strokeStyle = INK
    g.lineWidth = r * 0.12
    g.stroke()
    g.fillStyle = "#ef6f7c"
    g.fill()
    line(g, [[-r * 0.3, my - r * 0.03], [r * 0.32, my - r * 0.03]])
    g.stroke()
  } else if (f.mouth > 0.1) {
    oval(g, f.lookX * r * 0.14, my, r * (0.16 + 0.16 * f.mouth), r * (0.08 + 0.3 * f.mouth), 0, INK)
    oval(g, f.lookX * r * 0.14, my + r * 0.1 * f.mouth, r * 0.16 * f.mouth, r * 0.14 * f.mouth, 0, "#e2572b")
  } else {
    g.beginPath()
    g.arc(f.lookX * r * 0.14, my - r * 0.12, r * 0.24, 0.35, Math.PI - 0.35)
    g.strokeStyle = id === "ink" ? "#e9e4ff" : INK
    g.lineWidth = r * 0.11
    g.stroke()
  }
  g.save()
  g.translate(0, -r * (id === "star" ? 0.85 : 0.72))
  drawHat(g, hat, r)
  g.restore()
}

/** The friend in the bowl: a plum-colored bean noodle with feelers and one tooth, like no look a child can put on. */
export function drawFriendHead(g: G, r: number, lookX: number, lookY: number, t: number): void {
  g.lineCap = g.lineJoin = "round"
  for (const s of [-1, 1]) {
    const tip = s * r * 0.75 + Math.sin(t * 3 + s) * r * 0.12
    g.beginPath()
    g.moveTo(s * r * 0.3, -r * 0.6)
    g.quadraticCurveTo(s * r * 0.35, -r * 1.2, tip, -r * 1.35)
    g.strokeStyle = INK
    g.lineWidth = r * 0.17
    g.stroke()
    dot(g, tip, -r * 1.35, r * 0.24, INK)
    dot(g, tip, -r * 1.35, r * 0.14, "#ffd75e")
  }
  oval(g, 0, 0, r * 1.2, r * 0.94, 0, INK)
  oval(g, 0, 0, r * 1.04, r * 0.78, 0, "#a06cc6")
  for (const s of [-1, 1]) {
    dot(g, s * r * 0.42 + lookX * r * 0.12, -r * 0.1 + lookY * r * 0.1, r * 0.25, "#ffffff")
    dot(g, s * r * 0.42 + lookX * r * 0.22, -r * 0.1 + lookY * r * 0.2, r * 0.14, INK)
  }
  g.beginPath()
  g.arc(0, r * 0.2, r * 0.26, 0.2, Math.PI - 0.2)
  g.strokeStyle = INK
  g.lineWidth = r * 0.11
  g.stroke()
  g.fillStyle = "#ffffff"
  g.fillRect(-r * 0.08, r * 0.42, r * 0.16, r * 0.17)
}

/** A topping, standing on 0, 0. */
export function drawHat(g: G, id: string, r: number): void {
  if (id === "none") return
  g.lineJoin = "round"
  const both = (path: () => void, color: string) => {
    path()
    g.strokeStyle = INK
    g.lineWidth = Math.max(2.4, r * 0.26)
    g.stroke()
    g.fillStyle = color
    g.fill()
  }
  if (id === "leaf") {
    both(() => oval(g, r * 0.35, -r * 0.3, r * 0.62, r * 0.28, -0.5), "#5fa845")
    line(g, [[0, 0], [r * 0.65, -r * 0.45]])
    g.strokeStyle = "#cfeab2"
    g.lineWidth = r * 0.08
    g.stroke()
  } else if (id === "egg") {
    both(() => oval(g, 0, -r * 0.2, r * 0.72, r * 0.46, 0), "#fffdf5")
    oval(g, 0, -r * 0.22, r * 0.34, r * 0.24, 0, "#ff9c1f")
  } else if (id === "sprout") {
    for (const s of [-1, 1]) both(() => oval(g, s * r * 0.34, -r * 0.72, r * 0.36, r * 0.19, -s * 0.5), "#a6d65c")
    both(() => {
      g.beginPath()
      g.rect(-r * 0.06, -r * 0.6, r * 0.12, r * 0.6)
    }, "#fff4d8")
  } else if (id === "shroom") {
    both(() => {
      g.beginPath()
      g.rect(-r * 0.2, -r * 0.3, r * 0.4, r * 0.35)
    }, "#fff0d8")
    both(() => {
      g.beginPath()
      g.arc(0, -r * 0.25, r * 0.72, Math.PI, 0)
      g.closePath()
    }, "#9a5a34")
    line(g, [[-r * 0.3, -r * 0.6], [r * 0.3, -r * 0.42]])
    g.strokeStyle = "#ffe5c0"
    g.lineWidth = r * 0.11
    g.stroke()
    line(g, [[r * 0.24, -r * 0.7], [-r * 0.2, -r * 0.38]])
    g.stroke()
  } else if (id === "pepper") {
    both(() => {
      g.beginPath()
      g.moveTo(-r * 0.32, 0)
      g.quadraticCurveTo(-r * 0.35, -r * 0.8, r * 0.55, -r * 1.15)
      g.quadraticCurveTo(r * 0.4, -r * 0.4, r * 0.32, 0)
      g.closePath()
    }, "#d9362a")
    both(() => oval(g, 0, 0, r * 0.4, r * 0.13, 0), "#4f8f36")
  } else if (id === "swirl") {
    both(() => {
      g.beginPath()
      for (let i = 0; i < 24; i++) {
        const q = r * (0.56 + (i % 3 === 0 ? 0.09 : 0))
        g.lineTo(Math.cos((i * TAU) / 24) * q, -r * 0.45 + Math.sin((i * TAU) / 24) * q)
      }
      g.closePath()
    }, "#fffaf2")
    g.beginPath()
    for (let i = 0; i < 26; i++) g.lineTo(Math.cos(i * 0.42) * r * 0.018 * i, -r * 0.45 + Math.sin(i * 0.42) * r * 0.018 * i)
    g.strokeStyle = "#ef6f94"
    g.lineWidth = r * 0.14
    g.stroke()
  } else if (id === "flower") {
    for (let i = 0; i < 5; i++) both(() => dot(g, Math.cos((i * TAU) / 5 - 1.57) * r * 0.38, -r * 0.42 + Math.sin((i * TAU) / 5 - 1.57) * r * 0.38, r * 0.27), "#ff8a2a")
    dot(g, 0, -r * 0.42, r * 0.2, "#ffd98a")
  } else {
    for (const x of [-0.62, 0.62, -0.32, 0.32, 0]) both(() => oval(g, r * x, -r * 0.36, r * 0.2, r * 0.5, x * 0.8), x === 0 ? "#fff0f5" : "#f6a6c4")
  }
}

/** A wyrm in a small picture: its head large, for that is where the looks differ, and its body in one curl behind. */
export function drawWyrm(g: G, id: string, hat: string, s: number, t = 0): void {
  const pts: P[] = Array.from({ length: 21 }, (_, i) => ({ x: s * (0.6 - i * 0.027), y: s * (0.68 + Math.sin(i * 0.34 + 0.3) * 0.17 * Math.min(1, i / 6)) }))
  drawBody(g, id, pts, 5, s * 0.21, { t, calm: true })
  g.save()
  g.translate(s * 0.62, s * 0.54)
  drawHead(g, id, hat, s * 0.23, 0, { lookX: 0.4, lookY: 0, mouth: 0, mood: "glad", t })
  g.restore()
}

// ─── What flies ──────────────────────────────────────────────────────────────

/** Small things that fly up or go round a dizzy head, each its own outline. */
export function drawBit(g: G, kind: "star" | "spark" | "bubble" | "heart" | "note" | "leaf", r: number, color: string): void {
  g.lineJoin = g.lineCap = "round"
  g.strokeStyle = INK
  g.lineWidth = r * 0.45
  if (kind === "star") star(g, 0, 0, r * 1.25)
  else if (kind === "spark") {
    g.beginPath()
    for (let k = 0; k < 8; k++) g.lineTo(Math.cos((k * TAU) / 8) * r * (k % 2 ? 0.45 : 1.5), Math.sin((k * TAU) / 8) * r * (k % 2 ? 0.45 : 1.5))
    g.closePath()
  } else if (kind === "bubble") {
    dot(g, 0, 0, r)
    g.lineWidth = r * 0.3
    g.stroke()
    g.globalAlpha *= 0.55
    g.fillStyle = color
    g.fill()
    dot(g, -r * 0.35, -r * 0.35, r * 0.22, "#ffffff")
    return
  } else if (kind === "heart") {
    g.beginPath()
    g.moveTo(0, r * 1.1)
    g.bezierCurveTo(-r * 1.7, -r * 0.1, -r * 0.9, -r * 1.4, 0, -r * 0.45)
    g.bezierCurveTo(r * 0.9, -r * 1.4, r * 1.7, -r * 0.1, 0, r * 1.1)
  } else if (kind === "note") {
    line(g, [[r * 0.45, r * 0.6], [r * 0.45, -r * 1.2], [r * 1.1, -r * 0.7]])
    g.lineWidth = r * 0.35
    g.stroke()
    oval(g, 0, r * 0.6, r * 0.6, r * 0.45, -0.3)
  } else oval(g, 0, 0, r * 1.4, r * 0.65, 0.5)
  g.stroke()
  g.fillStyle = color
  g.fill()
}

// ─── What is eaten ───────────────────────────────────────────────────────────

export type BiteKind = "plain" | "hop" | "bun" | "gold"
/** On a leaf, so that nothing white lies on white: a pleated one; one with legs; a round bun with a mark; a gold one with rays. */
export function drawBite(g: G, kind: BiteKind, r: number, t: number): void {
  oval(g, 0, r * 0.2, r * 1.02, r * 0.76, 0, INK)
  oval(g, 0, r * 0.16, r * 0.9, r * 0.64, 0, kind === "gold" ? "#c2482f" : "#4f9440")
  if (kind === "gold") {
    g.strokeStyle = "#ffe07a"
    g.lineWidth = r * 0.13
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8 + t * 0.6
      line(g, [[Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95], [Math.cos(a) * r * 1.22, Math.sin(a) * r * 1.22]])
      g.stroke()
    }
  }
  if (kind === "hop") for (const s of [-1, 1]) {
    oval(g, s * r * 0.5, r * 0.5, r * 0.3, r * 0.17, 0, INK)
    oval(g, s * r * 0.5, r * 0.48, r * 0.2, r * 0.09, 0, "#ffb59a")
  }
  const skin = kind === "gold" ? "#ffcf3f" : kind === "hop" ? "#ffe1ec" : "#fffaf0"
  g.beginPath()
  if (kind === "bun") g.arc(0, -r * 0.05, r * 0.62, 0, TAU)
  else {
    g.moveTo(-r * 0.74, r * 0.28)
    g.bezierCurveTo(-r * 0.8, -r * 0.5, -r * 0.3, -r * 0.62, 0, -r * 0.86)
    g.bezierCurveTo(r * 0.3, -r * 0.62, r * 0.8, -r * 0.5, r * 0.74, r * 0.28)
    g.quadraticCurveTo(0, r * 0.62, -r * 0.74, r * 0.28)
  }
  g.closePath()
  g.strokeStyle = INK
  g.lineWidth = r * 0.24
  g.lineJoin = "round"
  g.stroke()
  g.fillStyle = skin
  g.fill()
  g.strokeStyle = kind === "gold" ? "#b5761a" : "#d2b48c"
  g.lineWidth = r * 0.1
  if (kind === "bun") dot(g, 0, -r * 0.3, r * 0.14, "#e2572b")
  else for (const x of [-0.28, 0, 0.28]) {
    line(g, [[0, -r * 0.72], [x * r, -r * 0.28]])
    g.stroke()
  }
  for (const s of [-1, 1]) dot(g, s * r * 0.26, r * 0.08, r * 0.085, INK)
  g.beginPath()
  g.arc(0, r * 0.14, r * 0.11, 0.2, Math.PI - 0.2)
  g.strokeStyle = INK
  g.lineWidth = r * 0.08
  g.stroke()
}

// ─── Shapes and guests ───────────────────────────────────────────────────────

/** The picture of a shape, as a noodle, in a w by h box. `done`: how many of its cells are drawn already. */
export function drawKnot(g: G, k: number, w: number, h: number, done = 0, fromHead = false): void {
  const plain = pathOf(k)
  const spread = (i: 0 | 1) => Math.max(...plain.map((c) => c[i])) - Math.min(...plain.map((c) => c[i]))
  // Turned on its side where that fits the room better: it is the same shape any way round.
  const cells = spread(0) < spread(1) !== w < h ? plain.map(([x, y]) => [y, x] as const) : plain
  const xs = cells.map((c) => c[0])
  const ys = cells.map((c) => c[1])
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const [cw, ch] = [Math.max(...xs) - x0, Math.max(...ys) - y0]
  const c = Math.min(w / (cw + 1), h / (ch + 1), Math.max(w, h) / 4)
  const at = (i: number): [number, number] => [w / 2 + ((cells[i] as readonly [number, number])[0] - x0 - cw / 2) * c, h / 2 + ((cells[i] as readonly [number, number])[1] - y0 - ch / 2) * c]
  const all = cells.map((_, i) => at(i))
  g.lineCap = g.lineJoin = "round"
  const run = (to: number, color: string, wide: number) => {
    line(g, fromHead ? all.slice(-to) : all.slice(0, to))
    g.strokeStyle = color
    g.lineWidth = c * wide
    g.stroke()
  }
  run(all.length, INK, 0.66)
  run(all.length, "#fff4d8", 0.42)
  if (done > 1) run(done, "#ff8a1f", 0.42)
  // A dot for each cell: how long each side is can be counted.
  for (const [x, y] of all) dot(g, x, y, c * 0.085, INK)
  // Its head: which end is the front.
  const [hx, hy] = at(all.length - 1)
  dot(g, hx, hy, c * 0.44, INK)
  dot(g, hx, hy, c * 0.32, done >= all.length ? "#ff8a1f" : "#fff4d8")
  for (const s of [-1, 1]) dot(g, hx + s * c * 0.13, hy - c * 0.03, c * 0.08, INK)
}

/** Ten who come to the rim, each a shape of its own. Round 0, 0, about `r` each way. */
export function drawGuest(g: G, i: number, r: number, t: number, mood: "wait" | "glad" = "wait"): void {
  g.lineJoin = g.lineCap = "round"
  const lw = Math.max(1.4, r * 0.11)
  const both = (path: () => void, color: string) => {
    path()
    g.strokeStyle = INK
    g.lineWidth = lw * 2
    g.stroke()
    g.fillStyle = color
    g.fill()
  }
  const eyes = (x: number, y: number, gap: number, q = 0.1) => {
    for (const s of [-1, 1]) {
      if (mood === "glad") {
        g.beginPath()
        g.arc(x + s * gap, y + q * r * 0.6, r * q * 1.3, Math.PI + 0.2, -0.2)
        g.strokeStyle = INK
        g.lineWidth = r * 0.08
        g.stroke()
      } else dot(g, x + s * gap, y, r * q, INK)
    }
  }
  g.save()
  g.translate(0, Math.sin(t * (mood === "glad" ? 9 : 2) + i) * r * (mood === "glad" ? 0.09 : 0.03))
  switch (i) {
    case 0: // Stilt, a heron: all neck.
      both(() => oval(g, -r * 0.1, r * 0.62, r * 0.6, r * 0.34, 0), "#8fa9c4")
      line(g, [[r * 0.1, r * 0.5], [r * 0.22, -r * 0.5]])
      g.strokeStyle = INK
      g.lineWidth = r * 0.42
      g.stroke()
      g.strokeStyle = "#dfe8f0"
      g.lineWidth = r * 0.22
      g.stroke()
      both(() => line(g, [[r * 0.4, -r * 0.72], [r * 1, -r * 0.48], [r * 0.4, -r * 0.42]], true), "#f0a12c")
      both(() => dot(g, r * 0.2, -r * 0.6, r * 0.3), "#dfe8f0")
      eyes(r * 0.26, -r * 0.62, r * 0.1, 0.07)
      break
    case 1: // Honka, a goose.
      both(() => oval(g, -r * 0.15, r * 0.4, r * 0.75, r * 0.5, -0.15), "#fdfaf2")
      both(() => oval(g, r * 0.35, -r * 0.35, r * 0.4, r * 0.5, 0.2), "#fdfaf2")
      both(() => oval(g, r * 0.75, -r * 0.28, r * 0.32, r * 0.16, 0.1), "#ef8a2c")
      eyes(r * 0.36, -r * 0.46, r * 0.14, 0.08)
      break
    case 2: // Bristle, a hedgehog.
      both(() => {
        g.beginPath()
        for (let k = 0; k <= 14; k++) {
          const a = Math.PI * 0.95 + (k / 14) * Math.PI * 1.1
          const q = r * (k % 2 ? 1 : 0.76)
          g.lineTo(Math.cos(a) * q, r * 0.2 + Math.sin(a) * q)
        }
        g.closePath()
      }, "#7d5a45")
      both(() => oval(g, r * 0.1, r * 0.34, r * 0.62, r * 0.42, 0), "#f1d3ae")
      dot(g, r * 0.62, r * 0.3, r * 0.12, INK)
      eyes(r * 0.16, r * 0.22, r * 0.2)
      break
    case 3: // Mossback, a tortoise.
      both(() => dot(g, r * 0.68, r * 0.2, r * 0.32), "#b5c96a")
      both(() => {
        g.beginPath()
        g.arc(-r * 0.15, r * 0.4, r * 0.78, Math.PI, 0)
        g.closePath()
      }, "#5f8a4a")
      for (const x of [-0.5, -0.12, 0.26]) dot(g, r * x, r * 0.12 - (x === -0.12 ? r * 0.22 : 0), r * 0.13, "#a9c77a")
      eyes(r * 0.72, r * 0.14, r * 0.11, 0.07)
      break
    case 4: // Dusta, a moth.
      for (const s of [-1, 1]) {
        both(() => oval(g, s * r * 0.55, -r * 0.18, r * 0.52, r * 0.42, s * (0.5 + Math.sin(t * 5) * 0.12)), "#e9d7f3")
        dot(g, s * r * 0.6, -r * 0.22, r * 0.16, "#a071c4")
        both(() => oval(g, s * r * 0.4, r * 0.42, r * 0.32, r * 0.28, 0), "#d3b7e6")
      }
      both(() => oval(g, 0, r * 0.1, r * 0.26, r * 0.62, 0), "#fff4e0")
      eyes(0, -r * 0.2, r * 0.11, 0.07)
      break
    case 5: // Pinchy, a crab.
      for (const s of [-1, 1]) {
        both(() => dot(g, s * r * 0.8, -r * 0.35, r * 0.3), "#e2572b")
        line(g, [[s * r * 0.8, -r * 0.35], [s * r * 0.95, -r * 0.7]])
        g.strokeStyle = INK
        g.lineWidth = r * 0.12
        g.stroke()
      }
      both(() => oval(g, 0, r * 0.25, r * 0.74, r * 0.48, 0), "#ef7a4c")
      eyes(0, r * 0.14, r * 0.24, 0.11)
      break
    case 6: // Dribble, a newt, long and flat.
      both(() => oval(g, 0, r * 0.35, r * 0.95, r * 0.3, 0), "#f2a03a")
      both(() => oval(g, 0, -r * 0.1, r * 0.58, r * 0.44, 0), "#f2a03a")
      for (const s of [-1, 1]) for (const y of [-0.3, 0]) {
        line(g, [[s * r * 0.55, r * y], [s * r * 0.95, r * (y - 0.2)]])
        g.strokeStyle = "#c2482f"
        g.lineWidth = r * 0.12
        g.stroke()
      }
      eyes(0, -r * 0.18, r * 0.26)
      break
    case 7: // Flit, a bat.
      for (const s of [-1, 1]) both(() => line(g, [[s * r * 0.25, -r * 0.1], [s * r * 1.02, -r * 0.55], [s * r * 0.95, r * 0.3], [s * r * 0.65, r * 0.12], [s * r * 0.4, r * 0.42]], true), "#5a5488")
      for (const s of [-1, 1]) both(() => line(g, [[s * r * 0.08, -r * 0.4], [s * r * 0.36, -r * 0.95], [s * r * 0.42, -r * 0.3]], true), "#7c76ac")
      both(() => dot(g, 0, 0, r * 0.45), "#7c76ac")
      eyes(0, -r * 0.05, r * 0.17)
      break
    case 8: // Slo, a snail.
      both(() => oval(g, r * 0.1, r * 0.6, r * 0.88, r * 0.24, 0), "#e6cf8f")
      both(() => oval(g, r * 0.68, r * 0.15, r * 0.24, r * 0.5, 0), "#e6cf8f")
      both(() => dot(g, -r * 0.18, r * 0.02, r * 0.62), "#d97a5b")
      g.beginPath()
      for (let k = 0; k < 20; k++) g.lineTo(-r * 0.18 + Math.cos(k * 0.5) * r * 0.025 * k, r * 0.02 + Math.sin(k * 0.5) * r * 0.025 * k)
      g.strokeStyle = INK
      g.lineWidth = r * 0.1
      g.stroke()
      eyes(r * 0.68, -r * 0.18, r * 0.12, 0.08)
      break
    default: // Grub, a mole.
      both(() => oval(g, 0, r * 0.12, r * 0.72, r * 0.76, 0), "#6d6470")
      for (const s of [-1, 1]) both(() => oval(g, s * r * 0.72, r * 0.5, r * 0.28, r * 0.2, s * 0.5), "#f3b7b0")
      both(() => oval(g, 0, r * 0.14, r * 0.36, r * 0.22, 0), "#f3b7b0")
      eyes(0, -r * 0.24, r * 0.2, 0.07)
  }
  g.restore()
}

// ─── Small marks ─────────────────────────────────────────────────────────────

export type Mark = "play" | "gardens" | "looks" | "guests" | "close" | "menu" | "home" | "again" | "lock" | "pot" | "check" | "clock" | "bite" | "runs" | "wish" | "long" | "pepper"
/** A mark in an s × s box, brushed. */
export function drawMark(g: G, name: Mark, s: number, color: string): void {
  if (name === "bite" || name === "pepper" || name === "guests" || name === "looks" || name === "wish") {
    g.save()
    if (name === "wish") drawKnot(g, 3, s, s)
    else {
      g.translate(s / 2, s / 2)
      if (name === "bite") drawBite(g, "plain", s * 0.42, 0)
      else if (name === "guests") drawGuest(g, 5, s * 0.42, 0)
      else if (name === "looks") drawHead(g, "ramen", "leaf", s * 0.27, 0, { lookX: 0.3, lookY: 0, mouth: 0, mood: "glad", t: 0 })
      else {
        g.translate(-s * 0.06, s * 0.36)
        drawHat(g, "pepper", s * 0.55)
      }
    }
    g.restore()
    return
  }
  g.scale(s / 24, s / 24)
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = 2.9
  g.lineCap = g.lineJoin = "round"
  switch (name) {
    case "play":
      g.beginPath()
      g.moveTo(7, 5)
      g.quadraticCurveTo(21, 10, 20, 12)
      g.quadraticCurveTo(20, 14, 7, 19.5)
      g.closePath()
      g.fill()
      g.stroke()
      break
    case "gardens":
    case "runs":
      g.beginPath()
      g.arc(12, 11, 8.5, 0, Math.PI)
      g.closePath()
      g.fill()
      g.stroke()
      for (const x of [8, 12, 16]) {
        g.beginPath()
        g.moveTo(x, 8)
        g.quadraticCurveTo(x + 2, 5.5, x, 3)
        g.lineWidth = 1.7
        g.stroke()
      }
      break
    case "close":
      line(g, [[6, 6], [18, 18]])
      g.stroke()
      line(g, [[18, 6], [6, 18]])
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
      line(g, [[4, 12], [12, 4.5], [20, 12]])
      g.stroke()
      line(g, [[7, 13], [7, 19], [17, 19], [17, 13]])
      g.stroke()
      break
    case "again":
      g.beginPath()
      g.arc(12, 12.5, 7, -0.5, 4.5)
      g.stroke()
      line(g, [[13, 2.4], [18, 7], [12.4, 9.6]])
      g.stroke()
      break
    case "lock":
      g.beginPath()
      g.roundRect(5.5, 11, 13, 9, 2.5)
      g.fill()
      g.beginPath()
      g.arc(12, 11, 4, Math.PI, 0)
      g.stroke()
      break
    case "pot":
      g.beginPath()
      g.roundRect(4, 11, 16, 9, 3.5)
      g.fill()
      line(g, [[4, 8.6], [20, 8.6]])
      g.stroke()
      dot(g, 12, 5.4, 1.9, color)
      break
    case "check":
      line(g, [[5, 13], [10, 18], [19, 6]])
      g.stroke()
      break
    case "clock":
      dot(g, 12, 12, 8.5)
      g.stroke()
      line(g, [[12, 7], [12, 12], [15.5, 14]])
      g.stroke()
      break
    case "long":
      g.beginPath()
      g.moveTo(3, 15)
      g.bezierCurveTo(7, 4, 10, 22, 14, 12)
      g.quadraticCurveTo(16, 7, 19, 9)
      g.lineWidth = 4
      g.stroke()
      dot(g, 19.4, 9, 2.8, color)
      break
  }
}

/** A pad for one way: a plate with a brushed arrow. `down`: 0 to 1. */
export function drawPad(g: G, s: number, way: number, down: number, call: number): void {
  const r = s / 2
  g.save()
  g.scale(1 - down * 0.09, 1 - down * 0.09)
  g.beginPath()
  g.roundRect(-r + 2, -r + 5, s - 4, s - 5, s * 0.3)
  g.fillStyle = INK
  g.fill()
  g.beginPath()
  g.roundRect(-r + 4, -r + 3 + down * 3, s - 8, s - 10, s * 0.26)
  g.fillStyle = down > 0.2 ? "#ffd75e" : call > 0 ? "#ffe9a8" : "#fff6e2"
  g.fill()
  g.translate(0, -r * 0.06 + down * 3)
  g.rotate((way * Math.PI) / 2)
  line(g, [[-s * 0.17, s * 0.05], [0, -s * 0.15], [s * 0.17, s * 0.05]])
  g.strokeStyle = "#c2482f"
  g.lineCap = g.lineJoin = "round"
  g.lineWidth = s * 0.12
  g.stroke()
  g.restore()
}
/** A small hand that shows where: its finger at 0, 0. */
export function drawHand(g: G, s: number): void {
  g.save()
  g.rotate(-0.35)
  const shape = () => {
    g.beginPath()
    g.roundRect(-s * 0.13, 0, s * 0.26, s * 0.62, s * 0.13)
    g.roundRect(-s * 0.2, s * 0.42, s * 0.66, s * 0.5, s * 0.18)
  }
  shape()
  g.strokeStyle = INK
  g.lineWidth = s * 0.13
  g.lineJoin = "round"
  g.stroke()
  g.fillStyle = "#ffffff"
  g.fill()
  g.restore()
}
