// What is drawn: a bakery in the sky. One hand: everything has a plum outline
// of one weight and a lit side at the top left. Every kind of block has an
// outline of its own, so it can be told without its color.

import type { Kind, Sprinkle } from "../core/bakes.ts"
import type { Act, Extra } from "./acts.ts"

export type G = CanvasRenderingContext2D
export const INK = "#43233a"
const TAU = Math.PI * 2

const path = (g: G, points: readonly (readonly [number, number])[], close = true) => {
  g.beginPath()
  points.forEach(([x, y], i) => {
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  })
  if (close) g.closePath()
}
const paint = (g: G, fill: string, line = 0.7) => {
  g.fillStyle = fill
  g.fill()
  if (line > 0) {
    g.strokeStyle = INK
    g.lineWidth = line
    g.lineJoin = g.lineCap = "round"
    g.stroke()
  }
}
const dot = (g: G, x: number, y: number, r: number, fill: string, line = 0) => {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  paint(g, fill, line)
}
const stroke = (g: G, color: string, width: number, ...points: readonly (readonly [number, number])[]) => {
  path(g, points, false)
  g.strokeStyle = color
  g.lineWidth = width
  g.lineCap = g.lineJoin = "round"
  g.stroke()
}

// ─── Blocks, round 0, 0: drawn 10 wide and 6 tall, and stood up to 7 (`TALL`) ──────────────────────────────────

/** What flies when one breaks. */
export const CRUMB: Readonly<Record<Kind, readonly [string, string]>> = { b: ["#eeb25c", "#c97f35"], c: ["#fbe9b8", "#d9b877"], i: ["#e6fbff", "#9fdcf0"], j: ["#f6cf8f", "#d8304f"], p: ["#ff8fc0", "#fff0f7"], k: ["#fff4e4", "#8c4f34"], O: ["#c9d3dc", "#ffb04a"], T: ["#dfe8ee", "#9fb1bf"] }

export const TALL = 7 / 6
export function drawBlock(g: G, kind: Kind, hits: number, seed: number, t: number): void {
  switch (kind) {
    case "b": {
      // A biscuit: a scalloped edge and pricked holes.
      g.beginPath()
      const n = 14
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU
        const b = ((i + 1) / n) * TAU
        const m = (a + b) / 2
        const at = (q: number, r: number): [number, number] => {
          // Between an oval and an oblong.
          const c = Math.cos(q)
          const s = Math.sin(q)
          return [Math.sign(c) * Math.abs(c) ** 0.55 * 4.35 * r, Math.sign(s) * Math.abs(s) ** 0.55 * 2.4 * r]
        }
        if (i === 0) g.moveTo(...at(a, 1))
        g.quadraticCurveTo(...at(m, 1.16), ...at(b, 1))
      }
      g.closePath()
      paint(g, "#eeb25c")
      stroke(g, "#ffd993", 0.6, [-3.4, -1.5], [2, -1.7])
      for (const x of [-2, 0, 2]) dot(g, x + ((seed + x) % 2) * 0.2, 0.3, 0.42, "#a9632c")
      break
    }
    case "c": {
      // A cracker: square, saw-edged. A knock bites its corner off.
      const p: [number, number][] = []
      for (let i = 0; i <= 8; i++) p.push([-4.5 + i * 1.125, i % 2 ? -2.2 : -2.7])
      if (hits < 2) p.splice(5, 4, [1.2, -2.6], [1.5, -1.1], [2.7, -0.9], [3, 0.3], [4.5, 0.5])
      for (let i = 0; i <= 8; i++) p.push([4.5 - i * 1.125, i % 2 ? 2.2 : 2.7])
      path(g, p)
      paint(g, "#fbe9b8")
      for (const [x, y] of [[-3, -1], [-3, 1.1], [-0.9, -1], [-0.9, 1.1], [1.4, 1.1], [3.2, 1.3]] as const) dot(g, x, y, 0.38, "#b98a48")
      if (hits < 2) stroke(g, INK, 0.5, [1.5, -1.1], [0.2, -0.2], [0.5, 0.9], [-0.7, 2.5])
      break
    }
    case "i":
      // Sugar ice: cut like a gem.
      path(g, [[-4.6, 0], [-2.9, -2.6], [2.9, -2.6], [4.6, 0], [2.9, 2.6], [-2.9, 2.6]])
      paint(g, "#a9e3f5")
      path(g, [[-4, -0.2], [-2.6, -2.1], [0.6, -2.1], [-1.4, -0.2]])
      paint(g, "#effdff", 0)
      stroke(g, "#5fa9c9", 0.45, [-4.4, 0], [4.4, 0])
      stroke(g, "#5fa9c9", 0.45, [-1.4, 0], [0.8, 2.4])
      stroke(g, "#5fa9c9", 0.45, [1.6, 0], [2.7, -2.4])
      break
    case "j":
      // A puff: a dome on a flat foot, with jam in the middle.
      g.beginPath()
      g.moveTo(-4.4, 2.5)
      g.bezierCurveTo(-5.2, -0.6, -3, -1.6, -2.4, -1.4)
      g.bezierCurveTo(-1.8, -3.6, 1.8, -3.6, 2.4, -1.4)
      g.bezierCurveTo(3, -1.6, 5.2, -0.6, 4.4, 2.5)
      g.closePath()
      paint(g, "#f8d79c")
      g.beginPath()
      g.ellipse(0, 0.2, 2, 1.5 + Math.sin(t * 3 + seed) * 0.12, 0, 0, TAU)
      paint(g, "#d8304f", 0.5)
      dot(g, -0.6, -0.3, 0.45, "#ffc2cd")
      break
    case "p": {
      // Popping sugar: a burr that cannot sit still.
      const p: [number, number][] = []
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU
        const r = i % 2 ? 0.66 : 1 + Math.sin(t * 7 + i * 2 + seed) * 0.06
        p.push([Math.cos(a) * 4.6 * r, Math.sin(a) * 2.8 * r])
      }
      path(g, p)
      paint(g, "#ff8fc0")
      dot(g, 0, 0, 1.25, "#fff0f7", 0.5)
      break
    }
    case "k": {
      // A layer cake: as many layers as it has left.
      const n = Math.max(1, hits)
      const h = 1.75
      for (let i = 0; i < n; i++) {
        const y = 2.6 - (i + 1) * h
        g.beginPath()
        g.roundRect(-4.4 + i * 0.35, y, 8.8 - i * 0.7, h, 0.5)
        paint(g, i % 2 ? "#fff4e4" : "#9a5a3c", 0.55)
      }
      const top = 2.6 - n * h
      const w = 4.4 - (n - 1) * 0.35
      g.beginPath()
      g.moveTo(-w, top)
      for (let i = 0; i < 4; i++) g.quadraticCurveTo(-w + (i + 0.5) * (w / 2), top + (i % 2 ? 1 : 1.9), -w + (i + 1) * (w / 2), top + 0.2)
      g.closePath()
      paint(g, "#ffd1e0", 0.45)
      dot(g, 0, top - 0.3, 0.62, "#d8304f", 0.4)
      break
    }
    case "T":
      // With its dough still on, it is a biscuit like any other.
      if (hits === 2) {
        drawBlock(g, "b", 1, seed, t)
        break
      }
      // A cutter: a hollow tin, bright along its edge.
      g.beginPath()
      g.roundRect(-4.6, -2.7, 9.2, 5.4, 0.5)
      paint(g, "#dfe8ee", 0.9)
      g.beginPath()
      g.roundRect(-3.1, -1.3, 6.2, 2.6, 0.4)
      paint(g, "#5f7486", 0.5)
      stroke(g, "#ffffff", 0.5, [-3.9, -2], [3, -2])
      break
    case "O": {
      // The oven: 15 by 8, with a face of a door. Its lamps are the knocks it has left.
      g.beginPath()
      g.roundRect(-7.2, -3.7, 14.4, 7, 1.4)
      paint(g, "#8fa3b3")
      g.beginPath()
      g.roundRect(-4.6, -1.7, 9.2, 4, 0.9)
      paint(g, hits > 0 ? "#ffb04a" : "#5a4456", 0.6)
      g.globalAlpha *= 0.6 + Math.sin(t * 6) * 0.2
      path(g, [[-3, 1.9], [-2, -0.4], [-1, 1], [0, -1], [1, 1], [2, -0.4], [3, 1.9]])
      paint(g, "#fff0a8", 0)
      g.globalAlpha = 1
      for (let i = 0; i < 3; i++) dot(g, -2.2 + i * 2.2, -2.7, 0.55, i < hits ? "#fff0a8" : INK, 0.35)
      for (const x of [-5.2, 5.2]) {
        g.beginPath()
        g.ellipse(x, 3.7, 1.9, 0.9, 0, 0, TAU)
        paint(g, "#ffffff", 0.5)
      }
      break
    }
  }
}

