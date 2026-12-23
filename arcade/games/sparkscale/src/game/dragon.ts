// A dragon, drawn in code, as its kind is built (./shapes.ts): the body, the
// neck, legs or coils, then tail, wings, horns, ears, eyes and snout, and the
// thing it carries (a flame, a leaf, a crown, a pair of glasses). Soot greys it
// over until the baths wash it off.

import type { Feature, Species } from "../model/dragons.ts"
import { type Back, type Ears, type Eyes, FRAMES, type Frame, type Horns, PLAIN, type Shape, shapeOf, type Snout, type Tail } from "./shapes.ts"
import { glow, mix, withAlpha } from "./sprites.ts"
import { RAINBOW } from "./theme.ts"

export type DragonLook = Pick<Species, "body" | "belly" | "wing" | "horn" | "feature"> & {
  /** How it is built; else by its kind. */
  readonly shape?: Shape
  readonly id?: string
}

export type Mood = "calm" | "happy" | "wait" | "sleep" | "wow"

export type DragonPose = {
  /** 1 faces right, -1 left. */
  f: number
  /** Seconds, for blinking, bobbing and flapping. */
  t: number
  mood: Mood
  /** 0 clean .. 1 sooty. */
  soot: number
  /** Wings: 0 folded, 1 flapping in flight. */
  flap: number
  /** A shine on a freshly polished dragon, 0..1. */
  shine: number
  /** Squash and stretch: 1 is round. */
  squash: number
  /** Leaning back (-) or forward (+), radians. */
  turn?: number
  /** Suds on its head, 0..1. */
  suds?: number
}

export const restPose = (f = 1): DragonPose => ({ f, t: 0, mood: "calm", soot: 0, flap: 0, shine: 0, squash: 1 })

const INK = "#2a1d3a"

