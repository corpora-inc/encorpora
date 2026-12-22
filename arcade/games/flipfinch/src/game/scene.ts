// The world: a walled garden, and the lattice the birds sit on. What does not
// move is painted once and kept; what does is weather.

import type { BitKind } from "../../../../parts/fx/index.ts"
import { centerOf, type Grid } from "../../../../parts/grid/index.ts"

type G = CanvasRenderingContext2D
export type GardenLook = "noon" | "roses" | "rain" | "dusk" | "snowfall" | "spring" | "autumn" | "stars"
export type Weather = "leaf" | "petal" | "drop" | "flake" | "glow"
type Sky = { readonly top: string; readonly low: string; readonly wall: string; readonly shade: string; readonly tile: string; readonly tile2: string; readonly tree: string; readonly tree2: string; readonly bloom: string; readonly weather: Weather; readonly each: number; readonly dark: boolean }
export const SKIES: Readonly<Record<GardenLook, Sky>> = {
  noon: { top: "#8fd3dd", low: "#e6f3df", wall: "#f3e3c6", shade: "#dcc49c", tile: "#1f8f96", tile2: "#f0b440", tree: "#2f7a55", tree2: "#22604a", bloom: "#e4572e", weather: "leaf", each: 1.5, dark: false },
  roses: { top: "#f7c9c4", low: "#fdeede", wall: "#f6dccb", shade: "#e2b7a2", tile: "#a83a55", tile2: "#f7d58a", tree: "#4d8352", tree2: "#38683f", bloom: "#d5365a", weather: "petal", each: 0.6, dark: false },
  rain: { top: "#7f9fae", low: "#cddad8", wall: "#d8d3c4", shade: "#b5ae9b", tile: "#2d6a8c", tile2: "#a9d0c5", tree: "#3d7467", tree2: "#2c5a51", bloom: "#e7c15a", weather: "drop", each: 0.09, dark: false },
  dusk: { top: "#5b3f7a", low: "#f0986b", wall: "#a86a66", shade: "#7c4857", tile: "#3a2f63", tile2: "#f2b45c", tree: "#3c3654", tree2: "#2c2743", bloom: "#ffd27a", weather: "glow", each: 0.7, dark: true },
  snowfall: { top: "#a9c4d8", low: "#eef4f7", wall: "#e2e6ec", shade: "#c0c9d6", tile: "#3f6ea3", tile2: "#e9f2f7", tree: "#5f8a86", tree2: "#48716f", bloom: "#c93a43", weather: "flake", each: 0.22, dark: false },
  spring: { top: "#a8dcf0", low: "#f3f7d9", wall: "#f7ecd6", shade: "#e6d3ab", tile: "#5b8f3a", tile2: "#f7b7c8", tree: "#6aa84f", tree2: "#4d8a45", bloom: "#f28cab", weather: "petal", each: 0.8, dark: false },
  autumn: { top: "#e9b872", low: "#fbe9c6", wall: "#e9cfa4", shade: "#cba56f", tile: "#8a3b1f", tile2: "#f3c14b", tree: "#c0692a", tree2: "#94481f", bloom: "#e8b52f", weather: "leaf", each: 0.45, dark: false },
  stars: { top: "#101a3f", low: "#38508a", wall: "#3c4678", shade: "#2a3260", tile: "#c79a3b", tile2: "#1c8f9c", tree: "#1c2c4e", tree2: "#14213f", bloom: "#f6e6a4", weather: "glow", each: 0.5, dark: true },
}
export type LatticeId = "walnut" | "tile" | "willow" | "brass" | "ivory" | "coral" | "jade" | "ebony"
/** `seat` is what a bird sits on; `bed` what shows between the bars. */
export const WOODS: Readonly<Record<LatticeId, { readonly bar: string; readonly lit: string; readonly dark: string; readonly seat: string; readonly star: string; readonly bed: string }>> = {
  walnut: { bar: "#8a5a36", lit: "#b98254", dark: "#4d2f1b", seat: "#c99a69", star: "#a9774a", bed: "#5c3b25" },
  tile: { bar: "#1d6f7d", lit: "#4fb0b6", dark: "#0f3f4c", seat: "#8cd0cb", star: "#4aa3a8", bed: "#17505d" },
  willow: { bar: "#a7a05a", lit: "#d3cc8a", dark: "#5e5a2c", seat: "#cfc88d", star: "#aca464", bed: "#646034" },
  brass: { bar: "#b8862d", lit: "#efc668", dark: "#6b4a12", seat: "#deb96a", star: "#ba8f3b", bed: "#74531c" },
  ivory: { bar: "#b7a68f", lit: "#efe4d2", dark: "#77674f", seat: "#d9cab2", star: "#b39f83", bed: "#85745b" },
  coral: { bar: "#c25a4c", lit: "#f3a08d", dark: "#6e2a26", seat: "#efb3a2", star: "#cf7a6a", bed: "#7d3530" },
  jade: { bar: "#3c8a68", lit: "#8fd3b2", dark: "#1b4a38", seat: "#a3d9bd", star: "#62ab88", bed: "#225843" },
  ebony: { bar: "#463a5c", lit: "#7c6c9c", dark: "#1d1729", seat: "#8d7fae", star: "#6a5b8c", bed: "#2b2240" },
}

