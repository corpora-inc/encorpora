// The orchards: five places, each by day and by night. Painted once to a
// canvas of its own; what moves (petals, fireflies, snow) is drawn over it.

import { Rng } from "../core/rng.ts"

type Ctx = CanvasRenderingContext2D

export type Drift = "petals" | "leaves" | "snow" | "fireflies" | "seeds"

type Palette = {
  readonly sky: readonly [string, string, string]
  /** The sun or the moon. */
  readonly orb: string
  readonly halo: string
  readonly hills: readonly [string, string, string]
  readonly ground: readonly [string, string]
  readonly trunk: string
  readonly crown: readonly [string, string, string]
  readonly fruit: string
  readonly cloud: string
}

export type OrchardLook = { readonly id: string; readonly light: Palette; readonly dark: Palette; readonly drift: { readonly light: Drift; readonly dark: Drift }; readonly tint: string }

export const ORCHARDS: readonly OrchardLook[] = [
  {
    id: "morning",
    tint: "#ffffff",
    drift: { light: "seeds", dark: "fireflies" },
    light: { sky: ["#8fd0ee", "#c9ecf2", "#fff2cf"], orb: "#fff6cf", halo: "rgba(255, 240, 180, 0.75)", hills: ["#a9d6b4", "#86c290", "#66ab6c"], ground: ["#8bc56a", "#4f8f45"], trunk: "#8a5a35", crown: ["#8fcf68", "#5fae4c", "#3d8a3c"], fruit: "#8a4bc0", cloud: "rgba(255, 255, 255, 0.85)" },
    dark: { sky: ["#141a45", "#2b2f6b", "#5a4a80"], orb: "#f7f0d6", halo: "rgba(230, 225, 255, 0.35)", hills: ["#2d3a66", "#243356", "#1c2b47"], ground: ["#27493f", "#122a2a"], trunk: "#3a2a34", crown: ["#356a57", "#245046", "#173a38"], fruit: "#b99cf0", cloud: "rgba(150, 150, 210, 0.22)" },
  },
  {
    id: "blossom",
    tint: "#fff0f6",
    drift: { light: "petals", dark: "petals" },
    light: { sky: ["#a9d3f5", "#e4e3f8", "#ffe4ea"], orb: "#fffbe6", halo: "rgba(255, 235, 230, 0.8)", hills: ["#c6dcc2", "#a8cca2", "#8abd87"], ground: ["#a2cf80", "#679e58"], trunk: "#7a5145", crown: ["#ffe3ee", "#ffb9d2", "#f08fb4"], fruit: "#ffffff", cloud: "rgba(255, 255, 255, 0.85)" },
    dark: { sky: ["#1b1646", "#3d2a6a", "#7a4a80"], orb: "#fff2f2", halo: "rgba(255, 205, 230, 0.35)", hills: ["#3d3568", "#2f2c58", "#232548"], ground: ["#2f4a4c", "#172a34"], trunk: "#3a2634", crown: ["#c98ab4", "#9a5f93", "#6b4274"], fruit: "#ffe3f2", cloud: "rgba(210, 160, 215, 0.2)" },
  },
  {
    id: "harvest",
    tint: "#fff3df",
    drift: { light: "leaves", dark: "leaves" },
    light: { sky: ["#f3b76b", "#ffd99a", "#fff0cc"], orb: "#fff4c4", halo: "rgba(255, 220, 140, 0.8)", hills: ["#e0b070", "#c98f4e", "#a87038"], ground: ["#c9a24c", "#8a6a2c"], trunk: "#6e4326", crown: ["#ffb347", "#ea7f2c", "#bd5220"], fruit: "#c7263f", cloud: "rgba(255, 246, 225, 0.8)" },
    dark: { sky: ["#241338", "#54274d", "#a5523f"], orb: "#ffdf9e", halo: "rgba(255, 190, 110, 0.4)", hills: ["#4e2b4a", "#3c223e", "#2c1a32"], ground: ["#4a3a28", "#241c1c"], trunk: "#33202a", crown: ["#b9602f", "#8a4029", "#5c2b27"], fruit: "#ffcf6b", cloud: "rgba(230, 150, 130, 0.2)" },
  },
  {
    id: "firefly",
    tint: "#eaf4ff",
    drift: { light: "seeds", dark: "fireflies" },
    light: { sky: ["#7fb6d9", "#b8dcd8", "#f6eebb"], orb: "#fff9d8", halo: "rgba(240, 245, 190, 0.8)", hills: ["#93c4b4", "#6fae9a", "#4d9480"], ground: ["#6fb387", "#357a5f"], trunk: "#5f5140", crown: ["#7cc79a", "#469f7b", "#2a7a60"], fruit: "#ffe071", cloud: "rgba(255, 255, 255, 0.8)" },
    dark: { sky: ["#071c33", "#0e3a4e", "#1f6a63"], orb: "#eafff2", halo: "rgba(160, 255, 220, 0.35)", hills: ["#12414c", "#0e3340", "#0a2734"], ground: ["#154a41", "#08242a"], trunk: "#1f2a2e", crown: ["#1f6e5a", "#145044", "#0d3834"], fruit: "#f6ff9a", cloud: "rgba(130, 220, 210, 0.16)" },
  },
  {
    id: "frost",
    tint: "#eef6ff",
    drift: { light: "snow", dark: "snow" },
    light: { sky: ["#a7c4e4", "#d5e4f3", "#fbeef0"], orb: "#fffdf4", halo: "rgba(255, 246, 235, 0.85)", hills: ["#dbe7f2", "#c3d6e6", "#a9c2d6"], ground: ["#f4f9fd", "#bccfe0"], trunk: "#6d5a58", crown: ["#ffffff", "#dceaf5", "#a9c6dc"], fruit: "#d8435a", cloud: "rgba(255, 255, 255, 0.85)" },
    dark: { sky: ["#0f1838", "#25356a", "#52639a"], orb: "#f4f8ff", halo: "rgba(200, 220, 255, 0.4)", hills: ["#3a4c7c", "#2f3f6b", "#253358"], ground: ["#7f94bd", "#3b4b78"], trunk: "#2c2a40", crown: ["#c9d8f0", "#8fa6cf", "#5a71a0"], fruit: "#ff8296", cloud: "rgba(190, 205, 240, 0.2)" },
  },
]

