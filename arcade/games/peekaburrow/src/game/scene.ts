// The hill and its doors: palettes by season and by day or evening, the
// terraces, what grows on them, eight kinds of door, and the room behind.
// Everything still is painted once into a canvas; doors are kept as sprites.

import type { Look } from "../core/hills.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { blob, box, type G, heart, leaf, light, dark, mix, oval, poly, seg, shape, shine, star, stroke, within } from "../art/pen.ts"
import { cellCenter, type Layout } from "./layout.ts"
import { doorway, laidOver, ledge, type Palette, worldPalette } from "./worlds.ts"

export type Scheme = "light" | "dark"
export type { Palette } from "./worlds.ts"

const DAY: Record<string, Palette> = {
  green: { sky: ["#8fd3ea", "#fdf0cf"], orb: "#fff3b8", far: ["#b9dcae", "#9ccb95"], grass: ["#a4cf6a", "#5f9e4b"], lip: "#c8e58a", earth: "#8b5e42", tree: "#5a9a4c", blooms: ["#ffffff", "#ffd84a", "#f28aa5"] },
  autumn: { sky: ["#f6c98f", "#fff0d2"], orb: "#fff0b0", far: ["#e6bd86", "#d79f6a"], grass: ["#e2b04f", "#b06a35"], lip: "#f6d47c", earth: "#7c4a35", tree: "#d8622f", blooms: ["#fff3dc", "#e2453a", "#f6a02e"] },
  blossom: { sky: ["#f9c6d6", "#fff3ea"], orb: "#fff7d8", far: ["#d9cfe6", "#bcd6b8"], grass: ["#a9d487", "#5f9f6b"], lip: "#d8efae", earth: "#90604f", tree: "#f49ab8", blooms: ["#ffffff", "#ffc2d4", "#ffe27a"], extra: "petals" },
  snow: { sky: ["#a9cbe8", "#f3f7fb"], orb: "#fffbe0", far: ["#d5e4f0", "#c0d6e6"], grass: ["#f4f9fd", "#b9d2e4"], lip: "#ffffff", earth: "#6f5a5c", tree: "#5f8f86", blooms: ["#d9434e", "#ffffff", "#7fb0d8"], extra: "snow" },
  lavender: { sky: ["#bcb6ec", "#ffe9e2"], orb: "#fff4c4", far: ["#cfc0e6", "#b2a4d6"], grass: ["#b2a0dc", "#6f6bad"], lip: "#d6c6f4", earth: "#6e4c62", tree: "#5f8f6a", blooms: ["#7d4fc0", "#ffffff", "#ffd84a"] },
  aurora: { sky: ["#77c8c4", "#eafbe4"], orb: "#ffffff", far: ["#a9d9cf", "#8cc7c0"], grass: ["#8fd0a6", "#3f8f86"], lip: "#c4f0c8", earth: "#5f5560", tree: "#3f8878", blooms: ["#ffffff", "#b0f0ff", "#ffb3e2"], extra: "aurora" },
  dawn: { sky: ["#f2a097", "#ffe7b8"], orb: "#fff6d0", far: ["#e9b29f", "#c99aa0"], grass: ["#c6b25c", "#6c8a55"], lip: "#f2dc88", earth: "#7f4f48", tree: "#8a8a4a", blooms: ["#fff6e4", "#ff8f7a", "#ffd04a"] },
}
const NIGHT: Record<string, Palette> = {
  green: { sky: ["#1d2450", "#5a4a80"], orb: "#fff3c9", far: ["#39406e", "#2f4a66"], grass: ["#3f7a63", "#1f4348"], lip: "#64a37a", earth: "#3a2a3e", tree: "#28584f", blooms: ["#cfe0ff", "#ffe08a", "#d99ad0"] },
  autumn: { sky: ["#2c1f45", "#8a4a56"], orb: "#ffe2a8", far: ["#59385a", "#4c3350"], grass: ["#94603f", "#4d2f3f"], lip: "#c98a4e", earth: "#34202e", tree: "#93402f", blooms: ["#ffe9c4", "#ff8a5a", "#ffc25a"] },
  blossom: { sky: ["#2d2354", "#9a5a8a"], orb: "#fff0dc", far: ["#54447e", "#46496f"], grass: ["#4c7f70", "#27464f"], lip: "#7fb491", earth: "#3d2a40", tree: "#b0628c", blooms: ["#ffe3f0", "#ff9ec2", "#ffe08a"], extra: "petals" },
  snow: { sky: ["#152448", "#4b6690"], orb: "#f6fbff", far: ["#3b5480", "#34507a"], grass: ["#93b1d4", "#46648f"], lip: "#d3e6f7", earth: "#2f2a42", tree: "#2f5a66", blooms: ["#ff8a86", "#e8f3ff", "#ffe08a"], extra: "snow" },
  lavender: { sky: ["#221a4c", "#6d4a94"], orb: "#fff0c9", far: ["#463a78", "#3d3a70"], grass: ["#6656a2", "#352f66"], lip: "#9383cf", earth: "#30233f", tree: "#35605a", blooms: ["#c49cff", "#fff0ff", "#ffe08a"] },
  aurora: { sky: ["#0e1c3f", "#1f5a68"], orb: "#e9fff6", far: ["#1f4460", "#1d4a5a"], grass: ["#2f7a74", "#173f4c"], lip: "#58b79c", earth: "#24243c", tree: "#1f5a58", blooms: ["#baffea", "#a8d8ff", "#ffb3f0"], extra: "aurora" },
  dawn: { sky: ["#33244f", "#c06a5e"], orb: "#ffe2b0", far: ["#6a4560", "#5a4058"], grass: ["#7a7048", "#3c4240"], lip: "#b3a062", earth: "#38242f", tree: "#565a38", blooms: ["#ffe9d0", "#ff9a80", "#ffd060"] },
}
/** The colors of a look for the hills. With a place (`look`): green is each world's own ground, and any other look is laid over it. */
export function paletteOf(hill: string, scheme: Scheme, look: Look = "meadow"): Palette {
  const all = scheme === "dark" ? NIGHT : DAY
  const skin = (all[hill] ?? all["green"]) as Palette
  const world = worldPalette(look, scheme === "dark")
  if (!world) return skin
  return hill === "green" || !all[hill] ? world : laidOver(skin, world)
}

