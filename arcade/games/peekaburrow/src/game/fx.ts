// What flies when a family moves in: petals, bubbles, leaves, music, stars or
// butterflies, by the welcome chosen; dust from a door, a gust's streaks.

import { type Bit, type BitKind, Particles } from "../../../../parts/fx/index.ts"
import type { Drift } from "./worlds.ts"
import { type G, heart, leaf, oval, star } from "../art/pen.ts"

export type Welcome = "petals" | "bubbles" | "leaves" | "notes" | "stars" | "butterflies"
type Kind = Welcome | "dust" | "wind" | "flake" | "drift" | "seed" | "leaf" | "straw" | "firefly" | "mist"

const PETALS = ["#ff9ec2", "#ffd0de", "#ffffff", "#ffd84a"]
/** Thrown up, slowing, and falling; or carried along as it is. */
const falls = { gravity: 120, drag: { x: 1.1, y: 0 } }
const drifts = { gravity: 0, drag: { x: 0, y: 0 } }
const petal = (g: G, b: Readonly<Bit>) => {
  g.rotate(b.turn)
  if (b.color === "#ffd84a") heart(g, 0, 0, b.r, "#ff7f9b")
  else oval(g, 0, 0, b.r, b.r * 0.62, b.color, 0)
}
const speck = (g: G, b: Readonly<Bit>) => oval(g, 0, 0, b.r, b.r, b.color, 0)

