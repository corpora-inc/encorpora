// A puzzle in play: the numbers and notes on the board, every way back, the
// groups finished, and the hint. No DOM and no clock.

import { bit, bitCount, digitsOf, type Shape, type Size, type UnitKind } from "./shape.ts"
import { candidates, nextStep, type Step, type Technique } from "./teach.ts"

type Change = { readonly cell: number; readonly val: number; readonly note: number; readonly removed: number }

/** What a move did, for the picture and the sound. */
export type Outcome = {
  readonly kind: "put" | "erase" | "note" | "undo" | "redo" | "hint" | "none"
  readonly cell: number
  readonly digit: number
  /** Groups finished, and right, for the first time by this move: each blooms and sings once. */
  readonly bloomed: readonly number[]
  /** All of this number are in, each in its own square. */
  readonly digitDone: number
  /** Squares that now hold the same number in one group. */
  readonly clash: readonly number[]
  readonly full: boolean
  readonly won: boolean
}

export type GameData = { readonly v: string; readonly n: string; readonly r: string; readonly b: number[]; readonly h: number; readonly s: number; /** Squares not the child's own finding, and those filled since the bird last sorted them. */ readonly k?: readonly number[]; readonly w?: readonly number[]; /** Squares not found at the first try and unaided. */ readonly l?: readonly number[]; /** Of those, the child's own slips. */ readonly m?: readonly number[]; /** Seconds (absent where they were not counted), and wrong numbers. */ readonly t?: number; readonly x?: number; /** Squares the bird planted before the start. */ readonly p?: number }

/** What the lark says: words, with {1} to {9} where a number (or its picture) goes. */
export type Hint = {
  readonly tech: Technique | "slip"
  /** First, where to look; then, why. */
  readonly look: { readonly say: string; /** The row, column, box it is about, in a word. */ readonly where: string; readonly cells: readonly number[] }
  readonly why: { readonly say: string; readonly cells: readonly number[]; readonly digits: number; readonly targets: readonly number[] }
  readonly step: Step | null
  /** Numbers on this board: 4, 6 or 9. */
  readonly size: Size
  /** For a slip: the square to look at. All of `why.targets` are cleared. */
  readonly clear: number
}

/** The least share of the squares found at the first try for a board that was thought about, however fast it went. Putting anything anywhere finds one in four, in six or in nine. */
export const ownLeast = (n: Size): number => (n === 4 ? 0.45 : n === 6 ? 0.28 : 0.2)
/**
 * Seconds a square from which a board was worked at, whoever found most of it:
 * long enough to look, to watch the bird show why, and to put the number in.
 * Tapping through every hint, or every key, is done in two or three. Never
 * shown or spoken of.
 */
export const WORKED = 5
/** Seconds a square, the share the bird did not tell, and wrong numbers a square, for a board found in part and helped in part. */
const SHARED = { pace: 2, own: 0.35, tries: 0.4 } as const
/** Wrong numbers a square past which it was keys that were tried: three and more on the smallest board, where a child makes one at the worst. */
const TRIES = 2
/** Seconds a square for a board that one early slip led astray, sorted out with hardly any help. */
const ASTRAY = 4
/** Reading one's notes and choosing takes this long at least; only tapping what they leave does not. */
const READ = 1
const KEEP_UNDO = 400
const WORD: Readonly<Record<UnitKind, string>> = { row: "row", col: "column", box: "box", diag: "diagonal", pane: "window" }

