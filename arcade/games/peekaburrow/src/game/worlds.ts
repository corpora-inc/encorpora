// What makes each of the eight worlds a place of its own: its light and its
// ground, what its doorways are built of, what grows along its ledges, and
// what drifts by. A look for the hills from the shelf is laid over it, and
// the place shows through.

import { blob, box, dark, type G, INK, leaf, mix, oval, poly, seg } from "../art/pen.ts"
import type { Look } from "../core/hills.ts"

export type Palette = {
  readonly sky: readonly [string, string]
  readonly orb: string
  readonly far: readonly [string, string]
  /** Grass, from the top terrace to the bottom. */
  readonly grass: readonly [string, string]
  readonly lip: string
  readonly earth: string
  readonly tree: string
  readonly blooms: readonly string[]
  readonly extra?: "snow" | "aurora" | "petals"
}

/** By day. Dandelion Down is the plain green one. */
const DAY: Record<Exclude<Look, "meadow">, Palette> = {
  // Hedges and dusk-purple earth.
  bramble: { sky: ["#c7b3e8", "#ffe9dc"], orb: "#fff3c4", far: ["#b7a6cf", "#94a892"], grass: ["#97b26a", "#4c6a52"], lip: "#c6d58a", earth: "#6a3d58", tree: "#436a4f", blooms: ["#ffffff", "#d58ad0", "#7a4aa6"] },
  // Dry gold grass under a big blue sky.
  ridge: { sky: ["#5fb0ea", "#eef9ff"], orb: "#fffbe0", far: ["#c3d6bd", "#c8b98a"], grass: ["#ecd583", "#a98d48"], lip: "#fbf0b4", earth: "#8a623c", tree: "#4c8a74", blooms: ["#ffffff", "#f0705a", "#5a86c9"] },
  // Ferns and still water, always a little late in the day.
  hollow: { sky: ["#6c78b8", "#f3c0a4"], orb: "#ffe9b0", far: ["#7f88b4", "#4f7f8c"], grass: ["#5fa996", "#245a68"], lip: "#a2dcc0", earth: "#4b4058", tree: "#2f6f68", blooms: ["#ffe9a6", "#a8e6ff", "#ff9ec2"] },
  // Warm steps of clay, planted along the edge.
  terrace: { sky: ["#ffcf8a", "#fff4dc"], orb: "#fff8d8", far: ["#ecc79a", "#c9a27c"], grass: ["#dc9a66", "#9a5844"], lip: "#a9cf6c", earth: "#8a4636", tree: "#6f9a3f", blooms: ["#fff3dc", "#e2453a", "#ffd84a"] },
  // Heather and mist.
  moor: { sky: ["#b4c0cc", "#f1ece6"], orb: "#fffdf0", far: ["#c0bccb", "#a49db4"], grass: ["#b48fba", "#5f5676"], lip: "#dcc2de", earth: "#574a58", tree: "#6a7a5c", blooms: ["#ffffff", "#e6a0d6", "#ffd84a"] },
  // Slate, with the sun going down behind it.
  fell: { sky: ["#f0785c", "#ffdc9a"], orb: "#fff0b0", far: ["#c98a86", "#8d7690"], grass: ["#98a2bc", "#4a5070"], lip: "#d3d9e8", earth: "#4c4358", tree: "#5c6480", blooms: ["#ffd84a", "#ffffff", "#f0705a"] },
  // High up: thin grass, white edges, nothing above but sky.
  crest: { sky: ["#3f94e2", "#e4f6ff"], orb: "#fffef0", far: ["#dcecf6", "#b5d4e4"], grass: ["#c6e6d2", "#5f9fae"], lip: "#ffffff", earth: "#6c6a7c", tree: "#3f8f8a", blooms: ["#ffffff", "#e2585a", "#ffd84a"] },
}
/** The same place at night: its own colors, low, under a dark sky. */
const nightOf = (p: Palette): Palette => ({
  ...p,
  sky: [mix(p.sky[0], "#12143a", 0.8), mix(p.sky[1], "#4a3a78", 0.72)],
  orb: "#fff3c9",
  far: [mix(p.far[0], "#2c2c5c", 0.7), mix(p.far[1], "#26345c", 0.68)],
  grass: [mix(p.grass[0], "#1c2650", 0.45), mix(p.grass[1], "#161c40", 0.52)],
  lip: mix(p.lip, "#2a3a62", 0.42),
  earth: mix(p.earth, "#1c1836", 0.5),
  tree: mix(p.tree, "#182448", 0.45),
})
const NIGHT = Object.fromEntries(Object.entries(DAY).map(([look, p]) => [look, nightOf(p)])) as Record<Exclude<Look, "meadow">, Palette>

