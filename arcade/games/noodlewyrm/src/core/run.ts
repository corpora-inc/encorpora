// One run: the wyrm, its dumplings and the tide, a step at a time. Pure: no
// screen, no sound, no clock. The same seed and the same turns at the same
// steps make the same run.

import { stream, type Rng } from "../../../../parts/rng/index.ts"
import { CELLS, type Garden, SIZE } from "./gardens.ts"
import { cellsOf, drawnOf, type Gift, isKnot, KNOTS } from "./knots.ts"

/** 0 up, 1 right, 2 down, 3 left. */
export type Dir = 0 | 1 | 2 | 3
export const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir
/** Turns that wait their turn. */
export const QUEUE = 3
export const LEAST = 3
/** What a bump costs, and the steps the wyrm sees stars. */
export const BUMP_COST = 3
export const DIZZY = 2
/** A guest whose shape is not begun waits this many steps, then lets another wish. */
const PATIENCE = 60
/** Every so many dumplings one is gold: it feeds for two. */
const GOLD = 4
/** The share of a wish that was drawn before it is said to have been near. */
const NEARLY = 0.75
/** The whole of a run, by its own steps. */
const TIDE = 96
export const LANTERNS = 8
export const PACES = 8

/** `left`: by a guest, beside the one there always is. */
export type Bite = { cell: number; readonly kind: "plain" | "hop" | "bun" | "gold"; readonly born: number; readonly left?: boolean }
export type Event =
  | { readonly kind: "eat"; readonly cell: number; readonly what: Bite["kind"] }
  | { readonly kind: "bump"; readonly cell: number; readonly lost: readonly number[] }
  | { readonly kind: "turn" }
  | { readonly kind: "whirl"; readonly cell: number }
  /** `gifts`: the cells where the guest left something to eat. */
  | { readonly kind: "wish"; readonly knot: number; readonly gifts: readonly number[]; /** Not all of the shape, and the guest was glad of it. */ readonly part?: number }
  /** Most of a wish was drawn, and then it went another way. */
  | { readonly kind: "nearly"; readonly knot: number; readonly cell: number }
  | { readonly kind: "lantern"; readonly n: number }
  | { readonly kind: "over" }

export type RunSpec = {
  readonly garden: Garden
  readonly seed: number
  /** 0 slow to PACES. */
  readonly pace: number
  /** Peppers: one bump ends it. */
  readonly hot?: boolean
  /** Shapes in the order they may be wished for; none: nobody wishes yet. */
  readonly wishes?: readonly number[]
  /** How much of each shape is enough, of 1: less for a new guest whose path the child has gone along in vain. All of it if left out. */
  readonly enough?: readonly number[]
  /** Guests come in twos. */
  readonly pairs?: boolean
}

export class Run {
  readonly garden: Garden
  readonly hot: boolean
  readonly spec: RunSpec
  /** The head first. */
  body: number[] = []
  /** Which way each cell of the body was entered. */
  moves: Dir[] = []
  dir: Dir = 1
  queue: Dir[] = []
  bites: Bite[] = []
  friend: { body: number[]; dir: Dir } | null = null
  steps = 0
  /** 0 to 1: at 1 the tide lifts the wyrm out. */
  tide = 0
  dizzy = 0
  /** Just after a bump it may go over itself, until it is clear. */
  slips = false
  eaten = 0
  bumps = 0
  longest = LEAST
  /** The shape wished for, and those that came true. */
  wish: number | null = null
  readonly met: number[] = []
  /** Those of them that were not all of the shape. */
  parts = 0
  /** Said by whoever shows the path: the child is drawing along it. Without that nothing but a whole shape counts. */
  drawing = false
  over: "tide" | "bump" | null = null
  /** Turns made by the child: nobody wishes until there have been three. */
  turns = 0
  /** The second of two guests is up, or on the way. */
  second = false
  /** What a guest did for the wyrm, in steps still to come: it may go over itself; dumplings come to it; the soup stands still. */
  ride = 0
  call = 0
  slow = 0
  /** How much of the wish has been drawn, of 1. */
  private most = 0
  private nearlyAt = 0
  /** Lanterns that have been told of. */
  private lit = 0
  /** The cell the tail has just left. */
  left: number
  private grow = 0
  private readonly food: Rng
  private readonly mood: Rng
  private readonly want: Rng
  private readonly wishes: number[]
  private wishAt = 6
  private wished = 0