// ─── Sprinkles, about 4 round 0, 0: each a shape of its own ──────────────────

export function drawSprinkle(g: G, what: Sprinkle, t: number): void {
  dot(g, 0, 0, 4.1, "rgba(255,250,236,0.95)", 0.6)
  switch (what) {
    case "wide":
      stroke(g, "#2b7fb0", 1.1, [-2.6, 0], [2.6, 0])
      stroke(g, "#2b7fb0", 1.1, [-1.5, -1.3], [-2.8, 0], [-1.5, 1.3])
      stroke(g, "#2b7fb0", 1.1, [1.5, -1.3], [2.8, 0], [1.5, 1.3])
      break
    case "slow": {
      // A snail.
      g.beginPath()
      g.moveTo(-2.7, 1.7)
      g.lineTo(2.3, 1.7)
      g.quadraticCurveTo(3.2, 0.6, 2.7, -0.9)
      g.strokeStyle = "#6e8f3d"
      g.lineWidth = 1.1
      g.stroke()
      dot(g, -0.5, 0, 1.75, "#c98b4a", 0.5)
      dot(g, -0.4, 0.1, 0.65, "#ffe2b0", 0.35)
      break
    }
    case "two":
      dot(g, -1.4, 0.7, 1.35, "#ffb52e", 0.5)
      dot(g, 1.4, -0.7, 1.35, "#ffb52e", 0.5)
      break
    case "sticky":
      // Honey, about to drip.
      g.beginPath()
      g.moveTo(0, -2.8)
      g.bezierCurveTo(2.9, 0.6, 2, 2.6, 0, 2.6)
      g.bezierCurveTo(-2, 2.6, -2.9, 0.6, 0, -2.8)
      paint(g, "#f0a01e", 0.55)
      dot(g, -0.6, 0.9, 0.5, "#fff0b8")
      break
    case "shower":
      for (const [x, y] of [[-1.7, -1], [0.2, -1.6], [2, -0.8]] as const) stroke(g, "#c2418a", 1, [x + 0.6, y - 0.8], [x - 0.5, y + 1.2])
      for (const [x, y] of [[-1.6, 1.8], [0.6, 1.4]] as const) dot(g, x, y, 0.7, "#c2418a")
      break
    case "hot": {
      const f = Math.sin(t * 9) * 0.3
      g.beginPath()
      g.moveTo(0.3 + f, -3)
      g.bezierCurveTo(0.6, -1.2, 2.6, -0.4, 2, 1.4)
      g.bezierCurveTo(1.6, 2.9, -1.6, 2.9, -2, 1.4)
      g.bezierCurveTo(-2.4, 0.2, -1.2, -0.2, -1, -1.2)
      g.bezierCurveTo(-0.2, -1, 0, -2, 0.3 + f, -3)
      paint(g, "#ef5a2a", 0.5)
      dot(g, 0, 1.4, 0.9, "#ffe08a")
      break
    }
  }
}

