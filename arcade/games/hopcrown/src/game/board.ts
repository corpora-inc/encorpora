// The pond in play: frogs, their hops, and the hand on them. It draws a
// position it is given, plays moves on it one after another, and turns
// touches and keys into a move the rules allow.
//
// It never waits. A touch while a rival's frog is in the air puts that frog
// down at once and counts; a frog may be picked up while the rival thinks.

import { type Board as Pads, type Move, type Pond, pondOf, type Rules, type Side } from "../core/rules.ts"
import { drawCrown, drawFrog, type Face, type Skin, star } from "./frogs.ts"
import type { Fx } from "./fx.ts"
import { centre, type Layout, PAD, squareAt } from "./layout.ts"
import { flower, paintPad, paintRock } from "./scenery.ts"
import type { Sound } from "./sound.ts"
import { fade, type Theme } from "./themes.ts"
import { padAt } from "../core/rules.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

type Frog = {
  side: Side
  king: boolean
  pad: number
  /** In squares from the board's corner; `lift` in squares above the water. */
  x: number
  y: number
  lift: number
  stretch: number
  squash: number
  tilt: number
  shake: number
  blinkAt: number
  gladFor: number
  crownAt: number
  gone: boolean
}

type Hop = { frog: Frog; from: number; to: number; over: number; n: number; of: number; t: number; time: number; high: number; crown: boolean; side: Side; begun: boolean }
type Swim = { frog: Frog; t: number; fx: number; fy: number; tx: number; ty: number; slot: number; side: Side }

export type Looks = { readonly mine: Skin; readonly theirs: Skin; readonly crown: string }

export type BoardEvents = {
  /** The child has chosen a whole move. */
  readonly onMove: (m: Move) => void
  /** A hop has landed: the n-th frog hopped this turn, of so many. */
  readonly onHop: (side: Side, n: number, of: number, pad: number) => void
  /** A frog has crossed: where, and by a hop over how many. */
  readonly onCrown: (side: Side, pad: number, by: number) => void
  /** The frog waits at a fork. */
  readonly onFork?: () => void
  /** The child touched something that was not a move. */
  readonly onTouch: (what: "frog" | "blocked" | "rival" | "water" | "pick") => void
}

const HOP_TIME = 0.34
const STEP_TIME = 0.25
const SWIM_TIME = 0.75
const FROG = 0.53

export class BoardView {
  layout: Layout
  theme: Theme
  dark = false
  looks: Looks
  calm = false
  scale = 2
  /** Whether the child may move now, and with what. */
  moves: readonly Move[] = []
  /** Whether a frog may be touched at all (false on the title). */
  active = false
  /** Marks landings where a frog would be hopped: from and landing pads. */
  risky: (m: Move) => boolean = () => false
  /** Marks landings that give a frog away, where that is what wins. */
  gives: (m: Move) => boolean = () => false

  /** Blinks and who waves; the game's own dice when it is given them. */
  chance: () => number = Math.random
  private readonly fx: Fx
  private readonly sound: Sound
  private readonly events: BoardEvents
  private rules: Rules
  private pond: Pond
  private frogs: Frog[] = []
  private hops: Hop[] = []
  private swims: Swim[] = []
  private after: (() => void)[] = []
  private readonly dried: Record<"1" | "-1", { king: boolean; at: number }[]> = { "1": [], "-1": [] }
  private padArt: HTMLCanvasElement[] = []
  private rockArt: HTMLCanvasElement[] = []
  private artKey = ""
  private readonly dip: Float32Array
  private readonly dipV: Float32Array
  private t = 0

  // The hand.
  private picked: Frog | null = null
  private path: number[] = []
  private wanted: number | null = null
  /** A pad touched after it, while the rival still thinks. */
  private wantedTo: number | null = null
  /** The picked frog was touched again: let go of it unless the finger drags it. */
  private again = false
  /** The lamp picked this frog up, and the child has not touched it yet. */
  private lent = false
  /** When every move is a hop: the frogs that can make one. */
  private calls: number[] = []
  private callAt = 0
  private drag: { id: number; x: number; y: number; moved: boolean; sx: number; sy: number } | null = null
  private cursor = -1
  private keys = false
  private targets: { pad: number; risky: boolean; gives: boolean }[] = []
  private hintAt: { from: number; path: readonly number[]; t: number } | null = null
  private teachAt: { from: number; to: number } | null = null
  private last: { from: number; to: number } | null = null
  private gather = 0
  /** Flowers left open on the pads by a grand hop, and when each opened. */
  private readonly blooms = new Map<number, number>()
  private waves: { x: number; y: number; t: number; force: number; met: Set<number> }[] = []
  /** Frogs that have no move, and the pads that stop them: the end of a game, told. */
  private stuckAt: { pads: readonly number[]; ways: readonly { from: number; to: number }[]; t: number } | null = null
  /** Who sings at the end. */
  private singing: Side | 0 = 0

  constructor(layout: Layout, theme: Theme, looks: Looks, fx: Fx, sound: Sound, rules: Rules, events: BoardEvents) {
    this.layout = layout
    this.theme = theme
    this.looks = looks
    this.fx = fx
    this.sound = sound
    this.rules = rules
    this.pond = pondOf(rules)
    this.events = events
    this.dip = new Float32Array(32)
    this.dipV = new Float32Array(32)
  }

  // ─── A position ────────────────────────────────────────────────────────────

  /** Show a position as it is. `hopped`: how many of each side have gone for a swim. */
  show(rules: Rules, pads: Pads, hopped: { mine: number; theirs: number }, last: Move | null = null): void {
    this.rules = rules
    this.pond = pondOf(rules)
    this.hops = []
    this.swims = []
    this.after = []
    this.singing = 0
    this.letGo()
    this.blooms.clear()
    this.waves = []
    this.stuckAt = null
    this.calls = []
    this.hintAt = null
    this.teachAt = null
    this.last = last ? { from: last.from, to: last.path[last.path.length - 1] as number } : null
    this.frogs = []
    for (let i = 0; i < pads.length; i++) {
      const v = pads[i] as number
      if (v !== 0) this.frogs.push(this.frogOn(i, v > 0 ? 1 : -1, Math.abs(v) === 2))
    }
    this.dried["1"] = Array.from({ length: hopped.mine }, () => ({ king: false, at: -9 }))
    this.dried["-1"] = Array.from({ length: hopped.theirs }, () => ({ king: false, at: -9 }))
    this.moves = []
    if (this.cursor >= this.pond.count) this.cursor = -1
  }

  private frogOn(pad: number, side: Side, king: boolean): Frog {
    return { side, king, pad, x: (this.pond.col[pad] as number) + 0.5, y: (this.pond.row[pad] as number) + 0.5, lift: 0, stretch: 1, squash: 0, tilt: 0, shake: 0, blinkAt: this.t + this.chance() * 5, gladFor: 0, crownAt: king ? -9 : 0, gone: false }
  }

