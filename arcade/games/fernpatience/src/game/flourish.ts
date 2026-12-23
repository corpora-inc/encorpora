// A won game's last moment. All fifty-two cards leave their piles, take a
// shape together, turn into something of the forest and go: leaves in a whirl,
// fireflies, a flower, a flock, or stars in the shape of a hedgehog.
// `pose` is a plain function of time, so a pause holds it and a tap ends it.

import { fallen } from "./scenery.ts"
import { type G, litInk } from "./suits.ts"

export type FlourishKind = "leaves" | "fireflies" | "petals" | "birds" | "stars"

export const FLOURISH_SECONDS = 3.1

export type Pose = { x: number; y: number; turn: number; scale: number; /** 0 a card, 1 what it became. */ thing: number; alpha: number }

const clamp = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}

/** The hedgehog in stars: prickles, a snout, feet and an eye, in a box -1..1. */
export function hedgehog(i: number): readonly [number, number] {
  if (i < 32) {
    const a = Math.PI * (1.02 + (i / 31) * 1.06)
    const r = i % 2 ? 1 : 0.76
    return [0.14 + Math.cos(a) * r * 0.86, 0.18 + Math.sin(a) * r * 0.86]
  }
  if (i < 42) {
    const t = (i - 32) / 9
    // Brow, snout, chin.
    const p = t < 0.55 ? ([-0.5 - t * 0.95, -0.05 + t * 0.55] as const) : ([-1.02 + (t - 0.55) * 1.2, 0.26 + (t - 0.55) * 0.55] as const)
    return p
  }
  if (i < 51) return [-0.42 + ((i - 42) / 8) * 1.28, 0.5 + ((i - 42) % 3 === 1 ? 0.1 : 0)]
  return [-0.56, 0.1]
}

function shape(kind: FlourishKind, i: number, t: number): readonly [number, number] {
  if (kind === "fireflies") {
    const ring = i % 3
    const a = (i / 52) * Math.PI * 2 + t * (ring === 1 ? -0.9 : 0.9)
    const r = 0.42 + ring * 0.29
    return [Math.cos(a) * r, Math.sin(a) * r * 0.94]
  }
  if (kind === "petals") {
    const a = (i / 52) * Math.PI * 2
    const r = 0.24 + 0.76 * Math.abs(Math.cos(a * 2.5))
    return [Math.cos(a + t * 0.35) * r, Math.sin(a + t * 0.35) * r]
  }
  if (kind === "birds") {
    const side = i % 2 ? 1 : -1
    const k = Math.floor(i / 2) / 26
    return [side * k * 0.98, k * 0.8 - 0.42 + Math.sin(t * 5 + k * 7) * 0.05]
  }
  if (kind === "stars") return hedgehog(i)
  const a = i * 2.39996 + t * 1.5
  const r = Math.sqrt((i + 1) / 52)
  return [Math.cos(a) * r, Math.sin(a) * r]
}

/** Where card `i` is `t` seconds in, from its pile at (fx, fy). */
export function pose(kind: FlourishKind, i: number, t: number, fx: number, fy: number, W: number, H: number): Pose {
  const cx = W / 2
  const cy = H * 0.46
  const R = Math.min(W * 0.42, H * 0.36)
  const out = smooth((t - i * 0.011) / 0.8)
  const [sx, sy] = shape(kind, i, t)
  const gx = cx + sx * R
  const gy = cy + sy * R
  // An arc on the way out, so they fan rather than slide.
  const bow = Math.sin(out * Math.PI) * R * 0.35
  let x = fx + (gx - fx) * out + bow * (i % 2 ? 0.5 : -0.5)
  let y = fy + (gy - fy) * out - bow
  let turn = kind === "stars" ? 0 : out * (i % 2 ? 1 : -1) * 0.5 + (kind === "leaves" ? t * (1.2 + (i % 5) * 0.2) * out : 0)
  const thing = smooth((t - 1.05 - (i % 13) * 0.024) / 0.34)
  const go = Math.max(0, t - 2.05 - (i % 7) * 0.03)
  let alpha = 1
  let scale = 1 - out * 0.45
  if (go > 0) {
    if (kind === "leaves") {
      x += Math.sin(go * 5 + i) * 22 + go * go * W * 0.22
      y += go * go * H * 0.62
      turn += go * 3
    } else if (kind === "fireflies") {
      x += Math.sin(go * 4 + i * 1.7) * 26
      y -= go * go * H * 0.7
    } else if (kind === "petals") {
      x += sx * R * go * go * 1.9
      y += sy * R * go * go * 1.9 + go * go * H * 0.18
      turn += go * 2
    } else if (kind === "birds") {
      x -= go * go * W * 0.75
      y -= go * go * H * 0.7
      scale *= 1 - Math.min(0.4, go * 0.4)
    } else scale *= 1 + Math.sin(go * 8 + i) * 0.16
    alpha = clamp(1.05 - go * 1.05)
  }
  return { x, y, turn, scale, thing, alpha }
}

/** What a card became, `size` across, at the origin. */
export function drawThing(g: G, kind: FlourishKind, i: number, size: number, t: number): void {
  const suit = i % 4
  if (kind === "leaves") {
    fallen(g, 0, 0, size * 0.5, 0, ["#d9472f", "#4f9a4c", "#eda435", "#c9742c"][suit] as string)
    return
  }
  if (kind === "fireflies") {
    const pulse = 0.65 + 0.35 * Math.sin(t * 9 + i)
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, size * 0.75)
    glow.addColorStop(0, `rgba(255, 252, 205, ${pulse})`)
    glow.addColorStop(0.25, `rgba(255, 224, 104, ${pulse * 0.85})`)
    glow.addColorStop(1, "rgba(255, 210, 80, 0)")
    g.fillStyle = glow
    g.fillRect(-size, -size, size * 2, size * 2)
    return
  }
  if (kind === "petals") {
    g.fillStyle = ["#ff8fb0", "#ffd0df", "#ffb347", "#fff0c9"][suit] as string
    g.beginPath()
    g.moveTo(0, size * 0.5)
    g.bezierCurveTo(size * 0.6, 0, size * 0.32, -size * 0.55, 0, -size * 0.38)
    g.bezierCurveTo(-size * 0.32, -size * 0.55, -size * 0.6, 0, 0, size * 0.5)
    g.fill()
    return
  }
  if (kind === "birds") {
    const flap = Math.sin(t * 15 + i * 0.7)
    g.fillStyle = litInk(suit)
    g.beginPath()
    g.moveTo(-size * 0.5, 0)
    g.quadraticCurveTo(-size * 0.1, -size * 0.14, size * 0.42, size * 0.02)
    g.quadraticCurveTo(0, size * 0.2, -size * 0.5, 0)
    g.fill()
    g.beginPath()
    g.moveTo(-size * 0.12, 0)
    g.quadraticCurveTo(size * 0.02, -size * 0.6 * flap, size * 0.36, -size * 0.66 * flap)
    g.quadraticCurveTo(size * 0.24, -size * 0.1 * flap, size * 0.2, 0)
    g.fill()
    return
  }
  const glow = 0.75 + 0.25 * Math.sin(t * 7 + i * 1.3)
  g.fillStyle = "#fff0ad"
  g.globalAlpha *= glow
  g.beginPath()
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 - Math.PI / 2
    const r = size * (k % 2 ? 0.2 : 0.46)
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  g.fill()
}