  constructor(spec: RunSpec) {
    this.spec = spec
    this.garden = spec.garden
    this.hot = spec.hot ?? false
    this.food = stream(spec.seed, "food")
    this.mood = stream(spec.seed, "mood")
    this.want = stream(spec.seed, "want")
    this.wishes = [...(spec.wishes ?? [])]
    // The row that no garden has a stone in.
    const row = (this.garden.row ?? 9) * SIZE
    this.body = [row + 3, row + 2, row + 1]
    this.moves = [1, 1, 1]
    this.left = row
    if (this.garden.friend) this.friend = { body: [5, 4, 3, 2, 1].map((x) => (this.garden.clay ? 4 : 2) * SIZE + x), dir: 1 }
    // The first one is straight ahead: it is eaten by doing nothing at all.
    this.bites.push({ cell: row + 6, kind: "plain", born: 0 })
    if (this.garden.hops) this.put("hop")
  }

  get head(): number {
    return this.body[0] as number
  }
  get length(): number {
    return this.body.length
  }
  /** How long this step takes, in seconds: slow at first, quicker slowly. */
  get stepSeconds(): number {
    const first = 0.43 - 0.026 * Math.max(0, Math.min(PACES, this.spec.pace))
    return first * Math.max(0.62, 1 - 0.011 * this.eaten)
  }
  /** Where the wyrm will be going when every turn that waits is made. */
  get heading(): Dir {
    return this.queue.at(-1) ?? this.dir
  }
  get lanterns(): number {
    return Math.min(LANTERNS, Math.floor(this.tide * LANTERNS + 1e-9))
  }

  /** One press. "kept": it will be made, in its turn. Everything else changes nothing. */
  turn(d: Dir): "kept" | "same" | "neck" | "full" {
    if (d === this.heading) return "same"
    // After a bump it faces a new way and has not gone there yet: its neck is still behind where it came from.
    if (d === opposite(this.queue.at(-1) ?? (this.moves[0] as Dir))) return "neck"
    if (this.queue.length >= QUEUE) return "full"
    this.queue.push(d)
    this.turns += 1
    return "kept"
  }

  /** The cell that way; `null`: a wall. */
  beside(cell: number, d: Dir): number | null {
    let x = (cell % SIZE) + ([0, 1, 0, -1][d] as number)
    let y = Math.floor(cell / SIZE) + ([-1, 0, 1, 0][d] as number)
    if (!this.garden.wraps && (x < 0 || y < 0 || x >= SIZE || y >= SIZE)) return null
    x = (x + SIZE) % SIZE
    y = (y + SIZE) % SIZE
    return y * SIZE + x
  }
  /** Where a step that way ends: through a whirl, if there is one. */
  lands(cell: number, d: Dir): number | null {
    const to = this.beside(cell, d)
    const w = this.garden.whirls
    if (to === null || !w) return to
    return to === w[0] ? w[1] : to === w[1] ? w[0] : to
  }
  isStone(cell: number): boolean {
    return this.garden.stones.includes(cell) || (this.garden.clay?.includes(cell) ?? false)
  }
  /** Whether a step that way is a bump. The tail's last cell is leaving, so it is free. */
  blocked(d: Dir): boolean {
    const to = this.lands(this.head, d)
    if (to === null || this.isStone(to)) return true
    if (this.slips || this.ride > 0) return false
    const i = this.body.indexOf(to)
    return i >= 0 && !(i === this.body.length - 1 && this.grow === 0)
  }

