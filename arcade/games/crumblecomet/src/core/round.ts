// One wall and one comet: the rules, in equal steps, with no screen, no sound
// and no clock of their own. A seed and the same hand make the same round.
//
// The sky is 100 wide and 120 tall. A comet moves less than half of its own
// width in a step at its quickest, so it cannot pass through a block or the
// cloud. What keeps a rally from stalling is here too, and gentle: a comet
// that goes nearly flat is turned a little, and one that has met nothing for a
// while leans toward the nearest block, more the longer it lasts.

import { Bag, type Rng, stream } from "../../../../parts/rng/index.ts"
import { HITS, type Kind, type Sky, type Sprinkle } from "./bakes.ts"

export const W = 100
export const H = 120
export const CELL_W = 10
export const CELL_H = 7
/** Room over the wall for a comet to run along. */
export const TOP = 9
export const CLOUD_Y = 106
export const R = 2.1
export const HZ = 120
const DT = 1 / HZ
/** The furthest the cloud's edge sends it from straight up. */
export const WIDEST = (60 * Math.PI) / 180
/** Of its speed, how much must go up or down. Less, and it is turned. */
export const FLAT = 0.3
/** A comet that nobody throws goes by itself. */
export const PATIENCE = 4
export const FETCH = 1.1
export const LIFT = 1.15
const STICK = 1.3
/** Of the way to the finger, how much the hat goes in a step. */
const EASE = 0.35
export const LASTS: Readonly<Record<Sprinkle, number>> = { wide: 13, slow: 9, sticky: 13, hot: 6, two: 0, shower: 0 }
/** The biggest piece that comes away by itself. */
export const PIECE = 3
/** So many blocks left, and the comet leans at once. */
export const FEW = 7

export type Block = { readonly i: number; readonly kind: Kind; x: number; readonly y: number; readonly w: number; readonly h: number; hits: number; alive: boolean; /** Sliding. */ vx: number }
export type Comet = { x: number; y: number; vx: number; vy: number; how: "ride" | "fly" | "fetch" | "lift"; /** On the cloud: how far from its middle, -1 to 1. */ at: number; /** In this state, seconds. */ t: number; /** Since it met anything but a wall. */ idle: number; from: number }
/** A piece cut off from the rest: it comes away, and falls to the cloud. */
export type Loose = { readonly block: Block; readonly x: number; y: number; vy: number }
export type Drop = { readonly what: Sprinkle; x: number; y: number }
export type Told =
  | { readonly t: "break"; readonly block: Block; readonly chain: number }
  | { readonly t: "crack"; readonly block: Block }
  | { readonly t: "slide"; readonly block: Block }
  | { readonly t: "loose"; readonly block: Block; readonly of: number }
  | { readonly t: "bite"; readonly block: Block; readonly x: number }
  | { readonly t: "cloud"; readonly x: number; readonly at: number }
  | { readonly t: "wall"; readonly x: number; readonly y: number }
  | { readonly t: "throw"; readonly x: number }
  | { readonly t: "puff"; readonly what: Sprinkle; readonly x: number; readonly y: number }
  | { readonly t: "caught"; readonly what: Sprinkle; readonly x: number }
  | { readonly t: "missed"; readonly what: Sprinkle; readonly x: number }
  | { readonly t: "fell"; readonly x: number; readonly lost: number }
  | { readonly t: "back" }
  | { readonly t: "lift"; readonly x: number; readonly y: number }
  | { readonly t: "clear" }
  | { readonly t: "cold" }

