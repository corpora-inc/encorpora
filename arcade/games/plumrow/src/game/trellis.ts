// The trellis: a garden frame with a post between columns and a cane at each
// row. The back is drawn under the fruit and the front over it, so fruit
// drops down inside it.

import { roundRect } from "./shapes.ts"

type Ctx = CanvasRenderingContext2D

export type TrellisLook = {
  readonly id: string
  /** Frame: light, middle, dark. */
  readonly frame: readonly [string, string, string]
  /** The dark inside, top and bottom, by scheme: light, dark. */
  readonly inside: readonly [string, string]
  readonly niche: string
  readonly cane: string
  readonly leaf: readonly [string, string]
  readonly grain: "wood" | "paint" | "bamboo" | "birch" | "copper" | "moon"
}

export const TRELLISES: readonly TrellisLook[] = [
  { id: "oak", frame: ["#d79a5b", "#a96a35", "#6d3f1c"], inside: ["#5a3a22", "#3f2716"], niche: "rgba(255, 214, 160, 0.13)", cane: "rgba(214, 160, 104, 0.85)", leaf: ["#8cc152", "#5f9a35"], grain: "wood" },
  { id: "white", frame: ["#ffffff", "#ece6da", "#b9ae9b"], inside: ["#6b7f86", "#4d5f68"], niche: "rgba(255, 255, 255, 0.16)", cane: "rgba(250, 246, 236, 0.9)", leaf: ["#7fb98a", "#4d8a5e"], grain: "paint" },
  { id: "bamboo", frame: ["#e6e08a", "#b5b34b", "#727320"], inside: ["#3f4a22", "#2b3416"], niche: "rgba(230, 240, 150, 0.13)", cane: "rgba(214, 208, 112, 0.9)", leaf: ["#7fc06a", "#4c8a3a"], grain: "bamboo" },
  { id: "birch", frame: ["#fbf7ee", "#ddd5c6", "#9b917f"], inside: ["#4f4a46", "#383431"], niche: "rgba(255, 250, 238, 0.13)", cane: "rgba(232, 224, 208, 0.9)", leaf: ["#e6b84a", "#c08a22"], grain: "birch" },
  { id: "copper", frame: ["#a7e0c9", "#5fa893", "#2f6a5d"], inside: ["#274a48", "#183231"], niche: "rgba(170, 235, 215, 0.13)", cane: "rgba(214, 142, 92, 0.92)", leaf: ["#e39a62", "#b0683a"], grain: "copper" },
  { id: "moonwood", frame: ["#c9c2ff", "#7a6ccf", "#3c3183"], inside: ["#241d55", "#150f38"], niche: "rgba(190, 180, 255, 0.15)", cane: "rgba(178, 168, 255, 0.85)", leaf: ["#9fe3ff", "#5fa8e0"], grain: "moon" },
]

export const trellisLook = (id: string): TrellisLook => TRELLISES.find((t) => t.id === id) ?? (TRELLISES[0] as TrellisLook)

/** How far the frame stands out around the cells, in cells. */
export const FRAME = 0.17

