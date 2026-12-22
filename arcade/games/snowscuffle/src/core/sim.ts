// The scuffle: snowballs, walls, and rivals who pop up. Pure: a seed, the same
// presses at the same steps, and the same round comes out. No screen, no clock
// of its own; `step` moves it a sixtieth of a second.
//
// The yard is 100 across, up is up, and the child stands at the left. A ball
// keeps the wind it was thrown into, so it lands where the dots said.

import { type Rng, stream } from "../../../../parts/rng/index.ts"
import { RIVALS, type RivalId, type RivalKind } from "./rivals.ts"

export const DT = 1 / 60
export const YARD_W = 100
export const YARD_H = 78
export const GRAVITY = 60
/** The hardest throw. */
export const FASTEST = 94
export const HAND = { x: 15, y: 17 } as const
export const CHILD_X = 13
export const WALL = { x: 21, w: 4, h: 9 } as const
/** The bell rings then, if nobody has got there first: no round can stall. */
export const BELL_S = 64
/** Where rivals stand: the lawn, the first bank and the top of the hill. */
export const SPOTS = [
  { x: 58, y: 0 },
  { x: 75, y: 9 },
  { x: 91, y: 21 },
] as const
const RIVAL_WALL = { back: 7.5, w: 4, h: 9 } as const
export const ground = (x: number): number => (x < 66 ? 0 : x < 82.5 ? 9 : 21)
export const RIDGE_Y = 41

export type Size = 1 | 2 | 3
export const RADIUS: Readonly<Record<Size, number>> = { 1: 1.7, 2: 2.5, 3: 3.6 }
/** Seconds of packing for the second size, and the third. */
export const PACK = [0.55, 1.2] as const
export const sizeOf = (packed: number): Size => (packed >= PACK[1] ? 3 : packed >= PACK[0] ? 2 : 1)

/** Snowballs ready beside the child: the most, and how long one more takes standing and ducked. Made down behind the wall they come quickly: that is what ducking is good for. */
export const PILE = { most: 4, standing: 2.1, ducked: 0.45 } as const

export type V = { readonly x: number; readonly y: number }
export type Ball = { readonly id: number; readonly mine: boolean; /** Which rival threw it; -1 the child. */ readonly by: number; readonly size: Size; readonly wind: number; /** Thrown with a tap. */ readonly tossed: boolean; x: number; y: number; vx: number; vy: number; t: number; top: number; /** Who has looked at it, a bit each. */ seen: number }

export type Weather = "still" | "steady" | "gusts"
export type Setup = {
  readonly goal: number
  readonly rivals: readonly { readonly kind: RivalId; readonly spot: 0 | 1 | 2 }[]
  readonly weather: Weather
  readonly sled: boolean
  readonly bough: boolean
  /** 0 gentle, 1 as hard as they get; below 0 for a child who has been losing. */
  readonly level: number
  readonly seed: number
}

export type Doing = "hidden" | "up" | "winding" | "thrown" | "snowy"
export type Rival = {
  readonly kind: RivalKind
  spot: 0 | 1 | 2
  doing: Doing
  /** Seconds left of what it is doing. */
  left: number
  /** How long that takes in all. */
  whole: number
  /** 0 behind the wall, 1 standing. */
  up: number
  /** Its wall: 1 whole, 0.35 knocked down. */
  wall: number
  /** Winding up, and it will not throw. */
  feint: boolean
  again: number
  hits: number
}

export type Happening =
  | { readonly kind: "throw"; readonly who: number; readonly size: Size; readonly x: number; readonly y: number }
  | { readonly kind: "winding"; readonly who: number }
  | { readonly kind: "pop"; readonly who: number }
  | { readonly kind: "hit"; readonly who: number; readonly x: number; readonly y: number; readonly size: Size; readonly how: "ball" | "splash" | "bough"; readonly hiding: boolean; readonly long: boolean; readonly tossed: boolean; readonly far: number }
  | { readonly kind: "struck"; readonly by: number; readonly x: number; readonly y: number }
  | { readonly kind: "puff"; readonly on: "ground" | "wall" | "own"; readonly x: number; readonly y: number; readonly size: Size; readonly mine: boolean; readonly near: boolean }
  | { readonly kind: "clash"; readonly x: number; readonly y: number }
  | { readonly kind: "dodge"; readonly x: number; readonly y: number }
  | { readonly kind: "crumble"; readonly who: number }
  | { readonly kind: "parcel"; readonly x: number; readonly y: number }
  | { readonly kind: "bough"; readonly x: number; readonly y: number }
  | { readonly kind: "sled" }
  | { readonly kind: "gust"; readonly wind: number }
  | { readonly kind: "over"; readonly winner: Winner }