// ─── The comet ───────────────────────────────────────────────────────────────

export const TAIL: Readonly<Record<string, readonly [string, string]>> = { spark: ["#fff3c4", "#ffb52e"], cherry: ["#ffd0d8", "#e23a55"], star: ["#fffbe0", "#f7d23c"], moon: ["#eef0ff", "#a9b4f0"], lemon: ["#fbffd0", "#cfe03a"], button: ["#ffe6cf", "#c26a3a"], flake: ["#ffffff", "#8fdcf5"] }
export function drawComet(g: G, id: string, r: number, turn: number, hot: boolean): void {
  g.save()
  if (hot) {
    const p: [number, number][] = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * TAU + turn) * r * (i % 2 ? 1.3 : 1.9), Math.sin((i / 16) * TAU + turn) * r * (i % 2 ? 1.3 : 1.9)])
    path(g, p)
    paint(g, "#ef5a2a", r * 0.18)
  }
  g.rotate(turn)
  const line = r * 0.27
  const main = TAIL[id]?.[1] ?? "#ffb52e"
  switch (id) {
    case "cherry":
      dot(g, 0, 0, r, main, line)
      stroke(g, "#5d7a2c", r * 0.28, [0, -r * 0.8], [r * 0.3, -r * 1.5])
      break
    case "star":
      path(g, Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * TAU) * r * (i % 2 ? 0.72 : 1.4), Math.sin((i / 10) * TAU) * r * (i % 2 ? 0.72 : 1.4)]))
      paint(g, main, line)
      break
    case "moon":
      dot(g, 0, 0, r * 1.05, "#dfe4ff", line)
      for (const [x, y, q] of [[-0.3, -0.35, 0.24], [0.4, 0.1, 0.3], [-0.2, 0.5, 0.18]] as const) dot(g, x * r, y * r, q * r, "#8f9bdc")
      break
    case "lemon":
      g.beginPath()
      g.moveTo(-r * 1.45, 0)
      g.quadraticCurveTo(-r * 0.9, -r * 1.1, 0, -r)
      g.quadraticCurveTo(r * 0.9, -r * 1.1, r * 1.45, 0)
      g.quadraticCurveTo(r * 0.9, r * 1.1, 0, r)
      g.quadraticCurveTo(-r * 0.9, r * 1.1, -r * 1.45, 0)
      paint(g, main, line)
      break
    case "button":
      dot(g, 0, 0, r * 1.1, main, line)
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) dot(g, x * r * 0.32, y * r * 0.32, r * 0.17, INK)
      break
    case "flake":
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI
        const [x, y] = [Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35]
        stroke(g, INK, r * 0.85, [-x, -y], [x, y])
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI
        const [x, y] = [Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35]
        stroke(g, "#d8f6ff", r * 0.42, [-x, -y], [x, y])
      }
      break
    default:
      dot(g, 0, 0, r, main, line)
      dot(g, -r * 0.3, -r * 0.32, r * 0.36, "#fff8dc")
  }
  g.restore()
}

// ─── The baker: her hat is the cloud ─────────────────────────────────────────

