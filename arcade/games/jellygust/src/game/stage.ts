// The board as it is seen: where every jelly is on its way to where the rules
// have already put it. The rules decide a swap and all that follows at once;
// this plays it, a link at a time, each on the music's next step.

import { ease, Particles, type PopStyle, Pops, Spring, Squash } from "../../../../parts/fx/index.ts"
import { cellRect, centerOf, type Grid, gridMarks } from "../../../../parts/grid/index.ts"
import { ALONG, BELL, type Board, CLOCK, CELLS, COLS, colAt, KITE, type Piece, type Played, rowAt, ROWS, SLEEPER, type Step, type Swap, UPDOWN, WHIRL, type Wind } from "../core/board.ts"
import type { Level } from "../core/levels.ts"
import type { KiteId } from "../wardrobe.ts"
import { drawBell, drawClock, drawHedge, drawJelly, drawKite, drawMist, drawSleeper, INK, JELLIES, SKIES } from "./art.ts"

type G = CanvasRenderingContext2D
type Way = "fall" | "swap" | "hop" | "leap"
type Actor = {
  piece: Piece
  x: number
  y: number
  from: readonly [number, number]
  to: readonly [number, number]
  t: number
  dur: number
  way: Way
  /** Past this cell it is not in the garden yet, and grows as it comes in. */
  door: readonly [number, number] | null
  readonly squash: Squash
  /** On its way out: 0 to 1, and how. */
  leaving: number | null
  how: "pop" | "land" | "wake" | "ring" | "blow"
  /** Seconds it is still glad. */
  glad: number
  /** Seconds it still shakes its head. */
  no: number
}
export type StageEvents = {
  readonly link: (step: Step) => void
  readonly landed: (many: number) => void
  readonly mixed: () => void
  readonly done: () => void
  /** The first moment on the music's grid at or after so many seconds from now. */
  readonly inTime: (after: number) => number
}
export const TIMING = { swap: 0.16, pop: 0.15, rest: 0.03, mix: 0.7, back: 0.15 } as const
const fallFor = (cells: number) => 0.1 + 0.062 * cells

/** Half as tall as this, in cells. */
const MARK = 0.11
/**
 * The arrows at the garden's edge that say where the wind will come from. They
 * stand where four cells meet, in the corner between the jellies and never on a
 * face; and inside the frame, on the smallest phone too.
 */
export function edgeMarks(grid: Grid, { takes, parts }: Pick<Level, "takes" | "parts">, wind: Wind, now: boolean, slip: number): { readonly x: number; readonly y: number; readonly turn: number }[] {
  const { box, cw, ch } = grid
  const deep = now ? [0, 1] : [0]
  const lines = now ? [1, 3, 5] : [3]
  const into = (n: number) => cw * (0.08 + n * 0.13 + slip * 0.05)
  const down = takes === "row" ? [] : lines.flatMap((k) => deep.map((n) => ({ x: box.x + k * cw, y: box.y + into(n), turn: Math.PI / 2 })))
  const sides = parts ? ([-1, 1] as const) : ([wind > 0 ? 1 : -1] as const)
  // To both sides: at each edge, on its way out.
  const across = takes === "column" ? [] : lines.flatMap((k) => deep.flatMap((n) => sides.map((way) => {
    const right = parts ? way > 0 : way < 0
    const off = parts ? cw * 0.34 - into(n) : into(n)
    return { x: right ? box.x + box.w - off : box.x + off, y: box.y + k * ch, turn: way > 0 ? 0 : Math.PI }
  })))
  return [...down, ...across]
}

