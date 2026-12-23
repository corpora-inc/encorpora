// The snail's world, drawn by one hand: round corners, a dark plum line round
// everything that matters, flat color with one lighter shape inside.

import type { Plant } from "../core/plants.ts"
import { gateUp, type Hole, L, type Seg, type Spot, W } from "../core/sim.ts"

export type G = CanvasRenderingContext2D
export const INK = "#38283f"
export type Theme = { readonly soil: string; readonly deep: string; readonly lane: string; readonly light: string; readonly bank: string; readonly top: string; readonly sprig: string }
const DAYS: readonly Theme[] = [
  { soil: "#4f8a63", deep: "#3d7252", lane: "#c3e07f", light: "#d3eb97", bank: "#8a5b3d", top: "#c08a58", sprig: "#7cc08a" },
  { soil: "#b98350", deep: "#a06d3e", lane: "#d5dd84", light: "#e4e99f", bank: "#7d4b34", top: "#d59a63", sprig: "#e2b678" },
  { soil: "#3f7f8c", deep: "#316a77", lane: "#b9e39a", light: "#caedb0", bank: "#5b4a5e", top: "#a893a6", sprig: "#77bcc0" },
  { soil: "#2f7a72", deep: "#24645e", lane: "#d2e896", light: "#e0f2ae", bank: "#6c5a37", top: "#b59a58", sprig: "#69b79c" },
  { soil: "#7a9a3c", deep: "#66842f", lane: "#d9ec9f", light: "#e6f4b7", bank: "#51603a", top: "#a3b565", sprig: "#b4cf63" },
  { soil: "#c0755f", deep: "#a65f4b", lane: "#e3e29a", light: "#efeeb4", bank: "#6b3b3f", top: "#d8917a", sprig: "#eaa98c" },
  { soil: "#8a5f96", deep: "#744d80", lane: "#cfe3a1", light: "#deedb8", bank: "#573a63", top: "#b28abf", sprig: "#c19acb" },
  { soil: "#7b5a45", deep: "#674937", lane: "#c9d47a", light: "#dae291", bank: "#46302b", top: "#a07b62", sprig: "#ab8a67" },
]
const NIGHTS: readonly Theme[] = [
  { soil: "#203d4a", deep: "#18303c", lane: "#6fa58b", light: "#80b69a", bank: "#1d2436", top: "#66748f", sprig: "#3a6a6d" },
  { soil: "#4a3550", deep: "#3b2941", lane: "#a99c86", light: "#bbae95", bank: "#241a33", top: "#8a7089", sprig: "#78587a" },
  { soil: "#1d3560", deep: "#16294d", lane: "#6f9fae", light: "#82b1be", bank: "#131b38", top: "#5e74a3", sprig: "#38609a" },
  { soil: "#17444c", deep: "#10363d", lane: "#79b29a", light: "#8bc3aa", bank: "#122530", top: "#4f8288", sprig: "#2f7078" },
  { soil: "#2f4730", deep: "#243825", lane: "#91ab72", light: "#a3bc83", bank: "#182419", top: "#627b56", sprig: "#4f7347" },
  { soil: "#55303f", deep: "#432431", lane: "#b39b84", light: "#c4ac94", bank: "#281522", top: "#8f5c69", sprig: "#824d5c" },
  { soil: "#3d2d63", deep: "#302250", lane: "#8f9fb0", light: "#a1b0c0", bank: "#1c1338", top: "#7862a8", sprig: "#664e9a" },
  { soil: "#2f2a38", deep: "#24202c", lane: "#8d9a7f", light: "#9fab90", bank: "#141118", top: "#66606f", sprig: "#534c5f" },
]
/** The colors of garden `g`, by day or by lantern. */
export const themeOf = (g: number, night: boolean): Theme => (night ? NIGHTS : DAYS)[g < 16 ? g % 8 : (g * 5 + 2) % 8] as Theme

const TAU = Math.PI * 2
export function dot(g: G, x: number, y: number, r: number, color: string): void {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fillStyle = color
  g.fill()
}
export function oval(g: G, x: number, y: number, rx: number, ry: number, color: string, turn = 0): void {
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, TAU)
  g.fillStyle = color
  g.fill()
}
export function line(g: G, color: string, width: number, ...pts: readonly Spot[]): void {
  g.beginPath()
  pts.forEach(([x, y], i) => {
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  })
  g.strokeStyle = color
  g.lineWidth = width
  g.stroke()
}
export function edge(g: G, width: number, color = INK): void {
  g.strokeStyle = color
  g.lineWidth = width
  g.stroke()
}
/** The same scatter each time, from a number. */
const speck = (n: number): number => {
  const v = Math.sin(n * 127.1) * 43758.5453
  return v - Math.floor(v)
}

// ─── A hole ──────────────────────────────────────────────────────────────────