// ─── The hill ────────────────────────────────────────────────────────────────

function tuft(g: G, x: number, y: number, s: number, c: string): void {
  g.strokeStyle = c
  g.lineWidth = Math.max(1, s * 0.16)
  g.lineCap = "round"
  g.beginPath()
  for (const [dx, dy] of [[-0.45, -0.7], [0, -1], [0.45, -0.7]] as const) {
    g.moveTo(x + dx * s * 0.3, y)
    g.quadraticCurveTo(x + dx * s * 0.4, y + dy * s * 0.6, x + dx * s, y + dy * s)
  }
  g.stroke()
}
export function flower(g: G, x: number, y: number, s: number, c: string, stem: string): void {
  g.strokeStyle = stem
  g.lineWidth = Math.max(1, s * 0.16)
  g.lineCap = "round"
  g.beginPath()
  g.moveTo(x, y)
  g.quadraticCurveTo(x + s * 0.12, y - s * 0.6, x, y - s * 1.1)
  g.stroke()
  g.fillStyle = c
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2
    g.beginPath()
    g.arc(x + Math.cos(a) * s * 0.27, y - s * 1.1 + Math.sin(a) * s * 0.27, s * 0.23, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = c === "#ffd84a" || c === "#ffe08a" ? "#d98a2a" : "#ffc93f"
  g.beginPath()
  g.arc(x, y - s * 1.1, s * 0.17, 0, Math.PI * 2)
  g.fill()
}

/** A thing of the world's own, standing at x,y, about s tall. */
function prop(g: G, look: Look, kind: number, x: number, y: number, s: number, p: Palette, lit: boolean): void {
  g.save()
  g.translate(x, y)
  g.scale(s, s)
  const line = 0.03
  if (kind === 0) {
    // A tree.
    box(g, -0.07, -0.42, 0.14, 0.44, 0.03, mix(p.earth, "#c08a5a", 0.25), line)
    if (look === "ridge" || p.extra === "snow") for (const [y1, w] of [[-0.3, 0.36], [-0.55, 0.29], [-0.78, 0.2]] as const) poly(g, [[-w, y1], [0, y1 - 0.38], [w, y1]], p.extra === "snow" ? mix(p.tree, "#ffffff", 0.2) : p.tree, line)
    else {
      blob(g, [[-0.4, -0.5], [-0.32, -0.95], [0.02, -1.08], [0.34, -0.92], [0.42, -0.5], [0, -0.32]], p.tree, line)
      shine(g, -0.14, -0.82, 0.1, 0.06, 0.25)
    }
  } else if (kind === 1) {
    blob(g, [[-0.42, 0.02], [-0.36, -0.32], [-0.05, -0.42], [0.3, -0.36], [0.44, 0.02]], mix(p.tree, p.grass[1], 0.3), line)
    if (look === "bramble") for (const [bx, by] of [[-0.18, -0.2], [0.04, -0.1], [0.2, -0.24], [0, -0.3]] as const) oval(g, bx, by, 0.05, 0.05, "#6a3a86", 0.015)
  } else if (look === "meadow") {
    // A dandelion clock.
    seg(g, 0, 0, 0.02, -0.55, 0.035, p.tree)
    g.strokeStyle = "rgba(255,255,255,0.85)"
    g.lineWidth = 0.018
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI * 2) / 14
      g.beginPath()
      g.moveTo(0.02, -0.62)
      g.lineTo(0.02 + Math.cos(a) * 0.17, -0.62 + Math.sin(a) * 0.17)
      g.stroke()
      oval(g, 0.02 + Math.cos(a) * 0.17, -0.62 + Math.sin(a) * 0.17, 0.025, 0.025, "#ffffff", 0)
    }
  } else if (look === "ridge") {
    // A pinwheel.
    seg(g, 0, 0, 0, -0.6, 0.04, "#8a5a34")
    for (let i = 0; i < 4; i++) {
      g.save()
      g.translate(0, -0.6)
      g.rotate((i * Math.PI) / 2 + 0.3)
      poly(g, [[0, 0], [0.24, 0], [0.12, -0.16]], i % 2 ? "#f0705a" : "#ffd84a", 0.02)
      g.restore()
    }
    oval(g, 0, -0.6, 0.035, 0.035, "#ffffff", 0.015)
  } else if (look === "hollow") {
    // A lantern on a post.
    seg(g, 0, 0, 0, -0.72, 0.05, "#5c4238")
    seg(g, 0, -0.7, 0.2, -0.7, 0.04, "#5c4238")
    if (lit) {
      const glow = g.createRadialGradient(0.2, -0.52, 0.02, 0.2, -0.52, 0.42)
      glow.addColorStop(0, "rgba(255,214,120,0.75)")
      glow.addColorStop(1, "rgba(255,190,90,0)")
      g.fillStyle = glow
      g.fillRect(-0.25, -0.98, 0.9, 0.9)
    }
    box(g, 0.12, -0.64, 0.16, 0.22, 0.03, "#ffe08a", 0.025)
  } else if (look === "terrace") {
    // Beanpoles.
    for (const dx of [-0.16, 0.16]) seg(g, dx, 0, 0, -0.6, 0.03, "#a9763f")
    for (const [bx, by] of [[-0.08, -0.2], [0.1, -0.28], [-0.04, -0.42], [0.05, -0.12]] as const) leaf(g, bx, by, 0.13, 0.05, bx > 0 ? -0.4 : 3.5, p.tree, 0.012)
  } else if (look === "fell") {
    // A bare tree, its shadow long behind it.
    poly(g, [[0, 0], [0.9, 0.16], [0.86, 0.22], [0, 0.04]], "rgba(40,20,60,0.22)", 0)
    seg(g, 0, 0.02, 0.02, -0.6, 0.07, lit ? "#4a3a5e" : "#6b4a5a")
    for (const [y0, dx, dy] of [[-0.3, 0.26, -0.26], [-0.38, -0.28, -0.24], [-0.54, 0.16, -0.26], [-0.56, -0.14, -0.28]] as const) seg(g, 0.02, y0, 0.02 + dx, y0 + dy, 0.035, lit ? "#4a3a5e" : "#6b4a5a")
  } else if (look === "crest") {
    // Someone's kite, tied to a peg.
    seg(g, 0, 0, 0.18, -0.6, 0.014, "#6b4a2a")
    poly(g, [[0.2, -1.02], [0.4, -0.8], [0.18, -0.58], [0, -0.82]], "#e2585a", line)
    poly(g, [[0.2, -1.02], [0.4, -0.8], [0.18, -0.58]], "#ffd84a", line)
    box(g, -0.05, -0.06, 0.1, 0.1, 0.02, "#8a5a34", 0.02)
  } else {
    // A standing stone.
    blob(g, [[-0.2, 0.03], [-0.17, -0.5], [0.04, -0.62], [0.2, -0.44], [0.2, 0.03]], lit ? "#6d6a86" : "#b7b2ae", line)
    stroke(g, (q) => q.arc(0.01, -0.3, 0.07, 0, 4.4), 0.022, lit ? "#a9a4c4" : "#8a8480")
  }
  g.restore()
}

