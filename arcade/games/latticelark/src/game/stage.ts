// The one canvas: the garden, the lattice, what stands in it, the bird, and
// everything in the air. It holds no rules: app.ts tells it what happened.

import { type BoardRect, pick } from "../core/pick.ts"
import type { Play } from "../core/play.ts"
import type { Reason } from "../core/reason.ts"
import { Rng } from "../core/rng.ts"
import type { Shape } from "../core/shape.ts"
import { BIRDS, type BirdLook, drawBird } from "./bird.ts"
import { drawMarks, drawRing, drawVine, type Look, type Marks, paintLattice } from "./board-art.ts"
import { Fx } from "./fx.ts"
import { drawGlyph } from "./glyphs.ts"
import type { Board } from "./layout.ts"
import { Perch } from "./perch.ts"
import { drawButterfly, paintScene } from "./scene.ts"
import { drawSymbol } from "./symbols.ts"
import { fade, type Theme } from "./themes.ts"
import { drawVisitor } from "./visitor-art.ts"

type G = CanvasRenderingContext2D
type Bloom = { readonly side: number; readonly at: number; readonly hue: number; size: number; wait: number }

const layer = (): { c: HTMLCanvasElement; g: G } => {
  const c = document.createElement("canvas")
  const g = c.getContext("2d")
  if (!g) throw new Error("latticelark needs a 2D canvas")
  return { c, g }
}

export const PETALS = ["#ff7f9b", "#ffc247", "#8b7bf2", "#5cc8ee", "#ff9a5c", "#ffffff"]
/** Between one number stepping forward and the next, in seconds. */
export const ROLL_BEAT = 0.34
/** How long a number takes to reach along its line. */
const REACH_TIME = 0.42
type Show = { readonly reason: Reason; /** Again and again, while it is not understood; or once. */ readonly again: boolean; t: number; beat: number }
/** Someone who lives here, standing about: feet at x, y. */
export type Guest = { readonly id: string; readonly x: number; readonly y: number; readonly s: number; readonly flip: boolean; /** The colour behind them. */ readonly on?: string }

/** A finger held this long brings up the glass. */
const GLASS_AFTER = 0.13

export class Stage {
  readonly fx = new Fx()
  readonly perch = new Perch(new Rng(31))
  readonly canvas: HTMLCanvasElement
  theme: Theme
  pics: string | null = null
  bird = "lark"
  calm = false
  /** What the child has chosen, and the number in hand. */
  chosen = -1
  hand = 0
  /** Where a mouse with a number in hand would put it. */
  hover = -1
  tell = false
  hint: Marks["hint"] = null
  play: Play | null = null
  /** The bird is off the frame (a menu covers the garden). */
  birdShown = true
  /** Menus stand in the garden without the board. */
  boardShown = true
  board: Board = { x: 0, y: 0, cell: 1, n: 4, size: 4, edge: 1 }
  /** A finger on the board: where, and for how long. */
  press: { x: number; y: number; held: number; touch: boolean; slid: boolean } | null = null

  /** Who stands about the garden now. */
  guests: readonly Guest[] = []
  /** Told when the next number of a reason steps forward (`at` from 0), or a new round of it begins (-1). */
  onRoll: (at: number) => void = () => {}
  private showing: Show | null = null
  /** The board is done: petals may lie anywhere. */
  private festive = false

  private readonly g: G
  private w = 1
  private h = 1
  private dpr = 1
  private readonly scene = layer()
  private readonly lattice = layer()
  private readonly marks = layer()
  lark = { x: 0, y: 0, s: 50 }
  private pop = new Float32Array(81)
  private shine = new Float32Array(81)
  private shineWait = new Float32Array(81)
  private blooms: Bloom[] = []
  private grown = 0
  private grow = 0
  private dirty = true
  private latticeDirty = true
  private sceneKey = ""
  private t = 0
  private beat = 0
  private noteClock = 0
  private fly: { p: number; seconds: number } | null = null
  private readonly rng = new Rng(77)