export class Stage {
  board: Board | null = null
  kite: KiteId = "diamond"
  calm = false
  time = 0
  /** Under the finger: a cell, and how far it has been pulled, in cells. */
  held: { readonly cell: number; readonly dx: number; readonly dy: number } | null = null
  chosen: number | null = null
  cursor: number | null = null
  /** Where everyone looks. */
  gaze: readonly [number, number] | null = null
  hint: Swap | null = null
  /** A hand that shows the swap, not only two that lean to one another. */
  hand = false
  /** The kinds of power this child has not used on purpose yet: whoever has one swells and sinks. */
  novel: ReadonlySet<number> = new Set()
  /** Where lifted mist flies to: its number over the board. */
  goal: readonly [number, number] = [90, 40]
  /** Seconds the mist that is left still breathes, so that it is seen: the first time, longest. */
  show = 0
  private flights: { x: number; y: number; t: number }[] = []
  readonly bits: Particles<"blob" | "wool" | "seed">
  readonly pops = new Pops()
  private actors = new Map<number, Actor>()
  private mist: { layers: number; show: number }[] = []
  private beams: { cell: number; power: number; t: number }[] = []
  private line: { at: number; run: () => void }[] = []
  private clock = 0
  private hintT = 0
  private ways = 0
  private pace = 1
  private streak: { wind: Wind; t: number } | null = null
  private readonly lean = new Spring(0, 60, 0.5)
  private readonly on: StageEvents
  constructor(on: StageEvents) {
    this.on = on
    const blob = (g: G, b: { r: number; color: string }) => {
      g.beginPath()
      g.arc(0, 0, b.r, 0, Math.PI * 2)
      g.fillStyle = b.color
      g.fill()
    }
    this.bits = new Particles(
      {
        blob: { colors: ["#ffffff"], gravity: 620, drag: { x: 1.2, y: 0 }, draw: blob },
        wool: { colors: ["#ffffff", "#dfe6fb"], gravity: -40, drag: { x: 2, y: 2 }, draw: blob },
        seed: {
          colors: ["#ffffff"],
          gravity: 6,
          drag: { x: 0, y: 1 },
          draw: (g, b) => {
            g.rotate(Math.sin(b.age * 3 + b.turn) * 0.4)
            g.strokeStyle = b.color
            g.lineWidth = b.r * 0.25
            g.beginPath()
            g.moveTo(0, b.r * 1.4)
            g.lineTo(0, 0)
            for (const a of [-1, -0.35, 0.35, 1]) {
              g.moveTo(0, 0)
              g.lineTo(Math.sin(a) * b.r, -Math.cos(a) * b.r)
            }
            g.stroke()
          },
        },
      },
      220,
    )
  }

  get busy(): boolean {
    return this.line.length > 0
  }
  private later(after: number, run: () => void): void {
    this.line.push({ at: this.clock + after, run })
  }
  private actor(piece: Piece, x: number, y: number): Actor {
    const a: Actor = { piece, x, y, from: [x, y], to: [x, y], t: 1, dur: 1, way: "fall", door: null, squash: new Squash(380, 0.32), leaving: null, how: "pop", glad: 0, no: 0 }
    this.actors.set(piece.id, a)
    return a
  }
  private send(a: Actor, cell: number, dur: number, way: Way, wait = 0): void {
    a.from = [a.x, a.y]
    a.to = [colAt(cell), rowAt(cell)]
    a.dur = dur
    a.way = way
    a.t = -wait / dur
  }

  /** A board comes on: everyone drops in, a column at a time. `at once`: it was here before. */
  set(board: Board): void {
    this.board = board
    this.line = []
    this.actors.clear()
    this.beams = []
    this.flights = []
    this.show = 0
    this.streak = null
    this.pops.clear()
    this.bits.clear()
    this.held = this.chosen = this.hint = null
    this.mist = board.mist.map((layers) => ({ layers, show: layers > 0 ? 1 : 0 }))
    board.at.forEach((p, c) => {
      if (!p) return
      const a = this.actor(p, colAt(c), rowAt(c))
      if (this.calm || p.kind >= SLEEPER) return
      const over = board.up ? 1 : -1
      a.y += (ROWS + 1) * over
      a.door = [colAt(c), over < 0 ? -0.5 : ROWS - 0.5]
      this.send(a, c, 0.42, "fall", colAt(c) * 0.035 + (ROWS - rowAt(c)) * 0.02)
    })
    this.lean.jump(0)
  }
  clear(): void {
    this.board = null
    this.line = []
    this.actors.clear()
  }

  /** Whether what is seen in a cell has come to rest there for good: a swap may be asked for before the rest is done. */
  settled(cell: number): boolean {
    const p = this.board?.at[cell]
    const a = p && this.actors.get(p.id)
    return a !== null && a !== undefined && a.t >= 1 && a.leaving === null && a.x === colAt(cell) && a.y === rowAt(cell)
  }
  /** Touched: it answers on this frame. */
  touch(cell: number, how = 0.2): void {
    const p = this.board?.at[cell]
    const a = p && this.actors.get(p.id)
    if (a) a.squash.hit(how)
  }
  private seen(cell: number): Actor | null {
    const p = this.board?.at[cell]
    return (p && this.actors.get(p.id)) || null
  }