export type Backdrop = { readonly palette: Palette; readonly look: Look; readonly scheme: Scheme; readonly seed: number; readonly holes: boolean }

/** The whole still picture under the doors: sky, far hills, a terrace for each row, what grows there, and the hollows the doors stand in. */
export function paintHill(g: G, l: Layout, b: Backdrop): void {
  const { w, h } = l
  const p = b.palette
  const rng = new Rng(b.seed)
  const night = b.scheme === "dark"
  const crest = l.board.y - Math.min(26, l.ch * 0.16)
  const sky = g.createLinearGradient(0, 0, 0, Math.max(crest + 60, h * 0.3))
  sky.addColorStop(0, p.sky[0])
  sky.addColorStop(1, p.sky[1])
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  if (night) {
    for (let i = 0; i < Math.round(w / 9); i++) {
      g.fillStyle = `rgba(255,255,240,${0.25 + rng.next() * 0.6})`
      const r = 0.5 + rng.next() * 1.1
      g.beginPath()
      g.arc(rng.next() * w, rng.next() * (crest + 30), r, 0, Math.PI * 2)
      g.fill()
    }
  }
  if (p.extra === "aurora") {
    for (let k = 0; k < 3; k++) {
      const band = g.createLinearGradient(0, 0, 0, crest + 40)
      const c = ["120,255,200", "140,200,255", "255,150,230"][k] as string
      band.addColorStop(0, `rgba(${c},0)`)
      band.addColorStop(0.6, `rgba(${c},${night ? 0.4 : 0.28})`)
      band.addColorStop(1, `rgba(${c},0)`)
      g.fillStyle = band
      g.beginPath()
      g.moveTo(0, 0)
      for (let x = 0; x <= w; x += 24) g.lineTo(x, 10 + k * 14 + Math.sin(x / 90 + k * 2) * 18)
      for (let x = w; x >= 0; x -= 24) g.lineTo(x, crest + 20 + Math.sin(x / 70 + k) * 20)
      g.fill()
    }
  }
  // Sun or moon.
  const orb = { x: l.wide ? w * 0.86 : w * 0.8, y: Math.max(34, crest * 0.4), r: Math.max(18, Math.min(46, crest * 0.3)) }
  const halo = g.createRadialGradient(orb.x, orb.y, orb.r * 0.6, orb.x, orb.y, orb.r * 4)
  halo.addColorStop(0, night ? "rgba(255,243,201,0.4)" : "rgba(255,250,214,0.85)")
  halo.addColorStop(1, "rgba(255,250,214,0)")
  g.fillStyle = halo
  g.fillRect(0, 0, w, h)
  oval(g, orb.x, orb.y, orb.r, orb.r, p.orb, 0)
  if (night) for (const [dx, dy, r] of [[-0.3, -0.2, 0.2], [0.25, 0.25, 0.15], [0.2, -0.4, 0.1]] as const) oval(g, orb.x + dx * orb.r, orb.y + dy * orb.r, r * orb.r, r * orb.r, "rgba(214,186,140,0.5)", 0)
  else for (let i = 0; i < 3; i++) {
    const cx = w * (0.12 + i * 0.36) + rng.next() * 30
    const cy = crest * (0.25 + rng.next() * 0.4)
    const s = Math.max(12, Math.min(34, w * 0.035))
    g.fillStyle = "rgba(255,255,255,0.75)"
    g.beginPath()
    for (const [dx, dy, r] of [[-1.1, 0.1, 0.6], [0, -0.25, 0.9], [1, 0.05, 0.65], [0, 0.3, 0.6]] as const) g.ellipse(cx + dx * s, cy + dy * s, r * s, r * s * 0.7, 0, 0, Math.PI * 2)
    g.fill()
  }
  // Far hills.
  p.far.forEach((c, i) => {
    g.fillStyle = c
    g.beginPath()
    g.moveTo(-5, h)
    for (let x = -5; x <= w + 20; x += 16) g.lineTo(x, crest - 22 + i * 12 + Math.sin(x / (110 + i * 50) + i * 2 + (b.seed % 7)) * (12 - i * 3))
    g.lineTo(w + 5, h)
    g.fill()
  })

  const bend = Math.min(30, h * 0.035)
  const cx = l.board.x + l.board.w / 2
  const half = Math.max(cx, w - cx)
  const rows = l.rows
  // Terraces above and below the doors' own, so the hill fills the frame.
  const first = 0
  const last = rows + Math.ceil((h - (l.board.y + l.board.h)) / l.ch) + 1
  for (let i = first; i <= last; i++) {
    const base = i === 0 ? crest : l.board.y + i * l.ch - l.ch * 0.02
    const phase = b.seed * 0.7 + i * 1.9
    const top = (x: number) => base + bend * ((x - cx) / half) ** 2 * (i === 0 ? 1.7 : 1) + Math.sin(x / 47 + phase) * 2.2 + Math.sin(x / 19 + phase * 2) * 1.1
    const t = Math.min(1, i / Math.max(3, rows))
    const c = mix(p.grass[0], p.grass[1], t)
    const band = g.createLinearGradient(0, base, 0, base + l.ch * 1.1)
    band.addColorStop(0, mix(c, p.lip, 0.28))
    band.addColorStop(0.35, c)
    band.addColorStop(1, dark(c, 0.2))
    // The ledge's own shadow on the one above.
    g.fillStyle = "rgba(30,15,45,0.13)"
    g.beginPath()
    g.moveTo(-5, h + 5)
    for (let x = -5; x <= w + 8; x += 8) g.lineTo(x, top(x) - 5)
    g.lineTo(w + 5, h + 5)
    g.fill()
    g.fillStyle = band
    g.beginPath()
    g.moveTo(-5, h + 5)
    for (let x = -5; x <= w + 8; x += 8) g.lineTo(x, top(x))
    g.lineTo(w + 5, h + 5)
    g.fill()
    g.strokeStyle = mix(p.lip, c, 0.2)
    g.lineWidth = Math.max(2, Math.min(5, l.ch * 0.035))
    g.lineCap = "round"
    g.beginPath()
    for (let x = -5; x <= w + 8; x += 8) if (x === -5) g.moveTo(x, top(x))
    else g.lineTo(x, top(x))
    g.stroke()
    const s = Math.max(5, Math.min(13, l.ch * 0.09))
    for (let x = rng.next() * 40; x < w; x += 26 + rng.next() * 44) {
      const tall = s * (0.7 + rng.next() * 0.5)
      const r = rng.next()
      if (!ledge(g, b.look, x, top(x) + 1, tall, p, r)) tuft(g, x, top(x) + 1, tall, mix(p.lip, c, r * 0.5))
    }
    // Beside the doors: what the world grows. Between them: a flower or two.
    const roomL = l.board.x - (l.wide ? l.bar.x + l.bar.w : 0)
    if (i < rows + 2) {
      for (const [x0, x1] of [[l.board.x - roomL, l.board.x], [l.board.x + l.board.w, w]] as const) {
        const span = x1 - x0
        if (span < 34) continue
        const size = Math.min(110, l.ch * 0.72, span * 0.9)
        for (let x = x0 + size * 0.35 + rng.next() * 12; x < x1 - size * 0.2; x += size * (0.62 + rng.next() * 0.5)) {
          const y = top(x) + l.ch * (0.42 + rng.next() * 0.42)
          prop(g, b.look, rng.int(4), x, y, size * (0.75 + rng.next() * 0.35), p, night)
        }
      }
      if (l.wide) {
        // Under the bar: low things only, and none where the words are.
        for (let x = 10; x < l.bar.x + l.bar.w; x += 34 + rng.next() * 40) {
          const y = top(x) + l.ch * (0.4 + rng.next() * 0.4)
          const bloom = rng.pick(p.blooms)
          if (y > l.bar.y + 210 || y < l.bar.y) flower(g, x, y, s * 0.9, bloom, dark(c, 0.25))
        }
      }
    }
    if (i >= rows) for (let x = rng.next() * 30; x < w; x += 24 + rng.next() * 46) flower(g, x, top(x) + 14 + rng.next() * Math.max(10, l.ch * 0.5), s * (0.8 + rng.next() * 0.4), rng.pick(p.blooms), dark(c, 0.25))
  }

  if (!b.holes) return
  for (let c = 0; c < l.cols * rows; c++) {
    const at = cellCenter(l, c)
    hollow(g, at.x, at.y, l.dw, l.dh, p)
    doorway(g, b.look, at.x, at.y, l.dw, l.dh, p, night)
    const s = Math.max(4, l.dw * 0.11)
    const foot = at.y + l.dh / 2
    // Pebbles for a step.
    for (const [dx, r] of [[-0.24, 0.09], [0.02, 0.11], [0.27, 0.08]] as const) oval(g, at.x + dx * l.dw, foot + l.dw * 0.025, r * l.dw, r * l.dw * 0.42, mix(p.earth, "#fff0dc", 0.55), 0)
    if (rng.next() < 0.7) {
      const side = rng.next() < 0.5 ? -1 : 1
      if (rng.next() < 0.55) flower(g, at.x + side * l.dw * 0.56, foot + 2, s, rng.pick(p.blooms), dark(p.grass[1], 0.15))
      else tuft(g, at.x + side * l.dw * 0.56, foot + 2, s, p.lip)
    }
  }
}

