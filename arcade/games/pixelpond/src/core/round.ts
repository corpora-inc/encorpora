// One pond: a picture hidden in its clues, and what the child has done to it.
// Pure: no screen, no sound, no clock. A pad that is planted is always right,
// because the water gives a wrong one back; so nothing a child does can make a
// puzzle that cannot be finished, and nothing has to be undone.

import { cellsOf, type Clues, cluesOf, type Kind, type Known, type Line, linesOf, easiest, PAD, SECOND, solve, stepsFrom, UNKNOWN, WATER } from "./logic.ts"
import { kindsOf, pictureOf, type Picture } from "./pictures.ts"
import { readWild, wildFor } from "./wild.ts"

/** A square: nothing yet, a pad, a pebble the child put down ("not here"), water the game knows is open, or a pad of the second kind. */
export type Cell = 0 | 1 | 2 | 3 | 4
export const EMPTY = 0
export const LILY = 1
export const PEBBLE = 2
export const STILL = 3
export const OTHER = 4
export const isPad = (c: Cell | undefined): boolean => c === LILY || c === OTHER

export type Outcome =
  /** `lines`: those this pad finished, with the squares that went still by it. */
  | { readonly kind: "pad"; readonly lines: readonly Done[] }
  /** The water gave it back. It does not grow there; or the other kind does, and has come up in its place (`lines`: what that finished). */
  | { readonly kind: "slip"; readonly lines: readonly Done[] }
  | { readonly kind: "pebble" | "lifted" }
  /** Nothing to do there. */
  | { readonly kind: "none" }
export type Done = { readonly line: Line; readonly stilled: readonly number[] }
/** What logic can say next: the line to look along, and what it proves there. "lift": a pebble lies on a square a pad needs. */
export type Hint = { readonly kind: "pad" | "still" | "lift"; readonly cell: number; readonly line: Line; readonly found: readonly number[] }

/** A game put down, to be picked up. */
export type Kept = {
  readonly id: string
  readonly cells: string
  readonly slips: number
  readonly guessed: number
  readonly strokes: number
  readonly looks: number
  readonly leans: number
  /** Fireflies asleep now: 0 to 2. */
  readonly asleep: number
  /** How often one has woken, what that forgave, and proofs finished toward the next. */
  readonly woken: number
  readonly forgiven: number
  readonly good: number
  /** Strokes begun where the numbers said nothing yet. */
  readonly cold: number
  /** The game has shown a square by itself, to say what a pebble is for. 0 or 1. */
  readonly tipped: number
  /** One of a child's first, where a slip is never more than a slip. 0 or 1. */
  readonly early: number
  /** Pads that were there at the start. */
  readonly given: number
  /** Put aside for someone else: Play does not go back to it by itself. 0 or 1. */
  readonly aside: number
}

const made = new Map<string, Picture>()
export function pictureFor(id: string): Picture | null {
  const w = readWild(id)
  if (!w) return pictureOf(id)
  const had = made.get(id) ?? wildFor(id, w)
  made.set(id, had)
  return had
}

/** What a pond may cost (`Round.cost`) and still leave three fireflies, and two. */
export const CARE: Readonly<Record<number, readonly [number, number]>> = { 3: [2, 4], 5: [2, 4], 8: [3, 14], 10: [4, 25] }
/** The same where two kinds grow: every square asks two questions, so a child who is learning slips more, and a thumb with no thought in it far more. */
export const CARE_TWO: Readonly<Record<number, readonly [number, number]>> = { 5: [2, 12], 8: [6, 42], 10: [12, 72] }
/** And where numbers are asleep or in rings: there is less to go by. */
export const CARE_VEILED: Readonly<Record<number, readonly [number, number]>> = { 5: [2, 5], 8: [4, 20], 10: [5, 30] }
/**
 * What wakes a firefly: so many proofs finished. A proof is finished by the last
 * of all the pads that a line had proved, whether they went down in a stroke or
 * one by one. A slip or a lucky pad takes one back, and one that was shown is no
 * part of it.
 */