/** 1 the child, 2 the rivals, 3 as many each. */
export type Winner = 1 | 2 | 3

/** The speed that goes from one place to another in `t` seconds, in this wind. */
export const lob = (from: V, to: V, t: number, wind: number): V => ({ x: (to.x - from.x) / t - (wind * t) / 2, y: (to.y - from.y) / t + (GRAVITY * t) / 2 })
/** A throw no weaker than a drop at the feet, and no harder than an arm can. */
export function arm(v: V): V {
  const x = Math.max(6, v.x)
  const n = Math.hypot(x, v.y)
  const k = n > FASTEST ? FASTEST / n : 1
  return { x: x * k, y: v.y * k }
}
type Flying = { x: number; y: number; vx: number; vy: number; readonly wind: number }
const fly = (b: Flying): void => {
  b.vx += b.wind * DT
  b.vy -= GRAVITY * DT
  b.x += b.vx * DT
  b.y += b.vy * DT
}
export const wallOf = (r: Rival): { x: number; y: number; w: number; h: number } => {
  const s = SPOTS[r.spot]
  return { x: s.x - RIVAL_WALL.back - RIVAL_WALL.w / 2, y: s.y, w: RIVAL_WALL.w, h: RIVAL_WALL.h * r.wall }
}
/** The middle of what can be hit, and how big it is. */
export const bodyOf = (r: Rival): { x: number; y: number; r: number } => {
  const s = SPOTS[r.spot]
  return { x: s.x, y: s.y + 3.6 + (r.kind.tall - 3.6) * r.up, r: 3.2 + (r.kind.wide - 3.2) * r.up }
}
const inBox = (x: number, y: number, r: number, b: { x: number; y: number; w: number; h: number }): boolean => x > b.x - r * 0.6 && x < b.x + b.w + r * 0.6 && y < b.y + b.h + r * 0.4

export const BOUGH = { up: 27, r: 5.5, back: 9 } as const

export class Scuffle {
  readonly setup: Setup
  readonly rivals: Rival[]
  readonly balls: Ball[] = []
  score = 0
  against = 0
  time = 0
  over: Winner | null = null
  /** Across the yard, to the right above 0. */
  wind = 0
  /** The wind that is coming, and when. */
  next: { wind: number; in: number } | null = null
  sled: { x: number; parcel: boolean } | null = null
  /** The laden bough: 1 full of snow. */
  snow = 1
  /** The heap on its way down. */
  heap: { y: number; vy: number } | null = null
  // The child.
  up = 1
  /** Seconds of snow still to shake off. */
  snowy = 0
  /** Nothing can hit for this long. */
  safe = 0
  /** Ready snowballs, and the part of the next. */
  pile: number = PILE.most
  packing = false
  packed = 0
  ducking = false
  duckFor = 0
  private down = 0
  cool = 0
  parcels = 0
  dodges = 0
  /** Every hit in a row without being hit. */
  streak = 0
  thrown = 0
  readonly log: Happening[] = []
  /** Throws in a row that were as good as the same. */
  private same = 0
  private last: V = { x: 0, y: 0 }
  private queued: { v: V; size: Size; tossed: boolean } | null = null
  private ids = 0
  private calm: number
  private sledIn = 9
  private readonly mind: Rng
  private readonly air: Rng
  private readonly tossing: Rng
  constructor(setup: Setup) {
    this.setup = setup
    this.mind = stream(setup.seed, "rivals")
    this.air = stream(setup.seed, "air")
    this.tossing = stream(setup.seed, "toss")
    if (setup.weather !== "still") this.wind = this.newWind(0)
    if (setup.weather === "gusts") this.next = { wind: this.newWind(this.wind), in: 8 }
    this.rivals = setup.rivals.map((r, i) => ({ kind: RIVALS[r.kind], spot: r.spot, doing: "hidden", left: 0.5 + i * 0.9, whole: 1, up: 0, wall: 1, feint: false, again: 0, hits: 0 }))
    // The child has the first throws.
    this.calm = 4.5 - setup.level * 2
  }