/** Everything of a hole that stays still. In course units, already turned; `up` turns what stands upright back. */
export function drawGround(g: G, hole: Hole, t: Theme): void {
  g.lineCap = g.lineJoin = "round"
  g.beginPath()
  g.roundRect(-1, -1, W + 2, L + 2, 7)
  g.fillStyle = t.soil
  g.fill()
  // Leaves in the beds beside the way.
  for (let i = 0; i < 46; i++) {
    const x = 3 + speck(i + hole.seed) * (W - 6)
    const y = 3 + speck(i * 3 + 7 + hole.seed) * (L - 6)
    oval(g, x, y, 3.4, 1.5, i % 3 === 0 ? t.sprig : t.deep, speck(i + 50) * 6)
  }
  for (const [x, y, w, h] of hole.cells) {
    g.fillStyle = t.lane
    g.fillRect(x - 0.3, y - 0.3, w + 0.6, h + 0.6)
  }
  // Mown in rounds.
  hole.cells.forEach(([x, y, w, h], i) => {
    if (i % 2 === 0) oval(g, x + w / 2, y + h / 2, w * 0.4, h * 0.4, t.light)
  })
  for (const s of hole.slants) {
    g.beginPath()
    g.moveTo(s.at[0], s.at[1])
    g.lineTo(s.at[2], s.at[3])
    g.lineTo(s.x, s.y)
    g.closePath()
    g.fillStyle = t.deep
    g.fill()
  }
  for (const s of hole.sand) {
    oval(g, s.x, s.y, s.rx + 0.7, s.ry + 0.7, "#b98f4e")
    oval(g, s.x, s.y, s.rx, s.ry, "#f5dfa3")
    for (let i = 0; i < 12; i++) {
      const a = speck(i + s.x) * TAU
      const r = Math.sqrt(speck(i * 5 + s.y)) * 0.85
      dot(g, s.x + Math.cos(a) * r * s.rx, s.y + Math.sin(a) * r * s.ry, 0.5, "#c79f5b")
    }
  }
}
export function drawBanks(g: G, hole: Hole, t: Theme): void {
  g.lineCap = g.lineJoin = "round"
  const all = (color: string, width: number, dx = 0, dy = 0) => {
    g.beginPath()
    for (const [a, b, c, d] of hole.walls) {
      g.moveTo(a + dx, b + dy)
      g.lineTo(c + dx, d + dy)
    }
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  all(INK, 4.4)
  all(t.bank, 3.2)
  all(t.top, 1.3, -0.4, -0.4)
}
export function drawWater(g: G, hole: Hole, time: number): void {
  for (const s of hole.streams) {
    g.save()
    g.beginPath()
    g.rect(s.x, s.y, s.w, s.h)
    g.clip()
    g.fillStyle = "#62bfe0"
    g.fillRect(s.x, s.y, s.w, s.h)
    // Arrows of foam, going where it goes.
    const v = Math.sqrt(s.fx * s.fx + s.fy * s.fy)
    const [ux, uy] = [s.fx / v, s.fy / v]
    const long = Math.abs(ux) * s.w + Math.abs(uy) * s.h
    const wide = Math.abs(uy) * s.w + Math.abs(ux) * s.h
    const rows = Math.max(1, Math.round(wide / 14))
    g.lineCap = g.lineJoin = "round"
    for (let r = 0; r < rows; r++) for (let k = 0; k < long / 13 + 1; k++) {
      const along = ((k * 13 + time * v * 0.4 + r * 6) % (long + 13)) - long / 2 - 6
      const across = ((r + 0.5) / rows - 0.5) * wide
      const x = s.x + s.w / 2 + ux * along - uy * across
      const y = s.y + s.h / 2 + uy * along + ux * across
      line(g, "#eafaff", 1.3, [x - ux * 3 - uy * 3, y - uy * 3 + ux * 3], [x, y], [x - ux * 3 + uy * 3, y - uy * 3 - ux * 3])
    }
    g.restore()
  }
}
export function drawLily(g: G, x: number, y: number, r: number, turn: number, spin: number): void {
  g.save()
  g.translate(x, y)
  dot(g, 0, 0, r + 1.2, "#5fb9cf")
  g.rotate(turn)
  g.beginPath()
  g.moveTo(0, 0)
  g.arc(0, 0, r, 0.22, TAU - 0.22)
  g.closePath()
  g.fillStyle = "#4fa866"
  g.fill()
  edge(g, 0.9)
  for (let i = 1; i < 6; i++) line(g, "#8ed48f", 0.8, [Math.cos(i * 1.047) * 2, Math.sin(i * 1.047) * 2], [Math.cos(i * 1.047) * r * 0.8, Math.sin(i * 1.047) * r * 0.8])
  // Which way it turns.
  const d = Math.sign(spin)
  for (const a of [1.6, 4.2]) {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const q = r * 0.6
    line(g, "#fdf6dc", 1.3, [c * (q - 2) + s * d * 2, s * (q - 2) - c * d * 2], [c * q, s * q], [c * (q + 2) + s * d * 2, s * (q + 2) - c * d * 2])
  }
  g.restore()
}
export function drawPost(g: G, kind: "stone" | "toadstool", x: number, y: number, r: number, squash: number): void {
  g.save()
  g.translate(x, y)
  g.scale(1 + squash, 1 + squash)
  if (kind === "stone") {
    dot(g, 0, 0, r, "#9aa3ad")
    edge(g, 0.9)
    oval(g, -r * 0.25, -r * 0.3, r * 0.5, r * 0.34, "#c9d0d6", -0.4)
  } else {
    dot(g, 0, 0, r, "#e2574b")
    edge(g, 0.9)
    for (const [dx, dy, q] of [[-0.35, -0.3, 0.26], [0.38, -0.15, 0.2], [0, 0.42, 0.22]] as const) dot(g, dx * r, dy * r, q * r, "#fff3dc")
  }
  g.restore()
}
/** Upright, its feet at 0, 0. `gulp` 0 to 1: it leaps. */
export function drawFrog(g: G, gulp: number, blink: boolean): void {
  oval(g, 0, 1.2, 5.6, 2, "rgba(40,20,45,0.25)")
  g.save()
  g.translate(0, -gulp * 5)
  g.scale(1 - gulp * 0.12, 1 + gulp * 0.3)
  for (const s of [-1, 1]) {
    oval(g, s * 4, -0.4, 2.6, 1.7, "#4f9a3e", s * 0.4)
    edge(g, 0.7)
  }
  oval(g, 0, -2.4, 4.7, 3.7, "#79c552")
  edge(g, 0.8)
  oval(g, 0, -1.2, 2.9, 2, "#d9f0a4")
  for (const s of [-1, 1]) {
    dot(g, s * 2.4, -5.6, 1.7, "#79c552")
    edge(g, 0.7)
    if (blink) line(g, INK, 0.6, [s * 2.4 - 0.9, -5.6], [s * 2.4 + 0.9, -5.6])
    else {
      dot(g, s * 2.4, -5.7, 1.1, "#ffffff")
      dot(g, s * 2.4, -5.6, 0.6, INK)
    }
  }
  g.restore()
}
/** Where a frog sets it down. */
export function drawLanding(g: G, hole: Hole): void {
  for (const f of hole.frogs) {
    g.setLineDash([1.2, 2.6])
    g.beginPath()
    g.moveTo(f.x, f.y)
    g.quadraticCurveTo((f.x + f.tx) / 2 + (f.ty - f.y) * 0.16, (f.y + f.ty) / 2 - (f.tx - f.x) * 0.16, f.tx, f.ty)
    edge(g, 0.8, "rgba(56,40,63,0.5)")
    g.setLineDash([])
    oval(g, f.tx, f.ty, 5, 5, "rgba(121,197,82,0.55)")
    edge(g, 0.7, "#3f7f35")
  }
}
/** The mill's gate, and the mill at its end. `turned`: how to stand the mill up. */
export function drawGate(g: G, hole: Hole, tick: number, up: number): void {
  for (const gate of hole.gates) {
    const [a, b, c, d] = gate.at
    const open = gateUp(gate, tick)
    const [mx, my] = [(a + c) / 2, (b + d) / 2]
    // Two leaves that fold back to the banks: shut, they meet.
    g.lineCap = "round"
    const back = open * 0.44
    for (const [x, y] of [[a, b], [c, d]] as const) {
      const tip: Spot = [mx + (x - mx) * back * 2, my + (y - my) * back * 2]
      line(g, INK, 4.6, [x, y], tip)
      line(g, open < 0.5 ? "#e2574b" : "#f3c65a", 3, [x, y], tip)
      for (const k of [0.3, 0.7]) dot(g, x + (tip[0] - x) * k, y + (tip[1] - y) * k, 0.8, "#fff3dc")
    }
    // The mill stands on the bank nearer the middle, its sails telling the time of the gate.
    const inner = Math.abs(a - W / 2) + Math.abs(b - L / 2) < Math.abs(c - W / 2) + Math.abs(d - L / 2)
    g.save()
    g.translate(inner ? a : c, inner ? b : d)
    g.rotate(up)
    g.beginPath()
    g.moveTo(-3.6, 4)
    g.lineTo(-2.4, -5)
    g.lineTo(2.4, -5)
    g.lineTo(3.6, 4)
    g.closePath()
    g.fillStyle = "#fff3dc"
    g.fill()
    edge(g, 0.8)
    g.translate(0, -5)
    g.rotate((((tick + gate.phase) % gate.period) / gate.period) * TAU)
    for (let i = 0; i < 4; i++) {
      g.rotate(TAU / 4)
      g.beginPath()
      g.roundRect(-0.6, -8, 3, 7, 0.8)
      g.fillStyle = i === 3 ? "#e2574b" : "#f3c65a"
      g.fill()
      edge(g, 0.6)
    }
    dot(g, 0, 0, 1.2, INK)
    g.restore()
  }
}
export function drawCup(g: G, [x, y]: Spot, ease: number): void {
  const r = 4.4 + ease * 0.7
  dot(g, x, y, r + 1.3, "#fff3dc")
  dot(g, x, y, r, "#2a1c30")
  oval(g, x, y + r * 0.35, r * 0.72, r * 0.5, "#47314e")
}
/** The cup while something is still to do: a bud, shut. `part`: how much is done, 0 to 1. */
export function drawBud(g: G, [x, y]: Spot, part: number): void {
  dot(g, x, y, 5.7, "#fff3dc")
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.3
    const out = 2.2 + part * 1.6
    oval(g, x + Math.cos(a) * out, y + Math.sin(a) * out, 3.4, 2.3, i % 2 ? "#6b4f9c" : "#8468b8", a)
    edge(g, 0.6)
  }
  dot(g, x, y, 1.7, "#4fa866")
  edge(g, 0.6)
}
/** A lantern, its foot at 0, 0: dark and hollow, or lit with rays. */
export function drawLamp(g: G, lit: boolean, wave: number): void {
  if (lit) {
    dot(g, 0, -4, 10 + wave, "rgba(255,220,110,0.28)")
    for (let i = 0; i < 8; i++) line(g, "#ffd257", 0.9, [Math.cos(i * 0.785) * 7, -4 + Math.sin(i * 0.785) * 7], [Math.cos(i * 0.785) * 9, -4 + Math.sin(i * 0.785) * 9])
  }
  oval(g, 0, 1, 3.6, 1.4, "rgba(30,15,40,0.3)")
  g.beginPath()
  g.roundRect(-3.4, -8.4, 6.8, 9, 2.4)
  g.fillStyle = lit ? "#ffd257" : "#4b4558"
  g.fill()
  edge(g, 1)
  line(g, INK, 0.8, [0, -8], [0, 0.4])
  g.beginPath()
  g.arc(0, -9, 2, Math.PI, TAU)
  edge(g, 1)
}
/** A small cup on the way: a pennant while it waits, a blossom once it is filled. */
export function drawSmallCup(g: G, done: boolean, up: number): void {
  dot(g, 0, 0, 5.4, "#fff3dc")
  dot(g, 0, 0, 4.4, "#2a1c30")
  g.save()
  g.rotate(up)
  if (done) {
    g.translate(-6, -6)
    drawBloom(g, 12, true)
  } else {
    line(g, INK, 1.3, [0, 0], [0, -11])
    g.beginPath()
    g.moveTo(0, -11)
    g.lineTo(6.4, -8.6)
    g.lineTo(0, -6.2)
    g.closePath()
    g.fillStyle = "#ffc94a"
    g.fill()
    edge(g, 0.8)
  }
  g.restore()
}
/** The child's log; or the place where it may lie. */
export function drawLog(g: G, [a, b, c, d]: Seg, laid: boolean, wave: number): void {
  g.lineCap = "round"
  if (!laid) {
    g.setLineDash([1.4, 3])
    line(g, "#fff6dc", 5 + wave, [a, b], [c, d])
    g.setLineDash([])
    dot(g, (a + c) / 2, (b + d) / 2, 2.6, "#fff6dc")
    edge(g, 0.8)
    return
  }
  line(g, INK, 5.2, [a, b], [c, d])
  line(g, "#a8693f", 3.8, [a, b], [c, d])
  line(g, "#d59a63", 1.2, [a - 0.4, b - 0.6], [c - 0.4, d - 0.6])
  dot(g, c, d, 1.9, "#f0cf9e")
  edge(g, 0.7)
}
/** Drawn over the banks, so that it is always whole. */
/** `about`: 1 as it stands, 0 edge on, -1 the other way round. */
export function drawFlag(g: G, [x, y]: Spot, up: number, wave: number, about = 1): void {
  g.save()
  g.translate(x, y)
  g.rotate(up)
  g.scale(about, 1)
  // A petal on a stalk, so the cup is seen from across the garden.
  line(g, INK, 1.5, [0, 0], [0, -15])
  g.beginPath()
  g.moveTo(0, -15)
  g.quadraticCurveTo(5 + wave, -17.5, 10, -13.5 + wave)
  g.quadraticCurveTo(5, -9 + wave, 0, -8.5)
  g.closePath()
  g.fillStyle = "#ff7d5c"
  g.fill()
  edge(g, 0.8)
  g.restore()
}

