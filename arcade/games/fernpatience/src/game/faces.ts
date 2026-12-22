// The cards, painted once per size into small canvases. What shows of a
// covered card is its top strip, so the rank and the suit stand there side by
// side, as large as the width allows. Under them: a sprig with as many marks
// as the rank says, or one big mark where the card is small, or a bird.

import { drawBack } from "./backs.ts"
import { drawBird } from "./birds.ts"
import { drawSuit, type G, INK, RANKS, roundRect } from "./suits.ts"

export type Deck = {
  readonly w: number
  readonly h: number
  /** Room around a card in its canvas, for its shadow. */
  readonly pad: number
  readonly face: (suit: number, rank: number) => HTMLCanvasElement
  readonly back: HTMLCanvasElement
  readonly lifted: HTMLCanvasElement
}

export const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

/** The rank's size on a card this wide. */
export const RANK_SIZE = (w: number) => Math.round(Math.min(w * 0.52, 15 + w * 0.17))

export const cardRadius = (w: number) => Math.max(4, w * 0.105)

/** The rank and the suit in the top strip. */
function corner(g: G, suit: number, rank: number, w: number, index: number): void {
  const pad = Math.max(2.5, w * 0.065)
  const text = RANKS[rank] as string
  g.fillStyle = INK[suit] as string
  g.textBaseline = "alphabetic"
  g.textAlign = "left"
  g.font = `800 ${index}px ${FONT}`
  const mark = index * 0.8
  const room = w - pad * 2 - mark - 1
  const wide = g.measureText(text).width
  const base = index * 0.86
  g.save()
  g.translate(pad, base)
  if (wide > room) g.scale(room / wide, 1)
  // The 1 and the 0 of the ten stand closer than a font sets them.
  g.fillText(text, 0, 0)
  g.restore()
  drawSuit(g, suit, w - pad - mark / 2, base - index * 0.355, mark)
}

/** Where the marks of a sprig sit, in a box from -0.5 to 0.5 each way. */
export function sprig(n: number): (readonly [number, number])[] {
  if (n === 1) return [[0, 0]]
  const out: (readonly [number, number])[] = []
  const top = n % 2 === 1
  const pairs = Math.floor(n / 2)
  const rows = pairs + (top ? 1 : 0)
  const at = (row: number) => (rows === 1 ? 0 : row / (rows - 1) - 0.5)
  if (top) out.push([0, at(0)])
  for (let i = 0; i < pairs; i++) {
    const y = at(i + (top ? 1 : 0))
    out.push([-0.5, y], [0.5, y])
  }
  return out
}

/** From this width a card has room for a sprig; under it one big mark reads better. */
const SPRIG = 74