  /** What a chain is called, one line at a time, along the top of the garden. */
  say(text: string, grid: Grid, style: PopStyle): void {
    const { outer, cw } = grid
    // As large as leaves room at both sides.
    const size = Math.min(cw * 0.62, (outer.w * 0.84) / (text.length * 0.58))
    this.pops.add(text, outer.x + outer.w / 2, outer.y + cw * 0.95, size, style, { big: true, key: "words" })
  }
  /** Its number, where the link was, and never so high that it climbs into the words. */
  count(chain: number, cell: number, grid: Grid, style: PopStyle): void {
    const { x, y } = centerOf(grid, cell)
    const size = grid.cw * Math.min(1, 0.5 + chain * 0.07)
    this.pops.add(`×${chain}`, x, chain < 3 ? y : Math.max(y, grid.outer.y + grid.cw * 1.45 + size * 2.2), size, style, { key: "chain" })
  }

  /** Nothing comes of it: they try the other place, and slide home. */
  refuse(a: number, b: number): void {
    this.hint = null
    const [x, y] = [this.seen(a), this.seen(b)]
    if (x) this.send(x, b, TIMING.back, "swap")
    if (y) this.send(y, a, TIMING.back, "swap")
    this.later(TIMING.back + 0.02, () => {
      if (x) this.send(x, a, TIMING.back + 0.04, "swap")
      if (y) this.send(y, b, TIMING.back + 0.04, "swap")
    })
    this.later(TIMING.back * 2 + 0.08, () => this.on.done())
  }