// ─── What is rolled ──────────────────────────────────────────────────────────

export type AcornId = "plain" | "hazel" | "berry" | "pebble" | "bee" | "pea" | "beetle" | "button" | "moon" | "chestnut" | "planet" | "sun"
/** Round 0, 0, as big as `r`. */
export function drawAcorn(g: G, id: AcornId, r: number, turn: number): void {
  g.save()
  g.rotate(turn)
  g.lineCap = g.lineJoin = "round"
  const e = r * 0.2
  const round = (color: string) => {
    dot(g, 0, 0, r, color)
    edge(g, e)
  }
  switch (id) {
    case "plain":
      oval(g, 0, r * 0.12, r * 0.92, r * 1.02, "#e8a94f")
      edge(g, e)
      line(g, "#ffd98c", r * 0.2, [-r * 0.35, r * 0.2], [-r * 0.28, r * 0.6])
      g.beginPath()
      g.arc(0, -r * 0.05, r * 1.02, Math.PI, TAU)
      g.closePath()
      g.fillStyle = "#8a5330"
      g.fill()
      edge(g, e)
      line(g, INK, r * 0.26, [0, -r], [r * 0.12, -r * 1.3])
      break
    case "hazel":
      g.beginPath()
      g.moveTo(0, -r * 1.15)
      g.quadraticCurveTo(r * 1.2, -r * 0.5, r * 0.9, r * 0.5)
      g.quadraticCurveTo(0, r * 1.2, -r * 0.9, r * 0.5)
      g.quadraticCurveTo(-r * 1.2, -r * 0.5, 0, -r * 1.15)
      g.fillStyle = "#c57c43"
      g.fill()
      edge(g, e)
      oval(g, 0, r * 0.62, r * 0.6, r * 0.24, "#f0cf9e")
      break
    case "berry":
      for (const a of [-2.3, -1.57, -0.84]) {
        oval(g, Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05, r * 0.46, r * 0.2, "#6fae4a", a)
        edge(g, e * 0.7)
      }
      round("#cf3f63")
      for (let i = 0; i < 6; i++) dot(g, Math.cos(i * 1.05) * r * 0.55, Math.sin(i * 1.05) * r * 0.55, r * 0.2, "#f48aa2")
      dot(g, 0, 0, r * 0.22, "#f48aa2")
      break
    case "pebble":
      oval(g, 0, 0, r * 1.06, r * 0.92, "#8fa3b5")
      edge(g, e)
      line(g, "#e6eef4", r * 0.24, [-r * 0.75, r * 0.1], [0, -r * 0.2], [r * 0.7, r * 0.15])
      break
    case "bee":
      for (const s of [-1, 1]) {
        oval(g, s * r * 0.8, -r * 0.4, r * 0.5, r * 0.34, "#e8f6ff", s * 0.5)
        edge(g, e * 0.6)
      }
      round("#ffcf40")
      for (const y of [-0.3, 0.3]) line(g, INK, r * 0.28, [-r * 0.8, r * y], [r * 0.8, r * y])
      break
    case "pea":
      g.beginPath()
      g.moveTo(0, -r * 0.9)
      g.quadraticCurveTo(r * 0.1, -r * 1.7, r * 0.7, -r * 1.5)
      g.quadraticCurveTo(r * 1.05, -r * 1.25, r * 0.6, -r * 1.12)
      edge(g, r * 0.24, "#4f8f47")
      round("#8ccf4d")
      g.beginPath()
      g.arc(-r * 0.2, -r * 0.2, r * 0.45, 3, 5)
      edge(g, r * 0.2, "#d6f29e")
      break
    case "beetle":
      round("#3f9c8f")
      line(g, INK, r * 0.16, [0, -r * 0.4], [0, r])
      oval(g, 0, -r * 0.72, r * 0.6, r * 0.34, INK)
      for (const s of [-1, 1]) dot(g, s * r * 0.45, r * 0.2, r * 0.18, "#c5f0d2")
      break
    case "button":
      round("#ff8fa3")
      g.beginPath()
      g.arc(0, 0, r * 0.66, 0, TAU)
      edge(g, r * 0.14, "#c9506b")
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) dot(g, x * r * 0.24, y * r * 0.24, r * 0.13, INK)
      break
    case "moon":
      round("#4a4a86")
      g.beginPath()
      g.arc(0, 0, r * 0.7, 0.6, 4.6)
      g.quadraticCurveTo(-r * 0.1, r * 0.1, Math.cos(0.6) * r * 0.7, Math.sin(0.6) * r * 0.7)
      g.fillStyle = "#ffe9a3"
      g.fill()
      break
    case "chestnut":
      for (let i = 0; i < 9; i++) line(g, "#7a9c3f", r * 0.22, [0, 0], [Math.cos(i * 0.7) * r * 1.22, Math.sin(i * 0.7) * r * 1.22])
      round("#7c3a22")
      oval(g, 0, -r * 0.35, r * 0.5, r * 0.3, "#e4b98b")
      break
    case "planet":
      round("#f2a65a")
      line(g, "#fbd9a0", r * 0.22, [-r * 0.7, -r * 0.3], [r * 0.7, -r * 0.3])
      g.beginPath()
      g.ellipse(0, 0, r * 1.45, r * 0.42, -0.35, 0, TAU)
      edge(g, r * 0.2, "#6b5bb0")
      break
    case "sun":
      for (let i = 0; i < 8; i++) line(g, "#ff9d3c", r * 0.3, [Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r], [Math.cos(i * 0.785) * r * 1.3, Math.sin(i * 0.785) * r * 1.3])
      round("#ffd84d")
      for (const s of [-1, 1]) dot(g, s * r * 0.32, -r * 0.1, r * 0.12, INK)
      g.beginPath()
      g.arc(0, r * 0.1, r * 0.4, 0.4, 2.7)
      edge(g, r * 0.13)
      break
  }
  g.restore()
}