export class Play {
  readonly shape: Shape
  readonly givens: readonly number[]
  readonly solution: readonly number[]
  val: number[]
  note: number[]
  /** Numbers a hint has ruled out, by square: the next hint starts from there. */
  removed: number[]
  /** Groups that have bloomed, ever, in this puzzle. */
  readonly bloomed = new Set<number>()
  /** Times the bird helped: it put a number in, or showed which were wrong. */
  helped = 0
  /** Seconds the board has been before the child, and wrong numbers put in: how easily it went. */
  seconds = 0
  wrongs = 0
  /** Squares the bird planted before the child began. */
  planted = 0
  /** Squares that are not the child's own finding: planted, told by the bird, or guessed and then sorted out by it. Seeds follow the others. */
  private readonly notOwn = new Set<number>()
  /** Squares filled since the bird last sorted right from wrong. */
  private readonly since = new Set<number>()
  /** Squares the bulb has lit. */
  private readonly lit = new Set<number>()
  /** Squares planted, lit, told, tapped off the notes, or where a wrong number went first: right in the end, and no sign of thinking. Nothing is taken for it; see `worked`. */
  private readonly tried = new Set<number>()
  /** Of those tried, the ones where the child's own first number was wrong, with no light on the square. */
  private readonly slipped = new Set<number>()
  /** The second at which a number last went in. */
  private lastPut = 0
  /** Kept by an earlier version, which did not say how long it had been worked at: taken to have been. */
  private untimed = false
  /** Such squares in a board kept by an earlier version, which counted them and did not say which. */
  private uncounted = 0
  private shown: Hint | null = null
  private readonly rightly = new Set<number>()
  private past: Change[][] = []
  private future: Change[][] = []

  constructor(shape: Shape, givens: readonly number[], solution: readonly number[]) {
    this.shape = shape
    this.givens = givens
    this.solution = solution
    this.val = [...givens]
    this.note = givens.map(() => 0)
    this.removed = givens.map(() => 0)
  }

  isGiven(cell: number): boolean {
    return this.givens[cell] !== 0
  }
  get left(): number {
    return this.val.reduce((n, v) => n + (v ? 0 : 1), 0)
  }
  get open(): number {
    return this.givens.reduce((n, v) => n + (v ? 0 : 1), 0)
  }
  /** Squares the child has found: right, and theirs. Counted by square, so filling one again adds nothing, and a wrong number is none. */
  get filled(): number {
    const n = this.val.reduce((sum, v, c) => sum + (v !== 0 && this.givens[c] === 0 && v === this.solution[c] && !this.notOwn.has(c) ? 1 : 0), 0)
    return Math.max(0, n - this.uncounted)
  }
  /** Squares put right since this board was opened, whatever became of them. */
  get found(): number {
    return this.rightly.size
  }
  get won(): boolean {
    return this.val.every((v, i) => v === this.solution[i])
  }
  /** How many of a number are still to go in. */
  need(digit: number): number {
    return Math.max(0, this.shape.n - this.val.reduce((n, v) => n + (v === digit ? 1 : 0), 0))
  }
  private round(cell: number): readonly (readonly number[])[] {
    return (this.shape.unitsOf[cell] ?? []).map((u) => (this.shape.units[u] as Shape["units"][number]).cells)
  }
  /** A group round this square is one square short. */
  nearly(cell: number): boolean {
    return this.round(cell).some((cells) => cells.filter((c) => !this.val[c]).length === 1)
  }
  /** 0 to 1: how full the fullest group round a square is. */
  fullness(cell: number): number {
    return Math.max(0, ...this.round(cell).map((cells) => cells.filter((c) => this.val[c]).length / this.shape.n))
  }
  private get pace(): number {
    return this.seconds / Math.max(1, this.open - this.planted)
  }
  /** 0 to 1: how much of it the bird neither told nor lit, a slip put right included. */
  private get unlit(): number {
    const n = this.val.reduce((sum, v, c) => sum + (v !== 0 && this.givens[c] === 0 && v === this.solution[c] && !this.notOwn.has(c) && (!this.tried.has(c) || this.slipped.has(c)) ? 1 : 0), 0)
    return Math.min(1, n / Math.max(1, this.open - this.planted))
  }
  /** 0 to 1: how much of it was right at the first try, with no light on it. */
  get firstTry(): number {
    const n = this.val.reduce((sum, v, c) => sum + (v !== 0 && this.givens[c] === 0 && v === this.solution[c] && !this.tried.has(c) ? 1 : 0), 0)
    return Math.min(1, n / Math.max(1, this.open - this.planted))
  }
  /** The child found a good part of it. */
  get theirs(): boolean {
    return this.firstTry >= ownLeast(this.shape.n)
  }
  /** Thought about, or worked at with the bird for a good while: a win, with its seeds. A board that was only tapped through plants a clover (`save.ts`). */
  get worked(): boolean {
    if (this.theirs || this.untimed) return true
    const tries = this.wrongs / Math.max(1, this.open - this.planted)
    if (this.pace >= SHARED.pace && this.unlit >= SHARED.own && tries <= SHARED.tries) return true
    return (this.pace >= WORKED && tries <= TRIES) || (this.pace >= ASTRAY && this.helped <= 2 && tries <= 1.2)
  }
  /** Whether anything stands on the board that the bird did not plant before the start: worth keeping. */
  get begun(): boolean {
    return this.open - this.left > this.planted
  }
  /** 0 to 1: how much of what there was to do the child did, and not the bird. */
  get own(): number {
    return Math.min(1, this.filled / Math.max(1, this.open - this.planted))
  }
  /** Every one of a number is in, and in its own square: only then is it ticked and praised. */
  isHome(digit: number): boolean {
    return this.val.every((v, c) => (v === digit) === (this.solution[c] === digit))
  }
  /** Every square of a group holds its own number. A group can be complete and still wrong: nothing blooms for that. */
  isRight(unit: number): boolean {
    return (this.shape.units[unit] as Shape["units"][number]).cells.every((c) => this.val[c] === this.solution[c])
  }
  isDone(unit: number): boolean {
    let m = 0
    for (const c of (this.shape.units[unit] as Shape["units"][number]).cells) m |= this.val[c] ? bit(this.val[c] as number) : 0
    return m === this.shape.all
  }
  get done(): number {
    return this.shape.units.reduce((n, _, i) => n + (this.isDone(i) ? 1 : 0), 0)
  }
  /** Squares that share a group with another square of the same number. */
  clashes(): boolean[] {
    return this.val.map((v, c) => v !== 0 && (this.shape.peers[c] as readonly number[]).some((p) => this.val[p] === v))
  }
  /** Squares the child filled that the solution does not agree with. */
  slips(): number[] {
    return this.val.flatMap((v, c) => (v !== 0 && v !== this.solution[c] ? [c] : []))
  }