export type Baker = { /** Where she looks, -1 to 1 each way. */ readonly gazeX: number; readonly gazeY: number; readonly blink: boolean; readonly mood: "calm" | "glad"; /** What she is doing about what just happened, and how far through it, 0 to 1. */ readonly act?: { readonly act: Act; readonly at: number } | null; readonly calm?: boolean; readonly sticky: boolean; readonly t: number }
/** What rises beside her head. */
function extra(g: G, what: Extra, at: number): void {
  g.save()
  g.globalAlpha *= Math.max(0, 1 - at * at)
  for (const s of [-1, 1]) {
    const [x, y] = [s * (7.4 + at * 2.4), 11 - at * 3.4]
    switch (what) {
      case "heart":
        g.beginPath()
        g.moveTo(x, y + 1.3)
        g.bezierCurveTo(x - 2.6, y - 0.6, x - 1, y - 2, x, y - 0.7)
        g.bezierCurveTo(x + 1, y - 2, x + 2.6, y - 0.6, x, y + 1.3)
        paint(g, "#ff7fa6", 0.4)
        break
      case "stars":
        path(g, Array.from({ length: 10 }, (_, i) => [x + Math.cos((i / 10) * TAU + at * 3) * (i % 2 ? 0.7 : 1.6), y + Math.sin((i / 10) * TAU + at * 3) * (i % 2 ? 0.7 : 1.6)]))
        paint(g, "#ffe07a", 0.4)
        break
      case "note":
        stroke(g, INK, 0.5, [x + 0.7, y + 0.8], [x + 0.7, y - 1.8], [x + 1.9, y - 1.2])
        dot(g, x, y + 0.9, 0.8, INK)
        break
      case "steam":
        stroke(g, "#ffffff", 0.9, [x - s, y + 1], [x, y + 0.3], [x + s * 1.2, y + 0.8], [x + s * 2.2, y])
        break
      default:
        g.beginPath()
        for (let i = 0; i <= 18; i++) g.lineTo(x + Math.cos(i * 0.6 + at * 6) * i * 0.1, y + Math.sin(i * 0.6 + at * 6) * i * 0.1)
        g.strokeStyle = "#fffbe8"
        g.lineWidth = 0.55
        g.stroke()
    }
  }
  g.restore()
}
/** 0, 0 is the middle of the hat's top. `half`: half its width. */
export function drawBaker(g: G, hat: string, half: number, b: Baker): void {
  // Her arms hold it up; it is only her head that acts, for the hat is what the comet meets.
  const sway = Math.sin(b.t * 2.1) * 0.25
  for (const s of [-1, 1]) {
    stroke(g, INK, 2.1, [s * 3.6, 12], [s * 6.3, 10.6], [s * 6.6 + sway, 7])
    stroke(g, "#f1b58c", 1.1, [s * 3.6, 12], [s * 6.3, 10.6], [s * 6.6 + sway, 7])
  }
  const a = b.act
  // In quickly, and gone gently.
  const k = a ? Math.sin(Math.PI * Math.min(1, a.at * 1.4 + 0.12) * (a.at < 0.3 ? 1 : 0.9)) : 0
  const beat = a && !b.calm ? a.at * TAU : 0
  g.save()
  g.translate(0, 10.4)
  if (a && !b.calm) switch (a.act.move) {
    case "hop":
      g.translate(0, -Math.abs(Math.sin(beat * 1.5)) * 1.7 * k)
      break
    case "dip":
      g.translate(0, 1.3 * k)
      g.scale(1 + 0.1 * k, 1 - 0.14 * k)
      break
    case "shake":
      g.translate(Math.sin(beat * 4) * 0.9 * k, 0)
      break
    case "lean":
      g.rotate((b.gazeX < 0 ? -1 : 1) * 0.3 * k)
      break
    case "sway":
      g.rotate(Math.sin(beat * 2) * 0.26 * k)
      break
    case "peek":
      // Up under the hat, and out again on one side.
      g.translate(Math.sin(beat) * 2.2, -3.4 * Math.max(0, Math.sin(beat * 1.5)))
      break
    default:
  }
  g.translate(0, -10.4)
  g.beginPath()
  g.ellipse(0, 10.4, 4.7, 4.1, 0, 0, TAU)
  paint(g, "#f1b58c", 0.7)
  const eyes = b.blink ? "shut-flat" : (a?.act.eyes ?? "open")
  const mouth = a?.act.mouth ?? (b.mood === "glad" ? "grin" : "smile")
  for (const s of [-1, 1]) {
    dot(g, s * 4.5, 9.2, 1.5, "#7a3b22", 0.5)
    dot(g, s * (mouth === "puff" ? 3 : 2.9), 11.7, mouth === "puff" ? 1.5 : 0.85, "#ee8f7f", mouth === "puff" ? 0.4 : 0)
    const x = s * 1.7
    if (eyes === "shut-flat") stroke(g, INK, 0.6, [x - 0.7, 10.1], [x + 0.7, 10.1])
    else if (eyes === "shut" || (eyes === "wink" && s > 0)) stroke(g, INK, 0.65, [x - 0.85, 10.4], [x, 9.5], [x + 0.85, 10.4])
    else {
      dot(g, x, 10, eyes === "wide" ? 1.5 : 1.15, "#ffffff", 0.4)
      const [lx, ly] = eyes === "down" ? [0, 0.6] : eyes === "side" ? [0.6, 0] : eyes === "cross" ? [-s * 0.55, 0.15] : [b.gazeX * 0.5, b.gazeY * 0.5]
      dot(g, x + lx, 10 + ly, eyes === "wide" ? 0.5 : 0.6, INK)
    }
  }
  switch (mouth) {
    case "oh":
      g.beginPath()
      g.ellipse(0, 12.8, 0.75, 0.95, 0, 0, TAU)
      paint(g, INK, 0)
      break
    case "grin":
      g.beginPath()
      g.arc(0, 11.8, 1.7, 0.05 * Math.PI, 0.95 * Math.PI)
      g.closePath()
      paint(g, "#a8323f", 0.5)
      break
    case "tongue":
      g.beginPath()
      g.arc(0, 11.8, 1.5, 0.1 * Math.PI, 0.9 * Math.PI)
      g.strokeStyle = INK
      g.lineWidth = 0.6
      g.stroke()
      dot(g, 0.8, 13.3, 0.75, "#f0708a", 0.4)
      break
    case "teeth":
      g.beginPath()
      g.roundRect(-1.6, 12, 3.2, 1.3, 0.5)
      paint(g, "#ffffff", 0.5)
      stroke(g, INK, 0.35, [0, 12.1], [0, 13.2])
      break
    case "nibble": {
      // To and fro, on a crumb.
      const open = b.calm ? 0.5 : Math.abs(Math.sin(beat * 3))
      g.beginPath()
      g.ellipse(0, 12.6, 1, 0.3 + open * 0.6, 0, 0, TAU)
      paint(g, "#a8323f", 0.5)
      dot(g, 1.1, 12.3, 0.55, "#eeb25c", 0.3)
      break
    }
    case "puff":
      stroke(g, INK, 0.6, [-0.5, 12.6], [0.5, 12.6])
      break
    case "wave":
      stroke(g, INK, 0.6, [-1.5, 12.7], [-0.7, 12.2], [0.1, 12.8], [0.8, 12.2], [1.5, 12.6])
      break
    default:
      g.beginPath()
      g.arc(0, 11.9, 1, 0.15 * Math.PI, 0.85 * Math.PI)
      g.strokeStyle = INK
      g.lineWidth = 0.6
      g.stroke()
  }
  if (a?.act.more === "crumbs") for (const [x, y] of [[-1.9, 12.9], [0.2, 11.4], [2, 12.8]] as const) dot(g, x, y, 0.42, "#eeb25c", 0.25)
  g.restore()
  if (a?.act.more && a.act.more !== "crumbs") extra(g, a.act.more, b.calm ? 0.4 : a.at)
  drawHat(g, hat, half)
  if (b.sticky) {
    // Honey over the top, running down in drips.
    g.beginPath()
    g.moveTo(-half * 0.92, 0.6)
    g.quadraticCurveTo(0, -1.6, half * 0.92, 0.6)
    for (let i = 0; i < 6; i++) {
      const x = half * 0.92 - (i + 1) * ((half * 1.84) / 6)
      g.quadraticCurveTo(x + half * 0.15, i % 2 ? 2 : 4.6, x, 1.2)
    }
    g.closePath()
    paint(g, "#f0a01e", 0.55)
  }
}
export function drawHat(g: G, hat: string, half: number): void {
  // Its top is a gentle arch in every hat: that is what the comet meets.
  const w = half
  g.beginPath()
  switch (hat) {
    case "loaf":
      g.moveTo(-w, 6.4)
      g.quadraticCurveTo(-w * 1.06, 0.4, -w * 0.72, 0.2)
      g.quadraticCurveTo(0, -1, w * 0.72, 0.2)
      g.quadraticCurveTo(w * 1.06, 0.4, w, 6.4)
      g.closePath()
      paint(g, "#dd9a4e")
      for (const k of [-0.5, 0, 0.5]) stroke(g, "#ffe2ae", 1.1, [k * w - 1, 1.3], [k * w + 1.4, 3.7])
      break
    case "meringue":
      g.moveTo(-w, 6.4)
      g.lineTo(-w, 2.6)
      for (let i = 0; i < 7; i++) {
        const x = -w + (i / 7) * w * 2
        const d = (w * 2) / 7
        g.quadraticCurveTo(x + d * 0.1, 0.8, x + d * 0.62, -0.4)
        g.quadraticCurveTo(x + d * 0.6, 1.4, x + d, 2.4)
      }
      g.lineTo(w, 6.4)
      g.closePath()
      paint(g, "#fff3e2")
      stroke(g, "#eec9a4", 0.7, [-w * 0.8, 4.4], [w * 0.8, 4.4])
      break
    case "pillow":
      g.moveTo(-w * 1.05, -0.6)
      g.quadraticCurveTo(0, 1, w * 1.05, -0.6)
      g.quadraticCurveTo(w * 0.93, 3, w * 1.05, 7)
      g.quadraticCurveTo(0, 5.4, -w * 1.05, 7)
      g.quadraticCurveTo(-w * 0.93, 3, -w * 1.05, -0.6)
      g.closePath()
      paint(g, "#c9d6ff")
      for (const k of [-0.6, -0.2, 0.2, 0.6]) stroke(g, "#7f91d8", 0.8, [k * w, 0.9], [k * w, 5.4])
      break
    case "croissant":
      g.moveTo(-w, 6.8)
      g.quadraticCurveTo(-w * 0.95, 1.2, -w * 0.55, 0.4)
      g.quadraticCurveTo(0, -1, w * 0.55, 0.4)
      g.quadraticCurveTo(w * 0.95, 1.2, w, 6.8)
      g.quadraticCurveTo(w * 0.6, 4.6, 0, 6.6)
      g.quadraticCurveTo(-w * 0.6, 4.6, -w, 6.8)
      g.closePath()
      paint(g, "#e7a34c")
      for (const k of [-0.6, -0.25, 0.25, 0.6]) stroke(g, "#a9632c", 0.7, [k * w * 0.8, 0.7], [k * w * 1.05, 5.2])
      break
    case "dumpling":
      g.moveTo(-w, 6.6)
      g.quadraticCurveTo(-w * 1.05, 2.4, -w * 0.8, 1.6)
      for (let i = 0; i < 8; i++) {
        const x = -w * 0.8 + ((i + 1) / 8) * w * 1.6
        g.quadraticCurveTo(x - w * 0.1, -1.6, x, i === 7 ? 1.6 : 0.4)
      }
      g.quadraticCurveTo(w * 1.05, 2.4, w, 6.6)
      g.closePath()
      paint(g, "#fbf0da")
      for (const k of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]) stroke(g, "#d9bd90", 0.6, [k * w, 0.9], [k * w * 1.06, 3])
      break
    default: {
      // A cloud: puffs, with a flat enough top.
      const rain = hat === "rain"
      g.moveTo(-w * 0.9, 6.6)
      g.bezierCurveTo(-w * 1.14, 6.4, -w * 1.12, 1.6, -w * 0.78, 1.7)
      g.bezierCurveTo(-w * 0.72, -0.4, -w * 0.36, -0.7, -w * 0.28, 0.4)
      g.bezierCurveTo(-w * 0.2, -1.2, w * 0.2, -1.2, w * 0.28, 0.4)
      g.bezierCurveTo(w * 0.36, -0.7, w * 0.72, -0.4, w * 0.78, 1.7)
      g.bezierCurveTo(w * 1.12, 1.6, w * 1.14, 6.4, w * 0.9, 6.6)
      g.closePath()
      paint(g, rain ? "#aebfd6" : "#ffffff")
      if (rain) for (const k of [-0.75, -0.55, 0.55, 0.75]) stroke(g, "#d3f1ff", 0.9, [k * w, 7.6], [k * w - 0.5, 9.8])
      stroke(g, rain ? "#8398b5" : "#d8dcf0", 0.9, [-w * 0.72, 5], [-w * 0.2, 5.3])
      stroke(g, rain ? "#8398b5" : "#d8dcf0", 0.9, [w * 0.1, 4.6], [w * 0.7, 5])
    }
  }
}

