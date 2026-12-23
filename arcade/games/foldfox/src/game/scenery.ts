// What makes each land a place and the run feel fast: detail on the road
// (lane dashes, planks, cobbles, grain), things close beside it that whip
// past at the edges, set pieces that span the road (bunting, lantern strings,
// ice arches, star arches), streams under bridges, waves and leaping fish by
// the sea, and the air itself (petals, fireflies, spray, snow, shooting
// stars). Everything is a few flat shapes batched into one path, or drawn
// only near the camera, to hold the frame budget on a mid phone.

import { mix, type Palette } from "../biomes.ts"

type Ctx = CanvasRenderingContext2D

/** What the scenery needs from the renderer: its canvas and its projection. */
export interface View {
  readonly g: Ctx
  readonly W: number
  readonly H: number
  readonly hy: number
  readonly dpr: number
  readonly camZ: number
  readonly px: number
  readonly py: number
  readonly ps: number
  project(x: number, y: number, z: number): boolean
}

export type EdgeKind = "fence" | "lamp" | "pier" | "pole" | "shard" | "lattice" | "kelp" | "puff"
export type SetKind = "bunting" | "lanterns" | "fish" | "ice-arches" | "star-arches" | "bubbles" | "rainbow"
export type RoadKind = "grain" | "cobble" | "planks" | "ice" | "glow"
export type CartSkin = "hay" | "lantern" | "barrel" | "snowball" | "comet" | "drum" | "shell" | "thunder"

/** The dark line round a snowball, and the bed of a hay wagon: what sets them off the road. */
export const SNOW_EDGE = "#2f4f82"
export const HAY_BED = "#7a4712"

/** Each land's own things, by index. */
export const LANDS: readonly { edge: EdgeKind; set: SetKind; setEvery: number; road: RoadKind; cart: CartSkin; stream: boolean }[] = [
  { edge: "fence", set: "bunting", setEvery: 66, road: "grain", cart: "hay", stream: true },
  { edge: "lamp", set: "lanterns", setEvery: 22, road: "cobble", cart: "lantern", stream: false },
  { edge: "pier", set: "fish", setEvery: 38, road: "planks", cart: "barrel", stream: false },
  { edge: "pole", set: "ice-arches", setEvery: 150, road: "ice", cart: "snowball", stream: false },
  { edge: "shard", set: "star-arches", setEvery: 70, road: "glow", cart: "comet", stream: false },
  { edge: "lattice", set: "bunting", setEvery: 58, road: "grain", cart: "drum", stream: false },
  { edge: "kelp", set: "bubbles", setEvery: 13, road: "grain", cart: "shell", stream: false },
  { edge: "puff", set: "rainbow", setEvery: 90, road: "ice", cart: "thunder", stream: false },
]

/** Half the track's width, as the renderer draws it. */
const TRACK_HALF = 3.3
/** Detail is drawn this far ahead; past it the road is plain. */
const DETAIL = 58

/** A stream under the road in the meadow: its start, metres, or null. 6 m wide, every 150 m. */
export function streamAt(z: number): boolean {
  const k = ((z % 150) + 150) % 150
  return k >= 84 && k < 90
}

export function hash(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return (x ^ (x >>> 16)) >>> 0
}

// ─── The road surface ────────────────────────────────────────────────────────

/** A flat quad on the ground (y = 0) from x0..x1 and z0..z1, added to the current path. */
function groundQuad(v: View, x0: number, x1: number, z0: number, z1: number, y = 0): void {
  const g = v.g
  if (!v.project(x0, y, z1)) return
  const ax = v.px
  const ay = v.py
  v.project(x1, y, z1)
  const bx = v.px
  const by = v.py
  if (!v.project(x1, y, z0)) return
  const cx = v.px
  const cy = v.py
  v.project(x0, y, z0)
  g.moveTo(ax, ay)
  g.lineTo(bx, by)
  g.lineTo(cx, cy)
  g.lineTo(v.px, v.py)
  g.closePath()
}

/**
 * Lane dashes that stream towards you, the land's surface (planks, cobbles,
 * grain, ice glints, star dots) and the scatter on the ground beside the
 * road. `landAt` names the land under a depth.
 */
