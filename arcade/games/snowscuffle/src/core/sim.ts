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
/** Where the friend on the child's side throws from. */
export const ALLY = { x: 4, y: 14, hand: { x: 7.5, y: 31 } } as const
/** The three of a ball that opens: how much of its way across each keeps. */
export const OPENS = [0.8, 1, 1.2] as const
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

/** Snowballs ready beside the child: the most, and how long one more takes, standing and down behind the wall. A ball that finds somebody costs nothing, so it is throwing at nobody that empties the pile. */
export const PILE = { most: 4, standing: 6, ducked: 2.5 } as const
/** After so long with nothing thrown at them, they come out and ask for it. */
const COAX_S = 9
/** How near a pull may pass, or a tap may be, and still go to somebody, in yards of ours. A pull takes longer to make, so it is forgiven more; the keys never miss a stand, and need little. */
export const GIVE = { pull: 12.5, tap: 6.5, keys: 6 } as const
/** Hit, somebody laughs in full view for so long, and then goes on with it behind the wall. */
const LAUGHS_S = 0.75
/** Two balls in the air meet when their middles are this near, whatever their size. */
const CLASH = 1.6
/** The longest an arm stays back for a child who is down. */
const HOLDS_S = 2.5
/** The longest a child stays down with nothing in the air. */
const DOWN_S = 1.6
/** Snowballs in a ball: the biggest is two. */
export const costOf = (size: Size): number => (size === 3 ? 2 : 1)
export type V = { readonly x: number; readonly y: number }
export type Ball = { readonly id: number; readonly mine: boolean; /** Which rival threw it; -1 the child. */ readonly by: number; readonly size: Size; readonly wind: number; /** Thrown with a tap. */ readonly tossed: boolean; x: number; y: number; vx: number; vy: number; t: number; top: number; /** It will open at the top. */ opens: boolean; /** Somebody stood about there when it was let go. */ readonly met: boolean; /** It was somebody with snow on: the ball comes back, whatever it meets. */ readonly kind: boolean; /** The throw it came from: all three of a ball that opened have one. */ readonly from: number; /** Who has looked at it, a bit each. */ seen: number }

export type Weather = "still" | "steady" | "gusts"
export type Setup = {
  readonly goal: number
  readonly rivals: readonly { readonly kind: RivalId; readonly spot: 0 | 1 | 2 }[]
  readonly weather: Weather
  readonly sled: boolean
  readonly bough: boolean
  /** A friend on the child's side, who follows a throw that came near somebody with one more. */
  readonly ally?: RivalId | null
  /** A packed ball opens into three at the top of its way. */
  readonly split?: boolean
  /** The dots show only where a lantern shines. */
  readonly dark?: boolean
  /** 0 gentle, 1 as hard as they get; below 0 for a child who has been losing. */
  readonly level: number
  readonly seed: number
  /** How often a friend comes up somewhere else than where it went down, 0 to 1. */
  readonly moves?: number
}

/** `peeping`: about to stand, and the top of the head shows. `arming`: an arm goes back over the wall, with the rest of it safe behind. `looking`: up to see where its ball went. */
export type Doing = "hidden" | "peeping" | "arming" | "looking" | "up" | "winding" | "thrown" | "snowy"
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
  /** The child's throw it is looking at: it was standing in its way when it was let go, and stays till it comes. */
  watch: number
  /** Winding up, and it will not throw. */
  feint: boolean
  /** How long the arm has waited for a child who is down. */
  held: number
  again: number
  hits: number
  /** Of those, where it stands now. */
  here: number
}