// ─── The birds: each its own shape and way of flying ─────────────────────────

/** How quick each beats its wings, times a second. How it brings a comet back is `handOver` (table.ts). */
const BEATS: Readonly<Record<string, number>> = { wren: 9, owl: 2.6, puffin: 12, heron: 1.7, pelican: 2.2, swift: 4, hoopoe: 3.6 }
/** How many units across a bird's picture is, so that each fills it. */
export const BIRD_ROOM: Readonly<Record<string, number>> = { wren: 18, owl: 20, puffin: 18, heron: 23, pelican: 21, swift: 20, hoopoe: 21 }
/** Facing right, about 6 round 0, 0; what it carries hangs at 0, 5. */
export function drawBird(g: G, id: string, t: number): void {
  const flap = Math.sin(t * TAU * (BEATS[id] ?? 4))
  const wing = (color: string, x: number, y: number, long: number, wide: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(-0.5 - flap * 0.75)
    g.beginPath()
    g.moveTo(wide, 0)
    g.quadraticCurveTo(wide * 0.4, -long * 0.8, -wide * 0.7, -long)
    g.quadraticCurveTo(-wide * 1.2, -long * 0.3, -wide, 0)
    g.closePath()
    paint(g, color, 0.6)
    g.restore()
  }
  const eye = (x: number, y: number, r = 0.55) => {
    dot(g, x, y, r + 0.35, "#ffffff", 0.3)
    dot(g, x + 0.12, y, r * 0.75, INK)
  }
  const beak = (color: string, ...p: readonly (readonly [number, number])[]) => {
    path(g, p)
    paint(g, color, 0.5)
  }
  switch (id) {
    case "owl":
      g.beginPath()
      g.moveTo(-3.6, -4.6)
      g.lineTo(-1.8, -3.6)
      g.lineTo(1.8, -3.6)
      g.lineTo(3.6, -4.6)
      g.quadraticCurveTo(4.8, 3.6, 0, 4)
      g.quadraticCurveTo(-4.8, 3.6, -3.6, -4.6)
      g.closePath()
      paint(g, "#8d6b52")
      wing("#6d4e3b", -3.4, -0.6, 6.4, 1.8)
      dot(g, -1.6, -1.3, 1.6, "#fff3d8", 0.4)
      dot(g, 1.6, -1.3, 1.6, "#fff3d8", 0.4)
      dot(g, -1.5, -1.3, 0.75, INK)
      dot(g, 1.7, -1.3, 0.75, INK)
      beak("#f2a93b", [-0.5, -0.4], [0.5, -0.4], [0, 0.8])
      break
    case "puffin":
      g.beginPath()
      g.ellipse(0, 0.4, 3, 4.2, 0.12, 0, TAU)
      paint(g, "#30313f")
      g.beginPath()
      g.ellipse(0.9, 1.2, 1.9, 3, 0.1, 0, TAU)
      paint(g, "#ffffff", 0)
      dot(g, 1.2, -2.8, 1.9, "#ffffff", 0.5)
      beak("#ef6a2a", [2.6, -4], [5.6, -2.7], [2.7, -1.5])
      stroke(g, "#ffd668", 0.6, [3.6, -3.4], [3.6, -2])
      eye(1.4, -3)
      wing("#20212c", -1.6, -0.4, 4, 1.1)
      break
    case "heron":
      stroke(g, INK, 0.7, [-3, 2], [-7, 4.6])
      stroke(g, INK, 0.7, [-2.4, 2.3], [-6.4, 5.4])
      g.beginPath()
      g.ellipse(-0.6, 0.6, 4, 2.2, -0.12, 0, TAU)
      paint(g, "#9db4c8")
      stroke(g, INK, 2.1, [2.6, 0], [4.2, -2.2], [3, -4.2], [4.4, -5.6])
      stroke(g, "#dfe9f2", 1.1, [2.6, 0], [4.2, -2.2], [3, -4.2], [4.4, -5.6])
      dot(g, 4.6, -5.8, 1.2, "#dfe9f2", 0.5)
      beak("#f2c23b", [5.4, -6.3], [9.2, -5.4], [5.4, -5.1])
      stroke(g, INK, 0.7, [4, -6.4], [1.6, -7])
      eye(4.8, -6, 0.4)
      wing("#6f8aa3", -1, -0.6, 7.4, 1.9)
      break
    case "pelican":
      g.beginPath()
      g.ellipse(-1, 0.6, 4.2, 3, -0.1, 0, TAU)
      paint(g, "#fff7ea")
      dot(g, 2.4, -2.6, 1.8, "#fff7ea", 0.6)
      g.beginPath()
      g.moveTo(3.4, -3.4)
      g.lineTo(9, -2.4)
      g.quadraticCurveTo(6.6, 2.4 + flap * 0.3, 3, -1.2)
      g.closePath()
      paint(g, "#f6a03c", 0.6)
      stroke(g, INK, 0.45, [3.4, -2.6], [8.6, -2.3])
      eye(2.6, -3, 0.45)
      wing("#e6d8c4", -1.6, -0.8, 6.4, 2.2)
      break
    case "swift":
      g.beginPath()
      g.moveTo(5, -0.6)
      g.quadraticCurveTo(1, -2.6, -3, -0.4)
      g.lineTo(-7, -1.8)
      g.lineTo(-5, 0.2)
      g.lineTo(-7, 1.8)
      g.quadraticCurveTo(0, 2.6, 5, -0.6)
      g.closePath()
      paint(g, "#3d4f86")
      dot(g, 3, 0, 0.9, "#ffffff")
      eye(3.2, -0.9, 0.35)
      wing("#2c3a66", -0.4, -0.8, 7.6, 1.2)
      break
    case "hoopoe":
      for (const k of [-0.9, -0.45, 0, 0.45]) {
        const [x, y] = [2 + Math.sin(k) * 4.4 - 0.6, -2.4 - Math.cos(k) * 4]
        stroke(g, INK, 1.4, [1.9, -2.6], [x, y])
        stroke(g, "#f0955a", 0.7, [1.9, -2.6], [x, y])
        dot(g, x, y, 0.55, INK)
      }
      g.beginPath()
      g.ellipse(-0.6, 0.6, 3.6, 2.5, -0.2, 0, TAU)
      paint(g, "#f0955a")
      dot(g, 2.2, -2, 1.6, "#f0955a", 0.6)
      beak(INK, [3.6, -2.4], [7.6, -1], [3.5, -1.5])
      eye(2.5, -2.3, 0.4)
      wing("#2f2a33", -1, -0.4, 5.4, 1.8)
      stroke(g, "#ffffff", 0.7, [-1.8, -0.9], [0.4, -0.9])
      break
    default:
      // The wren: a ball with its tail up.
      path(g, [[-2, -0.6], [-4.8, -4.6], [-3, -4.4], [-0.8, -2]])
      paint(g, "#8a4f2b")
      dot(g, 0, 0.2, 3.1, "#b56f3e", 0.65)
      g.beginPath()
      g.ellipse(0.9, 1.2, 1.8, 1.7, 0, 0, TAU)
      paint(g, "#fbe3c3", 0)
      beak("#f2a93b", [2.8, -1], [5, -0.5], [2.8, 0.1])
      eye(1.5, -0.9)
      wing("#8a4f2b", -1, -0.1, 3.6, 1.3)
  }
}

