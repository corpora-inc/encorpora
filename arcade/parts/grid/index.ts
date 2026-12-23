// A board of cells: where it goes in any frame, which cell a finger means, a
// cursor for the keys, and marks that can be told apart without color. It
// knows nothing of any game: a cell is a number, counted along the rows from
// the top left, and what is allowed is a question it asks.
//
//   `fitGrid`     the largest board a room will hold
//   `cellRect`, `centerOf`, `cellAt`
//                 from cells to pixels and back
//   `GridHands`   finger, mouse and keys, as looks and acts
//   `gridMarks`   the cursor, the allowed, the chosen: shapes, in your colors
//   `gridTouch`   what `../layout-tool` asks of a drawn board
//
// A cell is a target for a finger when it is 44 px or more. Where the frame
// cannot give that (eight or nine across on a small phone) the board is
// `tight`: a touch only looks, and says so; a second one, anywhere a finger's
// width about the cell that was chosen, acts. So nothing is ever done on less
// than 44 px, and a finger a little off moves the choice and costs nothing.

import { type Act, meaning, nearest, TAP_PX, type Way } from "../input/index.ts"
import type { Touchable } from "../layout-tool/measure.ts"
import type { Rect } from "../shell/rooms.ts"

/** The least a finger needs, each way. */
export const FINGER = 44
/** How far past the board's edge a touch still means the cell there. */
const SLACK = 14
/** A sliding finger is this far into the next cell before it is there, as a share of one: no flicker on a line. */
const STICK = 0.12

// ─── Where it goes ───────────────────────────────────────────────────────────

export type Grid = {
  readonly cols: number
  readonly rows: number
  /** The cells, without their frame. */
  readonly box: Rect
  /** One cell, from its line to the next: what answers to a touch. */
  readonly cw: number
  readonly ch: number
  /** The whole board with its frame. */
  readonly outer: Rect
  /** A cell is less than a finger: look first, then act. One planned at 44 px may come out a hair under, and is not. */
  readonly tight: boolean
}
export type GridSpec = {
  readonly cols: number
  readonly rows: number
  /** The room for it, inside the safe area (`playRooms(...).area` in ../shell). */
  readonly area: Rect
  /** The board's frame, in pixels, on each side. */
  readonly frame: number
  /** The widest a cell is worth making. */
  readonly most: number
  /** Taller than wide (cards, doors), or less than 1. Square if left out. */
  readonly ratio?: number
}

/** The largest that fits, in the middle of its room. To choose rows and columns for so many things, `bestGrid` in ../shell first. */
export function fitGrid({ cols, rows, area, frame, most, ratio = 1 }: GridSpec): Grid {
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1) throw new Error(`grid: ${cols} by ${rows} is not a board`)
  const cw = Math.min(most, (area.w - frame * 2) / cols, (area.h - frame * 2) / rows / ratio)
  if (!(cw > 0)) throw new Error(`grid: no room for ${cols} by ${rows} in ${Math.round(area.w)}x${Math.round(area.h)}`)
  const ch = cw * ratio
  const [w, h] = [cw * cols, ch * rows]
  const box = { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }
  return { cols, rows, box, cw, ch, outer: { x: box.x - frame, y: box.y - frame, w: w + frame * 2, h: h + frame * 2 }, tight: Math.min(cw, ch) < FINGER - 0.01 }
}

export const colOf = (g: Grid, cell: number): number => cell % g.cols
export const rowOf = (g: Grid, cell: number): number => Math.floor(cell / g.cols)
/** The cell at a column and a row, or -1 off the board. */
export const cellOf = (g: Grid, col: number, row: number): number => (col < 0 || row < 0 || col >= g.cols || row >= g.rows ? -1 : row * g.cols + col)