  private at(pad: number): Frog | null {
    return this.frogs.find((f) => f.pad === pad && !f.gone) ?? null
  }

  /** Losing every frog wins here: all of them stand on their heads, till they are off the pond. */
  get turned(): boolean {
    return this.rules.goal === "lose"
  }

  get busy(): boolean {
    return this.hops.length > 0
  }

  /** Whether anything on the pond is moving more than the air does. */
  get lively(): boolean {
    return this.hops.length > 0 || this.swims.length > 0 || this.fx.busy
  }

  /** Play a move already decided, then call `then`. `from` skips the hops the child has already made. */
  animate(m: Move, side: Side, crowned: boolean, then: () => void, done = 0): void {
    const frog = this.picked && this.picked.side === side && done > 0 ? this.picked : (this.at(m.from) ?? this.picked)
    if (!frog) {
      then()
      return
    }
    this.push(frog, m, side, crowned, done)
    this.after.push(then)
    this.last = { from: m.from, to: m.path[m.path.length - 1] as number }
    if (this.hops.length === 0) this.settle()
  }

  private push(frog: Frog, m: Move, side: Side, crowned: boolean, done: number, upTo = m.path.length): void {
    for (let i = done; i < upTo; i++) {
      const over = m.caps[i] ?? -1
      const from = i === 0 ? m.from : (m.path[i - 1] as number)
      const to = m.path[i] as number
      const far = Math.abs((this.pond.row[to] as number) - (this.pond.row[from] as number))
      const time = (over >= 0 ? HOP_TIME : STEP_TIME) * (1 + (far - 1) * 0.12) * (i > 0 ? 0.86 : 1)
      this.hops.push({ frog, from, to, over, n: i + 1, of: m.caps.length, t: 0, time, high: (over >= 0 ? 0.95 : 0.5) + (far - 1) * 0.12, crown: crowned && i === m.path.length - 1, side, begun: false })
    }
    frog.pad = m.path[upTo - 1] ?? frog.pad
  }

  /** Put every frog down where it is going, at once. */
  finish(): void {
    let guard = 60
    while (this.hops.length > 0 && guard-- > 0) this.land(this.hops[0] as Hop, true)
    this.settle()
  }

  private settle(): void {
    if (this.hops.length > 0) return
    const list = this.after
    this.after = []
    for (const f of list) f()
  }

  sing(side: Side | 0): void {
    this.singing = side
    for (const f of this.frogs) if (f.side === side) f.gladFor = 99
  }

  /** Pads whose frogs cannot go anywhere: they look about and shake, and every pad that stops them is ringed. */
  showStuck(side: Side): void {
    const ways: { from: number; to: number }[] = []
    for (const f of this.frogs) {
      if (f.side !== side || f.gone) continue
      f.shake = 1.3
      const lo = f.king ? 0 : side === 1 ? 0 : 2
      const hi = f.king ? 4 : lo + 2
      for (let d = lo; d < hi; d++) {
        const p = this.pond.near[f.pad * 4 + d] as number
        if (p >= 0) ways.push({ from: f.pad, to: p })
      }
    }
    this.stuckAt = { pads: [...new Set(ways.map((w) => w.to))], ways, t: this.t }
  }

  get stops(): readonly number[] {
    return this.stuckAt?.pads ?? []
  }

  /** The whole pond answers: a wave runs out from here, every pad dips as it passes and every frog of this side leaps. */
  wave(pad: number, force: number): void {
    if (pad < 0) return
    this.waves.push({ x: this.pond.col[pad] as number, y: this.pond.row[pad] as number, t: 0, force, met: new Set() })
  }

  /** A lotus opens here and stays until the pond is set out again. */
  bloom(pad: number, wait = 0): void {
    if (pad >= 0 && !this.pond.rock[pad] && !this.blooms.has(pad)) this.blooms.set(pad, this.t + wait)
  }

  get bloomed(): number {
    return this.blooms.size
  }

