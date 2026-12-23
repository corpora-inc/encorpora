// The trellis in play: what falls, bounces, flowers and tumbles out, the fruit
// in hand, the animal over the top, and the finger that aims. It is shown a
// position and told what just happened; it never decides anything.

import { ANIMALS, type AnimalId } from "../core/animals.ts"
import { colOf, CONE, DROP, DROP_WILD, EMPTY, kindOf, moveOf, POP, type Position, type Side, WILD } from "../core/board.ts"
import { Rng } from "../core/rng.ts"
import { drawAnimal, type Mood, type Pose, RAIL } from "./critters.ts"
import { drawDrift, Fx } from "./fx.ts"
import { drawFruit, type FruitSet, type Kind } from "./fruit.ts"
import { type Box, type Card, type Insets, type Layout, place, type Purpose, FINGER, touched, upOf } from "./layout.ts"
import { steers } from "./keys.ts"
import type { Mark } from "./marks.ts"
import type { Dance } from "./tale.ts"
import { type OrchardLook, paintOrchard } from "./scenery.ts"
import { blossom, hand, roundRect } from "./shapes.ts"
import type { Sound } from "./sound.ts"
import { drawBack, drawFence, drawFront, FRAME, type TrellisLook } from "./trellis.ts"

type Ctx = CanvasRenderingContext2D

export type Looks = { readonly fruit: FruitSet; readonly trellis: TrellisLook; readonly orchard: OrchardLook; readonly dark: boolean; readonly lanterns: number }

export type Hooks = {
  /** The child let go over a column. False if it could not go there. */
  readonly drop: (move: number) => boolean
  readonly speak?: () => void
}

/** Falling: cells a second, a second. */
const GRAVITY = 68
const LANE = 0.62

type Piece = {
  col: number
  /** The row it belongs in. */
  row: number
  kind: Kind
  /** Its height now, in cells: `row` when at rest. */
  y: number
  v: number
  /** Sideways, off its column, while it settles in from the hand. */
  dx: number
  squash: number
  sv: number
  resting: boolean
  bounced: boolean
  /** Seconds it waits before it falls. */
  wait: number
  kin: number
}

type Gone = { kind: Kind; x: number; y: number; vx: number; vy: number; turn: number; spin: number; age: number; wait: number; up: boolean; cell: number }

type Finish = { readonly cells: readonly number[]; readonly mine: boolean; readonly dance: Dance; clock: number; rung: number }

/** Seconds between one place of a finished row flowering and the next, and what each takes. */
const STEP = 0.13
const FLOWER = 0.34
/** Seconds the trellis takes to make room for the card, or to come back. */
const GLIDE = 0.36