  // ─── What the hand does ────────────────────────────────────────────────────

  /** A finger is down in the yard: a ball is being packed. */
  pack(): void {
    if (this.over || this.packing) return
    this.packing = true
    this.packed = 0
    this.ducking = false
  }
  /** Let go of an aim: it flies as the dots showed. */
  hurl(v: V): void {
    this.send(arm(v), false)
  }
  /** Let go of a tap: an easy lob to about there. */
  toss(to: V): void {
    const near = 2.6 + 3 * Math.max(0, Math.min(1, this.setup.level))
    const a = { x: Math.max(28, to.x) + this.tossing.range(-near, near), y: to.y + this.tossing.range(-near, near) * 0.5 }
    this.send(arm(lob(HAND, a, 1.28 + a.x * 0.002, this.wind)), true)
  }
  private send(v: V, tossed: boolean): void {
    if (this.over || !this.packing) return
    this.queued = { v, size: sizeOf(this.packed), tossed }
    this.packing = false
    this.packed = 0
    this.fire()
  }
  /** The finger was taken away: the ball stays in the hand, and nothing flies. */
  drop(): void {
    this.packing = false
    this.packed = 0
  }
  duck(seconds = 0.85): void {
    if (this.over) return
    this.drop()
    this.queued = null
    this.ducking = true
    this.duckFor = seconds
  }
  /** Still down: stay down, but not for ever. */
  stay(): void {
    if (this.ducking && this.down < 1.7) this.duckFor = Math.max(this.duckFor, 0.12)
  }
  private fire(): void {
    if (!this.queued || this.cool > 0 || this.snowy > 0 || this.pile < 1) return
    const { v, size, tossed } = this.queued
    this.queued = null
    this.cool = 0.34
    this.pile -= 1
    this.ducking = false
    this.thrown += 1
    // Throw the same three times, and they know where it comes down.
    this.same = Math.hypot(v.x - this.last.x, v.y - this.last.y) < 3 ? this.same + 1 : 0
    this.last = v
    this.launch(true, -1, HAND, v, size, tossed)
  }
  private launch(mine: boolean, by: number, from: V, v: V, size: Size, tossed = false): void {
    this.balls.push({ id: ++this.ids, mine, by, size, wind: this.wind, tossed, x: from.x, y: from.y, vx: v.x, vy: v.y, t: 0, top: from.y, seen: 0 })
    this.log.push({ kind: "throw", who: by, size, x: from.x, y: from.y })
  }

  /** The dots: where a throw goes, step by step, until it meets snow. The same steps the ball takes. */
  path(v: V, size: Size): V[] {
    const a = arm(v)
    const b = { x: HAND.x, y: HAND.y, vx: a.x, vy: a.y, wind: this.wind }
    const dots: V[] = []
    for (let i = 0; i < 400; i++) {
      fly(b)
      dots.push({ x: b.x, y: b.y })
      if (this.rests(b.x, b.y, RADIUS[size]) !== null) break
    }
    return dots
  }
  /** What stands still and stops a ball there. */
  private rests(x: number, y: number, r: number): "ground" | number | null {
    for (const [i, one] of this.rivals.entries()) if (inBox(x, y, r, wallOf(one))) return i
    return y - r * 0.5 < ground(x) || x > YARD_W + 30 || x < -30 ? "ground" : null
  }

  // ─── A step ────────────────────────────────────────────────────────────────

