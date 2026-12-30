// The hill in play: what the canvas shows, and what a touch or a key does to
// it. The rules answer at once (core/game.ts); this only shows what they
// said, so a fast child never waits: a door can be opened while the last pair
// is still hopping home, while a miss is still open, while doors are walking.
//
// Nothing here uses a timer: everything runs on `update(dt)`, which the kit's
// loop calls, so a host pause stops all of it.

import { ease } from "../../../../parts/fx/index.ts"
import type { Insets } from "../../../../parts/shell/rooms.ts"
import { drawFolk, drawPaws, type Mood } from "../art/folk.ts"
import type { G } from "../art/pen.ts"
import { drawPic, stands } from "../art/pictures.ts"
import type { Game, Stir, Turned } from "../core/game.ts"
import type { Look } from "../core/hills.ts"
import { type Folk, FOLK, type Pic, picKey } from "../core/pictures.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { type Path, WAYS, type Way as Trip } from "../core/ways.ts"
import { drawTrip } from "../art/garden.ts"
import { Fx, type Welcome } from "./fx.ts"
import { cellCenter, type Layout, layoutFor, titleLayout } from "./layout.ts"
import { arch, drawBed, drawBunting, drawDoor, drawRoom, type Palette, paintHill, paletteOf, type Scheme } from "./scene.ts"
import type { Sound } from "./sound.ts"
import { DRIFTS } from "./worlds.ts"

export const YOURS = "#e2485f"
export const THEIRS = "#2f9c98"

type Door = {
  x: number
  y: number
  /** How open: 0 shut to 1, and where it is going. */
  o: number
  want: 0 | 1
  /** Seconds left of a glimpse: open for a moment, then shut. */
  glimpse: number
  mood: Mood
  /** 0 to 1: the room gone dark. */
  dark: number
  /** Growing out of the hill at the start. */
  up: number
  state: "door" | "hop" | "home" | "bed"
  hop: number
  hopTo: number
  /** How this one goes there. */
  trip: Trip
  walk: number
  fromX: number
  fromY: number
  toX: number
  toY: number
  /** The cells it walks between, so a turned phone can set it on its way again. */
  way: readonly [number, number] | null
  bounce: number
  shake: number
  /** Which paint. */
  tone: number
  blink: number
}

export type Hooks = {
  readonly onTurned: (t: Turned) => void
  readonly onStir: (s: Stir) => void
  /** On a night hill, the first room of the turn has gone dark. */
  readonly onDim: () => void
  /** Everyone is home: one home after another is glad (`i` of `n`), then all of them at once (`i` = `n`). */
  readonly onCheer: (i: number, n: number, pic: Pic | null) => void
}
export type Looks = { readonly doors: string; readonly hill: string; readonly welcome: Welcome; /** The way the next family goes home. */ readonly trip: () => Trip }
export type Stage = { readonly look: Look; readonly host: number; readonly demo?: boolean; readonly stress?: boolean
  /** The very first hill: its good morning is seen to the end. */
  readonly teach?: boolean
  /** Which card the child last saw at each cell, if a trade was not shown before the hill was left. */
  readonly shown?: readonly number[] | undefined
  /** Come back to from another day: every door still shut opens for so many seconds, to look again. */
  readonly again?: number
}

const OPEN_S = 0.2
/** How long a miss is open to look at. A tap ends it sooner. */
export const MISS_S = 1.8
/** A petal let go, or a lantern put out, over the door that did it. */
const LOSS_S = 1.5
const HOP_WAIT = 0.36
const HOP_S = 0.46
/** The longest way home (core/ways.ts), and how long each takes. */
const HOME_S = 0.72
/** What rolls as it goes. */
const ROUND = new Set(["pumpkin", "cheese", "drum", "top"])
const TRIP_S: Readonly<Record<Path, number>> = { hop: HOP_S, skip: 0.58, tumble: 0.56, wave: 0.7, hang: HOME_S, ride: 0.68, roll: 0.66 }
const WALK_S = 1.05
const DIM_AFTER = 1.5
/** The last pair is in: this long until the homes begin to cheer, and all of them cheering at the end. */
export const CHEER_WAIT = HOP_WAIT + HOME_S + 0.1
const CHEER_ALL_S = 1.05
/** A second tap this soon belongs to the first: it opens nothing. */
const TWICE_S = 0.45
/** Before a trade left unshown is shown, on coming back. */
const TRADE_WAIT = 0.7

const back = (t: number) => ease.over(t, 1.2)

export class PlayView {
  readonly fx = new Fx()
  layout: Layout
  calm = false
  scheme: Scheme = "light"
  /** Whether a touch opens doors: false while a friend plays, or a card is up. */
  interactive = false
  /** The cell the keys are on; shown once a key is used. */
  focus = 0
  focusShown = false
  /** A friend's paw, on the way to a door. */
  paw: { x: number; y: number; card: number; t: number; folk: number; r?: number } | null = null
  /** The teaching hand: which card, if any. */
  hand: number | null = null

  private readonly canvas: HTMLCanvasElement
  private readonly g: G
  private readonly sound: Sound
  private readonly hooks: Hooks
  private readonly looks: () => Looks
  private game: Game | null = null
  private stage: Stage = { look: "meadow", host: 0 }
  private doors: Door[] = []
  private miss: { cards: readonly number[]; t: number } | null = null
  private matches: { cards: readonly number[]; t: number; by: 0 | 1 }[] = []
  private stirs: { stir: Stir; t: number }[] = []
  private hello = 0
  /** Seconds until the good morning begins. */
  private helloIn = 0
  /** Seconds in which a touch opens no door. */
  private still = 0
  /** Which card is drawn at each cell: the rules are ahead of it while doors wait to walk. */
  private drawn: number[] = []
  /** Doors the wind is holding open. */
  private holding: readonly number[] = []
  private loss: { readonly card: number; t: number; readonly paint: (g: G, t: number) => void } | null = null
  private firstOpen = 0
  /** Everyone is home. `t`: seconds since the first home cheered. */
  private party: { readonly homes: readonly number[]; readonly gap: number; t: number; told: number } | null = null
  private light = { x: 0, y: 0, tx: 0, ty: 0 }
  private time = 0
  private dpr = 1
  private inset: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private back: HTMLCanvasElement | null = null
  private ghost: { canvas: HTMLCanvasElement; t: number } | null = null
  private shade: HTMLCanvasElement | null = null
  private readonly sprites = new Map<string, HTMLCanvasElement>()
  private demoClock = 0
  private flakeClock = 0
  private driftClock = 0

  constructor(canvas: HTMLCanvasElement, g: G, sound: Sound, hooks: Hooks, looks: () => Looks) {
    this.canvas = canvas
    this.g = g
    this.sound = sound
    this.hooks = hooks
    this.looks = looks
    this.layout = layoutFor(390, 700, this.inset, 6)
  }

  // ─── Setting out ───────────────────────────────────────────────────────────