  /** The hop in the air is the last of this many: how far it has come, 0 to 1; -1 when it is not. */
  lastHop(least: number): number {
    const h = this.hops[0]
    if (h?.side !== 1 || this.hops.length > 1 || h.of < least || h.n !== h.of) return -1
    return Math.min(1, h.t / h.time)
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  private get mid(): boolean {
    return this.path.length > 0
  }

  private options(): Move[] {
    const p = this.picked
    if (!p) return []
    const from = this.mid ? this.startPad : p.pad
    return this.moves.filter((m) => m.from === from && this.path.every((v, i) => m.path[i] === v))
  }
  private startPad = -1

  private aim(): void {
    const done = this.path.length
    const seen = new Map<number, boolean>()
    const gives = new Set<number>()
    for (const m of this.options()) {
      const next = m.path[done]
      if (next === undefined) continue
      const risky = this.risky(m)
      if (this.gives(m)) gives.add(next)
      seen.set(next, (seen.get(next) ?? true) && risky)
    }
    this.targets = [...seen].map(([pad, risky]) => ({ pad, risky, gives: gives.has(pad) }))
  }

  /** Give the child their moves; a frog picked up early stays picked if it can move. */
  give(moves: readonly Move[]): void {
    this.moves = moves
    this.path = []
    this.call()
    if (this.wanted !== null) {
      const f = this.at(this.wanted)
      const to = this.wantedTo
      this.wanted = this.wantedTo = null
      if (f && moves.some((m) => m.from === f.pad)) {
        this.pick(f)
        // The pad was touched too: that is the move, if it still is one.
        if (to !== null && this.targets.some((t) => t.pad === to)) {
          this.go(to)
          return
        }
      } else this.picked = null
    }
    if (this.keys && this.cursor < 0) this.cursor = moves[0]?.from ?? 0
  }

  /** A hop that must be taken is shown before anything is touched: the frogs that can take it glow, and bounce once. */
  private call(): void {
    const must = this.rules.must && this.moves.length > 0 && this.moves.every((m) => m.caps.length > 0)
    this.calls = must ? [...new Set(this.moves.map((m) => m.from))] : []
    if (!must) return
    this.callAt = this.t
    for (const pad of this.calls) {
      const f = this.at(pad)
      if (f) f.squash = -0.3
    }
    this.sound.call()
  }

  /** The frogs that must hop now, if any must. */
  get called(): readonly number[] {
    return this.calls
  }
  /** Part way through a hop, waiting to be told which way. */
  get forked(): boolean {
    return this.mid
  }
  get aims(): readonly { readonly pad: number; readonly risky: boolean }[] {
    return this.targets
  }
  get cursorAt(): number {
    return this.cursor
  }

  drop(): void {
    if (!this.mid) this.letGo()
  }

  /** Let go of everything, even in the middle of a hop. */
  private letGo(): void {
    this.picked = null
    this.path = []
    this.startPad = -1
    this.targets = []
    this.drag = null
    this.wanted = this.wantedTo = null
    this.again = false
  }

  /** The moves that go on from where the picked frog is, in the middle of a hop. */
  get ways(): readonly Move[] {
    return this.mid ? this.options() : []
  }

  private pick(f: Frog): void {
    this.picked = f
    this.path = []
    this.startPad = f.pad
    this.hintAt = null
    this.lent = false
    f.squash = -0.16
    this.sound.pick(1)
    this.aim()
    this.events.onTouch("pick")
  }

  hint(m: Move): void {
    const done = this.path.length
    const f = this.at(m.from)
    if (f && !this.mid) {
      this.pick(f)
      this.lent = true
    }
    this.teachAt = null
    // In the middle of a hop only the rest of it is shown, from where the frog is.
    this.hintAt = { from: this.mid ? (this.path[done - 1] as number) : m.from, path: m.path.slice(done), t: 0 }
  }

  /** Only which frog: where it goes is the child's to find. */
  point(pad: number): void {
    const f = this.at(pad)
    if (!f || this.mid) return
    f.squash = -0.34
    f.gladFor = 0.8
    this.teachAt = null
    this.hintAt = { from: pad, path: [], t: 0 }
  }

  /** Whether the hand is pointing. */
  get teaching(): boolean {
    return this.teachAt !== null
  }

  /** A hand shows this move until something is touched. */
  teach(m: Move | null): void {
    const done = this.path.length
    const to = m?.path[done]
    this.teachAt = m && to !== undefined ? { from: this.mid ? (this.path[done - 1] as number) : m.from, to } : null
  }

  /** Someone who can move waves, so a child who has stopped sees where to look. */
  nudge(): void {
    const list = [...new Set(this.moves.map((m) => m.from))]
    const pad = list[Math.floor(this.chance() * list.length)]
    const f = pad === undefined ? null : this.at(pad)
    if (f && !this.picked) {
      f.squash = -0.34
      f.gladFor = 0.8
      this.sound.plip()
    }
  }

  /** Make a whole move, as a script does. */
  choose(m: Move): void {
    if (this.busy) this.finish()
    const f = this.at(m.from)
    if (!f) return
    this.picked = null
    this.hintAt = null
    this.path = []
    this.targets = []
    this.moves = []
    this.doneHops = 0
    this.events.onMove(m)
  }

  /** Where a pad is, in the canvas. */
  padPoint(i: number): { x: number; y: number } {
    return this.where(i)
  }

  get holding(): boolean {
    return this.picked !== null
  }

  private padUnder(px: number, py: number): number {
    const at = squareAt(this.layout, px, py)
    if (!at) return -1
    return padAt(this.layout.size, at[0], at[1])
  }

  down(id: number, px: number, py: number): boolean {
    if (!this.active) return false
    this.keys = false
    // Whoever is in the air lands now: the touch comes first.
    if (this.busy) this.finish()
    const pad = this.padUnder(px, py)
    if (pad < 0) {
      this.fx.ring(px, py, this.layout.cell * 0.5, fade(this.theme.shine, 0.9))
      this.sound.plip()
      this.drop()
      this.events.onTouch("water")
      return true
    }
    // Touched again, a picked frog may be about to be dragged: it is put down when the finger lifts.
    const same = this.picked !== null && !this.mid && this.picked.pad === pad
    // Picked up by the lamp and not by the child, whose first tap on it means to take it. The next puts it down.
    this.again = same && !this.lent
    this.lent = false
    if (!same) this.press(pad)
    if (this.picked && !this.mid && this.picked.pad === pad) this.drag = { id, x: px, y: py, moved: false, sx: px, sy: py }
    return true
  }

  move(id: number, px: number, py: number): void {
    const d = this.drag
    if (!d || d.id !== id) return
    d.x = px
    d.y = py
    if (Math.hypot(px - d.sx, py - d.sy) > 8) d.moved = true
  }

  up(id: number): void {
    const d = this.drag
    const again = this.again
    this.drag = null
    this.again = false
    if (!d || d.id !== id || !this.picked) return
    if (!d.moved) {
      if (again) {
        this.picked.squash = 0.16
        this.sound.down()
        this.drop()
      }
      return
    }
    const f = this.picked
    const pad = this.padUnder(d.x, d.y)
    // Let go over the water or the wrong pad: it hops home and stays picked.
    f.x = (d.x - this.layout.board.x) / this.layout.cell
    f.y = (d.y - this.layout.board.y) / this.layout.cell
    f.lift = 0.3
    if (pad >= 0 && this.moves.length === 0 && pad !== f.pad) this.plan(pad)
    else if (pad >= 0 && this.targets.some((t) => t.pad === pad)) this.go(pad)
    else if (pad !== f.pad) this.sound.back()
  }

  cancel(): void {
    this.drag = null
    this.again = false
  }

  /** The rival is still thinking and a frog is held: go here when the turn comes. */
  private plan(pad: number): void {
    this.wantedTo = pad
    this.dipV[pad] = 3
    this.sound.plip()
  }

  /** A pad touched, or Enter on it. */
  private press(pad: number): void {
    const f = this.at(pad)
    if (this.picked && this.options().some((m) => m.path.indexOf(pad, this.path.length) >= 0)) {
      this.go(pad)
      return
    }
    if (this.wanted !== null && this.moves.length === 0 && f?.side !== 1) {
      this.plan(pad)
      return
    }
    // In the middle of a hop there is no way but on.
    if (this.mid) {
      for (const t of this.targets) this.dipV[t.pad] = 3
      this.sound.no()
      return
    }
    if (f?.side === 1) {
      if (this.moves.length === 0) {
        // The rival is still thinking: this one, then.
        this.wanted = pad
        this.wantedTo = null
        this.picked = f
        this.targets = []
        f.squash = -0.1
        this.sound.pick(1)
        return
      }
      if (this.moves.some((m) => m.from === pad)) {
        if (this.picked === f) {
          this.sound.down()
          this.drop()
        } else this.pick(f)
        return
      }
      f.shake = 1
      this.sound.no()
      this.drop()
      // Whoever can move says so.
      for (const m of this.moves) {
        const o = this.at(m.from)
        if (o && o.squash === 0) o.squash = -0.3
      }
      this.events.onTouch("blocked")
      return
    }
    if (f) {
      f.shake = 0.5
      f.gladFor = 0.5
      this.sound.pick(-1)
      this.events.onTouch("rival")
    } else {
      this.dipV[pad] = 4
      this.sound.plip()
      const c = this.where(pad)
      this.fx.ring(c.x, c.y, this.layout.cell * 0.7, fade(this.theme.shine, 0.9))
      this.events.onTouch("water")
    }
    this.drop()
  }

  /** On to a pad: every hop up to it, and past it while there is one way only. */
  private go(pad: number): void {
    const f = this.picked
    if (!f) return
    const done = this.path.length
    let best: Move | null = null
    let at = 99
    for (const m of this.options()) {
      const i = m.path.indexOf(pad, done)
      if (i >= 0 && i < at) {
        at = i
        best = m
      }
    }
    if (!best) return
    this.teachAt = null
    this.hintAt = null
    this.path = best.path.slice(0, at + 1)
    // On while every way goes the same.
    let ways = this.options()
    while (ways.length > 0) {
      const next = new Set(ways.map((m) => m.path[this.path.length]))
      if (next.size !== 1) break
      const only = [...next][0]
      if (only === undefined) break
      this.path.push(only)
      ways = this.options()
    }
    const whole = ways.find((m) => m.path.length === this.path.length)
    this.calls = []
    if (whole) {
      this.targets = []
      const m = whole
      this.picked = f
      this.path = []
      this.moves = []
      this.startPad = -1
      f.pad = m.from
      this.doneHops = done
      this.events.onMove(m)
      this.doneHops = 0
      this.picked = null
      return
    }
    // A fork: hop to it, and wait to be told which way.
    this.push(f, ways[0] as Move, 1, false, done, this.path.length)
    this.targets = []
    this.after.push(() => {
      this.aim()
      this.events.onFork?.()
    })
  }
  /** How many hops of the move being told have already been seen. */
  doneHops = 0

  key(e: KeyboardEvent): boolean {
    if (!this.active) return false
    const { size } = this.layout
    if (e.key.startsWith("Arrow")) {
      this.keys = true
      if (this.targets.length > 0) {
        this.aimCursor(e.key)
        return true
      }
      if (this.cursor < 0) {
        this.cursor = this.picked?.pad ?? this.moves[0]?.from ?? this.pond.count - 1
        return true
      }
      let x = this.pond.col[this.cursor] as number
      let y = this.pond.row[this.cursor] as number
      if (e.key === "ArrowLeft") x -= 2
      if (e.key === "ArrowRight") x += 2
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const dy = e.key === "ArrowUp" ? -1 : 1
        if (y + dy < 0 || y + dy >= size) return true
        // Zig and zag up the pond.
        x += y % 2 === 0 ? -1 : 1
        y += dy
        if (x < 0) x += 2
        if (x >= size) x -= 2
      }
      const next = padAt(size, x, y)
      if (next >= 0) {
        this.cursor = next
        this.sound.step()
      }
      return true
    }
    if (e.key === "Enter" || e.key === " ") {
      this.keys = true
      if (this.busy) this.finish()
      if (this.cursor < 0) this.cursor = this.moves[0]?.from ?? 0
      else this.press(this.cursor)
      return true
    }
    // Next frog that can move.
    if (e.key === "n" || e.key === "N") {
      this.keys = true
      const from = [...new Set(this.moves.map((m) => m.from))].sort((a, b) => a - b)
      if (from.length > 0) this.cursor = from.find((p) => p > this.cursor) ?? (from[0] as number)
      return true
    }
    if (e.key === "Escape" && this.picked && !this.mid) {
      this.drop()
      return true
    }
    return false
  }