// ─── Small marks for buttons, in an s × s box ────────────────────────────────

export type Mark = "play" | "book" | "hat" | "close" | "menu" | "home" | "again" | "bun" | "bun-off" | "lock" | "oven" | "check" | "clock" | "wall" | "bird" | "comet" | "prev" | "next" | "crumb" | "treat" | "basket" | "biscuit" | "crumbs"
export function drawMark(g: G, name: Mark, s: number, color: string): void {
  g.scale(s / 24, s / 24)
  const line = (width: number, ...p: readonly (readonly [number, number])[]) => stroke(g, color, width, ...p)
  switch (name) {
    case "play":
      path(g, [[7, 4], [20, 12], [7, 20]])
      g.fillStyle = color
      g.fill()
      break
    case "book":
      g.beginPath()
      g.roundRect(3.5, 4, 17, 16, 2.5)
      g.strokeStyle = color
      g.lineWidth = 2.2
      g.stroke()
      g.translate(12, 12)
      g.scale(1.15, 1.15)
      drawBlock(g, "b", 1, 1, 0)
      break
    case "hat":
      g.translate(12, 7)
      g.scale(0.92, 0.92)
      drawBaker(g, "puff", 10, { gazeX: 0, gazeY: -0.6, blink: false, mood: "glad", sticky: false, t: 0 })
      break
    case "close":
      line(3, [6, 6], [18, 18])
      line(3, [18, 6], [6, 18])
      break
    case "menu":
      for (const y of [6, 12, 18]) line(3, [5, y], [19, y])
      break
    case "home":
      line(2.6, [4, 12], [12, 4.5], [20, 12])
      line(2.6, [7, 12], [7, 19], [17, 19], [17, 12])
      break
    case "again":
      g.beginPath()
      g.arc(12, 12.6, 7, -0.6, 4.6)
      g.strokeStyle = color
      g.lineWidth = 2.6
      g.stroke()
      line(2.6, [13, 2.6], [18.5, 7.6], [12, 10])
      break
    case "bun":
    case "bun-off":
      g.beginPath()
      g.moveTo(3, 15)
      g.bezierCurveTo(2, 4, 22, 4, 21, 15)
      g.quadraticCurveTo(21, 19, 12, 19)
      g.quadraticCurveTo(3, 19, 3, 15)
      g.closePath()
      if (name === "bun") {
        paint(g, "#eeb25c", 1.6)
        stroke(g, "#fff0cf", 1.7, [9, 8.4], [15, 13.4])
        stroke(g, "#fff0cf", 1.7, [15, 8.4], [9, 13.4])
      } else {
        g.setLineDash?.([2.6, 3])
        g.strokeStyle = color
        g.lineWidth = 1.7
        g.stroke()
        g.setLineDash?.([])
      }
      break
    case "lock":
      g.beginPath()
      g.roundRect(5.5, 11, 13, 9, 2)
      g.fillStyle = color
      g.fill()
      g.beginPath()
      g.arc(12, 11, 4, Math.PI, 0)
      g.strokeStyle = color
      g.lineWidth = 2.4
      g.stroke()
      break
    case "oven":
      g.translate(12, 12)
      g.scale(1.5, 1.7)
      drawBlock(g, "O", 3, 0, 0)
      break
    case "check":
      line(3.4, [5, 13], [10, 18], [19, 6])
      break
    case "clock":
      g.beginPath()
      g.arc(12, 12, 8.5, 0, TAU)
      g.strokeStyle = color
      g.lineWidth = 2.4
      g.stroke()
      line(2.4, [12, 7], [12, 12], [15.5, 14])
      break
    case "wall":
      for (const [x, y] of [[7, 6], [17, 6], [12, 12], [7, 18], [17, 18]] as const) {
        g.save()
        g.translate(x, y)
        drawBlock(g, "b", 1, 0, 0)
        g.restore()
      }
      break
    case "crumbs":
      // A biscuit that was, in bits.
      for (const [x, y, r] of [[4, 15, 2.4], [9, 10, 3], [14, 16.5, 2.2], [18.5, 11.5, 2.8], [9.5, 18, 1.6], [20.5, 17.5, 1.7], [14, 7.5, 1.5]] as const) {
        path(g, [[x - r, y - r * 0.4], [x + r * 0.3, y - r], [x + r, y + r * 0.2], [x, y + r]])
        paint(g, "#eeb25c", 1.1)
      }
      break
    case "biscuit":
      g.translate(12, 12)
      g.scale(2.3, 2.6)
      drawBlock(g, "b", 1, 0, 0)
      break
    case "bird":
      g.translate(11.5, 13)
      g.scale(1.75, 1.75)
      drawBird(g, "wren", 0)
      break
    case "comet":
      for (const k of [3, 2, 1]) {
        g.globalAlpha = 0.25 * (4 - k)
        dot(g, 15 - k * 3.4, 9 + k * 3.4, 5 - k, "#ffb52e")
      }
      g.globalAlpha = 1
      g.translate(15, 9)
      drawComet(g, "spark", 5.2, 0, false)
      break
    case "prev":
      line(3, [15, 5], [8, 12], [15, 19])
      break
    case "next":
      line(3, [9, 5], [16, 12], [9, 19])
      break
    case "crumb":
      path(g, [[5, 9], [11, 4], [18, 7], [20, 14], [13, 20], [6, 17]])
      paint(g, "#eeb25c", 1.6)
      dot(g, 10.5, 11, 1.3, "#a9632c")
      dot(g, 15, 13.5, 1.1, "#a9632c")
      break
    case "basket":
      path(g, [[3, 10], [21, 10], [18, 20.5], [6, 20.5]])
      paint(g, "#d99a56", 1.6)
      g.beginPath()
      g.arc(12, 10, 6.4, Math.PI, 0)
      g.strokeStyle = INK
      g.lineWidth = 2.2
      g.stroke()
      stroke(g, INK, 1.1, [5, 14.6], [19, 14.6])
      stroke(g, INK, 1.1, [9.4, 10.5], [10, 20])
      stroke(g, INK, 1.1, [14.6, 10.5], [14, 20])
      break
    case "treat":
      g.translate(12, 12)
      g.scale(2.4, 2.4)
      drawSprinkle(g, "two", 0)
      break
  }
}

