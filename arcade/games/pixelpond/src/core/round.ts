// One pond: a picture hidden in its clues, and what the child has done to it.
// Pure: no screen, no sound, no clock. A pad that is planted is always right,
// because the water gives a wrong one back; so nothing a child does can make a
// puzzle that cannot be finished, and nothing has to be undone.

import { cellsOf, type Clues, cluesOf, type Known, type Line, linesOf, nextStep, PAD, solve, UNKNOWN, WATER } from "./logic.ts"
import { filledOf, pictureOf, type Picture } from "./pictures.ts"
import { readWild, wild } from "./wild.ts"

/** A square: nothing yet, a pad, a pebble the child put down ("not here"), or water the game knows is open. */
export type Cell = 0 | 1 | 2 | 3
export const EMPTY = 0
export const LILY = 1
export const PEBBLE = 2
export const STILL = 3

export type Outcome =
  /** `lines`: those this pad finished, with the squares that went still by it. */
  | { readonly kind: "pad"; readonly lines: readonly Done[] }
  /** The water gave it back: it does not grow there. */
  | { readonly kind: "slip" }
  | { readonly kind: "pebble" | "lifted" }
  /** Nothing to do there. */
  | { readonly kind: "none" }
export type Done = { readonly line: Line; readonly stilled: readonly number[] }
/** What logic can say next. `line` is where to look; `null` for a pebble that lies on a square a pad needs. */
export type Hint = { readonly kind: "pad" | "still" | "lift"; readonly cell: number; readonly line: Line | null; readonly found: readonly number[] }

/** A game put down, to be picked up. */
export type Kept = { readonly id: string; readonly cells: string; readonly slips: number; readonly leans: number }

const made = new Map<string, Picture>()
export function pictureFor(id: string): Picture | null {
  const w = readWild(id)
  if (!w) return pictureOf(id)
  const had = made.get(id) ?? wild(w.seed, w.n)
  made.set(id, had)
  return had
}

/** Slips and squares done by the hint that still leave three fireflies, and two. */
export const CARE: Readonly<Record<number, readonly [number, number]>> = { 3: [1, 3], 5: [1, 3], 8: [1, 5], 10: [2, 7] }

export class Round {
  readonly picture: Picture
  readonly n: number
  readonly clues: Clues
  readonly answer: readonly boolean[]
  readonly cells: Cell[]
  slips = 0
  leans = 0

  constructor(picture: Picture) {
    this.picture = picture
    this.n = picture.rows.length
    this.answer = filledOf(picture.rows)
    this.clues = cluesOf(this.n, this.answer)
    this.cells = new Array<Cell>(this.answer.length).fill(EMPTY)
    this.settle(linesOf(this.n))
  }

  get done(): boolean {
    return this.answer.every((on, i) => !on || this.cells[i] === LILY)
  }
  /** 0 to 1: pads planted. */
  get share(): number {
    return this.cells.filter((c) => c === LILY).length / this.answer.filter(Boolean).length
  }
  /** The child has done something worth keeping. */
  get begun(): boolean {
    return this.slips > 0 || this.cells.some((c, i) => c === PEBBLE || (c === LILY && this.answer[i]))
  }
  /** How many fireflies are still lit: 3, 2 or 1. One never goes out. */
  get glow(): 1 | 2 | 3 {
    const [three, two] = CARE[this.n] as readonly [number, number]
    const care = this.slips + this.leans
    return care <= three ? 3 : care <= two ? 2 : 1
  }
  lineDone(line: Line): boolean {
    return cellsOf(this.n, line).every((i) => !this.answer[i] || this.cells[i] === LILY)
  }

  plant(i: number): Outcome {
    if (this.cells[i] !== EMPTY || this.done) return { kind: "none" }
    if (!this.answer[i]) {
      this.cells[i] = STILL
      this.slips += 1
      return { kind: "slip" }
    }
    this.cells[i] = LILY
    return { kind: "pad", lines: this.settle([{ axis: "row", at: Math.floor(i / this.n) }, { axis: "col", at: i % this.n }]) }
  }
  /** Put a pebble down, or pick one up. It is the child's own note: the game never says it is wrong unless asked. */
  pebble(i: number): Outcome {
    if (this.done) return { kind: "none" }
    if (this.cells[i] === EMPTY) {
      this.cells[i] = PEBBLE
      return { kind: "pebble" }
    }
    if (this.cells[i] !== PEBBLE) return { kind: "none" }
    this.cells[i] = EMPTY
    return { kind: "lifted" }
  }
  private settle(lines: readonly Line[]): Done[] {
    return lines.filter((l) => this.lineDone(l)).map((line) => {
      const stilled = cellsOf(this.n, line).filter((i) => this.cells[i] === EMPTY || this.cells[i] === PEBBLE)
      for (const i of stilled) this.cells[i] = STILL
      return { line, stilled }
    })
  }

  /** What can be built on: pads and still water are true, and so is a pebble that lies right. */
  get known(): Known[] {
    return this.cells.map((c, i): Known => (c === LILY ? PAD : c === STILL || (c === PEBBLE && !this.answer[i]) ? WATER : UNKNOWN))
  }
  hint(): Hint | null {
    if (this.done) return null
    const wrong = this.cells.findIndex((c, i) => c === PEBBLE && this.answer[i])
    if (wrong >= 0) return { kind: "lift", cell: wrong, line: null, found: [wrong] }
    const step = nextStep(this.clues, this.known)
    if (!step) return null
    const pads = step.found.filter((f) => f.is === PAD)
    const of = pads.length > 0 ? pads : step.found
    return { kind: pads.length > 0 ? "pad" : "still", cell: (of[0] as { cell: number }).cell, line: step.line, found: of.map((f) => f.cell) }
  }
  /** Asked twice, the hint does it. */
  take(hint: Hint): Outcome {
    this.leans += 1
    if (hint.kind === "pad") return this.plant(hint.cell)
    if (hint.kind === "lift") return this.pebble(hint.cell)
    this.cells[hint.cell] = STILL
    return { kind: "pebble" }
  }
  /** A gentle start: some of what logic proves first is already there. Never the last of it. */
  start(share: number): void {
    const pads = Math.floor(this.answer.filter(Boolean).length * Math.min(0.6, share))
    for (let k = 0; k < pads; k++) {
      const h = this.hint()
      if (!h) return
      if (h.kind === "still") {
        this.cells[h.cell] = STILL
        k -= 1
      } else this.plant(h.cell)
    }
  }

  data(): Kept {
    return { id: this.picture.id, cells: this.cells.join(""), slips: this.slips, leans: this.leans }
  }
  /** `null` when it is not a game that can be gone on with. */
  static from(kept: Kept): Round | null {
    const picture = pictureFor(kept.id)
    if (!picture) return null
    const round = new Round(picture)
    if (kept.cells.length !== round.cells.length) return null
    for (let i = 0; i < round.cells.length; i++) {
      const c = Number(kept.cells[i]) as Cell
      // Whatever a damaged save says, a pad is never where none grows, nor still water where one does.
      if (round.answer[i] ? c === LILY || c === PEBBLE : c === PEBBLE || c === STILL) round.cells[i] = c
    }
    round.settle(linesOf(round.n))
    round.slips = kept.slips
    round.leans = kept.leans
    return round.done ? null : round
  }
}

/** One answer, and logic alone reaches it. */
export const proven = (picture: Picture): boolean => solve(cluesOf(picture.rows.length, filledOf(picture.rows))).solved