  /** The time is up, and the next step is the last: nothing is waited for. */
  get ending(): boolean {
    return this.tide >= 1 - 1e-9
  }
  /** Time that is the run's though no step was taken: a long wait at a path. */
  spend(seconds: number): void {
    this.tide = Math.min(1, this.tide + seconds / TIDE)
  }
  step(): Event[] {
    const events: Event[] = []
    if (this.over) return events
    if (this.slow > 0) this.slow -= 1
    else this.tide = Math.min(1, this.tide + this.stepSeconds / TIDE)
    this.steps += 1
    if (this.dizzy > 0) this.dizzy -= 1
    else this.go(events)
    if (!this.over) {
      this.stir()
      if (this.lanterns > this.lit) events.push({ kind: "lantern", n: this.lanterns })
      this.lit = this.lanterns
      if (this.tide >= 1 - 1e-9) {
        this.over = "tide"
        events.push({ kind: "over" })
      }
    }
    return events
  }

  private go(events: Event[]): void {
    const next = this.queue.shift()
    if (next !== undefined) {
      this.dir = next
      events.push({ kind: "turn" })
    }
    if (this.blocked(this.dir)) {
      this.bump(events)
      return
    }
    const through = this.beside(this.head, this.dir) as number
    const to = this.lands(this.head, this.dir) as number
    if (through !== to) events.push({ kind: "whirl", cell: through })
    this.body.unshift(to)
    this.moves.unshift(this.dir)
    if (this.grow > 0) this.grow -= 1
    else {
      this.left = this.body.pop() as number
      this.moves.pop()
    }
    // A ride ends on clear soup, however long that takes.
    if (this.ride > 0 && --this.ride === 0) this.slips = true
    if (this.slips && new Set(this.body).size === this.body.length) this.slips = false
    const i = this.bites.findIndex((b) => b.cell === to)
    if (i >= 0) {
      const [bite] = this.bites.splice(i, 1) as [Bite]
      this.eaten += 1
      this.grow += bite.kind === "hop" || bite.kind === "gold" ? 2 : 1
      events.push({ kind: "eat", cell: to, what: bite.kind })
    }
    this.longest = Math.max(this.longest, this.body.length)
    const share = this.wish === null ? 0 : drawnOf(this.wish, this.moves).cells / cellsOf(KNOTS[this.wish] as (typeof KNOTS)[number])
    const whole = this.wish !== null && isKnot(this.wish, this.moves)
    // It went another way, and what was drawn is enough: never while it is still drawing.
    const enough = this.wish === null ? 1 : (this.spec.enough?.[this.wish] ?? 1)
    const part = !whole && enough < 1 && this.drawing && this.most >= enough && share < this.most * 0.75
    if (this.wish !== null && !this.slips && (whole || part)) {
      const knot = this.wish
      const drawn = this.most
      if (part) this.parts += 1
      this.met.push(knot)
      this.grow += 2
      this.wish = null
      this.most = 0
      const had = new Set(this.bites)
      this.give((KNOTS[knot] as (typeof KNOTS)[number]).gift)
      // Where the wyrm lies there is no room for a gift: never fewer than two.
      for (let k = this.bites.length - had.size; k < 2; k++) this.put("bun")
      if (this.second) for (let k = 0; k < 3; k++) this.put("gold", true)
      this.second = (this.spec.pairs ?? false) && !this.second
      this.wishAt = this.steps + (this.second ? 2 : 14)
      events.push({ kind: "wish", knot, gifts: this.bites.filter((b) => !had.has(b)).map((b) => b.cell), ...(part ? { part: drawn } : {}) })
    } else if (this.wish !== null) {
      if (this.most >= NEARLY && share < 0.6 && this.steps >= this.nearlyAt) {
        this.nearlyAt = this.steps + 12
        events.push({ kind: "nearly", knot: this.wish, cell: to })
      }
      this.most = share
    }
  }
  /** What each guest does in the soup, once its wish has come true. */
  private give(gift: Gift): void {
    const [x, y] = [this.head % SIZE, Math.floor(this.head / SIZE)]
    const across = (y + 5) % SIZE
    const down = (x + 5) % SIZE
    const some = (n: number, kind: "gold" | "bun") => {
      for (let i = 0; i < n; i++) this.put(kind, true)
    }
    const golds = () => some(2, "gold")
    const ways: Readonly<Record<Gift, () => void>> = {
      // A row of buns, dropped on the way over.
      fly: () => this.lay([1, 4, 7, 10].map((i) => across * SIZE + i)),
      call: () => {
        this.call = 24
        golds()
      },
      shake: () => some(3, "gold"),
      ride: () => {
        this.ride = 24
        golds()
      },
      dust: () => this.lay([1, 4, 7, 10].map((i) => i * SIZE + down)),
      corners: () => this.lay([0, 1, 2, 3].map((i) => (i < 2 ? 1 : SIZE - 2) * SIZE + (i % 2 ? 1 : SIZE - 2))),
      round: () => this.lay([[0, -3], [3, 0], [0, 3], [-3, 0]].map(([dx, dy]) => ((y + (dy as number) + SIZE) % SIZE) * SIZE + ((x + (dx as number) + SIZE) % SIZE))),
      swoop: () => this.lay([2, 4, 6, 8].map((i) => i * SIZE + (SIZE - 1 - i))),
      slow: () => {
        this.slow = 24
        golds()
      },
      dig: () => some(4, "bun"),
    }
    ways[gift]()
  }
  private lay(cells: readonly number[]): void {
    for (const cell of cells) if (this.isFree(cell)) this.bites.push({ cell, kind: "bun", born: this.steps })
  }