  setGame(game: Game, stage: Stage): void {
    this.fade()
    this.game = game
    this.stage = stage
    this.miss = null
    this.matches = []
    this.stirs = []
    this.paw = null
    this.hand = null
    this.loss = null
    this.party = null
    this.holding = []
    this.drawn = [...(stage.shown?.length === game.at.length ? stage.shown : game.cardAt)]
    const moved = game.at.flatMap((cell, c) => (this.drawn[cell] === c ? [] : [c]))
    if (moved.length > 0) this.stirs.push({ stir: { kind: "swap", cards: moved }, t: TRADE_WAIT })
    this.firstOpen = 0
    this.demoClock = 0.5
    this.fx.clear()
    this.back = null
    this.fit()
    // The four paints in equal shares, dealt apart from the pictures.
    const paints = new Rng(game.setup.seed ^ 0x2545f491).shuffle(game.at.map((_, i) => i))
    this.doors = game.at.map((_, card) => {
      const cell = this.drawn.indexOf(card)
      const p = cellCenter(this.layout, cell)
      const d: Door = { x: p.x, y: p.y, o: 0, want: 0, glimpse: 0, mood: "open", dark: 0, up: this.calm ? 1 : -0.035 * cell * Math.min(1, 14 / game.at.length), state: "door", hop: 0, hopTo: card, trip: WAYS[0] as Trip, walk: 0, fromX: p.x, fromY: p.y, toX: p.x, toY: p.y, way: null, bounce: 0, shake: 0, tone: (paints[card] as number) % 4, blink: Math.random() * 4 }
      return d
    })
    // Pairs already home: the last of each group is the home, the others are gardens.
    game.done.forEach((by, card) => {
      if (by > 0) (this.doors[card] as Door).state = card % game.setup.group === game.setup.group - 1 ? "home" : "bed"
    })
    const hello = stage.demo ? 0 : (stage.again ?? (game.turns === 0 && game.open.length === 0 ? game.setup.hello : 0))
    this.hello = 0
    this.helloIn = 0
    this.still = stage.demo ? 0 : TWICE_S
    if (moved.length > 0) {
      // First the doors walk to where they are now; then the look.
      this.helloIn = TRADE_WAIT + WALK_S + 0.1
      this.still = this.helloIn
      this.helloFor = hello
    } else this.greet(hello)
    if (stage.teach) this.still = Math.max(this.still, hello + 0.35)
    this.focus = 0
    while (this.focus < game.at.length - 1 && game.done[game.cardAt[this.focus] as number]) this.focus += 1
    this.light.tx = this.light.x = this.layout.board.x + this.layout.board.w / 2
    this.light.ty = this.light.y = this.layout.board.y + this.layout.board.h / 2
  }

  private helloFor = 0
  /** Every door still in play open, for a moment. */
  private greet(seconds: number): void {
    this.hello = seconds
    if (seconds > 0) for (const d of this.doors) if (d.state === "door") d.glimpse = seconds + 0.35
  }
  /** What the child has just touched was not the doors: a second tap that lands here opens nothing. */
  hold(seconds = TWICE_S): void {
    this.still = Math.max(this.still, seconds)
  }

  /** What is on screen now melts into what comes next. */
  fade(): void {
    if (!this.game || this.canvas.width < 2) return
    const c = document.createElement("canvas")
    c.width = this.canvas.width
    c.height = this.canvas.height
    c.getContext("2d")?.drawImage(this.canvas, 0, 0)
    this.ghost = { canvas: c, t: 0 }
  }

  resize(dpr: number, inset: Insets): void {
    this.dpr = dpr
    this.inset = inset
    this.fit()
    this.sprites.clear()
    this.back = null
    this.ghost = null
    if (!this.game) return
    // Each stands where it was seen last, or goes on walking: nothing moves while no one could see it.
    this.doors.forEach((d, card) => {
      if (d.walk > 0 && d.way) {
        const [a, b] = d.way.map((cell) => cellCenter(this.layout, cell)) as [{ x: number; y: number }, { x: number; y: number }]
        Object.assign(d, { fromX: a.x, fromY: a.y, toX: b.x, toY: b.y })
        this.step(d)
        return
      }
      const p = cellCenter(this.layout, this.cellOf(card))
      d.x = d.toX = p.x
      d.y = d.toY = p.y
      d.walk = 0
    })
  }
  private fit(): void {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    const before = this.layout
    this.layout = this.stage.demo ? titleLayout(w, h, this.inset) : layoutFor(w, h, this.inset, this.game?.setup.cells ?? 6)
    if (before.dw !== this.layout.dw || before.w !== w) this.sprites.clear()
  }
  /** The looks changed: paint everything again. */
  repaint(): void {
    this.sprites.clear()
    this.back = null
  }
  /** Coming back to the title: its doors have their own places. */
  stageChanged(): void {
    this.back = null
  }
  get titleCells(): number {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    const l = titleLayout(w, h, this.inset)
    return l.cols * l.rows
  }

  // ─── Opening ───────────────────────────────────────────────────────────────

  /** Open a door for whoever's turn it is. */
  open(card: number): boolean {
    const g = this.game
    if (!g || !g.canOpen(card)) return false
    this.closeMiss()
    this.hello = 0
    // The rest of a good morning, or a gust, is over once someone knocks.
    for (const d of this.doors) d.glimpse = 0
    const t = g.openDoor(card)
    if (!t) return false
    const d = this.doors[card] as Door
    d.want = 1
    d.mood = "open"
    d.dark = 0
    this.light.tx = d.x
    this.light.ty = d.y
    this.sound.knock(this.along(card), t.by === 1)
    this.fx.dust(d.x, d.y + this.layout.dh / 2, this.layout.dw)
    this.sound.peek(t.pic)
    if (t.cards.length === 1) this.firstOpen = 0
    if (t.kind === "match") {
      this.matches.push({ cards: t.cards, t: 0, by: t.by })
      for (const c of t.cards) {
        const m = this.doors[c] as Door
        m.mood = "happy"
        m.dark = 0
      }
    } else if (t.kind === "miss") this.miss = { cards: t.cards, t: 0 }
    const wait = t.kind === "miss" ? MISS_S + 0.25 : HOP_WAIT + HOME_S + 0.1
    for (const stir of t.stirs) this.stirs.push({ stir, t: wait })
    this.hooks.onTurned(t)
    return true
  }

  /** Where a door stands on the hill, 0 at the first to 1 at the last. */
  along(card: number): number {
    return this.cellOf(card) / Math.max(1, this.drawn.length - 1)
  }
  /** The cell a door is seen at. */
  cellOf(card: number): number {
    return this.drawn.indexOf(card)
  }
  /** Which card is seen at each cell, while the rules are ahead of it. */
  get unshown(): number[] | null {
    return this.drawn.some((c, cell) => (this.game as Game).cardAt[cell] !== c) ? [...this.drawn] : null
  }
  get walking(): boolean {
    return this.doors.some((d) => d.walk > 0)
  }
  /** Whether a door is open, or on its way to it. */
  opened(card: number): boolean {
    const d = this.doors[card] as Door
    return d.state === "door" && d.o > 0 && (d.want === 1 || d.glimpse > 0 || this.holding.includes(card))
  }
  /** Whether a child would wait a moment before the next door. */
  get guarded(): boolean {
    return this.still > 0 || this.hello > 0 || this.miss !== null
  }
  /** Whether a tap on this door now is only the end of the tap before. */
  private echo(card: number): boolean {
    return this.still > 0 || (this.miss !== null && this.miss.t < TWICE_S && this.miss.cards.includes(card))
  }