  /** Play what the rules said came of a swap. */
  play(a: number, b: number, { steps, wind, up, shuffled, crept, tuned, drifted }: Played): void {
    this.hint = null
    const find = (cell: number) => [...this.actors.values()].find((x) => x.leaving === null && x.to[0] === colAt(cell) && x.to[1] === rowAt(cell))
    const [x, y] = [find(a), find(b)]
    if (x) this.send(x, b, TIMING.swap, "swap")
    if (y) this.send(y, a, TIMING.swap, "swap")
    if (wind !== 0) this.streak = { wind, t: 0 }
    const run = (i: number) => {
      const step = steps[i]
      if (!step) {
        // Dusk comes over one more cell.
        if (crept !== null) this.mist[crept] = { layers: 1, show: 1 }
        // The mist has gone along with the gust, and the bells ask for others.
        if (drifted) this.mist = drifted.map((layers) => ({ layers, show: layers > 0 ? 1 : 0 }))
        for (const { id, power } of tuned) {
          const bell = this.actors.get(id)
          if (!bell) continue
          bell.piece = { ...bell.piece, power }
          bell.squash.hit(0.3)
        }
        if (shuffled) this.mix(shuffled)
        else this.on.done()
        return
      }
      // The gust takes whole rows.
      const takes = this.board?.level.takes ?? "row"
      const hit = [...step.cleared, ...step.made].map((c) => c.cell)
      if (i === 0 && wind !== 0 && takes !== "column") for (const row of new Set(hit.map(rowAt))) this.beams.push({ cell: row * COLS + 2, power: ALONG, t: 0 })
      if (i === 0 && wind !== 0 && takes !== "row") for (const col of new Set(hit.map(colAt))) this.beams.push({ cell: col + 2 * COLS, power: UPDOWN, t: 0 })
      // A long chain gathers speed: from the fourth link on they fall quicker.
      this.pace = i < 3 ? 1 : 0.55
      const fall = this.link(step, takes === "column" ? 0 : wind, up)
      this.on.link(step)
      this.later(Math.max(i < 3 ? 0.2 : 0.16, this.on.inTime(TIMING.pop * this.pace + fall + TIMING.rest)), () => run(i + 1))
    }
    this.later(TIMING.swap, () => run(0))
  }
  private link(step: Step, wind: Wind, up: boolean): number {
    for (const { piece } of step.cleared) this.leave(piece.id, "pop")
    for (const { piece } of step.landed) this.leave(piece.id, "land")
    for (const { id, kind } of step.gone) this.leave(id, kind === BELL ? "ring" : "blow")
    for (const s of step.stirred) {
      const a = this.actors.get(s.id)
      if (!a) continue
      a.squash.hit(0.35)
      if (s.left === 0) this.leave(s.id, "wake")
      else a.piece = { ...a.piece, power: s.left }
    }
    for (const m of step.made) {
      const a = this.actors.get(m.piece.id)
      if (!a) continue
      a.piece = m.piece
      a.squash.hit(0.5)
      a.glad = 0.8
    }
    for (const m of step.mist) {
      const cell = this.mist[m.cell]
      if (cell && m.left > 0) cell.layers = m.left
      else if (cell) cell.show = 0.999
    }
    for (const f of step.fired) this.beams.push({ ...f, t: 0 })
    let longest = 0
    const { pace } = this
    this.later(TIMING.pop * pace, () => {
      for (const s of step.slides) {
        const a = this.actors.get(s.id)
        if (!a) continue
        this.send(a, s.to, this.pace * fallFor(Math.abs(colAt(s.to) - colAt(s.from)) + Math.abs(rowAt(s.to) - rowAt(s.from))), "fall")
      }
      for (const f of step.fresh) {
        const [dx, dy] = wind !== 0 && this.board?.level.parts ? [colAt(f.from) < COLS / 2 ? f.back : -f.back, 0] : wind === 0 ? [0, up ? f.back : -f.back] : [-wind * f.back, 0]
        const a = this.actor(f.piece, colAt(f.from) + dx, rowAt(f.from) + dy)
        a.door = [colAt(f.from), rowAt(f.from)]
        this.send(a, f.to, this.pace * fallFor(Math.abs(colAt(f.to) - a.x) + Math.abs(rowAt(f.to) - a.y)), "fall")
      }
    })
    for (const s of step.slides) longest = Math.max(longest, this.pace * fallFor(Math.abs(colAt(s.to) - colAt(s.from)) + Math.abs(rowAt(s.to) - rowAt(s.from))))
    for (const f of step.fresh) longest = Math.max(longest, this.pace * fallFor(f.back + Math.abs(colAt(f.to) - colAt(f.from)) + Math.abs(rowAt(f.to) - rowAt(f.from))))
    return longest
  }
  private leave(id: number, how: Actor["how"]): void {
    const a = this.actors.get(id)
    if (!a || a.leaving !== null) return
    a.leaving = 0
    a.how = how
  }
  /** Asked for what cannot be done now: they shake their heads. */
  no(...cells: readonly number[]): void {
    for (const c of cells) {
      const a = this.seen(c)
      if (a) a.no = 0.36
    }
  }
  /** Nobody could move: all change places, in a ring, or each with a high jump, by turns. */
  private mix(now: readonly (Piece | null)[]): void {
    this.on.mixed()
    now.forEach((p, c) => {
      if (!p) return
      const a = this.actors.get(p.id) ?? this.actor(p, colAt(c), -1)
      this.send(a, c, TIMING.mix, this.ways % 2 === 0 ? "hop" : "leap", (c % 7) * 0.02)
    })
    this.ways += 1
    for (const [id] of this.actors) if (!now.some((p) => p?.id === id)) this.leave(id, "pop")
    this.later(TIMING.mix + 0.2, () => this.on.done())
  }
  /** Finished: everyone hops: a wave from the middle, along the garden, or up it, by turns. */
  cheer(): void {
    for (const a of this.actors.values()) {
      if (a.piece.kind >= KITE) continue
      const d = [Math.hypot(a.x - 2.5, a.y - 2.5), a.x * 0.9, (ROWS - 1 - a.y) * 0.9][this.ways % 3] as number
      a.glad = 4
      this.line.push({ at: this.clock + d * 0.07, run: () => a.squash.hit(0.55) })
    }
    this.ways += 1
  }

  // ─── Time ──────────────────────────────────────────────────────────────────