  private run(kind: Outcome["kind"], cell: number, digit: number, changes: readonly { cell: number; val?: number; note?: number; removed?: number }[]): Outcome {
    const back: Change[] = []
    for (const c of changes) {
      const was = { cell: c.cell, val: this.val[c.cell] as number, note: this.note[c.cell] as number, removed: this.removed[c.cell] as number }
      const next = { val: c.val ?? was.val, note: c.note ?? was.note, removed: c.removed ?? was.removed }
      if (next.val === was.val && next.note === was.note && next.removed === was.removed) continue
      back.push(was)
      this.val[c.cell] = next.val
      this.note[c.cell] = next.note
      this.removed[c.cell] = next.removed
    }
    if (back.length === 0) return this.report("none", cell, digit, [])
    this.past.push(back)
    if (this.past.length > KEEP_UNDO) this.past.shift()
    this.future = []
    return this.report(kind, cell, digit, kind === "note" ? [] : this.bloom())
  }

  private bloom(): number[] {
    const fresh: number[] = []
    this.shape.units.forEach((_, i) => {
      if (this.bloomed.has(i) || !this.isRight(i)) return
      this.bloomed.add(i)
      fresh.push(i)
    })
    return fresh
  }

  private report(kind: Outcome["kind"], cell: number, digit: number, bloomed: readonly number[]): Outcome {
    const put = (kind === "put" || kind === "hint") && digit > 0
    const clash = put ? (this.shape.peers[cell] as readonly number[]).filter((p) => this.val[p] === digit) : []
    return { kind, cell, digit, bloomed, digitDone: put && this.isHome(digit) ? digit : 0, clash, full: this.left === 0, won: this.won }
  }