/** The garden behind everything, `w` × `h`. Nothing in it is chance: a turn of the phone moves nothing. */
export function paintGarden(g: G, w: number, h: number, look: GardenLook): void {
  const p = SKIES[look]
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, p.top)
  sky.addColorStop(0.7, p.low)
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const u = Math.min(w, h) / 100
  if (p.dark) {
    g.fillStyle = "#fff4cf"
    for (let i = 0; i < 40; i++) {
      g.globalAlpha = 0.25 + ((i * 37) % 60) / 100
      g.beginPath()
      g.arc(((i * 197) % 1000) * 0.001 * w, ((i * 131) % 460) * 0.001 * h, (0.25 + ((i * 7) % 5) * 0.1) * u, 0, 7)
      g.fill()
    }
    g.globalAlpha = 1
  }
  // Cypresses over the wall.
  const wall = h * 0.4
  for (let i = 0, x = 0; x < w + 20 * u; i++, x += (13 + ((i * 5) % 7)) * u) {
    const tall = (26 + ((i * 11) % 17)) * u
    g.fillStyle = i % 2 === 0 ? p.tree : p.tree2
    g.beginPath()
    g.moveTo(x, wall - tall)
    g.bezierCurveTo(x + 8 * u, wall - tall * 0.5, x + 6 * u, wall, x + 4 * u, wall + 3 * u)
    g.lineTo(x - 4 * u, wall + 3 * u)
    g.bezierCurveTo(x - 6 * u, wall, x - 8 * u, wall - tall * 0.5, x, wall - tall)
    g.fill()
  }
  g.fillStyle = p.wall
  g.fillRect(0, wall, w, h - wall)
  // A row of tiles along the top of the wall: stars and diamonds.
  const band = 6 * u
  g.fillStyle = p.tile
  g.fillRect(0, wall, w, band)
  for (let i = 0, x = band * 0.6; x < w; i++, x += band * 1.2) {
    g.fillStyle = p.tile2
    star(g, x, wall + band / 2, i % 2 === 0 ? band * 0.36 : band * 0.2, i % 2 === 0 ? 8 : 4)
    g.fill()
  }
  // Arches in the wall, deep and cool.
  const wide = Math.max(34 * u, w / 7)
  const tall = h - wall - band
  for (let x = ((w % wide) - wide) / 2; x < w; x += wide) {
    g.fillStyle = p.shade
    g.beginPath()
    g.moveTo(x + wide * 0.12, h)
    g.lineTo(x + wide * 0.12, wall + band + tall * 0.36)
    g.quadraticCurveTo(x + wide * 0.14, wall + band + tall * 0.16, x + wide / 2, wall + band + tall * 0.07)
    g.quadraticCurveTo(x + wide * 0.86, wall + band + tall * 0.16, x + wide * 0.88, wall + band + tall * 0.36)
    g.lineTo(x + wide * 0.88, h)
    g.fill()
  }
  // A bed of leaves and flowers along the foot.
  for (let i = 0, x = -4 * u; x < w + 6 * u; i++, x += 7 * u) {
    const y = h - (3 + ((i * 7) % 5)) * u
    g.fillStyle = i % 2 === 0 ? p.tree2 : p.tree
    g.beginPath()
    g.arc(x, h + 2 * u, (9 + ((i * 3) % 4)) * u, 0, 7)
    g.fill()
    if (i % 2 === 1) continue
    g.fillStyle = p.bloom
    for (let k = 0; k < 5; k++) {
      g.beginPath()
      g.arc(x + Math.cos(k * 1.2566) * 1.5 * u, y + Math.sin(k * 1.2566) * 1.5 * u, 1.1 * u, 0, 7)
      g.fill()
    }
    g.fillStyle = p.tile2
    g.beginPath()
    g.arc(x, y, 0.9 * u, 0, 7)
    g.fill()
  }
}
export function star(g: G, x: number, y: number, r: number, points: number, deep = 0.62): void {
  g.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2
    const d = i % 2 === 0 ? r : r * deep
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  g.closePath()
}