const KINDS: Readonly<Record<Kind, BitKind>> = {
  petals: { ...falls, colors: PETALS, draw: petal },
  /** Petals down from the sky. */
  drift: { ...drifts, colors: PETALS, draw: petal },
  flake: { ...drifts, colors: ["#ffffff"], draw: speck },
  /** What drifts by in each world (worlds.ts). */
  seed: {
    ...drifts,
    colors: ["rgba(255,255,255,0.9)"],
    draw: (g, b) => {
      g.rotate(Math.sin(b.turn) * 0.5)
      g.strokeStyle = b.color
      g.lineWidth = Math.max(0.7, b.r * 0.14)
      g.beginPath()
      g.moveTo(0, b.r * 1.5)
      g.lineTo(0, 0)
      for (const a of [-2.5, -2, -1.57, -1.14, -0.64]) {
        g.moveTo(0, 0)
        g.lineTo(Math.cos(a) * b.r, Math.sin(a) * b.r)
      }
      g.stroke()
    },
  },
  leaf: {
    ...drifts,
    colors: ["#c9743a", "#a8503f", "#d8b23a", "#7a8f4a"],
    draw: (g, b) => {
      g.rotate(b.turn)
      leaf(g, -b.r, 0, b.r * 2.2, b.r, 0, b.color, 0)
    },
  },
  straw: {
    ...drifts,
    colors: ["#f6e09a", "#fff6cf", "#dcbf6a"],
    draw: (g, b) => {
      g.rotate(Math.sin(b.turn) * 0.4)
      g.fillStyle = b.color
      g.fillRect(-b.r * 1.6, 0, b.r * 3.2, Math.max(1, b.r * 0.3))
    },
  },
  firefly: {
    ...drifts,
    colors: ["#fff3a0", "#d8ffb0"],
    move: (b, dt) => {
      b.vx += Math.sin(b.age * 2.3 + b.r * 7) * 22 * dt
      b.vy += Math.cos(b.age * 1.7 + b.r * 5) * 18 * dt
    },
    draw: (g, b) => {
      const lit = 0.35 + 0.65 * Math.max(0, Math.sin(b.age * 3.1 + b.r * 9))
      g.globalAlpha *= lit * 0.3
      oval(g, 0, 0, b.r * 3.4, b.r * 3.4, b.color, 0)
      g.globalAlpha /= 0.3
      oval(g, 0, 0, b.r, b.r, b.color, 0)
    },
  },
  mist: {
    ...drifts,
    colors: ["rgba(255,255,255,0.13)", "rgba(236,226,246,0.13)"],
    draw: (g, b) => {
      for (const [x, y, k] of [[0, 0, 1], [0.9, 0.12, 0.7], [-0.85, 0.1, 0.75]] as const) oval(g, x * b.r, y * b.r, b.r * k, b.r * k * 0.3, b.color, 0)
    },
  },
  dust: { ...falls, gravity: 170, colors: ["rgba(240,220,190,0.8)", "rgba(210,180,140,0.7)"], draw: speck },
  bubbles: {
    colors: ["#dff6ff", "#ffe6f7", "#eaffea"],
    gravity: -22,
    drag: { x: 1.6, y: 1.6 },
    draw: (g, b) => {
      oval(g, 0, 0, b.r * 1.2, b.r * 1.2, "rgba(255,255,255,0.28)", b.r * 0.18, 0, b.color)
      oval(g, -b.r * 0.4, -b.r * 0.45, b.r * 0.22, b.r * 0.3, "#ffffff", 0)
    },
  },
  leaves: {
    ...falls,
    colors: ["#e2453a", "#f6a02e", "#d8c23a", "#8fc46a"],
    draw: (g, b) => {
      g.rotate(b.turn)
      leaf(g, -b.r, 0, b.r * 2.3, b.r * 1.1, 0, b.color, 0)
    },
  },
  notes: {
    ...falls,
    colors: ["#7d5bb0", "#d8495a", "#2f9c98", "#e08a1e"],
    draw: (g, b) => {
      g.rotate(Math.sin(b.turn) * 0.3)
      oval(g, 0, 0, b.r * 0.8, b.r * 0.6, b.color, 0, -0.3)
      g.fillStyle = b.color
      g.fillRect(b.r * 0.55, -b.r * 2.4, b.r * 0.26, b.r * 2.4)
      g.beginPath()
      g.moveTo(b.r * 0.6, -b.r * 2.4)
      g.quadraticCurveTo(b.r * 1.7, -b.r * 1.9, b.r * 1.4, -b.r)
      g.quadraticCurveTo(b.r * 1.3, -b.r * 1.6, b.r * 0.6, -b.r * 1.7)
      g.fill()
    },
  },
  stars: {
    ...falls,
    gravity: 170,
    colors: ["#ffd84a", "#fff3b8", "#ffb03a"],
    draw: (g, b) => {
      g.rotate(b.turn)
      star(g, 0, 0, b.r * 1.35, b.color, 0)
    },
  },
  butterflies: {
    colors: ["#5a86c9", "#f0705a", "#a873c0", "#f6b83c"],
    gravity: -26,
    drag: { x: 0, y: 1.2 },
    move: (b, dt) => {
      b.vx += Math.sin(b.age * 9 + b.r) * 160 * dt
    },
    draw: (g, b) => {
      const flap = 0.35 + Math.abs(Math.sin(b.age * 16 + b.r)) * 0.75
      g.rotate(b.vx * 0.003)
      for (const s of [-1, 1]) {
        oval(g, s * b.r * 0.8 * flap, -b.r * 0.35, b.r * 0.85 * flap, b.r * 0.8, b.color, 0)
        oval(g, s * b.r * 0.6 * flap, b.r * 0.6, b.r * 0.6 * flap, b.r * 0.55, b.color, 0)
      }
      oval(g, 0, 0, b.r * 0.16, b.r * 0.9, "#3b2420", 0)
    },
  },
  wind: {
    ...drifts,
    colors: ["rgba(255,255,255,0.75)"],
    draw: (g, b) => {
      g.strokeStyle = b.color
      g.lineWidth = 2
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(0, 0)
      g.quadraticCurveTo(b.r * 0.6, -6, b.r, 2)
      g.stroke()
    },
  },
}

export class Fx extends Particles<Kind> {
  constructor() {
    super(KINDS, 260)
  }