  /** With a frog picked up, the arrows go only where it can: to the nearest pad that way. */
  private aimCursor(key: string): void {
    const [dx, dy] = key === "ArrowLeft" ? [-1, 0] : key === "ArrowRight" ? [1, 0] : key === "ArrowUp" ? [0, -1] : [0, 1]
    const here = this.cursor >= 0 ? this.cursor : (this.picked?.pad ?? 0)
    const col = (i: number) => this.pond.col[i] as number
    const row = (i: number) => this.pond.row[i] as number
    let best = -1
    let near = Number.POSITIVE_INFINITY
    // Its own pad too, to put it down again.
    for (const pad of [...this.targets.map((t) => t.pad), ...(this.picked && !this.mid ? [this.picked.pad] : [])]) {
      if (pad === here) continue
      const x = col(pad) - col(here)
      const y = row(pad) - row(here)
      const on = x * dx + y * dy
      if (on <= 0) continue
      const d = on + Math.abs(x * dy) * 1.5 + Math.abs(y * dx) * 1.5
      if (d < near) {
        near = d
        best = pad
      }
    }
    if (best < 0) return
    this.cursor = best
    this.sound.step()
  }

  // ─── Time ──────────────────────────────────────────────────────────────────

  private where(pad: number): { x: number; y: number } {
    return centre(this.layout, this.pond.col[pad] as number, this.pond.row[pad] as number)
  }

  private take(h: Hop, now: boolean): void {
    if (h.over < 0) return
    const f = this.at(h.over)
    if (!f) return
    f.gone = true
    f.pad = -1
    const side = f.side
    const slot = this.dried[side === 1 ? "1" : "-1"].length + this.swims.filter((s) => s.side === side).length
    const c = this.where(h.over)
    if (now) {
      this.frogs = this.frogs.filter((x) => x !== f)
      this.dried[side === 1 ? "1" : "-1"].push({ king: f.king, at: this.t })
      return
    }
    this.swims.push({ frog: f, t: 0, fx: c.x, fy: c.y, tx: 0, ty: 0, slot, side })
    this.sound.splash(h.of > 1)
    this.fx.splash(c.x, c.y, this.layout.cell, 16, fade(this.theme.shine, 0.9))
    this.fx.ring(c.x, c.y, this.layout.cell * 0.9, fade(this.theme.shine, 0.9), 0.9, 3)
  }

  private land(h: Hop, now = false): void {
    const f = h.frog
    f.x = (this.pond.col[h.to] as number) + 0.5
    f.y = (this.pond.row[h.to] as number) + 0.5
    f.lift = 0
    f.tilt = 0
    if (!h.begun || h.t < h.time * 0.5) this.take(h, now)
    f.squash = 0.34
    this.dipV[h.to] = 6
    this.hops.shift()
    if (!now) {
      this.sound.land(h.side, 1 - (this.pond.row[h.to] as number) / this.pond.size, h.n === h.of && h.of > 2)
      const c = this.where(h.to)
      this.fx.ring(c.x, c.y, this.layout.cell * 0.85, fade(this.theme.shine, 0.8))
      this.fx.splash(c.x, c.y + this.layout.cell * 0.3, this.layout.cell, 5, fade(this.theme.shine, 0.8))
    }
    if (h.over >= 0) this.events.onHop(h.side, h.n, h.of, h.to)
    if (h.crown) {
      f.king = true
      f.crownAt = this.t
      f.gladFor = 1.4
      const c = this.where(h.to)
      this.fx.burst("star", c.x, c.y - this.layout.cell * 0.4, this.layout.cell, h.side === 1 ? 22 : 9, ["#fff2a8", "#ffd34d", "#ffffff"])
      this.sound.crown(h.side)
      this.events.onCrown(h.side, h.to, h.of)
    }
  }