/** The lattice: a bar from each perch to the next, a seat at each crossing, a woven nest where there is one. */
export function paintLattice(g: G, grid: Grid, has: (cell: number) => boolean, nest: (cell: number) => boolean, look: LatticeId): void {
  const p = WOODS[look]
  const { cw } = grid
  const cells = Array.from({ length: grid.cols * grid.rows }, (_, i) => i).filter(has)
  const bars: [number, number][] = []
  for (const c of cells) {
    if ((c + 1) % grid.cols !== 0 && has(c + 1)) bars.push([c, c + 1])
    if (c + grid.cols < grid.cols * grid.rows && has(c + grid.cols)) bars.push([c, c + grid.cols])
  }
  g.save()
  g.lineCap = "round"
  // Its shadow on the wall, and the bed behind the bars.
  for (const [dy, color, grow] of [[cw * 0.1, "rgba(30,18,12,0.28)", 0.54], [0, p.dark, 0.5], [0, p.bed, 0.46]] as const) {
    g.fillStyle = color
    for (const c of cells) {
      const { x, y } = centerOf(grid, c)
      const d = cw * grow
      g.beginPath()
      g.roundRect(x - d, y - d + dy, d * 2, d * 2, cw * 0.16)
      g.fill()
    }
  }
  g.fillStyle = p.bed
  for (const [a, b] of bars) {
    const [p1, p2] = [centerOf(grid, a), centerOf(grid, b)]
    g.fillRect(Math.min(p1.x, p2.x) - (p1.x === p2.x ? cw * 0.4 : 0), Math.min(p1.y, p2.y) - (p1.y === p2.y ? cw * 0.4 : 0), p1.x === p2.x ? cw * 0.8 : cw, p1.y === p2.y ? cw * 0.8 : cw)
  }
  for (const [color, width, dy] of [[p.dark, 0.19, 0.015], [p.bar, 0.14, 0], [p.lit, 0.035, -0.035]] as const) {
    g.strokeStyle = color
    g.lineWidth = cw * width
    for (const [a, b] of bars) {
      const [p1, p2] = [centerOf(grid, a), centerOf(grid, b)]
      g.beginPath()
      g.moveTo(p1.x, p1.y + dy * cw)
      g.lineTo(p2.x, p2.y + dy * cw)
      g.stroke()
    }
  }
  for (const c of cells) {
    const { x, y } = centerOf(grid, c)
    if (nest(c)) {
      paintNest(g, x, y, cw * 0.46)
      continue
    }
    star(g, x, y, cw * 0.43, 8, 0.86)
    g.fillStyle = p.seat
    g.fill()
    g.strokeStyle = p.dark
    g.lineWidth = Math.max(1, cw * 0.03)
    g.stroke()
    star(g, x, y, cw * 0.25, 8, 0.6)
    g.fillStyle = p.star
    g.fill()
  }
  g.restore()
}
/** A nest is a shape no perch has: a woven ring with loose straws. */
function paintNest(g: G, x: number, y: number, r: number): void {
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.fillStyle = "#5a3d1e"
  g.fill()
  g.beginPath()
  g.arc(x, y, r * 0.66, 0, 7)
  g.fillStyle = "#e9d6a4"
  g.fill()
  for (const [color, width, off] of [["#caa155", 0.13, 0], ["#8f6a30", 0.07, 0.16]] as const) {
    g.strokeStyle = color
    g.lineWidth = r * width
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236 + off
      g.beginPath()
      g.moveTo(x + Math.cos(a) * r * 1.03, y + Math.sin(a) * r * 1.03)
      g.lineTo(x + Math.cos(a + 0.75) * r * 0.72, y + Math.sin(a + 0.75) * r * 0.72)
      g.stroke()
    }
  }
}

const dot = (g: G, b: { r: number; color: string }) => {
  g.beginPath()
  g.arc(0, 0, b.r, 0, 7)
  g.fillStyle = b.color
  g.fill()
}
const blade = (g: G, b: { r: number; color: string; turn: number }) => {
  g.rotate(b.turn)
  g.beginPath()
  g.ellipse(0, 0, b.r, b.r * 0.45, 0, 0, 7)
  g.fillStyle = b.color
  g.fill()
}
/** What drifts by, and the feather that comes loose when a bird turns. */
export const BITS = {
  leaf: { colors: ["#7fae5a", "#c7a53f", "#5e9460"], gravity: 6, drag: { x: 0.2, y: 0.4 }, draw: blade },
  petal: { colors: ["#ffffff", "#f7a6b4", "#ee7f95"], gravity: 8, drag: { x: 0.2, y: 0.5 }, draw: blade },
  drop: { colors: ["#e8f4f8", "#c2dbe4"], gravity: 300, drag: { x: 0, y: 0 }, draw: (g, b) => {
    g.fillStyle = b.color
    g.fillRect(-b.r * 0.2, -b.r * 2, b.r * 0.4, b.r * 4)
  } },
  flake: { colors: ["#ffffff"], gravity: 5, drag: { x: 0.2, y: 0.2 }, draw: dot },
  glow: { colors: ["#ffe08a", "#fff3c2"], gravity: -4, drag: { x: 0.3, y: 0.3 }, move: (b, dt) => {
    b.vx += Math.sin(b.age * 3 + b.turn) * 20 * dt
  }, draw: dot },
  feather: { colors: ["#ffffff"], gravity: 60, drag: { x: 1.6, y: 2.4 }, draw: blade },
} as const satisfies Record<string, BitKind>