/** A world's own colors; `null` for the meadow, which wears the green as it is. */
export const worldPalette = (look: Look, dark: boolean): Palette | null => (look === "meadow" ? null : (dark ? NIGHT : DAY)[look])

const blend = (a: readonly [string, string], b: readonly [string, string], t: number) => [mix(a[0], b[0], t), mix(a[1], b[1], t)] as const
/** A look from the shelf, with the place showing through. */
export const laidOver = (skin: Palette, world: Palette): Palette => ({ ...skin, sky: blend(skin.sky, world.sky, 0.2), far: blend(skin.far, world.far, 0.4), grass: blend(skin.grass, world.grass, 0.28), earth: mix(skin.earth, world.earth, 0.6), tree: mix(skin.tree, world.tree, 0.4) })

// ─── Doorways ────────────────────────────────────────────────────────────────

/** `n` places round a doorway, from the left foot up and over to the right one: where, and which way is out. */
function round(x: number, y: number, w: number, h: number, n: number): { x: number; y: number; turn: number; t: number }[] {
  const r = w / 2
  const k = Math.min(r, h * 0.52)
  const side = h - k
  const bow = (Math.PI * (r + k)) / 2
  const all = side * 2 + bow
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1)
    const at = t * all
    if (at < side) return { x: x - r, y: y + h / 2 - at, turn: -Math.PI / 2, t }
    if (at > side + bow) return { x: x + r, y: y + h / 2 - (all - at), turn: Math.PI / 2, t }
    const a = Math.PI + ((at - side) / bow) * Math.PI
    return { x: x + Math.cos(a) * r, y: y - h / 2 + k + Math.sin(a) * k, turn: a + Math.PI / 2, t }
  })
}

