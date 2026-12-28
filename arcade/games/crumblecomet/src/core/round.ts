// One wall and one comet: the rules, in equal steps, with no screen, no sound
// and no clock of their own. A seed and the same hand make the same round.
//
// The sky is 100 wide and 120 tall. A comet moves less than half of its own
// width in a step at its quickest, so it cannot pass through a block or the
// cloud. What keeps a rally from stalling is here too, and gentle: a comet
// that goes nearly flat is turned a little, and one that has met nothing for
// four seconds leans toward the nearest block. Until then it goes where the hat
// sent it; only a child who has had a hard time gets the lean sooner.

import { Bag, type Rng, stream } from "../../../../parts/rng/index.ts"
import { basketFor, HITS, type Kind, PIECE, type Sky, type Sprinkle } from "./bakes.ts"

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
export const WIDEST = (46 * Math.PI) / 180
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
/** With nothing knocked for so long, a bird takes the comet over the wall. */
export const ENOUGH = 4.8
/** And if that did not help, a bird pecks the nearest block away. */
export const PECK = 5.8
/** Where there is tin in the way, the seconds a comet is given, once a bird has lifted it, to find a block for itself. */
export const CARRIED = 2.2
/** Falls with nobody's hand on the hat; after them the comet waits to be thrown. */
export const ALONE = 2
/** Or so many seconds with no hand at all, however lucky the hat. */
export const UNTENDED = 14
const part = (b: Block) => b.kind !== "O" && b.kind !== "T"
/** Nothing knocked for so long, and a rising comet leans to the nearest block. */
export const STALL = 4
/** For a child who has had a hard time: sooner, and at once with few blocks left. */
export const FEW = 7
/** Fetches that still leave the wall its bun for the comet: in the first three skies, and after them. */
export const FETCHED = [2, 1] as const
/** Seconds between two wishes, and so few blocks left that she makes no more. */
const WISH_REST = 1.6
const WISH_LEAST = 4
/** The most a tin turns a comet toward the dough. */
const TIN_TURN = 0.5
/** A comet on the hat rolls slowly from edge to edge, and is thrown the way it points. */
const ROLL = { most: 0.62, pace: 2.1 } as const

export type Block = { readonly i: number; readonly kind: Kind; x: number; readonly y: number; readonly w: number; readonly h: number; hits: number; alive: boolean; /** Sliding. */ vx: number }
export type Comet = { x: number; y: number; vx: number; vy: number; how: "ride" | "fly" | "fetch" | "lift" | "away"; /** Where it is in its roll. */ roll: number; /** Straight off the hat, and has knocked nothing yet: it shines, and only so does it bring her what she wished for. */ shines: boolean; /** On the cloud: how far from its middle, -1 to 1. */ at: number; /** In this state, seconds. */ t: number; /** Since it met anything but a wall. */ idle: number; from: number }
/** A piece cut off from the rest: it comes away, and falls to the cloud. */
export type Loose = { /** One she wished for. */ readonly gold: boolean; readonly block: Block; readonly x: number; y: number; vy: number }
/** A caught piece, thrown back up by the baker: it knocks the first block it meets. */
export type Tossed = { readonly kind: Kind; readonly i: number; x: number; y: number; vx: number; vy: number; /** Seconds until it goes. */ wait: number }
export type Drop = { readonly what: Sprinkle; x: number; y: number }
export type Told =
  | { readonly t: "break"; readonly block: Block; readonly chain: number }
  | { readonly t: "crack"; readonly block: Block }
  | { readonly t: "slide"; readonly block: Block }
  | { readonly t: "ting"; readonly block: Block; /** Its dough came off just now. */ readonly first: boolean }
  | { readonly t: "loose"; readonly block: Block; readonly of: number }
  | { readonly t: "bite"; readonly block: Block; readonly x: number; readonly gold: boolean }
  | { readonly t: "wish"; readonly x: number; readonly y: number }
  | { /** A comet with no shine had it, and her wish goes on to the next. */ readonly t: "spoiled"; readonly x: number; readonly y: number }
  | { readonly t: "met"; readonly x: number; readonly y: number }
  | { readonly t: "full"; readonly x: number }
  | { readonly t: "toss"; readonly x: number; readonly of: number }
  | { readonly t: "cloud"; readonly x: number; readonly at: number }
  | { readonly t: "wall"; readonly x: number; readonly y: number }
  | { readonly t: "throw"; readonly x: number }
  | { readonly t: "puff"; readonly what: Sprinkle; readonly x: number; readonly y: number }
  | { readonly t: "caught"; readonly what: Sprinkle; readonly x: number }
  | { readonly t: "missed"; readonly what: Sprinkle; readonly x: number }
  | { readonly t: "fell"; readonly x: number; /** Another is still up. */ readonly twin: boolean }
  | { readonly t: "back" }
  | { readonly t: "lift"; readonly x: number; readonly y: number }
  | { readonly t: "won" }
  | { readonly t: "peck"; readonly x: number; readonly y: number }
  | { readonly t: "clear" }
  | { readonly t: "cold" }