export function drawRoadDetail(v: View, landAt: (z: number) => number, paletteAt: (z: number) => Palette, time: number, detail: number): void {
  const g = v.g
  const z0 = v.camZ + 1.4
  const z1 = v.camZ + DETAIL
  // Lane dashes: 1.5 m long every 3 m, on both lane folds.
  g.beginPath()
  for (let z = Math.ceil(z0 / 3) * 3; z < z1; z += 3) {
    groundQuad(v, -1.07, -0.93, z, z + 1.5)
    groundQuad(v, 0.93, 1.07, z, z + 1.5)
  }
  const here = landAt(v.camZ + 8)
  g.fillStyle = LANDS[here]?.road === "glow" ? "rgba(255,226,140,0.75)" : "rgba(255,255,255,0.55)"
  g.fill()

  if (detail < 0.75) return
  // The land's surface, one path each.
  const road = LANDS[here]?.road ?? "grain"
  const p = paletteAt(v.camZ + 8)
  g.beginPath()
  if (road === "planks") {
    for (let z = Math.ceil(z0 / 0.9) * 0.9; z < z1; z += 0.9) groundQuad(v, -TRACK_HALF, TRACK_HALF, z, z + 0.07)
    g.fillStyle = "rgba(90,55,25,0.32)"
  } else if (road === "cobble") {
    for (let z = Math.ceil(z0 / 1.2) * 1.2; z < z1; z += 1.2) {
      groundQuad(v, -TRACK_HALF, TRACK_HALF, z, z + 0.08)
      const row = Math.round(z / 1.2) % 2 === 0 ? 0 : 0.55
      for (let x = -TRACK_HALF + 0.55 + row; x < TRACK_HALF - 0.2; x += 1.1) groundQuad(v, x, x + 0.07, z + 0.08, z + 1.2)
    }
    g.fillStyle = "rgba(110,60,40,0.22)"
  } else if (road === "ice") {
    for (let z = Math.ceil(z0 / 2) * 2; z < z1; z += 2) {
      const h = hash(Math.round(z) * 7 + 3)
      const x = -TRACK_HALF + ((h % 1000) / 1000) * TRACK_HALF * 2
      groundQuad(v, x, x + 0.5, z, z + 0.06)
      groundQuad(v, x + 0.15, x + 0.35, z - 0.3, z + 0.4)
    }
    g.fillStyle = "rgba(255,255,255,0.7)"
  } else if (road === "glow") {
    for (let z = Math.ceil(z0 / 1.5) * 1.5; z < z1; z += 1.5) {
      const h = hash(Math.round(z * 2) * 13 + 1)
      for (let i = 0; i < 2; i++) {
        const x = -TRACK_HALF + (((h >>> (i * 10)) % 1000) / 1000) * TRACK_HALF * 2
        groundQuad(v, x, x + 0.09, z, z + 0.18)
      }
    }
    g.fillStyle = `rgba(255,230,150,${0.45 + 0.2 * Math.sin(time * 3)})`
  } else {
    // Paper grain: a fold across the road every 3 m, short fibres here and there.
    for (let z = Math.ceil(z0 / 3) * 3; z < z1; z += 3) groundQuad(v, -TRACK_HALF, TRACK_HALF, z, z + 0.06)
    for (let z = Math.ceil(z0 / 1.5) * 1.5; z < z1; z += 1.5) {
      const h = hash(Math.round(z * 2) * 31 + 7)
      for (let i = 0; i < 3; i++) {
        const x = -TRACK_HALF + 0.2 + (((h >>> (i * 9)) % 512) / 512) * (TRACK_HALF * 2 - 0.4)
        groundQuad(v, x, x + 0.3, z + i * 0.4, z + i * 0.4 + 0.05)
      }
    }
    g.fillStyle = "rgba(150,110,60,0.22)"
  }
  g.fill()

  // Beside the road: tufts, foam, snow bumps, sparkles. Near only.
  const sz0 = Math.ceil(z0 / 2) * 2
  const sz1 = v.camZ + 44
  g.beginPath()
  for (let z = sz0; z < sz1; z += 2) {
    for (const side of [-1, 1]) {
      const h = hash(Math.round(z) * 2 + (side > 0 ? 1 : 0) + 911)
      if (h % 3 === 0) continue
      const x = side * (TRACK_HALF + 0.9 + ((h >>> 4) % 1000) / 180)
      const zz = z + ((h >>> 14) % 100) / 60
      const land = LANDS[landAt(zz)]
      if (!land || !v.project(x, 0, zz)) continue
      const s = v.ps
      const cx = v.px
      const cy = v.py
      if (land.edge === "pier" || land.edge === "kelp") {
        // Foam on the water, rocking.
        const bob = Math.sin(time * 2.2 + zz) * 0.12 * s
        g.moveTo(cx - 0.6 * s, cy + bob)
        g.lineTo(cx, cy - 0.16 * s + bob)
        g.lineTo(cx + 0.6 * s, cy + bob)
        g.closePath()
      } else if (land.edge === "pole" || land.edge === "puff") {
        g.moveTo(cx - 0.5 * s, cy)
        g.quadraticCurveTo(cx, cy - 0.45 * s, cx + 0.5 * s, cy)
        g.closePath()
      } else if (land.edge === "shard") {
        const r = 0.06 * s * (1 + Math.sin(time * 4 + zz))
        g.rect(cx - r, cy - 0.3 * s - r, r * 2, r * 2)
      } else {
        // A tuft of three blades.
        g.moveTo(cx - 0.22 * s, cy)
        g.lineTo(cx - 0.12 * s, cy - 0.42 * s)
        g.lineTo(cx - 0.02 * s, cy)
        g.moveTo(cx - 0.06 * s, cy)
        g.lineTo(cx + 0.04 * s, cy - 0.55 * s)
        g.lineTo(cx + 0.14 * s, cy)
        g.moveTo(cx + 0.08 * s, cy)
        g.lineTo(cx + 0.22 * s, cy - 0.36 * s)
        g.lineTo(cx + 0.26 * s, cy)
      }
    }
  }
  const scatter = LANDS[here]?.edge
  g.fillStyle =
    scatter === "pier" ? "rgba(255,255,255,0.75)" : scatter === "kelp" ? "rgba(255,255,255,0.28)" : scatter === "puff" ? "rgba(255,255,255,0.8)" : scatter === "lattice" ? mix(p.side[0], "#5a2418", 0.35) : scatter === "pole" ? "rgba(255,255,255,0.95)" : scatter === "shard" ? "#fff3b0" : scatter === "lamp" ? mix(p.side[0], "#3a1f30", 0.35) : mix(p.side[0], "#1f5a24", 0.35)
  g.fill()
}