/** The outline of a doorway: straight sides, a round top. */
export function arch(p: G | Path2D, x: number, y: number, w: number, h: number): void {
  const r = w / 2
  const k = Math.min(r, h * 0.52)
  p.moveTo(x - r, y + h / 2 - w * 0.06)
  p.lineTo(x - r, y - h / 2 + k)
  p.ellipse(x, y - h / 2 + k, r, k, 0, Math.PI, 0)
  p.lineTo(x + r, y + h / 2 - w * 0.06)
  p.quadraticCurveTo(x + r, y + h / 2, x + r - w * 0.06, y + h / 2)
  p.lineTo(x - r + w * 0.06, y + h / 2)
  p.quadraticCurveTo(x - r, y + h / 2, x - r, y + h / 2 - w * 0.06)
}

function hollow(g: G, x: number, y: number, w: number, h: number, p: Palette): void {
  const line = Math.max(2, w * 0.075)
  shape(g, null, (q) => arch(q, x, y - line * 0.2, w + line * 1.1, h + line * 0.8), line * 1.5, dark(p.earth, 0.12))
  shape(g, null, (q) => arch(q, x, y - line * 0.2, w + line * 1.1, h + line * 0.8), line * 0.85, mix(p.earth, "#ffe9c8", 0.42))
  shape(g, dark(p.earth, 0.5), (q) => arch(q, x, y, w, h), 0)
}