  /** What happened in it. */
  step(): readonly Happening[] {
    this.log.length = 0
    if (this.over) return this.log
    this.time += DT
    this.weather()
    this.child()
    for (const [i, r] of this.rivals.entries()) this.rival(r, i)
    this.flights()
    if (this.over === null && (this.score >= this.setup.goal || this.against >= this.setup.goal || this.time >= BELL_S)) {
      this.over = this.score > this.against ? 1 : this.score < this.against ? 2 : 3
      this.log.push({ kind: "over", winner: this.over })
    }
    return this.log
  }

  private newWind(was: number): number {
    const most = 9 + 9 * Math.max(0, Math.min(1, this.setup.level))
    const n = this.air.range(0.45, 1) * most
    return was > 0 || (was === 0 && this.air.chance(0.5)) ? -n : n
  }
  private weather(): void {
    if (this.next) {
      this.next.in -= DT
      if (this.next.in <= 0) {
        this.wind = this.next.wind
        this.log.push({ kind: "gust", wind: this.wind })
        this.next = { wind: this.newWind(this.wind), in: this.air.range(7, 10) }
      }
    }
    if (this.setup.bough) {
      this.snow = Math.min(1, this.snow + DT / 9)
      if (this.heap) {
        const { back } = BOUGH
        this.heap.vy -= GRAVITY * DT
        this.heap.y += this.heap.vy * DT
        const under = this.rivals.findIndex((r) => r.spot === 1)
        const r = this.rivals[under]
        if (r && this.heap.y < bodyOf(r).y + 4) {
          this.land(r, under, "bough", { x: SPOTS[1].x, y: bodyOf(r).y + 3, size: 3, hiding: r.up < 0.3, long: false, tossed: false })
          this.heap = null
        } else if (this.heap.y < SPOTS[1].y) {
          this.log.push({ kind: "puff", on: "ground", x: SPOTS[1].x + back * 0, y: SPOTS[1].y, size: 3, mine: true, near: false })
          this.heap = null
        }
      }
    }
    if (this.setup.sled) {
      if (this.sled) {
        this.sled.x -= 17 * DT
        if (this.sled.x < -14) {
          this.sled = null
          this.sledIn = this.air.range(8, 13)
        }
      } else {
        this.sledIn -= DT
        if (this.sledIn <= 0) {
          this.sled = { x: YARD_W + 12, parcel: true }
          this.log.push({ kind: "sled" })
        }
      }
    }
  }

  private child(): void {
    this.cool = Math.max(0, this.cool - DT)
    this.snowy = Math.max(0, this.snowy - DT)
    this.safe = Math.max(0, this.safe - DT)
    this.pile = Math.min(PILE.most, this.pile + DT / (this.ducking ? PILE.ducked : PILE.standing))
    if (this.packing && this.snowy === 0 && this.pile >= 1) this.packed += DT
    this.down = this.ducking ? this.down + DT : 0
    if (this.ducking) {
      this.duckFor -= DT
      if (this.duckFor <= 0) this.ducking = false
    }
    const to = this.ducking ? 0 : 1
    this.up += Math.max(-DT / 0.1, Math.min(DT / 0.16, to - this.up))
    this.fire()
  }