// ─── The snail ───────────────────────────────────────────────────────────────

export type ShellId = "amber" | "mint" | "stripe" | "teapot" | "cone" | "cake" | "house" | "star"
export type Mood = { /** Where the eyes look, -1 to 1 each way. */ readonly look: Spot; readonly blink: boolean; readonly glad: number; readonly time: number; /** 1: all of it in the shell. */ readonly hide?: number }
/** The snail, its foot along the ground at 0, 0; about 40 wide and 34 high at `s` = 1. It faces right. */
export function drawSnail(g: G, id: ShellId, s: number, m: Mood): void {
  g.save()
  g.scale(s, s)
  g.lineCap = g.lineJoin = "round"
  const nod = Math.sin(m.time * 2.1) * 0.6 - m.glad * 3
  const hide = m.hide ?? 0
  g.save()
  // Drawn in: all of it goes toward the shell.
  g.translate(-4 * hide, -6 * hide)
  g.scale(1 - hide * 0.9, 1 - hide * 0.9)
  // The foot, and the neck that comes up out of it.
  g.beginPath()
  g.moveTo(-21, 0)
  g.quadraticCurveTo(-12, -7, 0, -6)
  g.quadraticCurveTo(8, -6, 9, -14 + nod)
  g.quadraticCurveTo(10, -21 + nod, 16, -20 + nod)
  g.quadraticCurveTo(22, -18 + nod, 20, -9 + nod * 0.5)
  g.quadraticCurveTo(19, 0, 12, 0)
  g.closePath()
  g.fillStyle = "#f3c9a0"
  g.fill()
  edge(g, 1.8)
  for (const [x, tall] of [[13, 9], [19, 8]] as const) {
    const ex = x + m.look[0] * 1.6
    const ey = -20 + nod - tall
    line(g, INK, 3.4, [x, -18 + nod], [ex, ey])
    line(g, "#f3c9a0", 1.5, [x, -18 + nod], [ex, ey])
    dot(g, ex, ey, 3.1, m.blink ? "#f3c9a0" : "#ffffff")
    edge(g, 1.3)
    if (m.blink) line(g, INK, 1.2, [ex - 2, ey], [ex + 2, ey])
    else dot(g, ex + m.look[0] * 1.2, ey + m.look[1] * 1.2, 1.5, INK)
  }
  g.beginPath()
  g.arc(16, -13 + nod, 2.6, 0.2, 2.6)
  edge(g, 1.3)
  oval(g, 19, -12 + nod, 1.4, 1, "#f08f7e")
  g.restore()
  drawShell(g, id)
  g.restore()
}
/** Its shell, round -4, -13. Each its own shape. */
export function drawShell(g: G, id: ShellId): void {
  g.save()
  g.translate(-4, -13)
  const spiral = (color: string, width = 1.8) => {
    g.beginPath()
    for (let i = 0; i <= 40; i++) {
      const a = i * 0.29
      const r = 9 - i * 0.2
      if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    edge(g, width, color)
  }
  const ball = (color: string) => {
    dot(g, 0, 0, 11.5, color)
    edge(g, 1.8)
  }
  switch (id) {
    case "amber":
      ball("#e88f3f")
      spiral("#a8542a")
      break
    case "mint":
      // Two leaves stand up out of it.
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(0, -9)
        g.quadraticCurveTo(s * 1, -20, s * 13, -20)
        g.quadraticCurveTo(s * 13, -9, 0, -9)
        g.fillStyle = "#4fb07f"
        g.fill()
        edge(g, 1.6)
        line(g, "#d6f6e2", 1.1, [s * 3, -11], [s * 9, -17])
      }
      ball("#8fd9b6")
      spiral("#3f8f74")
      for (let i = 0; i < 5; i++) dot(g, Math.cos(i * 1.26) * 9, Math.sin(i * 1.26) * 9, 1.3, "#ffffff")
      break
    case "stripe":
      // A wrapped sweet: a twist of paper at each end.
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * 9, 0)
        g.lineTo(s * 18, -7)
        g.lineTo(s * 16, 0)
        g.lineTo(s * 18, 7)
        g.closePath()
        g.fillStyle = "#ff9a8a"
        g.fill()
        edge(g, 1.6)
      }
      ball("#fff3dc")
      for (const a of [0, 1.05, 2.1]) line(g, "#e2574b", 3, [Math.cos(a) * 9.5, Math.sin(a) * 9.5], [-Math.cos(a) * 9.5, -Math.sin(a) * 9.5])
      dot(g, 0, 0, 3.4, "#e2574b")
      break
    case "teapot":
      g.beginPath()
      g.arc(-12, 0, 5, 1.2, 5)
      edge(g, 3)
      line(g, INK, 5, [9, 0], [15, -8])
      line(g, "#7fa8e0", 2.4, [9, 0], [15, -8])
      ball("#7fa8e0")
      oval(g, 0, -10.5, 6, 2, "#fff3dc")
      edge(g, 1.3)
      dot(g, 0, -13.6, 1.9, "#ffd257")
      edge(g, 1.2)
      dot(g, 0, 1, 3.4, "#fff3dc")
      break
    case "cone":
      for (const [y, w, c] of [[4, 12, "#f6a7c8"], [-3, 9, "#ffd98c"], [-9.5, 6, "#a5dcef"], [-15, 3.4, "#d5b3f2"]] as const) {
        oval(g, 0, y, w, 6, c)
        edge(g, 1.5)
      }
      break
    case "cake":
      g.beginPath()
      g.roundRect(-11, -4, 22, 14, 4)
      g.fillStyle = "#d9924e"
      g.fill()
      edge(g, 1.8)
      oval(g, 0, -5, 12.5, 6, "#fff0e2")
      edge(g, 1.6)
      dot(g, 0, -11.5, 3, "#e2475b")
      edge(g, 1.2)
      break
    case "house":
      g.beginPath()
      g.rect(-10, -5, 20, 15)
      g.fillStyle = "#f6e3b5"
      g.fill()
      edge(g, 1.8)
      g.beginPath()
      g.moveTo(-13, -4)
      g.lineTo(0, -16)
      g.lineTo(13, -4)
      g.closePath()
      g.fillStyle = "#d9584b"
      g.fill()
      edge(g, 1.8)
      g.beginPath()
      g.roundRect(-3, 1, 6, 9, 2.6)
      g.fillStyle = "#6a4a7c"
      g.fill()
      dot(g, 6, 0, 1.8, "#ffd257")
      break
    case "star":
      // Five points, round at the tips.
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2
        const r = i % 2 === 0 ? 16.5 : 9.5
        if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
        else g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      g.closePath()
      g.fillStyle = "#3d3a78"
      g.fill()
      edge(g, 1.8)
      for (let i = 0; i < 7; i++) dot(g, Math.cos(i * 2.4) * (2 + i), Math.sin(i * 2.4) * (2 + i), i % 2 ? 1 : 1.7, "#ffe9a3")
      break
  }
  g.restore()
}

