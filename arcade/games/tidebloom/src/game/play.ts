// The pool in play: drawing, dragging, the keyboard, and every animation.
//
// A piece lifts out of the tray and grows to the pool's size above the
// finger, so the finger never hides it. A ghost shows where it would land and
// the lines it would clear light up. Snapping forgives: the nearest place it
// fits within most of a cell wins. Let go anywhere else and it glides home.
// On a drop the piece lands with a squash, the pool dips, and a clear bursts
// outward from the piece tile by tile, each tile a note.
//
// The pool is mostly still, so it is drawn only when something changes:
// the world and the empty pool are painted once per size, the tiles once per
// move, and only what moves is drawn each frame.

import { BUD, type Outcome, PEARL, SLEEPER } from "../core/board.ts"
import { friendOf, SPECIES, type Species } from "../core/creatures.ts"
import { type Game, type MoveResult, SPROUT_POINTS, starArea, type Over, SWELL_MAX } from "../core/game.ts"
import type { Look } from "../core/levels.ts"
import { CRUST, SHAPES, type Shape } from "../core/shapes.ts"
import { bestMove, type Move } from "../core/solver.ts"
import { type Doze, drawCreature, drawSleeper } from "./creatures-art.ts"
import { Fx, type SplashKind } from "./fx.ts"
import { computeLayout, fingerFor, type Insets, type Layout, liftAt, type Rect, visitorPath } from "./layout.ts"
import { drawBloom, drawBud, drawKelp, drawPearl, paintPool, paintWorld } from "./scenery.ts"
import type { PieceSkin, PoolSkin } from "./skins.ts"
import type { Sound } from "./sound.ts"
import { drawStar } from "./icons.ts"
import type { Words } from "./words.ts"
import { DOWN, LEFT, RIGHT, roundRect, SpriteCache, UP } from "./sprites.ts"

type Ctx = CanvasRenderingContext2D

export type PlayHooks = {
  /** After a placement resolves (save, report, HUD). */
  readonly onMove: (result: MoveResult) => void
  /** Once the last animation of a finished game has played. */
  readonly onOver: (over: Over) => void
  /** Where a freed friend swims to, in CSS pixels (the goal chip, or the cove). */
  readonly flyTarget: () => { x: number; y: number }
  /** A friend arrived. */
  readonly onLanded: () => void
  /** A friend from the child's cove to swim past the pool, if there is one. */
  readonly visitor: () => Species | null
}

export type Looks = { pieces: PieceSkin; pool: PoolSkin; splash: SplashKind }

type Drag = {
  slot: number
  shape: Shape
  pointer: number
  kind: "touch" | "mouse" | "key"
  x: number
  y: number
  startX: number
  startY: number
  moved: boolean
  t: number
  target: { x: number; y: number } | null
}

type Glide = { slot: number; shape: Shape; x: number; y: number; scale: number; t: number; life: number }
type Pop = { x: number; y: number; mat: number; mask: number; hard: boolean; delay: number; life: number; cracked: boolean }
type Squash = { cells: { x: number; y: number; mat: number; mask: number }[]; t: number }

const GLIDE_LIFE = 0.22
const SQUASH_LIFE = 0.24
const POP_LIFE = 0.2
const STAR_LIFE = 0.9
/** With nothing touched the pool still breathes, at this many frames a second. */
const LIFE_FPS = 24
/** Left alone this many seconds, or on a slow device, it breathes at half that: a tablet on a table keeps its battery. */
const DOZE_AFTER = 20
const DOZE_FPS = 12
/** A friend swims past every so many seconds. */
const VISIT_EVERY = 17

const ease = (t: number) => 1 - (1 - t) ** 3
const easeBack = (t: number) => {
  const c = 1.7
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
}

/** Which of a cell's four neighbours share its piece. */
function maskOf(same: (x: number, y: number) => boolean, x: number, y: number): number {
  return (same(x, y - 1) ? UP : 0) | (same(x + 1, y) ? RIGHT : 0) | (same(x, y + 1) ? DOWN : 0) | (same(x - 1, y) ? LEFT : 0)
}

function shapeMask(shape: Shape, x: number, y: number): number {
  if (shape.special) return 0
  const has = (cx: number, cy: number) => cy >= 0 && cy < shape.h && cx >= 0 && cx < shape.w && (((shape.rows[cy] as number) >> cx) & 1) === 1
  return maskOf(has, x, y)
}

export class PlayView {
  game: Game | null = null
  look: Look = "shallows"
  layout: Layout = computeLayout(390, 844, { top: 0, right: 0, bottom: 0, left: 0 }, 8, 8)
  /** Input and the HUD's buttons work. */
  interactive = true
  /** The title's demo: a pilot plays and nothing is kept. */
  demo = false
  /** A teaching pool: a hand shows a good move when the child waits. */
  teach = false
  readonly fx = new Fx()
  calm = false

  private readonly canvas: HTMLCanvasElement
  private readonly g: Ctx
  private readonly sound: Sound
  private readonly hooks: PlayHooks
  private readonly looks: () => Looks
  private readonly sprites = new SpriteCache()
  private dpr = 1
  private width = 1
  private height = 1
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private back: HTMLCanvasElement | null = null
  private layer: HTMLCanvasElement | null = null
  private layerDirty = true
  private dirty = true
  private time = 0
  private drag: Drag | null = null
  private glides: Glide[] = []
  private pops: Pop[] = []
  private squash: Squash | null = null
  private dip = 0
  /** Tray slots washing in: time since dealt, per slot. */
  private dealt = [9, 9, 9]
  private pendingOver: { over: Over; at: number } | null = null
  private busyUntil = 0
  private hintMove: Move | null = null
  private hintUntil = 0
  private idleFor = 0
  private demoAt = 1.2
  private demoFly: { move: Move; t: number; from: { x: number; y: number } } | null = null
  private keySlot: number | null = null
  private keyPos = { x: 0, y: 0 }
  private stress = false
  private stressAt = 0
  private onDemoOver: (() => void) | null = null
  private lifeAt = 0
  private untouched = 0
  /** Rows and columns this drop would clear, while a piece is held over the pool. */
  private lit: Uint16Array | null = null
  /** A friend of the child's going by. */
  private visit: { sp: Species; t: number; life: number; left: boolean; lane: number } | null = null
  private visitIn = 6
  private tideUntil = 0
  /** A sea star just opened. */
  private starEnds = 0
  private star: { x: number; y: number; t: number } | null = null
  private readonly words: Words

  constructor(canvas: HTMLCanvasElement, g: Ctx, sound: Sound, hooks: PlayHooks, looks: () => Looks, words: Words) {
    this.words = words
    this.canvas = canvas
    this.g = g
    this.sound = sound
    this.hooks = hooks
    this.looks = looks
    this.fx.onLand = () => {
      this.hooks.onLanded()
    }
    canvas.addEventListener("pointerdown", (e) => this.pointerDown(e))
    canvas.addEventListener("pointermove", (e) => this.pointerMove(e))
    canvas.addEventListener("pointerup", (e) => this.pointerUp(e))
    canvas.addEventListener("pointercancel", (e) => this.pointerCancel(e))
    canvas.addEventListener("lostpointercapture", (e) => this.pointerCancel(e))
  }

  // ─── Set-up ──────────────────────────────────────────────────────────────

  setGame(game: Game | null, look: Look, options: { teach?: boolean; demo?: boolean; stress?: boolean; onDemoOver?: () => void } = {}): void {
    this.game = game
    this.look = look
    this.teach = options.teach ?? false
    this.demo = options.demo ?? false
    this.stress = options.stress ?? false
    this.onDemoOver = options.onDemoOver ?? null
    this.drag = null
    this.glides = []
    this.pops = []
    this.squash = null
    this.pendingOver = null
    this.hintMove = null
    this.keySlot = null
    this.idleFor = 0
    this.demoAt = 1.2
    this.demoFly = null
    this.busyUntil = 0
    this.tideUntil = 0
    this.pendingNotes = []
    this.pendingFlights = []
    this.pendingSounds = []
    this.pendingSwell = null
    this.visit = null
    this.star = null
    this.starEnds = 0
    this.visitIn = 6
    this.fx.clear()
    this.dealt = [0, 0.06, 0.12]
    this.fitTray()
    this.relayout()
  }

  resize(width: number, height: number, dpr: number, insets: Insets): void {
    this.width = width
    this.height = height
    this.dpr = dpr
    this.insets = insets
    this.relayout()
  }

  /** The look changed (wardrobe): repaint everything. */
  repaint(): void {
    this.sprites.clear()
    this.back = null
    this.layerDirty = true
    this.dirty = true
  }

  private relayout(): void {
    const b = this.game?.board
    this.layout = computeLayout(this.width, this.height, this.insets, b?.w ?? 8, b?.h ?? 8, this.demo ? "title" : "play")
    this.back = null
    this.layerDirty = true
    this.dirty = true
  }

  /** Something outside changed (a pause, a screen): draw again. */
  invalidate(): void {
    this.layerDirty = true
    this.dirty = true
  }