/** A cell's box, `inset` pixels in from its lines. */
export const cellRect = (g: Grid, cell: number, inset = 0): Rect => ({ x: g.box.x + colOf(g, cell) * g.cw + inset, y: g.box.y + rowOf(g, cell) * g.ch + inset, w: g.cw - inset * 2, h: g.ch - inset * 2 })
export const centerOf = (g: Grid, cell: number): { readonly x: number; readonly y: number } => ({ x: g.box.x + (colOf(g, cell) + 0.5) * g.cw, y: g.box.y + (rowOf(g, cell) + 0.5) * g.ch })
/** The cell a place is in, or -1. `slack`: so many pixels past the edge still count, as the nearest cell. */
export function cellAt(g: Grid, x: number, y: number, slack = 0): number {
  const [dx, dy] = [x - g.box.x, y - g.box.y]
  if (!(dx >= -slack && dy >= -slack && dx < g.box.w + slack && dy < g.box.h + slack)) return -1
  const clamp = (v: number, n: number) => Math.max(0, Math.min(n - 1, v))
  return cellOf(g, clamp(Math.floor(dx / g.cw), g.cols), clamp(Math.floor(dy / g.ch), g.rows))
}

// ─── Hands ───────────────────────────────────────────────────────────────────

export type GridAct =
  /** The cursor is here now: draw it, say it. On a tight board, `asks`: the same cell again will act. */
  | { readonly kind: "look"; readonly cell: number; readonly asks: boolean }
  /** Done, once, on a cell that is allowed. */
  | { readonly kind: "act"; readonly cell: number }
  /** Tried, where it is not allowed: a shake of the head, never a scolding. Nothing has happened. */
  | { readonly kind: "no"; readonly cell: number }
  /** Something was picked up (`grabs`). `x`, `y`: where the finger holds it. */
  | { readonly kind: "grab"; readonly cell: number }
  | { readonly kind: "carry"; readonly from: number; readonly over: number; readonly x: number; readonly y: number }
  | { readonly kind: "drop"; readonly from: number; readonly cell: number }
  /** Let go where it cannot be, or taken away by a pause: put it back. */
  | { readonly kind: "back"; readonly from: number }

export type HandsSpec = {
  /** Asked at every touch: the board moves when the frame does. */
  readonly grid: () => Grid
  /** Whether a hand may act now: false while an opponent thinks or a card is coming. */
  readonly live: () => boolean
  /** Whether this cell may be acted on; or, `from` in hand, dropped on. */
  readonly allowed: (cell: number, from: number | null) => boolean
  /**
   * When a finger acts on a board with room: at the press (a light to hit), or
   * where it lifts, so it may slide to the right cell first (a piece to
   * place). Or all along a stroke: at the press and in every cell the finger
   * goes through, each once, none missed however fast it goes (squares to fill
   * in). On a tight board a stroke begins on the cell already chosen.
   */
  readonly on: "press" | "lift" | "stroke"
  /** Cells that are picked up and carried. Left out: none. A tap on one still acts, so a piece can be moved by two taps. */
  readonly grabs?: (cell: number) => boolean
  /** Cells the arrows stop on; they go to the nearest that way. Left out: one cell at a time, over all of them. */
  readonly stops?: (cell: number) => boolean
  readonly tell: (act: GridAct) => void
}

type Touch = { readonly id: number; readonly start: number; readonly touch: boolean; at: number; slid: boolean; /** Has gone further than a tap wobbles. */ far: boolean; /** A stroke that has left the board. */ out: boolean; carried: boolean; readonly x: number; readonly y: number; /** Cells of this stroke so far. */ stroke: Set<number> | null }

/** Feed it `listen`'s acts (../input) and the shell's keys. It draws nothing and keeps no rules. */
export class GridHands {
  /** Where the cursor is. It stays where it was last, whoever moved it. */
  cursor: number
  /** Whether to draw the cursor: a mouse over the board, a finger down, a choice waiting, or a key used. */
  shown = false
  /** On a tight board: the cell that will act if it is touched again. */
  chosen: number | null = null
  /** What is in hand. */
  carrying: number | null = null
  private readonly spec: HandsSpec
  private held: Touch | null = null
  constructor(spec: HandsSpec, cursor = 0) {
    this.spec = spec
    this.cursor = cursor
  }

  /** Something happened under a finger. True: the board took it. */
  hand(act: Act): boolean {
    switch (act.kind) {
      case "press":
        return this.press(act.id, act.x, act.y, act.by === "touch")
      case "move":
        return this.move(act.id, act.x, act.y)
      case "release":
        return this.release(act.id, act.x, act.y)
      case "cancel":
        if (this.held?.id === act.id) this.letGo()
        return true
      case "hover": {
        const cell = cellAt(this.spec.grid(), act.x, act.y)
        if (cell < 0) {
          if (this.chosen === null) this.shown = false
          return false
        }
        this.look(cell)
        return true
      }
      default:
        return false
    }
  }