export function drawBack(g: Ctx, look: TrellisLook, x: number, y: number, cols: number, rows: number, cell: number): void {
  const w = cols * cell
  const h = rows * cell
  const f = FRAME * cell
  g.save()
  // Its shadow on the grass.
  g.fillStyle = "rgba(20, 14, 8, 0.28)"
  g.beginPath()
  g.ellipse(x + w / 2, y + h + f * 1.3, w * 0.56, cell * 0.2, 0, 0, Math.PI * 2)
  g.fill()
  const inside = g.createLinearGradient(0, y, 0, y + h)
  inside.addColorStop(0, look.inside[0])
  inside.addColorStop(1, look.inside[1])
  g.fillStyle = inside
  roundRect(g, x - f, y - f * 0.4, w + f * 2, h + f * 1.4, cell * 0.2)
  g.fill()
  // A niche for each fruit: an arch with the light falling in from above.
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const cx = x + (c + 0.5) * cell
      const cy = y + (r + 0.5) * cell
      const s = cell * 0.42
      const grad = g.createLinearGradient(0, cy - s, 0, cy + s)
      grad.addColorStop(0, "rgba(0, 0, 0, 0.32)")
      grad.addColorStop(0.35, look.niche)
      grad.addColorStop(1, look.niche)
      g.fillStyle = grad
      g.beginPath()
      g.moveTo(cx - s, cy + s * 0.86)
      g.lineTo(cx - s, cy - s * 0.1)
      g.bezierCurveTo(cx - s, cy - s * 1.22, cx + s, cy - s * 1.22, cx + s, cy - s * 0.1)
      g.lineTo(cx + s, cy + s * 0.86)
      g.quadraticCurveTo(cx, cy + s * 1.16, cx - s, cy + s * 0.86)
      g.fill()
    }
  }
  g.restore()
}

function bar(g: Ctx, look: TrellisLook, x: number, y: number, w: number, h: number, r: number, seed: number): void {
  const upright = h > w
  const grad = upright ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h)
  grad.addColorStop(0, look.frame[0])
  grad.addColorStop(0.45, look.frame[1])
  grad.addColorStop(1, look.frame[2])
  g.fillStyle = grad
  roundRect(g, x, y, w, h, r)
  g.fill()
  g.save()
  roundRect(g, x, y, w, h, r)
  g.clip()
  const long = upright ? h : w
  const thick = upright ? w : h
  const dash = (at: number, across: number, length: number, width: number, color: string) => {
    g.strokeStyle = color
    g.lineWidth = Math.max(0.6, width)
    g.beginPath()
    if (upright) {
      g.moveTo(x + across, y + at)
      g.lineTo(x + across, y + at + length)
    } else {
      g.moveTo(x + at, y + across)
      g.lineTo(x + at + length, y + across)
    }
    g.stroke()
  }
  const ring = (at: number, color: string, width: number) => {
    g.fillStyle = color
    if (upright) g.fillRect(x, y + at, w, width)
    else g.fillRect(x + at, y, width, h)
  }
  let k = seed * 7919 + 13
  const rand = () => {
    k = (k * 1103515245 + 12345) >>> 0
    return k / 4294967296
  }
  if (look.grain === "wood" || look.grain === "moon") {
    for (let i = 0; i < long / thick / 1.4; i++) dash(rand() * long, thick * (0.2 + rand() * 0.6), thick * (0.8 + rand() * 1.6), thick * 0.06, look.grain === "moon" ? "rgba(225, 218, 255, 0.35)" : "rgba(80, 42, 14, 0.35)")
  } else if (look.grain === "bamboo") {
    for (let at = thick * 1.6; at < long; at += thick * 4.2) {
      ring(at, "rgba(90, 92, 20, 0.7)", Math.max(1, thick * 0.14))
      ring(at + thick * 0.16, "rgba(255, 255, 220, 0.55)", Math.max(1, thick * 0.1))
    }
  } else if (look.grain === "birch") {
    for (let i = 0; i < long / thick / 1.1; i++) {
      const at = rand() * long
      const across = rand() * thick * 0.6
      g.fillStyle = "rgba(48, 42, 36, 0.72)"
      if (upright) g.fillRect(x + across, y + at, thick * (0.25 + rand() * 0.4), Math.max(1, thick * 0.12))
      else g.fillRect(x + at, y + across, Math.max(1, thick * 0.12), thick * (0.25 + rand() * 0.4))
    }
  } else if (look.grain === "copper") {
    for (let i = 0; i < long / thick / 0.9; i++) dash(rand() * long, thick * rand(), thick * (0.2 + rand() * 0.8), thick * 0.2, rand() < 0.5 ? "rgba(198, 122, 74, 0.45)" : "rgba(215, 250, 235, 0.4)")
  }
  g.restore()
}

