// Everyone in the yard. One hand: fat round shapes, a dark outline, a flat
// shadow side, wool in two colors. Every rival has its own outline, its own
// way to hide and its own way to throw; the child's creature is made of snow.
// Drawn round (0, 0) at the feet, up is -y, one unit is a hundredth of the yard.

import type { RivalId } from "../core/rivals.ts"

export type G = CanvasRenderingContext2D
export const INK = "#1f2a44"
const LINE = 0.75

export type Pose = {
  /** 0 to 1: how far the arm is back. */
  readonly back: number
  /** 0 to 1: the follow-through. */
  readonly after: number
  /** 0 to 1: covered in snow, laughing. */
  readonly snowy: number
  /** Breath and bob. */
  readonly t: number
  /** What is in the hand: a radius, or 0. */
  readonly ball: number
  readonly look: number
  readonly blink: boolean
}
export const REST: Pose = { back: 0, after: 0, snowy: 0, t: 0, ball: 0, look: 0, blink: false }

export function blob(g: G, fill: string, draw: () => void, line = LINE): void {
  g.beginPath()
  draw()
  g.fillStyle = fill
  g.fill()
  if (line > 0) {
    g.strokeStyle = INK
    g.lineWidth = line
    g.lineJoin = g.lineCap = "round"
    g.stroke()
  }
}
export const oval = (g: G, x: number, y: number, rx: number, ry: number, turn = 0): void => g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2)
const line = (g: G, color: string, w: number, ...pts: readonly (readonly [number, number])[]): void => {
  g.beginPath()
  for (const [i, [x, y]] of pts.entries()) if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  g.strokeStyle = color
  g.lineWidth = w
  g.lineCap = g.lineJoin = "round"
  g.stroke()
}
/** A limb: an outline, and the color in it. */
const limb = (g: G, color: string, w: number, ...pts: readonly (readonly [number, number])[]): void => {
  line(g, INK, w + LINE * 1.7, ...pts)
  line(g, color, w, ...pts)
}
const eye = (g: G, x: number, y: number, r: number, p: Pose): void => {
  if (p.blink || p.snowy > 0.3) {
    // Shut tight, laughing: an arch.
    g.beginPath()
    g.arc(x, y + r * 0.4, r * 0.9, Math.PI * 1.1, Math.PI * 1.9)
    g.strokeStyle = INK
    g.lineWidth = 0.8
    g.stroke()
    return
  }
  g.beginPath()
  oval(g, x + p.look * r * 0.3, y, r * 0.72, r)
  g.fillStyle = INK
  g.fill()
  g.beginPath()
  g.arc(x + p.look * r * 0.3 - r * 0.22, y - r * 0.38, r * 0.3, 0, 7)
  g.fillStyle = "#ffffff"
  g.fill()
}
const mouth = (g: G, x: number, y: number, r: number, p: Pose): void => {
  if (p.snowy > 0.3 || p.back > 0.3) {
    blob(g, "#8c2f45", () => {
      g.arc(x, y, r * (p.snowy > 0.3 ? 1.15 : 0.7), 0, Math.PI)
      g.closePath()
    }, 0.5)
    return
  }
  g.beginPath()
  g.arc(x, y - r * 0.3, r, 0.35, Math.PI - 0.35)
  g.strokeStyle = INK
  g.lineWidth = 0.6
  g.stroke()
}
/** The throwing arm: up and back, and over. The rivals throw to the left. */
function throwing(g: G, color: string, mitten: string, w: number, x: number, y: number, p: Pose, reach: number, side: 1 | -1): void {
  const a = p.after > 0 ? -0.5 + p.after * 0.2 : p.back > 0 ? -1.35 - p.back * 1.15 : 0.9
  const hx = x + side * Math.cos(a) * reach
  const hy = y + Math.sin(a) * reach
  limb(g, color, w, [x, y], [(x + hx) / 2 + side * 0.4, (y + hy) / 2 + 0.6], [hx, hy])
  if (p.ball > 0) blob(g, "#ffffff", () => g.arc(hx, hy - p.ball * 0.8, p.ball, 0, 7), 0.6)
  blob(g, mitten, () => g.arc(hx, hy, w * 0.62, 0, 7), 0.6)
}
/** Snow on the head and shoulders after a hit. */
function dusted(g: G, y: number, r: number, k: number): void {
  if (k <= 0) return
  g.save()
  g.globalAlpha *= Math.min(1, k * 2)
  blob(g, "#ffffff", () => {
    g.moveTo(-r, y)
    g.quadraticCurveTo(-r * 0.9, y - r * 0.95, -r * 0.25, y - r * 0.8)
    g.quadraticCurveTo(r * 0.1, y - r * 1.3, r * 0.5, y - r * 0.75)
    g.quadraticCurveTo(r * 1.05, y - r * 0.6, r, y)
    g.quadraticCurveTo(r * 0.6, y + r * 0.42, r * 0.35, y)
    g.quadraticCurveTo(0, y + r * 0.55, -r * 0.3, y)
    g.quadraticCurveTo(-r * 0.7, y + r * 0.4, -r, y)
  }, 0.6)
  g.restore()
}
const scarf = (g: G, color: string, dark: string, x: number, y: number, w: number, t: number): void => {
  const s = Math.sin(t * 2.4) * 0.8
  limb(g, dark, 1.7, [x + w * 0.7, y], [x + w + 1.6, y + 2.2 + s], [x + w + 1.2, y + 5 + s])
  blob(g, color, () => g.roundRect(x - w, y - 1.4, w * 2, 2.8, 1.4), 0.6)
}