  /** Put a number in. The same number again takes it out. */
  put(cell: number, digit: number, autoNotes = false): Outcome {
    if (this.isGiven(cell) || digit < 1 || digit > this.shape.n) return this.report("none", cell, digit, [])
    if (this.val[cell] === digit) return this.erase(cell, autoNotes)
    const before = this.val[cell] as number
    // Where notes fill themselves and one is left, the board has said the answer; unless it was the child who ruled out the rest.
    const lone = autoNotes && before === 0 && bitCount(this.note[cell] as number) === 1 && bitCount(candidates(this.shape, this.val, this.removed)[cell] as number) === 1
    // A clock that has not run says nothing about haste.
    const hasty = this.seconds > 0 && this.seconds - this.lastPut < READ
    this.lastPut = this.seconds
    const out = this.run("put", cell, digit, this.putting(cell, digit))
    if (digit !== this.solution[cell]) {
      // Trying keys until none is marked is not finding; and on the square the bulb has lit, the bird found it.
      this.wrongs++
      if (!this.tried.has(cell)) this.slipped.add(cell)
      this.tried.add(cell)
      if (this.lit.has(cell)) this.notOwn.add(cell)
    } else {
      if (lone && hasty) this.tried.add(cell)
      if (!this.notOwn.has(cell) && !this.tried.has(cell)) this.rightly.add(cell)
    }
    this.since.add(cell)
    if (autoNotes && before !== 0) this.refresh(cell, before)
    return out
  }

  private putting(cell: number, digit: number) {
    return [
      { cell, val: digit, note: 0 },
      // Its notes leave the squares it rules out.
      ...(this.shape.peers[cell] as readonly number[]).filter((p) => (this.note[p] as number) & bit(digit)).map((p) => ({ cell: p, note: (this.note[p] as number) & ~bit(digit) })),
    ]
  }

  erase(cell: number, autoNotes = false): Outcome {
    if (this.isGiven(cell)) return this.report("none", cell, 0, [])
    if (this.val[cell] === 0 && (this.note[cell] === 0 || autoNotes)) return this.report("none", cell, 0, [])
    const was = this.val[cell] as number
    const out = this.run("erase", cell, was, [{ cell, val: 0, note: 0 }])
    if (autoNotes && was !== 0) this.refresh(cell, was)
    return out
  }

  /** The bird plants a few squares before the child begins: a gentler start for one who has been leaning on it. */
  plant(cells: readonly number[]): void {
    for (const c of cells) {
      if (this.val[c]) continue
      this.val[c] = this.solution[c] as number
      this.planted++
      this.notOwn.add(c)
      this.tried.add(c)
    }
    this.bloom()
  }

  /** Pencil a small number in, or rub it out. */
  pencil(cell: number, digit: number): Outcome {
    if (this.isGiven(cell) || this.val[cell] !== 0) return this.report("none", cell, digit, [])
    return this.run("note", cell, digit, [{ cell, note: (this.note[cell] as number) ^ bit(digit) }])
  }

  /** Notes that fill themselves: every number that could still go in each empty square. */
  fillNotes(): Outcome {
    const cand = candidates(this.shape, this.val, this.removed)
    return this.run("note", -1, 0, cand.map((note, cell) => ({ cell, note })))
  }

  /** After a number comes out: its square gets its notes back, and the squares around it that number's. */
  private refresh(cell: number, digit: number): void {
    const cand = candidates(this.shape, this.val, this.removed)
    const last = this.past[this.past.length - 1]
    if (!last) return
    for (const c of [cell, ...(this.shape.peers[cell] as readonly number[])]) {
      if (this.val[c]) continue
      const next = c === cell ? (cand[c] as number) : (this.note[c] as number) | ((cand[c] as number) & bit(digit))
      if (next === this.note[c]) continue
      if (!last.some((x) => x.cell === c)) last.push({ cell: c, val: this.val[c] as number, note: this.note[c] as number, removed: this.removed[c] as number })
      this.note[c] = next
    }
  }