export function drawFront(g: Ctx, look: TrellisLook, x: number, y: number, cols: number, rows: number, cell: number): void {
  const w = cols * cell
  const h = rows * cell
  const f = FRAME * cell
  const post = cell * 0.1
  g.save()
  // A cane at each row, tied at the posts.
  for (let r = 1; r < rows; r++) {
    g.fillStyle = look.cane
    g.fillRect(x, y + r * cell - cell * 0.018, w, Math.max(1, cell * 0.036))
  }
  for (let c = 1; c < cols; c++) bar(g, look, x + c * cell - post / 2, y - f * 0.2, post, h + f * 0.4, post / 2, c)
  // The frame: two posts, the foot. The top is open: fruit goes in there.
  bar(g, look, x - f, y - f * 1.1, f, h + f * 2.2, f * 0.45, 91)
  bar(g, look, x + w, y - f * 1.1, f, h + f * 2.2, f * 0.45, 92)
  bar(g, look, x - f * 1.25, y + h, w + f * 2.5, f * 1.1, f * 0.4, 93)
  // Leaves that have climbed it.
  const leaves = (lx: number, ly: number, turn: number, s: number, tone: 0 | 1) => {
    g.save()
    g.translate(lx, ly)
    g.rotate(turn)
    g.fillStyle = look.leaf[tone]
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(s * 0.5, -s * 0.52, s, 0)
    g.quadraticCurveTo(s * 0.5, s * 0.46, 0, 0)
    g.fill()
    g.strokeStyle = "rgba(20, 50, 10, 0.35)"
    g.lineWidth = Math.max(0.6, s * 0.05)
    g.beginPath()
    g.moveTo(s * 0.1, 0)
    g.lineTo(s * 0.82, 0)
    g.stroke()
    g.restore()
  }
  const vine = (vx: number, dir: 1 | -1) => {
    g.strokeStyle = look.leaf[1]
    g.lineWidth = Math.max(1, cell * 0.035)
    g.beginPath()
    g.moveTo(vx, y + h + f * 0.6)
    const steps = rows * 2
    for (let i = 1; i <= steps * 0.72; i++) {
      const vy = y + h + f * 0.6 - (i / steps) * h
      g.quadraticCurveTo(vx + (i % 2 ? f * 0.5 : -f * 0.5), vy + h / steps / 2, vx, vy)
    }
    g.stroke()
    for (let i = 1; i <= steps * 0.72; i++) {
      const vy = y + h + f * 0.6 - (i / steps) * h
      leaves(vx, vy, dir > 0 ? (i % 2 ? -0.5 : Math.PI + 0.5) : i % 2 ? Math.PI + 0.4 : -0.4, cell * (0.2 + ((i * 7) % 3) * 0.025), i % 2 ? 0 : 1)
    }
  }
  vine(x - f * 0.5, 1)
  vine(x + w + f * 0.5, -1)
  g.restore()
}

/** The fence the animal leans on when it stands beside the trellis. */
export function drawFence(g: Ctx, look: TrellisLook, x0: number, x1: number, y: number, floor: number, r: number): void {
  const plank = Math.max(12, r * 0.26)
  g.save()
  const gap = r * 0.62
  const n = Math.max(3, Math.round((x1 - x0) / gap))
  for (let i = 0; i < n; i++) {
    const w = ((x1 - x0) / n) * 0.72
    const x = x0 + ((i + 0.5) / n) * (x1 - x0) - w / 2
    bar(g, look, x, y + plank * (0.35 + (i % 2) * 0.12), w, floor - y + 20, w * 0.3, i + 40)
  }
  bar(g, look, x0, y, x1 - x0, plank, plank * 0.4, 77)
  bar(g, look, x0, y + r * 0.72, x1 - x0, plank * 0.8, plank * 0.35, 78)
  g.restore()
}