  private bump(events: Event[]): void {
    this.bumps += 1
    const ahead = this.beside(this.head, this.dir) ?? this.head
    this.queue = []
    if (this.hot) {
      this.over = "bump"
      events.push({ kind: "bump", cell: ahead, lost: [] }, { kind: "over" })
      return
    }
    const lost = this.body.splice(Math.max(LEAST, this.body.length - BUMP_COST))
    this.moves.length = this.body.length
    this.grow = 0
    this.dizzy = DIZZY
    // Too short now for what is wished for: the guest goes, and comes again when it can be drawn.
    this.most = 0
    if (this.wish !== null && !this.fits(this.wish)) {
      this.wish = null
      this.wishAt = this.steps + DIZZY + 2
    }
    // It looks for a way on by itself: straight, then the side with more room.
    const way = this.moves[0] as Dir
    const ways = [way, ((way + 1) % 4) as Dir, ((way + 3) % 4) as Dir]
    let open = ways.filter((d) => !this.blocked(d))
    // Then its own body is no wall for a step: a second bump straight after a first would teach nothing.
    this.slips = true
    if (open.length === 0) open = ways.filter((d) => !this.blocked(d))
    this.dir = open.reduce((a, b) => (this.room(b) > this.room(a) ? b : a), open[0] ?? way)
    events.push({ kind: "bump", cell: ahead, lost })
  }
  /** Free cells straight that way, to three. */
  private room(d: Dir): number {
    let cell: number | null = this.head
    for (let n = 0; n < 3; n++) {
      cell = this.lands(cell, d)
      if (cell === null || this.isStone(cell) || this.body.includes(cell)) return n
    }
    return 3
  }

  // ─── What else lives here ────────────────────────────────────────────────

  private isFree(cell: number): boolean {
    return !this.isStone(cell) && !this.body.includes(cell) && !this.garden.whirls?.includes(cell) && !this.bites.some((b) => b.cell === cell)
  }
  /** A new one, on a free cell that can be reached and left, not under the wyrm's nose. */
  private put(kind: Bite["kind"], left = false): void {
    const nose = new Set<number>()
    let c: number | null = this.head
    for (let k = 0; k < 2 && c !== null; k++) {
      c = this.lands(c, this.dir)
      if (c !== null) nose.add(c)
    }
    const free: number[] = []
    for (let cell = 0; cell < CELLS; cell++) if (this.isFree(cell) && !nose.has(cell)) free.push(cell)
    const easy = free.filter((cell) => ([0, 1, 2, 3] as const).filter((d) => {
      const n = this.beside(cell, d)
      return n !== null && !this.isStone(n) && !this.body.includes(n)
    }).length >= 3)
    const from = easy.length > 0 ? easy : free
    if (from.length > 0) this.bites.push({ cell: from[this.food.int(from.length)] as number, kind, born: this.steps, ...(left ? { left } : {}) })
  }
  /** Steps between two cells, round the edge where there is none. */
  far(a: number, b: number): number {
    const one = (p: number, q: number) => {
      const d = Math.abs(p - q)
      return this.garden.wraps ? Math.min(d, SIZE - d) : d
    }
    return one(a % SIZE, b % SIZE) + one(Math.floor(a / SIZE), Math.floor(b / SIZE))
  }