  update(dt: number): void {
    this.t += dt
    const rush = this.hops.length > 6 ? 1.3 : 1
    let left = dt * rush
    while (left > 0 && this.hops.length > 0) {
      const h = this.hops[0] as Hop
      if (!h.begun) {
        h.begun = true
        this.sound.leap(h.side, h.n)
        this.dipV[h.from] = 4
      }
      const before = h.t
      h.t += left
      const k = Math.min(1, h.t / h.time)
      if (before < h.time * 0.45 && h.t >= h.time * 0.45 && h.over >= 0) {
        this.take(h, false)
        this.sound.over(h.side, h.n - 1)
      }
      const f = h.frog
      const fx = (this.pond.col[h.from] as number) + 0.5
      const fy = (this.pond.row[h.from] as number) + 0.5
      const tx = (this.pond.col[h.to] as number) + 0.5
      const ty = (this.pond.row[h.to] as number) + 0.5
      const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65
      f.x = fx + (tx - fx) * e
      f.y = fy + (ty - fy) * e
      f.lift = Math.sin(k * Math.PI) * h.high * (this.calm ? 0.55 : 1)
      f.stretch = this.calm ? 1 : 1 + Math.cos(k * Math.PI) * 0.16 * (k < 0.5 ? 1 : 0.6) + Math.sin(k * Math.PI) * 0.1
      f.tilt = this.calm ? 0 : Math.sin(k * Math.PI) * 0.16 * Math.sign(tx - fx)
      if (h.t < h.time) break
      left = h.t - h.time
      this.land(h)
      if (this.hops.length === 0) this.settle()
    }

    for (const s of this.swims) s.t += dt
    const out = this.swims.filter((s) => s.t >= SWIM_TIME)
    if (out.length > 0) {
      this.swims = this.swims.filter((s) => s.t < SWIM_TIME)
      for (const s of out) {
        this.frogs = this.frogs.filter((f) => f !== s.frog)
        this.dried[s.side === 1 ? "1" : "-1"].push({ king: s.frog.king, at: this.t })
        this.sound.dry()
      }
    }

    const held = this.drag?.moved ? this.picked : null
    for (const f of this.frogs) {
      if (f.gone) continue
      // Springs: a landing squashes, a pick-up stretches, both ring out.
      f.squash += (0 - f.squash) * Math.min(1, dt * 11)
      if (Math.abs(f.squash) < 0.004) f.squash = 0
      f.shake = Math.max(0, f.shake - dt * 2.2)
      f.gladFor = Math.max(0, f.gladFor - dt)
      if (this.t > f.blinkAt + 0.16) f.blinkAt = this.t + 1.5 + this.chance() * 5
      if (f !== held && !this.hops.some((h) => h.frog === f)) {
        const hx = (this.pond.col[f.pad] as number) + 0.5
        const hy = (this.pond.row[f.pad] as number) + 0.5
        const ease = Math.min(1, dt * 16)
        f.x += (hx - f.x) * ease
        f.y += (hy - f.y) * ease
        const up = f === this.picked ? 0.14 : 0
        f.lift += (up - f.lift) * Math.min(1, dt * 14)
        f.stretch += (1 - f.stretch) * Math.min(1, dt * 14)
        f.tilt += (0 - f.tilt) * Math.min(1, dt * 14)
      }
    }
    if (held && this.drag) {
      held.x += ((this.drag.x - this.layout.board.x) / this.layout.cell - held.x) * Math.min(1, dt * 30)
      held.y += ((this.drag.y - this.layout.board.y) / this.layout.cell - held.y) * Math.min(1, dt * 30)
      held.lift += (0.75 - held.lift) * Math.min(1, dt * 18)
    }
    for (let i = 0; i < this.dip.length; i++) {
      const v = (this.dipV[i] as number) - (this.dip[i] as number) * 190 * dt
      this.dipV[i] = v * Math.max(0, 1 - dt * 9)
      this.dip[i] = (this.dip[i] as number) + (this.dipV[i] as number) * dt
    }
    for (const w of this.waves) {
      w.t += dt
      for (let i = 0; i < this.pond.count; i++) {
        const d = Math.hypot((this.pond.col[i] as number) - w.x, (this.pond.row[i] as number) - w.y)
        if (w.met.has(i) || d > w.t * 11) continue
        w.met.add(i)
        this.dipV[i] = 5 * w.force
        const f = this.at(i)
        if (f && f.squash === 0) {
          f.squash = f.side === 1 ? -0.34 * w.force : 0.24 * w.force
          f.gladFor = Math.max(f.gladFor, f.side === 1 ? 0.9 : 0)
        }
      }
    }
    if (this.waves.length > 0) this.waves = this.waves.filter((w) => w.t < 1.4)
    if (this.hintAt) this.hintAt.t += dt
    this.gather += dt
  }

