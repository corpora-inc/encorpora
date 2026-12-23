// The jar's physics: round bodies, written for this game and small enough to
// read in one sitting.
//
// It is position-based with small substeps (Macklin et al., "Small Steps in
// Physics Simulation", 2019): each substep moves every body by its velocity,
// pushes apart whatever overlaps (heavier bodies move less), keeps every body
// on the inner side of each wall's line, and then reads the velocity back
// from how far each body really moved. A last pass per contact adds friction
// and a little bounce from the speed the bodies met at. Substeps this small
// (8 per 120 Hz tick) stack tall piles without jitter, and no body moves more
// than a sliver of the smallest radius in one substep, so nothing tunnels.
//
// Deterministic: a fixed step, a fixed order (bodies sorted by their left
// edge, ties by id), and only +, -, *, / and sqrt in the solver, so the same
// seed gives the same run, which the tests replay.

import type { Bumper, Jar } from "./jars.ts"

export const TICK_HZ = 120
export const SUBSTEPS = 8
/** No body moves faster than this (jar units a second): a sliver per substep. */
export const MAX_SPEED = 34
/** Two bodies this near count as touching, for a merge: a hair apart is together. */
const TOUCH_GAP = 0.02
/** Overlap pushed out this fast at most: a body that grows nudges, never flings. */
const MAX_SEPARATION = 3.2
/** Below this closing speed, contacts do not bounce: resting piles stay still. */
const BOUNCE_FLOOR = 1.4
/** Below this sliding speed, friction grips as if this coefficient. */
const STATIC_BELOW = 0.3
const STATIC_MU = 1
/** Ticks nearly still before a body holds still, and how hard it holds. */
const REST_TICKS = 18
const REST_DAMP = 0.6
/** Ticks at rest before a body sleeps; how far a push must move it to wake it. */
const SLEEP_TICKS = 48
const WAKE_MOVE = 0.004
/** Air: a little damping so motion settles. */
const AIR = 0.25

export type Body = {
  readonly id: number
  /** The creature's kind; -1 for a power. */
  tier: number
  x: number
  y: number
  vx: number
  vy: number
  /** Position at the start of the substep. */
  px: number
  py: number
  /** Radius now; it grows toward `target` after a merge. */
  r: number
  target: number
  /** Inverse mass (heavier: smaller). */
  w: number
  /** Ticks since it entered the jar. */
  age: number
  /** Contacts this tick, and the hardest hit (closing speed) since last read. */
  touching: number
  hit: number
  hitNx: number
  hitNy: number
  /** Visual roll (radians); the body is a ball, this is how far it has turned. */
  angle: number
  /** Ticks it has been nearly still. */
  still: number
  /** Gone (merged, popped): removed at the end of the tick. */
  dead: boolean
  /**
   * Asleep: at rest long enough that gravity is left out, so a settled pile
   * stands perfectly still. Anything that pushes it more than a hair, or a
   * change below it (`wakeAll`), wakes it.
   */
  asleep: boolean
  /** How far contacts pushed it this tick while asleep. */
  moved: number
}

export type Contact = {
  a: Body | null
  b: Body
  nx: number
  ny: number
  /** Closing speed before the positions were solved (negative: closing). */
  vn0: number
  /** How far the solver pushed along the normal. */
  push: number
  /** A bumper was hit. */
  bumper: boolean
}

export type BodyContact = { a: Body; b: Body }

export class Physics {
  readonly bodies: Body[] = []
  readonly jar: Jar
  /** Gravity's direction and size, jar units a second squared (changes as a jar rocks or a gust blows). */
  gx = 0
  gy: number
  bounce: number
  friction: number
  /** Bodies may sleep (not while the jar rocks or a gust blows). */
  canSleep = true
  private nextId = 1
  private readonly contacts: Contact[] = []
  private readonly pool: Contact[] = []
  /** Pairs of bodies touching at the end of the last tick, for merges. */
  readonly touches: BodyContact[] = []

  constructor(jar: Jar) {
    this.jar = jar
    this.gy = jar.gravity
    this.bounce = jar.bounce
    this.friction = jar.friction
  }

  add(tier: number, x: number, y: number, r: number, vx = 0, vy = 0): Body {
    const body: Body = {
      id: this.nextId++,
      tier,
      x,
      y,
      vx,
      vy,
      px: x,
      py: y,
      r,
      target: r,
      w: 1 / (r * r),
      age: 0,
      touching: 0,
      hit: 0,
      hitNx: 0,
      hitNy: -1,
      angle: 0,
      still: 0,
      dead: false,
      asleep: false,
      moved: 0,
    }
    this.bodies.push(body)
    return body
  }

  /** Make a body heavier or lighter to match a new radius. */
  setRadius(body: Body, target: number, now = false): void {
    this.wake(body)
    body.target = target
    if (now) body.r = target
    body.w = 1 / (target * target)
  }

