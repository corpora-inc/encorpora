// Burr's guests, drawn small in the same round hand as Burr: each in a box a
// hundred wide, standing on y = 0, facing left. `t` keeps them breathing.

import type { GuestShape } from "../core/guests.ts"
import type { G } from "./suits.ts"

const TAU = Math.PI * 2
const dot = (g: G, x: number, y: number, rx: number, ry: number, color: string, turn = 0) => {
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, TAU)
  g.fill()
}
const line = (g: G, color: string, width: number, ...points: number[]) => {
  g.strokeStyle = color
  g.lineWidth = width
  g.lineCap = "round"
  g.lineJoin = "round"
  g.beginPath()
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i] as number, points[i + 1] as number)
  g.stroke()
}
const eye = (g: G, x: number, y: number, r: number) => {
  dot(g, x, y, r, r * 1.1, "#241a16")
  dot(g, x - r * 0.3, y - r * 0.4, r * 0.36, r * 0.36, "#fff")
}
/** A small bird: body, belly, wing, tail, beak. */
function bird(g: G, t: number, back: string, belly: string, breast: string, tail: number): void {
  const bob = Math.sin(t * 5) * 2
  line(g, "#5b4030", 4, -4, -14, -4, 0)
  line(g, "#5b4030", 4, 10, -14, 10, 0)
  g.save()
  g.translate(0, bob)
  line(g, back, 11, 30, -34, 54, -34 - tail)
  dot(g, 6, -34, 32, 25, back)
  dot(g, -2, -27, 25, 18, belly)
  dot(g, -16, -36, 17, 17, breast)
  dot(g, -15, -56, 20, 18, back)
  dot(g, -22, -51, 12, 11, breast)
  dot(g, 16, -36, 20, 12, "rgba(40,26,18,0.35)", 0.35)
  g.fillStyle = "#e0a030"
  g.beginPath()
  g.moveTo(-33, -60)
  g.lineTo(-48, -54)
  g.lineTo(-33, -50)
  g.fill()
  eye(g, -20, -60, 4.4)
  g.restore()
}
/** Two pairs of wings that beat, from the shoulder. */
function wings(g: G, t: number, speed: number, paint: (side: number) => void): void {
  for (const side of [1, -1]) {
    g.save()
    g.scale(side * (0.45 + 0.55 * Math.abs(Math.sin(t * speed))), 1)
    paint(side)
    g.restore()
  }
}