  /** Where the busiest frog is, for the rival's eyes. */
  focus(): { x: number; y: number } {
    const f = this.hops[0]?.frog ?? this.picked
    if (f) return { x: this.layout.board.x + f.x * this.layout.cell, y: this.layout.board.y + f.y * this.layout.cell }
    return { x: this.layout.board.x + this.layout.board.w / 2, y: this.layout.board.y + this.layout.board.h / 2 }
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  private art(): void {
    const r = (this.layout.cell * PAD) / 2
    const key = `${r}:${this.scale}:${this.theme.pad[1]}:${this.theme.bloom[1]}`
    if (key === this.artKey) return
    this.artKey = key
    this.padArt = [0.6, 2.2, 3.9, 5.3].flatMap((turn, i) => [paintPad(r, this.theme, turn, false, this.scale), paintPad(r, this.theme, turn, true, this.scale)].slice(0, i < 4 ? 2 : 1))
    this.rockArt = [paintRock(r, this.theme, this.scale, false), paintRock(r, this.theme, this.scale, true)]
  }

  draw(g: G): void {
    this.art()
    const { layout, theme, pond } = this
    const { cell } = layout
    const r = (cell * PAD) / 2
    const box = r * 2.3
    this.fx.drawRings(g)

    // Pads, each riding the water a little.
    const crowning = this.moves.length > 0 && this.picked && !this.picked.king
    for (let i = 0; i < pond.count; i++) {
      const c = this.where(i)
      const bob = this.calm ? 0 : Math.sin(this.t * 1.1 + i * 1.7) * cell * 0.012
      const down = Math.max(-0.05, Math.min(0.16, this.dip[i] as number))
      const y = c.y + bob + down * cell * 0.4
      const k = 1 - Math.abs(down) * 0.5
      if (pond.rock[i]) {
        g.drawImage(this.rockArt[i % 2] as HTMLCanvasElement, c.x - box / 2, c.y - box / 2, box, box)
        continue
      }
      const bloom = (i * 7) % 11 === 3 ? 1 : 0
      g.drawImage(this.padArt[((i * 5) % 4) * 2 + bloom] as HTMLCanvasElement, c.x - (box * k) / 2, y - (box * k) / 2, box * k, box * k)
      // The far bank's pads, where crowns wait, wear a thread of gold.
      if (this.active && pond.row[i] === 0 && this.rules.goal !== "lose") {
        g.strokeStyle = crowning ? `rgba(255, 221, 92, ${0.75 + (this.calm ? 0 : Math.sin(this.t * 4) * 0.2)})` : "rgba(255, 221, 92, 0.45)"
        g.lineWidth = Math.max(1.5, cell * 0.04)
        g.beginPath()
        g.ellipse(c.x, y, r * 0.84, r * 0.78, 0, 0, TAU)
        g.stroke()
      }
    }

    for (const [pad, at] of this.blooms) {
      const k = Math.min(1, Math.max(0, (this.t - at) / 0.45))
      if (k === 0) continue
      const c = this.where(pad)
      const over = this.calm ? 1 : k < 0.7 ? (k / 0.7) * 1.18 : 1.18 - ((k - 0.7) / 0.3) * 0.18
      flower(g, c.x + r * 0.46, c.y + r * 0.3, cell * 0.2 * over, theme.bloom)
    }

    // Where the rival's last frog came from and went.
    if (this.last && this.active && this.moves.length > 0 && !this.picked) {
      const a = this.where(this.last.from)
      const b = this.where(this.last.to)
      g.strokeStyle = fade(theme.shine, 0.6)
      g.lineWidth = Math.max(2, cell * 0.05)
      g.setLineDash([cell * 0.05, cell * 0.14])
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(a.x, a.y)
      g.lineTo(a.x + (b.x - a.x) * 0.72, a.y + (b.y - a.y) * 0.72)
      g.stroke()
      g.setLineDash([])
    }

    if (this.calls.length > 0 && !this.picked && this.moves.length > 0) {
      const beat = this.calm ? 0.5 : 0.5 + 0.5 * Math.sin((this.t - this.callAt) * 5)
      for (const pad of this.calls) {
        const c = this.where(pad)
        this.glow(g, pad, "#ffe24d", 0.95)
        for (const [color, w] of [["rgba(90, 52, 4, 0.75)", 0.16], ["#ffe24d", 0.095]] as const) {
          g.strokeStyle = color
          g.lineWidth = cell * w
          g.beginPath()
          g.ellipse(c.x, c.y, r * (0.98 + beat * 0.07), r * (0.93 + beat * 0.07), 0, 0, TAU)
          g.stroke()
        }
      }
    }
    if (this.picked && !this.busy) this.glow(g, this.picked.pad, "#fff6b0", 0.55)
    for (const t of this.targets) this.target(g, t.pad, t.risky, t.gives)
    if (this.hintAt) this.drawHint(g)
    if (this.keys && this.cursor >= 0 && this.active) {
      const c = this.where(this.cursor)
      g.strokeStyle = "#ffffff"
      g.lineWidth = Math.max(3, cell * 0.07)
      g.beginPath()
      g.ellipse(c.x, c.y, r * 1, r * 0.95, 0, 0, TAU)
      g.stroke()
      g.strokeStyle = "#123c4a"
      g.lineWidth = Math.max(1.5, cell * 0.025)
      g.beginPath()
      g.ellipse(c.x, c.y, r * 1.06, r * 1.01, 0, 0, TAU)
      g.stroke()
    }

    this.drawFrogs(g)
    if (this.hintAt) this.drawHinted(g)
    if (this.stuckAt) {
      // Each way out has a bar across it, and what stands there is ringed; nobody's face is covered.
      const k = Math.min(1, (this.t - this.stuckAt.t) / 0.25)
      const grow = this.calm ? 1 : 1.35 - k * 0.35
      g.lineCap = "round"
      g.globalAlpha = k
      for (const [color, w] of [["rgba(9, 36, 46, 0.85)", 0.14], ["#ffb54a", 0.08]] as const) {
        g.strokeStyle = color
        g.lineWidth = cell * w
        g.beginPath()
        for (const pad of this.stuckAt.pads) {
          const c = this.where(pad)
          g.moveTo(c.x + r * 0.98 * grow, c.y)
          g.ellipse(c.x, c.y, r * 0.98 * grow, r * 0.93 * grow, 0, 0, TAU)
        }
        for (const way of this.stuckAt.ways) {
          const from = this.where(way.from)
          const to = this.where(way.to)
          const x = (from.x + to.x) / 2
          const y = (from.y + to.y) / 2
          const dx = (to.y - from.y) * 0.17
          const dy = -(to.x - from.x) * 0.17
          g.moveTo(x - dx, y - dy)
          g.lineTo(x + dx, y + dy)
        }
        g.stroke()
      }
      g.globalAlpha = 1
    }
    this.drawSwims(g)
    if (this.teachAt) this.drawHand(g)
  }

  private glow(g: G, pad: number, color: string, a: number): void {
    const c = this.where(pad)
    const r = this.layout.cell * 0.62
    const f = g.createRadialGradient(c.x, c.y, r * 0.2, c.x, c.y, r)
    f.addColorStop(0, fade(color, a))
    f.addColorStop(1, fade(color, 0))
    g.fillStyle = f
    g.beginPath()
    g.arc(c.x, c.y, r, 0, TAU)
    g.fill()
  }

  /** A pad to land on: a bright ring; dotted and warm where the frog could be hopped; with a gold star where being hopped is the way to win. */
  private target(g: G, pad: number, risky: boolean, gives: boolean): void {
    const c = this.where(pad)
    const { cell } = this.layout
    const beat = this.calm ? 0 : Math.sin(this.t * 5) * 0.03
    const color = risky ? "#ffb054" : gives ? "#ffd94a" : "#ffffff"
    this.glow(g, pad, risky ? "#ff9a3c" : gives ? "#ffd94a" : "#ffffff", risky ? 0.4 : gives ? 0.8 : 0.6)
    g.strokeStyle = color
    g.lineWidth = Math.max(3, cell * 0.075)
    g.lineCap = "round"
    if (risky) g.setLineDash([cell * 0.1, cell * 0.16])
    g.beginPath()
    g.ellipse(c.x, c.y, cell * (0.42 + beat), cell * (0.38 + beat), 0, 0, TAU)
    g.stroke()
    g.setLineDash([])
    if (gives) {
      g.fillStyle = "#ffe98a"
      g.strokeStyle = "#7a5200"
      g.lineWidth = Math.max(1, cell * 0.025)
      star(g, c.x, c.y, cell * 0.2, 5)
      g.stroke()
    } else if (!risky) {
      g.fillStyle = color
      g.beginPath()
      g.arc(c.x, c.y, cell * 0.09, 0, TAU)
      g.fill()
    } else {
      // Three small ripples: something could come over here.
      g.lineWidth = Math.max(1.5, cell * 0.04)
      for (const k of [-0.09, 0.03]) {
        g.beginPath()
        g.moveTo(c.x - cell * 0.15, c.y + cell * k)
        g.quadraticCurveTo(c.x - cell * 0.07, c.y + cell * (k - 0.08), c.x, c.y + cell * k)
        g.quadraticCurveTo(c.x + cell * 0.07, c.y + cell * (k + 0.08), c.x + cell * 0.15, c.y + cell * k)
        g.stroke()
      }
    }
  }

  /** Where the ring of the lamp is, and how wide: for the walk, which looks whether it can be seen. */
  get lit(): { x: number; y: number; rx: number; ry: number } | null {
    if (!this.hintAt) return null
    const c = this.where(this.hintAt.from)
    const r = (this.layout.cell * PAD) / 2
    return { x: c.x, y: c.y - this.layout.cell * 0.06, rx: r * 1.02, ry: r * 1.02 }
  }

  /** The frog the lamp means: a bright ring round it, over everything, beating until something is touched. */
  private drawHinted(g: G): void {
    const at = this.lit
    if (!at || this.hops.length > 0) return
    const { cell } = this.layout
    const beat = this.calm ? 0 : 0.5 + 0.5 * Math.sin((this.hintAt?.t ?? 0) * 6)
    for (const [color, w] of [["rgba(70, 40, 2, 0.9)", 0.17], ["#ffe24d", 0.1]] as const) {
      g.strokeStyle = color
      g.lineWidth = cell * w
      g.beginPath()
      g.ellipse(at.x, at.y, at.rx + beat * cell * 0.05, at.ry + beat * cell * 0.05, 0, 0, TAU)
      g.stroke()
    }
    // Four short rays, so it is not only a color.
    g.lineCap = "round"
    for (const [color, w] of [["rgba(70, 40, 2, 0.9)", 0.13], ["#fff6b0", 0.07]] as const) {
      g.strokeStyle = color
      g.lineWidth = cell * w
      g.beginPath()
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2
        const near = at.rx + cell * (0.14 + beat * 0.05)
        g.moveTo(at.x + Math.cos(a) * near, at.y + Math.sin(a) * near)
        g.lineTo(at.x + Math.cos(a) * (near + cell * 0.12), at.y + Math.sin(a) * (near + cell * 0.12))
      }
      g.stroke()
    }
  }