  constructor(canvas: HTMLCanvasElement, theme: Theme) {
    const g = canvas.getContext("2d", { alpha: false })
    if (!g) throw new Error("latticelark needs a 2D canvas")
    this.canvas = canvas
    this.g = g
    this.theme = theme
  }

  // ─── Size and look ─────────────────────────────────────────────────────────

  resize(w: number, h: number, dpr: number): void {
    this.w = w
    this.h = h
    this.dpr = dpr
    this.canvas.width = Math.max(1, Math.round(w * dpr))
    this.canvas.height = Math.max(1, Math.round(h * dpr))
    this.sceneKey = ""
    this.latticeDirty = true
    this.dirty = true
  }
  place(board: Board, lark: { x: number; y: number; s: number }): void {
    this.board = board
    this.lark = { ...lark }
    this.latticeDirty = true
    this.dirty = true
  }
  dress(theme: Theme, pics: string | null, bird: string): void {
    if (theme !== this.theme) this.sceneKey = ""
    this.theme = theme
    this.pics = pics
    this.bird = bird
    this.latticeDirty = true
    this.dirty = true
  }
  touch(): void {
    this.dirty = true
  }

  // ─── A puzzle ──────────────────────────────────────────────────────────────

  setPlay(play: Play | null): void {
    this.play = play
    this.showing = null
    this.festive = false
    this.chosen = -1
    this.hand = 0
    this.hover = -1
    this.hint = null
    this.press = null
    this.fly = null
    this.pop.fill(0)
    this.shine.fill(0)
    this.shineWait.fill(0)
    this.blooms = []
    this.fx.clear()
    this.latticeDirty = true
    this.dirty = true
    if (!play) return
    for (const u of play.bloomed) this.addBloom(play.shape, u, 0, 1)
    this.grow = this.grown = this.share()
  }
  private share(): number {
    return this.play ? this.play.bloomed.size / this.play.shape.units.length : 0
  }

  private addBloom(shape: Shape, unit: number, wait: number, size = 0): void {
    const u = shape.units[unit] as Shape["units"][number]
    const n = shape.n
    const add = (side: number, at: number) => this.blooms.push({ side, at, hue: unit, size, wait })
    if (u.kind === "row") {
      add(0, u.index + 0.5)
      add(1, u.index + 0.5)
    } else if (u.kind === "col") {
      add(2, u.index + 0.5)
      add(3, u.index + 0.5)
    } else {
      // A box, a patch, a diagonal or a window: a flower on the frame's corner nearest its middle, never twice in one spot.
      const mid = u.cells.reduce((s, c) => s + (c % n) + 0.5, 0) / n
      add(u.index % 2 ? 2 : 3, Math.round(mid) + (u.index % 3 === 0 ? 0 : 0.02))
    }
  }

  cellAt(px: number, py: number, touch: boolean, from?: number): number {
    const play = this.play
    if (!play) return -1
    const rect: BoardRect = this.board
    // A square with a number the child put in is one they may want again; only givens give way.
    return pick(rect, px, py, { touch, wants: (c) => play.val[c] === 0, ...(from === undefined ? {} : { from }) })
  }
  onBird(px: number, py: number): boolean {
    const { x, y, s } = this.lark
    return this.birdShown && Math.abs(px - x) < Math.max(24, s * 0.42) && py < y + 4 && py > y - Math.max(48, s)
  }
  cellMiddle(c: number): { x: number; y: number } {
    const b = this.board
    return { x: b.x + ((c % b.n) + 0.5) * b.cell, y: b.y + (Math.floor(c / b.n) + 0.5) * b.cell }
  }

  choose(c: number): void {
    if (c === this.chosen) return
    this.chosen = c
    this.beat = 1
    this.dirty = true
    if (c >= 0) this.lookAt(c)
  }
  private lookAt(c: number): void {
    const m = this.cellMiddle(c)
    this.perch.look((m.x - this.lark.x) / 160, (m.y - this.lark.y) / 200)
  }