// ─── What grows ──────────────────────────────────────────────────────────────

/** A plant, its foot at 0, 0 and about 40 high at `s` = 1. `sway` -1 to 1. */
export function drawPlant(g: G, p: Plant, s: number, sway: number): void {
  g.save()
  g.scale(s, s)
  g.lineCap = g.lineJoin = "round"
  const h = 28 * p.tall
  const x = sway * 2.4
  const stalk = (to: number, w = 2.4) => {
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(0, -to * 0.6, x, -to)
    edge(g, w + 1.6)
    edge(g, w, "#5b9a52")
  }
  const leaf = (at: number, d: number) => {
    oval(g, d * 5, -at, 5, 2.2, "#79bb62", d * -0.5)
    edge(g, 1)
  }
  const petals = (n: number, r: number, long: number, wide: number, cx = x, cy = -h) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - Math.PI / 2
      oval(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, long, wide, p.color, a)
      edge(g, 1)
    }
  }
  switch (p.form) {
    case "daisy":
      stalk(h)
      leaf(h * 0.35, 1)
      petals(p.n, 6.4, 4.6, Math.min(3, 15 / p.n), x)
      dot(g, x, -h, 3.6, p.heart)
      edge(g, 1.1)
      break
    case "star":
      stalk(h)
      leaf(h * 0.3, -1)
      g.beginPath()
      for (let i = 0; i < p.n * 2; i++) {
        const a = (i / p.n) * Math.PI - Math.PI / 2
        const r = i % 2 === 0 ? 10 : 4.4
        g.lineTo(x + Math.cos(a) * r, -h + Math.sin(a) * r)
      }
      g.closePath()
      g.fillStyle = p.color
      g.fill()
      edge(g, 1.3)
      dot(g, x, -h, 2.8, p.heart)
      break
    case "poppy":
      stalk(h, 1.6)
      petals(p.n, 4.4, 6, 5.4)
      dot(g, x, -h, 3, p.heart)
      break
    case "tulip":
      stalk(h)
      leaf(h * 0.3, 1)
      leaf(h * 0.22, -1)
      g.beginPath()
      g.moveTo(x - 7, -h - 9)
      g.lineTo(x - 3.4, -h - 4)
      g.lineTo(x, -h - 11)
      g.lineTo(x + 3.4, -h - 4)
      g.lineTo(x + 7, -h - 9)
      g.quadraticCurveTo(x + 9, -h + 6, x, -h + 6)
      g.quadraticCurveTo(x - 9, -h + 6, x - 7, -h - 9)
      g.closePath()
      g.fillStyle = p.color
      g.fill()
      edge(g, 1.4)
      line(g, p.heart, 1.6, [x, -h - 5], [x, -h + 3])
      break
    case "bell":
      stalk(h + 4)
      for (let i = 0; i < p.n; i++) {
        const y = -h - 2 + i * 6.4
        const d = i % 2 === 0 ? 1 : -1
        const bx = x + d * 6
        line(g, "#5b9a52", 1.6, [x * 0.8, y - 2], [bx, y])
        g.beginPath()
        g.moveTo(bx - 4.6, y + 8)
        g.quadraticCurveTo(bx - 4, y, bx, y)
        g.quadraticCurveTo(bx + 4, y, bx + 4.6, y + 8)
        g.quadraticCurveTo(bx, y + 5.6, bx - 4.6, y + 8)
        g.fillStyle = p.color
        g.fill()
        edge(g, 1.1)
        dot(g, bx, y + 8, 1.2, p.heart)
      }
      break
    case "fern":
      stalk(h + 4, 1.8)
      for (let i = 0; i < p.n; i++) {
        const k = (i + 1) / (p.n + 1)
        const q = 9 * (1 - k * 0.7)
        for (const d of [-1, 1]) {
          oval(g, x * k + d * q * 0.6, -(h + 4) * k - 2, q * 0.6, 1.9, i % 2 ? p.heart : p.color, d * -0.5)
          edge(g, 0.8)
        }
      }
      break
    case "cap":
      g.beginPath()
      g.moveTo(-3.4, 0)
      g.quadraticCurveTo(-2, -h * 0.4, -3 + x * 0.5, -h * 0.7)
      g.lineTo(3 + x * 0.5, -h * 0.7)
      g.quadraticCurveTo(2, -h * 0.4, 3.6, 0)
      g.closePath()
      g.fillStyle = "#fff3dc"
      g.fill()
      edge(g, 1.3)
      g.beginPath()
      g.arc(x * 0.5, -h * 0.66, 11, Math.PI, TAU)
      g.closePath()
      g.fillStyle = p.color
      g.fill()
      edge(g, 1.5)
      for (let i = 0; i < p.n; i++) dot(g, x * 0.5 + ((i + 0.5) / p.n - 0.5) * 15, -h * 0.66 - 3.4 - (i % 2) * 3, 1.6, p.heart)
      break
    case "reed":
      for (let i = 0; i < p.n; i++) {
        const o = (i - (p.n - 1) / 2) * 5.5
        const t = h * (1 - (i % 2) * 0.22) + 4
        line(g, INK, 2.8, [o, 0], [o + x, -t])
        line(g, "#5b9a52", 1.4, [o, 0], [o + x, -t])
        g.beginPath()
        g.roundRect(o + x - 2.4, -t - 3, 4.8, 12, 2.4)
        g.fillStyle = p.color
        g.fill()
        edge(g, 1.2)
      }
      line(g, p.heart, 2.4, [2, 0], [9, -h * 0.55])
      break
    case "berry":
      stalk(h * 0.8)
      oval(g, x, -h * 0.7, 10, 9, p.heart)
      edge(g, 1.3)
      for (let i = 0; i < p.n; i++) {
        dot(g, x + Math.cos(i * 2.4) * (1.6 + i * 0.75), -h * 0.7 + Math.sin(i * 2.4) * (1.6 + i * 0.7), 2.3, p.color)
        edge(g, 0.8)
      }
      break
    case "curl":
      for (let i = 0; i < p.n; i++) {
        const d = i % 2 === 0 ? 1 : -1
        const t = h * (0.55 + i * 0.13)
        const at: Spot[] = []
        for (let k = 0; k <= 22; k++) {
          const a = k * 0.42
          const r = 6 - k * 0.24
          at.push([d * (4 + i) + x + d * Math.cos(a + Math.PI) * r, -t + Math.sin(a + Math.PI) * r])
        }
        line(g, INK, 3.4, [0, 0], ...at)
        line(g, i % 2 ? p.heart : p.color, 2, [0, 0], ...at)
      }
      break
    case "puff":
      stalk(h, 1.6)
      for (let i = 0; i < p.n; i++) {
        const a = (i / p.n) * TAU
        line(g, p.heart, 0.9, [x, -h], [x + Math.cos(a) * 9, -h + Math.sin(a) * 9])
        dot(g, x + Math.cos(a) * 9.4, -h + Math.sin(a) * 9.4, 1.9, p.color)
        edge(g, 0.6)
      }
      dot(g, x, -h, 2.2, p.heart)
      break
    case "tree":
      line(g, INK, 6, [0, 0], [x * 0.5, -h * 0.6])
      line(g, "#8a5b3d", 3.4, [0, 0], [x * 0.5, -h * 0.6])
      for (const [dx, dy, r] of [[-6, -0.72, 7], [6, -0.72, 7], [0, -1, 8.4]] as const) {
        dot(g, x + dx, h * dy, r, p.color)
        edge(g, 1.4)
      }
      dot(g, x, -h * 0.8, 6.6, p.color)
      for (let i = 0; i < p.n; i++) {
        dot(g, x + Math.cos(i * 2.4) * (2 + i * 1.1), -h * 0.84 + Math.sin(i * 2.4) * (2 + i), 1.9, p.heart)
        edge(g, 0.7)
      }
      break
    case "gourd": {
      const r = 9 * p.tall
      line(g, INK, 3.6, [0, -r * 1.5], [x + 3, -r * 2.1])
      line(g, "#5b9a52", 2, [0, -r * 1.5], [x + 3, -r * 2.1])
      oval(g, 0, -r * 0.82, r * 1.25, r * 0.86, p.color)
      edge(g, 1.5)
      for (let i = 0; i < p.n; i++) {
        const o = ((i + 0.5) / p.n - 0.5) * 1.7
        line(g, p.heart, 1.4, [o * r * 0.7, -r * 1.5], [o * r, -r * 0.8], [o * r * 0.7, -r * 0.2])
      }
      oval(g, r * 1.2, -2.4, 5, 2.4, "#79bb62", -0.4)
      edge(g, 1)
      break
    }
    case "lamp":
      stalk(h + 6, 1.8)
      for (let i = 0; i < p.n; i++) {
        const d = i % 2 === 0 ? 1 : -1
        const y = -h - 4 + i * 7.5
        line(g, "#5b9a52", 1.6, [x, y], [x + d * 7.5, y + 1])
        oval(g, x + d * 7.5, y + 6, 4.4, 5, p.color)
        edge(g, 1.2)
        oval(g, x + d * 7.5, y + 6.6, 1.8, 2.6, p.heart)
      }
      break
    case "heart":
      for (let i = 0; i < p.n; i++) {
        const a = p.n === 1 ? 0 : ((i / (p.n - 1)) * 2 - 1) * 0.95
        const t = h * (0.62 + 0.3 * Math.cos(a))
        const hx = Math.sin(a) * t * 0.7 + x
        const hy = -Math.cos(a) * t
        line(g, "#5b9a52", 1.6, [0, 0], [hx, hy])
        g.beginPath()
        g.moveTo(hx, hy + 4.4)
        g.quadraticCurveTo(hx - 7.4, hy - 1.6, hx - 3, hy - 4.6)
        g.quadraticCurveTo(hx, hy - 5.4, hx, hy - 2)
        g.quadraticCurveTo(hx, hy - 5.4, hx + 3, hy - 4.6)
        g.quadraticCurveTo(hx + 7.4, hy - 1.6, hx, hy + 4.4)
        g.fillStyle = i % 2 ? p.heart : p.color
        g.fill()
        edge(g, 1)
      }
      break
  }
  g.restore()
}
/** What the snail offers, on its shell: a hop to the cup. Round 0, 0. */
export function drawOffer(g: G): void {
  g.beginPath()
  g.roundRect(-11, -7, 22, 14, 6)
  g.fillStyle = "#fff6dc"
  g.fill()
  edge(g, 1)
  dot(g, 5.6, 2, 2.8, INK)
  dot(g, -6, 2, 2.1, "#e8a94f")
  g.beginPath()
  g.arc(-0.4, 1.4, 4.8, Math.PI, TAU)
  edge(g, 1.1, "#c9502f")
}

