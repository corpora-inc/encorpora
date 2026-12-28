// The world: a town of mud-brick at the edge of the desert, and in it a pigeon
// tower, as they build them near Isfahan: a wall of arched niches, each a home
// for one bird. What does not move is painted once and kept; what does is
// weather. (The names in code say garden and lattice; a child reads tower.)

import type { BitKind } from "../../../../parts/fx/index.ts"
import { centerOf, type Grid } from "../../../../parts/grid/index.ts"

type G = CanvasRenderingContext2D
export type GardenLook = "noon" | "roses" | "rain" | "dusk" | "snowfall" | "spring" | "autumn" | "stars"
export type Weather = "leaf" | "petal" | "drop" | "flake" | "glow"
type Sky = { readonly top: string; readonly low: string; readonly wall: string; readonly shade: string; readonly tile: string; readonly tile2: string; readonly tree: string; readonly tree2: string; readonly bloom: string; readonly weather: Weather; readonly each: number; readonly dark: boolean }
export const SKIES: Readonly<Record<GardenLook, Sky>> = {
  noon: { top: "#3fa9c9", low: "#f7e2b4", wall: "#e2a868", shade: "#c5854a", tile: "#1f8f96", tile2: "#f7e2b4", tree: "#b9743f", tree2: "#9a5c30", bloom: "#e4572e", weather: "leaf", each: 2.2, dark: false },
  roses: { top: "#e8788a", low: "#fde0b8", wall: "#dc9a7a", shade: "#bd7259", tile: "#8e2f55", tile2: "#fbd58a", tree: "#a8604f", tree2: "#8a4a42", bloom: "#fff0e0", weather: "petal", each: 0.6, dark: false },
  rain: { top: "#5f7f93", low: "#c9cfc6", wall: "#ad9478", shade: "#8b745c", tile: "#2d6a8c", tile2: "#a9d0c5", tree: "#7f6a57", tree2: "#665446", bloom: "#e7c15a", weather: "drop", each: 0.09, dark: false },
  dusk: { top: "#4b2f73", low: "#f58a52", wall: "#8a4a4c", shade: "#66343f", tile: "#2f2457", tile2: "#f2b45c", tree: "#5a3050", tree2: "#432541", bloom: "#ffd27a", weather: "glow", each: 0.7, dark: true },
  snowfall: { top: "#86a7c4", low: "#f1f4f6", wall: "#c9b9a8", shade: "#a69584", tile: "#3f6ea3", tile2: "#ffffff", tree: "#a08d7e", tree2: "#877568", bloom: "#c93a43", weather: "flake", each: 0.22, dark: false },
  spring: { top: "#7cc6dd", low: "#f6f2cf", wall: "#e8bd83", shade: "#cb9a5f", tile: "#4f9a62", tile2: "#fbd0dc", tree: "#c18d57", tree2: "#a47444", bloom: "#f28cab", weather: "petal", each: 0.8, dark: false },
  autumn: { top: "#d98a4a", low: "#fbe0ac", wall: "#c98246", shade: "#a8632f", tile: "#7a2f1c", tile2: "#f3c14b", tree: "#9c5426", tree2: "#7d401b", bloom: "#e8b52f", weather: "leaf", each: 0.45, dark: false },
  stars: { top: "#0c1233", low: "#3b3f7c", wall: "#4a3f63", shade: "#352c4c", tile: "#c79a3b", tile2: "#1c8f9c", tree: "#332a4f", tree2: "#271f40", bloom: "#f6e6a4", weather: "glow", each: 0.5, dark: true },
}
export type LatticeId = "walnut" | "tile" | "willow" | "brass" | "ivory" | "coral" | "jade" | "ebony"
/** `bed` is the brick, `bar` its lit face, `dark` the joints; `seat` the inside of a niche, `star` its shadow, `lit` its rim. */
export const WOODS: Readonly<Record<LatticeId, { readonly bar: string; readonly lit: string; readonly dark: string; readonly seat: string; readonly star: string; readonly bed: string }>> = {
  walnut: { bar: "#c0693a", lit: "#f0b27a", dark: "#6f321a", seat: "#d9a878", star: "#a9683f", bed: "#a9552c" },
  tile: { bar: "#1d6f7d", lit: "#4fb0b6", dark: "#0f3f4c", seat: "#8cd0cb", star: "#4aa3a8", bed: "#17505d" },
  willow: { bar: "#a7a05a", lit: "#d3cc8a", dark: "#5e5a2c", seat: "#cfc88d", star: "#aca464", bed: "#646034" },
  brass: { bar: "#b8862d", lit: "#efc668", dark: "#6b4a12", seat: "#e6c67c", star: "#ba8f3b", bed: "#74531c" },
  ivory: { bar: "#b7a68f", lit: "#efe4d2", dark: "#77674f", seat: "#d9cab2", star: "#b39f83", bed: "#85745b" },
  coral: { bar: "#c25a4c", lit: "#f3a08d", dark: "#6e2a26", seat: "#efb3a2", star: "#cf7a6a", bed: "#7d3530" },
  jade: { bar: "#3c8a68", lit: "#8fd3b2", dark: "#1b4a38", seat: "#a3d9bd", star: "#62ab88", bed: "#225843" },
  ebony: { bar: "#463a5c", lit: "#7c6c9c", dark: "#1d1729", seat: "#b3a6d0", star: "#6a5b8c", bed: "#2b2240" },
}