  private stir(): void {
    const { garden } = this
    if (!this.bites.some((b) => b.kind === "plain" || (b.kind === "gold" && !b.left))) this.put(this.eaten % GOLD === GOLD - 1 ? "gold" : "plain")
    if (garden.hops) {
      const hopper = this.bites.find((b) => b.kind === "hop")
      // Near the wyrm it holds its breath and stays: it can always be caught.
      if (!hopper) {
        if (this.steps % 9 === 0) this.put("hop")
      } else if (this.steps % 4 === 0 && this.far(hopper.cell, this.head) > 2) this.shift(hopper, this.mood.int(4) as Dir)
    }
    if (garden.drifts && this.steps % 3 === 0) for (const b of this.bites) if (this.far(b.cell, this.head) > 2) this.shift(b, 1)
    if (this.call > 0) {
      this.call -= 1
      if (this.call < 23 && this.steps % 2 === 0) for (const b of this.bites) this.come(b)
    }
    if (this.friend) this.wander(this.friend)
    if (this.wish !== null && drawnOf(this.wish, this.moves).cells === 0 && this.steps - this.wished > (this.freshFits && this.wish !== this.wishes[0] ? PATIENCE / 3 : PATIENCE) && this.wishes.length > 1) this.ask(this.wish)
    else if (this.wish === null && this.steps >= this.wishAt && this.turns >= 3) this.ask(this.met.at(-1))
  }
  private shift(b: Bite, d: Dir): void {
    const to = this.beside(b.cell, d)
    if (to !== null && this.isFree(to)) b.cell = to
  }
  /** One cell nearer to the head, until it is beside it. */
  private come(b: Bite): void {
    if (this.far(b.cell, this.head) <= 2) return
    const ways = ([0, 1, 2, 3] as const).filter((d) => {
      const to = this.beside(b.cell, d)
      return to !== null && this.isFree(to) && this.far(to, this.head) < this.far(b.cell, this.head)
    })
    if (ways.length > 0) this.shift(b, ways[this.mood.int(ways.length)] as Dir)
  }
  private wander(f: { body: number[]; dir: Dir }): void {
    const ok = (d: Dir) => {
      const to = this.beside(f.body[0] as number, d)
      return to !== null && !this.isStone(to) && !f.body.includes(to)
    }
    const ways = [f.dir, ((f.dir + 1) % 4) as Dir, ((f.dir + 3) % 4) as Dir].filter(ok)
    // Shut in by its own tail: it waits a step, and the tail is drawn in.
    if (ways.length === 0) return
    if (!ways.includes(f.dir) || this.mood.next() < 0.2) f.dir = ways[this.mood.int(ways.length)] as Dir
    f.body.unshift(this.beside(f.body[0] as number, f.dir) as number)
    const tail = f.body.pop() as number
    // A bun for the child, where its tail was.
    if (this.steps % 11 === 0 && this.isFree(tail) && this.bites.filter((b) => b.kind === "bun").length < 2) this.bites.push({ cell: tail, kind: "bun", born: this.steps })
  }
  /** Whether the wyrm is long enough to draw it now, all of it. */
  private fits(k: number): boolean {
    return cellsOf(KNOTS[k] as (typeof KNOTS)[number]) <= this.body.length
  }
  /** The first on the list, not yet drawn in this run, could be now. */
  private get freshFits(): boolean {
    const [first] = this.wishes
    return first !== undefined && !this.met.includes(first) && this.fits(first)
  }
  /** The next wish: always one that can be drawn at this length, and not `last` again. The first on the list comes before any other until it is drawn. */
  private ask(last: number | undefined): void {
    const can = this.wishes.filter((k) => this.fits(k) && (k !== last || this.wishes.length === 1))
    if (can.length === 0) return
    this.wished = this.steps
    this.most = 0
    this.wish = this.freshFits && this.wishes[0] !== last ? (this.wishes[0] as number) : (can[this.want.int(can.length)] as number)
  }
}
