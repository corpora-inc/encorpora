// How an acorn rolls. Pure and in equal steps: the same hole, the same place,
// the same shot at the same tick give the same path, every time. No screen, no
// clock, no chance.
//
// Lengths are in course units: a hole is 100 wide and 150 long, however it is
// drawn. A step is short enough that the acorn moves less than its own radius
// at full speed, so nothing it meets can be jumped through.

export const W = 100
export const L = 150
export const HZ = 120
const DT = 1 / HZ
/** The acorn. */
export const R = 3
export const FULL = 230
const SOFTEST = 26
/** What a bank gives back. The angle out is exactly the angle in. */
export const BANK = 0.84
const GRASS = 44
const SAND = 330
const AIR = 0.5
/** After this many steps every current dies down and the ground holds: nothing rolls for ever. */
export const LATE = 11 * HZ
export const HOP_TICKS = Math.round(0.62 * HZ)

export type Spot = readonly [x: number, y: number]
export type Seg = readonly [x1: number, y1: number, x2: number, y2: number]
export type Post = { readonly kind: "stone" | "toadstool"; readonly x: number; readonly y: number; readonly r: number }
export type Sand = { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number }
/** Moving water, a rectangle: it carries at `fx`, `fy` a second. */
export type Stream = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly fx: number; readonly fy: number }
/** A leaf that turns and takes the acorn round with it. */
export type Lily = { readonly x: number; readonly y: number; readonly r: number; readonly spin: number }
export type Frog = { readonly x: number; readonly y: number; readonly tx: number; readonly ty: number }
/** The mill lifts its gate and lets it down: open for `open` of every `period` ticks. */
export type Gate = { readonly at: Seg; readonly period: number; readonly open: number; readonly phase: number }
export type Hole = {
  readonly seed: number
  /** The middles of the cells from the tee to the cup: where a person would aim. */
  readonly way: readonly Spot[]
  readonly cells: readonly (readonly [x: number, y: number, w: number, h: number])[]
  readonly tee: Spot
  readonly cup: Spot
  readonly walls: readonly Seg[]
  /** The slanted banks among `walls`, each with the corner behind it. */
  readonly slants: readonly { readonly at: Seg; readonly x: number; readonly y: number }[]
  readonly posts: readonly Post[]
  readonly sand: readonly Sand[]
  readonly streams: readonly Stream[]
  readonly lilies: readonly Lily[]
  readonly frogs: readonly Frog[]
  readonly gates: readonly Gate[]
  /** What must be done before the cup opens: lanterns to roll through, small cups to go into. In the order of the way. */
  readonly stops: readonly Stop[]
  /** Where the child may lay one log, before the first stroke. */
  readonly logs: readonly Seg[]
}
export type Stop = { readonly kind: "lamp" | "cup"; readonly x: number; readonly y: number; /** Its cell on the way. */ readonly i: number }
export const LAMP_R = 5
/** All of them done, a bit each. */
export const allDone = (hole: Hole): number => (1 << hole.stops.length) - 1
/** With the child's log laid; -1: none. */
export const withLog = (hole: Hole, log: number): Hole => {
  const at = hole.logs[log]
  return at ? { ...hole, walls: [...hole.walls, at] } : hole
}
export type Shot = { /** Radians: 0 to the right, a quarter turn is down. */ readonly angle: number; /** 0 to 1. */ readonly power: number }
export type HappeningKind = "bank" | "stone" | "toadstool" | "gate" | "sand" | "stream" | "lily" | "hop" | "land" | "over" | "cup" | "lamp" | "small" | "rest"
export type Happening = { readonly kind: HappeningKind; readonly x: number; readonly y: number; /** 0 to 1. */ readonly hard: number }
type Tell = ((what: Happening) => void) | null