// ─── Doors ───────────────────────────────────────────────────────────────────

/** Four paints to a style: which is which says nothing about who is in. */
export const DOOR_TONES: Record<string, readonly string[]> = {
  painted: ["#d8495a", "#2f9c98", "#f0ad35", "#7d5bb0"],
  oak: ["#b07a47", "#96613a", "#c79058", "#7f5236"],
  toadstool: ["#dd3f43", "#e8742f", "#c9478f", "#8f4bb0"],
  gingham: ["#ef7f8c", "#6fb6d8", "#8fc46a", "#f2b64a"],
  glass: ["#3c6fae", "#8a4aa8", "#2f8f78", "#b8433f"],
  moon: ["#a9b8e6", "#c3b1e4", "#9fd0dc", "#d9d3ee"],
  gold: ["#e7ae35", "#d99a2a", "#f0c050", "#c98a2e"],
  starry: ["#2b2f6e", "#46307a", "#1f4a72", "#5a2d66"],
}

/** A shut door, centered at 0,0. */
export function drawDoor(g: G, style: string, tone: number, w: number, h: number): void {
  const c = (DOOR_TONES[style] ?? (DOOR_TONES["painted"] as readonly string[]))[tone % 4] as string
  const u = w / 2
  const line = Math.max(1.4, w * 0.035)
  const out = (q: G) => arch(q, 0, 0, w, h)
  const face = g.createLinearGradient(-u, -h / 2, u, h / 2)
  face.addColorStop(0, light(c, 0.25))
  face.addColorStop(0.45, c)
  face.addColorStop(1, dark(c, 0.22))
  shape(g, face, out, 0)
  within(g, out, () => {
    const seam = dark(c, 0.32)
    if (style === "gingham") {
      const s = w / 6
      for (let i = -4; i < 4; i++) for (let j = -5; j < 5; j++) {
        const n = (((i % 2) + 2) % 2) + (((j % 2) + 2) % 2)
        g.fillStyle = `rgba(255,255,255,${n === 0 ? 0.75 : n === 1 ? 0.32 : 0})`
        g.fillRect(i * s, j * s, s + 0.5, s + 0.5)
      }
    } else if (style === "toadstool") {
      shape(g, "#fff1d6", (q) => q.rect(-u, -h * 0.02, w, h), line * 0.8)
      for (const x of [-0.55, -0.2, 0.2, 0.55]) seg(g, x * u, h * 0.06, x * u, h * 0.5, line * 0.5, "#e2c9a0")
      for (const [x, y, r] of [[-0.45, -0.52, 0.17], [0.18, -0.66, 0.2], [0.62, -0.3, 0.14], [-0.02, -0.24, 0.12], [-0.76, -0.16, 0.12]] as const) oval(g, x * u, (y * h) / 2, r * u, r * u * 0.9, "#fff6e6", 0)
    } else if (style === "glass") {
      const panes = ["#ffd86a", "#ff8f7a", "#7fd6c4", "#8fb8ff", "#e6a0ff", "#c4ea7a"]
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2 + tone
        shape(g, panes[(i + tone) % 6] as string, (q) => {
          q.moveTo(0, -h * 0.06)
          q.arc(0, -h * 0.06, w, a0, a0 + Math.PI / 3)
          q.closePath()
        }, line * 1.1, "#3b3348")
      }
      oval(g, 0, -h * 0.06, u * 0.4, u * 0.4, "#fff6d8", line, 0, "#3b3348")
      heart(g, 0, -h * 0.05, u * 0.22, "#e2585a")
    } else if (style === "starry") {
      const rng = new Rng(tone * 97 + 5)
      for (let i = 0; i < 16; i++) {
        g.fillStyle = `rgba(255,248,214,${0.4 + rng.next() * 0.6})`
        g.beginPath()
        g.arc((rng.next() * 2 - 1) * u, (rng.next() - 0.5) * h, w * (0.008 + rng.next() * 0.014), 0, Math.PI * 2)
        g.fill()
      }
    } else if (style === "moon") {
      for (const [x, y, r] of [[-0.4, 0.4, 0.22], [0.45, 0.62, 0.15], [0.5, -0.05, 0.12], [-0.62, -0.1, 0.1]] as const) oval(g, x * u, (y * h) / 2, r * u, r * u, "rgba(90,90,150,0.18)", 0)
    } else for (const x of [-0.5, 0, 0.5]) seg(g, x * u, -h / 2, x * u, h / 2, line * 0.55, seam)
    if (style === "gold") {
      shape(g, null, (q) => arch(q, 0, 0, w * 0.76, h * 0.8), line * 0.8, dark(c, 0.35))
      shine(g, -u * 0.45, -h * 0.1, u * 0.09, h * 0.26, 0.45, 0.25)
    }
    // Light down the hinge side, shade down the other.
    g.fillStyle = "rgba(255,255,255,0.16)"
    g.fillRect(-u, -h / 2, w * 0.1, h)
    g.fillStyle = "rgba(40,10,50,0.13)"
    g.fillRect(u - w * 0.11, -h / 2, w * 0.11, h)
  })
  // A window, a crescent, a sun: each style's own.
  const wy = -h * 0.16
  if (style === "painted" || style === "gingham" || style === "oak") {
    oval(g, 0, wy, u * 0.36, u * 0.36, "#ffe9a6", line)
    seg(g, -u * 0.36, wy, u * 0.36, wy, line * 0.8)
    seg(g, 0, wy - u * 0.36, 0, wy + u * 0.36, line * 0.8)
  } else if (style === "moon" || style === "starry") {
    shape(g, style === "moon" ? "#fffbe8" : "#ffe08a", (q) => {
      q.arc(0, wy, u * 0.36, 0.9, 5.1)
      q.quadraticCurveTo(-u * 0.12, wy, u * 0.225, wy + u * 0.28)
    }, line * 0.8)
  } else if (style === "gold") star(g, 0, wy, u * 0.4, "#fff0b0", line * 0.8, 0.62, 10)
  if (style !== "glass") for (const y of [-0.12, 0.3]) box(g, -u, y * h, u * 0.42, h * 0.055, h * 0.02, style === "oak" ? "#4a4248" : dark(c, 0.45), line * 0.4)
  shape(g, null, out, line)
  oval(g, u * 0.62, h * 0.1, u * 0.12, u * 0.12, "#ffd86a", line * 0.8)
}