export type RoundSpec = {
  readonly rows: readonly string[]
  readonly sky: Sky
  readonly seed: number
  /** 0 to 4: slower, wider, for a child who has had a hard time. */
  readonly ease: number
  /** The first wall there ever was: her first wish is low, in the middle, and stays until it has been met and caught. */
  readonly first?: boolean
  /** Put down and picked up: what is left of each block, one digit each, what it had cost, what was caught, and what was working. */
  readonly left?: Kept | null
}

export type Kept = { readonly hits: string; readonly drops: number; readonly crumbs: number; readonly bites?: number; readonly gold?: number; readonly twins?: number; readonly missed?: number; /** Tenths of a second left of each lasting sprinkle, in the order of `LASTING`. */ readonly working?: readonly number[] }
export const LASTING = ["wide", "slow", "sticky", "hot"] as const
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export class Round {
  readonly blocks: Block[] = []
  comets: Comet[] = []
  drops: Drop[] = []
  loose: Loose[] = []
  tossed: Tossed[] = []
  /** Pieces the hat has caught; those she had wished for; and how many of these fill the basket. */
  bites = 0
  gold = 0
  readonly basket: number
  /** Pieces and sprinkles that went past the hat. */
  missed = 0
  /** Comets that fell, over every visit to this wall; and since it was last picked up. */
  fell = 0
  fellNow = 0
  crumbs = 0
  chain = 0
  bestChain = 0
  time = 0
  /** Nothing is left standing. The last pieces may be on their way down. */
  won = false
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
  private readonly first: boolean
  private readonly tinned: boolean
  private touches = 0
  private way: 1 | -1 = 1
  private since = 0
  private sinceLift = 9
  private shift = 0
  private twoWaits = false
  /** The biscuit the baker would like, with what stands on each side of it; empty between two wishes. */
  wish: readonly Block[] = []
  /** Wishes met. */
  met = 0
  private wishIn = 1.5
  /** Falls since a hand last moved the hat. */
  private alone = 0
  /** Seconds since a hand last did anything. */
  private untended = 0
  /** Somebody has had a hand in it. */
  tended = false
  /** Comets that fell while another was up. */
  twins = 0
  private birdIn: number

  constructor(spec: RoundSpec) {
    this.sky = spec.sky
    this.ease = spec.ease
    this.first = spec.first ?? false
    this.tinned = spec.rows.some((r) => r.includes("T"))
    this.basket = basketFor(spec.rows, spec.sky.ask)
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
      add("O", 20, TOP + 8 * CELL_H + 5, 15, 8)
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
      this.bites = left.bites ?? 0
      this.gold = left.gold ?? 0
      this.twins = left.twins ?? 0
      this.missed = left.missed ?? 0
      LASTING.forEach((k, i) => {
        this.for[k] = clamp((left.working?.[i] ?? 0) / 10, 0, LASTS[k])
      })
    }
    this.left = this.blocks.filter((b) => b.alive && part(b)).length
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
  /** All there is to keep. */
  get kept(): Kept {
    return { hits: this.hits, drops: this.fell, crumbs: this.crumbs, bites: this.bites, gold: this.gold, twins: this.twins, missed: this.missed, working: LASTING.map((k) => Math.round(this.for[k] * 10)) }
  }
  get full(): boolean {
    return this.gold >= this.basket
  }
  /** Somebody looked after the comet, and few enough fetches were needed. */
  get safe(): boolean {
    return this.tended && this.fell <= FETCHED[this.sky.spare === null ? 0 : 1]
  }
  /** Buns for the wall: one for crumbling it, one for the comet looked after, one for a full basket. */
  get buns(): 1 | 2 | 3 {
    return (1 + (this.safe ? 1 : 0) + (this.full ? 1 : 0)) as 1 | 2 | 3
  }
  /** How many more times a bird will bring it back; `null`: as often as it falls. */
  get fetches(): number | null {
    return this.sky.spare === null ? null : Math.max(0, this.sky.spare + Math.floor(this.ease / 2) - this.fellNow)
  }
  /** Nobody is there: the comet stays on the hat until a hand comes. */
  get waiting(): boolean {
    return this.alone >= ALONE || this.untended > UNTENDED
  }
  get riding(): boolean {
    return this.comets.some((c) => c.how === "ride")
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  private touched(): void {
    this.alone = this.untended = 0
    this.tended = true
  }
  /** Where the cloud should be. */
  steer(x: number): void {
    if (Math.abs(x - this.want) > 0.5) this.touched()
    this.want = x
  }
  /** Nobody has a hand on it yet: it glides a little, to show that it can. */
  glide(x: number): void {
    this.want = x
  }
  /** So far from where it is, in the next step: for keys. */
  nudge(by: number): void {
    if (by !== 0) this.touched()
    this.want = this.cloud + by / EASE
  }
  /** Throw what rides on the cloud. */
  throw(): boolean {
    this.touched()
    let any = false
    for (const c of this.comets) if (c.how === "ride" && !this.over) {
      this.send(c, c.at)
      this.told.push({ t: "throw", x: c.x })
      any = true
    }
    return any
  }

  private ride(at: number): void {
    this.comets.push({ x: this.cloud + at * this.half, y: CLOUD_Y - R, vx: 0, vy: 0, how: "ride", shines: false, roll: Math.asin(clamp(at / ROLL.most, -1, 1)), at, t: 0, idle: 0, from: PATIENCE })
  }
  /** Off the cloud: where it was met says which way. Never quite straight up, or it would come straight back for ever. */
  private send(c: Comet, at: number): void {
    const lean = at * WIDEST + (this.rng.next() - 0.5) * 0.05
    const least = 0.07
    const angle = Math.abs(lean) < least ? (lean < 0 || (lean === 0 && c.vx < 0) ? -least : least) : lean
    c.vx = Math.sin(angle) * this.speed
    c.vy = -Math.cos(angle) * this.speed
    c.how = "fly"
    // Gold is for a child who is there: a comet that nobody has had a hand in is a plain one.
    c.shines = this.tended
    c.t = c.idle = 0
  }

  // ─── A step ────────────────────────────────────────────────────────────────

  step(): void {
    if (this.over) return
    this.time += DT
    if (this.comets.some((c) => c.how !== "ride")) this.since += DT
    this.sinceLift += DT
    this.untended += DT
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
    // The birds help a child who is there.
    if (this.since > PECK && (!this.tinned || this.sinceLift > CARRIED) && this.left > 0 && !this.waiting) this.peck()
    this.wishing()
    this.moveBlocks()
    this.moveBird()
    for (const c of [...this.comets]) this.moveComet(c)
    for (const d of [...this.drops]) this.moveDrop(d)
    for (const l of [...this.loose]) this.moveLoose(l)
    for (const o of [...this.tossed]) this.moveTossed(o)
    if (this.left > 0 || this.over) return
    if (!this.won) {
      this.won = true
      this.told.push({ t: "won" })
      // The comet's work is done: it flies off over the top, and only the last pieces are left to catch.
      for (const c of this.comets) if (c.how !== "fetch") {
        c.how = "away"
        c.t = 0
      }
      this.tossed = []
    }
    // What came loose last still falls, and can be caught; then it is over.
    if (this.loose.length > 0) return
    this.over = "clear"
    this.told.push({ t: "clear" })
  }

  /** The whole wall, to and fro. It stops short of the sides, with room for a comet. */
  private drift(by: number): void {
    const up = this.blocks.filter((b) => b.alive && b.kind !== "O" && b.vx === 0)
    if (up.length === 0) return
    const lo = Math.min(...up.map((b) => b.x))
    const hi = Math.max(...up.map((b) => b.x + b.w))
    if (hi > W - 3 * R) this.way = -1
    else if (lo < 3 * R) this.way = 1
    this.shift += this.way * by
    for (const b of this.blocks) if (b.kind !== "O") b.x += this.way * by
  }
  private moveBlocks(): void {
    if (this.sky.drift) this.drift(this.sky.drift * DT)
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
      const met = this.blocks.find((o) => o !== b && o.alive && o.kind !== "O" && Math.abs(o.y - b.y) < 0.01 && o.x < b.x + b.w - 0.01 && o.x + o.w > b.x + 0.01)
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
    if (this.twoWaits && (c.how === "fly" || c.how === "ride")) {
      this.twoWaits = false
      this.taste("two")
    }
    if (c.how === "away") {
      c.vx *= 1 - 1.5 * DT
      c.vy = Math.max(-150, c.vy - 260 * DT)
      if (c.y > -20) {
        c.x = clamp(c.x + c.vx * DT, R, W - R)
        c.y = Math.min(CLOUD_Y - R, c.y + c.vy * DT)
      }
      return
    }
    if (c.how === "ride") {
      c.roll += ROLL.pace * DT
      c.at = Math.sin(c.roll) * ROLL.most
      c.x = this.cloud + c.at * this.half
      c.y = CLOUD_Y - R
      if (c.t >= c.from && !this.waiting) {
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
      // Let go toward a block, where there is one in the open.
      const to = this.nearest(c)
      if (to) {
        const [dx, dy] = [to.x + to.w / 2 - c.x, Math.max(4, to.y + to.h / 2 - c.y)]
        const far = Math.hypot(dx, dy)
        c.vx = (dx / far) * this.speed
        c.vy = (dy / far) * this.speed
      }
      return
    }
    this.guide(c)
    if (c.how !== "fly") return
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
      this.lift(c)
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
        if (this.for.sticky > 0 || this.waiting) {
          c.how = "ride"
          c.at = clamp(at, -ROLL.most, ROLL.most)
          c.roll = Math.asin(c.at / ROLL.most)
          c.t = 0
          c.from = STICK
        } else this.send(c, at)
        return
      }
    }
    if (c.y > H + R) this.lose(c)
  }

  private peck(): void {
    const c = this.comets.find((o) => o.how === "fly") ?? this.comets[0]
    const b = c && this.nearest(c, true)
    if (!b) return
    this.told.push({ t: "peck", x: b.x + b.w / 2, y: b.y + b.h / 2 })
    this.gone(b)
  }
  /** A bird has it, and takes it over the top. */
  private lift(c: Comet): void {
    c.how = "lift"
    c.t = 0
    c.from = c.y
    this.sinceLift = 0
    this.told.push({ t: "lift", x: c.x, y: c.y })
  }
  /** The nudges. */
  private guide(c: Comet): void {
    c.idle += DT
    if (this.since > ENOUGH && this.sinceLift > 3.4 && this.left > 0 && !this.waiting) {
      this.lift(c)
      return
    }
    const { speed } = this
    let angle = Math.atan2(c.vy, c.vx)
    const slope = c.vy / Math.max(1e-6, Math.hypot(c.vx, c.vy))
    if (Math.abs(slope) < FLAT) {
      // Toward up or down, whichever it was going; by the shorter way.
      const down = slope >= 0 ? 1 : -1
      angle += 2.6 * DT * down * (c.vx >= 0 ? 1 : -1)
    }
    // The first gold a child is ever brought: the comet that shines goes to it by itself.
    const shown = this.first && this.there && this.gold === 0 && c.shines && this.wish.length > 0
    const wait = shown ? -1 : this.lean
    if ((shown || this.since > wait) && (c.vy < 0 ? c.y < CLOUD_Y - 8 : c.y < this.foot)) {
      const to = this.leansTo(c)
      if (to) {
        const want = Math.atan2(to.y + to.h / 2 - c.y, to.x + to.w / 2 - c.x)
        const turn = Math.atan2(Math.sin(want - angle), Math.cos(want - angle))
        const most = Math.min(12, 1 + (this.since - wait) * 0.6 + Math.max(0, this.since - 4) * 1.5) * DT
        angle += clamp(turn, -most, most)
      }
    }
    c.vx = Math.cos(angle) * speed
    c.vy = Math.sin(angle) * speed
  }
  /** Help toward the gold is for a child who is there. */
  private get there(): boolean {
    return this.untended < 4
  }
  /** What a comet leans to. One that shines, for a child who is being helped, goes to what she wishes for: help brings the gold nearer. */
  private leansTo(c: Comet): Block | null {
    const wish = this.wish.filter((b) => b.alive)
    if (c.shines && c.vy < 0 && wish.length > 0 && this.there && this.first) return wish[wish.length >> 1] ?? null
    return this.nearest(c)
  }
  /** Seconds with nothing knocked before a comet leans. */
  get lean(): number {
    if (this.ease === 0) return STALL
    return this.left <= FEW || this.time > 40 ? 0.8 : 2.2
  }
  get leaning(): boolean {
    return this.since > this.lean
  }
  /** The foot of the wall: under it nothing turns a comet that is coming down. */
  private get foot(): number {
    return Math.max(0, ...this.blocks.filter((b) => b.alive && part(b)).map((b) => b.y))
  }
  /** With no tin in between. A lean toward what is behind a tin would press against it for ever. */
  private nearest(c: Comet, any = false): Block | null {
    const tins = this.blocks.filter((b) => b.kind === "T")
    const hidden = (b: Block) => [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].some((k) => {
      const [x, y] = [c.x + (b.x + b.w / 2 - c.x) * k, c.y + (b.y + b.h / 2 - c.y) * k]
      return tins.some((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h)
    })
    let best: Block | null = null
    let far = Number.POSITIVE_INFINITY
    for (const b of this.blocks) {
      if (!b.alive || !part(b)) continue
      const d = Math.hypot(b.x + b.w / 2 - c.x, b.y + b.h / 2 - c.y)
      if (d < far && (any || !hidden(b))) {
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
      const { shines } = c
      c.shines = false
      c.idle = 0
      if (this.for.hot > 0 && part(b)) {
        // A hot comet melts straight through, and that is all it does.
        b.hits = 1
        if (shines && this.wish.includes(b)) this.grant(b)
        else this.knock(b, c.vx, true)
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
        if (b.kind === "T") {
          // Tin is never quite flat: off it at a little of an angle, so that no two tins pass a comet between them for ever.
          // And it sends the comet round to the dough, for there is nothing else to be had.
          const to = this.nearest(c)
          const off = Math.atan2(c.vy, c.vx)
          const round = to ? Math.atan2(to.y + to.h / 2 - c.y, to.x + to.w / 2 - c.x) - off : 0
          const a = off + clamp(Math.atan2(Math.sin(round), Math.cos(round)), -TIN_TURN, TIN_TURN) + (this.rng.next() - 0.5) * 0.35
          const s = this.speed
          if (Math.cos(a) * nx + Math.sin(a) * ny > 0.1) {
            c.vx = Math.cos(a) * s
            c.vy = Math.sin(a) * s
          }
        }
        if (shines && this.wish.includes(b)) this.grant(b)
        else this.knock(b, Math.abs(c.vx) > 1 ? c.vx : c.x < b.x + b.w / 2 ? 1 : -1)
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
    if (b.kind === "T") {
      // The dough is off it: it shows for what it is.
      this.told.push({ t: "ting", block: b, first: b.hits > 1 })
      b.hits = 1
      return
    }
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
      // What it held up is judged from where it stood, not from where it ends.
      const [x, y, shift] = [b.x, b.y, this.shift]
      this.later.push({ t: 0.2, run: () => this.cut({ x: x + this.shift - shift, y }) })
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
    if (b.vx === 0) this.later.push({ t: 0.2, run: () => this.cut(b) })
    if (b.kind === "p") {
      const near = this.blocks.filter((o) => o.alive && part(o) && Math.abs(o.x - b.x) / CELL_W + Math.abs(o.y - b.y) / CELL_H < 1.2)
      this.later.push({ t: 0.13, run: () => {
        for (const o of near) this.knock(o, o.x - b.x)
      } })
    }
  }
  /** What stood beside `b`: a piece of up to three, with nothing beside it now, comes away. */
  private cut(b: { readonly x: number; readonly y: number }): void {
    for (const start of this.beside(b)) {
      const piece = [start]
      for (const o of piece) for (const n of this.beside(o)) if (!piece.includes(n) && piece.length <= PIECE) piece.push(n)
      if (piece.length > PIECE) continue
      for (const [i, o] of piece.entries()) this.release(o, i)
    }
  }
  private release(o: Block, of: number, gold = false): void {
    if (!o.alive) return
    o.alive = false
    o.hits = 0
    this.left -= 1
    this.since = 0
    this.crumbs += 1
    this.loose.push({ gold, block: o, x: o.x + o.w / 2, y: o.y + o.h / 2, vy: -14 })
    this.told.push({ t: "loose", block: o, of })
    if (o.kind === "j") this.puff(o)
  }
  private beside(b: { readonly x: number; readonly y: number }): Block[] {
    return this.blocks.filter((o) => o.alive && part(o) && o.vx === 0 && Math.abs(o.x - b.x) / CELL_W + Math.abs(o.y - b.y) / CELL_H < 1.2 && o !== b)
  }
  private moveLoose(l: Loose): void {
    l.vy = Math.min(48, l.vy + 90 * DT)
    l.y += l.vy * DT
    if (l.y >= CLOUD_Y - 3 && l.y <= CLOUD_Y + 5 && Math.abs(l.x - this.cloud) <= this.half + 1) {
      this.bites += 1
      if (l.gold) this.gold += 1
      this.crumbs += 2
      this.told.push({ t: "bite", block: l.block, x: l.x, gold: l.gold })
      if (l.gold && this.gold === this.basket) this.toss()
    } else if (l.y < H + 5) return
    else this.missed += 1
    this.loose = this.loose.filter((o) => o !== l)
  }
  /** The basket is full: she throws it all back up at the wall. */
  private toss(): void {
    this.told.push({ t: "full", x: this.cloud })
    if (this.won) return
    const n = this.basket
    for (let i = 0; i < n; i++) this.tossed.push({ kind: "b", i, x: this.cloud, y: CLOUD_Y, vx: 0, vy: 0, wait: 0.25 + i * 0.13 })
  }
  private moveTossed(o: Tossed): void {
    if (o.wait > 0) {
      o.wait -= DT
      if (o.wait > 0) return
      // From wherever she is now, in a fan.
      const a = ((o.i + 0.5) / this.basket - 0.5) * 1.3
      o.x = this.cloud
      o.vx = Math.sin(a) * 110
      o.vy = -Math.cos(a) * 110
      this.told.push({ t: "toss", x: o.x, of: o.i })
    }
    o.x += o.vx * DT
    o.y += o.vy * DT
    if (o.x < R || o.x > W - R) o.vx = o.x < R ? Math.abs(o.vx) : -Math.abs(o.vx)
    const met = this.blocks.find((b) => b.alive && b.kind !== "T" && o.x > b.x - 1 && o.x < b.x + b.w + 1 && o.y > b.y - 1 && o.y < b.y + b.h + 1)
    if (met) {
      // Her throw is not the comet's rally.
      const { chain, bestChain } = this
      this.knock(met, o.vx)
      Object.assign(this, { chain, bestChain })
    }
    if (met || o.y < 0) this.tossed = this.tossed.filter((q) => q !== o)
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
      this.missed += 1
      this.told.push({ t: "missed", what: d.what, x: d.x })
    }
  }
  /** What a caught sprinkle does. */
  taste(what: Sprinkle): void {
    if (what === "two") {
      const c = this.comets.find((o) => o.how === "fly") ?? this.comets.find((o) => o.how === "ride")
      if (this.comets.length > 2) return
      if (!c) {
        // The bird has it: the second comes when it is back.
        this.twoWaits = true
        return
      }
      if (c.how === "ride") {
        this.ride(-c.at || 0.3)
        return
      }
      this.comets.push({ ...c, vx: -c.vx, idle: 0 })
    } else if (what === "shower") {
      const list = this.rng.shuffle(this.blocks.filter((b) => b.alive && part(b))).slice(0, 4)
      list.forEach((b, i) => {
        this.later.push({ t: 0.15 + i * 0.12, run: () => this.knock(b, this.rng.chance(0.5) ? 1 : -1) })
      })
    } else this.for[what] = LASTS[what]
  }

  private get rest(): number {
    return this.sky.eager ? 0.2 : WISH_REST
  }
  /** She fixes on a biscuit in the open, and holds to it until something has it. */
  private wishing(): void {
    if (this.wish.length > 0) {
      let still = this.wish.filter((b) => b.alive && b.vx === 0)
      if (still.length === this.wish.length) return
      // The middle one gone: one side of it.
      if (still.length === 2 && Math.abs((still[1] as Block).x - (still[0] as Block).x) > CELL_W * 1.5) still = still.slice(0, 1)
      // Something else had it. She still wants one: what is left of it, or the one nearest.
      const from = this.wish[0] as Block
      this.wish = still
      if (still.length === 0) {
        const near = this.open().sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0]
        if (!near || this.left <= WISH_LEAST) {
          this.wishIn = this.rest
          return
        }
        this.wishFor(near)
      }
      this.told.push({ t: "spoiled", x: from.x + from.w / 2, y: from.y + from.h / 2 })
      return
    }
    this.wishIn -= DT
    if (this.wishIn > 0 || this.left <= WISH_LEAST) return
    const open = this.open()
    if (open.length === 0) return
    const low = (b: Block) => b.y * 2 - Math.abs(b.x + b.w / 2 - W / 2)
    this.wishFor(this.first && this.gold === 0 ? open.reduce((a, b) => (low(b) > low(a) ? b : a)) : this.rng.pick(open))
  }
  /** What a comet from below can come to. */
  private open(): Block[] {
    return this.standing().filter((b) => !this.blocks.some((o) => o.alive && o.kind !== "O" && o.y > b.y + 0.01 && Math.abs(o.x - b.x) < CELL_W - 0.01))
  }
  private standing(): Block[] {
    return this.blocks.filter((b) => b.alive && part(b) && b.vx === 0)
  }
  private wishFor(b: Block): void {
    this.wish = this.standing().filter((o) => Math.abs(o.y - b.y) < 0.01 && Math.abs(o.x - b.x) < CELL_W * 1.1)
    this.told.push({ t: "wish", x: b.x + b.w / 2, y: b.y + b.h / 2 })
  }
  /** The comet met what she wished for: all of it comes away. */
  private grant(b: Block): void {
    const piece = this.wish
    this.wish = []
    this.wishIn = this.rest
    this.met += 1
    this.told.push({ t: "met", x: b.x + b.w / 2, y: b.y + b.h / 2 })
    piece.forEach((o, i) => {
      this.release(o, i, true)
      this.later.push({ t: 0.2, run: () => this.cut(o) })
    })
  }

  private lose(c: Comet): void {
    if (this.comets.length > 1) {
      this.comets = this.comets.filter((o) => o !== c)
      this.twins += 1
      this.told.push({ t: "fell", x: c.x, twin: true })
      return
    }
    this.alone += 1
    this.fell += 1
    this.fellNow += 1
    this.chain = 0
    this.touches = Math.floor(this.touches / 2)
    this.told.push({ t: "fell", x: c.x, twin: false })
    if (this.sky.spare !== null && this.fellNow > this.sky.spare + Math.floor(this.ease / 2)) {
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