/** The first game's lesson, over and over until the first drop: a row flowers, then a hand shows where to touch. Seconds. */
export const GOAL = 3.6
const LESSON = GOAL + 4.4

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export class PlayView {
  layout: Layout
  readonly fx = new Fx()
  calm = false
  /** The child may aim and drop. */
  interactive = false
  /** What the child holds. */
  hand: "mine" | "wild" = "mine"
  /** Whose fruit hangs over the trellis. */
  holder: "mine" | "theirs" | null = null
  /** Places where a row would be finished next: ladybirds sit there. */
  marks: readonly Mark[] = []
  hint: { readonly col: number; readonly pop: boolean } | null = null
  /** Fruit a hint has lit up, to be looked at. */
  glow: { readonly cells: readonly number[]; readonly mine: boolean } | null = null
  /** The teaching hand over a column, or -1. */
  teach = -1
  /** How far into the lesson. */
  lesson = 0
  /** The share of drifting things, by how fast the machine is. */
  richness = 1

  private readonly canvas: HTMLCanvasElement
  private readonly g: Ctx
  private readonly sound: Sound
  private readonly hooks: Hooks
  private readonly looks: () => Looks
  private w = 1
  private h = 1
  private dpr = 1
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private purpose: Purpose = "home"
  private cols = 7
  private rows = 6
  private pulls = false

  private pos: Position | null = null
  private side: Side = 0
  private pieces: Piece[] = []
  private gone: Gone[] = []
  private finish: Finish | null = null
  private t = 0

  // The hand, in columns, and where it is going.
  private handX = 3
  private aimCol = 3
  private aimPop = false
  private aiming = false
  private keys = false
  private pointer = -1
  /** Where columns are narrower than a finger: the column the last touch brought the fruit over. */
  private over: { readonly col: number; readonly pop: boolean } | null = null
  private slid = false
  private downAt = 0
  private grown = 1
  private shake = 0

  // The animal.
  who: AnimalId = "nodkin"
  private rise = 0
  private mood: Mood = "calm"
  private moodLeft = 0
  thinking = false
  private lookX = 0
  private lookY = 0.3
  private lookAt = 3
  private blinkIn = 2
  private blinking = 0
  private talking = 0
  private nudge = 0
  private readonly rng = new Rng(17)

  private readonly bg = document.createElement("canvas")
  private readonly back = document.createElement("canvas")
  private readonly front = document.createElement("canvas")
  private readonly sprites = new Map<Kind, HTMLCanvasElement>()
  private readonly fence = document.createElement("canvas")
  private stale = true
  /** What the painted scenery was painted for. */
  private painted = ""
  private card: Card = { w: 300, h: 220, head: 0 }
  /** The orchard and the fence stay where they are in play while the trellis moves for the card. */
  private scene: Layout
  private from: Layout | null = null
  private glide = 1
  /** Sideways, how far the animal has come up behind the card: not before the card is there. */
  private climb = 1
  private waiting: (() => void)[] = []

  constructor(canvas: HTMLCanvasElement, g: Ctx, sound: Sound, hooks: Hooks, looks: () => Looks) {
    this.canvas = canvas
    this.g = g
    this.sound = sound
    this.hooks = hooks
    this.looks = looks
    this.layout = place(390, 844, this.insets, 7, 6, false, "home")
    this.scene = this.layout
    this.listen()
  }

  // ─── Size and looks ────────────────────────────────────────────────────────

  resize(w: number, h: number, dpr: number, insets: Insets): void {
    this.w = w
    this.h = h
    this.dpr = dpr
    this.insets = insets
    this.arrange()
  }

  setPurpose(purpose: Purpose): void {
    if (this.purpose === purpose) return
    const glide = this.purpose !== "home" && purpose !== "home"
    this.purpose = purpose
    this.arrange(glide)
  }

  /** The game is over and a card of this size is up: the trellis makes room for it. */
  makeRoom(card: Card, glide: boolean): void {
    const { w, h, head } = this.card
    if (this.purpose === "result" && w === card.w && h === card.h && head === card.head) return
    const from = this.purpose
    this.card = card
    this.purpose = "result"
    this.arrange(glide && from !== "home")
  }

  /** The trellis is on its way to where it will be. */
  get gliding(): boolean {
    return this.glide < 1
  }

  private arrange(glide = false): void {
    const seen = this.shown()
    this.layout = place(this.w, this.h, this.insets, this.cols, this.rows, this.pulls, this.purpose, this.card)
    this.scene = this.purpose === "result" ? place(this.w, this.h, this.insets, this.cols, this.rows, this.pulls, "play") : this.layout
    this.stale = true
    if (glide && !this.calm) {
      this.from = seen
      this.glide = 0
      this.climb = this.purpose === "result" && this.layout.wide ? -0.5 : 1
      return
    }
    this.from = null
    this.glide = 1
    this.climb = 1
    this.fx.clear()
    this.gone = []
  }

  /** Where things are at this instant, part way from one arrangement to the next. */
  private shown(): Layout {
    const { from, layout } = this
    if (!from) return layout
    const k = smooth(this.glide)
    const mix = (a: number, b: number) => a + (b - a) * k
    const box = (a: Box, b: Box): Box => ({ x: mix(a.x, b.x), y: mix(a.y, b.y), w: mix(a.w, b.w), h: mix(a.h, b.h) })
    // Sideways the animal does not cross over: it ducks down here and comes up there.
    const animal = layout.wide ? (k < 0.5 ? from.animal : layout.animal) : { x: mix(from.animal.x, layout.animal.x), y: mix(from.animal.y, layout.animal.y), r: mix(from.animal.r, layout.animal.r) }
    return { ...layout, board: box(from.board, layout.board), cell: mix(from.cell, layout.cell), animal }
  }

  /** New looks, or a new scheme. */
  repaint(): void {
    this.painted = ""
    this.stale = true
  }

  private paint(): void {
    this.stale = false
    const { fruit, trellis, orchard, dark } = this.looks()
    const l = this.layout
    const fit = (c: HTMLCanvasElement, w: number, h: number): Ctx | null => {
      c.width = Math.max(1, Math.round(w * this.dpr))
      c.height = Math.max(1, Math.round(h * this.dpr))
      const k = c.getContext("2d")
      k?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
      return k
    }
    const { scene } = this
    const key = [this.w, this.h, this.dpr, scene.horizon, scene.board.x, scene.board.y, scene.cell, scene.pull !== null, this.purpose === "home"].join()
    if (key !== this.painted) {
      this.painted = key
      const bg = fit(this.bg, this.w, this.h)
      if (bg) {
        paintOrchard(bg, orchard, dark, this.w, this.h, scene.horizon, scene.wide ? this.w * 0.86 : this.w * 0.82)
        if (dark) {
          // Lantern light round the trellis.
          const { x, y, w, h } = scene.board
          const r = Math.max(w, h) * 0.95
          const glow = bg.createRadialGradient(x + w / 2, y + h * 0.4, r * 0.2, x + w / 2, y + h * 0.4, r)
          glow.addColorStop(0, "rgba(255, 196, 110, 0.4)")
          glow.addColorStop(1, "rgba(255, 180, 90, 0)")
          bg.fillStyle = glow
          bg.fillRect(0, 0, this.w, this.h)
        }
      }
      const fence = fit(this.fence, this.w, this.h)
      if (fence && scene.wide && this.purpose !== "home") {
        const { x, y, r } = scene.animal
        drawFence(fence, trellis, Math.max(-4, x - r * 1.75), Math.min(scene.board.x - scene.cell * 0.32, x + r * 1.75), y + r * RAIL, this.h, r)
      }
    }
    const back = fit(this.back, this.w, this.h)
    if (back) drawBack(back, trellis, l.board.x, l.board.y, this.cols, this.rows, l.cell)
    const front = fit(this.front, this.w, this.h)
    if (front) drawFront(front, trellis, l.board.x, l.board.y, this.cols, this.rows, l.cell)
    for (const kind of ["mine", "theirs", "wild", "cone"] as const) {
      let c = this.sprites.get(kind)
      if (!c) {
        c = document.createElement("canvas")
        this.sprites.set(kind, c)
      }
      const s = l.cell * 1.2
      const k = fit(c, s, s)
      if (k) drawFruit(k, fruit, kind, s / 2, s / 2 + l.cell * 0.02, l.cell * 0.92)
    }
  }

  // ─── What is on it ─────────────────────────────────────────────────────────

  private kindAt(pos: Position, cell: number): Kind | null {
    const v = pos.cells[cell] as number
    if (v === EMPTY) return null
    if (v === CONE) return "cone"
    if (v === WILD) return "wild"
    return v === this.side + 1 ? "mine" : "theirs"
  }

  /** Show a position. The old fruit tumbles out; the new, if any, drops in or simply is there. */
  show(pos: Position, side: Side, who: AnimalId, options: { readonly pour?: boolean; readonly purpose: Purpose }): void {
    const sizeChanged = pos.w !== this.cols || pos.h !== this.rows || pos.rules.pop !== this.pulls || options.purpose !== this.purpose
    this.spill()
    this.waiting = []
    this.pos = pos
    this.side = side
    this.finish = null
    this.marks = []
    this.hint = null
    this.glow = null
    this.teach = -1
    this.lesson = 0
    this.over = null
    this.thinking = false
    this.moodLeft = 0
    if (sizeChanged) {
      const falling = this.gone
      const glide = pos.w === this.cols && pos.h === this.rows && this.purpose !== "home" && options.purpose !== "home"
      this.cols = pos.w
      this.rows = pos.h
      this.pulls = pos.rules.pop
      this.purpose = options.purpose
      this.arrange(glide)
      this.gone = falling
    }
    this.pieces = []
    for (let c = 0; c < pos.w; c++) {
      for (let r = 0; r < pos.h; r++) {
        const kind = this.kindAt(pos, c * pos.h + r)
        if (!kind) continue
        const pour = options.pour === true && !this.calm
        this.pieces.push({ col: c, row: r, kind, y: pour ? this.rows + LANE + r * 1.1 : r, v: 0, dx: 0, squash: 0, sv: 0, resting: !pour, bounced: false, wait: pour ? 0.1 + c * 0.035 + r * 0.05 : 0, kin: 0 })
      }
    }
    this.aimCol = clamp(this.aimCol, 0, pos.w - 1)
    if (!this.aiming) this.aimCol = Math.floor(pos.w / 2)
    this.handX = this.aimCol
    this.grown = 0
    if (this.who !== who) this.rise = 0
    this.who = who
  }

  /** The foot opens and everything rolls out. */
  spill(): void {
    if (this.pieces.length === 0) return
    if (!this.calm) {
      const { board, cell } = this.layout
      for (const p of this.pieces) {
        if (p.kind === "cone" && this.gone.length > 70) continue
        this.gone.push({
          kind: p.kind,
          x: board.x + (p.col + 0.5) * cell,
          y: board.y + board.h - (p.y + 0.5) * cell,
          vx: (this.rng.next() - 0.5) * cell * 3,
          vy: -this.rng.next() * cell * 2.4,
          turn: 0,
          spin: (this.rng.next() - 0.5) * 9,
          age: 0,
          wait: p.row * 0.018 + this.rng.next() * 0.05,
          up: false,
          cell,
        })
      }
      this.sound.tumble()
    }
    this.pieces = []
  }

  /** A move has just been played on the position shown (or its successor). */
  played(pos: Position, move: number, by: "mine" | "theirs"): void {
    this.pos = pos
    this.hint = null
    this.glow = null
    this.teach = -1
    const col = colOf(move)
    const { cell, board } = this.layout
    if (kindOf(move) === POP) {
      const out = this.pieces.find((p) => p.col === col && p.row === 0)
      if (out) {
        this.pieces.splice(this.pieces.indexOf(out), 1)
        this.gone.push({ kind: out.kind, x: board.x + (col + 0.5) * cell, y: board.y + board.h - cell * 0.5, vx: (this.rng.next() - 0.5) * cell * 2, vy: cell * 2.5, turn: 0, spin: 4, age: 0, wait: 0, up: false, cell })
      }
      for (const p of this.pieces) {
        if (p.col !== col) continue
        p.row -= 1
        p.resting = false
        p.bounced = false
        p.v = 0
        p.wait = 0.06 + p.row * 0.03
      }
      this.sound.pull()
    } else {
      const row = (pos.height[col] as number) - 1
      const kind: Kind = kindOf(move) === DROP_WILD ? "wild" : by
      this.pieces.push({
        col,
        row,
        kind,
        y: this.rows + LANE - 0.5,
        v: 2,
        dx: clamp(this.handX - col, -1.2, 1.2),
        squash: 0,
        sv: 0,
        resting: this.calm,
        bounced: false,
        wait: 0,
        kin: this.kin(pos, col * pos.h + row),
      })
      const p = this.pieces.at(-1) as Piece
      if (this.calm) {
        p.y = row
        p.dx = 0
        this.sound.land(row, p.kin, by === "mine", this.across(col))
      } else this.sound.drop()
      if (kind === "wild") this.sound.dew()
    }
    this.grown = 0
    if (by === "theirs" && this.aiming === false) this.handX = this.aimCol
  }

  /** How many of its own a fruit lies beside. */
  private kin(pos: Position, cell: number): number {
    const v = pos.cells[cell]
    const c = Math.floor(cell / pos.h)
    const r = cell % pos.h
    let n = 0
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        if ((dc === 0 && dr === 0) || c + dc < 0 || c + dc >= pos.w || r + dr < 0 || r + dr >= pos.h) continue
        if (pos.cells[(c + dc) * pos.h + r + dr] === v) n += 1
      }
    }
    return n
  }

  /** Moves taken back: what is no longer there flies up and out. */
  takenBack(pos: Position): void {
    const { board, cell } = this.layout
    this.finish = null
    this.hint = null
    this.glow = null
    this.waiting = []
    // Pulled fruit goes back under a column, so with pulling the whole trellis is set again.
    const keep: Piece[] = []
    for (const p of this.pieces) {
      if (!this.pulls && this.kindAt(pos, p.col * pos.h + p.row) === p.kind) {
        keep.push(p)
        continue
      }
      if (this.kindAt(pos, p.col * pos.h + p.row) === p.kind) {
        p.y = p.row
        p.resting = true
        keep.push(p)
        continue
      }
      this.gone.push({ kind: p.kind, x: board.x + (p.col + 0.5) * cell, y: board.y + board.h - (p.y + 0.5) * cell, vx: (this.rng.next() - 0.5) * cell, vy: -cell * 7, turn: 0, spin: (this.rng.next() - 0.5) * 5, age: 0, wait: keep.length % 3 === 0 ? 0.03 : 0, up: true, cell })
    }
    for (let c = 0; c < pos.w; c++) {
      for (let r = 0; r < pos.h; r++) {
        const kind = this.kindAt(pos, c * pos.h + r)
        if (!kind || keep.some((p) => p.col === c && p.row === r)) continue
        keep.push({ col: c, row: r, kind, y: r, v: 0, dx: 0, squash: 0, sv: 0, resting: true, bounced: true, wait: 0, kin: 0 })
      }
    }
    this.pieces = keep
    this.pos = pos
    this.grown = 0
    this.sound.undo()
  }

  /** The game is decided: the row flowers, place by place. */
  finished(pos: Position, dance: Dance = "shower"): void {
    this.marks = []
    this.hint = null
    this.glow = null
    this.thinking = false
    this.holder = null
    if (pos.result !== 0 && pos.result !== 1) {
      this.finish = null
      return
    }
    const winner = pos.result
    const cells = new Set(pos.linesOf(winner).flatMap((l) => [...l.cells]))
    const last = pos.moves.at(-1)
    const from = last === undefined || kindOf(last) === POP ? 0 : colOf(last) * pos.h + (pos.height[colOf(last)] as number) - 1
    // Along the row, starting at the end nearest the fruit that finished it.
    const list = [...cells].sort((a, b) => a - b)
    if (Math.abs((list.at(-1) as number) - from) < Math.abs((list[0] as number) - from)) list.reverse()
    this.finish = { cells: list, mine: winner === this.side, dance, clock: -0.04, rung: 0 }
  }

  /** Whether every fruit has come down (it may still be bouncing). */
  get down(): boolean {
    return this.pieces.every((p) => p.resting || p.bounced)
  }

  /** Whether the finished row, if there is one, has flowered to its end. */
  get rowDrawn(): boolean {
    const f = this.finish
    return this.down && (!f || f.clock >= (f.cells.length - 1) * STEP + FLOWER)
  }

  /** Do this once what was dropped has landed: nobody cheers before that. */
  whenLanded(then: () => void): void {
    this.waiting.push(then)
  }

  /** The places of the finished row on the page, for the checks. */
  rowBoxes(): Box[] {
    const { cell } = this.layout
    return (this.finish?.cells ?? []).map((at) => {
      const [x, y] = this.center(Math.floor(at / this.rows), at % this.rows)
      return { x: x - cell / 2, y: y - cell / 2, w: cell, h: cell }
    })
  }

  // ─── The animal ────────────────────────────────────────────────────────────

  feel(mood: Mood, seconds: number): void {
    this.mood = mood
    this.moodLeft = seconds
    this.nudge = 1
  }

  talk(seconds: number): void {
    this.talking = seconds
  }

  watch(col: number): void {
    this.lookAt = col
  }

  /** Move the child's hand for them: the title's own game. */
  steer(col: number): void {
    this.aimCol = col
  }

  private get pose(): Pose {
    const mood: Mood = this.moodLeft > 0 ? this.mood : this.thinking ? "think" : this.who === "nodkin" ? "sleepy" : "calm"
    return {
      t: this.calm ? 0 : this.t,
      lookX: this.lookX,
      lookY: this.lookY,
      mood,
      blink: this.blinking > 0 ? 1 - Math.abs(this.blinking / 0.08 - 1) : 0,
      talk: this.talking > 0 ? (Math.sin(this.t * 24) + 1) / 2 : 0,
    }
  }

  // ─── Time ──────────────────────────────────────────────────────────────────

  update(dt: number): void {
    this.t += dt
    if (this.teach >= 0) this.lesson = (this.lesson + dt) % LESSON
    if (this.glide < 1) {
      this.glide = Math.min(1, this.glide + dt / GLIDE)
      if (this.glide === 1) this.from = null
    } else if (this.climb < 1) this.climb = Math.min(1, this.climb + dt / 0.28)
    const { cell, board } = this.layout
    const { fruit } = this.looks()
    if (this.pos) this.rise = Math.min(1, this.rise + dt * (this.calm ? 20 : 2.6))
    this.grown = Math.min(1, this.grown + dt * (this.calm ? 20 : 7))
    this.shake = Math.max(0, this.shake - dt * 3.2)
    this.nudge = Math.max(0, this.nudge - dt * 2.6)
    this.talking = Math.max(0, this.talking - dt)
    if (this.moodLeft > 0) this.moodLeft -= dt
    this.blinkIn -= dt
    if (this.blinkIn <= 0) {
      this.blinking = 0.16
      this.blinkIn = 1.6 + this.rng.next() * 3.4
    }
    this.blinking = Math.max(0, this.blinking - dt)

    // Eyes: to the fruit in hand, or the column it is weighing.
    const col = this.holder === "theirs" ? this.lookAt : this.aimCol
    const tx = board.x + (col + 0.5) * cell
    const a = this.layout.animal
    const wantX = clamp((tx - a.x) / (this.layout.wide ? this.w * 0.4 : a.r * 3.2), -1, 1)
    const wantY = this.layout.wide ? 0.05 : 0.75
    const ease = 1 - Math.exp(-dt * 9)
    this.lookX += (wantX - this.lookX) * ease
    this.lookY += (wantY - this.lookY) * ease

    // The hand glides to its column.
    const goal = this.holder === "theirs" ? this.lookAt : this.aimCol
    const speed = this.holder === "theirs" ? 9 : 26
    this.handX += (goal - this.handX) * (1 - Math.exp(-dt * speed))

    for (const p of this.pieces) {
      if (p.wait > 0) {
        p.wait -= dt
        continue
      }
      p.dx *= Math.exp(-dt * 26)
      if (!p.resting) {
        p.v -= GRAVITY * dt
        p.y += p.v * dt
        if (p.y <= p.row) {
          const hit = -p.v
          p.y = p.row
          if (hit > 6.5 && !p.bounced) {
            p.bounced = true
            p.v = hit * 0.24
            this.landed(p, clamp(hit / 26, 0.25, 1))
          } else {
            if (!p.bounced) this.landed(p, clamp(hit / 26, 0.15, 1))
            else if (hit > 2) this.sound.bounce(clamp(hit / 6, 0.2, 1))
            p.resting = true
            p.v = 0
            p.y = p.row
          }
        }
      }
      // Squash springs back.
      p.sv += (-p.squash * 420 - p.sv * 19) * dt
      p.squash = clamp(p.squash + p.sv * dt, -0.3, 0.3)
    }
    for (const q of this.gone) {
      if (q.wait > 0) {
        q.wait -= dt
        continue
      }
      q.age += dt
      q.vy += (q.up ? -30 : 34) * cell * dt
      q.x += q.vx * dt
      q.y += q.vy * dt
      q.turn += q.spin * dt
    }
    if (this.gone.length > 0) this.gone = this.gone.filter((q) => q.y < this.h + cell && q.y > -cell && q.age < 2)

    if (this.waiting.length > 0 && this.down) {
      const now = this.waiting
      this.waiting = []
      for (const then of now) then()
    }

    const f = this.finish
    if (f && (f.rung > 0 || this.down)) {
      const before = f.clock
      f.clock += dt
      while (f.rung < f.cells.length && f.clock >= f.rung * STEP) {
        const at = f.cells[f.rung] as number
        const x = board.x + (Math.floor(at / this.rows) + 0.5) * cell
        const y = board.y + board.h - ((at % this.rows) + 0.5) * cell
        this.fx.bloom(x, y, cell, f.mine ? fruit.hue[0] : fruit.hue[1])
        this.sound.place(f.rung, at % this.rows, f.cells.every((c) => c % this.rows === at % this.rows), f.mine)
        f.rung += 1
      }
      const done = f.cells.length * STEP + 0.12
      if (before < done && f.clock >= done) {
        if (f.mine) {
          this.sound.win()
          const colors = ["#ffd3e4", "#fff3e8", fruit.hue[0], fruit.hue[1]]
          const at = f.cells.map((c) => this.center(Math.floor(c / this.rows), c % this.rows))
          if (f.dance === "fountain") this.fx.fountain(at, Math.min(cell, 70), colors)
          else if (f.dance === "swirl") this.fx.swirl(at, Math.min(cell, 70), colors)
          else this.fx.shower(this.w, Math.min(cell, 70), colors)
        } else {
          this.sound.lose()
          const at = f.cells.map((c) => this.center(Math.floor(c / this.rows), c % this.rows))
          if (f.dance === "seeds") this.fx.seeds(at, Math.min(cell, 70))
          else if (f.dance === "leaves") this.fx.leaves(this.w, board.y, Math.min(cell, 70))
        }
      }
    }
    this.fx.update(dt)
  }

  /** Where a column lies, -1 at the left to 1 at the right. */
  private across(col: number): number {
    return (2 * (col + 0.5)) / this.cols - 1
  }

  private landed(p: Piece, force: number): void {
    const { cell, board } = this.layout
    p.sv = -7.5 * force
    const { hue } = this.looks().fruit
    this.fx.land(board.x + (p.col + 0.5) * cell, board.y + board.h - (p.row + 0.5) * cell, cell, p.kind === "mine" ? hue[0] : p.kind === "theirs" ? hue[1] : p.kind === "wild" ? "#a9ecf2" : "#9a6b40", force)
    this.sound.land(p.row, p.kin, p.kind === "mine", this.across(p.col))
    // Those under it feel it.
    for (const q of this.pieces) if (q !== p && q.col === p.col && q.row < p.row && q.resting) q.sv = Math.min(q.sv, -2.6 * force * 0.7 ** (p.row - q.row - 1))
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  draw(): void {
    if (this.stale) this.paint()
    const { g } = this
    const l = this.layout
    const { looks } = this
    const { orchard, dark, lanterns } = looks()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.drawImage(this.bg, 0, 0)
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    if (!this.calm) drawDrift(g, dark ? orchard.drift.dark : orchard.drift.light, this.t, this.w, this.h, this.richness)
    this.drawAnimals()
    this.drawFence()
    this.onTrellis(this.back)
    this.drawAim()
    for (const p of this.pieces) if (p.wait <= 0 || p.y < this.rows) this.drawPiece(p)
    this.drawMarks()
    if (this.teach >= 0 && this.lesson < GOAL && !this.aiming) this.drawGoal()
    if (this.glow) this.drawGlow(this.glow)
    this.onTrellis(this.front)
    if (l.pull) this.drawPulls()
    if (this.purpose === "home" && lanterns > 0) this.drawLanterns(Math.min(21, lanterns))
    this.drawFinish()
    this.drawHand()
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    for (const q of this.gone) {
      g.save()
      g.translate(q.x, q.y)
      g.rotate(q.turn)
      this.sprite(q.kind, 0, 0, q.cell / l.cell)
      g.restore()
    }
    this.fx.draw(g)
    if (this.hint || (this.teach >= 0 && this.lesson >= GOAL)) this.drawPointer()
  }

  /** Lay a painted layer of the trellis, and leave the pen where the trellis is now: it may be on its way. */
  private onTrellis(layer: HTMLCanvasElement): void {
    const { g, dpr } = this
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (!this.from) {
      g.drawImage(layer, 0, 0)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      return
    }
    const now = this.shown()
    const s = now.cell / this.layout.cell
    g.setTransform(s, 0, 0, s, (now.board.x - this.layout.board.x * s) * dpr, (now.board.y - this.layout.board.y * s) * dpr)
    g.drawImage(layer, 0, 0)
    g.transform(dpr, 0, 0, dpr, 0, 0)
  }

  /** The fence the animal stands at in play, sideways. It sinks away for the card. */
  private drawFence(): void {
    if (!this.scene.wide || this.purpose === "home") return
    const gone = this.purpose === "result" ? smooth(this.glide) : this.from?.card ? 1 - smooth(this.glide) : 0
    if (gone >= 1) return
    this.g.setTransform(1, 0, 0, 1, 0, 0)
    this.g.drawImage(this.fence, 0, gone * this.scene.animal.r * 1.2 * this.dpr)
  }

  private sprite(kind: Kind, x: number, y: number, scale: number): void {
    const c = this.sprites.get(kind)
    if (!c) return
    const s = this.layout.cell * 1.2 * scale
    this.g.drawImage(c, x - s / 2, y - s / 2, s, s)
  }

  private drawLanterns(count: number): void {
    const { g } = this
    const { board, cell } = this.layout
    const y0 = board.y + board.h + cell * 0.04
    const dip = cell * 0.16
    // Draped along the foot of the trellis.
    const at = (k: number): [number, number] => [board.x + board.w * k, y0 + Math.abs(Math.sin(Math.PI * 3 * k)) * dip]
    g.strokeStyle = "rgba(70, 44, 26, 0.7)"
    g.lineWidth = 1.5
    g.beginPath()
    for (let i = 0; i <= 36; i++) g.lineTo(...at(i / 36))
    g.stroke()
    const s = clamp(cell * 0.12, 4, 11)
    for (let i = 0; i < count; i++) {
      const [x, y] = at((i + 0.5) / count)
      const sway = this.calm ? 0 : Math.sin(this.t * 1.4 + i * 1.9) * 0.12
      g.save()
      g.translate(x, y)
      g.rotate(sway)
      const glow = g.createRadialGradient(0, s * 1.4, 0, 0, s * 1.4, s * 3)
      glow.addColorStop(0, "rgba(255, 214, 120, 0.65)")
      glow.addColorStop(1, "rgba(255, 200, 100, 0)")
      g.fillStyle = glow
      g.fillRect(-s * 3, -s * 1.6, s * 6, s * 6)
      g.fillStyle = ["#ff9e5e", "#ffd257", "#f28bb0", "#9fd67a"][i % 4] as string
      g.beginPath()
      g.ellipse(0, s * 1.4, s, s * 1.15, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "rgba(255, 252, 225, 0.7)"
      g.beginPath()
      g.ellipse(0, s * 1.4, s * 0.45, s * 0.9, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#6b3f25"
      g.fillRect(-s * 0.45, s * 0.12, s * 0.9, s * 0.25)
      g.fillRect(-s * 0.45, s * 2.42, s * 0.9, s * 0.25)
      g.restore()
    }
  }

  private drawAnimals(): void {
    const { g } = this
    const now = this.shown()
    const { x, y, r } = now.animal
    if (r < 16) return
    const up = this.calm ? 1 : 1 + 2.2 * (this.rise - 1) ** 3 + 1.2 * (this.rise - 1) ** 2
    // Ducking down in one place and coming up in another.
    const k = smooth(this.glide)
    const duck = this.from && now.wide ? (k < 0.5 ? k * 2 : this.climb < 1 ? 1 : 2 - k * 2) : 1 - smooth(clamp(this.climb, 0, 1))
    const drop = ((1 - up) * 3 + duck * 3.8) * r
    const hop = this.calm ? 0 : Math.sin((1 - this.nudge) * Math.PI) * this.nudge * r * 0.16
    const card = now.animal === this.layout.animal ? this.layout.card : null
    g.save()
    if (now.wide || this.purpose === "home") {
      // Behind the fence, the trellis or the card: nothing shows below the ground there.
      g.beginPath()
      g.rect(0, 0, this.w, card ? card.y + 12 : y + r * (now.wide && this.purpose !== "home" ? 3 : RAIL + 0.7))
      g.clip()
    }
    if (this.purpose === "home") {
      const at = ANIMALS.findIndex((a) => a.id === this.who)
      const near = [ANIMALS[(at + 8) % 9], ANIMALS[(at + 1) % 9]] as const
      const spread = Math.min(r * 2.15, this.layout.board.w * 0.36)
      for (const [k, animal] of near.entries()) {
        if (!animal) continue
        const s = k === 0 ? -1 : 1
        const small = r * 0.76
        drawAnimal(g, animal.id, x + s * spread, y + (r - small) * (RAIL + upOf("home")) + drop * 1.3, small, { ...this.pose, mood: animal.id === "nodkin" ? "sleepy" : "calm", lookX: -s * 0.4, t: this.calm ? 0 : this.t + s * 1.3, talk: 0 })
      }
    }
    drawAnimal(g, this.who, x, y + drop - hop, r, this.pose)
    g.restore()
  }

  private center(col: number, row: number): [number, number] {
    const { board, cell } = this.layout
    return [board.x + (col + 0.5) * cell, board.y + board.h - (row + 0.5) * cell]
  }

  private drawPiece(p: Piece): void {
    const { g } = this
    const { cell } = this.layout
    const [x, y] = this.center(p.col + p.dx, p.y)
    const f = this.finish
    let lift = 0
    let faded = false
    let swell = 1
    if (f && f.clock > 0) {
      const i = f.cells.indexOf(p.col * this.rows + p.row)
      if (i < 0) faded = true
      else {
        const t = f.clock - i * STEP
        if (t > 0) {
          if (!this.calm) lift = (t < 0.34 ? Math.sin((t / 0.34) * Math.PI) * 0.22 : Math.max(0, Math.sin(t * 3.4)) * 0.045) * cell
          swell = 1.05
          // Its fruit nod, one after another.
          if (!this.calm && f.dance === "wave" && t > 0.34) lift += Math.max(0, Math.sin(f.clock * 5 - i * 0.9)) * 0.13 * cell
        }
      }
    }
    if (faded) g.globalAlpha = 1 - 0.52 * smooth(clamp((f?.clock ?? 0) / 0.5, 0, 1))
    if (Math.abs(p.squash) < 0.004) this.sprite(p.kind, x, y - lift, swell)
    else {
      g.save()
      g.translate(x, y + cell * 0.44)
      g.scale(1 - p.squash * 0.75, 1 + p.squash)
      this.sprite(p.kind, 0, -cell * 0.44 - lift, swell)
      g.restore()
    }
    g.globalAlpha = 1
  }

  private get canAim(): boolean {
    return this.interactive && this.holder === "mine" && this.pos !== null
  }

  private drawAim(): void {
    const { g, pos } = this
    if (!pos) return
    const { board, cell } = this.layout
    const col = this.hint ? this.hint.col : this.aimCol
    const show = this.hint !== null || (this.canAim && this.aiming)
    if (!show || !this.interactive) return
    const glow = g.createLinearGradient(0, board.y, 0, board.y + board.h)
    glow.addColorStop(0, this.hint ? "rgba(255, 236, 150, 0.5)" : "rgba(255, 246, 214, 0.34)")
    glow.addColorStop(1, "rgba(255, 246, 214, 0.05)")
    g.fillStyle = glow
    g.fillRect(board.x + col * cell + cell * 0.05, board.y - cell * FRAME * 0.4, cell * 0.9, board.h + cell * FRAME * 0.4)
    if (this.keys && !this.hint) {
      g.strokeStyle = "rgba(255, 252, 235, 0.95)"
      g.lineWidth = Math.max(2, cell * 0.05)
      roundRect(g, board.x + col * cell + cell * 0.07, board.y - cell * FRAME * 0.2, cell * 0.86, board.h, cell * 0.2)
      g.stroke()
    }
    // A pale one where it would come to rest.
    const cellAt = pos.landing(col)
    if (cellAt >= 0 && !this.aimPop && !this.hint?.pop && this.holder === "mine") {
      const [x, y] = this.center(col, cellAt % this.rows)
      g.globalAlpha = 0.5
      this.sprite(this.hand === "wild" ? "wild" : "mine", x, y, 0.94)
      g.globalAlpha = 1
    }
  }

  private drawHand(): void {
    if (!this.holder || !this.pos) return
    const { laneY, cell } = this.layout
    const { g } = this
    const kind: Kind = this.holder === "theirs" ? "theirs" : this.hand === "wild" ? "wild" : "mine"
    if (this.holder === "mine" && this.aimPop && this.aiming) return
    const bob = this.calm ? 0 : Math.sin(this.t * 2.6) * cell * 0.035
    const x = this.layout.board.x + (this.handX + 0.5) * cell + Math.sin(this.shake * 22) * this.shake * cell * 0.14
    const grow = this.calm ? 1 : smooth(this.grown) * (1 + Math.sin(this.grown * Math.PI) * 0.14)
    const tilt = this.calm ? 0 : clamp(((this.holder === "theirs" ? this.lookAt : this.aimCol) - this.handX) * 0.22, -0.4, 0.4)
    g.save()
    g.translate(x, laneY + bob)
    g.rotate(tilt)
    this.sprite(kind, 0, 0, grow)
    g.restore()
  }

  private drawPulls(): void {
    const { pos, g } = this
    const strip = this.layout.pull
    if (!pos || !strip) return
    const { cell } = this.layout
    const live = this.interactive && this.holder === "mine"
    for (let c = 0; c < this.cols; c++) {
      const mine = pos.result === -1 && pos.cells[c * this.rows] === this.side + 1
      if (!mine) continue
      const x = strip.x + (c + 0.5) * cell
      const on = live && this.aimPop && this.aiming && this.aimCol === c
      const hinted = this.hint?.pop === true && this.hint.col === c
      const y = strip.y + strip.h * 0.42 + (on ? 5 : 0)
      const r = Math.min(cell * 0.36, strip.h * 0.4, 21)
      g.globalAlpha = live ? 1 : 0.55
      g.strokeStyle = "rgba(240, 214, 160, 0.95)"
      g.lineWidth = Math.max(2, r * 0.18)
      g.beginPath()
      g.moveTo(x, strip.y - 3)
      g.lineTo(x, y - r)
      g.stroke()
      g.fillStyle = on || hinted ? "#ffe9a8" : "#fff6e2"
      g.strokeStyle = "#8a4bc0"
      g.lineWidth = Math.max(2, r * 0.16)
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      g.fillStyle = "#6c37ae"
      g.beginPath()
      g.moveTo(x - r * 0.46, y - r * 0.26)
      g.lineTo(x + r * 0.46, y - r * 0.26)
      g.lineTo(x, y + r * 0.46)
      g.closePath()
      g.fill()
      g.globalAlpha = 1
    }
  }

  /** A ladybird on each place where a row would be finished next. */
  private drawMarks(): void {
    const { g } = this
    const { cell } = this.layout
    for (const [i, m] of this.marks.entries()) {
      const [x, y] = this.center(Math.floor(m.cell / this.rows), m.cell % this.rows)
      const wob = this.calm ? 0 : Math.sin(this.t * 3 + i * 2)
      const s = cell * 0.2
      g.save()
      g.translate(x + wob * cell * 0.03, y)
      const halo = g.createRadialGradient(0, 0, s * 0.4, 0, 0, s * 2.3)
      halo.addColorStop(0, m.mine ? "rgba(200, 255, 170, 0.6)" : "rgba(255, 220, 130, 0.6)")
      halo.addColorStop(1, "rgba(255, 230, 160, 0)")
      g.fillStyle = halo
      g.fillRect(-s * 2.3, -s * 2.3, s * 4.6, s * 4.6)
      // Marked as the fruit are, so no color is needed: yours sits on a blossom, theirs in a ring.
      if (m.mine) blossom(g, 0, 0, s * 2, "#fff3f8", "#ffe3a1")
      else {
        g.strokeStyle = "#fff6dc"
        g.lineWidth = s * 0.34
        g.beginPath()
        g.arc(0, 0, s * 1.78, 0, Math.PI * 2)
        g.stroke()
      }
      g.rotate(wob * 0.16 + (m.mine ? 0.3 : -0.3))
      g.strokeStyle = "#2a1a1a"
      g.lineWidth = s * 0.13
      g.beginPath()
      for (const k of [-0.5, 0.05, 0.6]) {
        g.moveTo(-s * 1.15, k * s)
        g.lineTo(s * 1.15, k * s)
      }
      g.moveTo(-s * 0.2, -s * 1.1)
      g.lineTo(-s * 0.5, -s * 1.5)
      g.moveTo(s * 0.2, -s * 1.1)
      g.lineTo(s * 0.5, -s * 1.5)
      g.stroke()
      g.fillStyle = "#2a1a1a"
      g.beginPath()
      g.arc(0, -s * 0.8, s * 0.48, 0, Math.PI * 2)
      g.fill()
      // Green for a place that is good for you, red for one to mind.
      g.fillStyle = m.mine ? "#6fbf3c" : "#e23b32"
      g.beginPath()
      g.ellipse(0, s * 0.1, s * 0.92, s, 0, 0, Math.PI * 2)
      g.fill()
      g.beginPath()
      g.moveTo(0, -s * 0.9)
      g.lineTo(0, s * 1.08)
      g.stroke()
      g.fillStyle = "#2a1a1a"
      for (const [dx, dy] of [[-0.45, -0.2], [0.45, -0.2], [-0.42, 0.45], [0.42, 0.45]] as const) {
        g.beginPath()
        g.arc(dx * s, dy * s, s * 0.17, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = "rgba(255, 255, 255, 0.55)"
      g.beginPath()
      g.ellipse(-s * 0.36, -s * 0.42, s * 0.2, s * 0.1, -0.6, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
  }

  /** The vine that grows through a finished row. */
  private drawFinish(): void {
    const f = this.finish
    if (!f || f.clock <= 0) return
    const { g } = this
    const { cell } = this.layout
    const { hue } = this.looks().fruit
    const color = f.mine ? hue[0] : hue[1]
    for (const [i, at] of f.cells.entries()) {
      const t = f.clock - i * STEP
      if (t <= 0) continue
      const [x, y] = this.center(Math.floor(at / this.rows), at % this.rows)
      const k = smooth(clamp(t / 0.3, 0, 1))
      g.strokeStyle = "#fffbe8"
      g.lineWidth = cell * 0.075
      g.beginPath()
      g.arc(x, y, cell * 0.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k)
      g.stroke()
      g.strokeStyle = color
      g.lineWidth = cell * 0.035
      g.beginPath()
      g.arc(x, y, cell * 0.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k)
      g.stroke()
      const s = cell * 0.17 * k * (1 + (this.calm ? 0 : Math.sin(f.clock * 3 + i) * 0.06))
      blossom(g, x + cell * 0.31, y - cell * 0.31, s, f.mine ? "#fff3f8" : "#fff6dc", "#ffc845", i + (this.calm ? 0 : Math.sin(f.clock * 1.4 + i) * 0.2))
    }
  }

  /** What the game is about, with no words: four of yours, side by side, and they flower. */
  private drawGoal(): void {
    const { g, pos } = this
    if (!pos) return
    const { n } = pos.rules
    const { cell } = this.layout
    const { hue } = this.looks().fruit
    // Still, for a child who asked for less motion: the row as it ends.
    const t = this.calm ? 2.6 : this.lesson
    const gone = this.calm ? 1 : 1 - smooth(clamp((t - GOAL + 0.45) / 0.45, 0, 1))
    const from = Math.floor((this.cols - n) / 2)
    for (let i = 0; i < n; i++) {
      const since = t - 0.2 - i * 0.32
      if (since <= 0) continue
      const down = smooth(clamp(since / 0.26, 0, 1))
      const [x, y] = this.center(from + i, 0)
      const bloom = smooth(clamp((t - 1.65 - i * STEP) / 0.3, 0, 1))
      const lift = this.calm ? 0 : Math.sin(bloom * Math.PI) * 0.2 * cell
      g.globalAlpha = gone * down * (0.62 + bloom * 0.2)
      this.sprite("mine", x, y - (1 - down) * cell * 1.1 - lift, 0.96)
      if (bloom <= 0) continue
      g.globalAlpha = gone
      for (const [color, width] of [["#fffbe8", 0.08], [hue[0], 0.036]] as const) {
        g.strokeStyle = color
        g.lineWidth = cell * width
        g.beginPath()
        g.arc(x, y, cell * 0.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * bloom)
        g.stroke()
      }
      blossom(g, x + cell * 0.31, y - cell * 0.31, cell * 0.19 * bloom, "#fff3f8", "#ffc845", i)
    }
    g.globalAlpha = 1
  }

  /** The fruit a hint has lit: yours in a round light, theirs in a ring of points. Nothing is said of where to go. */
  private drawGlow(glow: { readonly cells: readonly number[]; readonly mine: boolean }): void {
    const { g } = this
    const { cell } = this.layout
    const beat = this.calm ? 0.5 : (Math.sin(this.t * 4.2) + 1) / 2
    for (const at of glow.cells) {
      const [x, y] = this.center(Math.floor(at / this.rows), at % this.rows)
      const r = cell * (0.46 + beat * 0.05)
      const halo = g.createRadialGradient(x, y, r * 0.92, x, y, r * 1.35)
      // Round the fruit, and never over it.
      halo.addColorStop(0, "rgba(255, 240, 190, 0)")
      halo.addColorStop(0.02, glow.mine ? "rgba(210, 255, 190, 0.8)" : "rgba(255, 214, 120, 0.8)")
      halo.addColorStop(1, "rgba(255, 240, 190, 0)")
      g.fillStyle = halo
      g.fillRect(x - r * 1.4, y - r * 1.4, r * 2.8, r * 2.8)
      g.setLineDash(glow.mine ? [] : [cell * 0.13, cell * 0.1])
      for (const [color, width] of [["#43264f", 0.12], ["#fffbe8", 0.066]] as const) {
        g.strokeStyle = color
        g.lineWidth = cell * width
        g.beginPath()
        g.arc(x, y, r, 0, Math.PI * 2)
        g.stroke()
      }
      g.setLineDash([])
    }
  }

  private drawPointer(): void {
    const { g } = this
    const { cell, board } = this.layout
    const pop = this.hint?.pop === true
    const col = this.hint ? this.hint.col : this.teach
    const tap = this.calm ? 0 : Math.max(0, Math.sin(this.t * 3.4))
    const s = clamp(cell * 0.9, 38, 74)
    const lands = this.hint && !pop ? (this.pos?.landing(col) ?? -1) : -1
    // The hand of someone showing how: on the place a hint speaks of, or half way up.
    const y = pop ? board.y + board.h - cell * 0.4 : lands >= 0 ? this.center(col, lands % this.rows)[1] : board.y + board.h * 0.55
    g.save()
    g.translate(board.x + (col + 0.5) * cell + s * 0.12, y - tap * s * 0.12)
    g.rotate(-0.24)
    if (tap > 0.8) {
      g.strokeStyle = `rgba(255, 255, 255, ${(1 - tap) * 4})`
      g.lineWidth = 3
      g.beginPath()
      g.arc(-s * 0.05, -s * 0.08, s * (0.2 + (1 - tap)), 0, Math.PI * 2)
      g.stroke()
    }
    hand(g, s, "#fffdf6", "#4a2a5e")
    g.restore()
  }

  // ─── Aiming ────────────────────────────────────────────────────────────────

  /** The column under a point, or null outside the trellis. */
  private read(x: number, y: number): { col: number; pop: boolean } | null {
    const { board, cell, laneY, pull } = this.layout
    if (!this.pos) return null
    const slack = cell * 0.6
    const foot = pull ? pull.y + pull.h : board.y + board.h + cell * 0.5
    if (x < board.x - slack || x > board.x + board.w + slack || y < laneY - cell * 1.1 || y > foot) return null
    const col = clamp(Math.floor((x - board.x) / cell), 0, this.cols - 1)
    const pop = pull !== null && y > board.y + board.h + cell * FRAME * 0.5
    // Under a column that is not theirs to pull, a touch does nothing.
    if (pop && this.pos.cells[col * this.rows] !== this.side + 1) return null
    return { col, pop }
  }

  private aim(col: number, pop: boolean): void {
    if (this.aimCol !== col || this.aimPop !== pop) {
      if (this.canAim && this.aiming) this.sound.aim(col)
      this.aimCol = col
      this.aimPop = pop
    }
    this.aiming = true
  }

  private let(col: number, pop: boolean): void {
    const kind = pop ? POP : this.hand === "wild" ? DROP_WILD : DROP
    if (this.hooks.drop(moveOf(col, kind))) return
    this.shake = 1
    this.sound.no()
  }

  private listen(): void {
    const at = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect()
      return this.read(e.clientX - r.left, e.clientY - r.top)
    }
    this.canvas.addEventListener("pointerdown", (e) => {
      if (!this.interactive || (e.pointerType === "mouse" && e.button !== 0)) return
      const to = at(e)
      if (!to) return
      this.keys = false
      this.pointer = e.pointerId
      this.slid = false
      this.downAt = to.col
      try {
        this.canvas.setPointerCapture(e.pointerId)
      } catch (error) {
        console.warn("[plumrow] the pointer could not be held", error)
      }
      this.aim(to.col, to.pop)
      this.handX = this.holder === "mine" ? to.col : this.handX
    })
    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.interactive) return
      const down = this.pointer === e.pointerId
      if (!down && e.pointerType !== "mouse") return
      const to = at(e)
      if (to) {
        this.keys = false
        // A finger that slides has seen where the fruit would go: letting go drops it.
        if (down && to.col !== this.downAt) this.slid = true
        this.aim(to.col, to.pop)
      } else if (this.aiming && !this.keys) this.aiming = false
    })
    const up = (e: PointerEvent, drop: boolean) => {
      if (this.pointer !== e.pointerId) return
      this.pointer = -1
      const to = at(e)
      if (e.pointerType !== "mouse" && to && drop && this.canAim && this.layout.cell < FINGER && !this.slid) {
        const { board, cell } = this.layout
        const was = this.over?.pop === to.pop ? this.over.col : null
        const { col, drop: go } = touched(e.clientX - this.canvas.getBoundingClientRect().left - board.x, cell, this.cols, was)
        this.over = go ? null : { col, pop: to.pop }
        this.aim(col, to.pop)
        this.aiming = !go
        if (go) this.let(col, to.pop)
        return
      }
      if (e.pointerType !== "mouse") {
        this.aiming = false
        this.over = null
      }
      if (drop && to && this.interactive && this.holder === "theirs") {
        // Not their turn yet: the next fruit will hang where they pressed.
        this.aimCol = to.col
        this.aimPop = false
        this.sound.aim(to.col)
      }
      if (!drop || !to || !this.canAim) return
      this.let(to.col, to.pop)
    }
    this.canvas.addEventListener("pointerup", (e) => up(e, true))
    this.canvas.addEventListener("pointercancel", (e) => up(e, false))
    this.canvas.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse" && this.pointer !== e.pointerId && !this.keys) this.aiming = false
    })
  }

  /** Let go of whatever is held: a pause, a menu. */
  release(): void {
    this.pointer = -1
    this.over = null
    this.aiming = false
    this.keys = false
  }

  /** A key in play. True if it was one of these. */
  key(event: KeyboardEvent): boolean {
    if (!this.interactive || !this.pos) return false
    const k = event.key
    // Held, a key steers and does nothing else: one press is one drop.
    if (event.repeat && !steers(k)) return this.uses(k)
    const go = (col: number, pop = false) => {
      this.keys = true
      this.aim(clamp(col, 0, this.cols - 1), pop)
    }
    if (k === "ArrowLeft") go(this.aiming ? this.aimCol - 1 : this.aimCol, this.aimPop)
    else if (k === "ArrowRight") go(this.aiming ? this.aimCol + 1 : this.aimCol, this.aimPop)
    else if (k === "ArrowUp") go(this.aimCol)
    else if (k === "ArrowDown" && this.pulls && !this.aimPop) go(this.aimCol, true)
    else if (/^[1-9]$/.test(k) && Number(k) <= this.cols) {
      go(Number(k) - 1)
      if (this.canAim) this.let(this.aimCol, false)
    } else if (k === "Enter" || k === " " || k === "ArrowDown") {
      const pop = this.aimPop
      go(this.aimCol, pop)
      if (this.canAim) this.let(this.aimCol, pop)
    } else return false
    return true
  }

  /** Whether a key means anything over the trellis. */
  private uses(k: string): boolean {
    return k === "Enter" || k === " " || k === "ArrowDown" || (/^[1-9]$/.test(k) && Number(k) <= this.cols)
  }

  /** Where to tap for a move, on the page: for the checks' scripts. */
  point(move: number): { x: number; y: number } {
    const { board, cell, pull } = this.layout
    const r = this.canvas.getBoundingClientRect()
    const x = r.left + board.x + (colOf(move) + 0.5) * cell
    return kindOf(move) === POP && pull ? { x, y: r.top + pull.y + pull.h * 0.5 } : { x, y: r.top + board.y + board.h * 0.5 }
  }
}