  private drawHint(g: G): void {
    const h = this.hintAt
    if (!h) return
    let from = this.where(h.from)
    const { cell } = this.layout
    g.lineCap = "round"
    const run = this.calm ? 1 : Math.min(1, (h.t % 1.6) / 0.9)
    const n = h.path.length
    for (const [i, pad] of h.path.entries()) {
      const to = this.where(pad)
      const k = Math.max(0, Math.min(1, run * n - i))
      if (k > 0) {
        for (let d = 0; d <= 6; d++) {
          const q = (d / 6) * k
          g.fillStyle = "#fff2a0"
          g.globalAlpha = 0.95
          g.beginPath()
          g.arc(from.x + (to.x - from.x) * q, from.y + (to.y - from.y) * q - Math.sin(q * Math.PI) * cell * 0.4, cell * 0.065, 0, TAU)
          g.fill()
        }
      }
      g.globalAlpha = 1
      from = to
    }
    this.glow(g, h.path[n - 1] ?? h.from, "#ffe24d", 0.8)
  }

  private faceOf(f: Frog): Face {
    const blink = this.t > f.blinkAt ? 1 : 0
    // Everyone watches the frog in the air; else my frogs look across, and theirs back.
    const flying = this.hops[0]?.frog
    let lookX = Math.sin(this.t * 0.4 + f.pad) * 0.4
    let lookY = f.side === 1 ? -0.7 : 0.7
    const at = flying && flying !== f ? flying : this.picked && this.picked !== f ? this.picked : null
    if (at) {
      const dx = at.x - f.x
      const dy = at.y - at.lift - f.y
      const d = Math.hypot(dx, dy) || 1
      lookX = dx / d
      lookY = dy / d
    }
    const mood = f.gladFor > 0 ? (this.singing && Math.sin(this.t * 9 + f.x * 2) > 0 ? "croak" : "glad") : flying === f ? "glad" : at && flying && flying.side !== f.side && Math.abs(at.x - f.x) < 1.3 && Math.abs(at.y - f.y) < 1.3 ? "wow" : "calm"
    return { lookX, lookY, blink, mood }
  }

  private drawFrogs(g: G): void {
    const { cell, board } = this.layout
    const r = cell * FROG
    const list = this.frogs.filter((f) => !f.gone).sort((a, b) => (a.lift > 0.2 ? 100 : 0) - (b.lift > 0.2 ? 100 : 0) || a.y - b.y)
    for (const f of list) {
      const x = board.x + f.x * cell
      const base = board.y + f.y * cell
      const pad = f.pad >= 0 && f.lift < 0.05 ? (this.dip[f.pad] as number) * cell * 0.4 : 0
      const bob = f.lift < 0.05 && !this.calm ? Math.sin(this.t * 1.1 + f.pad * 1.7) * cell * 0.012 : 0
      g.fillStyle = `rgba(8, 40, 38, ${0.34 - Math.min(0.2, f.lift * 0.2)})`
      g.beginPath()
      g.ellipse(x, base + r * 0.5, r * (0.8 - f.lift * 0.2), r * (0.25 - f.lift * 0.06), 0, 0, TAU)
      g.fill()
      const shake = f.shake > 0 && !this.calm ? Math.sin(f.shake * 26) * f.shake * cell * 0.09 : 0
      const hopping = this.singing === f.side && !this.calm ? Math.abs(Math.sin(this.t * 5 + f.x)) * 0.16 : 0
      const breath = this.calm ? 0 : Math.sin(this.t * 2 + f.pad) * 0.012
      const crown = f.king ? (f.side === 1 ? this.looks.crown : "gold") : null
      const fall = f.king && this.t - f.crownAt < 0.3 && !this.calm
      drawFrog(g, f.side === 1 ? this.looks.mine : this.looks.theirs, x + shake, base - cell * 0.06 + pad + bob - (f.lift + hopping) * cell, r, this.faceOf(f), {
        crown: fall ? null : crown,
        stretch: f.stretch * (1 - f.squash) + breath,
        tilt: f.tilt + (f.shake > 0 && !this.calm ? Math.sin(f.shake * 26) * 0.1 : 0),
        scale: this.scale,
        puff: this.singing === f.side ? Math.max(0, Math.sin(this.t * 9 + f.x * 2)) : 0,
        over: this.turned,
      })
    }
  }

  // ─── Swimming, and the logs ────────────────────────────────────────────────