  private closeMiss(): void {
    if (!this.miss) return
    const g = this.game as Game
    for (const c of this.miss.cards) {
      const d = this.doors[c] as Door
      if (!g.open.includes(c)) d.want = 0
    }
    this.miss = null
    this.sound.shut()
    // What the hill was waiting to do, it does now.
    for (const s of this.stirs) s.t = Math.min(s.t, 0.12)
  }

  /** Doors blown or yawned open for a moment. */
  glimpse(cards: readonly number[], seconds: number): void {
    for (const c of cards) {
      const d = this.doors[c] as Door
      if (d.state !== "door") continue
      d.glimpse = Math.max(d.glimpse, seconds)
      if (d.o === 0) d.mood = "open"
    }
  }
  /** Whether everything shown has settled. */
  get settled(): boolean {
    return this.matches.length === 0 && this.stirs.length === 0 && !this.miss && this.doors.every((d) => d.state !== "hop" && d.walk <= 0)
  }
  get missShowing(): boolean {
    return this.miss !== null
  }

  /** How far below a door's middle its touch area goes: to the end of its ledge, not into what lies under the hill. */
  get foot(): number {
    const { ch, dh } = this.layout
    return dh / 2 + Math.max(2, (ch - dh) * 0.28)
  }
  hit(x: number, y: number): number | null {
    const g = this.game
    if (!g) return null
    const { cw, ch } = this.layout
    let best: number | null = null
    let near = Number.POSITIVE_INFINITY
    this.doors.forEach((d, card) => {
      if (g.done[card]) return
      const dx = Math.abs(x - d.x) / (cw / 2)
      const dy = Math.abs(y - d.y) / (ch / 2)
      if (dx > 1.02 || dy > 1.04 || y - d.y > this.foot) return
      const far = dx * dx + dy * dy
      if (far < near) {
        near = far
        best = card
      }
    })
    return best
  }
  touch(x: number, y: number): boolean {
    this.focusShown = false
    const card = this.hit(x, y)
    if (card === null) return false
    this.focus = this.drawn.indexOf(card)
    if (!this.echo(card) && this.open(card)) return true
    // Already open, or not to be opened this moment: it gives a little wriggle back.
    ;(this.doors[card] as Door).bounce = 1
    this.sound.nudge()
    return false
  }
  hover(x: number, y: number): void {
    this.light.tx = x
    this.light.ty = y
  }

