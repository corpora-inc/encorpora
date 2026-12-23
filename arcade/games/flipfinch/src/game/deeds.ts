// What a feather is for, as a picture: a corner of a tower with the finches in
// it as they stood, for a child who does not read yet.

import type { Feat } from "../core/feats.ts"
import { birdOf, type State } from "../core/board.ts"
import type { RivalId } from "../core/rivals.ts"
import type { Side } from "../../../../parts/turns/index.ts"
import { type Coat, drawFinch, LINE } from "./birds.ts"
import { drawMark } from "./marks.ts"

type G = CanvasRenderingContext2D

/** `pic` in ../core/feats.ts, read: one tower, or two with an arrow between. */
export const readPic = (pic: string): readonly (readonly string[])[] => pic.split(">").map((p) => p.split("/"))

function tower(g: G, rows: readonly string[], x: number, y: number, w: number, h: number, coat: Coat, who: RivalId = "crumb"): void {
  const cols = (rows[0] as string).length
  const d = Math.min(w / cols, h / rows.length, Math.max(w, h) * 0.62)
  g.save()
  g.translate(x + (w - d * cols) / 2, y + (h - d * rows.length) / 2)
  g.fillStyle = "#a9552c"
  g.fillRect(-1.5, -1.5, d * cols + 3, d * rows.length + 3)
  for (const [r, row] of rows.entries()) for (const [c, what] of [...row].entries()) {
    if (what === "#") continue
    const [mx, my] = [(c + 0.5) * d, (r + 0.5) * d]
    g.fillStyle = what === "n" ? "#ffd24a" : "#fbe6c8"
    g.fillRect(mx - d * 0.45, my - d * 0.45, d * 0.9, d * 0.9)
    if (what === ".") continue
    if (what === "h") {
      // Help, struck through.
      g.save()
      g.translate(mx - d * 0.4, my - d * 0.4)
      drawMark(g, "hint", d * 0.8, LINE)
      g.restore()
      g.strokeStyle = "#c8321e"
      g.lineWidth = Math.max(2, d * 0.13)
      g.beginPath()
      g.moveTo(mx - d * 0.36, my + d * 0.36)
      g.lineTo(mx + d * 0.36, my - d * 0.36)
      g.stroke()
      continue
    }
    const mine = what === "x" || what === "X" || what === "n"
    if (d >= 9) {
      g.save()
      g.translate(mx, my + d * 0.04)
      drawFinch(g, mine, coat, who, d * 0.4)
      g.restore()
    } else {
      g.beginPath()
      g.arc(mx, my, d * 0.36, 0, 7)
      g.fillStyle = mine ? coat.wing : "#3c2413"
      g.fill()
    }
    // The bird just put down has a frame about its niche.
    if (what === "X" || what === "O") {
      g.strokeStyle = "#c8321e"
      g.lineWidth = Math.max(1.5, d * 0.1)
      g.strokeRect(mx - d * 0.45, my - d * 0.45, d * 0.9, d * 0.9)
    }
  }
  g.restore()
}

/** The picture in a square of `s`. */
export function drawDeed(g: G, feat: Feat, s: number, coat: Coat): void {
  const [one, two] = readPic(feat.pic)
  if (!one) return
  const pad = s * 0.04
  if (!two) {
    tower(g, one, pad, pad, s - pad * 2, s - pad * 2, coat)
    return
  }
  // One over the other: the birds are as large as the picture lets them be.
  const h = s * 0.42
  tower(g, one, 0, pad / 2, s, h, coat)
  tower(g, two, 0, s - h - pad / 2, s, h, coat)
  g.beginPath()
  g.moveTo(s * 0.42, s * 0.455)
  g.lineTo(s * 0.58, s * 0.455)
  g.lineTo(s * 0.5, s * 0.55)
  g.closePath()
  g.fillStyle = "#e2562b"
  g.fill()
}

/** A tower as it stood in a match, in a square of `s`: the one just landed in its frame, if it was `side`'s. */
export function drawStood(g: G, state: State, side: Side, s: number, coat: Coat, who: RivalId): void {
  const { board, cells, last } = state
  const rows = Array.from({ length: board.h }, (_, y) => Array.from({ length: board.w }, (_, x) => {
    const c = y * board.w + x
    const v = cells[c]
    if (v === 3) return "#"
    if (v === 0) return "."
    const mine = v === birdOf(side)
    return last?.at === c && last.side === side ? "X" : mine ? (board.nest[c] ? "n" : "x") : "o"
  }).join(""))
  tower(g, rows, s * 0.04, s * 0.04, s * 0.92, s * 0.92, coat, who)
}