  private press(id: number, x: number, y: number, touch: boolean): boolean {
    // One hand at a time: a second finger does nothing until the first has lifted.
    if (this.held || !this.spec.live()) return false
    const g = this.spec.grid()
    const start = this.meant(g, x, y, touch)
    if (start < 0) {
      // Beside the board: a choice is let go.
      this.forget()
      return false
    }
    this.held = { id, start, touch, at: start, slid: false, far: false, out: false, carried: false, x, y, stroke: null }
    const grabs = this.spec.grabs?.(start) ?? false
    if (this.spec.on === "stroke" && !grabs && (!(touch && g.tight) || this.chosen === start)) {
      this.held.stroke = new Set([start])
      this.shown = true
      this.act(start)
    } else if (this.spec.on === "press" && !(touch && g.tight) && !grabs) this.act(start)
    else this.look(start, touch && g.tight && this.chosen !== start)
    return true
  }
  private move(id: number, x: number, y: number): boolean {
    const t = this.held
    if (!t || t.id !== id) return false
    const g = this.spec.grid()
    const cell = this.under(t, g, x, y)
    if (!t.carried && this.spec.grabs?.(t.start) && (cell !== t.start || Math.hypot(x - t.x, y - t.y) > Math.min(g.cw, g.ch) * 0.35)) {
      t.carried = true
      this.chosen = null
      this.carrying = t.start
      this.spec.tell({ kind: "grab", cell: t.start })
    }
    if (t.stroke) {
      // Back on the board, it goes on from where it came in: nothing between was touched.
      for (const on of t.out && cell >= 0 ? [cell] : between(g, t.at, cell)) {
        if (t.stroke.has(on)) continue
        t.stroke.add(on)
        this.act(on)
      }
    }
    t.out = cell < 0
    if (cell !== t.at) {
      // Off the board a stroke waits where it left.
      if (t.stroke && cell < 0) return true
      t.at = cell
      t.slid = true
      if (cell >= 0 && !t.carried && this.spec.on === "lift") this.look(cell)
    }
    if (t.carried) this.spec.tell({ kind: "carry", from: t.start, over: cell, x, y })
    return true
  }
  /** The cell under a held finger. On a tight board a wobble is not a slide: until it has gone further than a tap may, it is where it was pressed. */
  private under(t: Touch, g: Grid, x: number, y: number): number {
    t.far ||= Math.hypot(x - t.x, y - t.y) > TAP_PX
    return t.touch && g.tight && !t.far && !t.stroke ? t.at : this.over(g, t.at, x, y)
  }
  private release(id: number, x: number, y: number): boolean {
    const t = this.held
    if (!t || t.id !== id) return false
    if (t.stroke) {
      this.move(id, x, y)
      this.held = null
      this.shown = !t.touch
      return true
    }
    this.held = null
    const g = this.spec.grid()
    const cell = this.under(t, g, x, y)
    // Shown under the finger before it lifted, not only as it did.
    const seen = t.slid && cell === t.at
    if (t.carried) {
      this.carrying = null
      this.shown = false
      if (cell >= 0 && cell !== t.start && this.spec.live() && this.spec.allowed(cell, t.start)) this.spec.tell({ kind: "drop", from: t.start, cell })
      else this.spec.tell({ kind: "back", from: t.start })
      return true
    }
    if (t.touch && g.tight) {
      // Slid, with the cell shown under it all the way: the child has looked. Else the first touch only looks.
      if (cell < 0) this.forget()
      else if (this.chosen === cell || (seen && this.spec.on === "lift")) this.act(cell)
      else {
        this.chosen = cell
        this.look(cell, true)
      }
      return true
    }
    if (this.spec.on === "press" && !this.spec.grabs?.(t.start)) {
      if (t.touch) this.shown = false
      return true
    }
    if (cell >= 0 && (this.spec.on === "lift" || cell === t.start)) this.act(cell)
    if (t.touch) this.shown = false
    return true
  }