/** A cap: kept, or spent. Told apart by shape: a spent one is an empty ring. */
export function drawCap(g: G, s: number, full: boolean, color = INK): void {
  g.save()
  g.scale(s / 24, s / 24)
  g.lineCap = g.lineJoin = "round"
  g.beginPath()
  g.arc(12, 16, 9, Math.PI, TAU)
  g.closePath()
  if (full) {
    g.fillStyle = "#e08a3c"
    g.fill()
    edge(g, 2)
    line(g, INK, 3, [12, 7], [13.5, 3.5])
    for (const x of [8, 12, 16]) dot(g, x, 12.4, 1.2, "#ffd98c")
  } else {
    g.setLineDash([2.4, 3.2])
    edge(g, 1.8, color)
    g.setLineDash([])
  }
  g.restore()
}

/** A blossom won, or the ring where one would be. */
export function drawBloom(g: G, s: number, full: boolean, color = INK): void {
  g.save()
  g.scale(s / 24, s / 24)
  g.translate(12, 12)
  if (full) {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 - Math.PI / 2
      dot(g, Math.cos(a) * 5.6, Math.sin(a) * 5.6, 4.7, "#ff7d9c")
      edge(g, 1.5)
    }
    dot(g, 0, 0, 4.2, "#ffd257")
    edge(g, 1.5)
  } else {
    g.setLineDash([2.4, 3.2])
    g.beginPath()
    g.arc(0, 0, 7, 0, TAU)
    edge(g, 1.8, color)
    g.setLineDash([])
  }
  g.restore()
}