  private rest(r: Rival): number {
    return this.mind.range(r.kind.rest[0], r.kind.rest[1]) * (1.25 - 0.4 * this.setup.level)
  }
  private to(r: Rival, doing: Doing, seconds: number): void {
    r.doing = doing
    r.left = r.whole = seconds
  }
  private rival(r: Rival, i: number): void {
    const { level } = this.setup
    r.wall = Math.min(1, r.wall + DT / 14)
    const want = r.doing === "hidden" ? r.kind.peek : 1
    r.up += Math.max(-DT / 0.16, Math.min(DT / 0.2, want - r.up))
    r.left -= DT
    // Who is standing, idle, and sees one coming may duck; the better they are, the more often. One look for each ball.
    if (r.doing !== "hidden" && r.doing !== "snowy")
      for (const b of this.balls) {
        if (!b.mine || (b.seen & (1 << i)) !== 0 || b.t < 0.5 || Math.hypot(b.x - SPOTS[r.spot].x, b.y - bodyOf(r).y) > 26) continue
        b.seen |= 1 << i
        const sees = this.same >= 2 ? 0.95 : Math.min(0.8, Math.max(0, level) * r.kind.wary * (r.doing === "winding" ? 0.5 : 1.3) * (b.tossed ? 1.5 : 1))
        if (this.mind.chance(sees)) this.to(r, "hidden", 0.6 + this.rest(r) * 0.5)
      }
    if (r.left > 0) return
    if (r.doing === "hidden") {
      if (r.kind.roams) {
        const free = ([0, 1, 2] as const).filter((s) => s !== r.spot && !this.rivals.some((o) => o !== r && o.spot === s))
        if (free.length > 0 && this.mind.chance(0.6)) r.spot = this.mind.pick(free)
      }
      this.to(r, "up", this.mind.range(r.kind.look[0], r.kind.look[1]) * (1.25 - 0.35 * level))
      this.log.push({ kind: "pop", who: i })
    } else if (r.doing === "up") {
      // One at a time: another arm is back, or a ball is on its way. Wait for it, or go down again.
      // Two at a time now and then in the harder yards: more often the harder it is, never all at once from one yard to the next.
      const most = this.mind.chance(Math.max(0, Math.min(0.8, (level - 0.62) * 0.9))) ? 2 : 1
      const busy = this.rivals.filter((o) => o !== r && o.doing === "winding").length + this.balls.filter((b) => !b.mine).length >= most
      if (this.time < this.calm || busy) {
        if (this.time < this.calm || this.mind.chance(0.5)) this.to(r, "hidden", this.rest(r))
        else r.left = 0.3
        return
      }
      this.calm = this.time + Math.max(0.2, 1.5 - 1.3 * level)
      r.feint = this.mind.chance(r.kind.feints)
      r.again = r.kind.twice ? 1 : 0
      this.to(r, "winding", r.kind.wind * (1.3 - 0.35 * level))
      this.log.push({ kind: "winding", who: i })
    } else if (r.doing === "winding") {
      if (!r.feint) this.lobAt(r, i)
      if (r.again > 0) {
        r.again = 0
        this.to(r, "winding", r.kind.wind * 0.8)
        this.log.push({ kind: "winding", who: i })
      } else this.to(r, "thrown", r.feint ? 0.25 : 0.55)
    } else this.to(r, "hidden", this.rest(r))
  }
  private lobAt(r: Rival, i: number): void {
    const s = SPOTS[r.spot]
    const from = { x: s.x - 3, y: s.y + r.kind.tall + 5 }
    const miss = Math.max(1.2, 7 - 5.5 * this.setup.level) * r.kind.wild
    const to = { x: CHILD_X + this.mind.range(-miss, miss), y: 11 + this.mind.range(-miss, miss) * 0.4 }
    this.launch(false, i, from, lob(from, to, r.kind.air, this.wind), r.kind.size)
  }

  private land(r: Rival, i: number, how: "ball" | "splash" | "bough", b: { x: number; y: number; size: Size; hiding: boolean; long: boolean; tossed: boolean }): void {
    // One who is still shaking it off is not hit again.
    if (r.doing === "snowy") return
    this.score += 1
    this.streak += 1
    r.hits += 1
    this.to(r, "snowy", 2.3)
    this.log.push({ kind: "hit", who: i, how, x: b.x, y: b.y, size: b.size, hiding: b.hiding, long: b.long, tossed: b.tossed, far: SPOTS[r.spot].x })
  }