// ─── Close beside the road ───────────────────────────────────────────────────

/** One thing at the road's edge, at depth z on a side. */
export function drawEdge(v: View, kind: EdgeKind, side: number, z: number, h: number, p: Palette, time: number): void {
  const g = v.g
  const x = side * (TRACK_HALF + 0.75)
  if (kind === "fence") {
    if (!v.project(x, 0, z)) return
    const bx = v.px
    const by = v.py
    const s = v.ps
    v.project(x, 0.95, z)
    const tx = v.px
    const ty = v.py
    g.strokeStyle = "#f4ead8"
    g.lineCap = "round"
    g.lineWidth = Math.max(1, 0.14 * s)
    g.beginPath()
    g.moveTo(bx, by)
    g.lineTo(tx, ty)
    // Two rails back to the next post.
    if (v.project(x, 0.8, z + 4)) {
      g.moveTo(tx, ty + 0.15 * s)
      g.lineTo(v.px, v.py)
      v.project(x, 0.4, z + 4)
      g.moveTo(bx, by - 0.4 * s)
      g.lineTo(v.px, v.py)
    }
    g.stroke()
    if (h % 3 === 0) {
      // A flower at the post's foot.
      g.fillStyle = h % 2 === 0 ? "#ff7aa8" : "#ffd23f"
      g.beginPath()
      g.arc(bx + side * 0.25 * s, by - 0.3 * s, 0.13 * s, 0, Math.PI * 2)
      g.fill()
    }
  } else if (kind === "lamp") {
    if (!v.project(x, 0, z)) return
    const bx = v.px
    const by = v.py
    const s = v.ps
    if (h % 3 === 0) {
      v.project(x, 2.6, z)
      g.strokeStyle = "#4a2f3a"
      g.lineWidth = Math.max(1, 0.1 * s)
      g.beginPath()
      g.moveTo(bx, by)
      g.lineTo(v.px, v.py)
      g.stroke()
      lantern(g, v.px, v.py + 0.28 * s, 0.26 * s, h % 2 === 0 ? "#ff6f61" : "#ffb03b", time + z)
    } else {
      // A paper bush in a pot.
      g.fillStyle = "#c96a3d"
      g.fillRect(bx - 0.22 * s, by - 0.35 * s, 0.44 * s, 0.35 * s)
      g.fillStyle = h % 2 === 0 ? "#5aa86a" : "#7cc47a"
      g.beginPath()
      g.moveTo(bx - 0.4 * s, by - 0.35 * s)
      g.lineTo(bx, by - 1.0 * s)
      g.lineTo(bx + 0.4 * s, by - 0.35 * s)
      g.fill()
    }
  } else if (kind === "pier") {
    if (!v.project(x, -0.3, z)) return
    const bx = v.px
    const by = v.py
    const s = v.ps
    v.project(x, 1.0, z)
    const tx = v.px
    const ty = v.py
    g.strokeStyle = "#7a4f2c"
    g.lineCap = "butt"
    g.lineWidth = Math.max(1, 0.2 * s)
    g.beginPath()
    g.moveTo(bx, by)
    g.lineTo(tx, ty)
    g.stroke()
    if (v.project(x, 0.85, z + 4)) {
      g.strokeStyle = "#e8d6b0"
      g.lineWidth = Math.max(1, 0.05 * s)
      g.beginPath()
      g.moveTo(tx, ty)
      g.quadraticCurveTo((tx + v.px) / 2, (ty + v.py) / 2 + 0.35 * s, v.px, v.py)
      g.stroke()
    }
  } else if (kind === "pole") {
    if (h % 2 !== 0) return
    if (!v.project(x, 0, z)) return
    const bx = v.px
    const by = v.py
    const s = v.ps
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 === 0 ? "#e94e77" : "#ffffff"
      g.fillRect(bx - 0.07 * s, by - (i + 1) * 0.42 * s, 0.14 * s, 0.42 * s + 1)
    }
    g.fillStyle = "#ffffff"
    g.beginPath()
    g.ellipse(bx, by, 0.5 * s, 0.16 * s, 0, 0, Math.PI * 2)
    g.fill()
  } else if (kind === "lattice") {
    // A red lacquer rail, folded.
    if (!v.project(x, 0, z)) return
    const bx = v.px
    const by = v.py
    const s = v.ps
    g.strokeStyle = "#b8324a"
    g.lineCap = "butt"
    g.lineWidth = Math.max(1, 0.15 * s)
    g.beginPath()
    g.moveTo(bx, by)
    g.lineTo(bx, by - 1.05 * s)
    if (v.project(x, 0.95, z + 4)) {
      const ex = v.px
      const ey = v.py
      g.moveTo(bx, by - 0.95 * s)
      g.lineTo(ex, ey)
      v.project(x, 0.2, z + 4)
      g.moveTo(bx, by - 0.95 * s)
      g.lineTo(v.px, v.py)
    }
    g.stroke()
    g.fillStyle = "#ffd86b"
    g.fillRect(bx - 0.13 * s, by - 1.2 * s, 0.26 * s, 0.2 * s)
  } else if (kind === "kelp") {
    if (!v.project(x, 0, z)) return
    const s = v.ps
    const bx = v.px
    const by = v.py
    const sway = Math.sin(time * 1.8 + z) * 0.22 * s
    const tall = (1 + (h % 4) * 0.22) * s
    g.fillStyle = h % 2 === 0 ? "#ff8fa3" : "#3fc18a"
    g.beginPath()
    g.moveTo(bx - 0.18 * s, by)
    g.quadraticCurveTo(bx - 0.3 * s, by - tall * 0.5, bx + sway, by - tall)
    g.quadraticCurveTo(bx + 0.34 * s, by - tall * 0.5, bx + 0.18 * s, by)
    g.closePath()
    g.fill()
  } else if (kind === "puff") {
    // A little cloud with a gold post in it.
    if (!v.project(x, 0, z)) return
    const s = v.ps
    const bx = v.px
    const by = v.py + Math.sin(time * 1.6 + z) * 0.04 * s
    g.fillStyle = "#e8b93c"
    g.fillRect(bx - 0.05 * s, by - 1.1 * s, 0.1 * s, 1.1 * s)
    g.fillStyle = h % 2 === 0 ? "#ffffff" : "#ffe9f3"
    g.beginPath()
    g.arc(bx - 0.28 * s, by - 0.14 * s, 0.24 * s, 0, Math.PI * 2)
    g.arc(bx + 0.28 * s, by - 0.14 * s, 0.22 * s, 0, Math.PI * 2)
    g.arc(bx, by - 0.28 * s, 0.32 * s, 0, Math.PI * 2)
    g.fill()
  } else {
    // A crystal shard that glows.
    if (!v.project(x, 0, z)) return
    const s = v.ps
    const hgt = (0.9 + (h % 5) * 0.25) * s
    const bx = v.px
    const by = v.py
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.5 + z * 0.7)
    g.fillStyle = `rgba(200,180,255,${0.18 + 0.14 * pulse})`
    g.beginPath()
    g.arc(bx, by - hgt * 0.5, hgt * 0.7, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = h % 2 === 0 ? "#c9b6ff" : "#9fe8ff"
    g.beginPath()
    g.moveTo(bx - 0.22 * s, by)
    g.lineTo(bx - 0.05 * s, by - hgt)
    g.lineTo(bx + 0.24 * s, by - hgt * 0.35)
    g.lineTo(bx + 0.16 * s, by)
    g.closePath()
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.6)"
    g.beginPath()
    g.moveTo(bx - 0.05 * s, by - hgt)
    g.lineTo(bx + 0.24 * s, by - hgt * 0.35)
    g.lineTo(bx + 0.02 * s, by - hgt * 0.4)
    g.closePath()
    g.fill()
  }
  void p
}

