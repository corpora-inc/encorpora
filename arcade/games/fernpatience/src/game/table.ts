// The table in play: every card's place, how it gets there, and the hand that
// moves it.
//
// The rules are always ahead of the picture. A move changes the game at once;
// the cards then glide to where they already are, and a new touch reads where
// they are going, so a fast player never waits and never misses.
//
// A press lifts the card in the same frame. Let go without moving and it is a
// tap: the card goes to its best place. Move and it is a drag: the card stays
// under the finger, the ones on it follow with a little give, every place it
// can go is lit, and letting go anywhere near one, or a flick toward one, is
// enough. Anywhere else, it glides home.

import type { Game } from "../core/game.ts"
import type { Guest } from "../core/guests.ts"
import type { Lit } from "../core/help.ts"
import { CELL, canMove, countOf, DIG, DRAW, fromOf, HOME, leadOf, liftable, move, type State, suitOf, toOf, WASTE } from "../core/rules.ts"
import { tapMove } from "../core/tap.ts"
import { type Variant, variant } from "../core/variants.ts"
import { Burr } from "./burr.ts"
import { cardRadius, cardShape, type Deck, makeDeck, paintCard, RANK_SIZE } from "./faces.ts"
import { dropGoal, type Goal } from "./drop.ts"
import { drawThing, FLOURISH_SECONDS, type FlourishKind, pose } from "./flourish.ts"
import { drawGuest } from "./guests-art.ts"
import { ballAt, caughtAt, ROLL_SECONDS, rollPose, SHAKES, STANDS } from "./roll.ts"
import { columnOffsets, type Insets, type Layout, layoutFor, type Rect } from "./layout.ts"
import { paintSlot, paintTable, tone } from "./scenery.ts"
import type { Sound } from "./sound.ts"
import { drawSuit, type G, INK, litInk, RANK_NAMES, roundRect, SUIT_NAMES } from "./suits.ts"

const STOCK = 20
/** Seconds a guest takes to come or go, and when it goes. */
const COMES = 1.1
const STAYS = 15
/** Seconds the cards that can be moved stay lit. */
const GLOWS = 4.2

/** Two taps on one spot closer than this are one wish: nobody has seen the card underneath yet. */
const DOUBLE_TAP = 420

type Card = {
  x: number
  y: number
  vx: number
  vy: number
  tx: number
  ty: number
  face: number
  tface: number
  /** Seconds before it sets off. */
  wait: number
  /** How fast it glides: higher is quicker. */
  pull: number
  place: number
  /** Its place in its pile, from the base. */
  at: number
  /** Set off as the nth: later flights are drawn over earlier ones. */
  flight: number
  shake: number
}

type Held = {
  readonly from: number
  readonly n: number
  readonly cards: readonly number[]
  /** Where on the lead card the finger took it. */
  readonly gx: number
  readonly gy: number
  readonly sx: number
  readonly sy: number
  readonly touch: boolean
  readonly since: number
  x: number
  y: number
  vx: number
  vy: number
  last: number
  dragging: boolean
  /** The second tap of a double tap, unless it becomes a drag. */
  readonly echo: boolean
  /** What is left of the way from where the card was (in flight, or under the finger) to where the hand has it. */
  ox: number
  oy: number
  rise: number
  readonly goals: readonly number[]
  over: number
}

type Bit = { x: number; y: number; vx: number; vy: number; life: number; size: number; color: string; turn: number; spin: number; kind: "leaf" | "spark" }
type Mote = { x: number; y: number; a: number; s: number }

export type Hint = { readonly move: number; t: number; readonly loops: number }

export type TableEvents = {
  /** A move the hand asks for. True when it was made. */
  readonly play: (m: number) => boolean
  readonly tickle: () => void
  readonly touch: () => void
  /** Nothing to do for that card. */
  readonly refuse: () => void
  /** A card was let go on a pile that will not take it. */
  readonly misfit: (card: number, on: number) => void
}

export type Looks = { readonly back: string; readonly table: string; readonly hat: string }

export class TableView {
  layout: Layout
  readonly burr = new Burr()
  calm = false
  dark = true
  /** Whether the game shows a clock of its own. */
  clocked = false
  interactive = false
  /** The keyboard's place: shown only once a key has been used. */
  keys = false
  private cursor = { place: 0, n: 1 }
  private chosen: { from: number; n: number; goals: number[]; at: number } | null = null
  private game: Game | null = null
  private shown: State | null = null
  private patience: Variant = variant("classic")
  private cards: Card[] = []
  private readonly canvas: HTMLCanvasElement
  private readonly g: G
  private readonly sound: Sound
  private readonly on: TableEvents
  private readonly looks: () => Looks
  private deck: Deck | null = null
  private scene: HTMLCanvasElement | null = null
  private dpr = 1
  private W = 1
  private H = 1
  private inset: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private held: Held | null = null
  private pointer = -1
  private flights = 1
  private bits: Bit[] = []
  private motes: Mote[] = []
  private hint: Hint | null = null
  /** Cards that can be moved, lit all together: a hint that leaves the choice. */
  private lit: { readonly cards: readonly Lit[]; t: number } | null = null
  private pair: { place: number; t: number } | null = null
  private ribbons = [0, 0, 0, 0]
  private lastTap = { t: -1e9, x: 0, y: 0 }
  private clock = 0
  private flourish: { kind: FlourishKind | "roll"; seed: number; t: number; done: () => void; sung: number; caught: readonly number[]; stood: boolean } | null = null
  private guest: { who: Guest; t: number; hop: number } | null = null
  private title: { rect: Rect; art: HTMLCanvasElement[]; t: number } | null = null
  private stressing = 0
  /** Set when something changed that a still frame must show. */
  private stale = true

  constructor(canvas: HTMLCanvasElement, g: G, sound: Sound, on: TableEvents, looks: () => Looks, first: Layout) {
    this.canvas = canvas
    this.g = g
    this.sound = sound
    this.on = on
    this.looks = looks
    this.layout = first
    canvas.addEventListener("pointerdown", (e) => this.press(e))
    canvas.addEventListener("pointermove", (e) => this.drag(e))
    canvas.addEventListener("pointerup", (e) => this.lift(e))
    canvas.addEventListener("pointercancel", (e) => {
      if (e.pointerId === this.pointer) this.release()
    })
    canvas.addEventListener("lostpointercapture", (e) => {
      if (e.pointerId === this.pointer) this.release()
    })
  }

  // ─── Size and looks ────────────────────────────────────────────────────────

  resize(W: number, H: number, dpr: number, inset: Insets): void {
    this.W = W
    this.H = H
    this.dpr = dpr
    this.inset = inset
    this.canvas.width = Math.max(1, Math.round(W * dpr))
    this.canvas.height = Math.max(1, Math.round(H * dpr))
    this.release()
    this.refit()
  }