export type Happening =
  | { readonly kind: "throw"; readonly who: number; readonly size: Size; readonly x: number; readonly y: number }
  | { readonly kind: "winding"; readonly who: number }
  | { readonly kind: "pop"; readonly who: number }
  | { readonly kind: "hit"; readonly who: number; readonly x: number; readonly y: number; readonly size: Size; readonly how: "ball" | "splash" | "bough"; readonly hiding: boolean; readonly long: boolean; readonly tossed: boolean; readonly far: number }
  | { readonly kind: "struck"; readonly by: number; readonly x: number; readonly y: number }
  | { readonly kind: "puff"; readonly on: "ground" | "wall" | "own"; readonly x: number; readonly y: number; readonly size: Size; readonly mine: boolean; readonly near: boolean }
  | { readonly kind: "opens"; readonly x: number; readonly y: number }
  | { readonly kind: "clash"; readonly x: number; readonly y: number }
  | { readonly kind: "dodge"; readonly x: number; readonly y: number }
  | { readonly kind: "crumble"; readonly who: number }
  | { readonly kind: "parcel"; readonly x: number; readonly y: number }
  | { readonly kind: "bough"; readonly x: number; readonly y: number }
  | { readonly kind: "sled" }
  /** "Yoo-hoo!": it stands and waits to be thrown at. */
  | { readonly kind: "coax"; readonly who: number }
  /** Two in a row at nobody: they keep their heads down over there. */
  | { readonly kind: "quiet"; readonly who: number }
  /** Let go, with no snow in the mittens. */
  | { readonly kind: "empty" }
  | { readonly kind: "gust"; readonly wind: number }
  | { readonly kind: "over"; readonly winner: Winner }
/** Who had more, when a row was full or the bell rang: 1 the child, 2 the rivals, 3 as many each. */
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
/** Where it is when it stands. */
export const standing = (r: Rival): { x: number; y: number; r: number } => bodyOf({ ...r, up: 1 })
/** Somebody to aim at: standing, or about to. One on the way down again, or shaking off snow, is not. */
export const there = (r: Rival): boolean => r.doing !== "hidden" && r.doing !== "snowy" && r.doing !== "arming"
/** Its arm is back: a ball is about to come. */
export const armed = (r: Rival): boolean => r.doing === "winding" || r.doing === "arming"
const meets = (p: V, radius: number, body: { x: number; y: number; r: number }, more = 0): boolean => Math.hypot(p.x - body.x, (p.y - body.y) * 0.85) < body.r + radius + more
const inBox = (x: number, y: number, r: number, b: { x: number; y: number; w: number; h: number }): boolean => x > b.x - r * 0.6 && x < b.x + b.w + r * 0.6 && y < b.y + b.h + r * 0.4