  /** Show why, without a word; or stop. */
  show(reason: Reason | null, again = false): void {
    this.showing = reason ? { reason, again, t: 0, beat: -1 } : null
  }
  get shown(): Reason | null {
    return this.showing?.reason ?? null
  }
  /** Everything a reason has to show has been shown at least once. */
  get showedAll(): boolean {
    const s = this.showing
    return s !== null && (s.beat >= s.reason.roll.length || s.t >= this.lengthOf(s.reason))
  }
  private lengthOf(r: Reason): number {
    return r.roll.length * ROLL_BEAT + (r.beams.length > 0 ? r.beams.length * 0.3 + REACH_TIME : 0)
  }

  /** A number went in. */
  popped(c: number): void {
    this.pop[c] = 0.001
    this.dirty = true
    const m = this.cellMiddle(c)
    this.fx.pollen(m.x, m.y, 7, this.board.cell * 0.5, this.theme.accent)
    this.lookAt(c)
  }

  /** Groups finished: a shine runs out from the square that finished them, petals open, the vine grows. */
  bloom(units: readonly number[], from: number): void {
    const play = this.play
    if (!play) return
    const { n } = play.shape
    for (const [k, u] of units.entries()) {
      for (const c of (play.shape.units[u] as Shape["units"][number]).cells) {
        const far = Math.hypot((c % n) - (from % n), Math.floor(c / n) - Math.floor(from / n))
        this.shine[c] = 0.001
        this.shineWait[c] = far * 0.045 + k * 0.06
      }
      // The petals fly from the flowers on the frame, not over the numbers.
      const first = this.blooms.length
      this.addBloom(play.shape, u, 0.18 + k * 0.1)
      for (const b of this.blooms.slice(first)) {
        const at = this.flowerAt(b)
        this.fx.petals(at.x, at.y, n === 9 ? 7 : 10, Math.max(6, this.board.edge * 0.9), PETALS, 0.2 + k * 0.1)
      }
    }
    this.grow = this.share()
    this.dirty = true
  }
  private flowerAt(b: { readonly side: number; readonly at: number }): { x: number; y: number } {
    const { x, y, size, cell, edge } = this.board
    const e = edge * 0.5
    const u = b.at * cell
    return b.side === 0 ? { x: x - e, y: y + u } : b.side === 1 ? { x: x + size + e, y: y + u } : b.side === 2 ? { x: x + u, y: y - e } : { x: x + u, y: y + size + e }
  }
  /** Every one of a number is in: they all shine. */
  shineAll(d: number): void {
    const play = this.play
    if (!play) return
    play.val.forEach((v, c) => {
      if (v !== d) return
      this.shine[c] = 0.001
      this.shineWait[c] = 0.12 + (c % play.shape.n) * 0.03
    })
    this.dirty = true
  }
  /** Light runs along lines that count here and are easy to miss. */
  point(lines: readonly (readonly number[])[]): void {
    for (const [k, cells] of lines.entries()) {
      for (const [i, c] of cells.entries()) {
        this.shine[c] = 0.001
        this.shineWait[c] = 0.35 + k * 0.45 + i * 0.06
      }
    }
  }
  /** The board is done: everything opens at once and the bird goes round the garden. */
  finale(seconds: number): void {
    const play = this.play
    if (!play) return
    const n = play.shape.n
    this.festive = true
    this.showing = null
    this.chosen = -1
    this.hand = 0
    this.hint = null
    for (let c = 0; c < play.shape.cells; c++) {
      const wait = ((c % n) + Math.floor(c / n)) * (this.calm ? 0.02 : 0.05)
      this.shine[c] = 0.001
      this.shineWait[c] = wait
      const m = this.cellMiddle(c)
      if (n < 9 || c % 2 === 0) this.fx.petals(m.x, m.y, n === 9 ? 3 : 6, Math.max(6, this.board.cell * 0.16), PETALS, wait)
    }
    for (const b of this.blooms) b.wait = Math.min(b.wait, 0.1)
    this.grow = 1
    if (!this.calm) this.fly = { p: 0, seconds }
    this.perch.happy = seconds
    this.dirty = true
  }
  /** Straight to the end of whatever is moving. */
  settle(): void {
    this.fly = null
    this.grown = this.grow
    for (const b of this.blooms) {
      b.wait = 0
      b.size = 1
    }
  }

