// The four suit marks, ours: berry and maple warm, fern and mushroom cool.
// Each has its own colour and its own outline (a ball, a star, a tall triangle,
// an umbrella), so neither colour nor size is needed to tell them apart.

export type G = CanvasRenderingContext2D

export const SUIT_NAMES = ["berries", "ferns", "maples", "mushrooms"] as const

/** Ink for the rank and the mark: all at least 4.5 to 1 on both papers. */
export const INK = ["#b5122f", "#0b5c43", "#b04400", "#2e3a8c"] as const
const DEEP = ["#7d0a20", "#063d2c", "#7a2e00", "#1d2560"] as const
const LIT = ["#e8566d", "#2f9a72", "#e8853a", "#6a78d8"] as const

function berry(g: G): void {
  g.beginPath()
  g.arc(-0.2, 0.17, 0.27, 0, Math.PI * 2)
  g.arc(0.2, 0.17, 0.27, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.arc(0, -0.08, 0.27, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.moveTo(0, -0.26)
  g.quadraticCurveTo(0.05, -0.52, 0.34, -0.48)
  g.quadraticCurveTo(0.28, -0.24, 0, -0.26)
  g.fill()
  g.beginPath()
  g.moveTo(0, -0.26)
  g.quadraticCurveTo(-0.05, -0.52, -0.34, -0.48)
  g.quadraticCurveTo(-0.28, -0.24, 0, -0.26)
  g.fill()
}

function fern(g: G): void {
  // Leaflets in pairs, long at the foot, a point at the top.
  const rows = [
    [0.3, 0.46],
    [0.09, 0.38],
    [-0.11, 0.28],
    [-0.28, 0.17],
  ] as const
  for (const [y, x] of rows) {
    for (const d of [-1, 1]) {
      g.beginPath()
      g.moveTo(0, y - 0.09)
      g.quadraticCurveTo(d * x * 0.75, y - 0.2, d * x, y - 0.12)
      g.quadraticCurveTo(d * x * 0.8, y + 0.07, 0, y + 0.1)
      g.fill()
    }
  }
  g.beginPath()
  g.moveTo(0, -0.52)
  g.quadraticCurveTo(0.12, -0.34, 0.05, 0.5)
  g.lineTo(-0.05, 0.5)
  g.quadraticCurveTo(-0.12, -0.34, 0, -0.52)
  g.fill()
}

const MAPLE: readonly (readonly [number, number])[] = [
  [0, -0.52],
  [0.11, -0.27],
  [0.24, -0.36],
  [0.22, -0.13],
  [0.5, -0.17],
  [0.38, 0.04],
  [0.46, 0.13],
  [0.19, 0.27],
  [0.21, 0.36],
  [0.04, 0.31],
]

function maple(g: G): void {
  g.beginPath()
  for (const [x, y] of MAPLE) g.lineTo(x, y)
  g.lineTo(0.035, 0.52)
  g.lineTo(-0.035, 0.52)
  for (const [x, y] of [...MAPLE].reverse()) g.lineTo(-x, y)
  g.closePath()
  g.fill()
}

function mushroom(g: G): void {
  g.beginPath()
  g.moveTo(-0.5, 0.06)
  g.bezierCurveTo(-0.5, -0.36, -0.26, -0.5, 0, -0.5)
  g.bezierCurveTo(0.26, -0.5, 0.5, -0.36, 0.5, 0.06)
  g.quadraticCurveTo(0, 0.2, -0.5, 0.06)
  g.fill()
  g.beginPath()
  g.moveTo(-0.13, 0.08)
  g.quadraticCurveTo(-0.1, 0.3, -0.2, 0.47)
  g.quadraticCurveTo(0, 0.55, 0.2, 0.47)
  g.quadraticCurveTo(0.1, 0.3, 0.13, 0.08)
  g.fill()
}

const SHAPES = [berry, fern, maple, mushroom] as const

/** A suit mark, `size` across, its middle at x, y. Large ones get their veins, spots and shine. */
export function drawSuit(g: G, suit: number, x: number, y: number, size: number, color?: string): void {
  g.save()
  g.translate(x, y)
  g.scale(size, size)
  g.fillStyle = color ?? (INK[suit] as string)
  ;(SHAPES[suit] as (g: G) => void)(g)
  if (!color && size >= 13) {
    if (suit === 0) {
      g.fillStyle = LIT[0]
      for (const [a, b] of [
        [-0.28, 0.08],
        [0.12, 0.08],
        [-0.08, -0.17],
      ] as const) {
        g.beginPath()
        g.arc(a, b, 0.07, 0, Math.PI * 2)
        g.fill()
      }
    } else if (suit === 3) {
      g.fillStyle = "#f3f0ff"
      for (const [a, b, r] of [
        [-0.22, -0.17, 0.085],
        [0.05, -0.3, 0.075],
        [0.25, -0.1, 0.07],
      ] as const) {
        g.beginPath()
        g.arc(a, b, r, 0, Math.PI * 2)
        g.fill()
      }
    }
    if (size >= 24 && (suit === 1 || suit === 2)) {
      g.strokeStyle = suit === 1 ? LIT[1] : LIT[2]
      g.lineWidth = 0.03
      g.lineCap = "round"
      g.beginPath()
      if (suit === 1) {
        g.moveTo(0, 0.42)
        g.lineTo(0, -0.38)
      } else {
        for (const [a, b] of [
          [0, -0.36],
          [0.32, -0.08],
          [-0.32, -0.08],
          [0.26, 0.12],
          [-0.26, 0.12],
        ] as const) {
          g.moveTo(0, 0.28)
          g.lineTo(a, b)
        }
      }
      g.stroke()
    }
  }
  g.restore()
}

export const deepInk = (suit: number) => DEEP[suit] as string
export const litInk = (suit: number) => LIT[suit] as string

export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const
export const RANK_NAMES = ["Ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Jay", "Quail", "Kingfisher"] as const

export function roundRect(g: G, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}