export const WAKES: Readonly<Record<number, number>> = { 3: 2, 5: 2, 8: 3, 10: 3 }
/** Nor does it count once so little of the pond is unknown, as a share, that there is hardly a square left to be wrong about. */
export const LATE: Readonly<Record<number, number>> = { 3: 0, 5: 0.25, 8: 0.28, 10: 0.28 }
export const LATE_TWO: Readonly<Record<number, number>> = { 5: 0.1, 8: 0.1, 10: 0.1 }
export const LATE_VEILED: Readonly<Record<number, number>> = { 5: 0.15, 8: 0.2, 10: 0.28 }
/** Of its strokes, how many may begin where the numbers say nothing yet, and how many may sink, and a child still be trying. */
const SWEPT = 0.25
const SUNK = 0.38
/** Squares the hint may show and still leave three fireflies. Past that it leaves two, and never fewer: to ask is not to slip. */
export const ASKS: Readonly<Record<number, number>> = { 3: 9, 5: 1, 8: 1, 10: 2 }

export class Round {
  readonly picture: Picture
  readonly n: number
  readonly clues: Clues
  /** What grows where: nothing, a pad, or a pad of the second kind. */
  readonly answer: readonly Kind[]
  readonly two: boolean
  readonly cells: Cell[]
  slips = 0
  /** What slips have cost beyond one each: one more for a square the numbers say nothing of yet, and one or two more for a slip close on another. */
  guessed = 0
  strokes = 0
  /** Lines the hint has lit, and squares it has shown. */
  looks = 0
  leans = 0
  given = 0
  asleep = 0
  woken = 0
  forgiven = 0
  good = 0
  /** Strokes begun where the numbers said nothing yet. */
  cold = 0
  private begins = true
  early = 0
  /** Squares the hint has shown: planting them is not the child's own finding. */
  private readonly told = new Set<number>()
  /** Slips with fewer than three good strokes between them. */
  astray = 0
  private well = 0
  private asPutDown = ""

  constructor(picture: Picture) {
    this.picture = picture
    this.n = picture.rows.length
    this.answer = kindsOf(picture)
    this.two = picture.two === true
    this.clues = { ...cluesOf(this.n, this.answer), ...(picture.veils ? { veils: picture.veils } : {}) }
    this.cells = new Array<Cell>(this.answer.length).fill(EMPTY)
    this.settle(linesOf(this.n))
    this.asPutDown = this.cells.join("")
  }

  get done(): boolean {
    return this.answer.every((on, i) => !on || isPad(this.cells[i]))
  }
  /** 0 to 1: squares nothing is known of. */
  private get left(): number {
    return this.cells.filter((c) => c === EMPTY || c === PEBBLE).length / this.cells.length
  }
  /** 0 to 1: pads planted. */
  get share(): number {
    return this.cells.filter(isPad).length / this.answer.filter(Boolean).length
  }
  /** The child has done something worth keeping. */
  get begun(): boolean {
    return this.cells.join("") !== this.asPutDown
  }
  /** The game has shown a square by itself, to say what a pebble is for. 0 or 1. */
  tipped = 0
  /** Every pad was the child's own idea: none sank, none was there already, and nothing was asked. */
  get alone(): boolean {
    return this.slips + this.looks + this.leans + this.given === 0
  }
  get cost(): number {
    return this.slips + this.guessed - this.forgiven
  }
  /** It went hard, whatever is lit at the end: the next begins more gently. */
  get hard(): boolean {
    return this.glow === 1 || (this.glow === 2 && this.slips >= this.n / 2)
  }
  /** 0 to 1: how near a sleeper is to waking. */
  get stirs(): number {
    return this.asleep > 0 ? this.good / (WAKES[this.n] ?? 3) : 0
  }
  /** Swept, and not tried: too many strokes began where the numbers said nothing, or sank. */
  get blind(): boolean {
    return this.strokes > 0 && (this.cold / this.strokes > SWEPT || this.slips / this.strokes > SUNK)
  }
  /** How many fireflies are still lit: 3, 2 or 1. One never goes out. */
  get glow(): 1 | 2 | 3 {
    return Math.min(3 - this.asleep, this.leans > (ASKS[this.n] ?? 1) ? 2 : 3) as 1 | 2 | 3
  }
  lineDone(line: Line): boolean {
    return cellsOf(this.n, line).every((i) => !this.answer[i] || isPad(this.cells[i]))
  }