export const orchardLook = (id: string): OrchardLook => ORCHARDS.find((o) => o.id === id) ?? (ORCHARDS[0] as OrchardLook)

function tree(g: Ctx, x: number, base: number, s: number, p: Palette, rng: Rng): void {
  g.save()
  g.translate(x, base)
  g.fillStyle = "rgba(20, 30, 20, 0.18)"
  g.beginPath()
  g.ellipse(s * 0.1, 0, s * 0.55, s * 0.09, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = p.trunk
  g.beginPath()
  g.moveTo(-s * 0.09, 0)
  g.quadraticCurveTo(-s * 0.04, -s * 0.3, -s * 0.16, -s * 0.62)
  g.lineTo(-s * 0.06, -s * 0.6)
  g.lineTo(0, -s * 0.44)
  g.lineTo(s * 0.12, -s * 0.66)
  g.lineTo(s * 0.18, -s * 0.6)
  g.quadraticCurveTo(s * 0.05, -s * 0.3, s * 0.1, 0)
  g.fill()
  const puffs: [number, number, number][] = [[0, -0.98, 0.4], [-0.34, -0.8, 0.3], [0.34, -0.8, 0.31], [-0.16, -1.18, 0.28], [0.2, -1.16, 0.27]]
  for (const [i, tone] of [p.crown[2], p.crown[1], p.crown[0]].entries()) {
    g.fillStyle = tone
    const lift = i * 0.055
    const shrink = 1 - i * 0.17
    for (const [px, py, pr] of puffs) {
      g.beginPath()
      g.arc((px - lift * 0.7) * s, (py - lift) * s, pr * s * shrink, 0, Math.PI * 2)
      g.fill()
    }
  }
  g.fillStyle = p.fruit
  for (let k = 0; k < 7; k++) {
    g.beginPath()
    g.arc((rng.next() - 0.5) * 0.9 * s, (-0.72 - rng.next() * 0.5) * s, s * 0.036, 0, Math.PI * 2)
    g.fill()
  }
  g.restore()
}

/** The whole place, for a frame of w × h, with the ground beginning about `horizon`. */
export function paintOrchard(g: Ctx, look: OrchardLook, dark: boolean, w: number, h: number, horizon: number, orbX: number): void {
  const p = dark ? look.dark : look.light
  const rng = new Rng(41)
  const u = Math.min(w, h)
  const sky = g.createLinearGradient(0, 0, 0, horizon)
  sky.addColorStop(0, p.sky[0])
  sky.addColorStop(0.6, p.sky[1])
  sky.addColorStop(1, p.sky[2])
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  if (dark) {
    for (let k = 0; k < 70; k++) {
      g.fillStyle = `rgba(255, 250, 230, ${0.25 + rng.next() * 0.6})`
      g.beginPath()
      g.arc(rng.next() * w, rng.next() ** 1.4 * horizon * 0.8, 0.5 + rng.next() * 1.1, 0, Math.PI * 2)
      g.fill()
    }
  }
  const ox = orbX
  const oy = horizon * 0.24
  const r = u * 0.075
  const halo = g.createRadialGradient(ox, oy, r * 0.5, ox, oy, r * 5)
  halo.addColorStop(0, p.halo)
  halo.addColorStop(1, "rgba(255, 255, 255, 0)")
  g.fillStyle = halo
  g.fillRect(ox - r * 5, oy - r * 5, r * 10, r * 10)
  g.fillStyle = p.orb
  g.beginPath()
  g.arc(ox, oy, r, 0, Math.PI * 2)
  g.fill()
  if (dark) {
    g.fillStyle = "rgba(180, 175, 160, 0.25)"
    for (const [cx, cy, cr] of [[-0.3, -0.2, 0.2], [0.25, 0.3, 0.26], [0.3, -0.4, 0.12]] as const) {
      g.beginPath()
      g.arc(ox + cx * r, oy + cy * r, cr * r, 0, Math.PI * 2)
      g.fill()
    }
  }
  g.fillStyle = p.cloud
  for (const [cx, cy, s] of [[0.16, 0.18, 0.11], [0.62, 0.1, 0.08], [0.9, 0.34, 0.1], [0.36, 0.42, 0.07]] as const) {
    const x = cx * w
    const y = cy * horizon
    const q = s * u
    g.beginPath()
    for (const [dx, dy, dr] of [[-0.9, 0.1, 0.4], [-0.3, -0.18, 0.62], [0.4, -0.08, 0.52], [1, 0.14, 0.34]] as const) {
      g.moveTo(x + dx * q + dr * q, y + dy * q)
      g.arc(x + dx * q, y + dy * q, dr * q, 0, Math.PI * 2)
    }
    g.fill()
  }
  // Hills, the far ones paler, with rows of small trees along the nearest.
  for (let k = 0; k < 3; k++) {
    const top = horizon - u * (0.17 - k * 0.055)
    g.fillStyle = p.hills[k as 0 | 1 | 2]
    g.beginPath()
    g.moveTo(0, h)
    g.lineTo(0, top)
    const waves = 2 + k
    for (let i = 0; i <= 24; i++) {
      const x = (i / 24) * w
      g.lineTo(x, top + Math.sin((i / 24) * Math.PI * waves + k * 2.1) * u * 0.035)
    }
    g.lineTo(w, h)
    g.fill()
  }
  const ground = g.createLinearGradient(0, horizon, 0, h)
  ground.addColorStop(0, p.ground[0])
  ground.addColorStop(1, p.ground[1])
  g.fillStyle = ground
  g.beginPath()
  g.moveTo(0, h)
  g.lineTo(0, horizon + u * 0.02)
  g.quadraticCurveTo(w * 0.5, horizon - u * 0.045, w, horizon + u * 0.02)
  g.lineTo(w, h)
  g.fill()
  // The rows of the orchard, coming nearer.
  const gap = Math.max(46, u * 0.13)
  for (let x = gap * 0.3; x < w + gap; x += gap) tree(g, x + rng.next() * gap * 0.25, horizon + u * 0.015, gap * 0.62, p, rng)
  const near = Math.max(80, u * 0.3)
  for (const x of [-near * 0.02, w + near * 0.02]) tree(g, x, horizon + u * 0.17, near, p, rng)
  if (w > h * 1.2) for (const x of [near * 0.95, w - near * 0.95]) tree(g, x, horizon + u * 0.09, near * 0.74, p, rng)
  // Grass, and small flowers in it.
  for (let k = 0; k < Math.min(260, (w * (h - horizon)) / 900); k++) {
    const x = rng.next() * w
    const y = horizon + u * 0.06 + rng.next() * (h - horizon)
    const s = u * 0.012 * (0.6 + ((y - horizon) / Math.max(1, h - horizon)) * 1.4)
    g.strokeStyle = rng.next() < 0.5 ? "rgba(255, 255, 255, 0.13)" : "rgba(0, 30, 10, 0.13)"
    g.lineWidth = Math.max(1, s * 0.3)
    g.beginPath()
    g.moveTo(x - s, y - s)
    g.quadraticCurveTo(x, y - s * 0.3, x, y)
    g.quadraticCurveTo(x, y - s * 0.6, x + s, y - s * 1.2)
    g.stroke()
    if (k % 9 === 0) {
      g.fillStyle = k % 2 ? "rgba(255, 246, 215, 0.75)" : "rgba(255, 190, 210, 0.7)"
      g.beginPath()
      g.arc(x, y - s * 1.2, s * 0.45, 0, Math.PI * 2)
      g.fill()
    }
  }
}