/** The room behind a door: warm paper, a picture rail, a floor. */
export function drawRoom(g: G, w: number, h: number, night: boolean): void {
  within(g, (q) => arch(q, 0, 0, w, h), () => {
    const wall = g.createRadialGradient(0, -h * 0.12, w * 0.1, 0, 0, h * 0.75)
    wall.addColorStop(0, night ? "#ffeab4" : "#fff3cf")
    wall.addColorStop(0.7, night ? "#f3c377" : "#f7d798")
    wall.addColorStop(1, night ? "#c98a4c" : "#e0ae66")
    g.fillStyle = wall
    g.fillRect(-w, -h, w * 2, h * 2)
    g.fillStyle = "rgba(190,120,60,0.14)"
    for (let i = -4; i <= 4; i++) g.fillRect(i * w * 0.14 - w * 0.02, -h / 2, w * 0.04, h * 0.8)
    g.fillStyle = "#b47a45"
    g.fillRect(-w, h * 0.33, w * 2, h)
    g.fillStyle = "rgba(255,255,255,0.18)"
    g.fillRect(-w, h * 0.33, w * 2, h * 0.02)
  })
}

/** Where a door was, once its family has moved next door: a bed of flowers. */
export function drawBed(g: G, w: number, h: number, kind: number, p: Palette): void {
  const c = mix(p.grass[0], p.grass[1], 0.45)
  within(g, (q) => arch(q, 0, 0, w * 1.16, h * 1.12), () => {
    const fill = g.createLinearGradient(0, -h / 2, 0, h / 2)
    fill.addColorStop(0, mix(c, p.lip, 0.25))
    fill.addColorStop(1, dark(c, 0.12))
    g.fillStyle = fill
    g.fillRect(-w, -h, w * 2, h * 2)
  })
  // The old doorway makes a garden arch, with a vine over it.
  const vine = dark(p.tree, 0.12)
  stroke(g, (q) => arch(q, 0, -h * 0.01, w * 1.09, h * 1.06), Math.max(2, w * 0.05), vine)
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI
    const x = Math.cos(a) * w * 0.545
    const y = -h * 0.06 + Math.sin(a) * h * 0.47
    leaf(g, x, y, w * 0.15, w * 0.055, a + (i % 2 ? 0.9 : -0.9), i % 2 ? p.tree : mix(p.tree, p.lip, 0.35), 0)
    if (i % 4 === 2) oval(g, x, y, w * 0.045, w * 0.045, p.blooms[(i / 2 + kind) % p.blooms.length | 0] as string, 0)
  }
  blob(g, [[-w * 0.52, h * 0.5], [-w * 0.4, h * 0.24], [0, h * 0.16], [w * 0.4, h * 0.24], [w * 0.52, h * 0.5]], dark(p.earth, 0.05), 0)
  const s = w * 0.2
  const spots: readonly (readonly [number, number, number])[] = kind % 3 === 0 ? [[-0.3, 0.34, 1], [0.02, 0.28, 1.45], [0.32, 0.36, 1.05]] : kind % 3 === 1 ? [[-0.24, 0.3, 1.4], [0.12, 0.36, 0.95], [0.34, 0.3, 1.25]] : [[-0.34, 0.36, 0.95], [-0.08, 0.32, 1.2], [0.22, 0.28, 1.45]]
  spots.forEach(([x, y, k], i) => {
    leaf(g, x * w, y * h, s * 0.7, s * 0.25, -0.5, p.tree, 0)
    leaf(g, x * w, y * h, s * 0.7, s * 0.25, Math.PI + 0.5, p.tree, 0)
    flower(g, x * w, y * h, s * k, p.blooms[(i + kind) % p.blooms.length] as string, dark(p.tree, 0.15))
  })
}