/** Seconds for a bare bough to fill again. */
const FILLS = 13
export const BOUGH = { up: 27, r: 3.6, back: 9 } as const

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
  /** Seconds till a child who has been down for nothing can go down for nothing again. */
  private breath = 0
  /** What a duck waits for: the balls that were coming when it began. */
  private readonly waitsFor = new Set<number>()
  cool = 0
  parcels = 0
  dodges = 0
  /** Every hit in a row without being hit. */
  streak = 0
  thrown = 0
  readonly log: Happening[] = []
  /** Balls in a row that came down where nobody was. */
  private thuds = 0
  /** The last throw that gave its snow back. */
  private paid = -1
  /** Seconds since the child last threw. */
  private idle = 0
  private allyIn = -1
  /** Seconds until the friend on this side has snow again. */
  private allyRests = 0
  private queued: { v: V; size: Size; tossed: boolean; wind: number } | null = null
  /** What a hand did since the last step: `step` tells of it. */
  private readonly heard: Happening[] = []
  private stepping = false
  private ids = 0
  /** Seconds until somebody over there may throw again. */
  private quietFor: number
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
    this.rivals = setup.rivals.map((r, i) => ({ kind: RIVALS[r.kind], spot: r.spot, doing: "hidden", left: 0.5 + i * 0.9, whole: 1, up: 0, wall: 1, watch: -1, feint: false, held: 0, again: 0, hits: 0, here: 0 }))
    // The child has the first throws.
    this.quietFor = 5.5 - setup.level * 2.5
  }

  // ─── What the hand does ────────────────────────────────────────────────────

  /** A finger is down in the yard: a ball is being packed. */
  pack(): void {
    if (this.over || this.packing) return
    this.packing = true
    this.packed = 0
    this.ducking = false
  }
  /** The child's row is full: more than being ahead. */
  get full(): boolean {
    return this.score >= this.setup.goal
  }
  /** Let go of an aim: it flies as the dots showed. */
  hurl(v: V): void {
    this.send(arm(v), false)
  }
  /** Let go of a tap: an easy lob to about there, or to somebody who stands close by (`give`). */
  toss(at: V, give: number = GIVE.tap): void {
    const to = this.near(at, give)
    const near = 6.2 + 1.6 * Math.max(0, Math.min(1, this.setup.level))
    const a = { x: Math.max(28, to.x) + this.tossing.range(-near, near), y: to.y + this.tossing.range(-near, near) * 0.5 }
    // Over whatever hangs in the way, or under it: a tap at the hilltop is not a throw at the bough.
    const ways = [1.54 + a.x * 0.002, 1.15, 2].map((t) => arm(lob(HAND, a, t, this.wind)))
    const clear = ways.find((v) => !this.path(v, 1).some((p) => this.inBough(p.x, p.y, RADIUS[1])))
    this.send(this.inBough(at.x, at.y, 2) ? (ways[0] as V) : (clear ?? (ways[0] as V)), true)
  }
  /** Who a tap there is for: small fingers, small friends. */
  private near(p: V, give: number): V {
    let best = p
    let least = give
    for (const r of this.rivals) {
      const b = standing(r)
      const d = Math.hypot(b.x - p.x, b.y - p.y)
      if (there(r) && d < least) {
        least = d
        best = b
      }
    }
    return best
  }
  private send(v: V, tossed: boolean): void {
    if (this.over || !this.packing) return
    this.packing = false
    // No snow, no throw: one that went by itself later would go into another wind.
    if (this.pile < 1) {
      this.packed = 0
      this.heard.push({ kind: "empty" })
      return
    }
    this.queued = { v, size: sizeOf(this.packed), tossed, wind: this.wind }
    this.packed = 0
    this.fire()
  }
  /** The finger was taken away: the ball stays in the hand, and nothing flies. */
  drop(): void {
    this.packing = false
    this.packed = 0
  }
  duck(seconds = 0.85): void {
    // Up for a breath: with nothing in the air nobody hides for ever.
    if (this.over || (this.breath > 0 && !this.coming)) return
    this.drop()
    this.queued = null
    this.ducking = true
    this.duckFor = seconds
    for (const b of this.balls) if (!b.mine) this.waitsFor.add(b.id)
  }
  /** A ball of theirs is in the air. */
  get coming(): boolean {
    return this.balls.some((b) => !b.mine)
  }
  /** An arm is back over there, or a ball is on its way. */
  get threatened(): boolean {
    return this.rivals.some(armed) || this.coming
  }
  /** Still held down: stay down, but with nothing in the air not for ever. */
  stay(): void {
    if (this.ducking && (this.down < DOWN_S || this.coming)) this.duckFor = Math.max(this.duckFor, 0.12)
  }
  private fire(): void {
    if (!this.queued || this.cool > 0 || this.snowy > 0 || this.pile < 1) return
    const { v, size, tossed, wind } = this.queued
    this.queued = null
    this.cool = 0.34
    this.pile -= Math.min(this.pile, costOf(size))
    this.ducking = false
    this.thrown += 1
    this.idle = 0
    this.launch(true, -1, HAND, v, size, tossed, wind)
  }
  private launch(mine: boolean, by: number, from: V, v: V, size: Size, tossed = false, wind = this.wind): void {
    const opens = by === -1 && this.setup.split === true && size > 1 && v.y > 0
    // Whoever stands in its way as it is let go is there when it comes. A child who aims true at a friend who is there hits, every time.
    const id = ++this.ids
    let met = false
    let kind = false
    if (by === -1) {
      const ways = this.ways(v, size, wind, opens)
      for (const r of this.rivals) {
        const body = standing(r)
        // At somebody laughing under snow, who may be down when it comes: no throw at a friend in full view is wasted.
        const laughs = r.doing === "snowy"
        if ((there(r) || laughs) && ways.some((way) => way.some((p) => meets(p, RADIUS[opens ? 1 : size], body, 6)))) {
          met = true
          if (laughs) kind = true
          else r.watch = id
        }
      }
    }
    this.balls.push({ met, kind, from: id, opens, id, mine, by, size, wind, tossed, x: from.x, y: from.y, vx: v.x, vy: v.y, t: 0, top: from.y, seen: 0 })
    ;(this.stepping ? this.log : this.heard).push({ kind: "throw", who: by, size, x: from.x, y: from.y })
  }

  /** The dots: where a throw goes, step by step, until it meets snow. The same steps the ball takes. */
  path(v: V, size: Size, wind = this.wind): V[] {
    const a = arm(v)
    const b = { x: HAND.x, y: HAND.y, vx: a.x, vy: a.y, wind }
    const dots: V[] = []
    for (let i = 0; i < 400; i++) {
      fly(b)
      dots.push({ x: b.x, y: b.y })
      if (this.stops(b.x, b.y, RADIUS[size], i * DT)) break
    }
    return dots
  }
  /** All the ways a throw goes: one, or the way up and then three. */
  paths(v: V, size: Size): V[][] {
    return this.ways(v, size, this.wind, this.setup.split === true && size > 1 && arm(v).y > 0)
  }
  private ways(v: V, size: Size, wind: number, opens: boolean): V[][] {
    const a = arm(v)
    if (!opens) return [this.path(v, size, wind)]
    const b = { x: HAND.x, y: HAND.y, vx: a.x, vy: a.y, wind }
    const up: V[] = []
    while (b.vy > 0) {
      fly(b)
      up.push({ x: b.x, y: b.y })
      if (this.stops(b.x, b.y, RADIUS[size], up.length * DT)) return [up]
    }
    return [up, ...OPENS.map((k) => {
      const one = { ...b, vx: b.vx * k }
      const way: V[] = []
      for (let i = 0; i < 400; i++) {
        fly(one)
        way.push({ x: one.x, y: one.y })
        if (this.stops(one.x, one.y, RADIUS[1], (up.length + i) * DT)) break
      }
      return way
    })]
  }
  /** An aim that passes close by somebody standing goes to them: `give` is how close, past what would hit. */
  bend(v: V, give: number = GIVE.pull): V {
    const a = arm(v)
    const b = { x: HAND.x, y: HAND.y, vx: a.x, vy: a.y, wind: this.wind }
    let best: V = a
    let near = give
    for (let i = 1; i < 200; i++) {
      fly(b)
      for (const r of this.rivals) {
        if (!there(r)) continue
        const body = standing(r)
        const d = Math.hypot(b.x - body.x, b.y - body.y) - body.r
        if (d < near && i > 30) {
          near = d
          best = lob(HAND, body, i * DT, this.wind)
        }
      }
      if (this.stops(b.x, b.y, RADIUS[1], i * DT)) break
    }
    return Math.hypot(best.x, best.y) > FASTEST ? a : best
  }
  private inBough(x: number, y: number, r: number): boolean {
    return this.setup.bough && Math.hypot(x - SPOTS[1].x, y - SPOTS[1].y - BOUGH.up) < BOUGH.r + r
  }
  /** What will stop a ball there, so long from now: a bough that is filling may be full by then. */
  private stops(x: number, y: number, r: number, later: number): boolean {
    return (this.snow + later / FILLS >= 1 && this.inBough(x, y, r)) || this.rests(x, y, r) !== null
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
    // What the hand did since the last one comes first.
    this.log.push(...this.heard.splice(0))
    this.stepping = true
    this.weather()
    this.child()
    this.allyRests -= DT
    if (this.allyIn >= 0) {
      this.allyIn -= DT
      if (this.allyIn < 0) {
        this.allyThrows()
        this.allyRests = 3
      }
    }
    for (const [i, r] of this.rivals.entries()) this.rival(r, i)
    this.volley()
    this.flights()
    this.stepping = false
    if (this.over === null && (this.score >= this.setup.goal || this.against >= this.setup.goal || this.time >= BELL_S)) {
      this.over = this.score > this.against ? 1 : this.score < this.against ? 2 : 3
      this.log.push({ kind: "over", winner: this.over })
    }
    return this.log
  }

  private nearest(p: V): number {
    const far = this.rivals.map((r) => Math.hypot(SPOTS[r.spot].x - p.x, SPOTS[r.spot].y - p.y))
    return far.indexOf(Math.min(...far))
  }
  /** The friend throws at somebody who is up, and is no better at it than a friend is. */
  private allyThrows(): void {
    const up = this.rivals.filter((r) => r.up > 0.5 && r.doing !== "snowy")
    const who = up.length > 0 ? this.tossing.pick(up) : this.rivals[0]
    if (!who) return
    const b = bodyOf(who)
    this.launch(true, -2, ALLY.hand, arm(lob(ALLY.hand, { x: b.x + this.tossing.range(-19, 19), y: b.y + this.tossing.range(-5, 5) }, 1.3, this.wind)), 1)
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
      this.snow = Math.min(1, this.snow + DT / FILLS)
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
    // With snow for one, it grows no bigger than that.
    if (this.packing && this.snowy === 0 && this.pile >= 1 && (this.pile >= costOf(3) || this.packed + DT < PACK[1])) this.packed += DT
    this.breath = Math.max(0, this.breath - DT)
    // Up for a moment and down again is still down.
    if (this.ducking && !this.coming) this.down += DT
    else if (!this.ducking) this.down = Math.max(0, this.down - DT)
    if (this.ducking) {
      this.duckFor -= DT
      // Down from a ball is down till it has gone by.
      for (const id of this.waitsFor) if (!this.balls.some((b) => b.id === id)) this.waitsFor.delete(id)
      if (this.waitsFor.size > 0) this.duckFor = Math.max(this.duckFor, 0.1)
      if (this.duckFor <= 0 || (this.down >= DOWN_S && !this.coming)) {
        this.ducking = false
        if (this.down >= DOWN_S) this.breath = 1
      }
    } else this.waitsFor.clear()
    const to = this.ducking ? 0 : 1
    this.up += Math.max(-DT / 0.1, Math.min(DT / 0.16, to - this.up))
    this.idle += DT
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
    const want = r.doing === "hidden" ? r.kind.peek : r.doing === "peeping" || r.doing === "arming" || (r.doing === "snowy" && r.left < r.whole - LAUGHS_S) ? 0.3 : 1
    r.up += Math.max(-DT / 0.16, Math.min(DT / 0.2, want - r.up))
    r.left -= DT
    if (r.left > 0) return
    if (r.doing === "hidden") {
      // They take turns: a yard full of heads has nothing to look for.
      if (this.rivals.some((o) => o !== r && there(o))) {
        // Who is next, and when, nobody knows: not even hands that go round and round.
        r.left = this.mind.range(0.3, 2.4)
        return
      }
      this.move(r)
      this.to(r, "peeping", 0.65 - 0.25 * level)
      this.log.push({ kind: "pop", who: i })
    } else if (r.doing === "peeping") {
      this.to(r, "up", this.mind.range(1.7, 2.6) * (1.15 - 0.4 * level))
    } else if (r.doing === "up" && this.idle > COAX_S) {
      // Nobody has thrown at them for a while: this one stands there and calls.
      this.idle = COAX_S - 4
      this.to(r, "looking", 3)
      this.log.push({ kind: "coax", who: i })
    } else if (armed(r)) {
      // A child who is down already is not thrown at: the arm stays back till they look up, or till it tires.
      if (this.up < 0.6 && r.held < HOLDS_S) {
        r.held += DT
        r.left = DT
        return
      }
      r.held = 0
      const from = r.doing
      if (!r.feint) this.lobAt(r, i)
      if (r.again > 0) {
        r.again = 0
        this.to(r, from, r.kind.wind * 0.8)
        this.log.push({ kind: "winding", who: i })
      } else if (from === "arming") this.to(r, "hidden", this.rest(r) * 0.5)
      else this.to(r, "thrown", r.feint ? 0.2 : 0.35)
    } else this.hide(r)
  }
  /** Whose arm goes back next, and when: whoever stands there looking, or somebody behind a wall. It never waits for the child to be done with the others. */
  private volley(): void {
    const { level } = this.setup
    this.quietFor -= DT
    if (this.quietFor > 0) return
    // One at a time: every ball can be seen coming, by itself.
    if (this.rivals.some(armed) || this.coming) return
    const able = this.rivals.filter((r) => r.doing === "up" || (r.doing === "hidden" && r.up < 0.35))
    if (able.length === 0) return
    const r = this.mind.pick(able)
    this.quietFor = (4.5 - 2.7 * Math.min(1, level)) * this.mind.range(0.75, 1.25)
    r.feint = this.mind.chance(r.kind.feints)
    r.again = r.kind.twice ? 1 : 0
    this.to(r, r.doing === "up" ? "winding" : "arming", r.kind.wind * (1.3 - 0.35 * level))
    this.log.push({ kind: "winding", who: this.rivals.indexOf(r) })
  }
  /** Down again; but whoever sees a throw being aimed stays for it a while, and whoever has seen a ball leave for them waits to see where it goes. */
  private hide(r: Rival): void {
    if (r.doing !== "snowy" && this.packing && this.packed > 0.08 && this.packed < 1) r.left = DT
    else if (r.doing !== "snowy" && this.balls.some((b) => b.from === r.watch)) r.left = DT
    else this.to(r, "hidden", this.rest(r))
  }
  /** Before it comes up it may go behind another wall, any of them, so that nobody learns whose turn it is, or where; hit twice behind one it always does. */
  private move(r: Rival): void {
    const must = r.here >= 2
    if (!must && !this.mind.chance(Math.min(1, (this.setup.moves ?? 0) + (r.kind.roams ? 0.3 : 0)))) return
    const to = this.mind.pick(([0, 1, 2] as const).filter((s) => !must || s !== r.spot))
    const other = this.rivals.find((o) => o !== r && o.spot === to)
    // Somebody is down there already: they change places. One who can be seen stays.
    if (to === r.spot || (other && (other.doing !== "hidden" || other.up > 0.2))) return
    if (other) Object.assign(other, { spot: r.spot, here: 0 })
    r.spot = to
    r.here = 0
  }
  private lobAt(r: Rival, i: number): void {
    const s = SPOTS[r.spot]
    const from = { x: s.x - 3, y: s.y + 6 + (r.kind.tall - 1) * Math.max(0.6, r.up) }
    // High enough to go over a throw of the child's, and with time to see it and get down: more in the gentle yards.
    const slow = 1.42 - 0.22 * Math.max(0, Math.min(1, this.setup.level * 1.6))
    const miss = Math.max(1.2, 7 - 5.5 * this.setup.level) * r.kind.wild
    const to = { x: CHILD_X + this.mind.range(-miss, miss), y: 11 + this.mind.range(-miss, miss) * 0.4 }
    this.launch(false, i, from, lob(from, to, r.kind.air * slow, this.wind), r.kind.size)
  }

  private land(r: Rival, i: number, how: "ball" | "splash" | "bough", b: { x: number; y: number; size: Size; hiding: boolean; long: boolean; tossed: boolean }): void {
    // One who is still shaking it off is not hit again.
    if (r.doing === "snowy") return
    this.score += 1
    this.streak += 1
    this.thuds = Math.max(0, this.thuds - 1)
    r.hits += 1
    r.here += 1
    this.to(r, "snowy", 1.7)
    this.log.push({ kind: "hit", who: i, how, x: b.x, y: b.y, size: b.size, hiding: b.hiding, long: b.long, tossed: b.tossed, far: SPOTS[r.spot].x })
  }

  /** One snowball, or the whole of one that met somebody still laughing. */
  private giveBack(b: Ball, n = 1): void {
    if (b.by !== -1 || this.paid === b.from) return
    this.pile = Math.min(PILE.most, this.pile + n)
    this.paid = b.from
  }
  private flights(): void {
    for (const b of this.balls) {
      fly(b)
      b.t += DT
      b.top = Math.max(b.top, b.y)
    }
    for (const b of [...this.balls]) if (b.opens && b.vy <= 0) {
      this.balls.splice(this.balls.indexOf(b), 1)
      for (const k of OPENS) this.balls.push({ ...b, id: ++this.ids, opens: false, size: 1, vx: b.vx * k })
      this.log.push({ kind: "opens", x: b.x, y: b.y })
    }
    const gone = new Set<Ball>()
    for (const b of this.balls) {
      if (gone.has(b)) continue
      const r = RADIUS[b.size]
      if (b.mine) {
        const other = this.balls.find((o) => !o.mine && !gone.has(o) && Math.hypot(o.x - b.x, o.y - b.y) < CLASH)
        if (other) {
          // Theirs is burst, and the child's flies on: an aim that was true stays true.
          gone.add(other)
          this.log.push({ kind: "clash", x: (b.x + other.x) / 2, y: (b.y + other.y) / 2 })
        }
        if (this.sled?.parcel && Math.abs(b.x - this.sled.x) < 6 + r && Math.abs(b.y - RIDGE_Y - 4) < 5 + r) {
          this.sled.parcel = false
          this.parcels += 1
          gone.add(b)
          this.log.push({ kind: "parcel", x: this.sled.x, y: RIDGE_Y + 4 })
          continue
        }
        if (this.snow >= 1 && this.inBough(b.x, b.y, r)) {
          this.snow = 0
          this.heap = { y: SPOTS[1].y + BOUGH.up - 3, vy: 0 }
          gone.add(b)
          this.log.push({ kind: "bough", x: b.x, y: b.y })
          continue
        }
        const at = this.rivals.findIndex((o) => {
          const body = bodyOf(o)
          // Behind a wall is safe over there too, while it stands: the biggest ball only knocks it down, and then they can be reached.
          return (o.up > 0.4 || o.wall < 0.7) && meets(b, r, body)
        })
        if (at >= 0) {
          const o = this.rivals[at] as Rival
          gone.add(b)
          // Snow on snow: they are still shaking off the last one. It stops there all the same.
          if (o.doing === "snowy") {
            this.log.push({ kind: "puff", on: "wall", x: b.x, y: b.y, size: b.size, mine: true, near: false })
            this.giveBack(b, costOf(b.size))
            continue
          }
          this.land(o, at, "ball", { x: b.x, y: b.y, size: b.size, hiding: o.up < 0.3, long: b.t > 1.7, tossed: b.tossed })
          // Snow that found somebody is no loss: only a miss empties the pile.
          // One throw gives one back, however many it found.
          this.giveBack(b)
          if (b.by === -1 && this.setup.ally && this.allyRests <= 0) this.allyIn = 0.3
          if (b.size === 3) this.splash(b, at)
          continue
        }
        const down = b.size === 3 ? this.rivals.findIndex((o) => meets(b, r, bodyOf(o))) : -1
        const on = down >= 0 ? down : this.rests(b.x, b.y, r)
        if (on === null) continue
        gone.add(b)
        if (b.kind) this.giveBack(b, costOf(b.size))
        const near = this.rivals.some((o) => o.up > 0.6 && Math.abs(b.x - SPOTS[o.spot].x) < 9 && Math.abs(b.y - bodyOf(o).y) < 12)
        // One that came near somebody is followed up by the friend on this side.
        if (b.by === -1 && near && this.setup.ally && this.allyRests <= 0) this.allyIn = 0.3
        // Snow on a wall with nobody up there: they hear it, and keep their heads down; longer for each one more.
        if (b.by === -1 && b.id === b.from && !near && !b.met) {
          this.thuds += 1
          const quiet = Math.min(7, 1 + 1.5 * this.thuds)
          for (const o of this.rivals) if (o.doing === "hidden") o.left = Math.max(o.left, quiet * this.mind.range(0.9, 1.2))
          if (this.thuds === 2) this.log.push({ kind: "quiet", who: this.nearest(b) })
        }
        this.log.push({ kind: "puff", on: on === "ground" ? "ground" : "wall", x: b.x, y: b.y, size: b.size, mine: true, near })
        if (typeof on === "number" && b.size === 3) {
          ;(this.rivals[on] as Rival).wall = 0.35
          this.log.push({ kind: "crumble", who: on })
          this.splash(b, -1)
        }
        continue
      }
      // Theirs. Down behind the wall is safe, always.
      // Leaning back to throw, a child is a smaller mark.
      const wide = this.packing && this.packed > 0.08 ? 0.5 : 5
      const close = Math.hypot(b.x - CHILD_X, (b.y - 11) * 0.85) < wide + r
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
        // Whoever threw it comes up to see.
        const by = this.rivals[b.by]
        if (by && (by.doing === "hidden" || by.doing === "thrown") && !this.rivals.some((o) => o !== by && there(o))) this.to(by, "looking", 2.4 - 0.7 * Math.max(0, this.setup.level))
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
      if (i !== but && r.up > 0.4 && Math.hypot(b.x - body.x, b.y - body.y) < 11.5) this.land(r, i, "splash", { x: body.x, y: body.y, size: 3, hiding: r.up < 0.3, long: false, tossed: b.tossed })
    }
  }
}