type Draw = (g: G, p: Pose) => void
const hare: Draw = (g, p) => {
  const ear = Math.sin(p.t * 3) * 0.6
  for (const [x, lean] of [[-1.9, -0.13], [1.9, 0.2]] as const) {
    blob(g, "#b98a5e", () => oval(g, x + lean * 6 + ear * 0.3, -21.5, 1.5, 5.4, lean))
    blob(g, "#f3c9b4", () => oval(g, x + lean * 6 + ear * 0.3, -21, 0.6, 3.6, lean), 0)
  }
  blob(g, "#3f9c8f", () => oval(g, 0, -4.8, 4.4, 5))
  blob(g, "#b98a5e", () => oval(g, 0, -13, 4.5, 4.2))
  blob(g, "#f1dfc6", () => oval(g, -1, -11.2, 2.3, 1.8), 0)
  eye(g, -2.4, -13.8, 0.95, p)
  eye(g, 1.2, -13.8, 0.95, p)
  mouth(g, -0.8, -11, 1.1, p)
  blob(g, "#ffffff", () => g.rect(-1.5, -10.5, 1.4, 1.5), 0.4)
  scarf(g, "#e8b23c", "#c48b1c", 0, -8.6, 3.6, p.t)
}
const badger: Draw = (g, p) => {
  blob(g, "#8b3f4e", () => {
    g.moveTo(-7.6, 0)
    g.quadraticCurveTo(-8.6, -9.5, 0, -10)
    g.quadraticCurveTo(8.6, -9.5, 7.6, 0)
    g.closePath()
  })
  for (const y of [-3, -6]) line(g, "#f0d9a8", 0.8, [-7, y], [7, y])
  blob(g, "#f4f0e6", () => oval(g, -0.6, -12.2, 6.2, 4.4))
  blob(g, "#3b3f55", () => {
    g.moveTo(-5.2, -10.2)
    g.quadraticCurveTo(-4.4, -15.6, -1.9, -16.2)
    g.quadraticCurveTo(-1.6, -12, -3.6, -9.4)
    g.closePath()
  }, 0)
  blob(g, "#3b3f55", () => {
    g.moveTo(4.4, -10.2)
    g.quadraticCurveTo(3.6, -15.6, 0.8, -16.2)
    g.quadraticCurveTo(0.4, -12, 2.6, -9.4)
    g.closePath()
  }, 0)
  g.save()
  g.fillStyle = "#ffffff"
  for (const x of [-3.2, 2.2]) {
    g.beginPath()
    g.arc(x, -12.4, 1.3, 0, 7)
    g.fill()
  }
  g.restore()
  eye(g, -3.2, -12.4, 0.8, p)
  eye(g, 2.2, -12.4, 0.8, p)
  blob(g, INK, () => oval(g, -1.2, -10.4, 1.2, 0.8), 0)
  mouth(g, -1, -9.2, 1.2, p)
  // Flat cap.
  blob(g, "#5b7a3a", () => {
    g.moveTo(-6.8, -15)
    g.quadraticCurveTo(-3, -19.4, 3.6, -17.6)
    g.quadraticCurveTo(5.6, -16.4, 4.6, -15)
    g.closePath()
  })
}
const heron: Draw = (g, p) => {
  const sway = Math.sin(p.t * 1.7) * 0.7
  blob(g, "#7d97b8", () => oval(g, 1, -5, 4.6, 5.2, 0.15))
  blob(g, "#54698c", () => oval(g, 2.6, -4.6, 3, 4, 0.35), 0)
  limb(g, "#dfe8f2", 2.5, [0, -8.5], [1.8 + sway * 0.4, -12.5], [0.2 + sway, -16.5], [-0.4 + sway, -19])
  // Wound up in a long scarf.
  for (const [x, y] of [[1, -10.4], [1.5, -12.4], [1.1, -14.4]] as const) limb(g, y === -12.4 ? "#f4f0e6" : "#d2553f", 1.5, [x - 1.6 + sway * 0.5, y], [x + 1.6 + sway * 0.5, y - 0.3])
  blob(g, "#dfe8f2", () => oval(g, -0.6 + sway, -20.4, 2.9, 2.4))
  line(g, INK, 0.9, [0.6 + sway, -22], [4.6 + sway, -23.6])
  line(g, INK, 0.9, [1 + sway, -21.2], [5 + sway, -22])
  blob(g, "#f0a63a", () => {
    g.moveTo(-3 + sway, -21.2)
    g.lineTo(-9 + sway, -19.6 + (p.snowy > 0.3 ? -1 : 0))
    g.lineTo(-3 + sway, -19.2)
    g.closePath()
  }, 0.6)
  if (p.snowy > 0.3) line(g, INK, 0.6, [-3 + sway, -19.4], [-8 + sway, -17.6])
  eye(g, -1.3 + sway, -20.8, 0.8, p)
}
const mole: Draw = (g, p) => {
  blob(g, "#5a4a6b", () => {
    g.moveTo(-4.8, 0)
    g.quadraticCurveTo(-5.4, -12.4, 0, -13)
    g.quadraticCurveTo(5.4, -12.4, 4.8, 0)
    g.closePath()
  })
  blob(g, "#e97f52", () => {
    g.moveTo(-4.9, -1)
    g.quadraticCurveTo(-5, -4.6, -4.6, -5.6)
    g.lineTo(4.6, -5.6)
    g.quadraticCurveTo(5, -4.6, 4.9, -1)
    g.closePath()
  }, 0.5)
  blob(g, "#f6b6b0", () => oval(g, -4.6, -7.6, 1.9, 1.4))
  // Goggles.
  line(g, "#2f3550", 1.2, [-4.6, -10.4], [4.6, -10.4])
  for (const x of [-2.4, 1.6]) blob(g, "#bfe9f5", () => g.arc(x, -10.3, 1.9, 0, 7), 0.8)
  eye(g, -2.4, -10.2, 0.75, p)
  eye(g, 1.6, -10.2, 0.75, p)
  mouth(g, -1.4, -6.8, 1, p)
}
const owl: Draw = (g, p) => {
  blob(g, "#a56b43", () => {
    g.moveTo(-5, 0)
    g.quadraticCurveTo(-7, -11, -5.4, -18.6)
    g.lineTo(-2.4, -16.4)
    g.lineTo(2.4, -16.4)
    g.lineTo(5.4, -18.6)
    g.quadraticCurveTo(7, -11, 5, 0)
    g.closePath()
  })
  blob(g, "#efd9b4", () => oval(g, -0.4, -4.4, 3.4, 4), 0)
  for (const [x, y] of [[-1.8, -5.6], [0.8, -5.6], [-0.5, -3.4]] as const) line(g, "#a56b43", 0.6, [x - 0.7, y - 0.5], [x, y + 0.3], [x + 0.7, y - 0.5])
  for (const x of [-2.7, 1.9]) blob(g, "#fdf3dc", () => g.arc(x, -12.4, 2.6, 0, 7), 0.6)
  eye(g, -2.7, -12.4, 1.35, p)
  eye(g, 1.9, -12.4, 1.35, p)
  blob(g, "#f0a63a", () => {
    g.moveTo(-1.4, -11.6)
    g.lineTo(0.6, -11.6)
    g.lineTo(-0.5, p.snowy > 0.3 ? -8.6 : -9.6)
    g.closePath()
  }, 0.5)
  // Ear warmers.
  g.beginPath()
  g.arc(0, -13.4, 5.6, Math.PI * 1.14, Math.PI * 1.86)
  g.strokeStyle = "#c93b5c"
  g.lineWidth = 1.1
  g.stroke()
  for (const x of [-5.6, 5.6]) blob(g, "#e8607d", () => g.arc(x, -13, 1.7, 0, 7), 0.6)
}
const fox: Draw = (g, p) => {
  const tail = Math.sin(p.t * 2.6) * 1.4
  blob(g, "#dd6b2d", () => {
    g.moveTo(3, -1)
    g.quadraticCurveTo(11, -2, 9.6 + tail, -11)
    g.quadraticCurveTo(5.4, -9, 2.6, -5)
    g.closePath()
  })
  blob(g, "#fff3e0", () => oval(g, 9 + tail * 0.8, -9.4, 1.3, 2, -0.2), 0)
  blob(g, "#4b6fae", () => oval(g, -0.4, -4.6, 4.2, 4.8))
  blob(g, "#dd6b2d", () => {
    g.moveTo(-7.4, -10.4)
    g.quadraticCurveTo(-4.6, -11.8, -4.4, -14)
    g.lineTo(-4, -19.4)
    g.lineTo(-0.9, -16.4)
    g.lineTo(1.4, -16.4)
    g.lineTo(4.6, -19.4)
    g.quadraticCurveTo(5.6, -12, 2.6, -9.4)
    g.quadraticCurveTo(-2, -7.4, -7.4, -10.4)
  })
  blob(g, "#fff3e0", () => {
    g.moveTo(-7.2, -10.4)
    g.quadraticCurveTo(-3, -11, 1, -10.6)
    g.quadraticCurveTo(-1, -8, -7.2, -10.4)
  }, 0)
  blob(g, INK, () => g.arc(-7.2, -10.5, 0.9, 0, 7), 0)
  eye(g, -3.1, -13.3, 0.85, p)
  eye(g, 1.4, -13.3, 0.85, p)
  mouth(g, -3, -9.6, 1, p)
  scarf(g, "#f2ead8", "#c9bfa6", -0.6, -7.6, 3.2, p.t + 1)
}
const moose: Draw = (g, p) => {
  for (const s of [-1, 1] as const) {
    const at = (x: number, y: number): readonly [number, number] => [s * x - 0.4, y]
    limb(g, "#d9b98a", 1.7, at(2.4, -18), at(5.6, -20), at(9, -23.4))
    limb(g, "#d9b98a", 1.5, at(5.4, -20), at(5.8, -24))
    limb(g, "#d9b98a", 1.5, at(7.6, -21.8), at(10.6, -20.4))
  }
  blob(g, "#6d4630", () => {
    g.moveTo(-6.6, 0)
    g.quadraticCurveTo(-7.4, -9, 0, -9.8)
    g.quadraticCurveTo(7.4, -9, 6.6, 0)
    g.closePath()
  })
  blob(g, "#2f7a55", () => {
    g.moveTo(-6.6, 0)
    g.quadraticCurveTo(-7, -6.4, -5.4, -7.8)
    g.quadraticCurveTo(0, -5.4, 5.4, -7.8)
    g.quadraticCurveTo(7, -6.4, 6.6, 0)
    g.closePath()
  }, 0.5)
  blob(g, "#7b5138", () => {
    g.moveTo(-3.6, -18.4)
    g.quadraticCurveTo(0, -20.4, 3.4, -18.4)
    g.quadraticCurveTo(4.2, -14, 3.6, -11)
    g.quadraticCurveTo(-1, -6.6, -5.8, -10.2)
    g.quadraticCurveTo(-5.8, -13.6, -3.6, -18.4)
  })
  blob(g, "#c79a77", () => oval(g, -2, -10.6, 4, 2.6))
  for (const x of [-3.6, -0.8]) blob(g, INK, () => oval(g, x, -11.2, 0.5, 0.7), 0)
  mouth(g, -2.2, -9.6, 1.2, p)
  eye(g, -2.6, -15.8, 0.9, p)
  eye(g, 1.8, -15.8, 0.9, p)
}
const hob: Draw = (g, p) => {
  const b = Math.sin(p.t * 1.4) * 0.4
  // A hill with a face: moss, stones, a little tree on top.
  limb(g, "#7a5334", 1.1, [3, -20], [3.4, -25])
  for (const [y, w] of [[-24, 3], [-26.4, 2.2], [-28.4, 1.3]] as const) blob(g, "#2f7a55", () => {
    g.moveTo(3.4 - w, y)
    g.lineTo(3.4 + w, y)
    g.lineTo(3.4, y - 3.2)
    g.closePath()
  }, 0.5)
  blob(g, "#7f8aa6", () => {
    g.moveTo(-8.4, 0)
    g.quadraticCurveTo(-10, -8, -7.4, -13)
    g.quadraticCurveTo(-6, -20.6 - b, 0, -21 - b)
    g.quadraticCurveTo(7, -20.6 - b, 8, -13)
    g.quadraticCurveTo(10.4, -7, 8.4, 0)
    g.closePath()
  })
  blob(g, "#f5f9ff", () => {
    g.moveTo(-6.8, -14.8)
    g.quadraticCurveTo(-5, -21.4 - b, 0, -21.6 - b)
    g.quadraticCurveTo(6.4, -21 - b, 7.4, -14.8)
    g.quadraticCurveTo(5.4, -17.6, 3.2, -15.8)
    g.quadraticCurveTo(0.6, -18, -1.6, -15.8)
    g.quadraticCurveTo(-4.4, -17.6, -6.8, -14.8)
  }, 0.6)
  line(g, "#5e6884", 0.7, [4.4, -4], [6.4, -5.6], [6, -8])
  line(g, "#5e6884", 0.7, [-6.6, -3], [-5.2, -5])
  eye(g, -3.2, -12.2, 1.2, p)
  eye(g, 1.8, -12.2, 1.2, p)
  blob(g, "#939ebb", () => oval(g, -1, -9.6, 2, 1.5), 0.6)
  mouth(g, -0.9, -6.6, 2.2, p)
}
const DRAW: Readonly<Record<RivalId, Draw>> = { hare, badger, heron, mole, owl, fox, moose, hob }
const ARM: Readonly<Record<RivalId, { color: string; mitten: string; w: number; x: number; y: number; reach: number; top: number; r: number }>> = {
  hare: { color: "#3f9c8f", mitten: "#e8b23c", w: 1.8, x: 2.6, y: -7, reach: 5.6, top: -15.4, r: 4 },
  badger: { color: "#8b3f4e", mitten: "#f0d9a8", w: 2.7, x: 5, y: -7.4, reach: 6.6, top: -16.4, r: 5.2 },
  heron: { color: "#54698c", mitten: "#7d97b8", w: 2, x: 3, y: -7.4, reach: 7, top: -21.4, r: 2.8 },
  mole: { color: "#5a4a6b", mitten: "#f6b6b0", w: 2.2, x: 3.4, y: -5, reach: 5, top: -11.8, r: 3.8 },
  owl: { color: "#7d4c2c", mitten: "#a56b43", w: 2.6, x: 4.6, y: -8, reach: 5.6, top: -16, r: 4.4 },
  fox: { color: "#4b6fae", mitten: "#f2ead8", w: 1.8, x: 2.6, y: -6.6, reach: 5.8, top: -15.6, r: 3.6 },
  moose: { color: "#2f7a55", mitten: "#d2553f", w: 2.6, x: 5, y: -7, reach: 6.4, top: -17.4, r: 3.8 },
  hob: { color: "#7f8aa6", mitten: "#939ebb", w: 3.4, x: 7, y: -9, reach: 7.4, top: -18, r: 6 },
}
/** Where the ball leaves its hand is the simulation's; the arm only has to look it. */
export function drawRival(g: G, id: RivalId, p: Pose): void {
  const a = ARM[id]
  g.save()
  // It leans away as the arm goes back, and into the throw.
  g.rotate(p.back * 0.16 - p.after * 0.16 + (p.snowy > 0 ? Math.sin(p.t * 26) * 0.05 * p.snowy : 0))
  throwing(g, a.color, a.mitten, a.w, a.x, a.y, p, a.reach, -1)
  DRAW[id](g, p)
  dusted(g, a.top + a.r * 0.35, a.r, p.snowy)
  g.restore()
}

