// A family's house in the village, in the -1..1 box, its doorstep at y 0.9.
// It grows as the family is helped: a door in a mound, a chimney, a garden,
// an upstairs, bunting, lanterns, a tower, a golden weathercock.

import { type Folk, FOLK } from "../core/pictures.ts"
import { drawFolk } from "./folk.ts"
import { blob, box, dark, type G, heart, light, LINE, oval, poly, seg, shape, stroke, within } from "./pen.ts"

const ROOFS = ["#d8495a", "#5a86c9", "#f0ad35", "#4fae9f", "#a873c0"] as const
const WALLS = ["#fff1d6", "#f6dfc0", "#eef0dc", "#ffe6dc"] as const

function windowAt(g: G, x: number, y: number, r: number): void {
  oval(g, x, y, r, r, "#ffe08a", 0.045)
  seg(g, x - r, y, x + r, y, 0.035)
  seg(g, x, y - r, x, y + r, 0.035)
}

export function drawHouse(g: G, family: number, tier: number): void {
  const roof = ROOFS[family % ROOFS.length] as string
  const wall = WALLS[family % WALLS.length] as string
  const L = 0.045
  if (tier === 0) {
    // An empty plot, and who it waits for.
    oval(g, 0, 0.86, 0.62, 0.1, "rgba(60,30,40,0.18)", 0)
    seg(g, 0, 0.88, 0, 0.1, 0.11, "#8a5a34")
    box(g, -0.52, -0.5, 1.04, 0.78, 0.12, "#e9c795", L)
    g.save()
    within(g, (p) => p.roundRect(-0.49, -0.47, 0.98, 0.72, 0.1), () => {
      g.translate(0, -0.06)
      g.scale(0.36, 0.36)
      silhouette(g, FOLK[family] as Folk)
    })
    g.restore()
    return
  }
  // The tower stands behind.
  if (tier >= 7) {
    box(g, 0.3, -0.72, 0.5, 1.5, 0.06, dark(wall, 0.06), L)
    poly(g, [[0.2, -0.68], [0.55, -1.22], [0.9, -0.68]], dark(roof, 0.12), L)
    windowAt(g, 0.55, -0.42, 0.11)
    seg(g, 0.55, -1.22, 0.55, -1.42, 0.035)
    poly(g, [[0.55, -1.42], [0.8, -1.35], [0.55, -1.27]], "#fff6e0", 0.03)
  }
  if (tier >= 2) {
    box(g, -0.56, tier >= 4 ? -0.88 : -0.42, 0.2, 0.5, 0.03, "#c07a5a", L)
    const top = tier >= 4 ? -0.98 : -0.52
    for (const [dx, dy, r] of [[0, 0, 0.07], [-0.07, -0.13, 0.095], [0.02, -0.28, 0.12]] as const) oval(g, -0.46 + dx, top + dy, r, r * 0.85, "rgba(255,255,255,0.8)", 0)
  }
  if (tier >= 4) {
    box(g, -0.42, -0.52, 0.84, 0.7, 0.06, wall, L)
    poly(g, [[-0.6, -0.44], [0, -1], [0.6, -0.44]], roof, L)
    windowAt(g, 0, -0.26, 0.15)
  }
  // Downstairs: a burrow with a grass roof if small, a tiled one once it has an upstairs.
  if (tier < 4)
    shape(g, light("#7db657", 0.05), (p) => {
      p.moveTo(-0.92, 0.88)
      p.bezierCurveTo(-0.9, -0.56, 0.9, -0.56, 0.92, 0.88)
      p.closePath()
    }, L)
  else {
    box(g, -0.76, 0.08, 1.52, 0.8, 0.06, wall, L)
    poly(g, [[-0.92, 0.16], [-0.7, -0.14], [0.7, -0.14], [0.92, 0.16]], roof, L)
    for (const x of [-0.5, -0.17, 0.17, 0.5]) stroke(g, (p) => p.arc(x, 0, 0.13, 0.2, Math.PI - 0.2), 0.03, dark(roof, 0.3))
  }
  // The doorway, and who lives there.
  const door = (p: G) => {
    p.moveTo(-0.34, 0.88)
    p.lineTo(-0.34, 0.42)
    p.ellipse(0, 0.42, 0.34, 0.36, 0, Math.PI, 0)
    p.lineTo(0.34, 0.88)
    p.closePath()
  }
  shape(g, "#fbe0a4", door, 0.07)
  within(g, door, () => {
    g.save()
    g.translate(0, 0.6)
    g.scale(0.34, 0.34)
    drawFolk(g, FOLK[family] as Folk, "happy")
    g.restore()
  })
  shape(g, null, door, L)
  if (tier < 4) for (const x of [-0.56, 0.56]) windowAt(g, x, 0.5, 0.1)
  else for (const x of [-0.56, 0.56]) windowAt(g, x, 0.5, 0.115)
  if (tier >= 3) {
    for (const s of [-1, 1]) {
      for (const k of [0.5, 0.68, 0.86]) box(g, s * k - 0.035, 0.68, 0.07, 0.24, 0.02, "#fff6e6", 0.03)
      seg(g, s * 0.46, 0.78, s * 0.92, 0.78, 0.045, "#fff6e6")
      for (const [k, c] of [[0.58, "#ff8fae"], [0.78, "#ffd042"]] as const) {
        oval(g, s * k, 0.64, 0.065, 0.065, c, 0.025)
        oval(g, s * k, 0.64, 0.022, 0.022, "#fff6e0", 0)
      }
    }
  }
  if (tier >= 5) {
    const y0 = tier >= 4 ? 0.14 : 0
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7
      const x = -0.74 + t * 1.48
      const y = y0 + 0.3 * t * (1 - t)
      poly(g, [[x - 0.07, y], [x + 0.07, y], [x, y + 0.13]], (["#d8495a", "#ffd042", "#4fae9f"] as const)[i % 3] as string, 0.022)
    }
  }
  if (tier >= 6)
    for (const s of [-1, 1]) {
      seg(g, s * 0.94, 0.9, s * 0.94, 0.3, 0.05, "#6b4a2a")
      oval(g, s * 0.94, 0.24, 0.19, 0.19, "rgba(255,214,120,0.45)", 0)
      oval(g, s * 0.94, 0.24, 0.09, 0.11, "#ffd86a", 0.035)
    }
  if (tier >= 8) {
    const x = 0
    seg(g, x, -1, x, -1.32, 0.045, "#b8862a")
    seg(g, x - 0.15, -1.13, x + 0.15, -1.13, 0.035, "#b8862a")
    blob(g, [[x - 0.2, -1.3], [x - 0.02, -1.34], [x + 0.08, -1.56], [x + 0.22, -1.46], [x + 0.12, -1.24], [x - 0.08, -1.2]], "#ffcf3f", 0.035)
    heart(g, x + 0.12, -1.6, 0.05, "#d8495a")
  }
  if (tier >= 1) oval(g, 0, 0.92, 0.36, 0.045, "#d9c3a0", LINE * 0.5)
}

const shades = new Map<string, HTMLCanvasElement>()
/** Someone's outline, all one brown. */
export function silhouette(g: G, who: Folk, color = "rgba(96,58,44,0.62)"): void {
  const key = `${who} ${color}`
  let c = shades.get(key)
  if (!c) {
    c = document.createElement("canvas")
    c.width = 200
    c.height = 200
    const q = c.getContext("2d")
    if (q) {
      q.save()
      q.translate(100, 100)
      q.scale(80, 80)
      drawFolk(q, who)
      q.restore()
      q.globalCompositeOperation = "source-in"
      q.fillStyle = color
      q.fillRect(0, 0, 200, 200)
    }
    shades.set(key, c)
  }
  g.drawImage(c, -1.25, -1.25, 2.5, 2.5)
}
