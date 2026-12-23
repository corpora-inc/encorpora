// A won game's last moment. All fifty-two cards leave their piles, take a
// shape together, turn into something of the forest and go: leaves in a whirl,
// fireflies, a flower, a flock, or stars in the shape of a hedgehog.
// `pose` is a plain function of time, so a pause holds it and a tap ends it.
// And of the win's own `seed`: which pile sets off first, which card goes where,
// which way they turn and lean, and which form the shape takes, so no two wins look alike.

import { Rng } from "../core/rng.ts"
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

/** Steps that visit all fifty-two places once. */
const STRIDES = Array.from({ length: 26 }, (_, i) => 2 * i + 1).filter((n) => n % 13 !== 0)
export const FORMS = 3

/** What a win's seed says of its finale. */
export function twist(seed: number): { readonly hand: 1 | -1; readonly form: number; readonly stride: number; readonly shift: number; readonly first: number; readonly lean: number } {
  const luck = new Rng(seed)
  return { hand: luck.int(2) ? -1 : 1, form: luck.int(FORMS), stride: STRIDES[luck.int(STRIDES.length)] as number, shift: luck.int(52), first: luck.int(4), lean: (luck.next() - 0.5) * 0.5 }
}

function shape(kind: FlourishKind, form: number, i: number, t: number): readonly [number, number] {
  const round = (i / 52) * Math.PI * 2
  if (kind === "fireflies") {
    // Rings within rings; a clover; a long wave of lanterns.
    if (form === 1) {
      const r = 0.36 + 0.6 * Math.abs(Math.sin(round * 1.5))
      return [Math.cos(round + t * 0.6) * r, Math.sin(round + t * 0.6) * r]
    }
    if (form === 2) {
      const row = i % 2
      const x = -1 + (i + 0.5) / 26
      return [x, (row ? 0.3 : -0.3) + Math.sin(x * 4 + t * 2.2 + row * 1.6) * 0.34]
    }
    const ring = i % 3
    const a = round + t * (ring === 1 ? -0.9 : 0.9)
    const r = 0.42 + ring * 0.29
    return [Math.cos(a) * r, Math.sin(a) * r * 0.94]
  }
  if (kind === "petals") {
    // Five petals, eight, or six with a ring at the heart.
    if (form === 2 && i % 4 === 0) return [Math.cos(round - t * 0.5) * 0.2, Math.sin(round - t * 0.5) * 0.2]
    const r = 0.24 + 0.76 * Math.abs(Math.cos(round * ([2.5, 4, 3][form] as number)))
    return [Math.cos(round + t * 0.35) * r, Math.sin(round + t * 0.35) * r]
  }
  if (kind === "birds") {
    // One long skein, two short ones, or a crescent.
    // Each in three ranks, so a bird is a bird and not a line of them.
    const side = i % 2 ? 1 : -1
    if (form === 1) {
      const right = i % 4 >= 2
      const n = Math.floor(i / 4)
      const k = (Math.floor(n / 3) + 0.5) / 5
      return [side * k * 0.5 + (right ? 0.46 : -0.46), k * 0.42 + (n % 3) * 0.27 - (right ? 0.75 : 0.2) + Math.sin(t * 5 + k * 7) * 0.05]
    }
    const n = Math.floor(i / 2)
    const k = (Math.floor(n / 3) + 0.5) / 9
    if (form === 2) return [side * Math.sin(k * 1.9), 0.3 - Math.cos(k * 1.9) * 0.9 + (n % 3) * 0.24 + Math.sin(t * 5 + k * 7) * 0.04]
    return [side * k * 0.98, k * 0.7 - 0.6 + (n % 3) * 0.28 + Math.sin(t * 5 + k * 7) * 0.05]
  }
  if (kind === "stars") {
    // Always the hedgehog: standing, breathing in, or trotting.
    const [x, y] = hedgehog(i)
    if (form === 1) return [x * (1 + Math.sin(t * 3) * 0.07), y * (1 + Math.sin(t * 3) * 0.07)]
    return [x, y - (form === 2 ? Math.abs(Math.sin(t * 6)) * 0.1 : 0)]
  }
  // A whirl; one with three arms; a ring that turns over like an eight.
  if (form === 1) {
    const out = (Math.floor(i / 3) + 1) / 18
    const a = (i % 3) * ((Math.PI * 2) / 3) + out * 3.1 + t * 1.5
    return [Math.cos(a) * out, Math.sin(a) * out]
  }
  if (form === 2) {
    const a = round + t * 1.1
    return [Math.sin(a) * (0.94 + (i % 2) * 0.1), Math.sin(a * 2) * (0.5 + (i % 2) * 0.14)]
  }
  const a = i * 2.39996 + t * 1.5
  const r = Math.sqrt((i + 1) / 52)
  return [Math.cos(a) * r, Math.sin(a) * r]
}

/** Where card `i` is `t` seconds in, from its pile at (fx, fy). */
export function pose(kind: FlourishKind, i: number, t: number, fx: number, fy: number, W: number, H: number, seed = 0): Pose {
  const { hand, form, stride, shift, first, lean } = twist(seed)
  const cx = W / 2
  const cy = H * 0.46
  const R = Math.min(W * 0.42, H * 0.36)
  // The piles set off one after another, a different one first each time.
  const nth = ((Math.floor(i / 13) + first) % 4) * 13 + (i % 13)
  const out = smooth((t - nth * 0.011) / 0.8)
  const [mx, my] = shape(kind, form, (i * stride + shift) % 52, t)
  const sx = (mx * Math.cos(lean) - my * Math.sin(lean)) * hand
  const sy = mx * Math.sin(lean) + my * Math.cos(lean)
  const gx = cx + sx * R
  const gy = cy + sy * R
  // An arc on the way out, so they fan rather than slide.
  const bow = Math.sin(out * Math.PI) * R * 0.35
  let x = fx + (gx - fx) * out + bow * (i % 2 ? 0.5 : -0.5)
  let y = fy + (gy - fy) * out - bow
  let turn = kind === "stars" ? 0 : out * (i % 2 ? 1 : -1) * 0.5 + (kind === "leaves" ? t * (1.2 + (i % 5) * 0.2) * out * hand : 0)
  const thing = smooth((t - 1.05 - (i % 13) * 0.024) / 0.34)
  const go = Math.max(0, t - 2.05 - (i % 7) * 0.03)
  let alpha = 1
  let scale = 1 - out * 0.45
  if (go > 0) {
    if (kind === "leaves") {
      x += Math.sin(go * 5 + i) * 22 + go * go * W * 0.22 * hand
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
      x -= go * go * W * 0.75 * hand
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