  get canUndo(): boolean {
    return this.past.length > 0
  }
  get canRedo(): boolean {
    return this.future.length > 0
  }
  undo(): Outcome {
    return this.step(this.past, this.future, "undo")
  }
  redo(): Outcome {
    return this.step(this.future, this.past, "redo")
  }
  private step(from: Change[][], to: Change[][], kind: "undo" | "redo"): Outcome {
    const changes = from.pop()
    if (!changes) return this.report("none", -1, 0, [])
    to.push(changes.map((c) => ({ cell: c.cell, val: this.val[c.cell] as number, note: this.note[c.cell] as number, removed: this.removed[c.cell] as number })))
    for (const c of changes) {
      this.val[c.cell] = c.val
      this.note[c.cell] = c.note
      this.removed[c.cell] = c.removed
    }
    const cell = (changes[0] as Change).cell
    return this.report(kind, cell, this.val[cell] as number, kind === "redo" ? this.bloom() : [])
  }

  // ─── The hint ──────────────────────────────────────────────────────────────

  /** The next step a person could take from here, in words; or the slip that is in the way of one. */
  hint(): Hint | null {
    const slips = this.slips()
    // The one that can be seen to be wrong first, if there is one.
    const clash = this.clashes()
    const slip = slips.find((c) => clash[c]) ?? slips[0]
    if (slip !== undefined) return this.slipHint(slip, slips)
    const step = nextStep(this.shape, this.val, this.removed)
    return step ? explain(this.shape, this.val, step) : null
  }

  private slipHint(slip: number, slips: readonly number[]): Hint {
    const twins = (this.shape.peers[slip] as readonly number[]).filter((p) => this.val[p] === this.val[slip])
    const unit = this.shape.units[(this.shape.unitsOf[slip] as readonly number[]).find((u) => twins.some((t) => (this.shape.units[u] as Shape["units"][number]).cells.includes(t))) ?? ((this.shape.unitsOf[slip] as readonly number[]).find((u) => this.shape.units[u]?.kind === "box") as number)] as Shape["units"][number]
    const d = this.val[slip] as number
    return {
      tech: "slip",
      look: { say: `Something in this ${this.word(unit.kind)} wants another look.`, where: this.word(unit.kind), cells: unit.cells },
      // A number worked out from a wrong one is wrong too: they all come out together, or the child is led round to the same place.
      why: { say: slips.length > 1 ? "These have lost their places. Out they come." : twins.length > 0 ? `There are two {${d}} here.` : `{${d}} belongs somewhere else.`, cells: [slip, ...twins], digits: bit(d), targets: slips },
      step: null,
      size: this.shape.n,
      clear: slip,
    }
  }

  private word(kind: UnitKind): string {
    return kind === "box" && this.shape.pattern === "patch" ? "patch" : WORD[kind]
  }

  /**
   * The bird has said why. The square it names is its own finding from then on.
   * Or it has shown which numbers are wrong: that is help too. If a third or more
   * of what went in since it last did so was wrong, those were guesses, and
   * the right ones among them are not the child's finding either. A slip or
   * two among many good numbers takes nothing from the good ones.
   */
  reveal(hint: Hint): void {
    if (hint === this.shown) return
    this.shown = hint
    const put = hint.step?.put
    if (put) {
      // Which square and which number: whoever puts it in now, the bird found it.
      if (!this.notOwn.has(put.cell)) this.helped++
      this.notOwn.add(put.cell)
      this.tried.add(put.cell)
    }
    if (hint.clear < 0) return
    this.helped++
    const right = [...this.since].filter((c) => this.val[c] !== 0 && this.val[c] === this.solution[c])
    if (hint.why.targets.length * 2 >= right.length) for (const c of right) this.notOwn.add(c)
    this.since.clear()
  }
  /** The bird has said where to look: help too small to cost a seed, but the square is no longer found unaided. */
  light(hint: Hint): void {
    const put = hint.step?.put
    if (!put) return
    this.lit.add(put.cell)
    this.tried.add(put.cell)
    this.slipped.delete(put.cell)
  }
  /** "Point out slips" is on and has marked this one: what goes in there next was not found alone. */
  told(cell: number): void {
    this.helped++
    this.notOwn.add(cell)
    this.tried.add(cell)
  }