  // ─── Each frame ────────────────────────────────────────────────────────────

  update(dt: number): void {
    this.t += dt
    this.perch.calm = this.calm
    this.fx.calm = this.calm
    this.perch.update(dt)
    this.fx.update(dt)
    if (this.press) this.press.held += dt
    this.updateShow(dt)
    this.beat = Math.max(0, this.beat - dt * 6)
    const cells = this.play?.shape.cells ?? 0
    for (let c = 0; c < cells; c++) {
      if ((this.pop[c] as number) > 0) {
        this.pop[c] = (this.pop[c] as number) + dt / (this.calm ? 0.08 : 0.22)
        if ((this.pop[c] as number) >= 1) this.pop[c] = 0
        this.dirty = true
      }
      if ((this.shine[c] as number) > 0) {
        if ((this.shineWait[c] as number) > 0) this.shineWait[c] = (this.shineWait[c] as number) - dt
        else {
          this.shine[c] = (this.shine[c] as number) + dt / 0.6
          if ((this.shine[c] as number) >= 1) this.shine[c] = 0
          this.dirty = true
        }
      }
    }
    if (this.grown < this.grow) this.grown = Math.min(this.grow, this.grown + dt * 0.5)
    else if (this.grown > this.grow) this.grown = this.grow
    for (const b of this.blooms) {
      if (b.size >= 1) continue
      if (b.wait > 0) b.wait -= dt
      else b.size = Math.min(1, b.size + dt / (this.calm ? 0.1 : 0.45))
    }
    if (this.fly) {
      this.fly.p += dt / this.fly.seconds
      if (this.fly.p >= 1) this.fly = null
    }
    if (this.perch.singing > 0) {
      this.noteClock -= dt
      if (this.noteClock <= 0) {
        this.noteClock = 0.24
        const at = this.birdAt()
        this.fx.note(at.x + at.s * 0.32, at.y - at.s * 0.74, Math.max(14, at.s * 0.3), this.theme.dark ? this.theme.sun : this.theme.accent)
      }
    }
  }