export type Mark = "play" | "gate" | "acorn" | "sun" | "plant" | "close" | "menu" | "home" | "again" | "lock" | "basket" | "check" | "clock" | "prev" | "next" | "ace" | "log"
/** A small mark in an s × s box. */
export function drawMark(g: G, name: Mark, s: number, color: string): void {
  g.scale(s / 24, s / 24)
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = 2.6
  g.lineCap = g.lineJoin = "round"
  const path = (...pts: readonly Spot[]) => line(g, color, 2.6, ...pts)
  switch (name) {
    case "play":
      // An acorn on its side, going right.
      g.beginPath()
      g.moveTo(8, 4)
      g.quadraticCurveTo(20, 5, 22, 12)
      g.quadraticCurveTo(20, 19, 8, 20)
      g.closePath()
      g.fill()
      path([4, 5], [4, 19])
      break
    case "gate":
      path([4, 20], [4, 9])
      path([20, 20], [20, 9])
      g.beginPath()
      g.arc(12, 10, 8, Math.PI, TAU)
      edge(g, 2.6, color)
      path([12, 20], [12, 12])
      break
    case "acorn":
      g.translate(12, 12.6)
      drawAcorn(g, "plain", 8.4, 0.3)
      break
    case "sun":
      dot(g, 12, 12, 4.4, color)
      for (let i = 0; i < 8; i++) path([12 + Math.cos(i * 0.785) * 7.4, 12 + Math.sin(i * 0.785) * 7.4], [12 + Math.cos(i * 0.785) * 9.6, 12 + Math.sin(i * 0.785) * 9.6])
      break
    case "plant":
      path([12, 21], [12, 11])
      for (const d of [-1, 1]) oval(g, 12 + d * 4.4, 14, 4, 2, color, d * -0.6)
      dot(g, 12, 7, 4.4, color)
      break
    case "close":
      path([6, 6], [18, 18])
      path([18, 6], [6, 18])
      break
    case "menu":
      for (const y of [6, 12, 18]) path([5, y], [y === 18 ? 13 : 19, y])
      break
    case "home":
      // A little house, its door open.
      g.beginPath()
      g.moveTo(3, 11.6)
      g.lineTo(12, 3.4)
      g.lineTo(21, 11.6)
      g.moveTo(5.6, 10)
      g.lineTo(5.6, 20.4)
      g.lineTo(18.4, 20.4)
      g.lineTo(18.4, 10)
      g.moveTo(12, 20.4)
      g.lineTo(12, 15)
      edge(g, 2.4, color)
      break
    case "again":
      g.beginPath()
      g.arc(12, 12, 7, -0.6, 4.6)
      edge(g, 2.6, color)
      path([13, 2], [18.5, 7], [12, 9.5])
      break
    case "lock":
      g.beginPath()
      g.roundRect(5, 11, 14, 9.5, 3)
      g.fill()
      g.beginPath()
      g.arc(12, 11, 4.4, Math.PI, TAU)
      edge(g, 2.4, color)
      break
    case "basket":
      g.beginPath()
      g.arc(12, 11, 7, Math.PI, TAU)
      edge(g, 2.2, color)
      g.beginPath()
      g.moveTo(3, 11)
      g.lineTo(21, 11)
      g.lineTo(18.5, 20.5)
      g.lineTo(5.5, 20.5)
      g.closePath()
      g.fill()
      break
    case "check":
      path([5, 13], [10, 18], [19, 6])
      break
    case "clock":
      g.beginPath()
      g.arc(12, 12, 8.5, 0, TAU)
      edge(g, 2.4, color)
      path([12, 7], [12, 12], [15.5, 14])
      break
    case "prev":
      path([15, 5], [8, 12], [15, 19])
      break
    case "next":
      path([9, 5], [16, 12], [9, 19])
      break
    case "log":
      line(g, color, 7, [6, 18], [18, 6])
      dot(g, 18, 6, 1.8, "#f0cf9e")
      break
    case "ace":
      dot(g, 12, 16, 5, color)
      path([12, 14], [12, 3], [19, 6], [12, 9])
      break
  }
}