  /** Where the n-th frog of a side sits on its log, and how big. */
  private seat(side: Side, n: number): { x: number; y: number; r: number } {
    // A frog that was hopped sits with who hopped it; on a turned pond with its own, who wanted it there.
    const log = (side === 1) !== this.turned ? this.layout.rivalTray : this.layout.mineTray
    const most = this.layout.size === 6 ? 6 : 12
    const rows = this.layout.wide ? 2 : 1
    const per = Math.ceil(most / rows)
    const h = log.h / rows
    const gap = Math.min(h * 1.05, (log.w - h * 0.6) / per)
    const r = Math.min(h * 0.5, gap * 0.62)
    return { x: log.x + gap * 0.55 + (n % per) * gap, y: log.y + h * (Math.floor(n / per) + 0.5), r }
  }

  private drawSwims(g: G): void {
    for (const s of this.swims) {
      const k = Math.min(1, s.t / SWIM_TIME)
      const to = this.seat(s.side, s.slot)
      const skin = s.side === 1 ? this.looks.mine : this.looks.theirs
      const r = this.layout.cell * FROG
      if (k < 0.3) {
        // Under: only rings.
        const d = k / 0.3
        g.globalAlpha = 1 - d
        drawFrog(g, skin, s.fx, s.fy + r * 0.5 * d, r * (1 - d * 0.35), { lookX: 0, lookY: -0.5, blink: 0, mood: this.turned ? "glad" : "wow" }, { scale: this.scale, over: this.turned })
        g.globalAlpha = 1
        continue
      }
      const e = (k - 0.3) / 0.7
      const q = e * e * (3 - 2 * e)
      const size = r * 0.65 + (to.r - r * 0.65) * q
      drawFrog(g, skin, s.fx + (to.x - s.fx) * q, s.fy + (to.y - s.fy) * q - Math.sin(q * Math.PI) * this.layout.cell * 1.2, size, { lookX: 0, lookY: 0, blink: 0, mood: "glad" }, { scale: this.scale, tilt: this.calm ? 0 : (1 - e) * (this.turned ? Math.PI * 3 : 5) * (s.side === 1 ? 1 : -1) * (e < 1 ? 1 : 0), crown: null })
    }
  }

  /** The frogs drying on their logs. */
  drawDried(g: G): void {
    for (const side of [1, -1] as const) {
      if (this.turned) this.drawPlaces(g, side)
      for (const [n, d] of this.dried[side === 1 ? "1" : "-1"].entries()) {
        const s = this.seat(side, n)
        const pop = Math.min(1, (this.t - d.at) / 0.25)
        const blink = Math.sin(this.t * 0.7 + n * 2.1) > 0.96 ? 1 : 0
        drawFrog(g, side === 1 ? this.looks.mine : this.looks.theirs, s.x, s.y, s.r, { lookX: Math.sin(this.t * 0.5 + n), lookY: 0.2, blink, mood: this.singing === side || this.turned ? "glad" : "calm" }, { scale: this.scale, stretch: this.calm ? 1 : 0.8 + pop * 0.2 })
      }
    }
  }

  /** A turned pond's goal, in sight all through: a place on the log for every frog of a side, and the crown for whoever fills theirs first. */
  private drawPlaces(g: G, side: Side): void {
    const most = this.dried[side === 1 ? "1" : "-1"].length + this.swims.filter((s) => s.side === side).length + this.frogs.filter((f) => f.side === side && !f.gone).length
    g.globalAlpha = 0.42
    for (let n = this.dried[side === 1 ? "1" : "-1"].length; n < most; n++) {
      const s = this.seat(side, n)
      drawFrog(g, side === 1 ? this.looks.mine : this.looks.theirs, s.x, s.y, s.r, { lookX: 0, lookY: 0, blink: 1, mood: "calm" }, { scale: this.scale })
    }
    g.globalAlpha = 1
    const last = this.seat(side, Math.max(0, most - 1))
    drawCrown(g, side === 1 ? this.looks.crown : "gold", last.x, last.y - last.r * 0.72, last.r * 0.62)
  }

  private drawHand(g: G): void {
    const h = this.teachAt
    if (!h) return
    const { cell } = this.layout
    const a = this.where(h.from)
    const b = this.where(h.to)
    const t = this.calm ? (Math.floor(this.gather / 1.4) % 2 ? 0.8 : 0.1) : (this.gather % 2.4) / 2.4
    // Tap the frog, travel, tap the pad.
    const k = this.picked ? 1 : t < 0.25 ? 0 : t < 0.6 ? (t - 0.25) / 0.35 : 1
    const q = k * k * (3 - 2 * k)
    const press = this.picked ? Math.max(0, Math.sin(this.gather * 5)) : (t > 0.1 && t < 0.2) || (t > 0.66 && t < 0.78) ? 1 : 0
    const x = a.x + (b.x - a.x) * q
    const y = a.y + (b.y - a.y) * q
    if (press > 0.5) {
      g.strokeStyle = "rgba(255, 255, 255, 0.9)"
      g.lineWidth = 3
      g.beginPath()
      g.arc(x, y, cell * 0.36, 0, TAU)
      g.stroke()
    }
    // From below, so the frog's face and the pad stay in sight.
    drawHand(g, x + cell * 0.1, y + cell * 0.2 - press * 2, cell * 0.42 * (1 - press * 0.08))
  }

  /** A flower for the kindest pads, on the title. */
  drawFlower(g: G, x: number, y: number, r: number): void {
    flower(g, x, y, r, this.theme.bloom)
  }
}

/** A pointing hand whose fingertip is at x, y. */
export function drawHand(g: G, x: number, y: number, s: number): void {
  g.save()
  g.translate(x, y)
  g.rotate(-0.35)
  g.scale(s, s)
  g.fillStyle = "#ffffff"
  g.strokeStyle = "#173e49"
  g.lineWidth = 0.09
  g.lineJoin = "round"
  g.beginPath()
  g.moveTo(-0.16, 0.12)
  g.bezierCurveTo(-0.16, -0.06, 0.16, -0.06, 0.16, 0.12)
  g.lineTo(0.16, 0.66)
  g.bezierCurveTo(0.3, 0.56, 0.44, 0.62, 0.45, 0.76)
  g.bezierCurveTo(0.58, 0.68, 0.72, 0.74, 0.72, 0.88)
  g.bezierCurveTo(0.86, 0.84, 0.94, 0.94, 0.94, 1.06)
  g.lineTo(0.92, 1.38)
  g.bezierCurveTo(0.9, 1.76, 0.66, 1.94, 0.36, 1.94)
  g.bezierCurveTo(0.06, 1.94, -0.1, 1.8, -0.26, 1.54)
  g.lineTo(-0.58, 1.06)
  g.bezierCurveTo(-0.66, 0.88, -0.42, 0.74, -0.28, 0.92)
  g.lineTo(-0.16, 1.08)
  g.closePath()
  g.fill()
  g.stroke()
  g.restore()
}