  private updateShow(dt: number): void {
    const s = this.showing
    if (!s) return
    s.t += dt
    const beat = Math.min(s.reason.roll.length, Math.floor(s.t / ROLL_BEAT))
    while (s.beat < beat) {
      s.beat++
      if (s.beat < s.reason.roll.length) this.onRoll(s.beat)
    }
    if (s.again && s.t > this.lengthOf(s.reason) + 3.2) {
      s.t = 0
      s.beat = -1
      this.onRoll(-1)
    }
  }
  /** Numbers step forward; a number reaches along its line and strikes a square out; the square left over waits. */
  private drawShow(g: G, play: Play): void {
    const s = this.showing
    if (!s) return
    const { reason } = s
    const { cell } = this.board
    const t = this.theme
    const face = (c: number, size: number) => {
      const m = this.cellMiddle(c)
      const v = play.val[c] as number
      if (this.pics) drawSymbol(g, this.pics, v, m.x, m.y - (size - 1) * cell * 0.34, cell * 0.66 * size)
      else drawGlyph(g, v, m.x, m.y - (size - 1) * cell * 0.34, cell * 0.68 * size, play.givens[c] ? t.ink : t.mine, play.givens[c] ? 0.15 : 0.125)
    }
    const plate = (c: number, a: number) => {
      const m = this.cellMiddle(c)
      // Two that meet keep the colour of a clash while they reach for each other.
      g.fillStyle = reason.goal < 0 && this.hint === null ? t.clash : t.same
      g.globalAlpha = a
      g.beginPath()
      g.roundRect(m.x - cell * 0.46, m.y - cell * 0.46, cell * 0.92, cell * 0.92, cell * 0.1)
      g.fill()
      g.globalAlpha = 1
    }
    for (const [i, c] of reason.roll.entries()) {
      const p = (s.t - i * ROLL_BEAT) / 0.5
      if (p <= 0 || !play.val[c]) continue
      plate(c, 1)
      face(c, p < 1 && !this.calm ? 1 + 0.3 * Math.sin(p * Math.PI) : 1.06)
    }
    const start = reason.roll.length * ROLL_BEAT
    g.lineCap = "round"
    for (const [i, b] of reason.beams.entries()) {
      const p = this.calm ? 1 : Math.max(0, Math.min(1, (s.t - start - i * 0.3) / REACH_TIME))
      if (p <= 0) continue
      const from = this.cellMiddle(b.from)
      const e = 1 - (1 - p) ** 3
      for (const c of b.to) {
        const to = this.cellMiddle(c)
        const far = Math.hypot(to.x - from.x, to.y - from.y) || 1
        const ux = (to.x - from.x) / far
        const uy = (to.y - from.y) / far
        const x0 = from.x + ux * cell * 0.42
        const y0 = from.y + uy * cell * 0.42
        const reach = Math.max(0, far - cell * 0.42 - cell * 0.2) * e
        for (const [w, color] of [[Math.max(4, cell * 0.12), t.pane], [Math.max(2, cell * 0.06), t.accent]] as const) {
          g.strokeStyle = color
          g.lineWidth = w
          g.beginPath()
          g.moveTo(x0, y0)
          g.lineTo(x0 + ux * reach, y0 + uy * reach)
          g.stroke()
        }
        // Not here: struck out, in a shape and not only a colour.
        if (reason.strike && e > 0.95 && !play.val[c]) {
          const k = cell * 0.17
          for (const [w, color] of [[Math.max(4.5, cell * 0.13), t.pane], [Math.max(2.4, cell * 0.075), t.clashInk]] as const) {
            g.strokeStyle = color
            g.lineWidth = w
            g.beginPath()
            g.moveTo(to.x - k, to.y - k)
            g.lineTo(to.x + k, to.y + k)
            g.moveTo(to.x + k, to.y - k)
            g.lineTo(to.x - k, to.y + k)
            g.stroke()
          }
        }
      }
      if (play.val[b.from]) {
        plate(b.from, 1)
        face(b.from, 1.08)
      }
    }
    if (reason.goal >= 0 && this.showedAll) drawRing(g, this.board, reason.goal, t, this.calm ? 0 : 0.8 + 0.8 * Math.sin(this.t * 5))
  }