  /** One fixed tick: substeps, then the touching pairs. */
  step(): void {
    const dt = 1 / TICK_HZ
    const h = dt / SUBSTEPS
    const bodies = this.bodies
    for (const b of bodies) {
      b.touching = 0
      if (b.r !== b.target) {
        const step = Math.max(0.012, Math.abs(b.target - b.r) * 0.18)
        b.r = b.r < b.target ? Math.min(b.target, b.r + step) : Math.max(b.target, b.r - step)
      }
    }
    const damp = 1 - (this.jar.air ?? AIR) * h
    for (let s = 0; s < SUBSTEPS; s++) {
      this.releaseContacts()
      for (const b of bodies) {
        b.px = b.x
        b.py = b.y
        if (b.asleep) {
          b.vx = 0
          b.vy = 0
          continue
        }
        b.vx = (b.vx + this.gx * h) * damp
        b.vy = (b.vy + this.gy * h) * damp
        const speed2 = b.vx * b.vx + b.vy * b.vy
        if (speed2 > MAX_SPEED * MAX_SPEED) {
          const k = MAX_SPEED / Math.sqrt(speed2)
          b.vx *= k
          b.vy *= k
        }
        b.x += b.vx * h
        b.y += b.vy * h
      }
      this.sortByLeft()
      this.solveBumpers(this.jar.bumpers, false)
      this.solvePairs(s === SUBSTEPS - 1)
      this.solveBumpers(this.jar.bumpers, true)
      this.solveWalls()
      for (const b of bodies) {
        if (b.asleep) {
          b.moved += Math.abs(b.x - b.px) + Math.abs(b.y - b.py)
          b.vx = 0
          b.vy = 0
          continue
        }
        b.vx = (b.x - b.px) / h
        b.vy = (b.y - b.py) / h
      }
      this.solveVelocities(h)
    }
    for (const b of bodies) {
      b.age += 1
      const speed = Math.abs(b.vx) + Math.abs(b.vy)
      if (b.asleep) {
        // Pushed by something awake: wake, and fall or roll as it should.
        if (b.moved > WAKE_MOVE) this.wake(b)
        b.moved = 0
      } else {
        b.still = speed < 0.35 && b.touching > 0 ? b.still + 1 : 0
        // At rest, a body holds still (static friction, in effect).
        if (b.still > REST_TICKS) {
          b.vx *= REST_DAMP
          b.vy *= REST_DAMP
        }
        if (b.still > SLEEP_TICKS && this.canSleep) {
          b.asleep = true
          b.vx = 0
          b.vy = 0
          b.moved = 0
        }
      }
      // A ball rolls: its turn follows the way it moves, as if on the ground below it.
      // At rest a creature wobbles back upright, like a toy with a round bottom.
      if (b.touching > 0) b.angle += (b.vx * dt) / b.r
      else b.angle += (b.vx * dt) / b.r / 3
      if (b.still > REST_TICKS || b.asleep) b.angle *= 0.94
      if (b.angle > Math.PI) b.angle -= Math.PI * 2
      else if (b.angle < -Math.PI) b.angle += Math.PI * 2
    }
  }

  wake(b: Body): void {
    b.asleep = false
    b.still = 0
    b.moved = 0
  }

  /** Wake every body: something under them changed (a merge, a pop, a gust). */
  wakeAll(): void {
    for (const b of this.bodies) if (b.asleep) this.wake(b)
  }