  /** Lay out and paint again: a new size, a new patience, new looks, day or dusk. */
  refit(): void {
    // After a win the table is bare, and is laid out for the patience that lay on it.
    if (this.game) this.patience = this.game.state.v
    this.layout = layoutFor(this.W, this.H, this.inset, this.patience, this.clocked)
    const { back, table, hat } = this.looks()
    this.burr.hat = hat
    const l = this.layout
    this.deck = makeDeck(l.w, l.h, l.index, this.dpr, back, this.dark)
    const scene = document.createElement("canvas")
    scene.width = this.canvas.width
    scene.height = this.canvas.height
    const g = scene.getContext("2d", { alpha: false })
    if (!g) throw new Error("fernpatience: no 2D canvas for the table")
    g.scale(this.dpr, this.dpr)
    const wide = !l.side || this.title !== null
    const b = this.title ? { x: 0, y: this.H * 0.8, w: this.W, h: this.H * 0.2 } : l.burr
    paintTable(g, this.W, this.H, table, this.dark, wide ? { x: 0, y: b.y + b.h * 0.42, w: this.W, h: this.H - b.y - b.h * 0.42, wide: true } : { x: b.x, y: b.y + b.h * 0.6, w: b.w, h: this.H - b.y - b.h * 0.6, wide: false })
    if (this.game && !this.title) this.paintSlots(g)
    this.scene = scene
    if (this.title) this.makeTitle(this.title.rect)
    this.motes = Array.from({ length: this.calm ? 0 : 16 }, (_, i) => ({ x: ((i * 0.618) % 1) * this.W, y: ((i * 0.377) % 1) * this.H, a: i * 1.9, s: 0.6 + (i % 4) * 0.25 }))
    this.place(true)
    this.stale = true
  }

  private paintSlots(g: G): void {
    const l = this.layout
    const v = (this.game as Game).state.v
    const r = cardRadius(l.w)
    for (const c of l.cols) paintSlot(g, c.x, c.y, l.w, l.h, r, "column", -1, this.dark)
    for (const [i, h] of l.homes.entries()) paintSlot(g, h.x, h.y, l.w, l.h, r, "home", v.family === "spider" ? -1 : i, this.dark)
    for (const c of l.cells) paintSlot(g, c.x, c.y, l.w, l.h, r, "cell", -1, this.dark)
    if (l.stock) paintSlot(g, l.stock.x, l.stock.y, l.w, l.h, r, v.draw > 0 ? "stock" : "column", -1, this.dark)
  }

  // ─── The game on the table ─────────────────────────────────────────────────

  /** Put a game on the table. A fresh one is dealt out card by card. */
  setGame(game: Game | null, deal: boolean): void {
    this.title = null
    this.flourish = null
    this.held = null
    this.pointer = -1
    this.hint = null
    this.lit = null
    this.pair = null
    this.chosen = null
    this.guest = null
    this.burr.carrying = false
    this.bits = []
    this.game = game
    this.shown = null
    if (!game) return
    this.layout = layoutFor(this.W, this.H, this.inset, game.state.v, this.clocked)
    this.ribbons = game.state.home.map((n) => (n === 13 ? 1 : 0))
    this.cursor = { place: 0, n: 1 }
    const l = this.layout
    const from = l.stock ?? { x: this.W / 2 - l.w / 2, y: -l.h * 1.4, w: l.w, h: l.h }
    this.cards = Array.from({ length: 52 }, () => ({ x: from.x, y: from.y, vx: 0, vy: 0, tx: from.x, ty: from.y, face: 0, tface: 0, wait: 0, pull: 26, place: STOCK, at: 0, flight: 0, shake: 0 }))
    this.refit()
    if (deal && !this.calm) {
      // Row by row, as a hand would.
      const s = game.state
      let i = 0
      const rows = Math.max(...s.cols.map((c) => c.length))
      for (let row = 0; row < rows; row++)
        for (const col of s.cols) {
          const id = col[row]
          if (id === undefined) continue
          const c = this.cards[id] as Card
          c.x = from.x
          c.y = from.y
          c.face = 0
          c.wait = 0.05 + i * 0.016
          c.pull = 17
          c.flight = this.flights++
          i++
        }
      this.sound.around()
    }
    this.stale = true
  }

  /** The game changed: every card sets off for its place. */
  sync(pull = 25, stagger = 0): void {
    // Changed by something other than this hand (undo, the draw key, a second finger): what it holds may be another card now.
    if (this.held) this.release()
    this.place(false, pull, stagger)
    this.stale = true
  }

  private place(now: boolean, pull = 25, stagger = 0): void {
    const game = this.game
    if (!game || this.cards.length === 0) return
    const s = game.state
    const l = this.layout
    let k = 0
    const go = (id: number, place: number, at: number, x: number, y: number, face: number) => {
      const c = this.cards[id] as Card
      if (now) {
        c.x = c.tx = x
        c.y = c.ty = y
        c.vx = c.vy = 0
        c.face = c.tface = face
        c.wait = 0
        c.place = place
        c.at = at
        return
      }
      if (c.place !== place || Math.abs(c.tx - x) + Math.abs(c.ty - y) > 0.5) {
        c.pull = pull
        if (c.place !== place) {
          c.flight = this.flights++
          c.wait = stagger * k++
        }
      }
      c.tx = x
      c.ty = y
      c.tface = face
      c.place = place
      c.at = at
    }
    s.cols.forEach((col, i) => {
      const spot = l.cols[i] as { x: number; y: number }
      const off = columnOffsets(l, col.length, s.down[i] as number)
      for (const [j, id] of col.entries()) go(id, i, j, spot.x, spot.y + (off[j] as number), j >= (s.down[i] as number) ? 1 : 0)
    })
    if (l.stock) {
      const { x, y } = l.stock
      for (const [j, id] of s.stock.entries()) go(id, STOCK, j, x, y - Math.min(3, Math.floor(j / 8)) * 1.2, 0)
    }
    if (l.waste) {
      const { x, y } = l.waste
      for (const [j, id] of s.waste.entries()) go(id, WASTE, j, x - Math.min(2, s.waste.length - 1 - j) * l.fan, y, 1)
    }
    s.cells.forEach((id, i) => {
      const r = l.cells[i]
      if (id >= 0 && r) go(id, CELL + i, 0, r.x, r.y, 1)
    })
    for (let i = 0; i < 4; i++) {
      const r = l.homes[i] as Rect
      if (s.v.family === "spider") for (const [j, id] of (s.runs[i] ?? []).entries()) go(id, HOME + i, j, r.x, r.y, 1)
      else for (let rank = 0; rank < (s.home[i] as number); rank++) go(i * 13 + rank, HOME + i, rank, r.x, r.y, 1)
    }
    this.shown = s
  }

  /** Every card where it belongs, now: nothing will move again. */
  rest(): void {
    this.release()
    this.place(true)
    for (const c of this.cards) c.shake = 0
    this.bits = []
    this.stale = true
  }

  /** Whether cards are still on their way. */
  get moving(): boolean {
    return this.cards.some((c) => c.wait > 0 || Math.abs(c.x - c.tx) + Math.abs(c.y - c.ty) > 1)
  }

  get holding(): boolean {
    return this.held !== null || this.chosen !== null
  }

  get flourishing(): boolean {
    return this.flourish !== null
  }

  /** A suit or a run is home: tie its ribbon. `nth`: how many there are now, each with a shower of its own. */
  tie(i: number, nth = 1): void {
    const r = this.layout.homes[i]
    if (!r) return
    const [x, y] = [r.x + r.w / 2, r.y + r.h / 2]
    if (nth !== 2) this.burst(x, y, 10 + nth * 4, "spark", nth === 3 ? litInk(i) : "#ffe08a")
    if (nth !== 1) this.burst(x, y, 8 + nth * 3, "leaf", litInk(i))
  }

  /** A card landed at home. */
  puff(suit: number): void {
    const r = this.layout.homes[suit]
    if (r) this.burst(r.x + r.w / 2, r.y + r.h / 2, 5, "leaf", litInk(suit))
  }