  /** A welcome at a door of this size. */
  welcome(kind: Welcome, x: number, y: number, size: number, many = 1): void {
    const n = this.many(17 * many, 6 * many)
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.9
      const v = size * (0.9 + Math.random() * 1.9) * (this.calm ? 0.4 : 1)
      const slow = kind === "bubbles" || kind === "butterflies" ? 0.55 : 1
      this.add(kind, x + (Math.random() - 0.5) * size * 0.6, y - size * 0.1, Math.cos(a) * v * slow, Math.sin(a) * v * slow, 0.9 + Math.random() * 0.8, size * (0.07 + Math.random() * 0.07))
    }
  }
  dust(x: number, y: number, size: number): void {
    const n = this.many(5, 0)
    for (let i = 0; i < n; i++) this.add("dust", x + (Math.random() - 0.5) * size * 0.8, y, (Math.random() - 0.5) * size * 0.7, -Math.random() * size * 0.3, 0.35 + Math.random() * 0.25, size * (0.05 + Math.random() * 0.05))
  }
  gust(w: number, y0: number, y1: number): void {
    const n = this.many(16, 5)
    for (let i = 0; i < n; i++) this.add("wind", -w * 0.2 - Math.random() * w * 0.5, y0 + Math.random() * (y1 - y0), w * (1.1 + Math.random() * 0.7), 0, 1.3, 30 + Math.random() * 60)
  }
  /** Something of this world's own goes by, over a frame w by h. */
  goBy(kind: Drift["kind"], w: number, h: number): void {
    if (this.many(1, 0) === 0) return
    const y = Math.random() * h
    const s = Math.max(0.8, Math.min(1.5, w / 700))
    if (kind === "seed") this.add("seed", -10, y * 0.9, 26 + Math.random() * 22, -4 - Math.random() * 7, 9, (5 + Math.random() * 3) * s)
    else if (kind === "leaf") this.add("leaf", Math.random() * w, -10, 8 + Math.random() * 22, 26 + Math.random() * 22, 9, (4 + Math.random() * 3) * s)
    else if (kind === "straw") this.add("straw", -10, y, 130 + Math.random() * 120, (Math.random() - 0.5) * 26, 5, (3.5 + Math.random() * 3) * s)
    else if (kind === "firefly") this.add("firefly", Math.random() * w, h * 0.12 + y * 0.8, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 12, 5, (1.6 + Math.random()) * s)
    else if (kind === "butterflies") this.add("butterflies", Math.random() < 0.5 ? -8 : w * 0.5, h * 0.3 + y * 0.7, 36 + Math.random() * 30, -6, 7, (5 + Math.random() * 2) * s)
    else if (kind === "mist") this.add("mist", -w * 0.2, y, 22 + Math.random() * 14, 0, 14, w * (0.14 + Math.random() * 0.12))
    else this.flake(Math.random() * w, -8, false)
  }
  /** Down over the whole hill, once everyone is home. */
  shower(kind: Welcome, w: number, h: number, size: number): void {
    const n = this.many(64, 10)
    for (let i = 0; i < n; i++) this.add(kind, Math.random() * w, -Math.random() * h * 0.35, (Math.random() - 0.5) * 50, 40 + Math.random() * 110, 1.7 + Math.random() * 1.1, size * (0.08 + Math.random() * 0.09))
  }
  flake(x: number, y: number, petals: boolean): void {
    this.add(petals ? "drift" : "flake", x, y, (Math.random() - 0.5) * 16, 18 + Math.random() * 16, 7, petals ? 3.5 : 1.4 + Math.random() * 1.6)
  }

  /** A welcome, still, for its place on the shelf. */
  static sample(g: G, kind: Welcome, s: number): void {
    const one = new Particles(KINDS, 10)
    const { colors } = KINDS[kind]
    const spots = [[0.5, 0.3], [0.24, 0.42], [0.76, 0.44], [0.36, 0.66], [0.66, 0.7], [0.5, 0.5], [0.16, 0.72], [0.86, 0.72], [0.3, 0.2], [0.7, 0.18]] as const
    spots.forEach(([x, y], i) => {
      Object.assign(one.add(kind, x * s, y * s, 0, 0, 10, s * (0.055 + (i % 3) * 0.016)), { age: 2, turn: i * 1.3, color: colors[i % colors.length] })
    })
    one.draw(g)
  }
}