  /** Remove the dead. */
  sweep(): void {
    let j = 0
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i] as Body
      if (!b.dead) this.bodies[j++] = b
    }
    this.bodies.length = j
  }

  /** A push outward from a point: a merge's pop, a dragon's roar. */
  blast(x: number, y: number, radius: number, speed: number, skip: Body | null = null): void {
    for (const b of this.bodies) {
      if (b === skip || b.dead) continue
      this.wake(b)
      const dx = b.x - x
      const dy = b.y - y
      const d = Math.sqrt(dx * dx + dy * dy)
      const reach = radius + b.r
      if (d >= reach || d < 1e-6) continue
      const k = (speed * (1 - d / reach)) / Math.sqrt(b.r)
      b.vx += (dx / d) * k
      b.vy += (dy / d) * k - k * 0.35
    }
  }

  private contact(): Contact {
    const c = this.pool.pop() ?? { a: null, b: null as unknown as Body, nx: 0, ny: 0, vn0: 0, push: 0, bumper: false }
    this.contacts.push(c)
    return c
  }

  private releaseContacts(): void {
    for (const c of this.contacts) this.pool.push(c)
    this.contacts.length = 0
  }

  /** Insertion sort by left edge: the order barely changes tick to tick. */
  private sortByLeft(): void {
    const a = this.bodies
    for (let i = 1; i < a.length; i++) {
      const item = a[i] as Body
      const key = item.x - item.r
      let j = i - 1
      while (j >= 0) {
        const o = a[j] as Body
        const ok = o.x - o.r
        if (ok < key || (ok === key && o.id < item.id)) break
        a[j + 1] = o
        j--
      }
      a[j + 1] = item
    }
  }

  private solvePairs(last: boolean): void {
    const a = this.bodies
    if (last) this.touches.length = 0
    for (let i = 0; i < a.length; i++) {
      const p = a[i] as Body
      // As far right as a neighbour can start and still count as touching.
      const right = p.x + p.r + TOUCH_GAP
      for (let j = i + 1; j < a.length; j++) {
        const q = a[j] as Body
        if (q.x - q.r > right) break
        const dx = q.x - p.x
        const dy = q.y - p.y
        const reach = p.r + q.r
        const d2 = dx * dx + dy * dy
        if (d2 >= reach * reach) {
          // Near enough to call touching for a merge (a hair apart counts).
          if (last && d2 < (reach + TOUCH_GAP) * (reach + TOUCH_GAP)) this.touches.push({ a: p, b: q })
          continue
        }
        let d = Math.sqrt(d2)
        let nx: number
        let ny: number
        if (d > 1e-9) {
          nx = dx / d
          ny = dy / d
        } else {
          // Exactly on top of each other: the lower id goes up.
          nx = 0
          ny = 1
          d = 0
        }
        const depth = reach - d
        const sum = p.w + q.w
        const push = depth / sum
        p.x -= nx * push * p.w
        p.y -= ny * push * p.w
        q.x += nx * push * q.w
        q.y += ny * push * q.w
        p.touching++
        q.touching++
        const c = this.contact()
        c.a = p
        c.b = q
        c.nx = nx
        c.ny = ny
        c.vn0 = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny
        c.push = depth
        c.bumper = false
        if (last) this.touches.push({ a: p, b: q })
      }
    }
  }

  private solveBumpers(bumpers: readonly Bumper[], record: boolean): void {
    if (bumpers.length === 0) return
    for (const b of this.bodies) {
      for (const k of bumpers) {
        const dx = b.x - k.x
        const dy = b.y - k.y
        const reach = b.r + k.r
        const d2 = dx * dx + dy * dy
        if (d2 >= reach * reach) continue
        const d = Math.sqrt(d2)
        const nx = d > 1e-9 ? dx / d : 0
        const ny = d > 1e-9 ? dy / d : -1
        const depth = reach - d
        b.x += nx * depth
        b.y += ny * depth
        if (!record) continue
        b.touching++
        const c = this.contact()
        c.a = null
        c.b = b
        c.nx = nx
        c.ny = ny
        c.vn0 = b.vx * nx + b.vy * ny
        c.push = depth
        c.bumper = true
      }
    }
  }

  private solveWalls(): void {
    const planes = this.jar.planes
    for (const b of this.bodies) {
      for (const p of planes) {
        const dist = p.nx * b.x + p.ny * b.y - p.d - b.r
        if (dist >= 0) continue
        b.x -= p.nx * dist
        b.y -= p.ny * dist
        b.touching++
        const c = this.contact()
        c.a = null
        c.b = b
        c.nx = p.nx
        c.ny = p.ny
        c.vn0 = b.vx * p.nx + b.vy * p.ny
        c.push = -dist
        c.bumper = false
      }
    }
  }

  /** Friction, bounce, and a cap on how fast an overlap may push bodies apart. */
  private solveVelocities(h: number): void {
    const mu = this.friction
    for (const c of this.contacts) {
      const a = c.a
      const b = c.b
      const wa = a ? a.w : 0
      const wb = b.w
      const sum = wa + wb
      const rvx = b.vx - (a ? a.vx : 0)
      const rvy = b.vy - (a ? a.vy : 0)
      const vn = rvx * c.nx + rvy * c.ny
      const tx = rvx - vn * c.nx
      const ty = rvy - vn * c.ny
      const vt = Math.sqrt(tx * tx + ty * ty)
      let dvx = 0
      let dvy = 0
      // Friction: the push along the normal is the normal force over the substep.
      if (vt > 1e-9) {
        // Slow sliding grips harder than fast (static friction): piles stand.
        const cut = Math.min(vt, ((vt < STATIC_BELOW ? STATIC_MU : mu) * c.push) / h)
        dvx -= (tx / vt) * cut
        dvy -= (ty / vt) * cut
      }
      // Bounce from the speed they met at; resting contacts do not bounce.
      const e = c.bumper ? 1.15 : this.bounce
      let target = c.vn0 < -BOUNCE_FLOOR ? -e * c.vn0 : 0
      if (c.bumper && c.vn0 < -BOUNCE_FLOOR) target = Math.max(target, 6)
      if (vn < target) {
        dvx += c.nx * (target - vn)
        dvy += c.ny * (target - vn)
      } else if (vn > Math.max(target, MAX_SEPARATION)) {
        const cut = vn - Math.max(target, MAX_SEPARATION)
        dvx -= c.nx * cut
        dvy -= c.ny * cut
      }
      // The hardest hit, for squash and sound.
      const closing = -c.vn0
      if (closing > b.hit) {
        b.hit = closing
        b.hitNx = -c.nx
        b.hitNy = -c.ny
      }
      if (a && closing > a.hit) {
        a.hit = closing
        a.hitNx = c.nx
        a.hitNy = c.ny
      }
      if (dvx === 0 && dvy === 0) continue
      const kb = wb / sum
      b.vx += dvx * kb
      b.vy += dvy * kb
      if (a) {
        const ka = wa / sum
        a.vx -= dvx * ka
        a.vy -= dvy * ka
      }
    }
  }
}