function lantern(g: Ctx, x: number, y: number, r: number, color: string, t: number): void {
  const flicker = 0.85 + 0.15 * Math.sin(t * 9)
  g.fillStyle = `rgba(255,200,110,${0.28 * flicker})`
  g.beginPath()
  g.arc(x, y, r * 2.1, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, r * 0.85, r, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = `rgba(255,240,190,${0.75 * flicker})`
  g.beginPath()
  g.ellipse(x - r * 0.2, y, r * 0.3, r * 0.65, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = "#3a2433"
  g.fillRect(x - r * 0.5, y - r * 1.1, r, r * 0.22)
  g.fillRect(x - r * 0.5, y + r * 0.9, r, r * 0.22)
}

// ─── Set pieces across the road ──────────────────────────────────────────────

/** Bubbles that climb beside the road, one a place, never over the lanes. */
function drawBubble(v: View, z: number, h: number, time: number): void {
  const side = h % 2 === 0 ? -1 : 1
  const y = ((time * (0.7 + (h % 5) * 0.12) + h * 0.37) % 6) + 0.2
  if (!v.project(side * (TRACK_HALF + 1.4 + (h % 4) * 0.7) + Math.sin(time * 2 + h) * 0.2, y, z)) return
  const g = v.g
  const r = (0.16 + (h % 3) * 0.08) * v.ps
  g.fillStyle = "rgba(230,255,250,0.3)"
  g.strokeStyle = "rgba(255,255,255,0.85)"
  g.lineWidth = Math.max(1, r * 0.14)
  g.beginPath()
  g.arc(v.px, v.py, r, 0, Math.PI * 2)
  g.fill()
  g.stroke()
}

/** A rainbow over the whole road, its feet beside it. */
function drawRainbow(v: View, z: number): void {
  const g = v.g
  // It fades as it nears, so the road ahead is never behind it.
  const depth = z - v.camZ
  if (depth < 20 || !v.project(0, 0, z)) return
  g.globalAlpha = Math.min(g.globalAlpha, 0.85) * Math.min(1, (depth - 20) / 18)
  const s = v.ps
  const cx = v.px
  const cy = v.py
  g.lineWidth = Math.max(1, 0.3 * s)
  for (const [i, color] of ["#ff7a90", "#ffc247", "#7be08a", "#5fb8ff", "#a98bff"].entries()) {
    g.strokeStyle = color
    g.beginPath()
    g.ellipse(cx, cy, (TRACK_HALF + 2.8 - i * 0.29) * s, (7.4 - i * 0.29) * s, 0, Math.PI, 0)
    g.stroke()
  }
}

/** A string across the road between two tall poles, hung with flags or lanterns. */
function drawString(v: View, z: number, lanterns: boolean, time: number): void {
  const g = v.g
  const top = lanterns ? 6.2 : 6.6
  const X = TRACK_HALF + 1.2
  if (!v.project(-X, 0, z)) return
  const l0x = v.px
  const l0y = v.py
  const s = v.ps
  v.project(-X, top, z)
  const l1x = v.px
  const l1y = v.py
  v.project(X, 0, z)
  const r0x = v.px
  const r0y = v.py
  v.project(X, top, z)
  const r1x = v.px
  const r1y = v.py
  // Close to the camera it would cross the runner and what is ahead: it fades out of the way.
  const depth = z - v.camZ
  if (depth < 13) return
  g.globalAlpha = Math.min(g.globalAlpha, (depth - 13) / 7)
  g.strokeStyle = lanterns ? "#4a2f3a" : "#f4ead8"
  g.lineWidth = Math.max(1, 0.16 * s)
  g.beginPath()
  g.moveTo(l0x, l0y)
  g.lineTo(l1x, l1y)
  g.moveTo(r0x, r0y)
  g.lineTo(r1x, r1y)
  g.stroke()
  const sag = 1.1 * s
  const midX = (l1x + r1x) / 2
  const midY = (l1y + r1y) / 2 + sag * 2
  g.strokeStyle = lanterns ? "rgba(60,30,40,0.8)" : "rgba(80,60,40,0.7)"
  g.lineWidth = Math.max(1, 0.04 * s)
  g.beginPath()
  g.moveTo(l1x, l1y)
  g.quadraticCurveTo(midX, midY, r1x, r1y)
  g.stroke()
  const n = lanterns ? 7 : 11
  const colors = lanterns ? ["#ff6f61", "#ffb03b", "#ff8fa3"] : ["#ff6b6b", "#ffd23f", "#4fb3ff", "#7be08a"]
  for (let i = 1; i < n; i++) {
    const t = i / n
    const x = (1 - t) * (1 - t) * l1x + 2 * (1 - t) * t * midX + t * t * r1x
    const y = (1 - t) * (1 - t) * l1y + 2 * (1 - t) * t * midY + t * t * r1y
    if (lanterns) lantern(g, x, y + 0.32 * s, 0.24 * s, colors[i % colors.length] as string, time + i)
    else {
      const sway = Math.sin(time * 4 + i + z) * 0.06 * s
      g.fillStyle = colors[i % colors.length] as string
      g.beginPath()
      g.moveTo(x - 0.22 * s, y)
      g.lineTo(x + 0.22 * s, y)
      g.lineTo(x + sway, y + 0.45 * s)
      g.closePath()
      g.fill()
    }
  }
}

/** An arch over the whole road: ice in the peaks, dots of starlight at night. */
function drawArch(v: View, z: number, stars: boolean, time: number): void {
  const g = v.g
  const X = TRACK_HALF + 0.9
  const H = 6.3
  const pts: [number, number][] = []
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI
    const x = -Math.cos(a) * X
    const y = i === 0 || i === 12 ? 0 : 3.4 + Math.sin(a) * (H - 3.4)
    if (!v.project(x, y, z)) return
    pts.push([v.px, v.py])
  }
  // The legs go straight down from the springing.
  const s = v.ps
  if (stars) {
    g.fillStyle = "#fff3b0"
    for (const [i, [x, y]] of pts.entries()) {
      const r = (0.09 + 0.05 * Math.sin(time * 5 + i)) * s
      g.beginPath()
      g.arc(x, y, r * 1.8, 0, Math.PI * 2)
      g.fillStyle = "rgba(255,240,170,0.25)"
      g.fill()
      g.fillStyle = "#fff3b0"
      g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    return
  }
  g.lineJoin = "round"
  g.lineCap = "round"
  for (const [w, color] of [
    [0.55, "#9fc3ec"],
    [0.22, "#eaf5ff"],
  ] as const) {
    g.strokeStyle = color
    g.lineWidth = Math.max(1, w * s)
    g.beginPath()
    v.project(-X, 0, z)
    g.moveTo(v.px, v.py)
    for (const [x, y] of pts) g.lineTo(x, y)
    g.stroke()
  }
}

/** A paper fish leaping out of the sea beside the road and back in. */
function drawFish(v: View, z: number, h: number, time: number): void {
  const period = 2.6
  const t = (time + (h % 100) / 37) % period
  if (t > 1.1) return
  const side = h % 2 === 0 ? -1 : 1
  const f = t / 1.1
  const x = side * (TRACK_HALF + 3 + (h % 4))
  const y = Math.sin(f * Math.PI) * 2.2 - 0.2
  if (!v.project(x + side * (f - 0.5) * 2.4, y, z)) return
  const g = v.g
  const s = v.ps
  g.save()
  g.translate(v.px, v.py)
  g.rotate(side * (0.5 - f) * -1.6)
  g.scale(side, 1)
  g.fillStyle = h % 3 === 0 ? "#ff7a59" : "#ffd23f"
  g.beginPath()
  g.moveTo(0.45 * s, 0)
  g.lineTo(0, -0.18 * s)
  g.lineTo(-0.35 * s, 0)
  g.lineTo(0, 0.18 * s)
  g.closePath()
  g.fill()
  g.beginPath()
  g.moveTo(-0.3 * s, 0)
  g.lineTo(-0.6 * s, -0.2 * s)
  g.lineTo(-0.6 * s, 0.2 * s)
  g.closePath()
  g.fill()
  g.restore()
  if (f > 0.85 || f < 0.15) {
    // A splash where it leaves or meets the water.
    v.project(x + side * (f < 0.5 ? -1.2 : 1.2), 0, z)
    g.fillStyle = "rgba(255,255,255,0.8)"
    g.beginPath()
    g.ellipse(v.px, v.py, 0.4 * s, 0.1 * s, 0, 0, Math.PI * 2)
    g.fill()
  }
}

export function drawSet(v: View, kind: SetKind, z: number, h: number, time: number): void {
  if (kind === "bunting") drawString(v, z, false, time)
  else if (kind === "lanterns") drawString(v, z, true, time)
  else if (kind === "fish") drawFish(v, z, h, time)
  else if (kind === "bubbles") drawBubble(v, z, h, time)
  else if (kind === "rainbow") drawRainbow(v, z)
  else if (kind === "ice-arches") drawArch(v, z, false, time)
  else drawArch(v, z, true, time)
}

/** Bridge rails over a stream, on both sides. */
export function drawRails(v: View, z0: number, z1: number): void {
  const g = v.g
  for (const side of [-1, 1]) {
    const x = side * (TRACK_HALF + 0.1)
    const zf = Math.max(z0, v.camZ + 1)
    if (zf >= z1 || !v.project(x, 0.7, zf)) continue
    const ax = v.px
    const ay = v.py
    const s = v.ps
    v.project(x, 0.7, z1)
    g.strokeStyle = "#b07a52"
    g.lineWidth = Math.max(1, 0.14 * s)
    g.lineCap = "round"
    g.beginPath()
    g.moveTo(ax, ay)
    g.lineTo(v.px, v.py)
    for (let z = Math.ceil(zf / 1.5) * 1.5; z <= z1; z += 1.5) {
      if (!v.project(x, 0, z)) continue
      const bx = v.px
      const by = v.py
      v.project(x, 0.7, z)
      g.moveTo(bx, by)
      g.lineTo(v.px, v.py)
    }
    g.stroke()
  }
}

// ─── The air: petals, fireflies, spray, snow, shooting stars ─────────────────

const AIR = 46

/** Bits in the air, in screen space; they stream outward from the horizon as the run speeds up. */
export class Air {
  private readonly x = new Float32Array(AIR)
  private readonly y = new Float32Array(AIR)
  private readonly d = new Float32Array(AIR)
  private readonly r = new Float32Array(AIR)
  private shoot = { t: -1, x: 0, y: 0, dx: 0, dy: 0 }
  private nextShoot = 2

  constructor() {
    for (let i = 0; i < AIR; i++) this.seed(i, true)
  }

  private seed(i: number, anywhere: boolean): void {
    this.x[i] = Math.random()
    this.y[i] = anywhere ? Math.random() : -0.05
    this.d[i] = 0.3 + Math.random() * 0.7
    this.r[i] = Math.random() * Math.PI * 2
  }

  draw(v: View, land: number, speed: number, dt: number, time: number, calm: boolean, detail: number): void {
    const g = v.g
    const W = v.W
    const H = v.H
    const n = calm || detail < 1 ? AIR / 2 : AIR
    const kind = LANDS[land]?.edge
    const fall = kind === "pole" ? 0.11 : kind === "lamp" ? -0.035 : kind === "shard" ? 0.004 : 0.05
    const drift = kind === "fence" ? 0.05 : kind === "pier" ? 0.03 : 0.012
    const rush = calm ? 0 : speed * 0.0035
    const unit = Math.min(W, H) / 100
    g.beginPath()
    for (let i = 0; i < n; i++) {
      const d = this.d[i] as number
      let x = this.x[i] as number
      let y = this.y[i] as number
      // Away from the vanishing point, faster for the near ones.
      const ox = x - 0.5
      const oy = y - v.hy / H
      x += (drift * d + ox * rush * d * 2) * dt
      y += (fall * d + Math.max(0, oy) * rush * d * 2) * dt
      this.r[i] = (this.r[i] as number) + dt * (1 + d) * 2
      if (y > 1.05 || x < -0.05 || x > 1.05 || y < -0.08) {
        this.seed(i, false)
        x = this.x[i] as number
        y = kind === "lamp" ? 1.02 : (this.y[i] as number)
        if (kind !== "lamp" && rush > 0.02) {
          // At speed, new ones come from near the horizon.
          x = 0.3 + Math.random() * 0.4
          y = v.hy / H + (Math.random() - 0.3) * 0.15
        }
      }
      this.x[i] = x
      this.y[i] = y
      const px = x * W
      const py = y * H
      const size = unit * (0.35 + d * 0.9)
      const a = this.r[i] as number
      if (kind === "fence") {
        const c = Math.cos(a) * size
        const s = Math.sin(a) * size * 0.6
        g.moveTo(px + c, py + s)
        g.lineTo(px - s, py + c * 0.5)
        g.lineTo(px - c, py - s)
        g.closePath()
      } else if (kind === "shard") {
        const tw = 0.5 + 0.5 * Math.sin(time * 3 + i * 1.7)
        g.rect(px, py, size * 0.5 * tw + 0.5, size * 0.5 * tw + 0.5)
      } else {
        g.moveTo(px + size * 0.5, py)
        g.arc(px, py, size * 0.5, 0, Math.PI * 2)
      }
    }
    g.fillStyle =
      kind === "fence" ? "rgba(255,170,205,0.85)" : kind === "lamp" ? `rgba(255,214,120,${0.7 + 0.2 * Math.sin(time * 6)})` : kind === "pier" ? "rgba(255,255,255,0.55)" : kind === "pole" ? "rgba(255,255,255,0.92)" : "rgba(255,245,200,0.9)"
    g.fill()

    // Shooting stars at night.
    if (kind === "shard" && !calm) {
      this.nextShoot -= dt
      if (this.nextShoot <= 0) {
        this.nextShoot = 1.6 + Math.random() * 2.4
        this.shoot = { t: 0, x: 0.1 + Math.random() * 0.8, y: 0.05 + Math.random() * 0.15, dx: Math.random() < 0.5 ? -1 : 1, dy: 0.45 }
      }
      const s = this.shoot
      if (s.t >= 0 && s.t < 0.7) {
        s.t += dt
        const k = s.t / 0.7
        const len = Math.min(W, H) * 0.22
        const hx = (s.x + s.dx * k * 0.35) * W
        const hy = (s.y + s.dy * k * 0.35) * v.hy
        const grad = g.createLinearGradient(hx, hy, hx - s.dx * len, hy - s.dy * len * 0.6)
        grad.addColorStop(0, `rgba(255,250,220,${1 - k})`)
        grad.addColorStop(1, "rgba(255,250,220,0)")
        g.strokeStyle = grad
        g.lineWidth = Math.max(1, unit * 0.5)
        g.lineCap = "round"
        g.beginPath()
        g.moveTo(hx, hy)
        g.lineTo(hx - s.dx * len, hy - s.dy * len * 0.6)
        g.stroke()
      }
    }
  }
}