  /** Do the whole step: lift out what is wrong, note what is ruled out, or put the number in. The bulb never asks for the last (`hinting.ts`); the title, where the bird plays by itself, does. */
  follow(hint: Hint): Outcome {
    this.reveal(hint)
    if (hint.clear >= 0) return this.run("erase", hint.clear, this.val[hint.clear] as number, hint.why.targets.map((cell) => ({ cell, val: 0, note: 0 })))
    const step = hint.step
    if (!step) return this.report("none", -1, 0, [])
    if (step.put) {
      return this.run("hint", step.put.cell, step.put.digit, this.putting(step.put.cell, step.put.digit))
    }
    // The squares it is about get their notes written in, less what was just ruled out.
    const cand = candidates(this.shape, this.val, this.removed)
    const change = new Map<number, { cell: number; note: number; removed: number }>()
    for (const cell of step.because) change.set(cell, { cell, note: cand[cell] as number, removed: this.removed[cell] as number })
    for (const o of step.out) change.set(o.cell, { cell: o.cell, note: (cand[o.cell] as number) & ~o.bits, removed: (this.removed[o.cell] as number) | o.bits })
    return this.run("note", step.because[0] ?? -1, 0, [...change.values()])
  }

  // ─── Keeping it ────────────────────────────────────────────────────────────

  toData(): GameData {
    const pack36 = (list: readonly number[]) => (list.some((x) => x) ? list.map((x) => (x ? x.toString(36) : "")).join(".") : "")
    return { v: this.val.join(""), n: pack36(this.note), r: pack36(this.removed), b: [...this.bloomed], h: this.helped, s: this.filled, k: [...this.notOwn], w: [...this.since], l: [...this.tried], m: [...this.slipped], ...(this.untimed ? {} : { t: Math.round(this.seconds) }), x: this.wrongs, ...(this.planted > 0 ? { p: this.planted } : {}) }
  }

  /** Put a kept game back. False, and untouched, if it is not this puzzle's. */
  restore(data: unknown): boolean {
    if (typeof data !== "object" || data === null) return false
    const d = data as Record<string, unknown>
    const v = d["v"]
    const n = this.shape.n
    if (typeof v !== "string" || v.length !== this.shape.cells || !/^\d+$/.test(v)) return false
    const val = [...v].map(Number)
    if (val.some((x, i) => x > n || (this.givens[i] !== 0 && x !== this.givens[i]))) return false
    const bits = (text: unknown) => {
      const parts = typeof text === "string" && text !== "" ? text.split(".") : []
      return val.map((_, i) => {
        const x = Number.parseInt(parts[i] || "0", 36)
        return Number.isFinite(x) ? x & this.shape.all : 0
      })
    }
    this.val = val
    this.note = bits(d["n"]).map((m, i) => (val[i] ? 0 : m))
    // Never let a damaged save rule out the right number.
    this.removed = bits(d["r"]).map((m, i) => m & ~bit(this.solution[i] as number))
    this.bloomed.clear()
    if (Array.isArray(d["b"])) for (const u of d["b"]) if (typeof u === "number" && this.shape.units[u] && (this.isRight(u) || !this.isDone(u))) this.bloomed.add(u)
    const count = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(9999, Math.floor(x))) : 0)
    this.helped = count(d["h"])
    this.planted = count(d["p"])
    this.seconds = typeof d["t"] === "number" && Number.isFinite(d["t"]) ? Math.max(0, Math.min(1e6, d["t"])) : 0
    this.wrongs = count(d["x"])
    const squares = (x: unknown) => (Array.isArray(x) ? x.filter((c): c is number => Number.isInteger(c) && c >= 0 && c < this.shape.cells) : [])
    this.notOwn.clear()
    this.shown = null
    this.rightly.clear()
    this.since.clear()
    this.lit.clear()
    this.tried.clear()
    this.slipped.clear()
    this.lastPut = 0
    for (const c of squares(d["k"])) this.notOwn.add(c)
    for (const c of squares(d["w"])) this.since.add(c)
    for (const c of squares(d["l"])) this.tried.add(c)
    for (const c of squares(d["m"])) this.slipped.add(c)
    this.untimed = d["t"] === undefined
    this.uncounted = Array.isArray(d["k"]) ? 0 : this.helped + this.planted
    this.past = []
    this.future = []
    return true
  }
}