  /** `as`: which kind of pad. Left out, the kind that grows there. */
  plant(i: number, as: 1 | 2 = this.answer[i] || 1): Outcome {
    if (this.cells[i] !== EMPTY || this.done) return { kind: "none" }
    const grows = this.answer[i]
    const guess = grows !== as && this.n > 3 && this.early === 0
    // A square the numbers already speak of was read, or misread; one they say nothing of yet was a guess.
    const said = this.n > 3 ? stepsFrom(this.clues, this.known).filter((s) => s.found.some((f) => f.cell === i)) : []
    const spoken = said.length > 0
    /** The last of all the pads that a line had proved. */
    const whole = said.some((s) => s.found.every((f) => f.cell === i || f.is === WATER))
    if (this.begins && !spoken) this.cold += 1
    this.begins = false
    this.cells[i] = grows === 1 ? LILY : grows === 2 ? OTHER : STILL
    const lines = grows ? this.settle([{ axis: "row", at: Math.floor(i / this.n) }, { axis: "col", at: i % this.n }]) : []
    const [three, two] = (this.two ? CARE_TWO : this.clues.veils ? CARE_VEILED : CARE)[this.n] as readonly [number, number]
    if (grows === as) {
      if (this.asleep > 0) {
        if (spoken && whole && !this.told.has(i) && this.left > ((this.two ? LATE_TWO : this.clues.veils ? LATE_VEILED : LATE)[this.n] ?? 0)) this.good += 1
        else if (!spoken) this.good = Math.max(0, this.good - 1)
        if (this.good >= (WAKES[this.n] ?? 3)) {
          this.good = 0
          this.asleep -= 1
          this.woken += 1
          // It wakes as watchful as it was: what comes after counts from there.
          this.forgiven += Math.max(0, this.cost - (this.asleep === 0 ? three : two))
        }
      }
      return { kind: "pad", lines }
    }
    this.good = Math.max(0, this.good - 1)
    this.slips += 1
    this.begins = true
    if (guess) this.guessed += (spoken ? 0 : 1) + Math.min(2, this.astray)
    // However much it cost, one slip puts one firefly to sleep.
    this.asleep = Math.max(this.asleep, Math.min(this.asleep + 1, this.cost <= three ? 0 : this.cost <= two ? 1 : 2))
    this.astray += 1
    this.well = 0
    this.strokes += 1
    return { kind: "slip", lines }
  }
  /** A stroke that planted something is over, and all of it was right. After three of those the next slip is a first one again. */
  strokeWell(): void {
    this.begins = true
    this.strokes += 1
    this.well += 1
    if (this.well >= 3) this.astray = 0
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

  /** What the board itself says: pads, and water that is known. */
  private get sure(): Known[] {
    return this.cells.map((c): Known => (c === LILY ? PAD : c === OTHER ? SECOND : c === STILL ? WATER : UNKNOWN))
  }
  /** That, and every pebble that lies right: what a child who put them there is working from. */
  get known(): Known[] {
    return this.sure.map((k, i) => (this.cells[i] === PEBBLE && !this.answer[i] ? WATER : k))
  }
  /**
   * The easiest thing left to do. It follows from the pads and the still water
   * alone: a pebble is built on only where logic has come to it too, so a
   * lucky one never makes a hint that cannot be seen.
   */
  hint(): Hint | null {
    if (this.done) return null
    const wrong = this.cells.findIndex((c, i) => c === PEBBLE && this.answer[i])
    if (wrong >= 0) return { kind: "lift", cell: wrong, line: { axis: "row", at: Math.floor(wrong / this.n) }, found: [wrong] }
    const known = this.sure
    for (;;) {
      const steps = stepsFrom(this.clues, known)
      const todo = steps.flatMap((s) => {
        const found = s.found.filter((f) => this.cells[f.cell] === EMPTY)
        return found.length > 0 ? [{ ...s, found }] : []
      })
      const step = easiest(todo)
      if (step) {
        const pads = step.found.filter((f) => f.is !== WATER)
        const of = pads.length > 0 ? pads : step.found
        return { kind: pads.length > 0 ? "pad" : "still", cell: (of[0] as { cell: number }).cell, line: step.line, found: of.map((f) => f.cell) }
      }
      if (steps.length === 0) return null
      for (const s of steps) for (const f of s.found) known[f.cell] = f.is
    }
  }
  /** A square the board proves to be open water, and the line that proves it: where a pebble belongs. */
  water(): Hint | null {
    for (const { line, found } of stepsFrom(this.clues, this.sure)) {
      const open = found.filter((f) => f.is === WATER && this.cells[f.cell] === EMPTY).map((f) => f.cell)
      if (open.length > 0) return { kind: "still", cell: open[0] as number, line, found: open }
    }
    return null
  }
  /** The hint as the board is now: what is left of it to do, or `null` once it is done. */
  still(hint: Hint): Hint | null {
    const want = hint.kind === "lift" ? PEBBLE : EMPTY
    const found = hint.found.filter((i) => this.cells[i] === want)
    return this.done || found.length === 0 ? null : { ...hint, found, cell: found[0] as number }
  }
  /** Asked once, it lights a line. That costs nothing. */
  looked(): void {
    this.looks += 1
  }
  /** Asked again, it shows the square. That counts. */
  shown(hint?: Hint): void {
    this.leans += 1
    if (hint) this.told.add(hint.cell)
  }
  /** What a hint shows, done: only what is still there to do, and at no further cost. On the screen the child does it, but for water, which goes still when asked about again. */
  take(hint: Hint): Outcome {
    const now = this.still(hint)
    if (!now || now.cell !== hint.cell) return { kind: "none" }
    if (hint.kind === "pad") return this.plant(hint.cell)
    if (hint.kind === "lift") return this.pebble(hint.cell)
    this.cells[hint.cell] = STILL
    return { kind: "pebble" }
  }
  /** A gentle start: some of what logic proves first is already there. Never the last of it. */
  start(share: number): void {
    const pads = Math.floor(this.answer.filter(Boolean).length * Math.min(0.6, share))
    while (this.given < pads) {
      const h = this.hint()
      if (!h) break
      if (h.kind === "still") this.cells[h.cell] = STILL
      else {
        this.plant(h.cell)
        this.given += 1
      }
    }
    this.asPutDown = this.cells.join("")
  }

  data(): Kept {
    const { slips, guessed, strokes, looks, leans, asleep, woken, forgiven, good, cold, tipped, early, given } = this
    return { id: this.picture.id, cells: this.cells.join(""), slips, guessed, strokes, looks, leans, asleep, woken, forgiven, good, cold, tipped, early, given, aside: 0 }
  }
  /** `null` when it is not a game that can be gone on with. */
  static from(kept: Kept): Round | null {
    const picture = pictureFor(kept.id)
    if (!picture) return null
    const round = new Round(picture)
    if (kept.cells.length !== round.cells.length) return null
    for (let i = 0; i < round.cells.length; i++) {
      const c = Number(kept.cells[i]) as Cell
      // Whatever a damaged save says, a pad is never where none of its kind grows, nor still water where one does.
      if (round.answer[i] ? c === (round.answer[i] === 1 ? LILY : OTHER) || c === PEBBLE : c === PEBBLE || c === STILL) round.cells[i] = c
    }
    round.settle(linesOf(round.n))
    for (const k of ["slips", "guessed", "strokes", "looks", "leans", "asleep", "woken", "forgiven", "good", "cold", "tipped", "early", "given"] as const) round[k] = kept[k]
    return round.done ? null : round
  }
}

/** One answer, and logic alone reaches it. */
export const proven = (picture: Picture): boolean => solve(cluesOf(picture.rows.length, kindsOf(picture))).solved