/** What this world builds its doorways of, over the plain ring of earth. The door covers all that is inside. */
export function doorway(g: G, look: Look, x: number, y: number, w: number, h: number, p: Palette, night: boolean): void {
  if (look === "meadow") return
  const line = Math.max(0.8, w * 0.018)
  const thick = w * 0.1
  const each = (n: number, out: number, draw: (i: number, t: number) => unknown) => {
    for (const [i, at] of round(x, y - w * 0.015, w * (1 + out), h + w * out * 0.8, n).entries()) {
      g.save()
      g.translate(at.x, at.y)
      g.rotate(at.turn)
      draw(i, at.t)
      g.restore()
    }
  }
  const tone = (c: string) => (night ? mix(c, "#1c1a3c", 0.4) : c)
  if (look === "bramble") {
    // Woven thorn, with fruit.
    const vine = tone("#5a3a4c")
    for (const lean of [-1, 1]) each(17, 0.1, (i) => seg(g, -w * 0.075, lean * (i % 2 ? 1 : -1) * thick * 0.32, w * 0.075, -lean * (i % 2 ? 1 : -1) * thick * 0.32, w * 0.035, vine))
    each(9, 0.15, (i) => {
      if (i % 2) leaf(g, 0, 0, w * 0.13, w * 0.05, -1.2, p.tree, 0)
      else oval(g, 0, 0, w * 0.04, w * 0.04, tone("#7a3f9e"), line)
    })
  } else if (look === "ridge") {
    // Lashed poles, and a streamer that shows the wind.
    each(15, 0.1, (i) => box(g, -w * 0.075, -thick * 0.5, w * 0.13, thick, w * 0.02, tone(i % 2 ? "#c79a5c" : "#a97a42"), line))
    each(1, 0.24, () => {
      seg(g, 0, w * 0.06, 0, -w * 0.09, w * 0.025, INK)
      poly(g, [[0, -w * 0.1], [w * 0.2, -w * 0.05], [0, 0]], "#f0705a", line)
    })
  } else if (look === "hollow") {
    // Dark round stones, and a lamp over the door.
    each(13, 0.1, (i) => oval(g, 0, 0, w * 0.075, thick * 0.55, tone(i % 2 ? "#6f7a9a" : "#5a6486"), line))
    each(1, 0.2, () => {
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.3)
      glow.addColorStop(0, "rgba(255,214,120,0.6)")
      glow.addColorStop(1, "rgba(255,190,90,0)")
      g.fillStyle = glow
      g.fillRect(-w * 0.3, -w * 0.3, w * 0.6, w * 0.6)
      box(g, -w * 0.055, -w * 0.075, w * 0.11, w * 0.14, w * 0.03, "#ffe08a", line * 1.4)
    })
  } else if (look === "terrace") {
    // Bricks on end.
    each(19, 0.1, (i) => box(g, -w * 0.055, -thick * 0.55, w * 0.105, thick * 1.1, w * 0.012, tone(["#d9764e", "#c25f40", "#e88f62"][i % 3] as string), line))
  } else if (look === "moor") {
    // Boulders, no two alike.
    each(10, 0.12, (i) => {
      const s = 0.8 + ((i * 7) % 5) * 0.11
      blob(g, [[-w * 0.1 * s, thick * 0.5], [-w * 0.08 * s, -thick * 0.45 * s], [w * 0.03, -thick * 0.68 * s], [w * 0.1 * s, -thick * 0.2], [w * 0.09 * s, thick * 0.5]], tone(i % 2 ? "#aaa4ac" : "#c4bdc0"), line)
    })
  } else if (look === "fell") {
    // Thin slates on edge, and one great stone across the top.
    each(23, 0.09, (i) => box(g, -w * 0.045, -thick * (i % 2 ? 0.42 : 0.6), w * 0.07, thick, w * 0.008, tone(i % 2 ? "#5d6684" : "#7b86a6"), line))
    each(1, 0.14, () => poly(g, [[-w * 0.26, w * 0.05], [-w * 0.2, -w * 0.08], [w * 0.21, -w * 0.09], [w * 0.27, w * 0.05]], tone("#8d97b4"), line * 1.4))
  } else {
    // White boards, and a string of small flags.
    each(15, 0.1, () => box(g, -w * 0.075, -thick * 0.45, w * 0.14, thick * 0.9, w * 0.015, night ? "#b9c6dc" : "#ffffff", line))
    // Over the arch only: down the sides they would meet the next door's.
    each(17, 0.19, (i, t) => t > 0.3 && t < 0.7 && poly(g, [[-w * 0.04, -w * 0.02], [w * 0.04, -w * 0.02], [0, -w * 0.09]], ["#e2585a", "#ffd84a", "#4f9fe0"][i % 3] as string, line))
  }
}

// ─── Ledges ──────────────────────────────────────────────────────────────────