const names = (bits: number): string => {
  const list = digitsOf(bits).map((d) => `{${d}}`)
  return list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`
}

/** A step in words a child can follow, and the squares to light while it is said. */
export function explain(shape: Shape, val: readonly number[], step: Step): Hint {
  const unit = (i: number) => shape.units[step.units[i] as number] as Shape["units"][number]
  const word = (i: number) => (unit(i).kind === "box" && shape.pattern === "patch" ? "patch" : WORD[unit(i).kind])
  const d = names(step.digits)
  const hint = (look: string, cells: readonly number[], why: string, because: readonly number[]): Hint => ({
    tech: step.tech,
    look: { say: look, where: step.units.length > 0 ? word(0) : "box", cells },
    why: { say: why, cells: because, digits: step.digits, targets: step.put ? [step.put.cell] : step.out.map((o) => o.cell) },
    step,
    size: shape.n,
    clear: -1,
  })
  switch (step.tech) {
    case "last":
      return hint(`This ${word(0)} is nearly full.`, unit(0).cells, `Only ${d} is missing.`, unit(0).cells)
    case "box":
    case "line":
      return hint(`Where can ${d} go in this ${word(0)}?`, unit(0).cells, step.because.length > 0 ? "These block every other square." : "The other squares are taken.", step.because)
    case "only": {
      const cell = step.put?.cell as number
      return hint("Only one number fits in here.", [cell], `All the others are taken. It is ${d}.`, step.because.filter((c) => val[c]))
    }
    case "locked":
      return hint(`Look for ${d} in this ${word(0)}.`, unit(0).cells, `${d} must be here, so not in the rest of the ${word(1)}.`, step.because)
    case "pair":
      return hint("Two squares here share two numbers.", unit(0).cells, `${d} live here, so nowhere else in the ${word(0)}.`, step.because)
    case "triple":
      return hint("Three squares here share three numbers.", unit(0).cells, `${d} live here, so nowhere else in the ${word(0)}.`, step.because)
    case "hiddenPair":
    case "hiddenTriple":
      return hint(`Where can ${d} go in this ${word(0)}?`, unit(0).cells, "Only here, so nothing else fits in these.", step.because)
    case "xwing":
    case "swordfish": {
      const cross = unit(0).kind === "row" ? "columns" : "rows"
      return hint(`Look at ${d} in these ${step.units.length === 2 ? "two" : "three"} ${word(0) === "row" ? "rows" : "columns"}.`, step.units.flatMap((u) => (shape.units[u] as Shape["units"][number]).cells), `They line up, so no other ${d} in those ${cross}.`, step.because)
    }
    case "xywing":
      return hint("Follow these three squares.", step.because, `Either way one end is ${d}, so not there.`, step.because)
  }
}

/** Squares a pencilled hint should show the numbers of. */
export const notesToShow = (shape: Shape, val: readonly number[], removed: readonly number[], hint: Hint): Map<number, number> => {
  const out = new Map<number, number>()
  if (!hint.step || hint.step.put) return out
  const cand = candidates(shape, val, removed)
  for (const c of [...hint.why.cells, ...hint.why.targets]) if (bitCount(cand[c] as number) > 0) out.set(c, cand[c] as number)
  return out
}
