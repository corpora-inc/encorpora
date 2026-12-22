// What flies when a family moves in: petals, bubbles, leaves, music, stars or
// butterflies, by the welcome chosen; dust from a door, a gust's streaks.

import { type Bit, type BitKind, Particles } from "../../../../parts/fx/index.ts"
import { type G, heart, leaf, oval, star } from "../art/pen.ts"

export type Welcome = "petals" | "bubbles" | "leaves" | "notes" | "stars" | "butterflies"
type Kind = Welcome | "dust" | "wind" | "flake" | "drift"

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