  /** A key in play (the shell's `keys`): the arrows and WASD move the cursor, Enter and Space act. True: it was used. */
  key(event: { readonly key: string; readonly repeat: boolean }): boolean {
    const what = meaning(event.key)
    if (what === null || what === "back") return false
    if (what === "go") {
      // One press, one act.
      if (event.repeat || this.held) return true
      // A hidden cursor is shown before it acts: nobody presses what they cannot see.
      if (!this.shown) this.look(this.cursor)
      else if (this.spec.live()) this.act(this.cursor)
      return true
    }
    const to = this.shown ? this.step(what) : this.cursor
    this.look(to)
    return true
  }
  private step(way: Way): number {
    const g = this.spec.grid()
    const { stops } = this.spec
    const all = Array.from({ length: g.cols * g.rows }, (_, i) => i)
    if (stops) {
      const spot = (c: number) => ({ left: colOf(g, c) * 100, top: rowOf(g, c) * 100, width: 100, height: 100 })
      return nearest(spot(this.cursor), all.filter((c) => c !== this.cursor && stops(c)).map((c) => [c, spot(c)] as const), way) ?? this.cursor
    }
    const to = cellOf(g, colOf(g, this.cursor) + (way === "right" ? 1 : way === "left" ? -1 : 0), rowOf(g, this.cursor) + (way === "down" ? 1 : way === "up" ? -1 : 0))
    return to < 0 ? this.cursor : to
  }

  /** A new position, a menu, the other side's turn: whatever was chosen or in hand is let go, and the cursor stays. */
  letGo(): void {
    const t = this.held
    this.held = null
    this.forget()
    if (t?.carried) {
      this.carrying = null
      this.spec.tell({ kind: "back", from: t.start })
    }
  }
  private forget(): void {
    this.chosen = null
    this.shown = false
  }

  /** The cell a press means: on a tight board the one already chosen answers for a finger's width about it. */
  private meant(g: Grid, x: number, y: number, touch: boolean): number {
    if (touch && g.tight && this.chosen !== null) {
      const c = centerOf(g, this.chosen)
      if (Math.abs(x - c.x) <= half(g.cw) && Math.abs(y - c.y) <= half(g.ch)) return this.chosen
    }
    return cellAt(g, x, y, touch ? SLACK : 0)
  }
  /** Where a finger that was over `from` is now. */
  private over(g: Grid, from: number, x: number, y: number): number {
    if (from >= 0) {
      // The one it is on keeps it a little past the line; the one that was chosen, as far as it answers.
      const r = cellRect(g, from)
      const wide = this.chosen === from ? [Math.max(0, half(g.cw) - g.cw / 2), Math.max(0, half(g.ch) - g.ch / 2)] : [g.cw * STICK, g.ch * STICK]
      const [px, py] = wide as [number, number]
      if (x >= r.x - px && x <= r.x + r.w + px && y >= r.y - py && y <= r.y + r.h + py) return from
    }
    return cellAt(g, x, y, SLACK)
  }

  private look(cell: number, asks = false): void {
    const moved = cell !== this.cursor || !this.shown || asks
    this.cursor = cell
    this.shown = true
    if (this.chosen !== null && this.chosen !== cell) this.chosen = null
    if (moved) this.spec.tell({ kind: "look", cell, asks })
  }
  private act(cell: number): void {
    this.cursor = cell
    this.chosen = null
    // The turn may have passed while the finger was down: that is not a wrong cell.
    if (this.spec.live()) this.spec.tell({ kind: this.spec.allowed(cell, null) ? "act" : "no", cell })
  }
}
/** The cells from one to another, the last with them: a fast finger is heard only here and there. */
function between(g: Grid, from: number, to: number): number[] {
  if (from < 0 || to < 0 || from === to) return []
  const [c, r] = [colOf(g, from), rowOf(g, from)]
  const [dc, dr] = [colOf(g, to) - c, rowOf(g, to) - r]
  const n = Math.max(Math.abs(dc), Math.abs(dr))
  return Array.from({ length: n }, (_, i) => cellOf(g, c + Math.round((dc * (i + 1)) / n), r + Math.round((dr * (i + 1)) / n)))
}
/** Half of what a chosen cell answers over: a finger's width, but never as far as the middle of the next. */
const half = (size: number) => Math.min(Math.max(FINGER, size) / 2, size * 0.9)