const DRAW: Readonly<Record<GuestShape, (g: G, t: number) => void>> = {
  ladybird: (g, t) => {
    for (const x of [-20, 0, 20]) line(g, "#241a16", 4, x, -10, x - 6 + Math.sin(t * 8 + x) * 3, 0)
    dot(g, -30, -20, 15, 14, "#241a16")
    dot(g, 2, -22, 34, 24, "#d8352b")
    line(g, "#241a16", 3, 4, -46, 8, 2)
    for (const [x, y] of [[-14, -30], [-10, -13], [20, -31], [22, -12]] as const) dot(g, x, y, 6, 6, "#241a16")
    dot(g, -35, -25, 4, 4, "#fff")
    line(g, "#241a16", 3, -38, -32, -46, -42)
    line(g, "#241a16", 3, -32, -34, -36, -46)
  },
  snail: (g, t) => {
    const s = Math.sin(t * 2) * 3
    g.fillStyle = "#d9b98c"
    g.beginPath()
    g.moveTo(-46 - s, 0)
    g.quadraticCurveTo(-52 - s, -26, -34 - s, -28)
    g.quadraticCurveTo(-24, -10, 10, -10)
    g.quadraticCurveTo(40, -8, 52 + s, 0)
    g.fill()
    line(g, "#d9b98c", 4, -42 - s, -24, -50 - s, -44)
    line(g, "#d9b98c", 4, -34 - s, -26, -34 - s, -46)
    dot(g, -50 - s, -45, 4, 4, "#241a16")
    dot(g, -34 - s, -47, 4, 4, "#241a16")
    dot(g, 8, -32, 30, 28, "#b0673a")
    g.strokeStyle = "#7c4322"
    g.lineWidth = 5
    g.beginPath()
    for (let i = 0; i <= 40; i++) {
      const a = i * 0.36
      const r = 24 - i * 0.55
      g.lineTo(8 + Math.cos(a) * r, -32 + Math.sin(a) * r)
    }
    g.stroke()
  },
  robin: (g, t) => bird(g, t, "#8a6a48", "#f3ead8", "#e0662c", 2),
  wren: (g, t) => bird(g, t, "#8f5c34", "#d9b48a", "#c79a6c", 22),
  butterfly: (g, t) => {
    g.translate(0, -34)
    wings(g, t, 4, () => {
      dot(g, 24, -14, 25, 21, "#fbf7ea", -0.5)
      dot(g, 37, -20, 12, 12, "#f0902c", -0.5)
      dot(g, 19, 14, 17, 15, "#eef0d6", 0.4)
    })
    line(g, "#4a3a30", 7, 0, -16, 0, 18)
    line(g, "#4a3a30", 2.4, 0, -18, -9, -32)
    line(g, "#4a3a30", 2.4, 0, -18, 9, -32)
  },
  frog: (g, t) => {
    const puff = 1 + Math.sin(t * 3) * 0.08
    dot(g, 26, -14, 24, 14, "#5d8f34", -0.3)
    line(g, "#5d8f34", 8, 30, -6, 48, -2)
    dot(g, 0, -24, 36, 23, "#74aa42", -0.2)
    dot(g, -16, -14, 20 * puff, 12 * puff, "#e6eebc")
    line(g, "#5d8f34", 8, -14, -10, -18, 0, -28, 0)
    dot(g, -20, -36, 21, 15, "#74aa42")
    dot(g, -26, -51, 9, 9, "#74aa42")
    eye(g, -27, -52, 5.4)
    line(g, "#3d6420", 3, -39, -32, -24, -28, -8, -32)
  },
  mouse: (g, t) => {
    line(g, "#d9a08a", 4, 30, -8, 50, -6, 58, -20 + Math.sin(t * 3) * 5)
    dot(g, 6, -21, 32, 21, "#a87b52")
    dot(g, -4, -11, 24, 11, "#f3e6d2")
    dot(g, -26, -27, 20, 16, "#a87b52", 0.2)
    dot(g, -14, -46, 13, 14, "#a87b52")
    dot(g, -14, -45, 8, 9, "#e8a892")
    dot(g, -46, -24 + Math.sin(t * 9), 4, 4, "#d98070")
    eye(g, -30, -31, 5)
    line(g, "#fff7ea", 1.6, -40, -22, -28, -16)
    line(g, "#fff7ea", 1.6, -40, -24, -27, -22)
  },
  bee: (g, t) => {
    g.translate(0, -30 + Math.sin(t * 4) * 3)
    g.globalAlpha *= 0.75
    dot(g, 4, -26, 13, 20 + Math.sin(t * 40) * 3, "#eaf4f8", 0.5)
    dot(g, 18, -23, 10, 16 + Math.sin(t * 40) * 3, "#eaf4f8", 0.8)
    g.globalAlpha /= 0.75
    dot(g, 4, 0, 32, 23, "#f0b92e")
    g.save()
    g.beginPath()
    g.ellipse(4, 0, 32, 23, 0, 0, TAU)
    g.clip()
    g.fillStyle = "#2e221b"
    g.fillRect(-8, -30, 12, 60)
    g.fillRect(14, -30, 11, 60)
    g.restore()
    dot(g, 34, 0, 8, 10, "#fbf4e2")
    dot(g, -27, 0, 14, 14, "#2e221b")
    eye(g, -32, -3, 4)
    dot(g, -32.6, -4, 2, 2, "#fff")
  },
  spider: (g, t) => {
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) line(g, "#4b3524", 3.4, 0, -24, d * (22 + i * 6), -40 + i * 7 + Math.sin(t * 5 + i) * 2, d * (30 + i * 7), 0)
    dot(g, 6, -30, 24, 21, "#9a6a3a")
    for (const [x, y] of [[6, -42], [6, -32], [6, -22], [-4, -32], [16, -32]] as const) dot(g, x, y, 3.6, 3.6, "#f6ead0")
    dot(g, -18, -22, 12, 11, "#6f4a2a")
    eye(g, -22, -25, 3.6)
    eye(g, -14, -26, 3)
  },
  beetle: (g, t) => {
    for (const x of [-12, 6, 24]) line(g, "#2a1a16", 5, x, -10, x + 8, 0)
    dot(g, 14, -21, 34, 19, "#5a2a22")
    line(g, "#3a1a16", 3, -14, -28, 44, -24)
    dot(g, -22, -20, 15, 15, "#33201c")
    const o = Math.sin(t * 3) * 3
    line(g, "#7c3424", 7, -32, -24, -48, -34 - o, -54, -26 - o)
    line(g, "#7c3424", 7, -32, -16, -50, -12 + o, -56, -18 + o)
    eye(g, -26, -26, 3.6)
  },
  newt: (g, t) => {
    const w = Math.sin(t * 3) * 4
    line(g, "#6a5a34", 13, 10, -14, 36, -12 + w, 56, -8 - w)
    dot(g, -4, -15, 28, 12, "#7d6c3e")
    dot(g, -4, -9, 24, 6, "#ee9a3a")
    for (const x of [-20, 14]) line(g, "#7d6c3e", 6, x, -10, x - 8, 0)
    dot(g, -34, -18, 17, 11, "#7d6c3e", 0.1)
    for (const x of [-12, 0, 12]) dot(g, x, -20, 3, 3, "#453a1e")
    eye(g, -38, -22, 4)
  },
  dragonfly: (g, t) => {
    g.translate(0, -34)
    g.globalAlpha *= 0.7
    for (const [y, a] of [[-6, -0.25], [4, 0.2]] as const) for (const d of [-1, 1]) dot(g, d * 27, y - Math.sin(t * 24 + y) * 4, 27, 7, "#cfeef2", d * a)
    g.globalAlpha /= 0.7
    line(g, "#2f8fa0", 7, 0, -6, 2, 36)
    dot(g, 0, -4, 8, 12, "#277383")
    dot(g, -5, -17, 7, 7, "#1f5f6e")
    dot(g, 5, -17, 7, 7, "#1f5f6e")
  },
  mole: (g, t) => {
    dot(g, 4, -2, 50, 9, "#6a4a2e")
    dot(g, 6, -26, 33, 26, "#4a4350")
    dot(g, -20, -24, 20, 17, "#4a4350")
    dot(g, -42, -21 + Math.sin(t * 8) * 1.5, 9, 7, "#e39a92")
    dot(g, -22, -6, 13, 8, "#e9b0a4", 0.2)
    dot(g, 12, -6, 13, 8, "#e9b0a4")
    line(g, "#241d28", 3, -29, -29, -23, -28)
  },
  bat: (g, t) => {
    g.translate(0, -36)
    wings(g, t, 5, () => {
      g.fillStyle = "#5a4558"
      g.beginPath()
      g.moveTo(4, -8)
      g.quadraticCurveTo(28, -34, 54, -14)
      g.quadraticCurveTo(46, -8, 44, 6)
      g.quadraticCurveTo(34, -2, 28, 12)
      g.quadraticCurveTo(18, 2, 6, 14)
      g.fill()
    })
    dot(g, 0, 2, 13, 18, "#7a5e6c")
    dot(g, 0, -14, 13, 12, "#8a6c7a")
    for (const d of [-1, 1]) {
      dot(g, d * 9, -27, 6, 11, "#7a5e6c", d * 0.3)
      eye(g, d * 5, -15, 3.4)
    }
  },
  glowworm: (g, t) => {
    const glow = 0.6 + 0.4 * Math.sin(t * 2.4)
    const light = g.createRadialGradient(34, -14, 2, 34, -14, 38)
    light.addColorStop(0, `rgba(214, 255, 120, ${0.9 * glow})`)
    light.addColorStop(1, "rgba(200, 255, 100, 0)")
    g.fillStyle = light
    g.fillRect(-8, -56, 84, 84)
    for (let i = 0; i < 6; i++) dot(g, -26 + i * 12, -13 - Math.abs(Math.sin(t * 2 + i)) * 3, 11, 11, i > 3 ? "#d6f07a" : i % 2 ? "#7a5a3c" : "#8f6c48")
    dot(g, -38, -15, 11, 11, "#4c3626")
    eye(g, -41, -18, 3.6)
  },
  owl: (g, t) => {
    const bob = Math.round(Math.sin(t * 1.8)) * 4
    dot(g, 0, -30, 30, 31, "#8a6a4a")
    dot(g, 0, -22, 21, 22, "#ecdcc0")
    for (const [x, y] of [[-9, -28], [0, -22], [9, -28], [-5, -14], [6, -13]] as const) dot(g, x, y, 3, 4, "#9a7a58")
    dot(g, 26, -28, 9, 22, "#6d5238", -0.15)
    dot(g, -26, -28, 9, 22, "#6d5238", 0.15)
    g.translate(0, bob)
    dot(g, 0, -62, 29, 22, "#8a6a4a")
    for (const d of [-1, 1]) {
      dot(g, d * 12, -62, 12, 12, "#f4e6c8")
      dot(g, d * 12, -62, 8, 8, "#f2c22e")
      eye(g, d * 12, -62, 5)
    }
    g.fillStyle = "#c8902e"
    g.beginPath()
    g.moveTo(-5, -57)
    g.lineTo(5, -57)
    g.lineTo(0, -48)
    g.fill()
    line(g, "#d8a040", 5, -9, 0, -9, -4)
    line(g, "#d8a040", 5, 9, 0, 9, -4)
  },
  squirrel: (g, t) => {
    const w = Math.sin(t * 3) * 3
    dot(g, 34, -40 + w, 15, 32, "#b8562a", 0.25)
    dot(g, 40, -62 + w, 15, 14, "#cf6a34")
    dot(g, 4, -25, 25, 24, "#b8562a")
    dot(g, -5, -20, 14, 17, "#f5e6d0")
    dot(g, -18, -50, 18, 16, "#b8562a")
    for (const x of [-26, -10]) {
      line(g, "#b8562a", 7, x, -62, x - 1, -74)
      line(g, "#7a3418", 3, x - 1, -74, x - 1, -80)
    }
    dot(g, -34, -46, 3.6, 3, "#4a2416")
    eye(g, -23, -53, 4.6)
    dot(g, -26, -26, 9, 8, "#8a5a2c")
    line(g, "#b8562a", 7, -8, -30, -20, -26)
    dot(g, 2, -4, 18, 6, "#a04a22")
  },
  caterpillar: (g, t) => {
    for (let i = 5; i >= 0; i--) {
      const y = -14 - Math.max(0, Math.sin(t * 3 - i * 0.9)) * 9
      line(g, "#3d5a1c", 4, -24 + i * 13, y + 6, -24 + i * 13, 0)
      dot(g, -24 + i * 13, y, 12, 12, i % 2 ? "#7fb53a" : "#a5cf52")
      dot(g, -24 + i * 13, y - 4, 3, 3, "#f0c23a")
    }
    dot(g, -36, -20, 13, 13, "#d8623a")
    eye(g, -41, -22, 4)
    line(g, "#5a2a18", 3, -38, -32, -44, -42)
    line(g, "#5a2a18", 3, -32, -32, -31, -43)
  },
  duckling: (g, t) => {
    const b = Math.sin(t * 5) * 2
    line(g, "#e08a2c", 5, -4, -10, -4, 0, -12, 0)
    line(g, "#e08a2c", 5, 12, -10, 12, 0, 4, 0)
    g.translate(0, b)
    dot(g, 8, -26, 30, 20, "#f4cf4a")
    line(g, "#f4cf4a", 9, 32, -32, 42, -40)
    dot(g, 14, -27, 16, 11, "#dcae2e", 0.2)
    dot(g, -18, -50, 19, 18, "#f8da62")
    dot(g, -14, -62, 11, 6, "#8a6a2c", -0.3)
    g.fillStyle = "#e58a34"
    g.beginPath()
    g.moveTo(-34, -54)
    g.quadraticCurveTo(-52, -52, -52, -46)
    g.quadraticCurveTo(-42, -42, -33, -45)
    g.fill()
    eye(g, -23, -53, 4.6)
  },
  grasshopper: (g, t) => {
    const saw = Math.sin(t * 16) * 3
    line(g, "#5a8a2c", 4, -14, -16, -20, 0)
    line(g, "#5a8a2c", 4, 0, -16, -4, 0)
    dot(g, 6, -22, 38, 10, "#86b944", 0.1)
    dot(g, 14, -26, 30, 7, "#b4c95a", 0.12)
    line(g, "#4c7a24", 8, 10, -18, 26 + saw, -50)
    line(g, "#4c7a24", 4, 26 + saw, -50, 42, 0, 50, 0)
    dot(g, -32, -26, 13, 14, "#86b944")
    eye(g, -36, -30, 5)
    line(g, "#4c7a24", 2.6, -36, -38, -54, -58)
    line(g, "#4c7a24", 2.6, -31, -39, -42, -62)
  },
  leveret: (g, t) => {
    const e = Math.sin(t * 2) * 0.08
    dot(g, 8, -22, 32, 21, "#b98f5c")
    dot(g, 24, -14, 17, 14, "#a67d4c")
    dot(g, 40, -16, 7, 7, "#f5ecda")
    dot(g, -22, -38, 19, 16, "#b98f5c")
    dot(g, -12, -68, 7, 21, "#b98f5c", 0.25 + e)
    dot(g, -11, -70, 3.4, 15, "#e6b7a0", 0.25 + e)
    dot(g, -24, -68, 7, 21, "#c79d68", -0.05 - e)
    dot(g, -24, -70, 3.4, 15, "#e6b7a0", -0.05 - e)
    dot(g, -30, -31, 9, 7, "#f5ecda")
    dot(g, -40, -36, 3.4, 2.8, "#6b3f34")
    eye(g, -26, -42, 5.4)
    dot(g, -12, -4, 13, 5, "#a67d4c")
  },
  woodlouse: (g, t) => {
    for (let i = 0; i < 6; i++) line(g, "#3c3a44", 3.4, -24 + i * 10, -8, -28 + i * 10 + Math.sin(t * 9 + i) * 3, 0)
    dot(g, 2, -18, 40, 18, "#6d6c7c")
    g.strokeStyle = "#4a4956"
    g.lineWidth = 3
    for (let i = 0; i < 6; i++) {
      g.beginPath()
      g.arc(-34 + i * 12, -18, 17 - Math.abs(i - 2.5) * 1.6, -0.95, 0.95)
      g.stroke()
    }
    dot(g, -34, -15, 10, 10, "#5b5a69")
    eye(g, -38, -18, 3.6)
    line(g, "#3c3a44", 3, -41, -20, -52, -28, -58, -22)
  },
  jackdaw: (g, t) => {
    bird(g, t, "#2c3038", "#3a3f4a", "#4a505c", 8)
    const b = Math.sin(t * 5) * 2
    dot(g, -4, -56 + b, 11, 13, "#8d95a3", 0.2)
    dot(g, -20, -60 + b, 5.6, 5.6, "#e8f0f4")
    dot(g, -21, -60 + b, 2.6, 2.8, "#1c1e24")
    g.fillStyle = "#1c1e24"
    g.beginPath()
    g.moveTo(-32, -61 + b)
    g.lineTo(-49, -54 + b)
    g.lineTo(-32, -50 + b)
    g.fill()
  },
  fox: (g, t) => {
    const w = Math.sin(t * 2.4) * 4
    line(g, "#d0662c", 15, 26, -16, 44, -22 - w)
    dot(g, 50, -26 - w, 10, 9, "#fbf3e4", -0.4)
    dot(g, 8, -22, 26, 19, "#d0662c")
    for (const x of [-8, 18]) line(g, "#4a2a1e", 8, x, -10, x, -2)
    for (const [a, b, c] of [[-38, -34, -42], [-14, -18, -6]] as const) {
      g.fillStyle = "#d0662c"
      g.beginPath()
      g.moveTo(a, -56)
      g.lineTo(c, -80)
      g.lineTo(b + (b > -26 ? 14 : 12), -58)
      g.fill()
    }
    dot(g, -22, -46, 22, 18, "#d0662c")
    dot(g, -30, -38, 14, 10, "#fbf3e4")
    dot(g, -44, -41, 4.4, 3.8, "#2a1a16")
    eye(g, -30, -50, 4.4)
    eye(g, -14, -50, 4.4)
  },
}

/** A guest `size` wide with its feet at (x, y). */
export function drawGuest(g: G, shape: GuestShape, x: number, y: number, size: number, t: number): void {
  g.save()
  g.translate(x, y)
  g.scale(size / 100, size / 100)
  DRAW[shape](g, t)
  g.restore()
}