/** What stands along a ledge, about `s` tall. `r` is chance, 0 to 1. False: grass, as in the meadow. */
export function ledge(g: G, look: Look, x: number, y: number, s: number, p: Palette, r: number): boolean {
  const thin = Math.max(0.8, s * 0.1)
  if (look === "bramble") {
    // An arching shoot with a thorn or two.
    g.strokeStyle = dark(p.tree, 0.1)
    g.lineWidth = Math.max(1.2, s * 0.17)
    g.lineCap = "round"
    g.beginPath()
    g.moveTo(x - s * 0.8, y)
    g.quadraticCurveTo(x, y - s * (1.4 + r), x + s * 0.9, y)
    g.stroke()
    if (r > 0.4) oval(g, x, y - s * (0.75 + r * 0.45), s * 0.24, s * 0.24, "#7a3f9e", thin * 0.6)
  } else if (look === "ridge") {
    // Long grass, all leaning one way.
    g.strokeStyle = mix(p.lip, p.grass[1], r * 0.6)
    g.lineWidth = Math.max(1, s * 0.13)
    g.lineCap = "round"
    g.beginPath()
    for (const [dx, k] of [[-0.4, 1], [0, 1.5], [0.4, 1.15]] as const) {
      g.moveTo(x + dx * s, y)
      g.quadraticCurveTo(x + dx * s + s * 0.1, y - s * k * 0.8, x + dx * s + s * 1.1, y - s * k)
    }
    g.stroke()
  } else if (look === "hollow") {
    // A fern, or a pale cap that glows.
    if (r < 0.62) for (const a of [-2.4, -1.95, -1.57, -1.2, -0.75]) leaf(g, x, y + 1, s * 1.35, s * 0.24, a, mix(p.tree, p.lip, r * 0.7), 0)
    else {
      seg(g, x, y, x, y - s * 0.6, Math.max(1, s * 0.16), "#e8f6ea")
      g.fillStyle = "#bdf3e2"
      g.beginPath()
      g.ellipse(x, y - s * 0.6, s * 0.46, s * 0.4, 0, Math.PI, 0)
      g.fill()
    }
  } else if (look === "terrace") {
    // A coping stone, or something green hanging over it.
    if (r < 0.55) box(g, x - s * 0.8, y - s * 0.34, s * 1.6, s * 0.5, s * 0.1, mix(p.earth, "#ffd9b0", 0.55), thin * 0.7)
    else for (const dx of [-0.6, -0.1, 0.4]) leaf(g, x + dx * s, y - s * 0.1, s * (0.8 + r * 0.4), s * 0.22, 1.2 + dx * 0.5, p.tree, 0)
  } else if (look === "moor") {
    // Heather: a cushion of small bells.
    for (let i = 0; i < 6; i++) oval(g, x + (i - 2.5) * s * 0.34, y - s * (0.2 + ((i * 5 + Math.floor(r * 9)) % 4) * 0.2), s * 0.21, s * 0.17, i % 2 ? "#d58ad0" : mix(p.lip, "#8a4f9a", 0.35), 0)
  } else if (look === "fell") {
    // Slates, stood on edge.
    for (const [dx, k] of [[-0.5, 0.7], [0, 1.1], [0.42, 0.55]] as const) poly(g, [[x + dx * s - s * 0.22, y + 1], [x + dx * s - s * 0.1, y - s * k], [x + dx * s + s * 0.16, y - s * k * 0.85], [x + dx * s + s * 0.24, y + 1]], mix(p.lip, p.grass[1], 0.25 + r * 0.5), thin * 0.6)
  } else if (look === "crest") {
    // Snow that has not gone.
    g.fillStyle = "rgba(255,255,255,0.92)"
    g.beginPath()
    g.ellipse(x, y + s * 0.04, s * (1.1 + r * 1.3), s * (0.26 + r * 0.14), 0, 0, Math.PI * 2)
    g.fill()
  } else return false
  return true
}

// ─── What drifts by ──────────────────────────────────────────────────────────

export type Drift = {
  readonly kind: "seed" | "leaf" | "straw" | "firefly" | "butterflies" | "mist" | "flake"
  /** Seconds between one and the next. */
  readonly every: number
}
export const DRIFTS: Readonly<Record<Look, Drift>> = {
  meadow: { kind: "seed", every: 1.3 },
  bramble: { kind: "leaf", every: 1.7 },
  ridge: { kind: "straw", every: 0.7 },
  hollow: { kind: "firefly", every: 0.8 },
  terrace: { kind: "butterflies", every: 3.4 },
  moor: { kind: "mist", every: 2.6 },
  fell: { kind: "leaf", every: 2.6 },
  crest: { kind: "flake", every: 0.5 },
}