/** A whole hole, small: for the garden's page. */
export function drawSmall(g: G, hole: Hole, t: Theme): void {
  drawGround(g, hole, t)
  drawWater(g, hole, 0)
  for (const l of hole.lilies) drawLily(g, l.x, l.y, l.r, 0, l.spin)
  drawBanks(g, hole, t)
  for (const p of hole.posts) drawPost(g, p.kind, p.x, p.y, p.r, 0)
  for (const s of hole.stops) {
    g.save()
    g.translate(s.x, s.y)
    if (s.kind === "lamp") drawLamp(g, true, 0)
    else drawSmallCup(g, false, 0)
    g.restore()
  }
  drawCup(g, hole.cup, 0)
  drawFlag(g, hole.cup, 0, 0)
  dot(g, hole.tee[0], hole.tee[1], 4, "#e8a94f")
  edge(g, 1.2)
}

/** A hole as it was played: the child's own strokes over it, one after another. */
export function drawTrip(g: G, hole: Hole, t: Theme, paths: readonly (readonly Spot[])[]): void {
  drawSmall(g, hole, t)
  for (const [color, wide] of [[INK, 5.4], ["#fff6dc", 2.8]] as const) for (const path of paths) {
    g.beginPath()
    path.forEach(([x, y], i) => {
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    })
    g.lineCap = g.lineJoin = "round"
    g.strokeStyle = color
    g.lineWidth = wide
    g.stroke()
  }
  for (const path of paths) {
    const at = path[0]
    if (!at) continue
    dot(g, at[0], at[1], 3.6, "#ff7d5c")
    edge(g, 1.4)
  }
}