/** What she would like: about 3 round x, y. `plain`: with the shine off it. */
export function drawHeart(g: G, x: number, y: number, s: number, plain = false): void {
  g.save()
  g.translate(x, y)
  g.scale(s, s)
  g.beginPath()
  g.moveTo(0, 2)
  g.bezierCurveTo(-4.2, -0.8, -1.7, -3.4, 0, -1.2)
  g.bezierCurveTo(1.7, -3.4, 4.2, -0.8, 0, 2)
  paint(g, plain ? "#d5bcc3" : "#ff7fa6", 0.6)
  g.restore()
}

// ─── What each bun is for, drawn: 68 by 30, no number and no word ────────────

/** The comet, safe on the hat; or a bird for each time it was fetched (three stand for more). */
export function drawFetched(g: G, birds: number, bird: string, comet: string): void {
  const n = Math.min(3, birds)
  if (n === 0) {
    g.save()
    g.translate(34, 15)
    g.scale(1.25, 1.25)
    drawHat(g, "puff", 12)
    g.translate(0, -5)
    drawComet(g, comet, 3.8, 0.3, false)
    g.restore()
  }
  for (let i = 0; i < n; i++) {
    g.save()
    g.translate(34 + (i - (n - 1) / 2) * 22, 12)
    g.scale(1.45, 1.45)
    drawBird(g, bird, 0.04)
    g.translate(0, 6)
    drawComet(g, comet, 2.2, 0.3, false)
    g.restore()
  }
}
/** A basket with a place for each biscuit she wished for: gold where one was caught. */
export function drawBasket(g: G, got: number, of: number): void {
  const cols = of > 4 ? Math.ceil(of / 2) : of
  const rows = of > 4 ? 2 : 1
  const [w, h] = rows === 2 ? [11, 8] : [12, 11]
  path(g, [[2, 9], [66, 9], [60, 29], [8, 29]])
  paint(g, "#d99a56", 1.4)
  for (let i = 0; i < of; i++) {
    const row = Math.floor(i / cols)
    const here = row === 0 ? cols : of - cols
    const x = 34 + (i - row * cols - (here - 1) / 2) * w
    const y = rows === 2 ? 9 + row * h + 2 : 17
    g.beginPath()
    g.roundRect(x - 4.6, y - 3.2, 9.2, 6.4, 2.4)
    if (i < got) paint(g, "#ffe07a", 1.2)
    else {
      g.fillStyle = "rgba(67,35,58,0.28)"
      g.fill()
      g.setLineDash?.([1.8, 1.8])
      g.strokeStyle = "#fff4e1"
      g.lineWidth = 1
      g.stroke()
      g.setLineDash?.([])
    }
  }
}
/** Off to both sides: something that glides. About 6 round 0, 0. */
export function drawArrows(g: G): void {
  for (const s of [-1, 1]) stroke(g, INK, 0.9, [s * 5, -1.4], [s * 6.3, 0], [s * 5, 1.4])
}

/**
 * A picture's wall, small, for the book and the cards: in a w × h box. `hits`:
 * as it stands (`Round.hits`), with what has gone left as a shadow.
 */
export function drawWall(g: G, rows: readonly string[], w: number, h: number, hits: string | null = null): void {
  const s = Math.min(w / 100, h / (rows.length * 7))
  g.save()
  g.translate((w - 100 * s) / 2, (h - rows.length * 7 * s) / 2)
  g.scale(s, s)
  // A cutter's wall is what is left of it.
  const tins = hits === null && rows.some((r) => r.includes("T"))
  let i = -1
  rows.forEach((row, r) => {
    ;[...row].forEach((k, c) => {
      if (k === ".") return
      i += 1
      if (tins && k !== "T") return
      const left = hits === null ? 3 : Number(hits[i])
      g.save()
      if (left === 0) g.globalAlpha *= 0.16
      g.translate(c * 10 + 5, r * 7 + 3.5)
      g.scale(1, TALL)
      drawBlock(g, k as Kind, left || 3, c + r, 0)
      g.restore()
    })
  })
  g.restore()
}