  /** The arrows walk from door to door, skipping homes; Enter or Space knocks. */
  key(key: string): boolean {
    const g = this.game
    if (!g) return false
    const step: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }
    const move = step[key]
    if (move) {
      if (!this.focusShown) {
        this.focusShown = true
        if (!g.done[this.drawn[this.focus] as number]) {
          this.look()
          return true
        }
      }
      const { cols, rows } = this.layout
      const fx = this.focus % cols
      const fy = Math.floor(this.focus / cols)
      let best = -1
      let cost = Number.POSITIVE_INFINITY
      for (let cell = 0; cell < cols * rows; cell++) {
        if (cell === this.focus || g.done[this.drawn[cell] as number]) continue
        const dx = (cell % cols) - fx
        const dy = Math.floor(cell / cols) - fy
        const along = dx * move[0] + dy * move[1]
        if (along <= 0) continue
        const aside = Math.abs(dx * move[1]) + Math.abs(dy * move[0])
        const c = along + aside * 2.6
        if (c < cost) {
          cost = c
          best = cell
        }
      }
      if (best >= 0) {
        this.focus = best
        this.sound.step()
      }
      this.look()
      return true
    }
    if (key === "Enter" || key === " ") {
      this.focusShown = true
      const card = this.drawn[this.focus] as number
      if (g.done[card]) {
        const next = g.closed()[0]
        if (next !== undefined) this.focus = this.drawn.indexOf(next)
        return true
      }
      if (this.echo(card) || !this.open(card)) (this.doors[card] as Door).bounce = 1
      return true
    }
    return false
  }
  private look(): void {
    const p = cellCenter(this.layout, this.focus)
    this.light.tx = p.x
    this.light.ty = p.y
  }
  cellAt(cell: number): { x: number; y: number } {
    return cellCenter(this.layout, cell)
  }
  /** What a slip cost, or nearly, shown over the door that did it, where the child is looking. */
  lose(card: number, paint: (g: G, t: number) => void): void {
    this.loss = { card, t: 0, paint }
  }
  /** Whether that is still to be seen. */
  get telling(): boolean {
    return this.loss !== null
  }
  /** Every door someone lives behind, or is on the way to. */
  homes(): number[] {
    const there = this.doors.flatMap((d, card) => (d.state === "home" ? [card] : d.state === "hop" ? [d.hopTo] : []))
    return [...new Set([...there, ...this.matches.map((m) => m.cards.at(-1) as number)])]
  }
  /**
   * The hill is full: its lights come on one home at a time, a string of
   * lamps along every row, and then all of them cheer at once. How long it
   * takes. `short`: all at once, for a walk that goes straight on.
   */
  celebrate(short = false): number {
    const g = this.game as Game
    const homes = this.homes().sort((a, b) => (g.at[a] as number) - (g.at[b] as number))
    const gap = short ? 0 : Math.max(0.075, Math.min(0.2, 1.4 / homes.length))
    this.party = { homes, gap, t: -CHEER_WAIT, told: 0 }
    return CHEER_WAIT + homes.length * gap + CHEER_ALL_S * (short ? 0.7 : 1)
  }
  private cheer(dt: number): void {
    const p = this.party
    if (!p) return
    p.t += dt
    const n = p.homes.length
    const { dw, w, h } = this.layout
    while (p.told < n && p.t >= p.told * p.gap) {
      const card = p.homes[p.told] as number
      const d = this.doors[card] as Door
      d.bounce = 1
      if (p.gap > 0) {
        this.fx.welcome(this.looks().welcome, d.x, d.y, dw, 0.4)
        this.hooks.onCheer(p.told, n, (this.game as Game).pics[card] as Pic)
      }
      p.told += 1
    }
    if (p.told === n && p.t >= n * p.gap) {
      p.told = n + 1
      for (const card of p.homes) (this.doors[card] as Door).bounce = 1
      this.fx.shower(this.looks().welcome, w, h, dw)
      this.hooks.onCheer(n, n, null)
    }
  }
  doorAt(card: number): { x: number; y: number } {
    const d = this.doors[card] as Door
    return { x: d.x, y: d.y }
  }

  // ─── Time ──────────────────────────────────────────────────────────────────

  update(dt: number): void {
    const g = this.game
    this.time += dt
    if (this.ghost) {
      this.ghost.t += dt / 0.32
      if (this.ghost.t >= 1) this.ghost = null
    }
    if (!g) return
    const { dw, dh } = this.layout
    if (this.stage.demo) this.demo(dt)
    if (this.stage.stress) this.stress(dt)
    if (this.miss) {
      this.miss.t += dt
      if (this.miss.t > 0.32) for (const c of this.miss.cards) (this.doors[c] as Door).mood = "oops"
      if (this.miss.t >= MISS_S) this.closeMiss()
    }
    for (const m of [...this.matches]) {
      m.t += dt
      if (m.t < HOP_WAIT) continue
      this.matches.splice(this.matches.indexOf(m), 1)
      const home = m.cards.at(-1) as number
      const trip = this.looks().trip()
      for (const c of m.cards) {
        const d = this.doors[c] as Door
        if (c === home) continue
        d.state = "hop"
        d.hop = 0
        d.hopTo = home
        d.trip = trip
      }
      this.sound.home(trip)
    }
    for (const s of [...this.stirs]) {
      s.t -= dt
      if (s.t > 0) continue
      this.stirs.splice(this.stirs.indexOf(s), 1)
      this.begin(s.stir)
    }
    if (g.setup.twists.night && g.open.length > 0) {
      const first = this.doors[g.open[0] as number] as Door
      this.firstOpen += dt
      if (this.firstOpen > DIM_AFTER) {
        if (first.dark === 0) {
          this.sound.dim()
          this.hooks.onDim()
        }
        first.dark = Math.min(1, first.dark + dt * 4)
      }
    }
    if (this.hello > 0) this.hello -= dt
    if (this.still > 0) this.still -= dt
    if (this.helloIn > 0) {
      this.helloIn -= dt
      if (this.helloIn <= 0) this.greet(this.helloFor)
    }
    if (this.loss) {
      this.loss.t += dt / LOSS_S
      if (this.loss.t >= 1) this.loss = null
    }
    if (this.holding.length > 0) this.holding = this.holding.filter((c) => g.held.includes(c))
    const speed = dt / (this.calm ? 0.12 : OPEN_S)
    for (const [card, d] of this.doors.entries()) {
      if (d.up < 1) d.up = Math.min(1, d.up + dt / 0.34)
      if (d.glimpse > 0 && d.up >= 1) d.glimpse -= dt
      const want = d.want === 1 || this.holding.includes(card) || (d.glimpse > 0.0001 && d.up >= 1) ? 1 : 0
      if (d.o < want) d.o = Math.min(1, d.o + speed)
      else if (d.o > want) {
        d.o = Math.max(0, d.o - speed * 0.95)
        if (d.o === 0) d.dark = 0
      }
      if (d.bounce > 0) d.bounce = Math.max(0, d.bounce - dt * 2.6)
      d.blink -= dt
      if (d.blink < -0.13) d.blink = 1.6 + Math.random() * 3.4
      if (d.walk > 0) {
        d.walk = Math.max(0, d.walk - dt / (this.calm ? 0.6 : WALK_S))
        this.step(d)
        if (d.walk === 0) this.fx.dust(d.x, d.y + dh / 2, dw)
      }
      if (d.state === "hop") {
        d.hop += dt / (this.calm ? 0.3 : TRIP_S[d.trip.path])
        if (d.hop < 1) continue
        d.state = "bed"
        const home = this.doors[d.hopTo] as Door
        if (home.state === "home") continue
        home.state = "home"
        home.bounce = 1
        this.fx.welcome(this.looks().welcome, home.x, home.y, dw)
      }
    }
    if (this.paw) {
      const p = this.paw
      p.t += dt
      const to = this.doors[p.card] as Door
      // To the door to knock; then up to the corner of its frame, out of the way of who looks out.
      const open = to.want === 1 || to.o > 0
      const r = open ? Math.max(11, dw * 0.19) : dw * 0.34
      const k = Math.min(1, dt * (open ? 16 : 7))
      p.r = (p.r ?? r) + (r - (p.r ?? r)) * k
      p.x += (Math.min(this.layout.w - r - 2, open ? to.x + dw * 0.52 : to.x + dw * 0.1) - p.x) * k
      p.y += (open ? to.y - dh * 0.54 : to.y + dh * 0.22) * k - p.y * k
    }
    const k = Math.min(1, dt * 9)
    this.light.x += (this.light.tx - this.light.x) * k
    this.light.y += (this.light.ty - this.light.y) * k
    const extra = this.palette().extra
    if ((extra === "snow" || extra === "petals") && !this.calm) {
      this.flakeClock += dt * this.fx.budget
      if (this.flakeClock > (extra === "snow" ? 0.13 : 0.4)) {
        this.flakeClock = 0
        this.fx.flake(Math.random() * this.layout.w, -8, extra === "petals")
      }
    }
    // This world's own, going by; under the heaviest load the welcomes are enough.
    if (!this.calm && !this.stage.stress) {
      const drift = DRIFTS[this.stage.look]
      this.driftClock += dt * this.fx.budget
      if (this.driftClock > drift.every) {
        this.driftClock = 0
        this.fx.goBy(drift.kind, this.layout.w, this.layout.h)
      }
    }
    this.cheer(dt)
    this.fx.update(dt)
  }

  /** Where a walking door is by now. */
  private step(d: Door): void {
    const t = ease.inOut(1 - d.walk)
    d.x = d.fromX + (d.toX - d.fromX) * t
    d.y = d.fromY + (d.toY - d.fromY) * t
  }

  private begin(stir: Stir): void {
    const g = this.game as Game
    if (stir.kind === "swap") {
      // Every door not where the rules have it by now, should a second trade have come before the first was shown.
      const going = g.at.flatMap((cell, c) => (this.drawn[cell] === c ? [] : [c]))
      const was = this.drawn
      this.drawn = [...g.cardAt]
      if (going.length === 0) return
      for (const c of going) {
        const d = this.doors[c] as Door
        const to = cellCenter(this.layout, g.at[c] as number)
        Object.assign(d, { fromX: d.x, fromY: d.y, toX: to.x, toY: to.y, way: [was.indexOf(c), g.at[c]], walk: 1 })
      }
      this.sound.walk()
    } else {
      const cards = stir.cards.filter((c) => g.done[c] === 0 && !g.open.includes(c))
      if (stir.stay) this.holding = g.held
      else this.glimpse(cards, 1.25)
      this.fx.gust(this.layout.w, this.layout.board.y, this.layout.board.y + this.layout.board.h)
      this.sound.wind()
    }
    this.hooks.onStir(stir)
  }

  /** The title: neighbors look out, wave, and go in again. */
  private demo(dt: number): void {
    this.demoClock -= dt
    if (this.demoClock > 0) return
    this.demoClock = 0.55 + Math.random() * 0.7
    const shut = this.doors.flatMap((d, i) => (d.o === 0 && d.glimpse <= 0 ? [i] : []))
    if (shut.length <= this.doors.length * 0.45) return
    const card = shut[Math.floor(Math.random() * shut.length)] as number
    const d = this.doors[card] as Door
    d.glimpse = 2.2 + Math.random() * 1.6
    d.mood = Math.random() < 0.35 ? "happy" : "open"
    this.sound.lookOut((this.game as Game).pics[card] as Pic, this.along(card))
  }
  /** The heaviest hill there is: thirty-six doors opening, walking, and a welcome every moment, at night. */
  private stress(dt: number): void {
    this.demoClock -= dt
    if (this.demoClock > 0) return
    this.demoClock = 0.25
    for (let i = 0; i < 12; i++) (this.doors[Math.floor(Math.random() * this.doors.length)] as Door).glimpse = 0.5
    for (let i = 0; i < 3; i++) {
      const d = this.doors[Math.floor(Math.random() * this.doors.length)] as Door
      this.fx.welcome("petals", d.x, d.y, this.layout.dw)
    }
    const a = this.doors[Math.floor(Math.random() * 18)] as Door
    const b = this.doors[18 + Math.floor(Math.random() * 18)] as Door
    if (a.walk > 0 || b.walk > 0) return
    Object.assign(a, { fromX: a.x, fromY: a.y, toX: b.x, toY: b.y, walk: 1 })
    Object.assign(b, { fromX: b.x, fromY: b.y, toX: a.fromX, toY: a.fromY, walk: 1 })
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  private get night(): boolean {
    return this.game?.setup.twists.night === true
  }
  private palette(): Palette {
    return paletteOf(this.looks().hill, this.night ? "dark" : this.scheme, this.stage.look)
  }

  /** A picture kept, painted once: w by h, its middle at the canvas's middle. */
  private sprite(key: string, w: number, h: number, paint: (g: G) => void): HTMLCanvasElement {
    const kept = this.sprites.get(key)
    if (kept) return kept
    const c = document.createElement("canvas")
    c.width = Math.max(1, Math.ceil(w * this.dpr))
    c.height = Math.max(1, Math.ceil(h * this.dpr))
    const g = c.getContext("2d")
    if (g) {
      g.scale(this.dpr, this.dpr)
      g.translate(w / 2, h / 2)
      paint(g)
    }
    this.sprites.set(key, c)
    return c
  }

  /** Whoever stands with the light behind: an outline, all one color. */
  private outline(pic: Pic, r: number): HTMLCanvasElement {
    return this.sprite(`outline ${picKey(pic)} ${r.toFixed(1)}`, r * 2.5, r * 2.5, (g) => {
      drawPic(g, pic, r, "open")
      g.globalCompositeOperation = "source-in"
      g.fillStyle = "#43304f"
      g.fillRect(-r * 1.25, -r * 1.25, r * 2.5, r * 2.5)
      g.globalCompositeOperation = "source-over"
    })
  }

  private pic(pic: Pic, mood: Mood, r: number): HTMLCanvasElement {
    const faces = pic.set === "folk" || pic.set === "hats"
    return this.sprite(`pic ${picKey(pic)} ${faces ? mood : ""} ${r.toFixed(1)}`, r * 2.5, r * 2.5, (g) => drawPic(g, pic, r, mood))
  }

  draw(): void {
    const g = this.g
    const game = this.game
    const l = this.layout
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    if (!game) return
    if (!this.back) {
      const c = document.createElement("canvas")
      c.width = this.canvas.width
      c.height = this.canvas.height
      const b = c.getContext("2d", { alpha: false })
      if (b) {
        b.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
        paintHill(b, l, { palette: this.palette(), look: this.stage.look, scheme: this.night ? "dark" : this.scheme, seed: (game.setup.seed % 9973) + 3, holes: true })
      }
      this.back = c
    }
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.drawImage(this.back, 0, 0)
    g.restore()

    this.doors.forEach((d, card) => {
      if (d.state === "bed" || d.state === "hop") this.drawBed(d, card)
    })
    this.drawGlow()
    this.doors.forEach((d, card) => {
      if (d.state === "door" && d.walk <= 0) this.drawDoor(d, card)
      else if (d.state === "home") this.drawHome(d, card)
    })
    this.doors.forEach((d, card) => {
      if (d.state === "door" && d.walk > 0) this.drawDoor(d, card)
    })
    if (this.night) {
      this.drawNight()
      // Who looks out is seen in the room's own light, the same behind every door: only the hill is dim.
      this.doors.forEach((d, card) => {
        if (d.state === "home") this.drawHome(d, card)
        else if (d.state === "door" && d.o > 0) {
          g.globalAlpha = d.o
          this.drawDoor(d, card)
          g.globalAlpha = 1
        }
      })
    }
    this.doors.forEach((d, card) => {
      if (d.state === "hop") this.drawHop(d, card)
    })
    this.drawLamps()
    if (this.focusShown && this.interactive) this.drawFocus()
    this.fx.draw(g)
    if (this.paw) this.drawPaw(this.paw)
    if (this.handShown) this.drawHand(this.hand as number)
    if (this.loss) {
      const { card, t, paint } = this.loss
      const d = this.doors[card] as Door
      const r = Math.max(15, l.dw * 0.24)
      const x = Math.max(r + 4, Math.min(l.w - r - 4, d.x))
      const y = Math.max(this.inset.top + r, d.y - l.dh * 0.5 - r * 0.35)
      g.save()
      g.translate(x, y - (this.calm ? 0 : Math.min(1, t * 6) * r * 0.2))
      const k = r * (this.calm ? 1 : back(Math.min(1, t * 7)))
      g.scale(k, k)
      g.globalAlpha = Math.min(1, (1 - t) * 5)
      paint(g, t)
      g.restore()
    }
    if (this.ghost) {
      g.save()
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1 - ease.inOut(this.ghost.t)
      g.drawImage(this.ghost.canvas, 0, 0, this.canvas.width, this.canvas.height)
      g.restore()
    }
  }

  /** Light from every home that has cheered. */
  private drawGlow(): void {
    const p = this.party
    if (!p) return
    const g = this.g
    const { dw, w, h } = this.layout
    // Evening comes down for it, whatever the hour, so the lights are seen.
    g.fillStyle = `rgba(28,20,74,${(this.night || this.scheme === "dark" ? 0.25 : 0.5) * Math.min(1, Math.max(0, (p.t + 0.5) / 0.6))})`
    g.fillRect(0, 0, w, h)
    const r = dw * 1.15
    const glow = this.sprite("glow", r * 2, r * 2, (q) => {
      const fill = q.createRadialGradient(0, 0, dw * 0.3, 0, 0, r)
      fill.addColorStop(0, "rgba(255,226,140,0.95)")
      fill.addColorStop(0.5, "rgba(255,206,110,0.42)")
      fill.addColorStop(1, "rgba(255,196,90,0)")
      q.fillStyle = fill
      q.fillRect(-r, -r, r * 2, r * 2)
    })
    p.homes.forEach((card, i) => {
      const since = p.t - i * p.gap
      if (since <= 0) return
      const d = this.doors[card] as Door
      g.globalAlpha = Math.min(1, since / 0.3)
      g.drawImage(glow, d.x - r, d.y - r, r * 2, r * 2)
    })
    g.globalAlpha = 1
  }
  /** Lamps on a string along the top of each row, lit from the first to the last as the homes cheer. */
  private drawLamps(): void {
    const p = this.party
    if (!p || p.t <= -0.3) return
    const g = this.g
    const { board, cols, rows, cw, ch, dw, dh } = this.layout
    const in_ = Math.min(1, (p.t + 0.3) / 0.3)
    const lit = p.gap === 0 ? 1 : p.t / (p.homes.length * p.gap)
    const line = Math.max(1.2, dw * 0.018)
    const colors = ["#ffd84a", "#ff8f7a", "#8fe0d0", "#d9a8ff"]
    g.save()
    g.globalAlpha = in_
    for (let row = 0; row < rows; row++) {
      const y = cellCenter(this.layout, row * cols).y - dh * 0.5 - Math.min(dh * 0.05, ch * 0.03)
      const sag = dh * 0.1
      g.strokeStyle = "#3b2420"
      g.lineWidth = line
      g.beginPath()
      for (let c = 0; c < cols; c++) {
        const x = board.x + c * cw
        if (c === 0) g.moveTo(x, y)
        g.quadraticCurveTo(x + cw / 2, y + sag * 2, x + cw, y)
      }
      g.stroke()
      for (let c = 0; c < cols; c++)
        for (const u of [0.02, 0.26, 0.5, 0.74]) {
          const x = board.x + (c + u) * cw
          const by = y + sag * 4 * u * (1 - u) + dw * 0.045
          const on = lit * (rows * cols) > row * cols + c + u
          const twinkle = this.calm || !on ? 1 : 0.86 + 0.14 * Math.sin(this.time * 7 + c * 2 + u * 9 + row)
          const r = Math.max(2.2, dw * 0.055) * twinkle
          if (on) {
            g.fillStyle = "rgba(255,226,140,0.35)"
            g.beginPath()
            g.arc(x, by, r * 2.6, 0, Math.PI * 2)
            g.fill()
          }
          g.fillStyle = on ? (colors[(c * 4 + Math.round(u * 4) + row) % 4] as string) : "#8a7a86"
          g.beginPath()
          g.arc(x, by, r, 0, Math.PI * 2)
          g.fill()
          g.lineWidth = line * 0.8
          g.stroke()
        }
    }
    g.restore()
  }

  private drawBed(d: Door, card: number): void {
    const { dw, dh } = this.layout
    const grow = d.state === "hop" ? Math.min(1, d.hop) : 1
    const kind = card % 3
    const s = this.sprite(`bed ${kind}`, dw * 1.4, dh * 1.35, (g) => drawBed(g, dw, dh, kind, this.palette()))
    const g = this.g
    g.globalAlpha = grow
    g.drawImage(s, d.x - dw * 0.7, d.y - dh * 0.675, dw * 1.4, dh * 1.35)
    g.globalAlpha = 1
  }

  private drawDoor(d: Door, card: number): void {
    const g = this.g
    const game = this.game as Game
    const { dh } = this.layout
    if (d.up <= 0) return
    const rise = d.up < 1 ? back(d.up) : 1
    let y = d.y
    if (d.walk > 0) {
      const step = this.calm ? 0 : Math.abs(Math.sin(this.time * 13 + card)) * dh * 0.07
      this.drawFeet(d, step)
      y -= dh * 0.09 + step
    }
    g.save()
    g.translate(d.x, y + dh / 2)
    if (d.bounce > 0) g.rotate(Math.sin(d.bounce * 14) * 0.045 * d.bounce)
    g.scale(rise, rise)
    g.translate(0, -dh / 2)
    if (d.o > 0) this.drawInside(d, game.pics[card] as Pic, card)
    this.drawLeaf(d)
    g.restore()
  }

  /** The room and who is in it. */
  private drawInside(d: Door, pic: Pic, card: number): void {
    const g = this.g
    const { dw, dh } = this.layout
    const room = this.sprite("room", dw, dh, (q) => drawRoom(q, dw, dh, this.night))
    g.drawImage(room, -dw / 2, -dh / 2, dw, dh)
    g.save()
    g.beginPath()
    arch(g, 0, 0, dw, dh)
    g.clip()
    const pop = d.o >= 1 ? 1 : back(d.o)
    const sway = this.calm ? 0 : Math.sin(this.time * 2.6 + card * 1.7)
    const faces = stands(pic)
    const r = dw * (faces ? 0.45 : 0.36)
    const mood: Mood = d.mood === "open" && d.blink < 0 ? "blink" : d.mood
    // Found, the lamp is lit and there they are.
    const s = this.game?.setup.twists.shadow && card % 2 === 0 && d.mood !== "happy" ? this.outline(pic, r) : this.pic(pic, mood, r)
    const glad = d.mood === "happy" && !this.calm ? Math.abs(Math.sin(this.time * 9 + card)) * dh * 0.05 : 0
    const y = dh * (faces ? 0.1 : 0) + (1 - pop) * dh * 0.55 - glad + sway * dh * 0.008
    if (!faces) {
      const paws = this.sprite("paws", dw * 1.15, dw * 1.15, (q) => {
        q.scale(dw * 0.46, dw * 0.46)
        drawPaws(q, FOLK[this.stage.host] as Folk)
      })
      g.drawImage(paws, -dw * 0.575, y + dh * 0.5 - dw * 1.065, dw * 1.15, dw * 1.15)
    }
    g.rotate(sway * 0.018)
    g.drawImage(s, -r * 1.25, y - r * 1.25, r * 2.5, r * 2.5)
    g.rotate(-sway * 0.018)
    if (d.dark > 0) {
      g.fillStyle = `rgba(30,18,54,${d.dark})`
      g.fillRect(-dw, -dh, dw * 2, dh * 2)
      if (d.dark >= 1) {
        // Someone is there. Who was it?
        const shut = d.blink < 0
        g.fillStyle = "#ffe9a6"
        for (const s2 of [-1, 1]) {
          g.beginPath()
          g.ellipse(s2 * dw * 0.13, 0, dw * 0.06, shut ? dw * 0.008 : dw * 0.075, 0, 0, Math.PI * 2)
          g.fill()
        }
      }
    }
    g.restore()
    g.save()
    g.beginPath()
    arch(g, 0, 0, dw, dh)
    g.lineWidth = Math.max(1.4, dw * 0.035)
    g.strokeStyle = "#3b2420"
    g.stroke()
    g.restore()
  }

  /** The door itself, turning on its hinges: drawn in strips, taller as it comes toward you. */
  private drawLeaf(d: Door): void {
    const g = this.g
    const { dw, dh } = this.layout
    const style = this.looks().doors
    const w = dw * 1.06
    const h = dh * 1.04
    const s = this.sprite(`door ${style} ${d.tone}`, w, h, (q) => drawDoor(q, style, d.tone, dw, dh))
    if (d.o <= 0) {
      g.drawImage(s, -w / 2, -h / 2, w, h)
      return
    }
    const a = ease.inOut(d.o) * 1.72
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    const n = 9
    const sw = s.width / n
    for (let i = 0; i < n; i++) {
      const u0 = i / n
      const u1 = (i + 1) / n
      const grow = 1 + 0.2 * ((u0 + u1) / 2) * sin
      const x0 = -w / 2 + w * u0 * cos
      const x1 = -w / 2 + w * u1 * cos
      const left = Math.min(x0, x1)
      const width = Math.abs(x1 - x0) + 0.6
      if (cos >= 0) g.drawImage(s, i * sw, 0, sw, s.height, left, (-h / 2) * grow, width, h * grow)
    }
    if (cos < 0) {
      // Past square on: the back of the door, plain wood, one smooth shape.
      g.beginPath()
      g.moveTo(-w / 2, h * 0.48)
      for (let i = 0; i <= 14; i++) {
        const u = i / 14
        const round = 0.44 * (1 - Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)))
        g.lineTo(-w / 2 + w * u * cos, h * (-0.5 + round) * (1 + 0.2 * u * sin))
      }
      g.lineTo(-w / 2 + w * cos, h * 0.48 * (1 + 0.2 * sin))
      g.closePath()
      g.fillStyle = "#94603f"
      g.fill()
      g.strokeStyle = "#3b2420"
      g.lineWidth = Math.max(1.4, dw * 0.032)
      g.lineJoin = "round"
      g.stroke()
      return
    }
    // Its edge, seen as it turns.
    const edge = -w / 2 + w * cos
    g.strokeStyle = "#3b2420"
    g.lineWidth = Math.max(1.6, dw * 0.04)
    g.lineCap = "round"
    g.beginPath()
    g.moveTo(edge, -h * 0.17 * (1 + 0.2 * sin))
    g.lineTo(edge, h * 0.48 * (1 + 0.2 * sin))
    g.stroke()
  }

  private drawFeet(d: Door, step: number): void {
    const g = this.g
    const { dw, dh } = this.layout
    const t = Math.sin(this.time * 13)
    g.fillStyle = "rgba(30,15,45,0.22)"
    g.beginPath()
    g.ellipse(d.x, d.y + dh * 0.52, dw * 0.45, dw * 0.09, 0, 0, Math.PI * 2)
    g.fill()
    for (const s of [-1, 1]) {
      const lift = Math.max(0, s * t) * dh * 0.07
      const x = d.x + s * dw * 0.2
      const foot = d.y + dh * 0.5 - lift
      g.strokeStyle = "#3b2420"
      g.lineWidth = Math.max(2, dw * 0.055)
      g.beginPath()
      g.moveTo(x, d.y + dh * 0.38 - step)
      g.lineTo(x, foot)
      g.stroke()
      g.fillStyle = "#e08a3a"
      g.beginPath()
      g.ellipse(x + dw * 0.04, foot, dw * 0.12, dw * 0.06, 0, 0, Math.PI * 2)
      g.fill()
      g.lineWidth = Math.max(1.2, dw * 0.025)
      g.stroke()
    }
  }

  private drawHome(d: Door, card: number): void {
    const g = this.g
    const game = this.game as Game
    const { dw, dh } = this.layout
    const pic = game.pics[card] as Pic
    const n = game.setup.group
    const by = game.done[card] as number
    const w = dw * 1.3
    const h = dh * 1.24
    const s = this.sprite(`home ${picKey(pic)} ${by === 2 ? `with ${this.stage.host}` : `mine ${card % 3}`} ${n}`, w, h, (q) => {
      drawRoom(q, dw, dh, this.night)
      q.save()
      q.beginPath()
      arch(q, 0, 0, dw, dh)
      q.clip()
      const faces = stands(pic)
      const r = dw * (n === 2 ? (faces ? 0.33 : 0.27) : faces ? 0.27 : 0.22)
      const spots = n === 2 ? [[-0.2, 0.14], [0.2, 0.2]] : [[-0.27, 0.22], [0.27, 0.22], [0, 0.04]]
      if (n === 3) spots.reverse()
      for (const [x, y] of spots as [number, number][]) {
        q.save()
        q.translate(x * dw, y * dh + (faces ? dh * 0.04 : 0))
        drawPic(q, pic, r, "happy")
        q.restore()
      }
      q.restore()
      q.beginPath()
      arch(q, 0, 0, dw, dh)
      q.lineWidth = Math.max(1.4, dw * 0.035)
      q.strokeStyle = "#3b2420"
      q.stroke()
      drawBunting(q, dw, dh, by === 2 ? THEIRS : YOURS, by === 2 ? "round" : (["pennant", "swallow", "heart"] as const)[card % 3])
      if (by !== 2) return
      // Over a home the friend found, the friend: no color or cloth to tell apart on a small door.
      const badge = Math.max(7, dw * 0.17)
      q.translate(dw * 0.5 - badge * 0.6, -dh * 0.5 + badge * 0.8)
      q.beginPath()
      q.arc(0, 0, badge, 0, Math.PI * 2)
      q.fillStyle = THEIRS
      q.fill()
      q.lineWidth = Math.max(1.2, badge * 0.16)
      q.strokeStyle = "#fffaf0"
      q.stroke()
      q.translate(0, badge * 0.06)
      q.scale(badge * 0.66, badge * 0.66)
      drawFolk(q, FOLK[this.stage.host] as Folk, "happy")
    })
    const b = d.bounce > 0 && !this.calm ? Math.sin((1 - d.bounce) * Math.PI) * 0.12 * d.bounce : 0
    const sway = this.calm ? 0 : Math.sin(this.time * 1.7 + card) * 0.006
    g.save()
    g.translate(d.x, d.y + dh / 2)
    g.scale(1 + b, 1 + b + sway)
    g.drawImage(s, -w / 2, -dh / 2 - h / 2, w, h)
    g.restore()
  }

  /** On the way to the neighbor's, in this family's own way. */
  private drawHop(d: Door, card: number): void {
    const g = this.g
    const { dw, dh } = this.layout
    const home = this.doors[d.hopTo] as Door
    const pic = (this.game as Game).pics[card] as Pic
    const { path, prop } = d.trip
    const calm = this.calm
    const all = Math.min(1, d.hop)
    // A wave from the door first, then over.
    const t = path === "wave" && !calm ? Math.max(0, (all - 0.42) / 0.58) : path === "hang" || path === "ride" ? ease.inOut(all) : all
    const way = Math.sign(home.x - d.x || 1)
    const dist = Math.hypot(home.x - d.x, home.y - d.y)
    const r = dw * 0.44
    const p = r * 0.92
    // Never out of the top of the frame: over the first row it is a low one, and what they hang from comes lower still.
    const above = path === "hang" ? r * 0.9 + p * 1.7 : r * 1.05
    const sky = Math.max(dh * 0.1, Math.min(d.y, home.y) - this.inset.top - above)
    const high = Math.min(dh * 1.1, dist * 0.34 + dh * 0.25, sky)
    const arc = path === "skip" ? Math.abs(Math.sin(t * Math.PI * 2)) * high * 0.6 : path === "roll" ? Math.abs(Math.sin(t * Math.PI * 3)) * dh * 0.09 : Math.sin(t * Math.PI) * high
    const x = d.x + (home.x - d.x) * t
    let y = d.y + (home.y - d.y) * t - arc
    if (path === "hang") y = Math.max(y, this.inset.top + above)
    // It lands as it always did: small enough for the doorway, with nothing in hand.
    const k = 1 - t * 0.25
    const kept = calm ? 0 : Math.min(1, Math.max(0, (0.98 - all) / 0.12)) * Math.min(1, all / 0.08)
    g.save()
    g.translate(x, y)
    g.scale(k, k)
    if (prop && kept > 0) {
      g.save()
      g.globalAlpha = kept
      if (path === "hang") g.translate(Math.sin(all * Math.PI * 3) * r * 0.08, -r * 0.62 - p * 0.75)
      else if (path === "hop") g.translate(way * r * 0.95, r * 0.5)
      else g.translate(0, r * 0.95)
      // What is round rolls; what flies leans into it.
      if (path === "roll" && ROUND.has(prop)) g.rotate((way * t * dist) / p)
      else if (path === "ride") g.rotate(way * 0.12 * Math.cos(t * Math.PI))
      g.drawImage(this.sprite(`trip ${prop} ${p.toFixed(1)}`, p * 2.5, p * 2.5, (q) => {
        q.scale(p, p)
        drawTrip(q, prop)
      }), -p * 1.25, -p * 1.25, p * 2.5, p * 2.5)
      g.restore()
    }
    if (prop && (path === "ride" || path === "roll")) g.translate(0, -r * 0.3 * kept)
    if (!calm) {
      if (path === "tumble") g.rotate(way * t * Math.PI * 2)
      else if (path === "wave" && t === 0) {
        g.rotate(Math.sin(all * Math.PI * 9) * 0.2)
      } else if (path === "hang") g.rotate(Math.sin(all * Math.PI * 3) * 0.14)
      else if (path === "skip") g.rotate(Math.sin(t * Math.PI * 4) * 0.18 * way)
      else if (path === "hop" || path === "wave") g.rotate(Math.sin(t * Math.PI * 2) * 0.22 * way)
    }
    const s = path === "hang" || path === "ride" || path === "roll" ? 0 : Math.sin(t * Math.PI * (path === "skip" ? 2 : 1))
    g.scale(1 - Math.abs(s) * 0.06, 1 + Math.abs(s) * 0.08)
    g.drawImage(this.pic(pic, "happy", r), -r * 1.25, -r * 1.25, r * 2.5, r * 2.5)
    g.restore()
  }

  private drawNight(): void {
    const l = this.layout
    const k = 0.4
    if (!this.shade) this.shade = document.createElement("canvas")
    const c = this.shade
    const w = Math.ceil(l.w * k)
    const h = Math.ceil(l.h * k)
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    const s = c.getContext("2d")
    if (!s) return
    s.globalCompositeOperation = "source-over"
    s.clearRect(0, 0, w, h)
    s.fillStyle = "rgba(14,9,40,0.5)"
    s.fillRect(0, 0, w, h)
    s.globalCompositeOperation = "destination-out"
    const lamp = (x: number, y: number, r: number, a: number) => {
      const glow = s.createRadialGradient(x * k, y * k, 0, x * k, y * k, r * k)
      glow.addColorStop(0, `rgba(0,0,0,${a})`)
      glow.addColorStop(0.55, `rgba(0,0,0,${a * 0.72})`)
      glow.addColorStop(1, "rgba(0,0,0,0)")
      s.fillStyle = glow
      s.fillRect((x - r) * k, (y - r) * k, r * 2 * k, r * 2 * k)
    }
    const flick = this.calm ? 1 : 1 + Math.sin(this.time * 7) * 0.015 + Math.sin(this.time * 11.3) * 0.012
    lamp(this.light.x, this.light.y, l.dw * 2.5 * flick, 0.95)
    for (const d of this.doors) {
      if (d.state === "home") lamp(d.x, d.y, l.dw * 1.05, 0.95)
      else if (d.state === "door" && d.o > 0.3 && d.dark < 1) lamp(d.x, d.y, l.dw * 1.05, 1 - d.dark)
    }
    this.g.drawImage(c, 0, 0, l.w, l.h)
    // Warm light on what the lantern shows.
    const warm = this.g.createRadialGradient(this.light.x, this.light.y, 0, this.light.x, this.light.y, l.dw * 2.2)
    warm.addColorStop(0, "rgba(255,190,90,0.2)")
    warm.addColorStop(1, "rgba(255,170,70,0)")
    this.g.fillStyle = warm
    this.g.fillRect(this.light.x - l.dw * 2.2, this.light.y - l.dw * 2.2, l.dw * 4.4, l.dw * 4.4)
  }

  private drawFocus(): void {
    const g = this.g
    const { dw, dh } = this.layout
    const p = cellCenter(this.layout, this.focus)
    const pulse = this.calm ? 0 : Math.sin(this.time * 5) * dw * 0.012
    for (const [c, w] of [["#3b2420", 0.115], ["#ffffff", 0.062]] as const) {
      g.beginPath()
      arch(g, p.x, p.y - dw * 0.01, dw * 1.22 + pulse, dh * 1.17 + pulse)
      g.lineWidth = Math.max(c === "#ffffff" ? 3 : 6, dw * w)
      g.strokeStyle = c
      g.stroke()
    }
  }

  /** Where the friend's badge is, all of it. */
  get badge(): { x: number; y: number; r: number } | null {
    return this.paw ? { x: this.paw.x, y: this.paw.y, r: this.paw.r ?? this.layout.dw * 0.34 } : null
  }
  /** The hand shows only where it hides no one: not during a miss, and not across an open door. */
  get handShown(): boolean {
    if (this.hand === null || !this.interactive || this.hello > 0 || this.helloIn > 0 || this.miss) return false
    const at = this.doors[this.hand] as Door
    const { dw, dh } = this.layout
    return this.doors.every((d) => d.o === 0 || Math.abs(d.x - at.x) > dw * 0.8 || d.y > at.y + dh * 1.3 || d.y < at.y - dh * 0.5)
  }

  private drawPaw(p: { x: number; y: number; t: number; folk: number; r?: number }): void {
    const g = this.g
    const size = this.layout.dw * 0.3
    const r = (p.r ?? size * 1.15) / 1.15
    const s = this.sprite(`paw ${p.folk}`, size * 2.8, size * 2.8, (q) => {
      q.scale(size, size)
      drawFolk(q, FOLK[p.folk] as Folk, "think")
    })
    g.save()
    g.translate(p.x, p.y + (this.calm ? 0 : Math.sin(this.time * 8) * r * 0.08))
    g.fillStyle = THEIRS
    g.beginPath()
    g.arc(0, 0, r * 1.22, 0, Math.PI * 2)
    g.fill()
    g.lineWidth = Math.max(2, r * 0.13)
    g.strokeStyle = "#fffaf0"
    g.stroke()
    g.beginPath()
    g.arc(0, 0, r * 1.15, 0, Math.PI * 2)
    g.clip()
    g.drawImage(s, -r * 1.4 * 0.86, -r * 1.4 * 0.8, r * 2.8 * 0.86, r * 2.8 * 0.86)
    g.restore()
  }

  private drawHand(card: number): void {
    const g = this.g
    const { dw, dh } = this.layout
    const d = this.doors[card] as Door
    const press = this.calm ? 0.5 : (Math.sin(this.time * 4.4) + 1) / 2
    const s = Math.max(26, dw * 0.42)
    // Rings from the knock, then a finger.
    g.lineWidth = Math.max(2, s * 0.09)
    g.strokeStyle = `rgba(255,255,255,${0.95 * press})`
    g.beginPath()
    g.arc(d.x, d.y + dh * 0.1, s * (0.75 - press * 0.3), 0, Math.PI * 2)
    g.stroke()
    g.save()
    g.translate(d.x + s * 0.04, d.y + dh * 0.12 + (1 - press) * s * 0.35)
    g.rotate(-0.25)
    g.fillStyle = "#fff6e6"
    g.strokeStyle = "#3b2420"
    g.lineWidth = Math.max(1.8, s * 0.075)
    g.lineJoin = "round"
    g.beginPath()
    g.moveTo(-s * 0.13, s * 0.1)
    g.arc(0, 0, s * 0.14, Math.PI, 0)
    g.lineTo(s * 0.14, s * 0.55)
    g.quadraticCurveTo(s * 0.6, s * 0.5, s * 0.62, s * 0.85)
    g.quadraticCurveTo(s * 0.62, s * 1.4, s * 0.16, s * 1.42)
    g.quadraticCurveTo(-s * 0.25, s * 1.42, -s * 0.48, s * 0.88)
    g.quadraticCurveTo(-s * 0.4, s * 0.66, -s * 0.14, s * 0.84)
    g.closePath()
    g.fill()
    g.stroke()
    g.restore()
  }
}