  update(dt: number, grid: Grid): void {
    this.time += dt
    this.clock += dt
    // What is due, in order; each may ask for more.
    for (;;) {
      const due = this.line.reduce<{ at: number; run: () => void } | null>((best, x) => (x.at <= this.clock && (!best || x.at < best.at) ? x : best), null)
      if (!due) break
      this.line.splice(this.line.indexOf(due), 1)
      due.run()
    }
    let landed = 0
    for (const [id, a] of this.actors) {
      if (a.leaving !== null) {
        a.leaving += dt / (a.how === "pop" ? 0.2 : a.how === "land" ? 0.5 : 0.8)
        if (a.leaving >= 1) this.actors.delete(id)
      }
      a.glad = Math.max(0, a.glad - dt)
      a.no = Math.max(0, a.no - dt)
      if (a.t < 1) {
        a.t = Math.min(1, a.t + dt / a.dur)
        const k = Math.max(0, a.t)
        const e = a.way === "fall" ? ease.in(k) : ease.inOut(k)
        a.x = a.t >= 1 ? a.to[0] : a.from[0] + (a.to[0] - a.from[0]) * e
        a.y = a.t >= 1 ? a.to[1] : a.from[1] + (a.to[1] - a.from[1]) * e
        if (a.way === "hop" && !this.calm && a.t < 1) {
          const out = Math.sin(k * Math.PI)
          a.x += (2.5 - a.y) * 0.3 * out
          a.y -= (2.5 - a.x) * 0.3 * out
        } else if (a.way === "leap" && !this.calm && a.t < 1) a.y -= Math.sin(k * Math.PI) * (0.8 + (a.piece.id % 4) * 0.35)
        if (a.t >= 1) {
          a.door = null
          if (a.way === "fall") {
            a.squash.hit(0.3)
            landed += 1
          }
        }
      }
      a.squash.update(dt, this.calm)
    }
    if (landed > 0) this.on.landed(landed)
    for (const m of this.mist) if (m.show > 0 && m.show < 1) m.show = Math.max(0, m.show - dt / 0.5)
    for (const b of this.beams) b.t += dt / 0.4
    this.show = Math.max(0, this.show - dt)
    for (const f of this.flights) f.t += dt / 0.75
    this.flights = this.flights.filter((f) => f.t < 1)
    this.beams = this.beams.filter((b) => b.t < 1)
    if (this.streak) {
      this.streak.t += dt / 1.3
      if (this.streak.t >= 1) this.streak = null
    }
    const { board } = this
    this.lean.goal = board?.level.takes === "column" || board?.level.parts ? 0 : this.streak ? this.streak.wind * 0.3 : board && !board.over && !this.busy ? board.wind * 0.17 : 0
    this.lean.update(dt, this.calm)
    // Seeds drift past while a gust is waiting.
    if (board && !this.calm && (this.lean.goal !== 0) && Math.random() < dt * (this.streak ? 26 : 5)) {
      const way = this.lean.goal > 0 ? 1 : -1
      this.bits.add("seed", way > 0 ? grid.outer.x : grid.outer.x + grid.outer.w, grid.outer.y + Math.random() * grid.outer.h, way * grid.cw * (this.streak ? 9 : 3), -6, 2, grid.cw * 0.13)
    }
    this.hintT = this.hint ? this.hintT + dt : 0
    this.bits.calm = this.pops.calm = this.calm
    this.bits.update(dt)
    this.pops.update(dt)
  }

  burst(grid: Grid, step: Step): void {
    for (const { cell, piece } of step.cleared) {
      const { x, y } = centerOf(grid, cell)
      const color = (JELLIES[piece.kind] ?? JELLIES[0]).body
      for (let k = this.bits.many(5, 1); k > 0; k--) this.bits.add("blob", x, y, (Math.random() - 0.5) * grid.cw * 7, -Math.random() * grid.cw * 5, 0.5 + Math.random() * 0.2, grid.cw * (0.05 + Math.random() * 0.06)).color = color
    }
    for (const [i, { cell }] of step.mist.entries()) {
      const { x, y } = centerOf(grid, cell)
      this.flights.push({ x, y, t: -i * 0.12 })
      for (let k = this.bits.many(4, 1); k > 0; k--) this.bits.add("wool", x, y, (Math.random() - 0.5) * grid.cw * 3, (Math.random() - 0.5) * grid.cw * 2, 0.8, grid.cw * 0.12)
    }
  }

  // ─── The picture ───────────────────────────────────────────────────────────