/** Sine by sums and products only: the same on every device, as an engine's own need not be. */
export function sin(a: number): number {
  let x = a % (2 * Math.PI)
  if (x > Math.PI) x -= 2 * Math.PI
  else if (x < -Math.PI) x += 2 * Math.PI
  if (x > Math.PI / 2) x = Math.PI - x
  else if (x < -Math.PI / 2) x = -Math.PI - x
  const q = x * x
  return x * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - (q / 110) * (1 - q / 156))))))
}
export const cos = (a: number): number => sin(a + Math.PI / 2)
/** The natural logarithm, by sums and products only. */
export function ln(x: number): number {
  let k = 0
  let m = x
  for (; m >= 2; k++) m /= 2
  for (; m < 1; k--) m *= 2
  const y = (m - 1) / (m + 1)
  const q = y * y
  let sum = 0
  for (let n = 23; n >= 1; n -= 2) sum = sum * q + 1 / n
  return 2 * y * sum + k * Math.LN2
}
/** The way to `x`, `y`, by sums, products and roots only. */
export function toward(y: number, x: number): number {
  const [ax, ay] = [Math.abs(x), Math.abs(y)]
  if (ax === 0 && ay === 0) return 0
  let a = Math.min(ax, ay) / Math.max(ax, ay)
  let more = 0
  if (a > 0.268) {
    const root = Math.sqrt(3)
    a = (root * a - 1) / (root + a)
    more = Math.PI / 6
  }
  const q = a * a
  let sum = 0
  for (let n = 23; n >= 1; n -= 2) sum = 1 / n - sum * q
  let angle = a * sum + more
  if (ay > ax) angle = Math.PI / 2 - angle
  if (x < 0) angle = Math.PI - angle
  return y < 0 ? -angle : angle
}
export const size = (x: number, y: number): number => Math.sqrt(x * x + y * y)