/** Bunting over a home, in its owner's color and cut: three cuts are yours, by turns red and white; plain round ones are a friend's. */
export function drawBunting(g: G, w: number, h: number, c: string, cut: "pennant" | "swallow" | "heart" | "round" = "pennant"): void {
  const line = Math.max(1, w * 0.022)
  const y0 = -h * 0.34
  stroke(g, (q) => {
    q.moveTo(-w * 0.56, y0)
    q.quadraticCurveTo(0, y0 + h * 0.17, w * 0.56, y0)
  }, line)
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.5) / 5
    const x = -w * 0.56 + t * w * 1.12
    const y = y0 + h * 0.17 * 2 * t * (1 - t)
    const mine = i % 2 === 0 ? c : "#fff6e0"
    if (cut === "swallow") poly(g, [[x - w * 0.075, y], [x + w * 0.075, y], [x + w * 0.075, y + h * 0.13], [x, y + h * 0.085], [x - w * 0.075, y + h * 0.13]], mine, line * 0.8)
    else if (cut === "heart") heart(g, x, y + h * 0.05, w * 0.075, mine, line * 0.8)
    else if (cut === "round")
      shape(g, c, (q) => {
        q.arc(x, y + h * 0.03, w * 0.08, 0, Math.PI)
        q.lineTo(x - w * 0.08, y)
        q.lineTo(x + w * 0.08, y)
        q.closePath()
      }, line * 0.8)
    else poly(g, [[x - w * 0.085, y], [x + w * 0.085, y], [x, y + h * 0.13]], mine, line * 0.8)
  }
}