function body(g: G, suit: number, rank: number, w: number, h: number, index: number): void {
  const top = index * 1.04
  const room = h - top - w * 0.07
  const cy = top + room / 2
  if (rank >= 10) {
    g.save()
    roundRect(g, 1, top, w - 2, h - top - 1, cardRadius(w) * 0.8)
    g.clip()
    const size = Math.min(w * 1.02, room * 1.05)
    drawBird(g, rank, suit, w / 2 + size * 0.03, h - size * 0.44, size)
    g.restore()
    return
  }
  const n = rank + 1
  if (w < SPRIG || n === 1) {
    const size = Math.min(w * 0.72, room * (n === 1 ? 0.92 : 0.86))
    if (n === 1 && w >= SPRIG) {
      // The ace: a ring of small leaves round the mark.
      g.save()
      g.translate(w / 2, cy)
      g.fillStyle = INK[suit] as string
      g.globalAlpha = 0.3
      for (let i = 0; i < 14; i++) {
        g.save()
        g.rotate((i / 14) * Math.PI * 2)
        g.beginPath()
        g.ellipse(0, -size * 0.6, size * 0.035, size * 0.085, 0.6, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
      g.restore()
      drawSuit(g, suit, w / 2, cy, size * 0.78)
      return
    }
    drawSuit(g, suit, w / 2, cy, size)
    return
  }
  const spots = sprig(n)
  const rows = Math.ceil(n / 2)
  const mark = Math.min(w * (n <= 5 ? 0.35 : 0.29), (room / rows) * 0.92)
  const bw = Math.min(w * 0.5, mark * 1.9)
  const bh = room - mark * 1.06
  // The stem, with a twig to each mark.
  g.strokeStyle = INK[suit] as string
  g.globalAlpha = 0.32
  g.lineCap = "round"
  g.lineWidth = Math.max(1, w * 0.016)
  g.beginPath()
  g.moveTo(w / 2, cy + bh / 2 + mark * 0.45)
  g.lineTo(w / 2, cy - bh / 2 + (n % 2 ? mark * 0.3 : -mark * 0.1))
  for (const [x, y] of spots) {
    if (x === 0) continue
    const py = cy + y * bh
    g.moveTo(w / 2, Math.min(cy + bh / 2 + mark * 0.4, py + mark * 0.42))
    g.quadraticCurveTo(w / 2 + x * bw * 0.3, py + mark * 0.1, w / 2 + x * bw * 0.72, py)
  }
  g.stroke()
  g.globalAlpha = 1
  for (const [x, y] of spots) drawSuit(g, suit, w / 2 + x * bw, cy + y * bh, mark)
}

function paper(g: G, w: number, h: number, warm: boolean, dark: boolean): void {
  const r = cardRadius(w)
  // Warm suits lie on cream, cool ones on a paper with a breath of green: the family shows before the mark is read.
  const tones = dark ? (warm ? ["#f6ead6", "#ecdcc3"] : ["#e3ece2", "#d2dfd6"]) : warm ? ["#fffaf0", "#f8ecd8"] : ["#f7fcf6", "#e2efe6"]
  const wash = g.createLinearGradient(0, 0, w * 0.4, h)
  wash.addColorStop(0, tones[0] as string)
  wash.addColorStop(1, tones[1] as string)
  g.fillStyle = wash
  roundRect(g, 0, 0, w, h, r)
  g.fill()
  g.strokeStyle = dark ? "rgba(20, 24, 20, 0.55)" : "rgba(60, 50, 30, 0.42)"
  g.lineWidth = 1
  roundRect(g, 0.5, 0.5, w - 1, h - 1, r - 0.5)
  g.stroke()
  g.strokeStyle = "rgba(255, 255, 255, 0.75)"
  roundRect(g, 1.5, 1.5, w - 3, h - 3, r - 1.5)
  g.stroke()
}

function sheet(w: number, h: number, pad: number, dpr: number, paint: (g: G) => void): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = Math.ceil((w + pad * 2) * dpr)
  c.height = Math.ceil((h + pad * 2) * dpr)
  const g = c.getContext("2d")
  if (!g) throw new Error("fernpatience: no 2D canvas for a card")
  g.scale(dpr, dpr)
  g.translate(pad, pad)
  paint(g)
  return c
}

/** A soft shadow under what is painted next. */
function shade(g: G, w: number, h: number, dpr: number, dark: boolean): void {
  g.save()
  g.shadowColor = dark ? "rgba(0, 0, 0, 0.5)" : "rgba(40, 34, 14, 0.38)"
  g.shadowBlur = Math.max(2, w * 0.05) * dpr
  g.shadowOffsetY = Math.max(0.8, w * 0.016) * dpr
  g.fillStyle = "#fff"
  roundRect(g, 0, 0, w, h, cardRadius(w))
  g.fill()
  g.restore()
}

/** One card painted at any size (the title, the book, the shop). */
export function paintCard(g: G, suit: number, rank: number, w: number, h: number, index: number, dark: boolean): void {
  paper(g, w, h, (suit & 1) === 0, dark)
  body(g, suit, rank, w, h, index)
  corner(g, suit, rank, w, index)
}

export function makeDeck(w: number, h: number, index: number, dpr: number, back: string, dark: boolean): Deck {
  const pad = Math.max(4, Math.round(w * 0.09))
  const faces = new Map<number, HTMLCanvasElement>()
  return {
    w,
    h,
    pad,
    // Painted when first needed: a deal shows seven, not fifty-two.
    face: (suit, rank) => {
      const key = suit * 13 + rank
      let c = faces.get(key)
      if (!c) {
        c = sheet(w, h, pad, dpr, (g) => {
          shade(g, w, h, dpr, dark)
          paintCard(g, suit, rank, w, h, index, dark)
        })
        faces.set(key, c)
      }
      return c
    },
    back: sheet(w, h, pad, dpr, (g) => {
      shade(g, w, h, dpr, dark)
      drawBack(g, back, w, h, dark)
    }),
    lifted: sheet(w, h, pad * 3, dpr, (g) => {
      g.shadowColor = dark ? "rgba(0, 0, 0, 0.6)" : "rgba(40, 34, 14, 0.42)"
      g.shadowBlur = w * 0.18 * dpr
      g.shadowOffsetY = w * 0.09 * dpr
      g.fillStyle = "#1a1a10"
      roundRect(g, w * 0.03, h * 0.02, w * 0.94, h * 0.96, cardRadius(w))
      g.fill()
    }),
  }
}