  /** The bird is in the air, on its way round. */
  get flying(): boolean {
    return this.fly !== null
  }
  private birdAt(): { x: number; y: number; s: number; flap: number; flip: boolean } {
    const { x, y, s } = this.lark
    if (!this.fly) return { x, y, s, flap: -1, flip: false }
    // Once round the board and home again.
    const p = this.fly.p
    const e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)
    const a = e * Math.PI * 2
    const b = this.board
    const cx = b.x + b.size / 2
    const cy = b.y + b.size / 2
    const from = Math.atan2(y - cy, x - cx)
    const lift = Math.sin(p * Math.PI)
    const r = Math.hypot(x - cx, y - cy)
    const px = cx + Math.cos(from + a) * (r + (b.size * 0.42 - r) * lift)
    const py = cy + Math.sin(from + a) * (r + (b.size * 0.36 - r) * lift)
    return { x: Math.max(s * 0.4, Math.min(this.w - s * 0.4, px)), y: Math.max(s, py), s: s * (1 + 0.25 * lift), flap: p * this.fly.seconds, flip: Math.sin(from + a) > 0 }
  }

  private paintLayers(): void {
    const { w, h, dpr } = this
    const key = `${w}x${h}@${dpr}${this.theme.id}${this.theme.dark}`
    if (key !== this.sceneKey) {
      this.sceneKey = key
      this.scene.c.width = this.canvas.width
      this.scene.c.height = this.canvas.height
      this.scene.g.setTransform(dpr, 0, 0, dpr, 0, 0)
      paintScene(this.scene.g, w, h, this.theme)
    }
    const play = this.play
    if (!play) return
    const b = this.board
    const m = b.edge * 4
    const side = Math.max(1, Math.round((b.size + m * 2) * dpr))
    if (this.latticeDirty) {
      this.latticeDirty = false
      this.dirty = true
      this.lattice.c.width = side
      this.lattice.c.height = side
      this.lattice.g.setTransform(dpr, 0, 0, dpr, (m - b.x) * dpr, (m - b.y) * dpr)
      paintLattice(this.lattice.g, b, play.shape, this.theme)
      this.marks.c.width = side
      this.marks.c.height = side
    }
    if (!this.dirty) return
    this.dirty = false
    const g = this.marks.g
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, side, side)
    g.drawImage(this.lattice.c, 0, 0)
    g.setTransform(dpr, 0, 0, dpr, (m - b.x) * dpr, (m - b.y) * dpr)
    const clash = play.clashes()
    const slip = play.val.map((v, c) => this.tell && v !== 0 && v !== play.solution[c])
    const lit = this.hand || (this.chosen >= 0 ? (play.val[this.chosen] as number) : 0)
    const look: Look = { theme: this.theme, pics: this.pics }
    drawMarks(g, b, play.shape, { val: play.val, note: play.note, given: play.givens, clash, slip, chosen: this.chosen, lit, pop: this.pop, shine: this.shine, hint: this.hint }, look)
  }

  draw(): void {
    this.paintLayers()
    const { g, dpr, theme: t } = this
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.drawImage(this.scene.c, 0, 0)
    const play = this.play
    if (play && this.boardShown) {
      const b = this.board
      const m = b.edge * 4
      g.drawImage(this.marks.c, Math.round((b.x - m) * dpr), Math.round((b.y - m) * dpr))
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawVine(g, b, t, this.grown, this.blooms, this.calm ? 0 : this.t)
      if (this.hint) {
        const pulse = this.calm ? 0 : 0.5 + 0.5 * Math.sin(this.t * 5)
        for (const c of this.hint.targets) if (this.hint.put || this.hint.because.size === 0) drawRing(g, b, c, t, pulse * 1.6)
      }
      const at = this.hand && this.hover >= 0 ? this.hover : this.chosen
      if (!this.hint) drawRing(g, b, at, t, this.beat)
      this.drawShow(g, play)
      if (this.hand && this.hover >= 0 && play.val[this.hover] === 0) {
        const p = this.cellMiddle(this.hover)
        g.globalAlpha = 0.5
        if (this.pics) drawSymbol(g, this.pics, this.hand, p.x, p.y, b.cell * 0.62)
        else drawGlyph(g, this.hand, p.x, p.y, b.cell * 0.64, t.mine, 0.125)
        g.globalAlpha = 1
      }
      this.drawVisitors(g)
    } else g.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (const [i, v] of this.guests.entries()) {
      const own = this.calm ? 1 : this.t + i * 2.7
      const glad = this.festive || this.perch.happy > 0
      drawVisitor(g, v.id, v.x, v.y, v.s, { t: own, blink: !this.calm && Math.sin(own * 0.9 + i) > 0.985, hop: glad && !this.calm ? Math.abs(Math.sin(own * 7 + i)) * 0.16 : 0, look: this.calm ? 0 : Math.sin(own * 0.45) }, v.flip, v.on)
    }
    if (this.birdShown) {
      const at = this.birdAt()
      const pose = this.perch.pose()
      const look = (BIRDS[this.bird] ?? BIRDS["lark"]) as BirdLook
      if (at.flap >= 0) drawBird(g, look, at.x, at.y, at.s, { ...pose, wing: 0.55 + 0.45 * Math.sin(at.flap * 22), up: 0.05, flip: at.flip, happy: true })
      else drawBird(g, look, at.x, at.y, at.s, pose)
    }
    this.fx.draw(g, this.w, this.h, this.boardShown && this.play && !this.festive ? this.board : null)
    this.drawGlass(g)
  }

  /** A butterfly comes for every quarter of the garden in bloom. */
  private drawVisitors(g: G): void {
    const count = Math.floor(this.grown * 4 + 0.001)
    const b = this.board
    const s = Math.max(7, Math.min(16, b.cell * 0.22))
    const t = this.calm ? 2 : this.t
    for (let i = 0; i < count; i++) {
      const a = t * (0.16 + i * 0.03) + i * 1.9
      const r = b.size / 2 + b.edge * 1.2
      // Round the edge, where they never sit on a number for long.
      const x = b.x + b.size / 2 + Math.max(-1, Math.min(1, Math.cos(a) * 1.45)) * r
      const y = b.y + b.size / 2 + Math.max(-1, Math.min(1, Math.sin(a) * 1.45)) * r + Math.sin(t * 2.3 + i) * s * 0.7
      drawButterfly(g, Math.max(s, Math.min(this.w - s, x)), y, s, t + i * 2, PETALS[(i * 2 + 2) % PETALS.length] as string, PETALS[(i * 2 + 1) % PETALS.length] as string)
    }
  }

  /** The glass: what is under a held finger, larger, above it. */
  private drawGlass(g: G): void {
    const p = this.press
    if (!p?.touch || !this.play || this.chosen < 0 || (p.held < GLASS_AFTER && !p.slid) || this.board.cell >= 60) return
    const b = this.board
    const m = b.edge * 4
    const zoom = 1.75
    const r = Math.max(50, b.cell * 1.55)
    const c = this.cellMiddle(this.chosen)
    const x = Math.max(r + 4, Math.min(this.w - r - 4, p.x))
    let y = p.y - r - 44
    if (y < r + 4) y = Math.min(p.y + r + 56, this.h - r - 4)
    const { dpr, theme: t } = this
    g.save()
    g.shadowColor = "rgba(0,0,0,0.35)"
    g.shadowBlur = 14
    g.shadowOffsetY = 4
    g.fillStyle = t.wood[0]
    g.beginPath()
    g.arc(x, y, r + 4, 0, Math.PI * 2)
    g.fill()
    g.restore()
    g.save()
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.clip()
    g.fillStyle = t.wood[1]
    g.fillRect(x - r, y - r, r * 2, r * 2)
    g.translate(x, y)
    g.scale(zoom, zoom)
    g.translate(-c.x, -c.y)
    g.drawImage(this.marks.c, b.x - m, b.y - m, this.marks.c.width / dpr, this.marks.c.height / dpr)
    drawRing(g, b, this.chosen, t, 0)
    if (this.hand && this.play.val[this.chosen] === 0) {
      if (this.pics) drawSymbol(g, this.pics, this.hand, c.x, c.y, b.cell * 0.62)
      else drawGlyph(g, this.hand, c.x, c.y, b.cell * 0.64, t.mine, 0.125)
    }
    g.restore()
    g.strokeStyle = fade(t.wood[2], 0.9)
    g.lineWidth = 1.5
    g.beginPath()
    g.arc(x, y, r + 4, 0, Math.PI * 2)
    g.stroke()
  }

  /** The heaviest garden there is, again and again: every group blooming on the largest board. */
  private stressClock = 0
  stress(dt: number): void {
    this.stressClock -= dt
    if (this.stressClock > 0 || !this.play) return
    this.stressClock = 0.5
    const units = this.play.shape.units.length
    this.bloom([this.rng.int(units), this.rng.int(units), this.rng.int(units)], this.rng.int(this.play.shape.cells))
    if (this.blooms.length > 80) this.blooms.splice(0, this.blooms.length - 80)
    this.grown = this.grow = 1
    this.perch.sing(1)
  }
}