export type RoundSpec = {
  readonly rows: readonly string[]
  readonly sky: Sky
  readonly seed: number
  /** 0 to 4: slower, wider, for a child who has had a hard time. */
  readonly ease: number
  /** Put down and picked up: what is left of each block, one digit each, and what it had cost. */
  readonly left?: { readonly hits: string; readonly drops: number; readonly crumbs: number } | null
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export class Round {
  readonly blocks: Block[] = []
  comets: Comet[] = []
  drops: Drop[] = []
  loose: Loose[] = []
  bites = 0
  /** Comets that fell, over every visit to this wall; and since it was last picked up. */
  fell = 0
  fellNow = 0
  crumbs = 0
  chain = 0
  bestChain = 0
  time = 0
  /** Blocks of the wall still there; the oven is not one. */
  left = 0
  over: "clear" | "cold" | null = null
  cloud = W / 2
  want = W / 2
  readonly for: Record<Sprinkle, number> = { wide: 0, slow: 0, sticky: 0, hot: 0, two: 0, shower: 0 }
  /** The bird of the lift: where it is, or `null`. */
  bird: { x: number; way: 1 | -1 } | null = null
  readonly sky: Sky
  readonly told: Told[] = []
  private readonly rng: Rng
  private readonly bag: Bag<Sprinkle>
  private readonly later: { t: number; readonly run: () => void }[] = []
  private readonly ease: number
  private touches = 0
  private since = 0
  private birdIn: number

  constructor(spec: RoundSpec) {
    this.sky = spec.sky
    this.ease = spec.ease
    this.birdIn = spec.sky.flock ? 1 : 7
    this.rng = stream(spec.seed, "sky")
    this.bag = new Bag(spec.sky.sprinkles, stream(spec.seed, "sprinkles"))
    const add = (kind: Kind, x: number, y: number, w: number, h: number) => this.blocks.push({ i: this.blocks.length, kind, x, y, w, h, hits: HITS[kind], alive: true, vx: 0 })
    spec.rows.forEach((row, r) => {
      ;[...row].forEach((k, c) => {
        if (k !== ".") add(k as Kind, c * CELL_W, TOP + r * CELL_H, CELL_W, CELL_H)
      })
    })
    if (spec.sky.oven) {
      add("O", 20, TOP + 8 * CELL_H + 4, 15, 8)
      ;(this.blocks.at(-1) as Block).vx = 11
    }
    const { left } = spec
    if (left && left.hits.length === this.blocks.length) {
      for (const b of this.blocks) {
        b.hits = clamp(Number(left.hits[b.i]) || 0, 0, HITS[b.kind])
        b.alive = b.hits > 0
      }
      this.fell = left.drops
      this.crumbs = left.crumbs
    }
    this.left = this.blocks.filter((b) => b.alive && b.kind !== "O").length
    // A wall that was kept with nothing left would never end.
    if (this.left === 0) this.over = "clear"
    const at = 0.22 * (this.rng.chance(0.5) ? 1 : -1)
    this.ride(at)
    if (spec.sky.pair) this.ride(-at * 1.8)
  }

  get half(): number {
    return this.sky.half * (1 + this.ease * 0.09) * (this.for.wide > 0 ? 1.55 : 1)
  }
  get speed(): number {
    return this.sky.speed * (1 - this.ease * 0.07) * (1 + Math.min(0.3, this.touches * 0.012)) * (this.for.slow > 0 ? 0.62 : 1)
  }
  /** The top speed there is, for the test that nothing is passed through. */
  static top(sky: Sky): number {
    return sky.speed * 1.3
  }
  /** What to keep to pick it up again. */
  get hits(): string {
    return this.blocks.map((b) => (b.alive ? b.hits : 0)).join("")
  }
  /** Buns for the wall: three with nothing dropped. */
  get buns(): 1 | 2 | 3 {
    return this.fell === 0 ? 3 : this.fell <= 2 ? 2 : 1
  }
  /** How many more times a bird will bring it back; `null`: as often as it falls. */
  get fetches(): number | null {
    return this.sky.spare === null ? null : Math.max(0, this.sky.spare + this.ease - this.fellNow)
  }
  get riding(): boolean {
    return this.comets.some((c) => c.how === "ride")
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  /** Where the cloud should be. */
  steer(x: number): void {
    this.want = x
  }
  /** So far from where it is, in the next step: for keys. */
  nudge(by: number): void {
    this.want = this.cloud + by / EASE
  }
  /** Throw what rides on the cloud. */
  throw(): boolean {
    let any = false
    for (const c of this.comets) if (c.how === "ride" && !this.over) {
      this.send(c, c.at)
      this.told.push({ t: "throw", x: c.x })
      any = true
    }
    return any
  }

  private ride(at: number): void {
    this.comets.push({ x: this.cloud + at * this.half, y: CLOUD_Y - R, vx: 0, vy: 0, how: "ride", at, t: 0, idle: 0, from: PATIENCE })
  }
  /** Off the cloud: where it was met says which way. Never quite straight up, or it would come straight back for ever. */
  private send(c: Comet, at: number): void {
    const lean = at * WIDEST + (this.rng.next() - 0.5) * 0.05
    const least = 0.07
    const angle = Math.abs(lean) < least ? (lean < 0 || (lean === 0 && c.vx < 0) ? -least : least) : lean
    c.vx = Math.sin(angle) * this.speed
    c.vy = -Math.cos(angle) * this.speed
    c.how = "fly"
    c.t = c.idle = 0
  }

  // ─── A step ────────────────────────────────────────────────────────────────

  step(): void {
    if (this.over) return
    this.time += DT
    this.since += DT
    for (const k of ["wide", "slow", "sticky", "hot"] as const) this.for[k] = Math.max(0, this.for[k] - DT)
    // Quick enough to be under any finger, never a jump that skips a comet.
    const { half } = this
    const to = clamp(this.want, Math.min(half, W / 2), Math.max(W - half, W / 2))
    this.cloud += clamp((to - this.cloud) * EASE, -420 * DT, 420 * DT)
    for (const w of [...this.later]) {
      w.t -= DT
      if (w.t > 0) continue
      this.later.splice(this.later.indexOf(w), 1)
      w.run()
    }
    this.moveBlocks()
    this.moveBird()
    for (const c of [...this.comets]) this.moveComet(c)
    for (const d of [...this.drops]) this.moveDrop(d)
    for (const l of [...this.loose]) this.moveLoose(l)
    if (this.left === 0 && !this.over) {
      this.over = "clear"
      this.told.push({ t: "clear" })
    }
  }

  private moveBlocks(): void {
    for (const b of this.blocks) {
      if (!b.alive || b.vx === 0) continue
      b.x += b.vx * DT
      const out = b.x <= 0 || b.x + b.w >= W
      if (b.kind === "O") {
        if (out) {
          b.x = clamp(b.x, 0, W - b.w)
          b.vx = -b.vx
        }
        continue
      }
      const met = this.blocks.find((o) => o !== b && o.alive && o.kind !== "O" && o.y === b.y && o.x < b.x + b.w - 0.01 && o.x + o.w > b.x + 0.01)
      if (!met && !out) continue
      this.gone(b)
      if (met) this.knock(met, b.vx)
    }
  }

  private moveBird(): void {
    if (!this.sky.lift) return
    if (!this.bird) {
      this.birdIn -= DT
      if (this.birdIn > 0) return
      const way = this.rng.chance(0.5) ? 1 : -1
      this.bird = { x: way > 0 ? -8 : W + 8, way }
      return
    }
    this.bird.x += this.bird.way * 17 * DT
    if (this.bird.x < -9 || this.bird.x > W + 9) {
      this.bird = null
      this.birdIn = this.sky.flock ? 1.5 : 9
    }
  }

  private moveComet(c: Comet): void {
    c.t += DT
    if (c.how === "ride") {
      c.x = this.cloud + c.at * this.half
      c.y = CLOUD_Y - R
      if (c.t >= c.from) {
        this.send(c, c.at)
        this.told.push({ t: "throw", x: c.x })
      }
      return
    }
    if (c.how === "fetch") {
      if (c.t < FETCH) return
      this.comets = this.comets.filter((o) => o !== c)
      this.ride(0.2 * (this.rng.chance(0.5) ? 1 : -1))
      ;(this.comets.at(-1) as Comet).from = 1.6
      this.told.push({ t: "back" })
      return
    }
    if (c.how === "lift") {
      // Carried in front of the wall, to the room above it.
      const k = Math.min(1, c.t / LIFT)
      c.y = c.from + (TOP / 2 - c.from) * k * k * (3 - 2 * k)
      if (k < 1) return
      const a = 0.45 * (this.rng.chance(0.5) ? 1 : -1)
      c.how = "fly"
      c.t = c.idle = 0
      c.vx = Math.cos(a) * this.speed * Math.sign(a)
      c.vy = Math.abs(Math.sin(a)) * this.speed
      return
    }
    this.guide(c)
    const before = c.y
    c.x += c.vx * DT
    c.y += c.vy * DT
    if (c.x < R || c.x > W - R) {
      c.x = clamp(c.x, R, W - R)
      c.vx = c.x === R ? Math.abs(c.vx) : -Math.abs(c.vx)
      this.told.push({ t: "wall", x: c.x, y: c.y })
    }
    if (c.y < R) {
      c.y = R
      c.vy = Math.abs(c.vy)
      this.told.push({ t: "wall", x: c.x, y: c.y })
    }
    this.meet(c)
    if (this.bird && c.vy < 0 && Math.abs(c.x - this.bird.x) < 6 && Math.abs(c.y - BIRD_Y) < 5) {
      c.how = "lift"
      c.t = 0
      c.from = c.y
      this.told.push({ t: "lift", x: c.x, y: c.y })
      this.bird = null
      this.birdIn = this.sky.flock ? 2.5 : 12
      return
    }
    // The cloud: as it comes down to it, or a little late, when a quick hand still gets there.
    const line = CLOUD_Y - R
    if (c.vy > 0 && c.y >= line && before < line + 3.2) {
      const off = c.x - this.cloud
      const { half } = this
      if (Math.abs(off) <= half + R) {
        c.y = line
        const at = clamp(off / half, -1, 1)
        this.touches += 1
        this.chain = 0
        this.told.push({ t: "cloud", x: c.x, at })
        if (this.for.sticky > 0) {
          c.how = "ride"
          c.at = at * 0.92
          c.t = 0
          c.from = STICK
        } else this.send(c, at)
        return
      }
    }
    if (c.y > H + R) this.lose(c)
  }

  /** The nudges. */
  private guide(c: Comet): void {
    c.idle += DT
    const { speed } = this
    let angle = Math.atan2(c.vy, c.vx)
    const slope = c.vy / Math.max(1e-6, Math.hypot(c.vx, c.vy))
    if (Math.abs(slope) < FLAT) {
      // Toward up or down, whichever it was going; by the shorter way.
      const down = slope >= 0 ? 1 : -1
      angle += 2.6 * DT * down * (c.vx >= 0 ? 1 : -1)
    }
    const few = this.left <= FEW || this.time > 50
    const wait = few ? 0.9 : 2.6
    if (this.since > wait && ((c.vy < 0 && c.y < CLOUD_Y - 8) || c.idle > 4)) {
      const to = this.nearest(c)
      if (to) {
        const want = Math.atan2(to.y + to.h / 2 - c.y, to.x + to.w / 2 - c.x)
        const turn = Math.atan2(Math.sin(want - angle), Math.cos(want - angle))
        const most = Math.min(9, 1 + (this.since - wait) * 0.6) * DT
        angle += clamp(turn, -most, most)
      }
    }
    c.vx = Math.cos(angle) * speed
    c.vy = Math.sin(angle) * speed
  }
  private nearest(c: Comet): Block | null {
    let best: Block | null = null
    let far = Number.POSITIVE_INFINITY
    for (const b of this.blocks) {
      if (!b.alive || b.kind === "O") continue
      const d = Math.hypot(b.x + b.w / 2 - c.x, b.y + b.h / 2 - c.y)
      if (d < far) {
        far = d
        best = b
      }
    }
    return best
  }

  /** The comet against the blocks: it is put outside each it touches, turned back, and what it touched is knocked. */
  private meet(c: Comet): void {
    for (let pass = 0; pass < 3; pass++) {
      let best: Block | null = null
      let deep = 0
      for (const b of this.blocks) {
        if (!b.alive || c.y + R < b.y || c.y - R > b.y + b.h || c.x + R < b.x || c.x - R > b.x + b.w) continue
        const d = R - Math.hypot(c.x - clamp(c.x, b.x, b.x + b.w), c.y - clamp(c.y, b.y, b.y + b.h))
        if (d > deep) {
          deep = d
          best = b
        }
      }
      if (!best) return
      const b = best
      c.idle = 0
      if (this.for.hot > 0 && b.kind !== "O") {
        // A hot comet melts straight through, and that is all it does.
        b.hits = 1
        this.knock(b, c.vx, true)
        continue
      }
      let nx = c.x - clamp(c.x, b.x, b.x + b.w)
      let ny = c.y - clamp(c.y, b.y, b.y + b.h)
      // On a corner that another block carries on from, it is a flat wall.
      if (nx !== 0 && ny !== 0) {
        if (this.filled(b, Math.sign(nx), 0)) nx = 0
        else if (this.filled(b, 0, Math.sign(ny))) ny = 0
      }
      if (nx === 0 && ny === 0) {
        // Inside: a moving block came over it. Out by the nearest side.
        const out = [c.x - b.x, b.x + b.w - c.x, c.y - b.y, b.y + b.h - c.y]
        const k = out.indexOf(Math.min(...out))
        nx = k === 0 ? -1 : k === 1 ? 1 : 0
        ny = k === 2 ? -1 : k === 3 ? 1 : 0
      }
      const n = Math.hypot(nx, ny)
      nx /= n
      ny /= n
      if (ny === 0) c.x = nx > 0 ? b.x + b.w + R + 1e-6 : b.x - R - 1e-6
      else if (nx === 0) c.y = ny > 0 ? b.y + b.h + R + 1e-6 : b.y - R - 1e-6
      else {
        c.x += nx * (deep + 1e-6)
        c.y += ny * (deep + 1e-6)
      }
      c.x = clamp(c.x, R, W - R)
      c.y = Math.max(R, c.y)
      const into = c.vx * nx + c.vy * ny
      if (into < 0) {
        c.vx -= 2 * into * nx
        c.vy -= 2 * into * ny
        this.knock(b, Math.abs(c.vx) > 1 ? c.vx : c.x < b.x + b.w / 2 ? 1 : -1)
      }
    }
  }
  private filled(b: Block, dx: number, dy: number): boolean {
    const x = b.x + b.w / 2 + dx * b.w
    const y = b.y + b.h / 2 + dy * b.h
    return this.blocks.some((o) => o !== b && o.alive && x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h)
  }

  private knock(b: Block, way: number, melt = false): void {
    if (!b.alive) return
    this.since = 0
    if (b.kind === "O") {
      b.hits -= 1
      this.puff(b)
      if (b.hits > 0) this.told.push({ t: "crack", block: b })
      else {
        b.alive = false
        this.told.push({ t: "break", block: b, chain: this.chain })
      }
      return
    }
    if (b.kind === "i" && b.vx === 0 && !melt) {
      b.vx = way >= 0 ? 62 : -62
      this.told.push({ t: "slide", block: b })
      return
    }
    b.hits -= 1
    if (b.hits > 0) this.told.push({ t: "crack", block: b })
    else this.gone(b)
  }
  private gone(b: Block): void {
    if (!b.alive) return
    b.alive = false
    b.hits = 0
    this.left -= 1
    this.since = 0
    this.chain += 1
    this.bestChain = Math.max(this.bestChain, this.chain)
    this.crumbs += Math.min(5, this.chain)
    this.told.push({ t: "break", block: b, chain: this.chain })
    if (b.kind === "j") this.puff(b)
    this.later.push({ t: 0.2, run: () => this.cut(b) })
    if (b.kind === "p") {
      const near = this.blocks.filter((o) => o.alive && o.kind !== "O" && Math.abs(o.x - b.x) / CELL_W + Math.abs(o.y - b.y) / CELL_H < 1.2)
      this.later.push({ t: 0.13, run: () => {
        for (const o of near) this.knock(o, o.x - b.x)
      } })
    }
  }
  /** What stood beside `b`: a piece of up to three, with nothing beside it now, comes away. */
  private cut(b: Block): void {
    for (const start of this.beside(b)) {
      const piece = [start]
      for (const o of piece) for (const n of this.beside(o)) if (!piece.includes(n) && piece.length <= PIECE) piece.push(n)
      if (piece.length > PIECE) continue
      for (const [i, o] of piece.entries()) {
        if (!o.alive) continue
        o.alive = false
        o.hits = 0
        this.left -= 1
        this.since = 0
        this.crumbs += 1
        this.loose.push({ block: o, x: o.x + o.w / 2, y: o.y + o.h / 2, vy: -14 })
        this.told.push({ t: "loose", block: o, of: i })
        if (o.kind === "j") this.puff(o)
      }
    }
  }
  private beside(b: Block): Block[] {
    return this.blocks.filter((o) => o.alive && o.kind !== "O" && o.vx === 0 && Math.abs(o.x - b.x) / CELL_W + Math.abs(o.y - b.y) / CELL_H < 1.2 && o !== b)
  }
  private moveLoose(l: Loose): void {
    l.vy = Math.min(48, l.vy + 90 * DT)
    l.y += l.vy * DT
    if (l.y >= CLOUD_Y - 3 && l.y <= CLOUD_Y + 5 && Math.abs(l.x - this.cloud) <= this.half + 4) {
      this.bites += 1
      this.crumbs += 2
      this.told.push({ t: "bite", block: l.block, x: l.x })
    } else if (l.y < H + 5) return
    this.loose = this.loose.filter((o) => o !== l)
  }
  private puff(b: Block): void {
    const what = this.bag.draw()
    const x = b.x + b.w / 2
    const y = b.y + b.h / 2
    this.drops.push({ what, x, y })
    this.told.push({ t: "puff", what, x, y })
    if (this.sky.feast) this.drops.push({ what: this.bag.draw(), x: x < W / 2 ? x + 9 : x - 9, y: y - 4 })
  }
  private moveDrop(d: Drop): void {
    d.y += 27 * DT
    if (d.y >= CLOUD_Y - 2 && d.y <= CLOUD_Y + 5 && Math.abs(d.x - this.cloud) <= this.half + 4) {
      this.drops = this.drops.filter((o) => o !== d)
      this.told.push({ t: "caught", what: d.what, x: d.x })
      this.taste(d.what)
    } else if (d.y > H + 4) {
      this.drops = this.drops.filter((o) => o !== d)
      this.told.push({ t: "missed", what: d.what, x: d.x })
    }
  }
  /** What a caught sprinkle does. */
  taste(what: Sprinkle): void {
    if (what === "two") {
      const c = this.comets.find((o) => o.how === "fly") ?? this.comets.find((o) => o.how === "ride")
      if (!c || this.comets.length > 2) return
      if (c.how === "ride") {
        this.ride(-c.at || 0.3)
        return
      }
      this.comets.push({ ...c, vx: -c.vx, idle: 0 })
    } else if (what === "shower") {
      const list = this.rng.shuffle(this.blocks.filter((b) => b.alive && b.kind !== "O")).slice(0, 4)
      list.forEach((b, i) => {
        this.later.push({ t: 0.15 + i * 0.12, run: () => this.knock(b, this.rng.chance(0.5) ? 1 : -1) })
      })
    } else this.for[what] = LASTS[what]
  }

  private lose(c: Comet): void {
    if (this.comets.length > 1) {
      this.comets = this.comets.filter((o) => o !== c)
      return
    }
    // A few crumbs go down with it, and only of this wall's.
    const lost = Math.min(3, this.crumbs)
    this.crumbs -= lost
    this.fell += 1
    this.fellNow += 1
    this.chain = 0
    this.touches = Math.floor(this.touches / 2)
    this.told.push({ t: "fell", x: c.x, lost })
    if (this.sky.spare !== null && this.fellNow > this.sky.spare + this.ease) {
      this.over = "cold"
      this.told.push({ t: "cold" })
      return
    }
    c.how = "fetch"
    c.t = 0
    c.x = clamp(c.x, R, W - R)
    c.y = H + R
  }
}
export const BIRD_Y = 86