export const speedOf = (power: number): number => SOFTEST + (FULL - SOFTEST) * Math.max(0, Math.min(1, power))
/** How far a shot rolls on grass with nothing in its way. */
export function reach(power: number): number {
  const v = speedOf(power)
  return v / AIR - (GRASS / AIR ** 2) * ln(1 + (AIR * v) / GRASS)
}
/** The power that rolls so far. */
export function powerFor(distance: number): number {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    if (reach(mid) < distance) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** 1 is lifted right up, 0 is down; it stops an acorn below a half. */
export function gateUp(g: Gate, tick: number): number {
  const t = (((tick + g.phase) % g.period) + g.period) % g.period
  const slow = 0.1 * g.period
  if (t < slow) return t / slow
  if (t < g.open) return 1
  if (t < g.open + slow) return 1 - (t - g.open) / slow
  return 0
}
export const gateShut = (g: Gate, tick: number): boolean => gateUp(g, tick) < 0.5

export const inSand = (s: Sand, x: number, y: number): boolean => ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2 < 1
export const inStream = (s: Stream, x: number, y: number): boolean => x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h

/** One stroke, from the hit to where it lies. */
export class Roll {
  x: number
  y: number
  vx: number
  vy: number
  /** The world's own time: the gates keep it. */
  tick: number
  age = 0
  done = false
  holed = false
  /** In a frog's hop: how much of it is over, else -1. */
  hop = -1
  bounces = 0
  /** The way rolled. */
  far = 0
  /** Which stops are done, a bit each. */
  did: number
  readonly hole: Hole
  /** How much kinder the cup is, 0 to 3. */
  readonly ease: number
  private frog: Frog | null = null
  /** It has had its ride on a frog. */
  hopped = false
  private from: Spot = [0, 0]
  private anchor: Spot
  private under = 0
  private over = false

  constructor(hole: Hole, from: Spot, shot: Shot, tick: number, ease = 0, did = 0) {
    this.did = did
    this.hole = hole
    this.x = from[0]
    this.y = from[1]
    const v = speedOf(shot.power)
    this.vx = cos(shot.angle) * v
    this.vy = sin(shot.angle) * v
    this.tick = tick
    this.ease = ease
    this.anchor = from
  }
  get speed(): number {
    return size(this.vx, this.vy)
  }

  step(tell: Tell = null): void {
    if (this.done) return
    const { hole } = this
    this.tick += 1
    this.age += 1
    if (this.frog) {
      this.fly(this.frog, tell)
      return
    }
    const carried = this.ground(tell)
    // The cup draws in what is already nearly there.
    const goal = this.did === allDone(hole) ? hole.cup : this.small()
    const [cx, cy] = goal ?? [-99, -99]
    const cd = size(cx - this.x, cy - this.y)
    const mouth = 4.4 + this.ease * 0.7
    const near = cd < mouth + 4.5 && this.speed < 75
    if (near && cd > 0.01) {
      this.vx += ((cx - this.x) / cd) * 130 * DT
      this.vy += ((cy - this.y) / cd) * 130 * DT
    }
    this.x += this.vx * DT
    this.y += this.vy * DT
    this.far += this.speed * DT

    for (const w of hole.walls) this.bank(w, "bank", tell)
    for (const g of hole.gates) if (gateShut(g, this.tick)) this.bank(g.at, "gate", tell)
    for (const p of hole.posts) {
      const d = size(this.x - p.x, this.y - p.y)
      if (d < p.r + R) this.meet(d > 1e-6 ? (this.x - p.x) / d : 1, d > 1e-6 ? (this.y - p.y) / d : 0, p.r + R - d, p.kind === "toadstool" ? 1.12 : BANK, p.kind, tell)
    }
    // A frog hops it on, once in a stroke.
    if (!this.hopped) {
      for (const f of hole.frogs) {
        if (size(f.x - this.x, f.y - this.y) >= R + 5) continue
        this.frog = f
        this.hopped = true
        this.hop = 0
        this.from = [this.x, this.y]
        tell?.({ kind: "hop", x: f.x, y: f.y, hard: 0.6 })
        return
      }
    }
    hole.stops.forEach((s, i) => {
      if (s.kind !== "lamp" || this.did & (1 << i) || size(s.x - this.x, s.y - this.y) > R + LAMP_R) return
      this.did |= 1 << i
      tell?.({ kind: "lamp", x: s.x, y: s.y, hard: 0.5 })
    })
    if (goal && size(cx - this.x, cy - this.y) < mouth) {
      if (this.speed < 112 + this.ease * 26) {
        const small = hole.stops.findIndex((s) => s.x === cx && s.y === cy)
        if (small >= 0) this.did |= 1 << small
        else this.holed = true
        this.done = true
        const hard = this.speed / FULL
        this.x = cx
        this.y = cy
        this.vx = this.vy = 0
        tell?.({ kind: small >= 0 ? "small" : "cup", x: cx, y: cy, hard })
        return
      }
      if (!this.over) tell?.({ kind: "over", x: cx, y: cy, hard: 1 })
      this.over = true
    } else this.over = false
    // At rest; or held against a bank by the water, which is the same.
    if (this.speed < 2.5 && !carried && !near) this.done = true
    if (this.age % 48 === 0) {
      if (size(this.x - this.anchor[0], this.y - this.anchor[1]) < 1) this.done = true
      this.anchor = [this.x, this.y]
    }
    if (this.done) {
      this.vx = this.vy = 0
      tell?.({ kind: "rest", x: this.x, y: this.y, hard: 0 })
    }
  }
  /** The small cup it is over or near, if that is still to do. */
  private small(): Spot | null {
    for (const [i, s] of this.hole.stops.entries()) if (s.kind === "cup" && !(this.did & (1 << i)) && size(s.x - this.x, s.y - this.y) < 12) return [s.x, s.y]
    return null
  }
  private fly(frog: Frog, tell: Tell): void {
    this.hop = Math.min(1, this.hop + 1 / HOP_TICKS)
    const dx = frog.tx - this.from[0]
    const dy = frog.ty - this.from[1]
    this.x = this.from[0] + dx * this.hop
    this.y = this.from[1] + dy * this.hop
    if (this.hop < 1) return
    const d = size(dx, dy) || 1
    this.vx = (dx / d) * 24
    this.vy = (dy / d) * 24
    this.frog = null
    this.hop = -1
    tell?.({ kind: "land", x: this.x, y: this.y, hard: 0.5 })
  }
  /** What is under it: grass, sand, water, a leaf. True: water has it. */
  private ground(tell: Tell): boolean {
    let hold = GRASS
    let under = 0
    for (const s of this.hole.sand) if (inSand(s, this.x, this.y)) {
      hold = SAND
      under |= 1
    }
    if (this.age > LATE) hold += 200
    else {
      for (const s of this.hole.streams) if (inStream(s, this.x, this.y)) {
        this.vx += (s.fx - this.vx) * 2.6 * DT
        this.vy += (s.fy - this.vy) * 2.6 * DT
        hold = 0
        under |= 2
      }
      for (const l of this.hole.lilies) {
        const dx = this.x - l.x
        const dy = this.y - l.y
        if (dx * dx + dy * dy >= l.r * l.r) continue
        const c = cos(l.spin * DT)
        const s = sin(l.spin * DT)
        this.x = l.x + dx * c - dy * s
        this.y = l.y + dx * s + dy * c
        const { vx, vy } = this
        this.vx = vx * c - vy * s
        this.vy = vx * s + vy * c
        under |= 4
      }
    }
    const fresh = under & ~this.under
    this.under = under
    if (tell && fresh) tell({ kind: fresh & 1 ? "sand" : fresh & 2 ? "stream" : "lily", x: this.x, y: this.y, hard: this.speed / FULL })
    const v = this.speed
    const kept = v > 0 ? Math.max(0, v - (hold + AIR * v) * DT) / v : 0
    this.vx *= kept
    this.vy *= kept
    return (under & 2) !== 0
  }
  private bank(w: Seg, kind: "bank" | "gate", tell: Tell): void {
    const ex = w[2] - w[0]
    const ey = w[3] - w[1]
    const t = Math.max(0, Math.min(1, ((this.x - w[0]) * ex + (this.y - w[1]) * ey) / (ex * ex + ey * ey)))
    const dx = this.x - (w[0] + ex * t)
    const dy = this.y - (w[1] + ey * t)
    const d = size(dx, dy)
    if (d < R) this.meet(d > 1e-6 ? dx / d : 0, d > 1e-6 ? dy / d : 1, R - d, BANK, kind, tell)
  }
  /** Off a thing whose face looks along `nx`, `ny`. */
  private meet(nx: number, ny: number, deep: number, back: number, kind: HappeningKind, tell: Tell): void {
    this.x += nx * deep
    this.y += ny * deep
    const into = this.vx * nx + this.vy * ny
    if (into >= 0) return
    const top = Math.min(FULL / Math.max(1, this.speed), back)
    this.vx = (this.vx - 2 * into * nx) * top
    this.vy = (this.vy - 2 * into * ny) * top
    // Leaning on a bank is not a bounce.
    if (into > -4) return
    this.bounces += 1
    tell?.({ kind, x: this.x - nx * R, y: this.y - ny * R, hard: Math.min(1, -into / FULL) })
  }
}

/** Where a stroke ends. */
export function play(hole: Hole, from: Spot, shot: Shot, tick: number, ease = 0, did = 0): Roll {
  const roll = new Roll(hole, from, shot, tick, ease, did)
  while (!roll.done) roll.step()
  return roll
}

/** What is shown while aiming: the way to the first bounce, and a little beyond. It is the very same roll. */
export function foresee(hole: Hole, from: Spot, shot: Shot, tick: number, ease = 0, did = 0, gap = 6, beyond = 24): readonly Spot[] {
  const roll = new Roll(hole, from, shot, tick, ease, did)
  const dots: Spot[] = []
  let next = gap
  let end = Number.POSITIVE_INFINITY
  while (!roll.done && roll.far < end) {
    roll.step()
    if (roll.hop >= 0) break
    if (roll.bounces > 0 && end === Number.POSITIVE_INFINITY) end = roll.far + beyond
    if (roll.far < next) continue
    dots.push([roll.x, roll.y])
    next += gap
  }
  return dots
}