  // ─── Painting the still parts ────────────────────────────────────────────

  private paintBack(): HTMLCanvasElement {
    const c = this.back ?? document.createElement("canvas")
    c.width = Math.max(1, Math.round(this.width * this.dpr))
    c.height = Math.max(1, Math.round(this.height * this.dpr))
    const g = c.getContext("2d")
    if (g) {
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
      paintWorld(g, this.look, this.width, this.height, Math.min(this.width, this.height) / 9)
      if (this.game) paintPool(g, this.game.board, this.layout.board, this.layout.cell, this.looks().pool, this.look)
    }
    this.back = c
    return c
  }

  private paintLayer(skip: ReadonlySet<number>): HTMLCanvasElement {
    const l = this.layout
    const margin = l.cell
    const c = this.layer ?? document.createElement("canvas")
    const w = Math.max(1, Math.round((l.board.w + margin * 2) * this.dpr))
    const h = Math.max(1, Math.round((l.board.h + margin * 2) * this.dpr))
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    const g = c.getContext("2d")
    const game = this.game
    if (!g || !game) return c
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, w, h)
    g.setTransform(this.dpr, 0, 0, this.dpr, margin * this.dpr, margin * this.dpr)
    const b = game.board
    const cell = l.cell
    const looks = this.looks()
    // Blooms and what sleeps on the sand.
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const i = b.index(x, y)
        if (b.bloom[i]) drawBloom(g, x * cell, y * cell, cell, "#ff7fb0", "#ffe0ee")
        if (b.grid.isSolid(x, y) && !skip.has(i)) continue
        const u = b.under[i]
        // Friends and kelp move: they are drawn each frame (drawLife).
        if (u === BUD) drawBud(g, x * cell, y * cell, cell, "#ff6fa8")
        else if (u === PEARL) drawPearl(g, x * cell, y * cell, cell)
      }
    }
    // Shadows, then tiles.
    g.fillStyle = "rgba(10, 40, 50, 0.24)"
    const same = (i: number) => (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.mat[b.index(x, y)] !== 0 && b.pid[b.index(x, y)] === b.pid[i] && (b.pid[i] as number) > 0
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const i = b.index(x, y)
        const mat = b.mat[i] as number
        if (mat === 0 || skip.has(i)) continue
        drawShadowCell(g, x * cell, y * cell, cell, maskOf(same(i), x, y), mat)
      }
    }
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const i = b.index(x, y)
        const mat = b.mat[i] as number
        if (mat === 0 || skip.has(i)) continue
        const mask = mat === CRUST ? 0 : maskOf(same(i), x, y)
        g.drawImage(this.sprites.tile(looks.pieces, mat, mask, cell * this.dpr, b.isHard(x, y)), x * cell, y * cell, cell, cell)
        if (b.under[i] === SLEEPER) {
          const sp = friendOf((b.who[i] as number) - 1)
          if (sp) drawSleeper(g, sp, x * cell, y * cell, cell, looks.pool.sand[1], true)
        } else if (b.under[i] === BUD) {
          g.fillStyle = "rgba(255,120,180,0.9)"
          g.beginPath()
          g.arc(x * cell + cell * 0.8, y * cell + cell * 0.22, cell * 0.09, 0, Math.PI * 2)
          g.fill()
        }
      }
    }
    this.layer = c
    return c
  }

  // ─── The frame ───────────────────────────────────────────────────────────

  /** Whether anything moves: if not, the frame is left as it is. */
  get animating(): boolean {
    return (
      this.drag !== null ||
      this.glides.length > 0 ||
      this.pops.length > 0 ||
      this.squash !== null ||
      this.dip > 0 ||
      this.star !== null ||
      this.fx.busy ||
      this.dealt.some((t) => t < 0.5) ||
      this.hintMove !== null ||
      this.demo ||
      this.stress ||
      this.keySlot !== null ||
      this.pendingOver !== null
    )
  }

  update(dt: number): void {
    this.time += dt
    const game = this.game
    for (let i = 0; i < 3; i++) this.dealt[i] = (this.dealt[i] as number) + dt
    if (this.drag) this.drag.t += dt
    for (const gl of this.glides) gl.t += dt
    this.glides = this.glides.filter((gl) => gl.t < gl.life)
    for (const p of this.pops) {
      const before = p.delay
      p.delay -= dt
      if (before > 0 && p.delay <= 0) this.popNow(p)
    }
    this.pops = this.pops.filter((p) => p.delay > -p.life)
    if (this.squash) {
      this.squash.t += dt
      if (this.squash.t >= SQUASH_LIFE) {
        this.squash = null
        this.layerDirty = true
      }
    }
    if (this.star) {
      this.star.t += dt
      if (this.star.t > STAR_LIFE) this.star = null
    }
    if (this.dip > 0) this.dip = Math.max(0, this.dip - dt)
    this.fx.update(dt, this.layout.cell * 18)
    if (this.hintMove && this.time > this.hintUntil) {
      this.hintMove = null
      this.dirty = true
    }
    if (this.pendingOver && this.time >= this.pendingOver.at && this.pops.length === 0 && !this.fx.busy && this.glides.length === 0) {
      const over = this.pendingOver.over
      this.pendingOver = null
      if (this.demo) this.onDemoOver?.()
      else this.hooks.onOver(over)
    }
    if (this.stress) this.stressStep(dt)
    else if (this.demo) this.demoStep(dt)
    else if (game && this.teach && !game.over && this.interactive) {
      if (this.drag || this.keySlot !== null) this.idleFor = 0
      else this.idleFor += dt
      if (this.idleFor > 2.4 && !this.hintMove && this.time > this.busyUntil) this.showHint(4.5, false)
    }
    this.lifeAt += dt
    this.untouched = this.animating && !this.demo ? 0 : this.untouched + dt
    const every = 1 / (this.untouched > DOZE_AFTER || this.fx.budget < 1 ? DOZE_FPS : LIFE_FPS)
    if (!this.calm && this.lifeAt >= every) {
      this.lifeAt %= every
      this.dirty = true
    }
    this.passBy(dt)
    if (this.animating) this.dirty = true
  }

  /** Now and then someone from the cove swims past. */
  private passBy(dt: number): void {
    if (this.demo || this.stress || this.calm || !this.game) return
    if (this.visit) {
      this.visit.t += dt
      if (this.visit.t >= this.visit.life) {
        this.visit = null
        this.visitIn = VISIT_EVERY * (0.7 + Math.random() * 0.6)
      }
      return
    }
    this.visitIn -= dt
    if (this.visitIn > 0) return
    this.visitIn = VISIT_EVERY
    const sp = this.hooks.visitor()
    if (sp) this.visit = { sp, t: 0, life: 9 + Math.random() * 4, left: Math.random() < 0.5, lane: Math.random() }
  }

  /** Friends still on their way to the counter. */
  get inFlight(): number {
    return this.pendingFlights.length + this.fx.flying
  }

  /** The tide is washing in just now. */
  get tideIn(): boolean {
    return this.time < this.tideUntil
  }

  /** How near a cell's row and column are to full: the gaps left in the nearer one. */
  private gaps(x: number, y: number): number {
    const grid = (this.game as Game).board.grid
    let row = 0
    let col = 0
    for (let k = 0; k < grid.w; k++) if (!grid.isSolid(k, y)) row++
    for (let k = 0; k < grid.h; k++) if (!grid.isSolid(x, k)) col++
    return Math.min(row, col)
  }

  /** What is alive on the sand: friends breathing, stirring, peeking; kelp swaying. */
  private drawLife(g: Ctx): void {
    const game = this.game
    if (!game) return
    const b = game.board
    const { cell, board } = this.layout
    const t = this.calm ? 0 : this.time
    const sand = this.looks().pool.sand[1]
    // Kelp about to take root: a sprout in the very cell. Hold a piece over its quarter of the pool, and it bows.
    const at = game.sprouts.length > 0 ? this.landing() : null
    const over = new Set(at?.shape.cells.map(([cx, cy]) => game.quarterOf({ x: at.target.x + cx, y: at.target.y + cy })))
    for (const c of game.sprouts) {
      const size = cell * (over.has(game.quarterOf(c)) ? 0.34 : 0.56)
      const x = board.x + (c.x + 0.5) * cell
      const y = board.y + (c.y + 0.86) * cell
      g.fillStyle = "rgba(40, 110, 70, 0.22)"
      g.beginPath()
      g.ellipse(x, y, cell * 0.32, cell * 0.12, 0, 0, Math.PI * 2)
      g.fill()
      drawKelp(g, x - size / 2, y - size, size, t === 0 ? 0 : Math.sin(t * 2.6 + c.x + c.y) * 0.16)
    }
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const i = b.index(x, y)
        const px = board.x + x * cell
        const py = board.y + y * cell
        if (b.grid.isKelp(x, y)) drawKelp(g, px, py, cell, t === 0 ? 0 : Math.sin(t * 1.4 + x * 0.7 + y * 0.5) * 0.07)
        if (b.under[i] !== SLEEPER || b.grid.isSolid(x, y)) continue
        const sp = friendOf((b.who[i] as number) - 1)
        if (!sp) continue
        const state: Doze["state"] = this.lit && (((this.lit[y] as number) >> x) & 1) === 1 ? "peeking" : this.gaps(x, y) <= 2 ? "stirring" : "asleep"
        drawSleeper(g, sp, px, py, cell, sand, false, { t, state })
      }
    }
  }

  /** The water around the pool: bubbles rising, and a friend going by, behind the tray. */
  private drawWater(g: Ctx): void {
    if (this.calm || this.stress) return
    const { cell, board } = this.layout
    const rim = cell * 0.35
    g.save()
    // Outside the pool only.
    g.beginPath()
    g.rect(0, 0, this.width, this.height)
    g.rect(board.x - rim, board.y - rim, board.w + rim * 2, board.h + rim * 2)
    g.clip("evenodd")
    g.strokeStyle = "rgba(255, 255, 255, 0.45)"
    for (let k = 0; k < 12; k++) {
      const speed = 0.045 + (k % 4) * 0.012
      const p = (this.time * speed + k * 0.37) % 1
      const x = ((k * 0.618) % 1) * this.width + Math.sin(this.time * 1.2 + k) * cell * 0.14
      const r = cell * (0.05 + (k % 3) * 0.03)
      g.globalAlpha = Math.min(1, p * 8, (1 - p) * 4)
      g.lineWidth = Math.max(1, r * 0.3)
      g.beginPath()
      g.arc(x, this.height * (1 - p), r, 0, Math.PI * 2)
      g.stroke()
    }
    const v = this.visit
    if (v) {
      const p = v.t / v.life
      const path = visitorPath(this.layout, this.width, this.height, v.lane)
      const { r } = path
      const go = v.left ? 1 - p : p
      const x = path.from + go * (path.to - path.from)
      const y = path.y + Math.sin(this.time * 2) * r * 0.2
      g.globalAlpha = 0.6
      g.translate(x, y)
      g.rotate(Math.sin(this.time * 2.4) * 0.1)
      drawCreature(g, v.sp, 0, 0, r, "happy", this.time)
    }
    g.restore()
    g.globalAlpha = 1
  }

  draw(): void {
    if (!this.dirty) return
    this.dirty = false
    const g = this.g
    const l = this.layout
    const dpr = this.dpr
    const back = this.back ?? this.paintBack()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.drawImage(back, 0, 0)
    const game = this.game
    if (!game) return
    const skip = new Set<number>()
    if (this.squash) for (const c of this.squash.cells) skip.add(game.board.index(c.x, c.y))
    if (this.layerDirty || !this.layer) {
      this.paintLayer(skip)
      this.layerDirty = false
    }
    const dipY = this.calm ? 0 : Math.sin((this.dip / 0.25) * Math.PI) * l.cell * 0.05
    const margin = l.cell
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.lit = this.litLines()
    this.drawWater(g)
    g.save()
    g.translate(0, dipY)
    this.drawLife(g)
    g.restore()
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (this.layer) g.drawImage(this.layer, Math.round((l.board.x - margin) * dpr), Math.round((l.board.y - margin + dipY) * dpr))
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.save()
    g.translate(0, dipY)
    this.drawPreview(g)
    this.drawSquash(g)
    this.drawPops(g)
    this.drawHint(g)
    this.drawStars(g)
    g.restore()
    this.drawTray(g)
    this.drawDemoFly(g)
    this.drawDrag(g)
    this.drawKeyPiece(g)
    this.fx.draw(g, this.time)
  }

  private cellRect(x: number, y: number): Rect {
    const l = this.layout
    return { x: l.board.x + x * l.cell, y: l.board.y + y * l.cell, w: l.cell, h: l.cell }
  }

  private tile(g: Ctx, mat: number, mask: number, x: number, y: number, size: number, hard = false): void {
    g.drawImage(this.sprites.tile(this.looks().pieces, mat, mask, size * this.dpr, hard), x, y, size, size)
  }

  private drawShape(g: Ctx, shape: Shape, x: number, y: number, size: number, alpha = 1): void {
    g.globalAlpha = alpha
    if (shape.special === "puffer") {
      drawCreature(g, SPECIES.find((s) => s.key === "puffer") ?? (SPECIES[0] as (typeof SPECIES)[number]), x + size / 2, y + size / 2, size * 0.44, "awake", this.time)
      g.globalAlpha = 1
      return
    }
    for (const [cx, cy] of shape.cells) this.tile(g, shape.material, shapeMask(shape, cx, cy), x + cx * size, y + cy * size, size)
    g.globalAlpha = 1
  }

  /** A piece is in the hand. */
  get holding(): boolean {
    return this.drag !== null
  }

  /** Where the piece in hand would land, if it is over a place it fits. */
  private landing(): { shape: Shape; target: { x: number; y: number } } | null {
    const target = this.drag?.target ?? (this.keySlot !== null && this.keyFits() ? this.keyPos : null)
    const shape = this.drag?.shape ?? (this.keySlot !== null ? SHAPES[this.game?.tray[this.keySlot] ?? -1] : undefined)
    return target && shape ? { shape, target } : null
  }

  /** The cells that landing would clear. */
  private litLines(): Uint16Array | null {
    const at = this.landing()
    if (!this.game || !at) return null
    const grid = this.game.board.grid.clone()
    grid.place(at.shape, at.target.x, at.target.y)
    return grid.cleared
  }

  /** The lines a drop here would clear: lit, with the tiles in them shining. */
  private drawPreview(g: Ctx): void {
    const game = this.game
    const at = this.landing()
    const cleared = this.lit
    if (!game || !at || !cleared) return
    const { shape, target } = at
    const l = this.layout
    // The lines this drop would wash away glow, so a child sees the splash coming.
    const pulse = 0.7 + 0.3 * Math.sin(this.time * 9)
    g.fillStyle = `rgba(255, 252, 215, ${0.5 * pulse})`
    g.strokeStyle = `rgba(255, 255, 255, ${0.95 * pulse})`
    g.lineWidth = Math.max(2, l.cell * 0.06)
    for (let y = 0; y < game.board.h; y++) {
      const row = cleared[y] as number
      for (let x = 0; x < game.board.w; x++) {
        if (!((row >> x) & 1)) continue
        const r = this.cellRect(x, y)
        roundRect(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, l.cell * 0.22)
        g.fill()
        g.stroke()
      }
    }
    // The ghost.
    if (shape.special === "puffer") {
      g.strokeStyle = "rgba(255,255,255,0.85)"
      g.lineWidth = 2
      g.setLineDash([6, 5])
      const r = this.cellRect(Math.max(0, target.x - 1), Math.max(0, target.y - 1))
      const x2 = Math.min(game.board.w - 1, target.x + 1)
      const y2 = Math.min(game.board.h - 1, target.y + 1)
      roundRect(g, r.x + 2, r.y + 2, (x2 - Math.max(0, target.x - 1) + 1) * l.cell - 4, (y2 - Math.max(0, target.y - 1) + 1) * l.cell - 4, l.cell * 0.25)
      g.stroke()
      g.setLineDash([])
    }
    const o = this.cellRect(target.x, target.y)
    this.drawShape(g, shape, o.x, o.y, l.cell, 0.42)
    g.strokeStyle = "rgba(255,255,255,0.9)"
    g.lineWidth = Math.max(1.5, l.cell * 0.05)
    for (const [cx, cy] of shape.cells) {
      const r = this.cellRect(target.x + cx, target.y + cy)
      roundRect(g, r.x + l.cell * 0.08, r.y + l.cell * 0.08, l.cell * 0.84, l.cell * 0.84, l.cell * 0.22)
      g.stroke()
    }
  }

  /** Endless: the halves of a sea star on the pool's edge, where the row and the column were splashed; where the next would open; and one opening. */
  private drawStars(g: Ctx): void {
    const game = this.game
    if (game?.mode !== "endless") return
    const l = this.layout
    const beat = this.calm ? 0 : Math.sin(this.time * 3) * 0.08
    const r = l.cell * (0.27 + beat * 0.3)
    if (game.starRow >= 0) drawStar(g, l.board.x + r * 0.5, this.cellRect(0, game.starRow + 0.5).y, r, beat, true)
    if (game.starCol >= 0) drawStar(g, this.cellRect(game.starCol + 0.5, 0).x, l.board.y + r * 0.5, r, beat, true)
    // A drop here would make the other half: show the water it would wash.
    const at = this.lit && this.landing()
    if (at) {
      const grid = game.board.grid.clone()
      grid.place(at.shape, at.target.x, at.target.y)
      const first = (bits: number) => (bits === 0 ? -1 : 31 - Math.clz32(bits & -bits))
      const row = grid.rowsHit ? first(grid.rowsHit) : game.starRow
      const col = grid.colsHit ? first(grid.colsHit) : game.starCol
      if (row >= 0 && col >= 0 && grid.lines > 0) {
        g.fillStyle = "rgba(255, 214, 120, 0.28)"
        for (const [y, bits] of starArea(game.board, col, row).entries()) {
          for (let x = 0; x < game.board.w; x++) {
            if (!((bits >> x) & 1)) continue
            const c = this.cellRect(x, y)
            roundRect(g, c.x + 2, c.y + 2, c.w - 4, c.h - 4, l.cell * 0.22)
            g.fill()
          }
        }
        const c = this.cellRect(col + 0.5, row + 0.5)
        g.globalAlpha = 0.85
        drawStar(g, c.x, c.y, l.cell * (0.6 + beat), beat)
        g.globalAlpha = 1
      }
    }
    if (this.star) {
      const p = this.star.t / STAR_LIFE
      const c = this.cellRect(this.star.x + 0.5, this.star.y + 0.5)
      g.globalAlpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4
      drawStar(g, c.x, c.y, l.cell * (this.calm ? 1.6 : 0.4 + 2.1 * easeBack(Math.min(1, p / 0.5))), this.calm ? 0 : p * 1.2)
      g.globalAlpha = 1
    }
  }

  private drawSquash(g: Ctx): void {
    const s = this.squash
    if (!s) return
    const l = this.layout
    const p = s.t / SQUASH_LIFE
    const sy = this.calm ? 1 : 1 + Math.sin(p * Math.PI) * -0.12 + (p < 0.3 ? 0.1 * (1 - p / 0.3) : 0)
    const sx = this.calm ? 1 : 2 - sy
    for (const c of s.cells) {
      const r = this.cellRect(c.x, c.y)
      g.save()
      g.translate(r.x + r.w / 2, r.y + r.h)
      g.scale(sx, sy)
      this.tile(g, c.mat, c.mask, -r.w / 2, -r.h, l.cell)
      g.restore()
    }
    g.fillStyle = `rgba(255,255,255,${0.35 * (1 - p)})`
    for (const c of s.cells) {
      const r = this.cellRect(c.x, c.y)
      roundRect(g, r.x + l.cell * 0.06, r.y + l.cell * 0.06, l.cell * 0.88, l.cell * 0.88, l.cell * 0.24)
      g.fill()
    }
  }

  private drawPops(g: Ctx): void {
    const l = this.layout
    for (const p of this.pops) {
      const r = this.cellRect(p.x, p.y)
      if (p.delay > 0) {
        // Waiting its turn: shining brighter as the wave comes.
        this.tile(g, p.mat, p.mask, r.x, r.y, l.cell, p.hard)
        const glow = Math.max(0, 1 - p.delay / 0.18)
        if (glow > 0) {
          g.fillStyle = `rgba(255,255,240,${0.6 * glow})`
          roundRect(g, r.x + l.cell * 0.05, r.y + l.cell * 0.05, l.cell * 0.9, l.cell * 0.9, l.cell * 0.24)
          g.fill()
        }
        continue
      }
      if (p.cracked) continue
      const t = Math.min(1, -p.delay / p.life)
      const s = this.calm ? 1 : 1 + t * 0.35
      g.globalAlpha = 1 - t
      g.save()
      g.translate(r.x + r.w / 2, r.y + r.h / 2)
      g.scale(s, s)
      this.tile(g, p.mat, p.mask, -r.w / 2, -r.h / 2, l.cell, p.hard)
      g.fillStyle = "rgba(255,255,255,0.8)"
      roundRect(g, -r.w / 2 + l.cell * 0.06, -r.h / 2 + l.cell * 0.06, l.cell * 0.88, l.cell * 0.88, l.cell * 0.24)
      g.fill()
      g.restore()
      g.globalAlpha = 1
    }
  }

  private drawHint(g: Ctx): void {
    const game = this.game
    const m = this.hintMove
    if (!game || !m || this.drag) return
    const id = game.tray[m[0]]
    const shape = SHAPES[id ?? -1]
    if (!shape) return
    const l = this.layout
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 6)
    const o = this.cellRect(m[1], m[2])
    this.drawShape(g, shape, o.x, o.y, l.cell, 0.25 + 0.25 * pulse)
    g.strokeStyle = `rgba(255, 250, 200, ${0.6 + 0.4 * pulse})`
    g.lineWidth = Math.max(2, l.cell * 0.07)
    for (const [cx, cy] of shape.cells) {
      const r = this.cellRect(m[1] + cx, m[2] + cy)
      roundRect(g, r.x + l.cell * 0.07, r.y + l.cell * 0.07, l.cell * 0.86, l.cell * 0.86, l.cell * 0.22)
      g.stroke()
    }
    if (this.teach) this.drawHand(g, m, shape)
  }

  /** The teaching hand: from the piece in the tray to where it could go, over and over. */
  private drawHand(g: Ctx, m: Move, shape: Shape): void {
    const l = this.layout
    const slot = l.slots[m[0]]
    if (!slot) return
    const cycle = 2.2
    const t = ((this.time - (this.hintUntil - 4.5)) % cycle) / cycle
    if (t < 0) return
    const from = { x: slot.x + slot.w / 2, y: slot.y + slot.h / 2 }
    const to = this.cellRect(m[1] + shape.w / 2, m[2] + shape.h / 2)
    const p = t < 0.2 ? 0 : t > 0.75 ? 1 : ease((t - 0.2) / 0.55)
    const x = from.x + (to.x - from.x) * p
    const y = from.y + (to.y - from.y) * p
    const alpha = t > 0.85 ? 1 - (t - 0.85) / 0.15 : Math.min(1, t / 0.1)
    if (p > 0 && p < 1) this.drawShape(g, shape, x - (shape.w * l.cell) / 2, y - (shape.h * l.cell) / 2 - l.cell * 0.4, l.cell, 0.6 * alpha)
    const r = Math.max(14, l.cell * 0.42)
    g.globalAlpha = alpha
    g.fillStyle = "rgba(255,255,255,0.95)"
    g.strokeStyle = "rgba(30, 60, 90, 0.85)"
    g.lineWidth = Math.max(2, r * 0.12)
    // A round fingertip with a press ring.
    g.beginPath()
    g.arc(x + r * 0.2, y + r * 0.6, r * 0.55, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.beginPath()
    g.arc(x + r * 0.2, y + r * 0.6, r * (0.75 + 0.15 * Math.sin(this.time * 8)), 0, Math.PI * 2)
    g.strokeStyle = "rgba(255,255,255,0.7)"
    g.stroke()
    g.globalAlpha = 1
  }

  /** The widest and tallest piece of the hand just dealt: the tray's scale holds until the next deal. */
  private trayFit = { w: 3, h: 3 }

  private fitTray(): void {
    const game = this.game
    let w = 2
    let h = 2
    for (const id of game?.tray ?? []) {
      const shape = id === null || id === undefined ? undefined : SHAPES[id]
      if (!shape) continue
      w = Math.max(w, shape.w)
      h = Math.max(h, shape.h)
    }
    this.trayFit = { w, h }
  }

  /**
   * A piece's cell in the tray: as big as its own slot allows, up to most of a
   * pool cell, so small fingers have something to hold. Without a slot: the
   * size that fits every piece in the tray.
   */
  private traySize(slot?: number): number {
    const l = this.layout
    const r = l.slots[slot ?? 0] as Rect
    const id = slot === undefined ? undefined : this.game?.tray[slot]
    const shape = id === null || id === undefined ? undefined : SHAPES[id]
    const fit = shape ? { w: Math.max(2, shape.w), h: Math.max(2, shape.h) } : this.trayFit
    const room = Math.min((r.w - 14) / fit.w, (r.h - 14) / fit.h)
    return Math.max(8, Math.min(l.cell * 0.9, room))
  }

  private slotOrigin(slot: number, shape: Shape, size: number): { x: number; y: number } {
    const r = this.layout.slots[slot] as Rect
    return { x: r.x + (r.w - shape.w * size) / 2, y: r.y + (r.h - shape.h * size) / 2 }
  }

  private drawTray(g: Ctx): void {
    const game = this.game
    if (!game) return
    const l = this.layout
    // The title's pool plays itself: its pieces drop in from above, with no tray.
    if (this.demo) return
    // A shallow dish of light under each piece.
    for (let i = 0; i < 3; i++) {
      const r = l.slots[i] as Rect
      const unit = this.traySize(i)
      const id = game.tray[i]
      const shape = id === null || id === undefined ? undefined : SHAPES[id]
      const fw = Math.max(2, shape?.w ?? 2)
      const fh = Math.max(2, shape?.h ?? 2)
      const rw = Math.min(r.w / 2 - 3, (fw * unit) / 2 + unit * 0.55)
      const rh = Math.min(r.h / 2 - 3, (fh * unit) / 2 + unit * 0.55)
      const cx = r.x + r.w / 2
      const cy = r.y + r.h / 2
      const glow = g.createRadialGradient(cx, cy, 2, cx, cy, Math.max(rw, rh))
      glow.addColorStop(0, "rgba(255, 255, 255, 0.16)")
      glow.addColorStop(1, "rgba(255, 255, 255, 0.05)")
      g.fillStyle = glow
      roundRect(g, cx - rw, cy - rh, rw * 2, rh * 2, unit * 0.9)
      g.fill()
    }
    for (let i = 0; i < 3; i++) {
      const id = game.tray[i]
      if (id === null || id === undefined) continue
      if (this.drag?.slot === i || this.glides.some((gl) => gl.slot === i) || this.demoFly?.move[0] === i) continue
      if (this.keySlot === i) continue
      const shape = SHAPES[id] as Shape
      const fits = game.canPlace(i)
      const size = this.traySize(i)
      const o = this.slotOrigin(i, shape, size)
      const wash = Math.min(1, (this.dealt[i] as number) / 0.35)
      const dx = this.calm ? 0 : (1 - easeBack(Math.max(0, wash))) * l.cell * 2.5
      const hinted = this.hintMove?.[0] === i
      if (hinted) {
        const r = l.slots[i] as Rect
        g.fillStyle = `rgba(255, 250, 200, ${0.2 + 0.15 * Math.sin(this.time * 6)})`
        roundRect(g, r.x + 4, r.y + 4, r.w - 8, r.h - 8, Math.min(r.w, r.h) * 0.18)
        g.fill()
      }
      g.globalAlpha = wash
      this.drawShape(g, shape, o.x + dx, o.y, size, fits ? wash : 0.35 * wash)
      g.globalAlpha = 1
    }
  }

  private drawDrag(g: Ctx): void {
    const d = this.drag
    if (!d) {
      for (const gl of this.glides) {
        const p = easeBack(Math.min(1, gl.t / gl.life))
        const size = this.traySize(gl.slot)
        const home = this.slotOrigin(gl.slot, gl.shape, size)
        const s = gl.scale + (size - gl.scale) * p
        const x = gl.x + (home.x - gl.x) * p
        const y = gl.y + (home.y - gl.y) * p
        this.drawShape(g, gl.shape, x, y, s)
      }
      return
    }
    const l = this.layout
    const grow = ease(Math.min(1, d.t / 0.12))
    const size = this.traySize(d.slot) + (l.cell * 0.96 - this.traySize(d.slot)) * grow
    const { x, y } = this.dragOrigin(d, size)
    // Shadow, then the piece, lifted.
    g.fillStyle = "rgba(0, 20, 40, 0.25)"
    for (const [cx, cy] of d.shape.cells) {
      roundRect(g, x + cx * size + size * 0.12, y + cy * size + size * 0.3, size * 0.86, size * 0.86, size * 0.24)
      g.fill()
    }
    this.drawShape(g, d.shape, x, y, size)
  }

  private drawKeyPiece(g: Ctx): void {
    const game = this.game
    if (!game || this.keySlot === null) return
    const shape = SHAPES[game.tray[this.keySlot] ?? -1]
    if (!shape) return
    const l = this.layout
    const o = this.cellRect(this.keyPos.x, this.keyPos.y)
    const lift = l.cell * 0.18
    g.fillStyle = "rgba(0, 20, 40, 0.25)"
    for (const [cx, cy] of shape.cells) {
      roundRect(g, o.x + cx * l.cell + l.cell * 0.1, o.y + cy * l.cell + l.cell * 0.12, l.cell * 0.86, l.cell * 0.86, l.cell * 0.24)
      g.fill()
    }
    this.drawShape(g, shape, o.x, o.y - lift, l.cell, this.keyFits() ? 0.95 : 0.7)
    if (!this.keyFits()) {
      g.strokeStyle = "rgba(255, 120, 120, 0.95)"
      g.lineWidth = Math.max(2, l.cell * 0.06)
      for (const [cx, cy] of shape.cells) {
        roundRect(g, o.x + cx * l.cell + 3, o.y - lift + cy * l.cell + 3, l.cell - 6, l.cell - 6, l.cell * 0.22)
        g.stroke()
      }
    }
  }

  private drawDemoFly(g: Ctx): void {
    const f = this.demoFly
    const game = this.game
    if (!f || !game) return
    const shape = SHAPES[game.tray[f.move[0]] ?? -1]
    if (!shape) return
    const l = this.layout
    // Dropped in from above, out of the light, settling to its cells.
    const p = ease(Math.min(1, f.t / 0.45))
    const to = this.cellRect(f.move[1], f.move[2])
    const size = l.cell * (1.3 - 0.3 * p)
    const x = to.x - ((size - l.cell) * shape.w) / 2
    const y = to.y - ((size - l.cell) * shape.h) / 2 - (1 - p) * l.cell * 1.6
    this.drawShape(g, shape, x, y, size, Math.min(1, p * 1.6))
  }

  // ─── Moves and their show ────────────────────────────────────────────────

  private commit(slot: number, x: number, y: number): void {
    const game = this.game
    if (!game || game.over) return
    const id = game.tray[slot]
    if (id === null || id === undefined) return
    const result = game.play(slot, x, y)
    this.show(result)
    this.hooks.onMove(result)
  }

  /** Play a move's animations and sounds. */
  private show(result: MoveResult): void {
    const game = this.game
    if (!game) return
    const shape = SHAPES[result.piece] as Shape
    const out = result.outcome
    const b = game.board
    const l = this.layout
    this.hintMove = null
    this.idleFor = 0
    this.dip = this.calm ? 0 : 0.25
    this.sound.place(shape.cells.length, result.x)
    // The new piece squashes as it lands, except tiles that clear at once.
    const removedSet = new Set(out.removed.map((c) => `${c.x},${c.y}`))
    const crackedSet = new Set(out.cracked.map((c) => `${c.x},${c.y}`))
    const placedStill = out.placed.filter((c) => !removedSet.has(`${c.x},${c.y}`))
    if (placedStill.length > 0) {
      const same = (cx: number, cy: number) => out.placed.some((c) => c.x === cx && c.y === cy)
      this.squash = { cells: placedStill.map((c) => ({ x: c.x, y: c.y, mat: shape.material, mask: maskOf(same, c.x, c.y) })), t: 0 }
    }
    const centre = out.puff ?? (out.placed.length > 0 ? { x: out.placed.reduce((s, c) => s + c.x, 0) / out.placed.length, y: out.placed.reduce((s, c) => s + c.y, 0) / out.placed.length } : { x: result.x, y: result.y })
    const cpx = this.cellRect(centre.x + 0.5, centre.y + 0.5)
    this.fx.thud(cpx.x, cpx.y, l.cell)
    if (out.puff) {
      this.sound.puff()
      this.fx.ripple(cpx.x, cpx.y, l.cell * 2.2, "rgba(255,255,255,0.9)", 0.6)
    }

    // Tiles that go: from the piece outward, each in its turn.
    const lineCount = out.rows.length + out.cols.length
    const removedBy = new Map(out.removed.map((c) => [`${c.x},${c.y}`, c]))
    const samePid = (pid: number) => (cx: number, cy: number) => {
      if (cx < 0 || cy < 0 || cx >= b.w || cy >= b.h) return false
      const r = removedBy.get(`${cx},${cy}`)
      if (r) return r.pid === pid && pid > 0
      return b.mat[b.index(cx, cy)] !== 0 && b.pid[b.index(cx, cy)] === pid && pid > 0
    }
    const step = this.calm ? 0.015 : 0.034
    const order = [...out.removed.map((c) => ({ ...c, cracked: false })), ...out.cracked.map((c) => ({ ...c, mat: CRUST, pid: 0, cracked: true }))]
      .map((c) => ({ c, d: Math.abs(c.x - centre.x) + Math.abs(c.y - centre.y) }))
      .sort((a, b2) => a.d - b2.d)
    let last = 0
    order.forEach(({ c, d }, n) => {
      const delay = 0.1 + d * step
      last = Math.max(last, delay)
      const mask = c.mat === CRUST ? 0 : maskOf(samePid(c.pid), c.x, c.y)
      this.pops.push({ x: c.x, y: c.y, mat: c.mat, mask, hard: crackedSet.has(`${c.x},${c.y}`), delay, life: POP_LIFE, cracked: c.cracked })
      // Each tile a note, but never a wall of them.
      if (n < 14 || n % 2 === 0) this.pendingNotes.push({ at: this.time + delay, i: n })
    })
    if (lineCount > 0) {
      this.sound.wash(lineCount)
      const r = this.cellRect(centre.x + 0.5, centre.y)
      const pts = `+${result.clearPoints}`
      // With a sea star to come, the star speaks first and the points of both come after it.
      if (!result.star) this.fx.float(pts, r.x, r.y, "#fff7c2", l.cell * 0.62, false, "points")
      if (lineCount >= 2 && !result.star) {
        const word = this.words.say(lineCount === 2 ? "double" : lineCount === 3 ? "triple" : "huge", {
          cross: out.rows.length > 0 && out.cols.length > 0,
          beside: [out.rows, out.cols].some((l) => l.length === 2 && Math.abs((l[0] as number) - (l[1] as number)) === 1),
        })
        this.fx.float(word, l.board.x + l.board.w / 2, l.board.y + l.board.h * 0.42, "#ffffff", Math.min(l.board.w / 6, l.cell * 1.1), true, "word", l.board.w * 0.92)
      }
    }
    if (result.swellRose && result.swell >= 2) {
      // The swell grows with every clearing move: its word shows from three, one at a time, warmer as it climbs.
      if (result.swell >= 3 && !result.star) {
        const top = result.swell >= SWELL_MAX
        const color = top ? "#ffe27a" : result.swell >= 6 ? "#c6f7ff" : "#9ff7ff"
        this.fx.float(top ? this.words.say("crest") : `Swell ×${result.swell}`, l.board.x + l.board.w / 2, l.board.y + l.board.h * (lineCount >= 2 ? 0.62 : 0.5), color, Math.min(l.board.w / 9, l.cell * 0.7), true, "swell", l.board.w * 0.92)
      }
      this.pendingSwell = { at: this.time + last + 0.1, level: result.swell }
    }

    // Friends wake and swim to the cove; buds bloom; pearls and kelp.
    for (const f of out.freed) {
      const sp = friendOf(f.who)
      if (!sp) continue
      const r = this.cellRect(f.x + 0.5, f.y + 0.5)
      const d = Math.abs(f.x - centre.x) + Math.abs(f.y - centre.y)
      const target = this.hooks.flyTarget()
      this.pendingFlights.push({ at: this.time + 0.1 + d * step + 0.05, sp, x: r.x, y: r.y, tx: target.x, ty: target.y })
    }
    for (const c of out.bloomed) {
      const r = this.cellRect(c.x + 0.5, c.y + 0.5)
      this.fx.ripple(r.x, r.y, l.cell, "rgba(255, 160, 210, 0.9)", 0.7)
      this.pendingSounds.push({ at: this.time + 0.15, play: () => this.sound.bloom() })
    }
    for (const c of out.pearls) {
      const r = this.cellRect(c.x + 0.5, c.y + 0.5)
      this.fx.float("+1", r.x, r.y, "#f4ecff", l.cell * 0.5)
      this.pendingSounds.push({ at: this.time + 0.2, play: () => this.sound.pearl() })
    }
    for (const c of out.kelpCut) {
      const r = this.cellRect(c.x + 0.5, c.y + 0.5)
      this.fx.burst(r.x, r.y, l.cell, "#3fae5a", "petals", 0.6)
      this.pendingSounds.push({ at: this.time + 0.12, play: () => this.sound.kelp() })
    }
    if (out.cracked.length > 0) this.pendingSounds.push({ at: this.time + 0.12, play: () => this.sound.crack() })
    for (const s of result.spawned) {
      const r = this.cellRect(s.x + 0.5, s.y + 0.5)
      this.fx.ripple(r.x, r.y, l.cell * 0.8, "rgba(255,255,255,0.8)", 0.8)
    }
    // Kelp sent away by a piece in its water, and more sprouting where it is quiet.
    for (const c of result.shooed) {
      const r = this.cellRect(c.x + 0.5, c.y + 0.6)
      this.fx.burst(r.x, r.y, l.cell * 0.6, "#3fae5a", "petals", 0.4)
    }
    const first = result.shooed[0]
    if (first && lineCount === 0) {
      const r = this.cellRect(first.x + 0.5, first.y + 0.5)
      this.fx.float(`+${result.shooed.length * SPROUT_POINTS}`, r.x, r.y, "#d6ffd9", l.cell * 0.5, false, "points")
      this.pendingSounds.push({ at: this.time + 0.08, play: () => this.sound.kelp() })
    }
    if (result.dealt) for (const c of game.sprouts) {
      const r = this.cellRect(c.x + 0.5, c.y + 0.7)
      this.fx.ripple(r.x, r.y, l.cell * 0.8, "rgba(120, 220, 140, 0.9)", 0.9)
    }
    // A row and a column: the sea star opens where they cross.
    if (result.star) {
      const star = result.star
      const at = last + 0.25
      const r = this.cellRect(star.x + 0.5, star.y + 0.5)
      this.pendingSounds.push({ at: this.time + at, play: () => {
        this.star = { x: star.x, y: star.y, t: 0 }
        this.fx.ripple(r.x, r.y, l.cell * 2.6, "rgba(255, 214, 120, 0.95)", 0.8)
        this.sound.good("goal")
      } })
      this.starEnds = this.time + at + STAR_LIFE + 0.35
      this.pendingSounds.push({ at: this.starEnds, play: () => this.fx.float(`+${star.points + result.clearPoints}`, r.x, r.y, "#ffe27a", l.cell * 0.7, false, "points") })
      last = Math.max(last, this.showWash(star.outcome, at + 0.1, this.words.say("star"), (c) => Math.hypot(c.x - star.x, c.y - star.y) * 2))
    }
    // Nothing fit: the tide comes in, after the splash has played.
    let at = last + 0.5
    for (const t of result.tide) {
      last = Math.max(last, this.showTide(t, at))
      at = last + 0.3
    }
    this.busyUntil = this.time + last + 0.3
    if (result.dealt) {
      const at = Math.max(0, last - 0.05)
      this.dealt = [-at, -at - 0.06, -at - 0.12]
      this.fitTray()
      this.pendingSounds.push({ at: this.time + at, play: () => this.sound.deal() })
    }
    this.layerDirty = true
    this.dirty = true
    if (result.over) this.pendingOver = { over: result.over, at: this.time + last + (result.over === "won" ? 0.5 : 0.6) }
  }

  private pendingNotes: { at: number; i: number }[] = []
  private pendingFlights: { at: number; sp: Species; x: number; y: number; tx: number; ty: number }[] = []
  private pendingSounds: { at: number; play: () => void }[] = []
  private pendingSwell: { at: number; level: number } | null = null

  private popNow(p: Pop): void {
    const l = this.layout
    const r = this.cellRect(p.x + 0.5, p.y + 0.5)
    const tone = this.looks().pieces.tones[p.mat] ?? this.looks().pieces.tones[1]
    if (p.cracked) {
      this.fx.burst(r.x, r.y, l.cell, "#d8d2c4", "sparkle", 0.4)
      return
    }
    this.fx.burst(r.x, r.y, l.cell, tone?.[1] ?? "#ffffff", this.looks().splash)
  }

  /** Called each frame before drawing: sounds and flights due now. */
  tick(): void {
    const now = this.time
    if (this.pendingNotes.length > 0) {
      const due = this.pendingNotes.filter((n) => n.at <= now)
      if (due.length > 0) {
        const swell = this.game?.swell ?? 1
        for (const n of due) this.sound.burst(n.i, Math.max(1, swell))
        this.pendingNotes = this.pendingNotes.filter((n) => n.at > now)
      }
    }
    if (this.pendingFlights.length > 0) {
      for (const f of this.pendingFlights.filter((x) => x.at <= now)) {
        this.fx.fly(f.sp, f.x, f.y, f.tx, f.ty, this.layout.cell * 0.42)
        this.sound.freed(f.sp.id)
      }
      this.pendingFlights = this.pendingFlights.filter((x) => x.at > now)
    }
    if (this.pendingSounds.length > 0) {
      for (const s of this.pendingSounds.filter((x) => x.at <= now)) s.play()
      this.pendingSounds = this.pendingSounds.filter((x) => x.at > now)
    }
    if (this.pendingSwell && this.pendingSwell.at <= now) {
      this.sound.swell(this.pendingSwell.level)
      this.pendingSwell = null
    }
  }

  /** After an undo or a wave: the board changed under the show. */
  refresh(): void {
    this.pops = []
    this.squash = null
    this.pendingOver = null
    this.pendingNotes = []
    this.pendingFlights = []
    this.pendingSounds = []
    this.pendingSwell = null
    this.hintMove = null
    this.dealt = [0, 0.06, 0.12]
    this.fitTray()
    this.layerDirty = true
    this.dirty = true
  }

  /** Endless: a run goal met. Its words rise over the pool. */
  goalMet(text: string): void {
    // One thing said at a time: a goal met by a sea star waits until the star has gone.
    if (this.time < this.starEnds) {
      this.pendingSounds.push({ at: this.starEnds + 0.6, play: () => this.goalMet(text) })
      return
    }
    const l = this.layout
    this.fx.float(`Goal! ${text}`, l.board.x + l.board.w / 2, l.board.y + l.board.h * 0.22, "#ffe27a", Math.min(l.board.w / 11, l.cell * 0.6), true, "goal", l.board.w * 0.92)
    this.fx.ripple(l.board.x + l.board.w / 2, l.board.y + l.board.h * 0.22, l.cell * 1.6, "rgba(255, 226, 122, 0.9)", 0.7)
    this.dirty = true
  }

  /** A wave (a revive) came in. */
  showWave(out: Outcome): void {
    this.refresh()
    this.busyUntil = this.time + this.showTide(out, 0.05) + 0.3
  }

  /**
   * The tide washes its lines `at` seconds from now: the tiles burst from one
   * side across, and what slept under them wakes. Returns when it is done.
   */
  private showTide(out: Outcome, at: number): number {
    this.tideUntil = this.time + at + 1.4
    this.pendingSounds.push({ at: this.time + at, play: () => this.sound.tide() })
    return this.showWash(out, at, this.words.say(this.game?.mode === "endless" ? "wave" : "tide"), (c) => c.x + c.y * 0.35)
  }

  /** Tiles washed by the sea and not by the hand: they burst in the order `lead` says, under a word. */
  private showWash(out: Outcome, at: number, word: string, lead: (c: { x: number; y: number }) => number): number {
    const l = this.layout
    const cells = [...out.removed.map((c) => ({ ...c, cracked: false })), ...out.cracked.map((c) => ({ ...c, mat: CRUST, pid: 0, cracked: true }))]
    let last = at
    for (const c of cells) {
      const delay = at + lead(c) * 0.03
      last = Math.max(last, delay)
      this.pops.push({ x: c.x, y: c.y, mat: c.mat, mask: 0, hard: c.cracked, delay, life: POP_LIFE, cracked: c.cracked })
    }
    const swept = [...cells, ...out.freed, ...out.bloomed, ...out.pearls]
    this.pendingSounds.push({ at: this.time + at, play: () => this.washNow(swept) })
    this.pendingSounds.push({ at: this.time + at, play: () => this.fx.float(word, l.board.x + l.board.w / 2, l.board.y + l.board.h * 0.42, "#dffbff", Math.min(l.board.w / 8, l.cell * 0.85), true, "word", l.board.w * 0.92) })
    const target = this.hooks.flyTarget()
    for (const f of out.freed) {
      const sp = friendOf(f.who)
      if (!sp) continue
      const r = this.cellRect(f.x + 0.5, f.y + 0.5)
      this.pendingFlights.push({ at: this.time + at + lead(f) * 0.03 + 0.05, sp, x: r.x, y: r.y, tx: target.x, ty: target.y })
    }
    for (const c of out.bloomed) {
      const r = this.cellRect(c.x + 0.5, c.y + 0.5)
      this.pendingSounds.push({ at: this.time + at + 0.1, play: () => {
        this.fx.ripple(r.x, r.y, l.cell, "rgba(255, 160, 210, 0.9)", 0.7)
        this.sound.bloom()
      } })
    }
    for (const c of out.pearls) {
      const r = this.cellRect(c.x + 0.5, c.y + 0.5)
      this.pendingSounds.push({ at: Math.max(this.time + at + 0.15, this.starEnds), play: () => {
        this.fx.float("+1", r.x, r.y, "#f4ecff", l.cell * 0.5)
        this.sound.pearl()
      } })
    }
    for (const c of out.kelpCut) {
      const r = this.cellRect(c.x + 0.5, c.y + 0.5)
      this.pendingSounds.push({ at: this.time + at + 0.1, play: () => {
        this.fx.burst(r.x, r.y, l.cell, "#3fae5a", "petals", 0.6)
        this.sound.kelp()
      } })
    }
    this.layerDirty = true
    this.dirty = true
    return last
  }

  private washNow(cells: readonly { x: number; y: number }[]): void {
    const l = this.layout
    cells.forEach((c, n) => {
      const r = this.cellRect(c.x + 0.5, c.y + 0.5)
      this.pendingSounds.push({
        at: this.time + n * 0.012,
        play: () => {
          this.fx.burst(r.x, r.y, l.cell, "#bff6ff", "bubbles", 0.8)
        },
      })
    })
    this.layerDirty = true
    this.dirty = true
  }

  // ─── Hints ───────────────────────────────────────────────────────────────

  /** Show a good move for a while. Returns false if there is none. */
  showHint(seconds = 3.2, sound = true): boolean {
    const game = this.game
    if (!game || game.over) return false
    const m = bestMove(game)
    if (!m) return false
    this.hintMove = m
    this.hintUntil = this.time + seconds
    if (sound) this.sound.hint()
    this.dirty = true
    return true
  }

  get hinting(): boolean {
    return this.hintMove !== null
  }

  // ─── Pointer ─────────────────────────────────────────────────────────────

  private local(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  private canHandle(): boolean {
    const game = this.game
    return this.interactive && !this.demo && !this.stress && game !== null && !game.over && this.pendingOver === null
  }

  private slotAt(x: number, y: number): number {
    const l = this.layout
    for (let i = 0; i < 3; i++) {
      const r = l.slots[i] as Rect
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i
    }
    return -1
  }

  private pointerDown(e: PointerEvent): void {
    // One piece in the hand: another finger, or a palm on the tray, does not take it.
    if (!this.canHandle() || this.drag) return
    if (e.pointerType === "mouse" && e.button !== 0) return
    const game = this.game as Game
    const p = this.local(e)
    const slot = this.slotAt(p.x, p.y)
    if (slot < 0) return
    const id = game.tray[slot]
    if (id === null || id === undefined || (this.dealt[slot] as number) < 0) return
    e.preventDefault()
    try {
      this.canvas.setPointerCapture(e.pointerId)
    } catch (error) {
      console.warn("[tidebloom] pointer capture was refused", error)
    }
    const shape = SHAPES[id] as Shape
    const touch = e.pointerType !== "mouse"
    this.keySlot = null
    this.drag = {
      slot,
      shape,
      pointer: e.pointerId,
      kind: touch ? "touch" : "mouse",
      x: p.x,
      y: p.y,
      startX: p.x,
      startY: p.y,
      moved: false,
      t: 0,
      target: null,
    }
    this.hintMove = this.teach ? this.hintMove : null
    this.sound.pickup(shape.cells.length)
    this.dirty = true
  }

  private dragOrigin(d: Drag, size: number): { x: number; y: number } {
    // A finger lifts the piece well above itself; a mouse a little.
    const lift = liftAt(this.layout, d.shape.h, d.y, d.kind === "touch") * ease(Math.min(1, d.t / 0.12))
    return { x: d.x - (d.shape.w * size) / 2, y: d.y - lift - (d.shape.h * size) / 2 }
  }

  private findTarget(d: Drag): { x: number; y: number } | null {
    const game = this.game
    if (!game) return null
    const l = this.layout
    const size = l.cell * 0.96
    const o = this.dragOrigin({ ...d, t: 1 }, size)
    // The piece's top-left cell, in pool cells, measured from where it is drawn.
    const gx = (o.x + (d.shape.w * size) / 2 - (d.shape.w * l.cell) / 2 - l.board.x) / l.cell
    const gy = (o.y + (d.shape.h * size) / 2 - (d.shape.h * l.cell) / 2 - l.board.y) / l.cell
    const rx = Math.round(gx)
    const ry = Math.round(gy)
    let best: { x: number; y: number; dist: number } | null = null
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = rx + dx
        const y = ry + dy
        if (!game.fits(d.slot, x, y)) continue
        const dist = Math.hypot(gx - x, gy - y)
        if (!best || dist < best.dist) best = { x, y, dist }
      }
    }
    const prev = d.target
    if (prev && game.fits(d.slot, prev.x, prev.y) && Math.hypot(gx - prev.x, gy - prev.y) < (best?.dist ?? 9) + 0.2 && Math.hypot(gx - prev.x, gy - prev.y) < 0.95) return prev
    return best && best.dist <= 0.8 ? { x: best.x, y: best.y } : null
  }

  private pointerMove(e: PointerEvent): void {
    const d = this.drag
    if (!d || e.pointerId !== d.pointer) return
    e.preventDefault()
    const p = this.local(e)
    d.x = p.x
    d.y = p.y
    if (!d.moved && Math.hypot(p.x - d.startX, p.y - d.startY) > 8) d.moved = true
    const before = d.target
    d.target = d.moved ? this.findTarget(d) : null
    if (d.target && (!before || before.x !== d.target.x || before.y !== d.target.y) && d.kind === "touch") this.sound.aim()
    this.dirty = true
  }

  private pointerUp(e: PointerEvent): void {
    const d = this.drag
    if (!d || e.pointerId !== d.pointer) return
    e.preventDefault()
    this.drag = null
    if (d.moved && d.target && this.game?.fits(d.slot, d.target.x, d.target.y)) {
      this.commit(d.slot, d.target.x, d.target.y)
      return
    }
    this.glideHome(d)
  }

  private pointerCancel(e: PointerEvent): void {
    const d = this.drag
    if (!d || e.pointerId !== d.pointer) return
    this.drag = null
    this.glideHome(d)
  }

  private glideHome(d: Drag): void {
    const l = this.layout
    const size = this.traySize(d.slot) + (l.cell * 0.96 - this.traySize(d.slot)) * ease(Math.min(1, d.t / 0.12))
    const o = this.dragOrigin(d, size)
    this.glides.push({ slot: d.slot, shape: d.shape, x: o.x, y: o.y, scale: size, t: 0, life: GLIDE_LIFE })
    if (d.moved) this.sound.back()
    this.dirty = true
  }

  /** Where a finger (or a mouse) must let go for the piece in `slot` to land at x, y: the checks drag with it. */
  aim(slot: number, x: number, y: number, touch: boolean): { from: { x: number; y: number }; to: { x: number; y: number } } | null {
    const id = this.game?.tray[slot]
    const shape = id === null || id === undefined ? undefined : SHAPES[id]
    if (!shape) return null
    const l = this.layout
    const r = l.slots[slot] as Rect
    const cx = l.board.x + (x + shape.w / 2) * l.cell
    const cy = l.board.y + (y + shape.h / 2) * l.cell
    return { from: { x: r.x + r.w / 2, y: r.y + r.h / 2 }, to: { x: cx, y: fingerFor(l, shape.h, cy, touch) } }
  }

  /** Where the piece in hand would land if it were let go now. */
  get held(): { x: number; y: number } | null {
    return this.drag?.target ?? null
  }

  /** For each row of the pool, a piece in the tray that can fill a cell of it now, and the drag that takes it there: the checks try them all with a finger. */
  rows(): { row: number; x: number; y: number; drag: { from: { x: number; y: number }; to: { x: number; y: number } } }[] {
    const game = this.game
    if (!game) return []
    const list: ReturnType<PlayView["rows"]> = []
    for (let row = 0; row < game.board.h; row++) {
      for (const [slot, id] of game.tray.entries()) {
        const shape = SHAPES[id ?? -1]
        const at = shape && game.board.grid.placements(shape).find((p) => p >> 4 <= row && row < (p >> 4) + shape.h && (p >> 4 === row || (p >> 4) + shape.h === game.board.h))
        const drag = at === undefined ? null : this.aim(slot, at & 15, at >> 4, true)
        if (at === undefined || !drag) continue
        list.push({ row, x: at & 15, y: at >> 4, drag })
        break
      }
    }
    return list
  }

  /** Place a piece from outside, as a drop would (the checks' pilot). */
  place(slot: number, x: number, y: number): boolean {
    if (!this.canHandle() || !this.game?.fits(slot, x, y)) return false
    this.release()
    this.commit(slot, x, y)
    return true
  }

  /** Drop whatever is held (a pause, a screen change). */
  release(): void {
    if (this.drag) {
      const d = this.drag
      this.drag = null
      this.glideHome(d)
    }
    this.keySlot = null
  }

  // ─── Keyboard ────────────────────────────────────────────────────────────

  private keyFits(): boolean {
    return this.keySlot !== null && (this.game?.fits(this.keySlot, this.keyPos.x, this.keyPos.y) ?? false)
  }

  private selectKey(slot: number): void {
    const game = this.game
    if (!game) return
    const id = game.tray[slot]
    if (id === null || id === undefined) return
    const shape = SHAPES[id] as Shape
    this.keySlot = slot
    // Start where it fits nearest the middle.
    const b = game.board
    let best = { x: Math.max(0, Math.floor((b.w - shape.w) / 2)), y: Math.max(0, Math.floor((b.h - shape.h) / 2)), d: 1e9 }
    for (const p of b.grid.placements(shape)) {
      const x = p & 15
      const y = p >> 4
      const d = Math.hypot(x + shape.w / 2 - b.w / 2, y + shape.h / 2 - b.h / 2)
      if (d < best.d) best = { x, y, d }
    }
    this.keyPos = { x: best.x, y: best.y }
    this.sound.pickup(shape.cells.length)
    this.dirty = true
  }

  /** A key in play. Returns true if it was used. */
  key(e: KeyboardEvent): boolean {
    if (!this.canHandle() || this.drag) return false
    // Held down, Space or Enter is one press: a key left down must not play the game.
    if (e.repeat && (e.key === " " || e.key === "Enter")) return true
    const game = this.game as Game
    const firstFree = () => [0, 1, 2].find((i) => game.tray[i] !== null && game.canPlace(i)) ?? [0, 1, 2].find((i) => game.tray[i] !== null) ?? -1
    if (e.key === "1" || e.key === "2" || e.key === "3") {
      const slot = Number(e.key) - 1
      if (game.tray[slot] === null) return true
      this.selectKey(slot)
      return true
    }
    if (e.key === "Escape" && this.keySlot !== null) {
      this.keySlot = null
      this.sound.back()
      this.dirty = true
      return true
    }
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }
    const move = arrows[e.key]
    if (move) {
      if (this.keySlot === null) {
        const slot = firstFree()
        if (slot >= 0) this.selectKey(slot)
        return true
      }
      const shape = SHAPES[game.tray[this.keySlot] ?? -1]
      if (!shape) return true
      this.keyPos = {
        x: Math.max(0, Math.min(game.board.w - shape.w, this.keyPos.x + move[0])),
        y: Math.max(0, Math.min(game.board.h - shape.h, this.keyPos.y + move[1])),
      }
      this.sound.aim()
      this.dirty = true
      return true
    }
    if (e.key === "Tab" && this.keySlot !== null) {
      // Next piece in the tray.
      for (let k = 1; k <= 3; k++) {
        const slot = (this.keySlot + (e.shiftKey ? 3 - k : k)) % 3
        if (game.tray[slot] !== null) {
          this.selectKey(slot)
          break
        }
      }
      return true
    }
    if (e.key === " " || e.key === "Enter") {
      if (this.keySlot === null) {
        const slot = firstFree()
        if (slot >= 0) this.selectKey(slot)
        return true
      }
      if (this.keyFits()) {
        const slot = this.keySlot
        this.keySlot = null
        this.commit(slot, this.keyPos.x, this.keyPos.y)
      } else this.sound.back()
      return true
    }
    return false
  }

  // ─── The title's pilot and the stress load ───────────────────────────────

  private demoStep(dt: number): void {
    const game = this.game
    if (!game || game.over || this.pendingOver) return
    if (this.demoFly) {
      this.demoFly.t += dt
      if (this.demoFly.t >= 0.45) {
        const m = this.demoFly.move
        this.demoFly = null
        if (game.fits(m[0], m[1], m[2])) this.show(game.play(m[0], m[1], m[2], false))
      }
      return
    }
    this.demoAt -= dt
    if (this.demoAt > 0 || this.time < this.busyUntil) return
    this.demoAt = 1.15
    const m = bestMove(game)
    if (!m) return
    const shape = SHAPES[game.tray[m[0]] ?? -1]
    if (!shape) return
    this.demoFly = { move: m, t: 0, from: this.slotOrigin(m[0], shape, this.traySize(m[0])) }
  }

  /**
   * The heaviest representative load: the whole pool filled but for a
   * cross, and a sea star dropped into it, so three rows and three columns
   * burst at once, over and over.
   */
  private stressStep(dt: number): void {
    const game = this.game
    if (!game) return
    this.stressAt -= dt
    if (this.stressAt > 0) return
    this.stressAt = 0.5
    const b = game.board
    const star = SHAPES.find((s) => s.name === "star") as Shape
    const cx = 1 + Math.floor(Math.random() * (b.w - 3))
    const cy = 1 + Math.floor(Math.random() * (b.h - 3))
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const inStar = star.cells.some(([sx, sy]) => cx - 1 + sx === x && cy - 1 + sy === y)
        if (!inStar && !b.grid.isSolid(x, y) && !b.grid.isRock(x, y)) b.setTile(x, y, 1 + ((x + y) % 6), 1 + ((x * 3 + y) % 9))
        if (inStar) b.setUnder(x, y, (x + y) % 3 === 0 ? SLEEPER : 0, (x * 7 + y) % SPECIES.length)
      }
    }
    // Empty the cross so the star fits, then drop it in.
    for (const [sx, sy] of star.cells) {
      const x = cx - 1 + sx
      const y = cy - 1 + sy
      const i = b.index(x, y)
      b.mat[i] = 0
      b.pid[i] = 0
      b.grid.solid[y] = (b.grid.solid[y] as number) & ~(1 << x)
    }
    game.tray = [star.id, star.id, star.id]
    game.over = null
    this.show(game.play(0, cx - 1, cy - 1, false))
    game.over = null
    this.pendingOver = null
  }
}

function drawShadowCell(g: Ctx, x: number, y: number, c: number, mask: number, mat: number): void {
  const inset = c * 0.06
  const r = c * 0.26
  if (mat === 7) {
    g.beginPath()
    g.ellipse(x + c * 0.54, y + c * 0.62, c * 0.4, c * 0.36, 0, 0, Math.PI * 2)
    g.fill()
    return
  }
  const left = mask & LEFT ? 0 : inset
  const right = mask & RIGHT ? 0 : inset
  const top = mask & UP ? 0 : inset
  const bottom = mask & DOWN ? 0 : inset
  roundRect(g, x + left + c * 0.04, y + top + c * 0.09, c - left - right, c - top - bottom, mask === 0 ? r : r * 0.4)
  g.fill()
}