/** The town behind everything, `w` × `h`. Nothing in it is chance: a turn of the phone moves nothing. */
export function paintGarden(g: G, w: number, h: number, look: GardenLook): void {
  const p = SKIES[look]
  const u = Math.min(w, h) / 100
  const sky = g.createLinearGradient(0, 0, 0, h * 0.75)
  sky.addColorStop(0, p.top)
  sky.addColorStop(1, p.low)
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  if (p.dark) {
    g.fillStyle = "#fff4cf"
    for (let i = 0; i < 44; i++) {
      g.globalAlpha = 0.3 + ((i * 37) % 60) / 100
      g.beginPath()
      g.arc(((i * 197) % 1000) * 0.001 * w, ((i * 131) % 520) * 0.001 * h, (0.25 + ((i * 7) % 5) * 0.1) * u, 0, 7)
      g.fill()
    }
    g.globalAlpha = 1
  }
  // A great low sun, or a moon.
  g.fillStyle = p.dark ? "#fbeecb" : "#fff3cd"
  g.globalAlpha = 0.95
  g.beginPath()
  g.arc(w * 0.82, h * 0.15, 9 * u, 0, 7)
  g.fill()
  g.globalAlpha = 1
  // Far towers, round and banded, with turrets on their heads.
  const ground = h * 0.74
  for (let i = 0, x = 6 * u; x < w + 12 * u; i++, x += (25 + ((i * 7) % 9)) * u) {
    const tall = (26 + ((i * 11) % 19)) * u
    const half = (6 + ((i * 5) % 4)) * u
    g.fillStyle = i % 2 === 0 ? p.tree : p.tree2
    const top = ground - tall
    g.beginPath()
    g.moveTo(x - half * 1.2, ground)
    g.lineTo(x - half, top)
    for (let k = 0; k < 5; k++) g.lineTo(x - half + (half * 2 * (k + 0.5)) / 5, top - (k % 2 === 0 ? 2 : 0) * u)
    g.lineTo(x + half, top)
    g.lineTo(x + half * 1.2, ground)
    g.fill()
    g.fillRect(x - half * 0.4, top - 6 * u, half * 0.8, 7 * u)
    g.beginPath()
    g.arc(x, top - 6 * u, half * 0.4, Math.PI, 0)
    g.fill()
    g.fillStyle = p.tile2
    g.globalAlpha = 0.5
    g.fillRect(x - half * 1.02, top + 3 * u, half * 2.04, 1.3 * u)
    g.globalAlpha = 1
    g.fillStyle = p.shade
    for (let k = 0; k < 6; k++) {
      g.beginPath()
      g.arc(x + ((k % 3) - 1) * half * 0.5, top + (9 + Math.floor(k / 3) * 5) * u, 0.9 * u, 0, 7)
      g.fill()
    }
  }
  // Roofs, one before another: flat, domed, and a wind-catcher.
  for (const [row, color] of [p.shade, p.wall].entries()) {
    const y = h * (0.72 + row * 0.12)
    for (let i = 0, x = -10 * u - row * 9 * u; x < w; i++) {
      const wide = (19 + ((i * 7 + row * 5) % 13)) * u
      const up = ((i * 5 + row * 3) % 4) * 3 * u
      g.fillStyle = color
      g.fillRect(x, y - up, wide + 1, h)
      if (i % 3 === 0) {
        g.beginPath()
        g.arc(x + wide / 2, y - up + 0.5, wide * 0.32, Math.PI, 0)
        g.fill()
      } else if (i % 3 === 1) {
        g.fillRect(x + wide * 0.6, y - up - 9 * u, 6 * u, 10 * u)
        g.fillStyle = p.tree2
        for (const k of [1, 3]) g.fillRect(x + wide * 0.6 + k * u, y - up - 7.5 * u, u, 5 * u)
      }
      g.fillStyle = p.tree2
      g.globalAlpha = 0.55
      g.beginPath()
      g.arc(x + wide * 0.36, y - up + 8 * u, 2 * u, Math.PI, 0)
      g.fill()
      g.fillRect(x + wide * 0.36 - 2 * u, y - up + 8 * u, 4 * u, 4 * u)
      g.globalAlpha = 1
      if (i % 4 === 2) {
        // A strip of washing: small flags in the tiles' colors.
        for (let k = 0; k < 4; k++) {
          g.fillStyle = [p.tile, p.tile2, p.bloom, p.tile][k] as string
          g.fillRect(x + (3 + k * 3.6) * u, y - up - 0.5 * u, 2.6 * u, 3.4 * u)
        }
      }
      x += wide
    }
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

/** An arched way in, its foot at the bottom of a cell. */
function arch(g: G, x: number, y: number, r: number): void {
  g.beginPath()
  g.moveTo(x - r, y + r)
  g.lineTo(x - r, y - r * 0.15)
  g.quadraticCurveTo(x - r * 0.92, y - r * 0.82, x, y - r * 1.12)
  g.quadraticCurveTo(x + r * 0.92, y - r * 0.82, x + r, y - r * 0.15)
  g.lineTo(x + r, y + r)
  g.closePath()
}
/** The tower: brick, a niche for each perch, straw in a nest, and plain brick where nobody can land. */
export function paintLattice(g: G, grid: Grid, has: (cell: number) => boolean, nest: (cell: number) => boolean, look: LatticeId): void {
  const p = WOODS[look]
  const { cw, box, cols, rows } = grid
  const edge = Math.max(1, cw * 0.05)
  g.save()
  g.fillStyle = "rgba(30,18,12,0.3)"
  g.fillRect(box.x + cw * 0.08, box.y + cw * 0.08, box.w, box.h)
  // The top of the wall: a tooth over each niche.
  g.fillStyle = p.dark
  for (let c = 0; c < cols; c++) g.fillRect(box.x + (c + 0.2) * cw, box.y - Math.min(cw * 0.16, 9), cw * 0.6, cw * 0.2)
  g.fillStyle = p.dark
  g.fillRect(box.x - 1, box.y - 1, box.w + 2, box.h + 2)
  g.fillStyle = p.bed
  g.fillRect(box.x + edge * 0.5, box.y + edge * 0.5, box.w - edge, box.h - edge)
  for (let cell = 0; cell < cols * rows; cell++) {
    const { x, y } = centerOf(grid, cell)
    const l = x - cw / 2
    const t = y - cw / 2
    if (!has(cell)) {
      // Laid brick, and no way in.
      for (let row = 0; row < 4; row++) for (let k = 0; k < 3; k++) {
        const from = Math.max(0, (k - (row % 2) * 0.5) * 0.4) * cw
        const to = Math.min(1, (k + 1 - (row % 2) * 0.5) * 0.4) * cw
        if (to - from < cw * 0.05) continue
        g.fillStyle = (row + k) % 3 === 0 ? p.bar : p.bed
        g.fillRect(l + from + 1, t + (row * cw) / 4 + 1, to - from - 2, cw / 4 - 2)
        g.strokeStyle = p.dark
        g.lineWidth = Math.max(1, cw * 0.02)
        g.strokeRect(l + from + 1, t + (row * cw) / 4 + 1, to - from - 2, cw / 4 - 2)
      }
      continue
    }
    const r = cw * 0.41
    arch(g, x, y + cw * 0.03, r * 1.12)
    g.fillStyle = p.lit
    g.fill()
    arch(g, x, y + cw * 0.03, r)
    g.fillStyle = p.star
    g.fill()
    g.strokeStyle = p.dark
    g.lineWidth = Math.max(1, cw * 0.025)
    g.stroke()
    arch(g, x, y + cw * 0.09, r * 0.86)
    g.fillStyle = p.seat
    g.fill()
    if (nest(cell)) paintNest(g, x, y + cw * 0.02, cw * 0.43)
    // The ledge.
    g.fillStyle = p.lit
    g.fillRect(x - r * 1.16, y + r * 1.02, r * 2.32, cw * 0.075)
    g.fillStyle = p.dark
    g.fillRect(x - r * 1.16, y + r * 1.02 + cw * 0.06, r * 2.32, Math.max(1, cw * 0.02))
  }
  g.restore()
}
/** A nest is a shape no other place has: a woven ring with loose straws, seen all round the bird in it. */
function paintNest(g: G, x: number, y: number, r: number): void {
  for (const [color, width, off] of [["#5a3d1e", 0.3, 0.1], ["#f0cf7c", 0.15, 0], ["#b98a3c", 0.08, 0.16]] as const) {
    g.strokeStyle = color
    g.lineWidth = r * width
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236 + off
      g.beginPath()
      g.moveTo(x + Math.cos(a) * r * 1.03, y + Math.sin(a) * r * 1.03)
      g.lineTo(x + Math.cos(a + 0.75) * r * 0.74, y + Math.sin(a + 0.75) * r * 0.74)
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