/** For `arcadeTest.touch`: every cell of a board with room; a tight one is a single place to touch. */
export const gridTouch = (g: Grid, name = "a cell"): Touchable[] => (g.tight ? [{ name: "the board", ...g.box }] : Array.from({ length: g.cols * g.rows }, (_, i) => ({ name, ...cellRect(g, i) })))
/** For a child who listens: "row 2, column 3: empty". Put it in the canvas's label as the cursor moves. */
export const sayCell = (g: Grid, cell: number, what: string): string => `row ${rowOf(g, cell) + 1}, column ${colOf(g, cell) + 1}${what ? `: ${what}` : ""}`

// ─── Marks ───────────────────────────────────────────────────────────────────

/** The part of a canvas the marks need. */
export type Pen = Pick<CanvasRenderingContext2D, "save" | "restore" | "beginPath" | "moveTo" | "lineTo" | "arc" | "stroke" | "fill" | "closePath"> & { lineWidth: number; lineCap: CanvasLineCap; lineJoin: CanvasLineJoin; strokeStyle: string | CanvasGradient | CanvasPattern; fillStyle: string | CanvasGradient | CanvasPattern }

const HEX = /^#[0-9a-f]{6}$/i
/** How far apart two colors are in lightness, 1 to 21 (WCAG). Both "#rrggbb". */
export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    if (!HEX.test(hex)) throw new Error(`grid: "${hex}" is not a color as #rrggbb`)
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [x, y] = [light(a), light(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/**
 * Three marks, each a shape of its own, each a line in `ink` inside one in
 * `edge`: with the two far apart (3 to 1 or more, or it throws), one of them
 * shows on any ground. A game with marks of its own draws those instead, and
 * keeps the two rules: told apart by shape, and seen on every ground.
 */
export function gridMarks(colors: { readonly ink: string; readonly edge: string }): {
  /** Where the keys or the finger are: four corners. */
  readonly cursor: (pen: Pen, g: Grid, cell: number) => void
  /** May be acted on: a dot in the middle. */
  readonly allowed: (pen: Pen, g: Grid, cell: number) => void
  /** Chosen, and asking to be touched again: a ring. `t`: seconds, to breathe; 0 with reduced motion. */
  readonly chosen: (pen: Pen, g: Grid, cell: number, t?: number) => void
} {
  if (contrast(colors.ink, colors.edge) < 3) throw new Error(`grid: ${colors.ink} on ${colors.edge} cannot be told apart by everyone: 3 to 1 or more`)
  const twice = (pen: Pen, width: number, path: () => void) => {
    pen.save()
    pen.lineCap = "round"
    pen.lineJoin = "round"
    for (const [color, w] of [[colors.edge, width * 2.2], [colors.ink, width]] as const) {
      pen.strokeStyle = color
      pen.lineWidth = w
      pen.beginPath()
      path()
      pen.stroke()
    }
    pen.restore()
  }
  const line = (g: Grid) => Math.max(2, Math.min(g.cw, g.ch) * 0.055)
  return {
    cursor: (pen, g, cell) => {
      const r = cellRect(g, cell, line(g) * 1.2)
      const l = Math.min(r.w, r.h) * 0.26
      twice(pen, line(g), () => {
        for (const [x, y, dx, dy] of [[r.x, r.y, 1, 1], [r.x + r.w, r.y, -1, 1], [r.x + r.w, r.y + r.h, -1, -1], [r.x, r.y + r.h, 1, -1]] as const) {
          pen.moveTo(x + dx * l, y)
          pen.lineTo(x, y)
          pen.lineTo(x, y + dy * l)
        }
      })
    },
    allowed: (pen, g, cell) => {
      const { x, y } = centerOf(g, cell)
      const r = Math.max(3, Math.min(g.cw, g.ch) * 0.1)
      pen.save()
      for (const [color, size] of [[colors.edge, r + line(g) * 0.6], [colors.ink, r]] as const) {
        pen.fillStyle = color
        pen.beginPath()
        pen.arc(x, y, size, 0, Math.PI * 2)
        pen.fill()
      }
      pen.restore()
    },
    chosen: (pen, g, cell, t = 0) => {
      const { x, y } = centerOf(g, cell)
      twice(pen, line(g) * 1.3, () => pen.arc(x, y, Math.min(g.cw, g.ch) * (0.36 + 0.03 * Math.sin(t * 5)), 0, Math.PI * 2))
    },
  }
}
