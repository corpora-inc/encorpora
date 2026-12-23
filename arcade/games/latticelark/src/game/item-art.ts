// Small pictures of what play brings, for the shelves and the cards.

import type { Item } from "../catalog.ts"
import { entries, type Kind, readEntry } from "../core/bank.ts"
import { makeShape, type Pattern, type Shape } from "../core/shape.ts"
import { BIRDS, type BirdLook, drawBird, type Pose } from "./bird.ts"
import { paintLattice, roundRect } from "./board-art.ts"
import { drawHead } from "./plant-art.ts"
import { paintScene } from "./scene.ts"
import { drawSymbol } from "./symbols.ts"
import { type Scheme, theme, type Theme } from "./themes.ts"
import { drawVisitor } from "./visitor-art.ts"

type G = CanvasRenderingContext2D

const sample = (pattern: Pattern): Shape => {
  if (pattern === "panes") return makeShape(9, "panes")
  if (pattern !== "patch") return makeShape(4, pattern)
  const kind: Kind = { size: 6, pattern, tier: 1 }
  return makeShape(6, "patch", readEntry(kind, entries(kind)[1] as string).regions)
}

export function paintPattern(g: G, pattern: Pattern, s: number, t: Theme): void {
  const shape = sample(pattern)
  const edge = s * 0.05
  const size = s - edge * 4
  paintLattice(g, { x: edge * 2, y: edge * 2, size, cell: size / shape.n, n: shape.n, edge }, shape, t)
}

/** Where a bird and a visitor stand in a square picture, and how large: the whole of each is inside it (`visitor-art.test.ts`). */
export const CARD = { bird: [0.52, 0.92, 0.77], visitor: [0.505, 0.93, 0.79] } as const

export function paintItem(g: G, item: Item, s: number, scheme: Scheme, now: Theme, pose: Pose = { t: 0.6 }): void {
  if (item.shelf === "bird") {
    drawBird(g, (BIRDS[item.id] ?? BIRDS["lark"]) as BirdLook, s * CARD.bird[0], s * CARD.bird[1], s * CARD.bird[2], pose)
    return
  }
  if (item.shelf === "visitor") {
    drawVisitor(g, item.id, s * CARD.visitor[0], s * CARD.visitor[1], s * CARD.visitor[2], { t: pose.t, look: 0.4 }, false, now.ui)
    return
  }
  if (item.shelf === "pics") {
    const each = s * 0.46
    for (let d = 1; d <= 4; d++) drawSymbol(g, item.id, d, s * (d % 2 ? 0.27 : 0.73), s * (d < 3 ? 0.27 : 0.73), each)
    return
  }
  if (item.shelf === "pattern") {
    paintPattern(g, item.id as Pattern, s, now)
    return
  }
  const t = theme(item.id, scheme)
  g.save()
  roundRect(g, s * 0.03, s * 0.03, s * 0.94, s * 0.94, s * 0.16)
  g.clip()
  paintScene(g, s, s, t)
  g.restore()
  const shape = makeShape(4, "plain")
  const size = s * 0.5
  const at = { x: s * 0.25, y: s * 0.3, size, cell: size / 4, n: 4 as const, edge: s * 0.035 }
  paintLattice(g, at, shape, t)
  for (const [x, y, c] of [[0.23, 0.42, "#ff7f9b"], [0.77, 0.6, "#ffc247"], [0.5, 0.82, "#8b7bf2"]] as const) {
    g.save()
    g.translate(x * s, y * s)
    drawHead(g, "daisy", s * 0.07, c, "#fff0a8")
    g.restore()
  }
}

/** An egg in its nest; `open` 0 whole to 1 hatched. */
export function paintEgg(g: G, s: number, open: number, glad: boolean): void {
  const cx = s / 2
  const cy = s * 0.56
  const shell = (top: boolean) => {
    g.beginPath()
    g.ellipse(cx, cy, s * 0.24, s * 0.32, 0, 0, Math.PI * 2)
    g.fillStyle = "#bfe9ea"
    g.fill()
    g.fillStyle = "#8ccbd0"
    for (const [x, y, r] of [[-0.1, -0.12, 0.03], [0.08, -0.04, 0.04], [-0.05, 0.08, 0.035], [0.11, 0.13, 0.025], [0.02, -0.21, 0.025]] as const) {
      g.beginPath()
      g.arc(cx + x * s, cy + y * s, r * s, 0, Math.PI * 2)
      g.fill()
    }
    if (!top) return
    g.fillStyle = "rgba(255,255,255,0.6)"
    g.beginPath()
    g.ellipse(cx - s * 0.1, cy - s * 0.14, s * 0.04, s * 0.08, 0.4, 0, Math.PI * 2)
    g.fill()
  }
  const crack = (above: boolean) => {
    g.beginPath()
    g.moveTo(0, cy)
    for (let i = 0; i <= 8; i++) g.lineTo(cx - s * 0.26 + (i / 8) * s * 0.52, cy + (i % 2 ? -1 : 1) * s * 0.035)
    g.lineTo(s, cy)
    g.lineTo(s, above ? 0 : s)
    g.lineTo(0, above ? 0 : s)
    g.closePath()
    g.clip()
  }
  g.fillStyle = "#6f4a2a"
  g.beginPath()
  g.ellipse(cx, s * 0.82, s * 0.36, s * 0.1, 0, 0, Math.PI * 2)
  g.fill()
  if (open > 0) {
    g.save()
    crack(false)
    shell(false)
    g.restore()
    g.save()
    g.translate(s * 0.2 * open, -s * 0.16 * open)
    g.translate(cx, cy)
    g.rotate(0.5 * open)
    g.translate(-cx, -cy)
    crack(true)
    shell(true)
    g.restore()
  } else {
    shell(true)
    // Asleep, or smiling at being chosen.
    g.strokeStyle = "#3b6c74"
    g.lineWidth = s * 0.016
    g.lineCap = "round"
    for (const x of [-0.08, 0.08]) {
      g.beginPath()
      if (glad) g.arc(cx + x * s, cy + s * 0.02, s * 0.03, Math.PI * 1.1, Math.PI * 1.9)
      else g.arc(cx + x * s, cy - s * 0.01, s * 0.03, Math.PI * 0.1, Math.PI * 0.9)
      g.stroke()
    }
  }
  // The nest in front.
  g.lineCap = "round"
  for (let i = 0; i < 22; i++) {
    const a = (i / 21) * Math.PI
    const x = cx - Math.cos(a) * s * 0.36
    const y = s * 0.8 + Math.sin(a) * s * 0.09
    g.strokeStyle = ["#a87444", "#c8935a", "#8a5c34"][i % 3] as string
    g.lineWidth = s * 0.028
    g.beginPath()
    g.moveTo(x - s * 0.08, y - s * 0.03 + (i % 2) * s * 0.03)
    g.lineTo(x + s * 0.08, y + s * 0.02 - (i % 3) * s * 0.025)
    g.stroke()
  }
}