  private burst(x: number, y: number, n: number, kind: Bit["kind"], color: string): void {
    if (this.calm) return
    for (let i = 0; i < n && this.bits.length < 120; i++) {
      const a = (i / n) * Math.PI * 2 + this.clock * 3
      const v = 60 + ((i * 53) % 90)
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.7 + ((i * 29) % 30) / 100, size: this.layout.w * (0.05 + ((i * 17) % 5) / 90), color, turn: a, spin: 4 - ((i * 31) % 8), kind })
    }
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  private rectOf(place: number): Rect | null {
    const l = this.layout
    const s = this.game?.state
    if (!s) return null
    if (place < WASTE) {
      const c = l.cols[place]
      const col = s.cols[place]
      if (!c || !col) return null
      const off = columnOffsets(l, col.length, s.down[place] as number)
      return { x: c.x, y: c.y + (off[off.length - 1] ?? 0), w: l.w, h: l.h }
    }
    if (place === WASTE) return l.waste
    if (place < HOME) return l.cells[place - CELL] ?? null
    if (place < HOME + 4) return l.homes[place - HOME] ?? null
    return l.stock
  }

  /** What lies at a point: a place, and how many cards a lift there takes. */
  pick(x: number, y: number): { place: number; n: number } | null {
    const l = this.layout
    const s = this.game?.state
    if (!s) return null
    const m = Math.max(l.gap / 2, 3)
    const near = (r: Rect | null, extra = m) => r !== null && x >= r.x - m && x <= r.x + r.w + m && y >= r.y - extra && y <= r.y + r.h + extra
    if (near(l.stock)) return { place: STOCK, n: 1 }
    if (l.waste && near({ x: l.waste.x - Math.min(2, Math.max(0, s.waste.length - 1)) * l.fan, y: l.waste.y, w: l.w + Math.min(2, Math.max(0, s.waste.length - 1)) * l.fan, h: l.h })) return { place: WASTE, n: 1 }
    for (const [i, r] of l.cells.entries()) if (near(r)) return { place: CELL + i, n: 1 }
    for (const [i, r] of l.homes.entries()) if (near(r)) return { place: HOME + i, n: 1 }
    for (const [i, c] of l.cols.entries()) {
      if (x < c.x - m || x > c.x + l.w + m || y < c.y - m) continue
      const col = s.cols[i] as number[]
      if (col.length === 0) return y <= c.y + l.h + m ? { place: i, n: 0 } : null
      const off = columnOffsets(l, col.length, s.down[i] as number)
      if (y > c.y + (off[off.length - 1] as number) + l.h + l.w * 0.45) return null
      let j = col.length - 1
      while (j > 0 && y < c.y + (off[j] as number)) j--
      return { place: i, n: col.length - j }
    }
    return null
  }

  private point(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  private press(e: PointerEvent): void {
    if (!this.interactive || !this.game || this.held || (e.pointerType === "mouse" && e.button !== 0)) return
    const { x, y } = this.point(e)
    this.keys = false
    this.chosen = null
    this.on.touch()
    const b = this.layout.burr
    if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h + 8) {
      if (this.guest && this.guest.hop <= 0) this.guest.hop = 1
      this.on.tickle()
      return
    }
    const hit = this.pick(x, y)
    if (!hit) return
    const now = performance.now()
    // The second tap of a double tap would send off the card that was under the first. It may still be the start of a drag.
    const echo = now - this.lastTap.t < DOUBLE_TAP && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 22
    if (hit.place === STOCK) {
      this.hint = null
      this.lit = null
      this.on.play(DRAW)
      return
    }
    const s = this.game.state
    const cards = this.lifted(s, hit.place, hit.n)
    if (!cards) {
      if (!echo && hit.n > 0 && hit.place < WASTE) this.refuse((s.cols[hit.place] as number[])[(s.cols[hit.place] as number[]).length - hit.n] as number)
      return
    }
    const lead = this.cards[cards[0] as number] as Card
    this.pointer = e.pointerId
    try {
      this.canvas.setPointerCapture(e.pointerId)
    } catch (error) {
      console.warn("[fernpatience] the pointer could not be held", error)
    }
    const goals: number[] = []
    for (let to = 0; to < HOME + 4; to++) if (to !== WASTE && canMove(s, move(hit.place, to, hit.n))) goals.push(to)
    this.held = {
      from: hit.place,
      n: hit.n,
      cards,
      gx: x - lead.tx,
      gy: y - lead.ty,
      sx: x,
      sy: y,
      touch: e.pointerType !== "mouse",
      since: now,
      x,
      y,
      vx: 0,
      vy: 0,
      last: now,
      dragging: false,
      echo,
      ox: lead.x - lead.tx,
      oy: lead.y - lead.ty,
      rise: 0,
      goals,
      over: -1,
    }
    this.hint = null
    this.lit = null
    this.stale = true
  }

  /** The cards a lift takes, or null where that lift is not one. */
  private lifted(s: State, place: number, n: number): number[] | null {
    if (n < 1 || leadOf(s, place, n) < 0) return null
    if (place >= WASTE) return [leadOf(s, place)]
    if (n > liftable(s, place)) return null
    const col = s.cols[place] as number[]
    return col.slice(col.length - n)
  }

  private drag(e: PointerEvent): void {
    const h = this.held
    if (!h || e.pointerId !== this.pointer) return
    const { x, y } = this.point(e)
    const now = performance.now()
    const dt = Math.max(1, now - h.last) / 1000
    const k = Math.min(1, dt * 22)
    h.vx += ((x - h.x) / dt - h.vx) * k
    h.vy += ((y - h.y) / dt - h.vy) * k
    h.x = x
    h.y = y
    h.last = now
    if (!h.dragging && Math.hypot(x - h.sx, y - h.sy) > (h.touch ? 8 : 5)) {
      h.dragging = true
      // The few pixels that made it a drag are caught up smoothly, not jumped.
      h.ox -= x - h.sx
      h.oy -= y - h.sy
      this.sound.lift(h.n)
    }
    if (h.dragging) {
      h.over = this.goalAt(h)
      this.burr.watch((x - (this.layout.burr.x + this.layout.burr.w / 2)) / (this.W * 0.4), (y - this.layout.burr.y) / (this.H * 0.5))
    }
    this.stale = true
  }

  /** The lift's lead card, where the finger has it. */
  private leadAt(h: Held): { x: number; y: number } {
    // A finger covers what it holds: on a touch screen the card rides a little higher.
    return { x: h.x - h.gx, y: h.y - h.gy - (h.touch && h.dragging ? this.riseOf() : 0) }
  }

  private riseOf(): number {
    return Math.min(16, this.layout.h * 0.14)
  }

  /** The place a drop would go to now. */
  private goalAt(h: Held): number {
    const l = this.layout
    const goals: Goal[] = []
    for (const to of h.goals) {
      const r = this.rectOf(to)
      if (!r) continue
      const col = to < WASTE ? l.cols[to] : null
      goals.push({ to, x: r.x, top: col ? col.y : r.y, foot: col ? r.y + l.h * 1.35 : r.y + r.h })
    }
    // A finger that has stopped is not throwing.
    const still = performance.now() - h.last > 60
    return dropGoal({ ...this.leadAt(h), w: l.w, h: l.h, gap: l.gap, fx: h.x, fy: h.y, vx: still ? 0 : h.vx, vy: still ? 0 : h.vy }, goals)
  }

  private lift(e: PointerEvent): void {
    const h = this.held
    if (!h || e.pointerId !== this.pointer) return
    this.drag(e)
    this.held = null
    this.pointer = -1
    this.burr.watch(null)
    if (h.dragging) {
      // Let go over its own column: a change of mind.
      const own = this.pick(h.x, h.y)
      const to = this.goalAt(h)
      if (to >= 0 && !(own && own.place === h.from && h.from < WASTE && Math.abs(this.leadAt(h).x - (this.layout.cols[h.from]?.x ?? 0)) < this.layout.w * 0.4) && this.on.play(move(h.from, to, h.n))) return
      this.sound.back()
      if (to < 0 && own && own.place !== h.from && own.place < WASTE) {
        const col = this.game?.state.cols[own.place] ?? []
        if (col.length > 0) this.on.misfit(h.cards[0] as number, col[col.length - 1] as number)
      }
      for (const id of h.cards) {
        const c = this.cards[id] as Card
        c.pull = 21
        c.flight = this.flights++
      }
      this.stale = true
      return
    }
    this.stale = true
    if (h.echo) return
    this.lastTap = { t: performance.now(), x: h.sx, y: h.sy }
    this.tap(h.from, h.n)
  }

  private tap(from: number, n: number): void {
    const s = this.game?.state
    if (!s) return
    const m = tapMove(s, from, n)
    if (m !== null && this.on.play(m)) return
    this.lastTap.t = -1e9
    this.refuse(leadOf(s, from, n))
  }

  /** It cannot go anywhere: a small shake of the head. */
  private refuse(id: number): void {
    const c = this.cards[id]
    if (c) c.shake = 1
    this.sound.no()
    this.on.refuse()
    this.stale = true
  }

  /** Let go of whatever is held: it glides home. */
  release(): void {
    if (this.held) for (const id of this.held.cards) (this.cards[id] as Card).flight = this.flights++
    this.held = null
    this.pointer = -1
    this.chosen = null
    this.burr.watch(null)
    this.stale = true
  }

  // ─── Keys ──────────────────────────────────────────────────────────────────

  /** A key. True when the table used it. */
  key(e: KeyboardEvent): boolean {
    const s = this.game?.state
    if (!this.interactive || !s) return false
    const arrows: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const dir = arrows[e.key]
    const enter = e.key === "Enter"
    const space = e.key === " "
    if (!dir && !enter && !space && !(e.key === "Escape" && this.chosen)) return false
    this.stale = true
    this.on.touch()
    if (!this.keys) {
      this.keys = true
      this.release()
      if (dir) return true
    }
    this.hint = null
    this.lit = null
    if (this.chosen) {
      const c = this.chosen
      if (dir) {
        const step = dir[0] + dir[1]
        c.at = (c.at + step + c.goals.length) % c.goals.length
      } else if (enter || space) {
        this.chosen = null
        const to = c.goals[c.at] as number
        if (this.on.play(move(c.from, to, c.n))) this.cursor = { place: to, n: 1 }
      } else this.chosen = null
      return true
    }
    if (dir) {
      this.walk(s, dir)
      return true
    }
    const { place, n } = this.cursor
    if (place === STOCK) {
      this.on.play(DRAW)
      return true
    }
    if (space) {
      this.tap(place, n)
      this.cursor.n = 1
      return true
    }
    const cards = this.lifted(s, place, n)
    const goals: number[] = []
    if (cards) for (let to = 0; to < HOME + 4; to++) if (to !== WASTE && canMove(s, move(place, to, n))) goals.push(to)
    // Left to right, as they stand.
    goals.sort((a, b) => (this.rectOf(a)?.x ?? 0) - (this.rectOf(b)?.x ?? 0) || a - b)
    if (goals.length === 0) this.refuse(leadOf(s, place, n))
    else {
      this.chosen = { from: place, n, goals, at: 0 }
      this.sound.lift(n)
    }
    return true
  }

  private walk(s: State, [dx, dy]: readonly [number, number]): void {
    const at = this.cursor
    if (dy !== 0 && at.place < WASTE) {
      const most = liftable(s, at.place)
      const n = at.n - dy
      if (n >= 1 && n <= most) {
        at.n = n
        this.sound.click()
        return
      }
    }
    const here = this.rectOf(at.place)
    if (!here) return
    const l = this.layout
    const places = [...l.cols.keys(), ...(l.waste ? [WASTE] : []), ...l.cells.map((_, i) => CELL + i), ...l.homes.map((_, i) => HOME + i), ...(l.stock ? [STOCK] : [])]
    let best = -1
    let near = 1e9
    for (const p of places) {
      if (p === at.place) continue
      const r = this.rectOf(p) as Rect
      // Columns stand on one line for the arrows, however long they are.
      const y = p < WASTE ? (l.cols[p] as { y: number }).y : r.y
      const y0 = at.place < WASTE ? (l.cols[at.place] as { y: number }).y : here.y
      const ax = r.x - here.x
      const ay = y - y0
      const along = ax * dx + ay * dy
      if (along < 4) continue
      const off = Math.abs(ax * dy) + Math.abs(ay * dx)
      const far = along + off * 2.5
      if (far < near) {
        near = far
        best = p
      }
    }
    if (best >= 0) {
      this.cursor = { place: best, n: 1 }
      this.sound.click()
    }
  }

  /** What the keyboard is on, for a screen reader. */
  spoken(): string {
    const s = this.game?.state
    if (!s) return "Fernpatience"
    const { place, n } = this.cursor
    if (place === STOCK) return `Stock, ${s.stock.length} cards`
    const id = leadOf(s, place, Math.max(1, n))
    const where = place < WASTE ? `column ${place + 1}` : place === WASTE ? "turned pile" : place < HOME ? `burrow ${place - CELL + 1}` : "home"
    if (id < 0) return `Empty ${where}`
    return `${RANK_NAMES[id % 13]} of ${SUIT_NAMES[suitOf(s.v, id)]}${n > 1 ? ` and ${n - 1} more` : ""}, ${where}`
  }

  // ─── Hints ─────────────────────────────────────────────────────────────────

  /** Light every card that can be moved. */
  showLit(cards: readonly Lit[]): void {
    this.hint = null
    this.lit = { cards, t: 0 }
    this.stale = true
  }

  showHint(m: number | null, loops = 2): void {
    this.lit = null
    this.hint = m === null ? null : { move: m, t: 0, loops }
    this.stale = true
    if (m === null) return
    const r = this.rectOf(m < 0 ? STOCK : fromOf(m))
    if (r) this.burr.watch((r.x + r.w / 2 - (this.layout.burr.x + this.layout.burr.w / 2)) / (this.W * 0.4), -1)
  }

  private pairRun = 1

  /** Light the two cards that met at the end of a column, each in the warmth of its suit. */
  showPair(place: number, run: number): void {
    this.pairRun = run
    this.pair = { place, t: 0 }
    this.stale = true
  }

  get hinting(): boolean {
    return this.hint !== null || this.lit !== null
  }

  // ─── The flourish and the title ────────────────────────────────────────────

  startFlourish(kind: FlourishKind | "roll", seed: number, done: () => void): void {
    this.release()
    this.guest = null
    this.burr.carrying = false
    this.hint = null
    this.lit = null
    this.flourish = { kind, seed, t: 0, done, sung: 0, caught: kind === "roll" ? this.cards.map((_, i) => caughtAt(i, this.W, this.H)) : [], stood: false }
    for (const c of this.cards) {
      c.x = c.tx
      c.y = c.ty
      c.wait = 0
    }
  }

  endFlourish(): void {
    const f = this.flourish
    if (!f) return
    this.flourish = null
    this.cards = []
    this.game = null
    this.stale = true
    f.done()
  }

  /** The hand on the title closes and opens, over and over, while something is waited for. */
  shuffleTitle(): void {
    this.shuffling = true
    this.sound.around()
  }
  private shuffling = false

  // ─── A guest on Burr's back ────────────────────────────────────────────────

  /** Someone comes, sits a while and goes. */
  welcome(who: Guest): void {
    this.guest = { who, t: 0, hop: 0 }
    this.burr.carrying = true
    this.burr.do("look")
    this.sound.guest(who.id, who.flies)
  }

  private get guestSize(): number {
    return Math.max(30, this.layout.burr.h * 0.56)
  }

  /** How far a guest stands over Burr's spot: words go above it. */
  get headroom(): number {
    return this.guest ? this.guestSize * 0.62 : 0
  }

  get hosting(): boolean {
    return this.guest !== null
  }

  private drawGuest(g: G, behind: boolean): void {
    const v = this.guest
    // One on foot climbs up from behind, then sits on top.
    if (!v || behind !== (!v.who.flies && (v.t < COMES || v.t > STAYS))) return
    const b = this.layout.burr
    const tall = b.h * 0.94
    const size = this.guestSize
    const inn = Math.min(1, v.t / COMES)
    const out = Math.max(0, Math.min(1, (v.t - STAYS) / COMES))
    const k = Math.min(inn, 1 - out)
    const e = k * k * (3 - 2 * k)
    const seat = { x: b.x + b.w / 2 + tall * 0.12, y: b.y + b.h - tall * ((v.who.flies ? 0.76 : 0.8) + this.burr.lift) - Math.abs(Math.sin(v.hop * Math.PI)) * size * 0.5 }
    g.save()
    if (this.calm) {
      g.globalAlpha = k
      drawGuest(g, v.who.shape, seat.x, seat.y, size, 0)
    } else if (v.who.flies) {
      const side = out > 0 ? -1 : 1
      const far = 1 - e
      drawGuest(g, v.who.shape, seat.x + side * far * this.W * 0.6, seat.y - Math.sin(e * Math.PI) * size - far * size * 2 + Math.sin(v.t * 9) * far * 8, size, v.t)
    } else drawGuest(g, v.who.shape, seat.x, seat.y + (1 - e) * tall * 0.62, size, v.t)
    g.restore()
  }

  /** The title's picture: a hand of cards and Burr, in this part of the screen. */
  setTitle(rect: Rect): void {
    this.game = null
    this.cards = []
    this.flourish = null
    this.interactive = false
    this.shuffling = false
    this.title = { rect, art: [], t: this.title?.t ?? 0 }
    this.refit()
  }

  private makeTitle(rect: Rect): void {
    if (!this.title) return
    const w = Math.min(rect.w * 0.36, rect.h * 0.46, 220)
    const h = w * 1.42
    this.title.rect = rect
    this.title.art = ([[0, 0], [1, 10], [3, 12], [2, 11], [1, 6]] as const).map(([suit, rank]) => {
      const c = document.createElement("canvas")
      const pad = 12
      c.width = (w + pad * 2) * this.dpr
      c.height = (h + pad * 2) * this.dpr
      const g = c.getContext("2d")
      if (g) {
        g.scale(this.dpr, this.dpr)
        g.translate(pad, pad)
        g.save()
        g.shadowColor = "rgba(0,0,0,0.4)"
        g.shadowBlur = 9 * this.dpr
        g.shadowOffsetY = 3 * this.dpr
        g.fillStyle = "#fff"
        cardShape(g, suit, w, h)
        g.fill()
        g.restore()
        paintCard(g, suit, rank, w, h, RANK_SIZE(w), this.dark)
      }
      c.style.width = `${w + pad * 2}px`
      return c
    })
  }

  private drawTitle(g: G): void {
    const t = this.title
    if (!t || t.art.length === 0) return
    const { x, w, h } = t.rect
    const cw = (t.art[0] as HTMLCanvasElement).width / this.dpr
    const ch = (t.art[0] as HTMLCanvasElement).height / this.dpr
    // Upright, the hand sits in the middle of its room; sideways, on the ground.
    const y = t.rect.y - (this.H > this.W ? Math.max(0, h - ch * 1.95) * 0.4 : 0)
    const px = x + w / 2
    const py = y + h * 0.86 + ch * 0.35
    const open = this.shuffling && !this.calm ? 0.55 + 0.45 * Math.cos(this.clock * 7) : 1 - Math.exp(-t.t * 5)
    const sway = this.calm ? 0 : Math.sin(t.t * 0.9) * 0.012
    // From the outside in, so the kingfisher in the middle lies on top.
    for (const i of [0, 4, 1, 3, 2]) {
      const c = t.art[i] as HTMLCanvasElement
      const a = (i - 2) * 0.27 * (this.calm ? 1 : open) + sway * (i - 2)
      const lift = this.calm ? 0 : Math.max(0, Math.sin(t.t * 0.8 - i * 0.5)) * 5
      g.save()
      g.translate(px, py)
      g.rotate(a)
      g.drawImage(c, -cw / 2, -ch * 1.32 - lift, cw, ch)
      g.restore()
    }
    this.burr.draw(g, px - cw * 0.52, y + h, Math.min(h * 0.36, cw * 0.78), this.dark)
  }

  // ─── Stress: every card in flight, always ──────────────────────────────────

  stress(): void {
    this.stressing = 0.01
  }

  // ─── Time ──────────────────────────────────────────────────────────────────

  update(dt: number): void {
    this.clock += dt
    this.burr.calm = this.calm
    this.burr.update(dt)
    if (this.title) this.title.t += dt
    if (this.stressing > 0) {
      this.stressing -= dt
      if (this.stressing <= 0) {
        this.stressing = 0.45
        for (const [i, c] of this.cards.entries()) {
          c.tx = ((Math.sin(this.clock * 3 + i * 12.9) + 1) / 2) * (this.W - this.layout.w)
          c.ty = ((Math.cos(this.clock * 2 + i * 7.3) + 1) / 2) * (this.H - this.layout.h)
          c.tface = i % 5 ? 1 : 0
          c.flight = this.flights++
          c.pull = 7
        }
        for (let i = 0; i < 4; i++) this.puff(i)
      }
    }
    const v = this.guest
    if (v) {
      v.t += dt
      v.hop = Math.max(0, v.hop - dt * 2.6)
      if (v.t > STAYS + COMES) {
        this.guest = null
        this.burr.carrying = false
        this.stale = true
      }
    }
    const f = this.flourish
    if (f?.kind === "roll") {
      f.t += dt
      while (f.sung < 52 && f.caught.filter((t) => t <= f.t).length > f.sung) this.sound.caught(f.sung++)
      if (!f.stood && f.t >= STANDS) {
        f.stood = true
        this.burr.do("stretch")
      }
      if (f.t - dt < SHAKES && f.t >= SHAKES) {
        this.burr.do("shake")
        this.sound.around()
      }
      if (f.t >= ROLL_SECONDS) this.endFlourish()
    } else if (f) {
      f.t += this.calm ? dt * 1.7 : dt
      const sing = Math.floor(f.t / 0.13)
      if (sing > f.sung && f.t < 2.1) {
        f.sung = sing
        this.sound.whirl(sing)
      }
      if (f.t >= FLOURISH_SECONDS) this.endFlourish()
    }
    const h = this.held
    if (h && performance.now() - h.last > 60) {
      h.vx *= Math.exp(-dt * 14)
      h.vy *= Math.exp(-dt * 14)
    }
    if (h) {
      const ease = Math.exp(-dt * 26)
      h.ox *= ease
      h.oy *= ease
      h.rise = h.touch && h.dragging ? 1 - (1 - h.rise) * ease : 0
      const p = { x: (h.dragging ? h.x : h.sx) - h.gx + h.ox, y: (h.dragging ? h.y : h.sy) - h.gy + h.oy - h.rise * this.riseOf() }
      const off = this.heldOffsets(h)
      let front = p.x
      h.cards.forEach((id, i) => {
        const c = this.cards[id] as Card
        if (i === 0) {
          c.x = p.x
          c.y = p.y
          c.vx = h.vx
          c.vy = h.vy
        } else {
          // Each card follows the one it lies on, a moment behind.
          this.glide(c, front, p.y + (off[i] as number), this.calm ? 90 : 62 - i * 2, dt)
        }
        front = c.x
        c.wait = 0
      })
    }
    for (const [id, c] of this.cards.entries()) {
      if (c.shake > 0) c.shake = Math.max(0, c.shake - dt * 3.2)
      if (c.wait > 0) {
        c.wait -= dt
        continue
      }
      if (c.face !== c.tface) {
        const step = dt * (this.calm ? 12 : 6.2)
        c.face = c.tface > c.face ? Math.min(c.tface, c.face + step) : Math.max(c.tface, c.face - step)
      }
      if (h?.cards.includes(id)) continue
      this.glide(c, c.tx, c.ty, this.calm ? 46 : c.pull, dt)
    }
    for (const b of this.bits) {
      b.life -= dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.vy += 190 * dt
      b.vx *= 1 - dt * 1.4
      b.turn += b.spin * dt
    }
    if (this.bits.length > 0) this.bits = this.bits.filter((b) => b.life > 0)
    for (const m of this.motes) {
      m.a += dt
      m.x += Math.sin(m.a * 0.7) * 7 * dt
      m.y -= (3 + m.s * 3) * dt
      if (m.y < -10) {
        m.y = this.H + 10
        m.x = ((m.a * 0.618) % 1) * this.W
      }
    }
    const home = this.shown?.home
    if (home) for (let i = 0; i < 4; i++) this.ribbons[i] = home[i] === 13 ? Math.min(1, (this.ribbons[i] as number) + dt * 2.6) : 0
    if (this.lit) {
      this.lit.t += dt
      if (this.lit.t > GLOWS) this.lit = null
    }
    if (this.pair) {
      this.pair.t += dt
      if (this.pair.t > 2.6) this.pair = null
    }
    if (this.hint) {
      this.hint.t += dt
      if (this.hint.t > this.hint.loops * 1.35) {
        this.hint = null
        this.burr.watch(null)
      }
    }
  }

  private heldOffsets(h: Held): number[] {
    const s = this.game?.state
    if (!s || h.from >= WASTE) return [0]
    const col = s.cols[h.from] as number[]
    const off = columnOffsets(this.layout, col.length, s.down[h.from] as number)
    const first = off[col.length - h.n] as number
    return off.slice(col.length - h.n).map((y) => y - first)
  }

  /** Critically damped: quick, no bounce, the same at every frame rate. */
  private glide(c: Card, tx: number, ty: number, pull: number, dt: number): void {
    const e = Math.exp(-pull * dt)
    const dx = c.x - tx
    const dy = c.y - ty
    if (Math.abs(dx) + Math.abs(dy) < 0.05 && Math.abs(c.vx) + Math.abs(c.vy) < 2) {
      c.x = tx
      c.y = ty
      c.vx = c.vy = 0
      return
    }
    const mx = (c.vx + pull * dx) * dt
    const my = (c.vy + pull * dy) * dt
    c.vx = (c.vx - pull * mx) * e
    c.vy = (c.vy - pull * my) * e
    c.x = tx + (dx + mx) * e
    c.y = ty + (dy + my) * e
  }

  // ─── The picture ───────────────────────────────────────────────────────────

  /** Whether anything but the slow life of the place is moving. */
  get lively(): boolean {
    return this.stale || (this.guest !== null && (this.guest.t < COMES || this.guest.t > STAYS || this.guest.hop > 0)) || this.held !== null || this.flourish !== null || this.hint !== null || this.lit !== null || this.pair !== null || this.bits.length > 0 || this.burr.busy || this.stressing > 0 || (this.title !== null && this.title.t < 1.5) || this.cards.some((c) => c.wait > 0 || c.vx !== 0 || c.vy !== 0 || c.face !== c.tface || c.shake > 0)
  }

  draw(): void {
    const g = this.g
    const { dpr } = this
    this.stale = false
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (this.scene) g.drawImage(this.scene, 0, 0)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.drawMotes(g)
    if (this.title) {
      this.drawTitle(g)
      return
    }
    const l = this.layout
    if (this.flourish) {
      if (this.flourish.kind === "roll") {
        this.drawRoll(g, this.flourish)
        return
      }
      this.drawFlourish(g, { kind: this.flourish.kind, t: this.flourish.t, seed: this.flourish.seed })
      this.burr.draw(g, l.burr.x + l.burr.w / 2, l.burr.y + l.burr.h, l.burr.h * 0.94, this.dark)
      return
    }
    this.drawGuest(g, true)
    this.burr.draw(g, l.burr.x + l.burr.w / 2, l.burr.y + l.burr.h, l.burr.h * 0.94, this.dark)
    this.drawGuest(g, false)
    const s = this.game?.state
    if (!s || !this.deck) return
    const held = this.held ? new Set(this.held.cards) : null
    const raised = this.chosen ? new Set(this.lifted(s, this.chosen.from, this.chosen.n)) : null
    const flying: { id: number; c: Card }[] = []
    const still: { id: number; c: Card }[] = []
    const depth = (place: number) => (place === STOCK ? s.stock.length : place === WASTE ? s.waste.length : place >= HOME ? (s.home[place - HOME] as number) : 0)
    for (const [id, c] of this.cards.entries()) {
      if (held?.has(id)) continue
      const away = Math.abs(c.x - c.tx) + Math.abs(c.y - c.ty)
      if (away > 1.5) {
        flying.push({ id, c })
        continue
      }
      // Of a pile, only what can be seen.
      const n = depth(c.place)
      if (n > 0 && c.at < n - (c.place === WASTE ? 4 : c.place === STOCK ? 2 : 2) && !(c.place === STOCK && c.at % 8 === 7)) continue
      still.push({ id, c })
    }
    still.sort((a, b) => a.c.place - b.c.place || a.c.at - b.c.at)
    flying.sort((a, b) => a.c.flight - b.c.flight)
    for (const { id, c } of still) this.drawCard(g, id, c, raised?.has(id) ? -l.w * 0.13 : 0)
    this.drawRibbons(g)
    this.drawGoals(g)
    for (const { id, c } of flying) this.drawCard(g, id, c, 0)
    this.drawHint(g, s)
    this.drawLit(g, s)
    this.drawPair(g, s)
    if (this.held) {
      const h = this.held
      const lead = this.cards[h.cards[0] as number] as Card
      const end = this.cards[h.cards[h.cards.length - 1] as number] as Card
      const pad = this.deck.pad * 3
      g.globalAlpha = 0.9
      g.drawImage(this.deck.lifted, lead.x - pad, lead.y - pad, l.w + pad * 2, l.h + pad * 2 + (end.y - lead.y))
      g.globalAlpha = 1
      for (const id of h.cards) this.drawCard(g, id, this.cards[id] as Card, 0, h.dragging ? 1.035 : h.echo ? 1 : 1.05)
    }
    this.drawBits(g)
    if (this.keys && this.interactive) this.drawCursor(g, s)
  }

  private drawCard(g: G, id: number, c: Card, lift: number, scale = 1): void {
    const deck = this.deck as Deck
    const l = this.layout
    const v = (this.game as Game).state.v
    const sprite = c.face > 0.5 ? deck.face(suitOf(v, id), id % 13) : deck.back
    const pad = deck.pad
    const flip = c.face > 0 && c.face < 1 ? Math.abs(Math.cos(c.face * Math.PI)) : 1
    const turn = this.calm ? 0 : Math.max(-0.13, Math.min(0.13, c.vx / (l.w * 95)))
    const shake = c.shake > 0 ? Math.sin(c.shake * Math.PI * 5) * c.shake * l.w * 0.055 : 0
    if (flip === 1 && Math.abs(turn) < 0.002 && scale === 1) {
      // At rest: on whole pixels, so ranks stay sharp.
      const x = Math.round((c.x + shake - pad) * this.dpr) / this.dpr
      const y = Math.round((c.y + lift - pad) * this.dpr) / this.dpr
      g.drawImage(sprite, x, y, sprite.width / this.dpr, sprite.height / this.dpr)
      return
    }
    g.save()
    g.translate(c.x + l.w / 2 + shake, c.y + l.h / 2 + lift)
    g.rotate(turn)
    g.scale(Math.max(0.03, flip) * scale, scale * (1 + (1 - flip) * 0.05))
    g.drawImage(sprite, -l.w / 2 - pad, -l.h / 2 - pad, sprite.width / this.dpr, sprite.height / this.dpr)
    g.restore()
  }

  /** What a hint is lit with: pale gold at dusk, and by day a deep amber, which shows on a cream card and on moss. */
  private get beacon(): string {
    return this.dark ? "255, 224, 120" : "222, 112, 0"
  }

  private ring(g: G, r: Rect, strength: number, color = "255, 224, 120"): void {
    const q = cardRadius(this.layout.w)
    g.strokeStyle = `rgba(${color}, ${0.28 * strength})`
    g.lineWidth = Math.max(9, this.layout.w * 0.1)
    roundRect(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, q + 2)
    g.stroke()
    g.strokeStyle = `rgba(${color}, ${strength})`
    g.lineWidth = Math.max(3, this.layout.w * 0.036)
    roundRect(g, r.x - 1, r.y - 1, r.w + 2, r.h + 2, q + 1)
    g.stroke()
  }

  private drawGoals(g: G): void {
    const color = this.dark ? "255, 226, 128" : "255, 246, 170"
    if (this.held?.dragging) {
      for (const to of this.held.goals) {
        if (to >= CELL && to < HOME && to !== this.held.over && this.held.goals.some((t) => t >= CELL && t < to)) continue
        const r = this.rectOf(to)
        if (r) this.ring(g, r, to === this.held.over ? 1 : 0.42, color)
      }
    }
    if (this.chosen) {
      this.chosen.goals.forEach((to, i) => {
        const r = this.rectOf(to)
        if (r) this.ring(g, r, i === this.chosen?.at ? 1 : 0.35, color)
      })
    }
  }

  private drawCursor(g: G, s: State): void {
    if (this.chosen) return
    const { place, n } = this.cursor
    const r = this.rectOf(place)
    if (!r) return
    let y = r.y
    if (place < WASTE) {
      const col = s.cols[place] as number[]
      const off = columnOffsets(this.layout, col.length, s.down[place] as number)
      y = (this.layout.cols[place] as { y: number }).y + (off[Math.max(0, col.length - n)] ?? 0)
    }
    this.ring(g, { x: r.x, y, w: r.w, h: r.y + r.h - y }, 1, this.dark ? "140, 236, 255" : "20, 96, 150")
  }

  private drawPair(g: G, s: State): void {
    const p = this.pair
    const col = p ? s.cols[p.place] : undefined
    if (!p || !col || col.length < 2) return
    const glow = this.calm ? 0.9 : Math.min(1, p.t * 5, (2.6 - p.t) * 3) * (0.75 + 0.25 * Math.cos(p.t * 5))
    // The lower card is the one just laid, or the head of the run that was.
    const run = Math.max(1, Math.min(col.length - 1, this.pairRun))
    for (const id of [col[col.length - run - 1] as number, col[col.length - run] as number]) {
      const c = this.cards[id] as Card
      const h = Math.min(this.layout.h, c.at === col.length - 1 ? this.layout.h : ((this.cards[col[c.at + 1] as number] as Card).ty - c.ty) as number)
      this.ring(g, { x: c.x + 2, y: c.y + 2, w: this.layout.w - 4, h: h - 4 }, glow, (suitOf(s.v, id) & 1) === 0 ? "240, 120, 20" : "20, 150, 170")
    }
  }

  private drawHint(g: G, s: State): void {
    const h = this.hint
    if (!h || !this.deck) return
    const l = this.layout
    const q = (h.t % 1.35) / 1.35
    const glow = Math.sin(Math.min(1, q * 1.15) * Math.PI)
    if (h.move === DRAW || h.move === DIG) {
      const r = l.stock
      if (r) this.ring(g, r, 0.25 + glow * 0.75, this.beacon)
      return
    }
    const from = fromOf(h.move)
    const to = toOf(h.move)
    const n = countOf(h.move)
    const cards = this.lifted(s, from, n)
    const b = this.rectOf(to)
    if (!cards || !b) return
    const first = this.cards[cards[0] as number] as Card
    // The ghost lands just where the cards would.
    const lands = to < WASTE && (s.cols[to] as number[]).length > 0
    const top = lands ? (columnOffsets(l, (s.cols[to] as number[]).length + n, s.down[to] as number)[(s.cols[to] as number[]).length] as number) - (b.y - (l.cols[to] as { y: number }).y) : 0
    const each = cards.map((id) => (this.cards[id] as Card).ty - first.ty)
    this.ring(g, { x: first.tx, y: first.ty, w: l.w, h: (this.cards[cards[cards.length - 1] as number] as Card).ty - first.ty + l.h }, 0.3 + glow * 0.7, this.beacon)
    this.ring(g, b, 0.2 + 0.6 * glow, this.beacon)
    if (this.calm) return
    const go = Math.max(0, Math.min(1, (q - 0.12) / 0.6))
    const e = go * go * (3 - 2 * go)
    const x = first.tx + (b.x - first.tx) * e
    const y = first.ty + (b.y + top - first.ty) * e - Math.sin(e * Math.PI) * l.h * 0.12
    g.save()
    g.globalAlpha = 0.86 * Math.min(1, q * 8) * Math.min(1, (1 - q) * 6)
    for (const [i, id] of cards.entries()) {
      const sprite = this.deck.face(suitOf(s.v, id), id % 13)
      g.drawImage(sprite, x - this.deck.pad, y - this.deck.pad + (each[i] as number), sprite.width / this.dpr, sprite.height / this.dpr)
    }
    // Burr's paw shows the way.
    g.translate(x + l.w * 0.66, y + l.h * 0.62)
    g.rotate(-0.4)
    const p = Math.max(20, l.w * 0.44)
    g.fillStyle = "#6b4a33"
    g.beginPath()
    g.ellipse(p * 0.1, p * 0.62, p * 0.27, p * 0.5, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#e8bd92"
    g.beginPath()
    g.ellipse(0, p * 0.16, p * 0.34, p * 0.3, 0, 0, Math.PI * 2)
    for (const [ax, ay] of [[-0.29, -0.08], [-0.1, -0.2], [0.11, -0.2], [0.29, -0.07]] as const) {
      g.moveTo(p * ax + p * 0.1, p * ay)
      g.ellipse(p * ax, p * ay, p * 0.1, p * 0.14, 0, 0, Math.PI * 2)
    }
    g.fill()
    g.fillStyle = "#c9826a"
    g.beginPath()
    g.ellipse(0, p * 0.2, p * 0.15, p * 0.12, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }

  /** All of them at once, breathing together, with nothing to say which. */
  private drawLit(g: G, s: State): void {
    const lit = this.lit
    if (!lit) return
    const l = this.layout
    const glow = Math.min(1, lit.t * 5, (GLOWS - lit.t) * 2) * (this.calm ? 0.9 : 0.72 + 0.28 * Math.cos(lit.t * 4.6))
    for (const { from, n } of lit.cards) {
      if (from === DRAW) {
        if (l.stock) this.ring(g, l.stock, glow, this.beacon)
        continue
      }
      const cards = this.lifted(s, from, n)
      if (!cards) continue
      const first = this.cards[cards[0] as number] as Card
      const last = this.cards[cards[cards.length - 1] as number] as Card
      this.ring(g, { x: first.x, y: first.y, w: l.w, h: last.y - first.y + l.h }, glow, this.beacon)
    }
  }

  private drawRibbons(g: G): void {
    const l = this.layout
    for (let i = 0; i < 4; i++) {
      const t = this.ribbons[i] as number
      const r = l.homes[i]
      if (t <= 0 || !r || !this.game) continue
      const v = this.game.state.v
      const suit = v.family === "spider" ? suitOf(v, this.game.state.runs[i]?.[0] ?? 0) : i
      const e = 1 - (1 - t) ** 3
      const y = r.y + r.h * 0.7
      g.fillStyle = INK[suit] as string
      g.fillRect(r.x + (r.w * (1 - e)) / 2, y - r.w * 0.065, r.w * e, r.w * 0.13)
      g.fillStyle = litInk(suit)
      g.fillRect(r.x + (r.w * (1 - e)) / 2, y - r.w * 0.018, r.w * e, r.w * 0.036)
      g.save()
      g.translate(r.x + r.w / 2, y)
      const pop = t < 1 ? Math.max(0, (t - 0.4) / 0.6) * (1 + Math.sin(t * Math.PI) * 0.4) : 1
      g.scale(pop, pop)
      g.fillStyle = "#fff6dc"
      g.beginPath()
      g.arc(0, 0, r.w * 0.2, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = INK[suit] as string
      g.lineWidth = 1.5
      g.stroke()
      drawSuit(g, suit, 0, 0, r.w * 0.24)
      g.restore()
    }
  }

  private drawBits(g: G): void {
    for (const b of this.bits) {
      g.save()
      g.globalAlpha = Math.min(1, b.life * 2.4)
      g.translate(b.x, b.y)
      g.rotate(b.turn)
      g.fillStyle = b.color
      g.beginPath()
      if (b.kind === "leaf") g.ellipse(0, 0, b.size * 1.3, b.size * 0.6, 0, 0, Math.PI * 2)
      else
        for (let i = 0; i < 8; i++) {
          const r = i % 2 ? b.size * 0.4 : b.size * 1.3
          g.lineTo(Math.cos((i / 8) * Math.PI * 2) * r, Math.sin((i / 8) * Math.PI * 2) * r)
        }
      g.fill()
      g.restore()
    }
  }

  private drawMotes(g: G): void {
    if (this.motes.length === 0) return
    const c = tone(this.looks().table, this.dark).mote
    for (const m of this.motes) {
      const a = (0.5 + 0.5 * Math.sin(m.a * 1.7)) * (this.dark ? 0.75 : 0.6)
      if (this.dark) {
        g.fillStyle = `rgba(${c}, ${a * 0.16})`
        g.beginPath()
        g.arc(m.x, m.y, 7 * m.s, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = `rgba(${c}, ${a})`
      g.beginPath()
      g.arc(m.x, m.y, 1.7 * m.s, 0, Math.PI * 2)
      g.fill()
    }
  }

  private drawFlourish(g: G, f: { kind: FlourishKind; t: number; seed: number }): void {
    if (!this.deck || !this.game) return
    const l = this.layout
    const v = this.game.state.v
    const size = Math.max(30, l.w * 0.5)
    for (const [i, c] of this.cards.entries()) {
      const p = pose(f.kind, i, f.t, c.tx + l.w / 2, c.ty + l.h / 2, this.W, this.H, f.seed)
      if (p.alpha <= 0) continue
      g.save()
      g.globalAlpha = p.alpha
      g.translate(p.x, p.y)
      g.rotate(p.turn)
      if (p.thing < 0.5) {
        const sprite = this.deck.face(suitOf(v, i), i % 13)
        g.scale(p.scale * (1 - p.thing * 2), p.scale)
        g.drawImage(sprite, -l.w / 2 - this.deck.pad, -l.h / 2 - this.deck.pad, sprite.width / this.dpr, sprite.height / this.dpr)
      } else {
        const k = (p.thing - 0.5) * 2
        g.scale(k, 0.6 + k * 0.4)
        drawThing(g, f.kind, i, size, f.t)
      }
      g.restore()
    }
  }

  /** Burr rolls over the cards and wears them (`roll.ts`). */
  private drawRoll(g: G, f: { t: number; caught: readonly number[] }): void {
    if (!this.deck || !this.game) return
    const { deck, W, H } = this
    const l = this.layout
    const v = this.game.state.v
    const ball = ballAt(f.t, W, H)
    const one = (i: number, want: boolean) => {
      const c = this.cards[i] as Card
      const p = rollPose(i, f.t, f.caught[i] ?? 0, c.tx + l.w / 2, c.ty + l.h / 2, W, H)
      if (p.caught !== want || p.alpha <= 0) return
      g.save()
      g.globalAlpha = p.alpha
      g.translate(p.x, p.y)
      g.rotate(p.turn)
      const k = p.scale * Math.min(1, (ball.r * 1.25) / l.w)
      g.scale(k, k)
      const sprite = deck.face(suitOf(v, i), i % 13)
      g.drawImage(sprite, -l.w / 2 - deck.pad, -l.h / 2 - deck.pad, sprite.width / this.dpr, sprite.height / this.dpr)
      g.restore()
    }
    for (let i = 0; i < 52; i++) one(i, false)
    if (!ball.curled) for (let i = 0; i < 52; i++) one(i, true)
    if (ball.here) {
      g.fillStyle = this.dark ? "rgba(0,0,0,0.35)" : "rgba(50,45,20,0.24)"
      g.beginPath()
      g.ellipse(ball.x, ball.ground, ball.r * 1.05, ball.r * 0.14, 0, 0, Math.PI * 2)
      g.fill()
      if (ball.curled) this.burr.drawBall(g, ball.x, ball.ground - ball.r, ball.r, ball.spin)
      else this.burr.draw(g, ball.x, ball.ground, ball.r * 2.35, this.dark)
    }
    if (ball.curled) for (let i = 0; i < 52; i++) one(i, true)
  }

  /** Where a script should press and let go to make a move by hand. */
  aim(m: number): { from: { x: number; y: number }; to: { x: number; y: number } } | null {
    const s = this.game?.state
    if (!s) return null
    const l = this.layout
    const mid = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })
    if (m === DRAW) return l.stock ? { from: mid(l.stock), to: mid(l.stock) } : null
    const cards = this.lifted(s, fromOf(m), countOf(m))
    const b = this.rectOf(toOf(m))
    if (!cards || !b) return null
    const lead = this.cards[cards[0] as number] as Card
    const from = { x: lead.tx + l.w / 2, y: lead.ty + (countOf(m) > 1 ? l.strip * 0.5 : l.h * 0.5) }
    return { from, to: { x: b.x + l.w / 2, y: b.y + l.strip } }
  }

  /** Every place a control-like target takes on the canvas, for the layout check. */
  spots(): Rect[] {
    if (!this.game) return []
    const l = this.layout
    const last = l.cols.map((_, i) => this.rectOf(i) as Rect)
    return [...last, ...(l.stock ? [l.stock] : []), ...(l.waste ? [l.waste] : []), ...l.cells, ...l.homes]
  }
}