  private flights(): void {
    for (const b of this.balls) {
      fly(b)
      b.t += DT
      b.top = Math.max(b.top, b.y)
    }
    const gone = new Set<Ball>()
    for (const b of this.balls) {
      if (gone.has(b)) continue
      const r = RADIUS[b.size]
      if (b.mine) {
        const other = this.balls.find((o) => !o.mine && !gone.has(o) && Math.hypot(o.x - b.x, o.y - b.y) < r + RADIUS[o.size] + 1.2)
        if (other) {
          gone.add(b).add(other)
          this.log.push({ kind: "clash", x: (b.x + other.x) / 2, y: (b.y + other.y) / 2 })
          continue
        }
        if (this.sled?.parcel && Math.abs(b.x - this.sled.x) < 6 + r && Math.abs(b.y - RIDGE_Y - 4) < 5 + r) {
          this.sled.parcel = false
          this.parcels += 1
          gone.add(b)
          this.log.push({ kind: "parcel", x: this.sled.x, y: RIDGE_Y + 4 })
          continue
        }
        if (this.setup.bough && this.snow >= 1 && Math.hypot(b.x - SPOTS[1].x, b.y - SPOTS[1].y - BOUGH.up) < BOUGH.r + r) {
          this.snow = 0
          this.heap = { y: SPOTS[1].y + BOUGH.up - 3, vy: 0 }
          gone.add(b)
          this.log.push({ kind: "bough", x: b.x, y: b.y })
          continue
        }
        const at = this.rivals.findIndex((o) => {
          const body = bodyOf(o)
          // A tap's easy lob does not find a head behind a wall: that takes an aim.
          return o.doing !== "snowy" && (o.up > 0.4 || (!b.tossed && this.same < 2)) && Math.hypot(b.x - body.x, (b.y - body.y) * 0.85) < body.r + r
        })
        if (at >= 0) {
          const o = this.rivals[at] as Rival
          gone.add(b)
          this.land(o, at, "ball", { x: b.x, y: b.y, size: b.size, hiding: o.up < 0.3, long: b.t > 1.7, tossed: b.tossed })
          if (b.size === 3) this.splash(b, at)
          continue
        }
        const on = this.rests(b.x, b.y, r)
        if (on === null) continue
        gone.add(b)
        const near = this.rivals.some((o) => o.up > 0.6 && Math.abs(b.x - SPOTS[o.spot].x) < 9 && Math.abs(b.y - bodyOf(o).y) < 12)
        this.log.push({ kind: "puff", on: on === "ground" ? "ground" : "wall", x: b.x, y: b.y, size: b.size, mine: true, near })
        if (typeof on === "number" && b.size === 3) {
          ;(this.rivals[on] as Rival).wall = 0.35
          this.log.push({ kind: "crumble", who: on })
          this.splash(b, -1)
        }
        continue
      }
      // Theirs. Down behind the wall is safe, always.
      const close = Math.hypot(b.x - CHILD_X, (b.y - 11) * 0.85) < 5 + r
      if (close && this.up > 0.45) {
        gone.add(b)
        if (this.safe > 0) {
          this.log.push({ kind: "puff", on: "own", x: b.x, y: b.y, size: b.size, mine: false, near: false })
          continue
        }
        this.against += 1
        this.streak = 0
        this.snowy = 0.9
        this.safe = 2.1
        this.packed = 0
        this.log.push({ kind: "struck", by: b.by, x: b.x, y: b.y })
        continue
      }
      if (close && b.seen === 0) {
        b.seen = 1
        this.dodges += 1
        this.log.push({ kind: "dodge", x: b.x, y: b.y })
      }
      if (inBox(b.x, b.y, r, { x: WALL.x - WALL.w / 2, y: 0, w: WALL.w, h: WALL.h }) || b.y - r * 0.5 < ground(b.x) || b.x < -30) {
        gone.add(b)
        this.log.push({ kind: "puff", on: b.x > WALL.x - 4 && b.x < WALL.x + 5 ? "own" : "ground", x: b.x, y: b.y, size: b.size, mine: false, near: false })
      }
    }
    if (gone.size > 0) for (let i = this.balls.length - 1; i >= 0; i--) if (gone.has(this.balls[i] as Ball)) this.balls.splice(i, 1)
  }
  /** The biggest ball bursts: whoever is beside it gets some too. */
  private splash(b: Ball, but: number): void {
    for (const [i, r] of this.rivals.entries()) {
      const body = bodyOf(r)
      if (i !== but && Math.hypot(b.x - body.x, b.y - body.y) < 11.5) this.land(r, i, "splash", { x: body.x, y: body.y, size: 3, hiding: r.up < 0.3, long: false, tossed: b.tossed })
    }
  }
}