  draw(g: G, grid: Grid): void {
    const { board } = this
    if (!board) return
    const s = grid.cw
    const sky = SKIES[board.level.place] as (typeof SKIES)[number]
    const t = this.calm ? 0 : this.time
    // The plot: the cells that are garden, joined, with a rim.
    for (const [color, more] of [[sky.rim, 6], ["#ffffff", 3], [sky.plot, 0]] as const) {
      g.fillStyle = color
      g.beginPath()
      for (let c = 0; c < CELLS; c++) if (board.floor[c]) {
        const r = cellRect(grid, c, -more)
        g.roundRect(r.x, r.y, r.w, r.h, s * 0.2 + more)
      }
      g.fill()
    }
    for (let c = 0; c < CELLS; c++) {
      const r = cellRect(grid, c)
      if (!board.floor[c]) {
        g.save()
        g.translate(r.x + s / 2, r.y + s / 2)
        drawHedge(g, s, sky, c)
        g.restore()
        continue
      }
      g.fillStyle = (colAt(c) + rowAt(c)) % 2 === 0 ? sky.plot2 : sky.plot
      g.beginPath()
      g.roundRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, s * 0.17)
      g.fill()
      // Grass where a kite may land, while there is one to bring down.
      if (board.level.kites.length > 0 && board.left.kites > 0 && board.lands(c)) {
        if (board.level.floats) {
          // Kites go home to the sky here: a bit of cloud along the top.
          g.fillStyle = "#ffffff"
          for (const [x, d] of [[0.16, 0.11], [0.38, 0.15], [0.62, 0.13], [0.84, 0.1]] as const) {
            g.beginPath()
            g.arc(r.x + s * x, r.y + s * 0.05 + Math.sin(t * 1.4 + x * 9 + c) * s * 0.015, s * d, 0, Math.PI * 2)
            g.fill()
          }
          continue
        }
        g.fillStyle = "#3f9a45"
        for (let i = 0; i < 5; i++) {
          const x = r.x + s * (0.12 + i * 0.19)
          g.beginPath()
          g.moveTo(x - s * 0.07, r.y + s)
          g.quadraticCurveTo(x, r.y + s * 0.86, x + Math.sin(t * 2 + i + c) * 1.5 + this.lean.value * s * 0.3, r.y + s * 0.72)
          g.quadraticCurveTo(x + s * 0.03, r.y + s * 0.88, x + s * 0.08, r.y + s)
          g.fill()
        }
      }
    }
    for (const [c, m] of this.mist.entries()) {
      if (m.show <= 0) continue
      const { x, y } = centerOf(grid, c)
      g.save()
      g.translate(x, y)
      if (m.show === 1 && (this.show > 0 || (this.hint && this.hand))) {
        const k = 1 + Math.sin(this.time * 6) * (this.calm ? 0.02 : 0.07)
        g.scale(k, k)
      }
      drawMist(g, s, m.layers, m.show, t, c, board.level.creeps)
      g.restore()
    }
    if (this.chosen !== null) gridMarks({ ink: "#ffffff", edge: INK }).chosen(g, grid, this.chosen, t)
    const order = [...this.actors.values()].sort((a, b) => Number(a.leaving !== null) - Number(b.leaving !== null))
    for (const a of order) this.drawActor(g, grid, a, t)
    this.drawBeams(g, grid)
    if (this.cursor !== null) gridMarks({ ink: "#ffffff", edge: INK }).cursor(g, grid, this.cursor)
    this.drawWind(g, grid, t)
    this.bits.draw(g)
    for (const f of this.flights) {
      const k = ease.inOut(Math.max(0, f.t))
      g.save()
      g.translate(f.x + (this.goal[0] - f.x) * k, f.y + (this.goal[1] - f.y) * k - Math.sin(k * Math.PI) * s * 0.6)
      drawMist(g, s * (0.8 - k * 0.45), 1, 1, t, 1, board.level.creeps)
      g.restore()
    }
    if (this.hint && this.hand) this.drawHand(g, grid, this.hint)
    this.pops.draw(g, grid.outer.x * 2 + grid.outer.w, grid.outer.y)
  }

  private drawActor(g: G, grid: Grid, a: Actor, t: number): void {
    const s = grid.cw
    const r = s * 0.4
    let [x, y] = [a.x, a.y]
    let size = 1
    if (a.door) {
      // How far it still is on the outer side of its door.
      const out = (now: number, door: number, from: number) => Math.max(0, (now - door) * Math.sign(from - door))
      size = Math.max(0, Math.min(1, 1.25 - Math.max(out(x, a.door[0], a.from[0]), out(y, a.door[1], a.from[1]))))
    }
    if (size <= 0) return
    const { held, hint } = this
    const cell = Math.round(a.x) + Math.round(a.y) * COLS
    if (held && held.cell === cell && a.t >= 1) {
      x += held.dx
      y += held.dy
      size *= 1.1
    }
    if (a.no > 0) x += Math.sin(a.no * 52) * 0.09 * (a.no / 0.36)
    if (a.piece.kind < KITE && this.novel.has(a.piece.power)) size *= 1 + Math.sin(this.time * 6) * (this.calm ? 0.03 : 0.1)
    if (hint && a.t >= 1 && hint.includes(cell)) {
      const other = hint[0] === cell ? hint[1] : hint[0]
      const k = Math.max(0, Math.sin(this.hintT * 4)) * (this.calm ? 0.1 : 0.2)
      x += (colAt(other) - colAt(cell)) * k
      y += (rowAt(other) - rowAt(cell)) * k
    }
    g.save()
    let spin = 0
    if (a.leaving !== null) {
      const k = a.leaving
      if (a.how === "pop") {
        size *= k < 0.35 ? 1 + k * 0.7 : (1.24 * (1 - k)) / 0.65
        g.globalAlpha = k < 0.5 ? 1 : (1 - k) * 2
      } else if (a.how === "land") {
        // Home is down on the grass, or up in the sky.
        y += ease.in(Math.min(1, k * 2)) * (this.board?.level.floats ? -0.3 : 0.3)
        size *= 1 + Math.sin(k * Math.PI) * 0.35
        spin = this.calm ? 0 : Math.sin(k * 14) * 0.2
        g.globalAlpha = Math.min(1, (1 - k) * 3)
      } else if (a.how === "ring") {
        spin = this.calm ? 0 : Math.sin(k * 22) * 0.4 * (1 - k)
        g.globalAlpha = Math.min(1, (1 - k) * 3)
      } else if (a.how === "blow") g.globalAlpha = Math.min(1, (1 - k) * 2)
      else {
        y -= ease.out(k) * 1.1
        size *= 1 + Math.sin(k * Math.PI) * 0.4
        g.globalAlpha = Math.min(1, (1 - k) * 3)
      }
    }
    g.translate(grid.box.x + (x + 0.5) * grid.cw, grid.box.y + (y + 0.5) * grid.ch)
    // They lean from the foot, all together, when the wind is about to come.
    if (a.piece.kind < SLEEPER) {
      const sway = this.lean.value * (1 + (this.calm ? 0 : Math.sin(t * 13 + a.piece.id) * 0.22))
      g.transform(1, 0, -sway, 1, 0, 0)
      g.translate(sway * r * 0.7, 0)
    }
    g.rotate(spin)
    g.scale(a.squash.x * size, a.squash.y * size)
    const { kind, power, id } = a.piece
    if (kind === KITE) drawKite(g, this.kite, r * 1.08, t + id)
    else if (kind === BELL) drawBell(g, power, r, t + id)
    else if (kind === CLOCK) drawClock(g, r, t + id, a.leaving ?? 0, this.streak?.wind ?? 1)
    else if (kind === SLEEPER) drawSleeper(g, r, power, t + id, a.leaving !== null)
    else {
      const [gx, gy] = this.gaze ?? [Math.sin(t * 0.5 + id) * 3 + x, Math.cos(t * 0.37 + id * 2) * 3 + y]
      const d = Math.max(1, Math.hypot(gx - x, gy - y))
      drawJelly(g, kind, r, power, { t: t + id * 0.7, gx: (gx - x) / d, gy: (gy - y) / d, glad: a.glad > 0 || a.leaving !== null })
    }
    g.restore()
  }

  private drawBeams(g: G, grid: Grid): void {
    const { box, cw, ch } = grid
    for (const b of this.beams) {
      const { x, y } = centerOf(grid, b.cell)
      g.save()
      g.globalAlpha = 1 - b.t
      g.strokeStyle = "#ffffff"
      g.lineCap = "round"
      if (b.power === WHIRL) {
        g.lineWidth = cw * 0.2 * (1 - b.t)
        for (const k of [0.7, 1.3]) {
          g.beginPath()
          g.arc(x, y, cw * k * (0.3 + ease.out(b.t)), b.t * 6 + k, b.t * 6 + k + 4.4)
          g.stroke()
        }
      } else {
        const long = ease.out(Math.min(1, b.t * 2))
        g.lineWidth = cw * 0.5 * (1 - b.t)
        g.beginPath()
        if (b.power === ALONG) {
          g.moveTo(x + (box.x - x) * long, y)
          g.lineTo(x + (box.x + box.w - x) * long, y)
        } else if (b.power === UPDOWN) {
          g.moveTo(x, y + (box.y - y) * long)
          g.lineTo(x, y + (box.y + box.h - y) * long)
        }
        g.stroke()
        g.lineWidth = ch * 0.04
      }
      g.restore()
    }
  }

  /** A gust: long curls across the garden. Before one: arrows at the side it will come from. */
  private drawWind(g: G, grid: Grid, t: number): void {
    const { board, streak } = this
    if (!board) return
    const { outer, cw } = grid
    const { takes } = board.level
    g.save()
    g.lineCap = g.lineJoin = "round"
    if (streak) {
      if (takes === "column") {
        // From above: the same curls, turned to come down.
        g.translate(outer.x + outer.w / 2, outer.y + outer.h / 2)
        g.rotate(streak.wind > 0 ? Math.PI / 2 : -Math.PI / 2)
        g.translate(-outer.x - outer.w / 2, -outer.y - outer.h / 2)
        if (streak.wind < 0) {
          g.translate(outer.x * 2 + outer.w, 0)
          g.scale(-1, 1)
        }
      }
      g.beginPath()
      g.rect(outer.x - cw, outer.y, outer.w + cw * 2, outer.h)
      g.clip()
      g.globalAlpha = Math.sin(streak.t * Math.PI) * 0.85
      for (let i = 0; i < 7; i++) {
        const k = streak.t * 1.7 - (i % 3) * 0.22
        const blow = board.level.parts ? (i % 2 === 0 ? 1 : -1) : streak.wind
        const along = board.level.parts ? 0.5 + (blow * k) / 2 : blow > 0 ? k : 1 - k
        const [x, y] = [outer.x + along * outer.w, outer.y + ((i + 0.5) / 7) * outer.h]
        g.strokeStyle = "#ffffff"
        g.lineWidth = cw * (0.07 + (i % 2) * 0.05)
        g.beginPath()
        g.moveTo(x - blow * cw * 1.7, y)
        g.quadraticCurveTo(x - blow * cw * 0.7, y - cw * 0.24, x, y)
        g.arc(x, y - cw * 0.18, cw * 0.18, Math.PI / 2, blow > 0 ? -2.4 : 5.5, blow > 0)
        g.stroke()
      }
    } else if (board.nextWind !== 0 && !board.over && !this.busy) {
      // From the first swap of the count they stand at the side it will come from, few and still; twice as many, that move, when it is now.
      const now = board.wind !== 0
      const slip = this.calm || !now ? 0.5 : (t * 1.6) % 1
      for (const { x, y, turn } of edgeMarks(grid, board.level, board.nextWind, now, slip)) for (const [color, w] of [[INK, 0.12], ["#ffffff", 0.065]] as const) {
        g.save()
        g.translate(x, y)
        g.rotate(turn)
        g.strokeStyle = color
        g.lineWidth = cw * w
        g.beginPath()
        g.moveTo(-cw * 0.06, -cw * MARK)
        g.lineTo(cw * 0.06, 0)
        g.lineTo(-cw * 0.06, cw * MARK)
        g.stroke()
        g.restore()
      }
    }
    g.restore()
  }

  /** A finger that drags one onto the other, lifts, and does it again. */
  private drawHand(g: G, grid: Grid, [a, b]: Swap): void {
    const [p, q] = [centerOf(grid, a), centerOf(grid, b)]
    const k = this.calm ? 0.5 : (this.hintT % 1.7) / 1.7
    const go = ease.inOut(Math.max(0, Math.min(1, (k - 0.2) / 0.45)))
    const s = grid.cw
    g.save()
    g.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : Math.min(1, k * 8)
    g.translate(p.x + (q.x - p.x) * go + s * 0.1, p.y + (q.y - p.y) * go + s * 0.12)
    g.rotate(-0.35)
    g.fillStyle = "#ffffff"
    g.strokeStyle = INK
    g.lineWidth = s * 0.06
    g.lineJoin = "round"
    g.beginPath()
    g.roundRect(-s * 0.1, 0, s * 0.2, s * 0.56, s * 0.1)
    g.stroke()
    g.fill()
    g.beginPath()
    g.roundRect(-s * 0.14, s * 0.34, s * 0.52, s * 0.42, s * 0.16)
    g.stroke()
    g.fill()
    for (const x of [0.1, 0.23]) {
      g.beginPath()
      g.moveTo(s * x, s * 0.38)
      g.lineTo(s * x, s * 0.5)
      g.stroke()
    }
    g.restore()
  }
}