// ─── The child's own, made of snow ───────────────────────────────────────────

export type ShapeId = "bear" | "cat" | "puffin" | "turtle" | "whale" | "dragon"
export type HatId = "none" | "bobble" | "holly" | "bucket" | "antlers" | "kettle" | "top" | "crown"
export type BallId = "plain" | "glitter" | "berry" | "feather" | "comet"
const SNOW = "#f7fbff"
const SHADE = "#c9dcf2"
/** The top of the head, where a hat sits. */
const CROWN: Readonly<Record<ShapeId, readonly [number, number, number]>> = { bear: [0, -17.2, 1], cat: [0.3, -16.8, 0.95], puffin: [0.4, -18.2, 0.8], turtle: [2.4, -15.8, 0.8], whale: [0.4, -15.6, 1.1], dragon: [1.4, -18, 0.8] }

const body = (g: G, rx: number, ry: number): void => {
  blob(g, SNOW, () => oval(g, 0, -ry, rx, ry))
  // The shadow side, away from the light.
  blob(g, SHADE, () => {
    g.moveTo(-rx * 0.9, -ry * 1.1)
    g.quadraticCurveTo(-rx * 0.85, -ry * 0.1, rx * 0.3, -ry * 0.12)
    g.quadraticCurveTo(-rx * 0.5, -ry * 0.5, -rx * 0.9, -ry * 1.1)
  }, 0)
}
const SHAPE: Readonly<Record<ShapeId, Draw>> = {
  bear: (g, p) => {
    body(g, 5.8, 5)
    for (const x of [-3.5, 3.5]) blob(g, SNOW, () => g.arc(x, -16.6, 1.8, 0, 7))
    blob(g, SNOW, () => oval(g, 0, -12.8, 5, 4.5))
    blob(g, SHADE, () => oval(g, 1.6, -11.6, 2.3, 1.7), 0.5)
    blob(g, INK, () => oval(g, 2.4, -12.3, 0.9, 0.6), 0)
    eye(g, -0.8, -13.8, 0.9, p)
    eye(g, 3.2, -14, 0.9, p)
    mouth(g, 1.9, -11, 1, p)
  },
  cat: (g, p) => {
    const t = Math.sin(p.t * 2) * 1.4
    limb(g, SNOW, 1.9, [-4, -2], [-8, -3], [-8.6 + t * 0.4, -8 - t])
    body(g, 4.8, 5)
    blob(g, SNOW, () => {
      g.moveTo(-4.6, -12)
      g.lineTo(-4.3, -18.8)
      g.lineTo(-1.1, -16.4)
      g.lineTo(1.7, -16.4)
      g.lineTo(5, -18.8)
      g.quadraticCurveTo(6.2, -9, 0.4, -8.8)
      g.quadraticCurveTo(-4.6, -9, -4.6, -12)
    })
    eye(g, -0.8, -13.2, 1, p)
    eye(g, 3, -13.2, 1, p)
    blob(g, "#f1909b", () => oval(g, 1.4, -11.6, 0.8, 0.5), 0)
    mouth(g, 1.4, -10.6, 0.9, p)
    for (const y of [-11.4, -10.4]) {
      line(g, INK, 0.35, [4, y], [7.4, y - 0.4])
      line(g, INK, 0.35, [-2, y], [-5.4, y - 0.4])
    }
  },
  puffin: (g, p) => {
    body(g, 4.6, 7)
    blob(g, SHADE, () => oval(g, -3.8, -7, 1.7, 4.2, 0.2))
    blob(g, SNOW, () => oval(g, 0.4, -14.6, 4, 3.8))
    blob(g, "#f0862f", () => {
      g.moveTo(3.4, -16.4)
      g.quadraticCurveTo(8.2, -15.6, 8, -12.4)
      g.lineTo(3.6, -12.4)
      g.closePath()
    }, 0.6)
    line(g, "#ffd34d", 0.8, [5.2, -16], [5.2, -12.6])
    line(g, "#4b6fae", 0.8, [3.8, -16.2], [3.8, -12.6])
    eye(g, 1.4, -15.2, 1, p)
    if (p.snowy > 0.3 || p.back > 0.3) line(g, INK, 0.6, [3.8, -12.2], [7.2, -11.2])
  },
  turtle: (g, p) => {
    blob(g, SHADE, () => {
      g.moveTo(-8, -1)
      g.quadraticCurveTo(-8, -11, -1.6, -11.4)
      g.quadraticCurveTo(4.4, -11, 4.6, -1)
      g.closePath()
    })
    for (const [x, y] of [[-4.6, -4], [-1.4, -7.4], [1.6, -4]] as const) blob(g, SNOW, () => {
      for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos(i * 1.047) * 1.8, y + Math.sin(i * 1.047) * 1.8)
      g.closePath()
    }, 0.5)
    limb(g, SNOW, 3, [2.6, -4], [3, -10])
    blob(g, SNOW, () => oval(g, 2.8, -12.4, 4, 3.6))
    eye(g, 2.2, -13.2, 0.9, p)
    eye(g, 5.2, -13.2, 0.9, p)
    mouth(g, 3.8, -10.9, 1.1, p)
  },
  whale: (g, p) => {
    const t = Math.sin(p.t * 2) * 1.2
    blob(g, SNOW, () => {
      g.moveTo(-5.4, -4)
      g.quadraticCurveTo(-10, -5, -9.6, -12 - t)
      g.quadraticCurveTo(-7.8, -10.6, -7, -11.4)
      g.quadraticCurveTo(-5, -9, -3, -9)
      g.closePath()
    })
    blob(g, SNOW, () => {
      g.moveTo(-7, -3)
      g.quadraticCurveTo(-6.4, -15.6, 1, -15.8)
      g.quadraticCurveTo(7.4, -15.4, 7, -7)
      g.quadraticCurveTo(6.6, 0, 0, 0)
      g.quadraticCurveTo(-6, 0, -7, -3)
    })
    blob(g, SHADE, () => {
      g.moveTo(-4, -1)
      g.quadraticCurveTo(4, -5.6, 6.9, -6.6)
      g.quadraticCurveTo(6.4, -0.4, 0, -0.4)
      g.closePath()
    }, 0)
    for (const x of [0.6, 2.8, 5]) line(g, INK, 0.35, [x, -4.6 - x * 0.24], [x - 0.6, -1.4])
    for (const [dx, s] of [[-1.4, 1], [1.4, -1]] as const) line(g, "#8fc4ea", 0.9, [0.4, -16.2], [0.4 + dx * 0.4, -18.6], [0.4 + dx * 1.7, -18.4 + s * 0.4])
    eye(g, 0.8, -10, 0.95, p)
    eye(g, 4.8, -10.2, 0.95, p)
    mouth(g, 3, -8, 1.2, p)
  },
  dragon: (g, p) => {
    const w = Math.sin(p.t * 3) * 1.3
    limb(g, SNOW, 2.2, [-3, -2], [-7.4, -1.6], [-9.6, -5])
    blob(g, SHADE, () => {
      g.moveTo(-3, -8)
      g.quadraticCurveTo(-7, -16 - w, -11, -13.6 - w)
      g.quadraticCurveTo(-9.4, -11.4, -9.6, -9.4)
      g.quadraticCurveTo(-7.4, -9.4, -6.4, -7)
      g.quadraticCurveTo(-4.6, -7.4, -3, -5.4)
      g.closePath()
    })
    body(g, 4.8, 5.2)
    for (const [x, y] of [[-3.4, -13.6], [-3.6, -10.8], [-1.6, -16.4]] as const) blob(g, "#8fc4ea", () => {
      g.moveTo(x + 1.2, y - 1)
      g.lineTo(x - 2, y - 1.6)
      g.lineTo(x + 0.8, y + 1.2)
      g.closePath()
    }, 0.5)
    blob(g, SNOW, () => {
      g.moveTo(-3.2, -11)
      g.quadraticCurveTo(-3.4, -18, 1.4, -18)
      g.quadraticCurveTo(4, -18, 4.6, -14.6)
      g.quadraticCurveTo(8.4, -14.6, 8.2, -11.6)
      g.quadraticCurveTo(7, -9, 1.4, -9)
      g.quadraticCurveTo(-3, -9, -3.2, -11)
    })
    for (const x of [6, 7.4]) blob(g, INK, () => g.arc(x, -13, 0.4, 0, 7), 0)
    eye(g, 0.6, -14.6, 0.9, p)
    eye(g, 3.4, -14.8, 0.9, p)
    mouth(g, 4.4, -11, 1.2, p)
  },
}
export function drawHat(g: G, id: HatId, t: number): void {
  switch (id) {
    case "none":
      return
    case "bobble":
      blob(g, "#d2553f", () => {
        g.moveTo(-4, 1)
        g.quadraticCurveTo(-3.8, -4.6, 0, -4.8)
        g.quadraticCurveTo(3.8, -4.6, 4, 1)
        g.closePath()
      })
      blob(g, "#f4f0e6", () => g.roundRect(-4.5, -0.6, 9, 2.4, 1.2), 0.6)
      blob(g, "#f4f0e6", () => g.arc(0, -5.6, 1.7, 0, 7), 0.6)
      return
    case "holly":
      for (const s of [-1, 1]) blob(g, "#2f7a55", () => {
        g.moveTo(0, 0.4)
        g.quadraticCurveTo(s * 1.6, -3, s * 3, -2)
        g.quadraticCurveTo(s * 3.6, -3.4, s * 5, -2.6)
        g.quadraticCurveTo(s * 4.4, 0, s * 2.8, 0)
        g.quadraticCurveTo(s * 1.6, 1.2, 0, 0.4)
      }, 0.6)
      for (const [x, y] of [[-0.9, -0.4], [0.9, -0.5], [0, -1.8]] as const) blob(g, "#d5324a", () => g.arc(x, y, 1, 0, 7), 0.5)
      return
    case "bucket":
      blob(g, "#8d9bb5", () => {
        g.moveTo(-4.2, 0.8)
        g.lineTo(-3, -5.6)
        g.lineTo(3, -5.6)
        g.lineTo(4.2, 0.8)
        g.closePath()
      })
      line(g, "#5e6884", 0.8, [-3.9, -1], [3.9, -1])
      g.beginPath()
      g.arc(0, -0.4, 4.6, 0.2, Math.PI - 0.2)
      g.strokeStyle = INK
      g.lineWidth = 0.6
      g.stroke()
      return
    case "antlers":
      for (const s of [-1, 1]) {
        limb(g, "#8a5c38", 0.9, [s * 1.6, 0.6], [s * 3, -3.6], [s * 5.2, -6])
        limb(g, "#8a5c38", 0.8, [s * 2.8, -3], [s * 2, -6])
      }
      return
    case "kettle":
      blob(g, "#3f6f9e", () => oval(g, 0, -2, 4.2, 3))
      limb(g, "#3f6f9e", 1.1, [3.6, -2], [6, -4.6])
      blob(g, "#2f4f75", () => oval(g, 0, -4.8, 2, 0.8), 0.6)
      blob(g, "#ffd34d", () => g.arc(0, -6, 0.8, 0, 7), 0.5)
      return
    case "top":
      blob(g, "#2f3550", () => g.rect(-2.9, -7, 5.8, 7))
      line(g, "#d2553f", 1.3, [-2.6, -1.6], [2.6, -1.6])
      blob(g, "#2f3550", () => g.roundRect(-5.2, -0.6, 10.4, 1.7, 0.8))
      return
    case "crown":
      blob(g, "#2f7a55", () => g.roundRect(-4.4, -0.8, 8.8, 2, 1), 0.6)
      for (const x of [-3.2, -1, 1.2, 3.4]) {
        blob(g, "#fff8e6", () => g.rect(x - 0.5, -3.8, 1, 3), 0.4)
        blob(g, "#ffc93d", () => oval(g, x + Math.sin(t * 7 + x) * 0.15, -5, 0.65, 1.2), 0.3)
      }
  }
}
export function drawChild(g: G, shape: ShapeId, hat: HatId, p: Pose): void {
  g.save()
  g.rotate(-p.back * 0.2 + p.after * 0.2 + (p.snowy > 0 ? Math.sin(p.t * 26) * 0.05 : 0))
  SHAPE[shape](g, p)
  scarf(g, "#2f8f6b", "#1f6b4e", 0, shape === "turtle" ? -9 : shape === "whale" ? -3.4 : -8.6, shape === "whale" ? 6 : 3.8, p.t)
  const [x, y, k] = CROWN[shape]
  g.save()
  g.translate(x, y)
  g.scale(k, k)
  drawHat(g, hat, p.t)
  g.restore()
  const top = CROWN[shape][1]
  dusted(g, top + 2.4, 4.4, p.snowy)
  throwing(g, SNOW, "#2f8f6b", 2.2, -1.4, -8, p, 6.6, 1)
  g.restore()
}