/** Draw a dragon standing with its feet at (x, y), `s` tall. */
export function drawDragon(g: CanvasRenderingContext2D, x: number, y: number, s: number, look: DragonLook, p: DragonPose): void {
  const f = p.f >= 0 ? 1 : -1
  const t = p.t
  const shape = look.shape ?? (look.id ? shapeOf(look.id) : PLAIN)
  const F = FRAMES[shape.plan]
  g.save()
  g.translate(x, y)
  if (p.flap < 0.5) {
    g.fillStyle = "rgba(20,10,30,0.22)"
    g.beginPath()
    g.ellipse(0, 0, s * F.shadow, s * 0.07, 0, 0, Math.PI * 2)
    g.fill()
  }
  const bob = p.flap > 0.5 ? Math.sin(t * 7) * s * 0.05 : Math.sin(t * 2.6) * s * 0.012
  g.translate(0, bob)
  if (p.turn) {
    // Turned about its middle, not its feet.
    g.translate(0, -s * 0.45)
    g.rotate(p.turn * f)
    g.translate(0, s * 0.45)
  }
  g.scale(f * (2 - p.squash), p.squash)
  if (shape.build) g.scale(shape.build[0], shape.build[1])
  // From here on, +x is the way the dragon faces.
  if (p.shine > 0) {
    g.globalAlpha = Math.min(1, p.shine)
    g.drawImage(glow(look.horn === "#ffffff" ? "#fff6c0" : look.belly), -s * 0.8, -s * 1.4, s * 1.6, s * 1.6)
    g.globalAlpha = 1
  }
  const body = look.body
  const dark = mix(body, INK, 0.28)
  const wingFlap = p.flap > 0.5 ? Math.sin(t * 16) * 0.5 : Math.sin(t * 1.7) * 0.06
  const wingColor = look.feature === "rainbow" ? RAINBOW[4] : look.wing
  const [bx, by, bw, bh] = F.body
  const [hx0, hy0, hr] = F.head
  const hx = s * hx0
  const hy = s * hy0
  // The head's own measure: its things were drawn for a head of 0.29.
  const u = (s * hr) / 0.29

  const tip = tail(g, shape.tail, F.tail[0] * s, F.tail[1] * s, s, t, body, wingColor)
  if (tip) tailTip(g, look.feature, tip[0], tip[1], s, t)

  // The far wing.
  const [wx, wy, ws] = F.wing
  const size = ws * shape.wings
  if (size > 0) wing(g, s, s * (wx - 0.08), s * (wy - 0.03), wingFlap + 0.15, mix(wingColor, INK, 0.25), size * 1.15)
  if (shape.back !== "none") back(g, shape.back, F, s, t, look)

  legs(g, F, s, dark, body)

  // Body and belly.
  g.fillStyle = body
  if (F.legs === "coil") {
    // A wyrm: two coils, and the long neck up out of them.
    g.beginPath()
    g.ellipse(s * bx, s * by, s * bw, s * bh, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = mix(body, INK, 0.14)
    g.beginPath()
    g.ellipse(-s * 0.04, -s * 0.27, s * 0.3, s * 0.11, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = body
    g.beginPath()
    g.ellipse(-s * 0.04, -s * 0.31, s * 0.28, s * 0.1, 0, 0, Math.PI * 2)
    g.fill()
  } else {
    g.beginPath()
    g.ellipse(s * bx, s * by, s * bw, s * bh, 0, 0, Math.PI * 2)
    if (shape.plan === "puff") {
      // Fluffy all round.
      for (let i = 0; i < 13; i++) {
        const q = (i / 13) * Math.PI * 2
        const cx = s * (bx + Math.cos(q) * bw * 0.9)
        const cy = s * (by + Math.sin(q) * bh * 0.88)
        g.moveTo(cx + s * 0.1, cy)
        g.arc(cx, cy, s * 0.1, 0, Math.PI * 2)
      }
    }
    g.fill()
  }
  const [cx, cy, cw, ch] = F.belly
  g.fillStyle = look.belly
  g.beginPath()
  g.ellipse(s * cx, s * cy, s * cw, s * ch, 0, 0, Math.PI * 2)
  g.fill()
  // Rings down an upright belly; a low broad one has none.
  if (ch > 0.1 && cw < ch * 1.5) {
    g.strokeStyle = withAlpha(mix(look.belly, INK, 0.3), 0.35)
    g.lineWidth = s * 0.02
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.arc(s * cx, s * (cy - ch * 0.55 + i * ch * 0.4), s * cw * 0.76, 0.35 * Math.PI, 0.65 * Math.PI)
      g.stroke()
    }
  }
  if (F.neck) {
    const [nx, ny, nw] = F.neck
    g.lineCap = "round"
    const path = () => {
      g.beginPath()
      g.moveTo(s * nx, s * ny)
      if (F.legs === "coil") g.bezierCurveTo(-s * 0.42, -s * 0.48, -s * 0.24, -s * 0.94, hx - s * 0.06, hy + s * 0.02)
      else g.quadraticCurveTo(s * (nx + 0.03), s * (ny - 0.3), hx - s * 0.05, hy + s * 0.05)
    }
    g.strokeStyle = body
    g.lineWidth = s * nw
    path()
    g.stroke()
    g.save()
    g.translate(s * nw * 0.22, 0)
    g.strokeStyle = withAlpha(look.belly, 0.8)
    g.lineWidth = s * nw * 0.35
    path()
    g.stroke()
    g.restore()
  }
  if (look.feature === "stars" || look.feature === "star") {
    g.fillStyle = "#fff6c8"
    for (const [sx, sy] of [
      [-0.55, -0.3],
      [-0.25, -0.65],
      [-0.7, 0.2],
      [0.1, -0.8],
    ] as const) {
      g.beginPath()
      g.arc(s * (bx + sx * bw), s * (by + sy * bh), s * 0.022, 0, Math.PI * 2)
      g.fill()
    }
  }
  if (look.feature === "cloud") {
    g.fillStyle = "#ffffff"
    for (const [ox, oy, r] of [
      [-0.62, -0.7, 0.1],
      [-0.2, -0.95, 0.11],
      [-0.85, -0.3, 0.08],
    ] as const) {
      g.beginPath()
      g.arc(s * (bx + ox * bw), s * (by + oy * bh), s * r, 0, Math.PI * 2)
      g.fill()
    }
  }

  // The near wing.
  if (size > 0) wing(g, s, s * (wx + 0.02), s * wy, wingFlap, wingColor, size)

  // Ears and horns stand behind the head's front.
  ears(g, shape.ears, hx, hy, u, t, body, look)
  g.fillStyle = body
  g.beginPath()
  g.arc(hx, hy, s * hr, 0, Math.PI * 2)
  g.fill()
  snout(g, shape.snout, hx, hy, u, mix(body, look.belly, 0.45))
  horns(g, shape.horns, hx, hy, u, look)
  if (shape.chin) chin(g, shape.chin, hx, hy, u, t, look)
  headFeature(g, look, hx, hy, u, t)

  // Eyes.
  const blink = p.mood !== "sleep" && Math.sin(t * 1.3 + body.length + hx0 * 9) > 0.985
  eyes(g, shape.eyes, hx, hy, u, p.mood, blink, body)
  // Cheek.
  g.fillStyle = "rgba(255,120,150,0.4)"
  g.beginPath()
  g.ellipse(hx + u * 0.12, hy + u * 0.12, u * 0.06, u * 0.035, 0, 0, Math.PI * 2)
  g.fill()
  // Mouth.
  const reach = shape.snout === "long" ? 0.1 : shape.snout === "button" ? -0.05 : 0
  g.strokeStyle = INK
  g.lineWidth = Math.max(0.5, u * 0.022)
  g.beginPath()
  if (p.mood === "happy" || p.mood === "wow") {
    g.fillStyle = "#ff8aa0"
    g.moveTo(hx + u * 0.16, hy + u * 0.13)
    g.quadraticCurveTo(hx + u * (0.25 + reach / 2), hy + u * (p.mood === "wow" ? 0.32 : 0.25), hx + u * (0.35 + reach), hy + u * 0.12)
    g.closePath()
    g.fill()
    g.stroke()
  } else {
    g.moveTo(hx + u * 0.2, hy + u * 0.14)
    g.quadraticCurveTo(hx + u * (0.27 + reach / 2), hy + u * (p.mood === "wait" ? 0.15 : 0.19), hx + u * (0.34 + reach), hy + u * 0.13)
    g.stroke()
  }
  if (look.feature === "glasses") {
    g.strokeStyle = "#3a2a1a"
    g.lineWidth = u * 0.025
    g.beginPath()
    g.arc(hx + u * 0.06, hy - u * 0.04, u * 0.1, 0, Math.PI * 2)
    g.moveTo(hx - u * 0.01, hy - u * 0.05)
    g.arc(hx - u * 0.11, hy - u * 0.06, u * 0.085, 0, Math.PI * 2)
    g.stroke()
  }

  // Soot: blotches, then a grey wash.
  if (p.soot > 0.02) {
    g.globalAlpha = Math.min(1, p.soot)
    g.fillStyle = "rgba(60,54,70,0.55)"
    g.beginPath()
    for (const [ox, oy, r] of [
      [-0.35, -0.2, 0.13],
      [0.35, 0.35, 0.09],
      [-0.7, 0.25, 0.07],
    ] as const) {
      const x0 = s * (bx + ox * bw)
      const y0 = s * (by + oy * bh)
      const rr = s * Math.min(r, bh * 0.45)
      g.moveTo(x0 + rr, y0)
      g.arc(x0, y0, rr, 0, Math.PI * 2)
    }
    for (const [ox, oy, r] of [
      [0.06, -0.1, 0.11],
      [-0.16, 0.1, 0.09],
    ] as const) {
      g.moveTo(hx + u * (ox + r), hy + u * oy)
      g.arc(hx + u * ox, hy + u * oy, u * r, 0, Math.PI * 2)
    }
    g.fill()
    g.fillStyle = "rgba(70,64,80,0.35)"
    g.beginPath()
    g.ellipse(s * bx, s * by, s * bw, s * bh, 0, 0, Math.PI * 2)
    g.moveTo(hx + s * hr, hy)
    g.arc(hx, hy, s * hr, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 1
  }
  // Suds heaped on its head.
  if (p.suds) {
    g.globalAlpha = Math.min(1, p.suds)
    g.fillStyle = "#ffffff"
    for (const [ox, oy, r] of [
      [-0.16, -0.24, 0.13],
      [0.02, -0.34, 0.16],
      [0.18, -0.24, 0.12],
      [0.04, -0.52, 0.1],
    ] as const) {
      g.beginPath()
      g.arc(hx + u * ox, hy + u * oy, u * r, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = "rgba(127,211,245,0.5)"
    g.beginPath()
    g.arc(hx + u * 0.07, hy - u * 0.3, u * 0.06, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 1
  }
  g.restore()
}

type G = CanvasRenderingContext2D

function legs(g: G, F: Frame, s: number, dark: string, body: string): void {
  const [bx, by, bw, bh] = F.body
  if (F.legs === "coil") return
  if (F.legs === "two") {
    g.fillStyle = dark
    for (const k of [-0.42, 0.44]) {
      g.beginPath()
      g.ellipse(s * (bx + bw * k + 0.02), -s * 0.04, s * 0.1, s * 0.065, 0, 0, Math.PI * 2)
      g.fill()
    }
    return
  }
  const long = F.legs === "long"
  const xs = long ? [-0.6, 0.35] : [-0.78, -0.42, 0.3, 0.68]
  g.lineCap = "round"
  for (const [i, k] of xs.entries()) {
    const x = s * (bx + bw * k)
    g.strokeStyle = !long && i % 2 === 0 ? dark : mix(body, dark, 0.5)
    g.lineWidth = s * (long ? 0.075 : 0.13)
    g.beginPath()
    g.moveTo(x, s * (by + bh * 0.5))
    if (long) g.lineTo(x + s * 0.03, -s * 0.2)
    g.lineTo(x, -s * 0.06)
    g.stroke()
    g.fillStyle = dark
    g.beginPath()
    g.ellipse(x + s * 0.03, -s * 0.035, s * 0.085, s * 0.045, 0, 0, Math.PI * 2)
    g.fill()
  }
}

/** The tail from its root; where its tip is, for the thing a kind carries there. */
function tail(g: G, kind: Tail, x: number, y: number, s: number, t: number, body: string, wing: string): readonly [number, number] | null {
  if (kind === "none") return null
  const sway = Math.sin(t * 2.2) * s * 0.04
  g.strokeStyle = body
  g.lineCap = "round"
  const line = (w: number, ...p: readonly number[]) => {
    g.lineWidth = s * w
    g.beginPath()
    g.moveTo(p[0] as number, p[1] as number)
    g.quadraticCurveTo(p[2] as number, p[3] as number, p[4] as number, p[5] as number)
    g.stroke()
  }
  switch (kind) {
    case "curl":
      line(0.15, x, y, x - s * 0.36, y + s * 0.08 + sway, x - s * 0.34, y - s * 0.2 + sway)
      line(0.08, x - s * 0.34, y - s * 0.2 + sway, x - s * 0.33, y - s * 0.37 + sway, x - s * 0.22, y - s * 0.38 + sway)
      return [x - s * 0.22, y - s * 0.38 + sway]
    case "long":
      line(0.12, x, y, x - s * 0.22, y + s * 0.18, x - s * 0.36, y + s * 0.02 + sway)
      line(0.06, x - s * 0.36, y + s * 0.02 + sway, x - s * 0.46, y - s * 0.1 + sway, x - s * 0.6, y + s * 0.02 + sway)
      return [x - s * 0.6, y + s * 0.02 + sway]
    case "club": {
      const tx = x - s * 0.34
      const ty = y - s * 0.14 + sway
      line(0.12, x, y, x - s * 0.24, y + s * 0.1, tx, ty)
      g.fillStyle = mix(body, INK, 0.2)
      g.beginPath()
      g.ellipse(tx - s * 0.02, ty - s * 0.03, s * 0.13, s * 0.11, 0.4, 0, Math.PI * 2)
      g.fill()
      return [tx - s * 0.02, ty - s * 0.12]
    }
    case "fork": {
      const tx = x - s * 0.36
      const ty = y - s * 0.22 + sway
      line(0.11, x, y, x - s * 0.3, y + s * 0.1, tx, ty)
      g.fillStyle = wing
      g.beginPath()
      g.moveTo(tx + s * 0.02, ty + s * 0.05)
      g.lineTo(tx - s * 0.17, ty - s * 0.06)
      g.lineTo(tx - s * 0.05, ty - s * 0.06)
      g.lineTo(tx - s * 0.04, ty - s * 0.24)
      g.lineTo(tx + s * 0.09, ty - s * 0.06)
      g.closePath()
      g.fill()
      return [tx - s * 0.02, ty - s * 0.12]
    }
    case "fan": {
      const tx = x - s * 0.2
      const ty = y - s * 0.02 + sway
      line(0.13, x, y, x - s * 0.1, y + s * 0.04, tx, ty)
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * (0.92 + i * 0.17)
        g.fillStyle = i % 2 ? wing : mix(wing, "#ffffff", 0.3)
        g.beginPath()
        g.ellipse(tx + Math.cos(a) * s * 0.17, ty + Math.sin(a) * s * 0.17, s * 0.18, s * 0.065, a, 0, Math.PI * 2)
        g.fill()
      }
      return [tx - s * 0.2, ty - s * 0.2]
    }
    case "fluff": {
      const tx = x - s * 0.24
      const ty = y - s * 0.12 + sway
      line(0.1, x, y, x - s * 0.18, y + s * 0.06, tx, ty)
      g.fillStyle = "#ffffff"
      g.beginPath()
      for (const [ox, oy, r] of [
        [0, 0, 0.1],
        [-0.1, -0.05, 0.09],
        [-0.02, -0.12, 0.1],
        [-0.12, -0.15, 0.07],
      ] as const) {
        g.moveTo(tx + s * (ox + r), ty + s * oy)
        g.arc(tx + s * ox, ty + s * oy, s * r, 0, Math.PI * 2)
      }
      g.fill()
      return [tx - s * 0.06, ty - s * 0.2]
    }
  }
}

/** What stands along the back: spikes, plates, a sail, a mane; or a little cape hung from the neck. */
function back(g: G, kind: Back, F: Frame, s: number, t: number, look: DragonLook): void {
  const color = look.feature === "crystal" ? "#c8f6ff" : look.feature === "rainbow" ? (RAINBOW[1] as string) : look.wing
  const pts = F.spine
  const [mx, my] = [F.body[0] + 0.12, F.body[1]]
  const out = (p: readonly [number, number], by: number): [number, number] => {
    const dx = p[0] - mx
    const dy = p[1] - my
    const d = Math.hypot(dx, dy) || 1
    return [s * (p[0] + (dx / d) * by), s * (p[1] + (dy / d) * by)]
  }
  const mid = (i: number): readonly [number, number] => {
    const a = pts[Math.floor(i)] as readonly [number, number]
    const b = (pts[Math.min(pts.length - 1, Math.floor(i) + 1)] ?? a) as readonly [number, number]
    const k = i - Math.floor(i)
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
  }
  g.fillStyle = color
  if (kind === "spikes" || kind === "plates") {
    const n = (pts.length - 1) * (kind === "spikes" ? 2 : 1)
    for (let i = 0; i <= n; i++) {
      const at = (i / n) * (pts.length - 1)
      const a = out(mid(Math.max(0, at - (kind === "spikes" ? 0.2 : 0.42))), -0.05)
      const b = out(mid(Math.min(pts.length - 1, at + (kind === "spikes" ? 0.2 : 0.42))), -0.05)
      const top = out(mid(at), kind === "spikes" ? 0.13 : 0.2)
      g.beginPath()
      g.moveTo(a[0], a[1])
      if (kind === "spikes") g.lineTo(top[0], top[1])
      else {
        const c = out(mid(Math.max(0, at - 0.4)), 0.11)
        const d = out(mid(Math.min(pts.length - 1, at + 0.4)), 0.11)
        g.lineTo(c[0], c[1])
        g.lineTo(top[0], top[1])
        g.lineTo(d[0], d[1])
      }
      g.lineTo(b[0], b[1])
      g.closePath()
      g.fill()
    }
    return
  }
  if (kind === "sail") {
    g.beginPath()
    for (const p of pts) g.lineTo(...out(p, -0.06))
    for (let i = pts.length - 1; i >= 0; i--) {
      const k = i / (pts.length - 1)
      g.lineTo(...out(pts[i] as readonly [number, number], 0.1 + 0.2 * Math.sin(Math.PI * (0.15 + 0.7 * k))))
    }
    g.closePath()
    g.fill()
    g.strokeStyle = withAlpha("#ffffff", 0.35)
    g.lineWidth = Math.max(0.5, s * 0.016)
    g.beginPath()
    for (const p of pts) {
      g.moveTo(...out(p, 0))
      g.lineTo(...out(p, 0.2))
    }
    g.stroke()
    return
  }
  if (kind === "mane") {
    g.fillStyle = mix(color, "#ffffff", 0.25)
    const n = 7
    g.beginPath()
    for (let i = 0; i <= n; i++) {
      const [px, py] = out(mid((i / n) * (pts.length - 1) * 0.8), 0.02 + Math.sin(t * 2 + i) * 0.01)
      const r = s * (0.12 - i * 0.006)
      g.moveTo(px + r, py)
      g.arc(px, py, r, 0, Math.PI * 2)
    }
    g.fill()
    return
  }
  // A cape, from the neck to the ground behind.
  const neck = pts[Math.min(1, pts.length - 1)] as readonly [number, number]
  const sway = Math.sin(t * 1.8) * 0.03
  g.beginPath()
  g.moveTo(s * (neck[0] + 0.16), s * (neck[1] + 0.06))
  g.quadraticCurveTo(s * (neck[0] - 0.34), s * (neck[1] + 0.12), s * (F.body[0] - F.body[2] - 0.22 + sway), -s * 0.05)
  g.lineTo(s * (F.body[0] + 0.05), -s * 0.08)
  g.closePath()
  g.fill()
}

function ears(g: G, kind: Ears, hx: number, hy: number, u: number, t: number, body: string, look: DragonLook): void {
  if (kind === "none") return
  const inner = mix(body, "#ffffff", 0.4)
  const twitch = Math.sin(t * 2.7) * 0.05
  if (kind === "bat") {
    for (const [ox, lean] of [
      [-0.16, -0.24],
      [0.12, 0.12],
    ] as const) {
      for (const [k, c] of [
        [1, body],
        [0.6, inner],
      ] as const) {
        g.fillStyle = c
        g.beginPath()
        g.moveTo(hx + u * (ox - 0.13 * k), hy - u * 0.16)
        g.lineTo(hx + u * (ox + lean + twitch), hy - u * (0.2 + 0.42 * k))
        g.lineTo(hx + u * (ox + 0.13 * k), hy - u * 0.2)
        g.closePath()
        g.fill()
      }
    }
    return
  }
  if (kind === "long") {
    for (const [ox, a] of [
      [-0.16, -0.5],
      [0.02, -0.2],
    ] as const) {
      g.save()
      g.translate(hx + u * ox, hy - u * 0.2)
      g.rotate(a + twitch)
      g.fillStyle = body
      g.beginPath()
      g.ellipse(0, -u * 0.26, u * 0.09, u * 0.3, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = inner
      g.beginPath()
      g.ellipse(0, -u * 0.26, u * 0.045, u * 0.2, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
    return
  }
  if (kind === "frill") {
    // A fan of skin round the back of the head.
    g.fillStyle = look.wing
    g.beginPath()
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.72 + (i / 10) * 0.86) + twitch
      const r = u * (i % 2 ? 0.36 : 0.56)
      g.lineTo(hx + Math.cos(a) * r, hy + Math.sin(a) * r)
    }
    g.closePath()
    g.fill()
    return
  }
  // A tuft on top.
  g.fillStyle = look.wing
  for (const [a, r] of [
    [-0.5, 0.3],
    [-0.1, 0.36],
    [0.3, 0.26],
  ] as const) {
    g.save()
    g.translate(hx - u * 0.02, hy - u * 0.24)
    g.rotate(a + twitch)
    g.beginPath()
    g.ellipse(0, -u * r * 0.5, u * 0.06, u * r * 0.6, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
}

function snout(g: G, kind: Snout, hx: number, hy: number, u: number, color: string): void {
  const [ox, oy, rx, ry] = kind === "long" ? [0.27, 0.08, 0.22, 0.1] : kind === "broad" ? [0.2, 0.1, 0.2, 0.16] : kind === "button" ? [0.2, 0.08, 0.1, 0.09] : [0.22, 0.08, 0.16, 0.12]
  g.fillStyle = color
  g.beginPath()
  g.ellipse(hx + u * ox, hy + u * oy, u * rx, u * ry, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = withAlpha(INK, 0.55)
  g.beginPath()
  g.arc(hx + u * (ox + rx * 0.6), hy + u * (oy - 0.04), u * 0.018, 0, Math.PI * 2)
  if (kind === "broad") g.arc(hx + u * (ox + rx * 0.2), hy + u * (oy - 0.06), u * 0.018, 0, Math.PI * 2)
  g.fill()
}

function horns(g: G, kind: Horns, hx: number, hy: number, u: number, look: DragonLook): void {
  if (kind === "none") return
  const color = look.feature === "crystal" ? "#e6fbff" : look.horn
  g.fillStyle = color
  g.strokeStyle = color
  g.lineCap = "round"
  g.lineJoin = "round"
  switch (kind) {
    case "two":
      for (const [ox, lean] of [
        [-0.08, -0.25],
        [0.1, 0.1],
      ] as const) {
        g.beginPath()
        g.moveTo(hx + u * (ox - 0.05), hy - u * 0.2)
        g.quadraticCurveTo(hx + u * (ox + lean * 0.3), hy - u * 0.46, hx + u * (ox + lean * 0.5), hy - u * 0.46)
        g.lineTo(hx + u * (ox + 0.06), hy - u * 0.22)
        g.closePath()
        g.fill()
      }
      return
    case "nubs":
      g.beginPath()
      g.arc(hx - u * 0.12, hy - u * 0.27, u * 0.06, 0, Math.PI * 2)
      g.arc(hx + u * 0.08, hy - u * 0.28, u * 0.06, 0, Math.PI * 2)
      g.fill()
      return
    case "one":
      g.beginPath()
      g.moveTo(hx + u * 0.04, hy - u * 0.24)
      g.lineTo(hx + u * 0.26, hy - u * 0.62)
      g.lineTo(hx + u * 0.18, hy - u * 0.2)
      g.closePath()
      g.fill()
      return
    case "ram":
      // Curled round beside the face.
      g.lineWidth = u * 0.11
      g.beginPath()
      g.arc(hx - u * 0.2, hy - u * 0.08, u * 0.17, -Math.PI * 0.35, Math.PI * 0.75, true)
      g.stroke()
      g.lineWidth = u * 0.06
      g.beginPath()
      g.arc(hx - u * 0.22, hy + u * 0.02, u * 0.08, Math.PI * 0.75, -Math.PI * 0.1, true)
      g.stroke()
      return
    case "swept":
      // Long, laid back over the neck.
      for (const oy of [0, 0.1]) {
        g.beginPath()
        g.moveTo(hx + u * 0.02, hy - u * (0.26 - oy))
        g.quadraticCurveTo(hx - u * 0.26, hy - u * (0.5 - oy), hx - u * 0.56, hy - u * (0.36 - oy))
        g.quadraticCurveTo(hx - u * 0.28, hy - u * (0.34 - oy), hx - u * 0.12, hy - u * (0.18 - oy))
        g.closePath()
        g.fill()
      }
      return
    case "antlers":
      g.lineWidth = u * 0.055
      for (const [ox, d] of [
        [-0.1, -1],
        [0.1, 1],
      ] as const) {
        g.beginPath()
        g.moveTo(hx + u * ox, hy - u * 0.24)
        g.lineTo(hx + u * (ox + d * 0.12), hy - u * 0.46)
        g.lineTo(hx + u * (ox + d * 0.09), hy - u * 0.66)
        g.moveTo(hx + u * (ox + d * 0.12), hy - u * 0.46)
        g.lineTo(hx + u * (ox + d * 0.28), hy - u * 0.58)
        g.moveTo(hx + u * (ox + d * 0.06), hy - u * 0.36)
        g.lineTo(hx + u * (ox - d * 0.05), hy - u * 0.5)
        g.stroke()
      }
      return
  }
}

function chin(g: G, kind: "beard" | "whiskers", hx: number, hy: number, u: number, t: number, look: DragonLook): void {
  const sway = Math.sin(t * 1.9) * u * 0.03
  if (kind === "beard") {
    g.fillStyle = mix(look.belly, "#ffffff", 0.5)
    g.beginPath()
    g.moveTo(hx + u * 0.02, hy + u * 0.18)
    g.quadraticCurveTo(hx + u * 0.02, hy + u * 0.5, hx + u * 0.16 + sway, hy + u * 0.66)
    g.quadraticCurveTo(hx + u * 0.3, hy + u * 0.44, hx + u * 0.32, hy + u * 0.17)
    g.closePath()
    g.fill()
    return
  }
  g.strokeStyle = mix(look.wing, "#ffffff", 0.3)
  g.lineCap = "round"
  g.lineWidth = Math.max(0.7, u * 0.035)
  g.beginPath()
  g.moveTo(hx + u * 0.36, hy + u * 0.08)
  g.quadraticCurveTo(hx + u * 0.6, hy + u * 0.02, hx + u * 0.66, hy + u * 0.32 + sway)
  g.moveTo(hx + u * 0.28, hy + u * 0.16)
  g.quadraticCurveTo(hx + u * 0.42, hy + u * 0.26, hx + u * 0.38, hy + u * 0.5 + sway)
  g.stroke()
}

function eyes(g: G, kind: Eyes, hx: number, hy: number, u: number, mood: Mood, blink: boolean, body: string): void {
  if (kind === "top") {
    // On top of the head, like a frog's.
    for (const ox of [0.1, -0.12]) {
      g.fillStyle = body
      g.beginPath()
      g.arc(hx + u * ox, hy - u * 0.27, u * 0.12, 0, Math.PI * 2)
      g.fill()
      eye(g, hx + u * ox, hy - u * 0.28, u * 0.085, mood, blink)
    }
    return
  }
  const near = kind === "big" ? 0.115 : 0.085
  const far = kind === "big" ? 0.095 : 0.07
  const closed = blink || mood === "happy" || mood === "sleep"
  if (kind === "dot" && !closed) {
    g.fillStyle = INK
    g.beginPath()
    g.arc(hx + u * 0.07, hy - u * 0.04, u * 0.045, 0, Math.PI * 2)
    g.arc(hx - u * 0.1, hy - u * 0.05, u * 0.04, 0, Math.PI * 2)
    g.fill()
    return
  }
  eye(g, hx + u * 0.06, hy - u * 0.04, u * near, mood, blink)
  eye(g, hx - u * 0.11, hy - u * 0.06, u * far, mood, blink)
  if (closed) return
  if (kind === "sleepy") {
    // Half shut.
    g.fillStyle = mix(body, INK, 0.12)
    g.beginPath()
    g.ellipse(hx + u * 0.06, hy - u * 0.05, u * near * 1.08, u * near * 1.25, 0, Math.PI, 0)
    g.ellipse(hx - u * 0.11, hy - u * 0.07, u * far * 1.08, u * far * 1.25, 0, Math.PI, 0)
    g.fill()
  } else if (kind === "slit") {
    // A bold brow over each.
    g.strokeStyle = INK
    g.lineCap = "round"
    g.lineWidth = u * 0.035
    g.beginPath()
    g.moveTo(hx - u * 0.02, hy - u * 0.17)
    g.lineTo(hx + u * 0.16, hy - u * 0.11)
    g.moveTo(hx - u * 0.19, hy - u * 0.16)
    g.lineTo(hx - u * 0.06, hy - u * 0.13)
    g.stroke()
  }
}

function wing(g: CanvasRenderingContext2D, s: number, x: number, y: number, flap: number, color: string, size: number): void {
  g.save()
  g.translate(x, y)
  g.rotate(-0.5 - flap)
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(-s * 0.12 * size, -s * 0.42 * size)
  g.quadraticCurveTo(-s * 0.3 * size, -s * 0.36 * size, -s * 0.42 * size, -s * 0.16 * size)
  g.quadraticCurveTo(-s * 0.3 * size, -s * 0.12 * size, -s * 0.32 * size, -s * 0.02 * size)
  g.quadraticCurveTo(-s * 0.16 * size, -s * 0.04 * size, 0, 0)
  g.fill()
  g.strokeStyle = withAlpha("#ffffff", 0.25)
  g.lineWidth = s * 0.015
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(-s * 0.26 * size, -s * 0.28 * size)
  g.stroke()
  g.restore()
}

function eye(g: CanvasRenderingContext2D, x: number, y: number, r: number, mood: Mood, blink: boolean): void {
  if (mood === "happy" || mood === "sleep" || blink) {
    g.strokeStyle = INK
    g.lineWidth = r * 0.38
    g.lineCap = "round"
    g.beginPath()
    if (mood === "happy") g.arc(x, y + r * 0.3, r * 0.75, Math.PI * 1.15, Math.PI * 1.85)
    else g.arc(x, y - r * 0.2, r * 0.7, Math.PI * 0.15, Math.PI * 0.85)
    g.stroke()
    return
  }
  const big = mood === "wow" ? 1.15 : 1
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.ellipse(x, y, r * big, r * 1.15 * big, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = INK
  g.beginPath()
  g.ellipse(x + r * 0.22, y + r * 0.08, r * 0.62, r * 0.78, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.arc(x + r * 0.42, y - r * 0.3, r * 0.26, 0, Math.PI * 2)
  g.fill()
}

function tailTip(g: CanvasRenderingContext2D, feature: Feature, x: number, y: number, s: number, t: number): void {
  switch (feature) {
    case "flame": {
      const k = 1 + Math.sin(t * 12) * 0.12
      g.fillStyle = "#ffb03a"
      g.beginPath()
      g.ellipse(x, y - s * 0.05 * k, s * 0.07, s * 0.11 * k, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#fff0a0"
      g.beginPath()
      g.ellipse(x, y - s * 0.03, s * 0.035, s * 0.06 * k, 0, 0, Math.PI * 2)
      g.fill()
      break
    }
    case "leaf":
      g.fillStyle = "#8fe07a"
      g.beginPath()
      g.ellipse(x + s * 0.04, y - s * 0.04, s * 0.09, s * 0.045, -0.7, 0, Math.PI * 2)
      g.fill()
      break
    case "bolt":
    case "storm":
      g.fillStyle = "#ffe36a"
      g.beginPath()
      g.moveTo(x, y - s * 0.14)
      g.lineTo(x + s * 0.06, y - s * 0.04)
      g.lineTo(x + s * 0.01, y - s * 0.04)
      g.lineTo(x + s * 0.05, y + s * 0.06)
      g.lineTo(x - s * 0.05, y - s * 0.06)
      g.lineTo(x, y - s * 0.06)
      g.closePath()
      g.fill()
      break
    case "star":
    case "gem":
      star(g, x, y - s * 0.03, s * 0.08, feature === "gem" ? "#ffffff" : "#ffe36a")
      break
    case "crystal":
      g.fillStyle = "#e6fbff"
      g.beginPath()
      g.moveTo(x, y - s * 0.14)
      g.lineTo(x + s * 0.05, y - s * 0.02)
      g.lineTo(x, y + s * 0.03)
      g.lineTo(x - s * 0.05, y - s * 0.02)
      g.closePath()
      g.fill()
      break
    case "fin":
    case "sand":
    case "flower":
      g.fillStyle = feature === "flower" ? "#fff0a0" : feature === "fin" ? "#ffd0de" : "#fff0c4"
      g.beginPath()
      g.arc(x, y - s * 0.02, s * 0.05, 0, Math.PI * 2)
      g.fill()
      break
    default:
      break
  }
}

function headFeature(g: CanvasRenderingContext2D, look: DragonLook, hx: number, hy: number, s: number, t: number): void {
  switch (look.feature) {
    case "leaf":
      g.fillStyle = "#8fe07a"
      g.beginPath()
      g.ellipse(hx - s * 0.02, hy - s * 0.33, s * 0.11, s * 0.05, -0.4, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = "#4f9a48"
      g.lineWidth = s * 0.012
      g.beginPath()
      g.moveTo(hx - s * 0.12, hy - s * 0.29)
      g.lineTo(hx + s * 0.08, hy - s * 0.37)
      g.stroke()
      break
    case "fin":
      g.fillStyle = mix(look.body, "#ffffff", 0.35)
      g.beginPath()
      g.moveTo(hx - s * 0.24, hy - s * 0.08)
      g.quadraticCurveTo(hx - s * 0.36, hy - s * 0.2, hx - s * 0.3, hy - s * 0.3)
      g.quadraticCurveTo(hx - s * 0.22, hy - s * 0.18, hx - s * 0.14, hy - s * 0.22)
      g.closePath()
      g.fill()
      break
    case "flower":
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + t * 0.3
        g.fillStyle = "#ffffff"
        g.beginPath()
        g.arc(hx - s * 0.12 + Math.cos(a) * s * 0.06, hy - s * 0.27 + Math.sin(a) * s * 0.06, s * 0.045, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = "#ffd23a"
      g.beginPath()
      g.arc(hx - s * 0.12, hy - s * 0.27, s * 0.04, 0, Math.PI * 2)
      g.fill()
      break
    case "crown":
      g.fillStyle = "#ffd23a"
      g.beginPath()
      g.moveTo(hx - s * 0.12, hy - s * 0.26)
      g.lineTo(hx - s * 0.14, hy - s * 0.42)
      g.lineTo(hx - s * 0.06, hy - s * 0.33)
      g.lineTo(hx + s * 0.01, hy - s * 0.45)
      g.lineTo(hx + s * 0.07, hy - s * 0.33)
      g.lineTo(hx + s * 0.14, hy - s * 0.41)
      g.lineTo(hx + s * 0.12, hy - s * 0.25)
      g.closePath()
      g.fill()
      g.fillStyle = "#ff5a7a"
      g.beginPath()
      g.arc(hx, hy - s * 0.31, s * 0.025, 0, Math.PI * 2)
      g.fill()
      break
    case "halo":
      g.strokeStyle = "#fff3b0"
      g.lineWidth = s * 0.035
      g.globalAlpha = 0.85 + Math.sin(t * 3) * 0.15
      g.beginPath()
      g.ellipse(hx, hy - s * 0.45, s * 0.17, s * 0.05, 0, 0, Math.PI * 2)
      g.stroke()
      g.globalAlpha = 1
      break
    case "gem":
      g.fillStyle = "#ff4f7a"
      g.beginPath()
      g.moveTo(hx, hy - s * 0.24)
      g.lineTo(hx + s * 0.05, hy - s * 0.17)
      g.lineTo(hx, hy - s * 0.1)
      g.lineTo(hx - s * 0.05, hy - s * 0.17)
      g.closePath()
      g.fill()
      break
    case "storm":
      g.fillStyle = "#5a5280"
      for (const [cx, r] of [
        [-0.1, 0.09],
        [0.04, 0.11],
        [0.16, 0.08],
      ] as const) {
        g.beginPath()
        g.arc(hx + s * cx, hy - s * 0.45, s * r, 0, Math.PI * 2)
        g.fill()
      }
      break
    case "fluff":
      g.fillStyle = "#ffffff"
      for (const [cx, cy] of [
        [-0.08, -0.3],
        [0.02, -0.34],
        [0.1, -0.29],
      ] as const) {
        g.beginPath()
        g.arc(hx + s * cx, hy + s * cy, s * 0.07, 0, Math.PI * 2)
        g.fill()
      }
      break
    case "rainbow":
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = RAINBOW[i * 2] as string
        g.lineWidth = s * 0.03
        g.beginPath()
        g.arc(hx - s * 0.05, hy - s * 0.2, s * (0.16 - i * 0.035), Math.PI * 1.1, Math.PI * 1.9)
        g.stroke()
      }
      break
    default:
      break
  }
}

export function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 === 0 ? r : r * 0.45
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
}
