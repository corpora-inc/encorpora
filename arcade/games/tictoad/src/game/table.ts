// Where the pads are, for any frame. On nine boards a small screen has no room
// for eighty-one pads a finger can find: the board in play is drawn large over
// the rest (the lens), and where any may be chosen, the boards are the pads.

import type { Rect } from "../../../../parts/shell/rooms.ts"
import { cellAt, placeOf, type Rules } from "../core/board.ts"

/** The least a pad may be to be touched. */
export const LEAST = 46
export type Spot = { readonly x: number; readonly y: number; /** Side of its square. */ readonly s: number }

export class Table {
  readonly rules: Rules
  readonly across: number
  /** The square the pads fill. */
  box: Rect = { x: 0, y: 0, w: 1, h: 1 }
  /** The board drawn large, or -1. */
  lens = -1
  constructor(rules: Rules) {
    this.rules = rules
    this.across = rules.nine ? 9 : rules.size
  }
  fit(area: Rect): void {
    const side = Math.min(area.w, area.h, 680)
    this.box = { x: area.x + (area.w - side) / 2, y: area.y + (area.h - side) / 2, w: side, h: side }
  }
  /** Too small to touch: the lens is needed. */
  get tight(): boolean {
    return this.rules.nine === true && this.box.w / 9.6 < LEAST
  }
  board(b: number): Rect {
    const s = this.box.w / 3
    return { x: this.box.x + (b % 3) * s, y: this.box.y + Math.floor(b / 3) * s, w: s, h: s }
  }
  lensRect(): Rect {
    const b = this.board(Math.max(0, this.lens))
    const side = Math.min(this.box.w, Math.max(LEAST * 3 + 18, this.box.w * 0.62))
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
    return { x: clamp(b.x + b.w / 2 - side / 2, this.box.x, this.box.x + this.box.w - side), y: clamp(b.y + b.h / 2 - side / 2, this.box.y, this.box.y + this.box.h - side), w: side, h: side }
  }
  /** The middle of a pad. `flat`: where it is on the whole board, whatever the lens shows. */
  at(cell: number, flat = false): Spot {
    if (!this.rules.nine) {
      const { x, y } = placeOf(this.rules, cell)
      const s = this.box.w / this.across
      return { x: this.box.x + (x + 0.5) * s, y: this.box.y + (y + 0.5) * s, s }
    }
    const b = Math.floor(cell / 9)
    const c = cell % 9
    const r = !flat && b === this.lens ? this.lensRect() : this.board(b)
    const pad = r.w * 0.05
    const s = (r.w - pad * 2) / 3
    return { x: r.x + pad + ((c % 3) + 0.5) * s, y: r.y + pad + (Math.floor(c / 3) + 0.5) * s, s }
  }
  /** What is under a finger: a pad, a board to look into, or nothing. */
  under(x: number, y: number): { readonly cell: number } | { readonly board: number } | null {
    const inside = (r: Rect) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h
    if (!inside(this.box)) return null
    if (!this.rules.nine) return { cell: cellAt(this.rules, Math.floor(((x - this.box.x) / this.box.w) * this.across), Math.floor(((y - this.box.y) / this.box.h) * this.across)) }
    const place = (r: Rect) => Math.min(2, Math.floor(((y - r.y) / r.h) * 3)) * 3 + Math.min(2, Math.floor(((x - r.x) / r.w) * 3))
    if (this.lens >= 0 && inside(this.lensRect())) return { cell: this.lens * 9 + place(this.lensRect()) }
    const b = Math.floor(((y - this.box.y) / this.box.h) * 3) * 3 + Math.floor(((x - this.box.x) / this.box.w) * 3)
    return this.tight ? { board: b } : { cell: b * 9 + place(this.board(b)) }
  }
}
