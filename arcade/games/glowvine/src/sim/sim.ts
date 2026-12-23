// One button, one little puffling, one vine. Hold: the vine catches the
// bloom that glows and Bobbin swings. Let go: Bobbin flies. This is the whole
// physics: no DOM, no randomness, a fixed tick.
//
// The swing is position-based: each tick Bobbin moves freely, then the vine
// (never longer than when it caught) pulls Bobbin back onto its circle, and the
// velocity is what the move turned out to be. So the vine is a real rope: slack
// when Bobbin flies inward, taut when Bobbin swings out, carried along when its
// bloom drifts.
//
// Three kindnesses make it feel good rather than fair:
//   * Catching keeps speed. Whatever of Bobbin's speed pointed away from the
//     bloom (and would be lost to the jolt) is mostly turned along the swing.
//   * Bobbin pumps. Below the bloom, Bobbin leans into the swing, so holding
//     on is never a dead end: the swing grows until Bobbin lets go.
//   * A sweet release. Letting go on the rise, heading up and forward, adds a
//     little push and a sparkle: the rhythm a child learns.
//
// And one thing makes it a swing rather than a button to hammer: a vine let go
// of before it has swung (`QUICK`) needs a moment to grow again (`REGROW`).
//
// A level is quietly kinder to a child who keeps falling from the same pad:
// every third fall, a mushroom grows where Bobbin sank, or the bramble that
// caught Bobbin falls asleep.

import { type Anchor, type Berry, type Cap, type Drop, type Hoop, moveX, moveY, type Perch, type Thorn, type World } from "./world.ts"

export const TICK_HZ = 120
export const DT = 1 / TICK_HZ

/** Gravity, m/s². */
export const GRAVITY = 22
/** How far the vine reaches. */
export const RANGE = 10.5
/** The shortest vine. */
export const LEN_MIN = 2.2
/** Bobbin's radius. */
export const HERO_R = 0.6
/** Of the speed lost to the jolt of catching, the share turned along the swing. */
export const KEEP = 0.8
/** Pumping: m/s² along the swing at the bottom of it. */
export const PUMP = 5
/** Bobbin's top speed. */
export const MAX_SPEED = 24
/** After it catches, the vine reels in to a comfortable length: a long throw pulls Bobbin up into the swing. */
export const REEL_TO = 6.5
export const REEL_SPEED = 9
/** A short throw still reels in a little: a snap of speed. */
export const REEL_SNAP = 0.6
/** Air drag, a share of speed per second. */
export const DRAG = 0.04
/** How near Bobbin comes to a moon drop to have it: it leaps the last bit. */
export const DROP_REACH = 1.9
/** While a child is learning to aim, a drop floats to meet Bobbin from as far as this at first... */
export const DROP_CALL = 3.6
/** ...less with each drop the child has, and from this many on not at all. */
export const CALLS_UNTIL = 12
/** How fast it comes. */
const DROP_FLOAT = 27
/** From how far a drop comes to a child who has `had` of them. */
export const callOf = (had: number): number => (had >= CALLS_UNTIL ? 0 : DROP_REACH + (DROP_CALL - DROP_REACH) * (1 - (had / CALLS_UNTIL) ** 2))
/**
 * Moon drops sleep. One swing this long, on one vine, wakes the garden's, for
 * good: a child who watches a swing out has them, a finger that only taps does not.
 */
export const WAKE = 0.8
/**
 * A sure hand need not swing so long. This many vines in a row, each further on
 * and caught as the button goes down, and then the button left up: the drops
 * ahead of that flight wake to it. A blind finger is soon down again.
 */
export const SURE = 2
/** So long into a flight with no press, in seconds, before a hand is known to be at rest. */
const SETTLE = 0.2
/** This soon after the press, in seconds. A finger that is mostly down drifts into reach; a hand that looks presses there. */
const AT_ONCE = 0.12
/** A snapdragon's throw wakes only a drop as near as this, in metres. */
const THROW_WAKES = 16
/** The hop off a perch. */
export const HOP_VX = 6
export const HOP_VY = 8.5
/** A sweet release: speed added, and the window it needs. */
export const SWEET_PUSH = 2.2
export const SWEET_MIN_DEG = 12
export const SWEET_MAX_DEG = 68
export const SWEET_MIN_SPEED = 8
/** The best of sweet releases: near the middle of the window, at speed. */
export const PERFECT_MIN_DEG = 26
export const PERFECT_MAX_DEG = 52
export const PERFECT_SPEED = 11
/** A vine let go of sooner than this never swung... */
export const QUICK = 0.24
/** ...and takes this long to grow again. */
export const REGROW = 0.5
/** A snapdragon: reels the vine in this long, then throws Bobbin on. */
export const FLING_HOLD = 0.3
export const FLING_VX = 13
export const FLING_VY = 11
/** An updraft: how hard it lifts, and the most it lifts to. */
export const DRAFT_LIFT = 46
export const DRAFT_TOP = 9.5
/** In moonlight, the share of gravity left. */
export const MOON_GRAVITY = 0.36
/** A ring of light: speed added along the way Bobbin flies, and the least forward speed after it. */
export const HOOP_PUSH = 3.5
export const HOOP_VX = 10
/** Falls from one pad between kindnesses. */
export const HELP_EVERY = 3
/** The mist: below this Bobbin is lost to it. */
export const MIST_Y = -0.5
/** A popped puff: held this long, then gone this long. */
export const PUFF_HOLD = 0.75
export const PUFF_REGROW = 3
/** Seconds between a pop and the respawn. */
export const POP_TIME = 0.75
/** A cap's bounce: restitution, and the least speed a cap sends Bobbin up with. */
export const BOUNCE = 0.9
export const BOUNCE_MIN = 11.5

export type Mode = "perch" | "air" | "swing" | "popped" | "fallen" | "done"

export type SimEvent =
  | { readonly k: "hop" }
  | { readonly k: "attach"; readonly a: Anchor; readonly chain: number }
  | { readonly k: "release"; readonly sweet: boolean; readonly perfect: boolean; /** Sweet releases in a row. */ readonly run: number; /** Degrees above level Bobbin flew off at. */ readonly deg: number }
  | { readonly k: "bounce"; readonly cap: Cap; readonly speed: number }
  | { readonly k: "bump" }
  | { readonly k: "berry"; readonly b: Berry; readonly combo: number }
  | { readonly k: "drop"; readonly d: Drop }
  | { readonly k: "wake"; readonly d: Drop }
  | { readonly k: "doze"; readonly d: Drop }
  | { readonly k: "puff"; readonly a: Anchor }
  | { readonly k: "fling"; readonly a: Anchor }
  | { readonly k: "hoop"; readonly h: Hoop }
  | { readonly k: "draft"; readonly x: number; readonly y: number }
  | { readonly k: "moon"; readonly x: number; readonly y: number }
  | { readonly k: "help"; readonly what: "cap" | "sleep"; readonly x: number; readonly y: number }
  | { readonly k: "pop"; readonly why: "thorn" | "mist"; readonly x: number; readonly y: number }
  | { readonly k: "checkpoint"; readonly p: Perch }
  | { readonly k: "respawn" }
  | { readonly k: "fallen" }
  | { readonly k: "finish" }

/** A course that grows as Bobbin goes: endless mode. */
export type Grower = {
  /** Make sure the world reaches `x`. */
  grow(world: World, x: number): void
  /** Forget what lies behind `x`. */
  prune(world: World, x: number): void
}

export type SimOptions = {
  /** Levels respawn at the last perch; endless stops at `fallen` and lets the game decide. */
  readonly respawn: boolean
  readonly grower?: Grower | null
  /** `false`: no kindness after falls. The solver tries thousands of falls in one world, and must leave it as it is. */
  readonly kind?: boolean
  /** From how far a moon drop floats to meet Bobbin (`callOf`). 0: it stays where it hangs. */
  readonly call?: number
}

export class Sim {
  readonly world: World
  readonly respawns: boolean
  private readonly grower: Grower | null
  private readonly kind: boolean
  readonly call: number

  tick = 0
  /** Seconds of world time: moving things follow it. */
  t = 0
  mode: Mode = "perch"
  x = 0
  y = 0
  vx = 0
  vy = 0
  anchor: Anchor | null = null
  /** The vine's length while swinging. */
  len = 0
  /** The length the vine reels in to. */
  private reelTo = 0
  /** Seconds since Bobbin last let go or hopped. */
  airTime = 0
  /** The tick a sleeping drop was last brushed: for the eye only. */
  private dozed = -1000
  /** Vines in a row, each caught at the first press since the last was let go of. */
  private sure = 0
  /** Seconds pressed in the air with nothing caught; and whether that was too long, or for nothing. */
  private reaching = 0
  private missed = false
  /** This flight began with a real swing: only to such a one does a moon drop float. */
  private swung = false
  /** Seconds since the pop. */
  private popTime = 0
  /** Swings in a row without a fall. */
  chain = 0
  /** Berries in a row with no more than a second between. */
  combo = 0
  private comboTime = 0
  sweets = 0
  /** Sweet releases in a row: a plain release or a fall ends it. */
  sweetRun = 0
  /** Berries gathered: only ever more. The course behind may be forgotten; what was gathered is not. */
  berriesTaken = 0
  /** Seconds until a vine let go of too soon has grown again. */
  regrow = 0
  /** Seconds since the vine caught. */
  private heldFor = 0
  /** The last vine was let go of before it swung: the next catch is no new swing. */
  private slipped = false
  /** Falls since the last new pad. */
  stuck = 0
  /** What was done to be kind, where: a mushroom grown at x, a bramble put to sleep at -x. Kept with the child's place. */
  readonly helped: number[] = []
  /** In an updraft, or in moonlight, now. */
  inDraft = false
  inMoon = false
  falls = 0
  perch = 0
  started = false
  startTick = 0
  endTick = 0
  /** The furthest Bobbin has been. */
  maxX = 0
  private last: Anchor | null = null
  private wasHolding = false
  /** A press must start fresh after a respawn, so a held finger does not hop at once. */
  private needFresh = false
  /** What happened this tick. */
  readonly events: SimEvent[] = []

  constructor(world: World, options: SimOptions) {
    this.world = world
    this.respawns = options.respawn
    this.kind = options.kind ?? true
    this.call = options.call ?? 0
    this.grower = options.grower ?? null
    const start = world.perches[0]
    this.placeAt(start ? start.x : 0, start ? start.y : 8)
    this.maxX = this.x
    this.grower?.grow(world, this.x + 80)
    this.moveThings(0)
  }

  /** Perch Bobbin at (x, y): the spot Bobbin sits on. */
  placeAt(x: number, y: number): void {
    this.x = x
    this.y = y + HERO_R + 0.1
    this.vx = 0
    this.vy = 0
    this.anchor = null
    this.mode = "perch"
  }

  get seconds(): number {
    if (!this.started) return 0
    return ((this.mode === "done" ? this.endTick : this.tick) - this.startTick) / TICK_HZ
  }

  get dropsTaken(): number {
    let bits = 0
    for (const d of this.world.drops) if (d.taken) bits |= 1 << d.index
    return bits
  }

  /** Go on from a pad reached before, with what was taken on the way there. */
  resumeAt(perch: number, drops: number, berries: number, ticks: number, stuck = 0, helped: readonly number[] = []): void {
    const p = this.world.perches[perch]
    if (!p) return
    this.stuck = stuck
    for (const x of helped) {
      if (x > 0) this.grow(x)
      else this.lull(-x, 0.5)
    }
    for (let i = 0; i <= perch; i++) (this.world.perches[i] as Perch).lit = true
    this.perch = perch
    for (const d of this.world.drops) if ((drops >> d.index) & 1) d.taken = true
    for (const b of this.world.berries) if (b.x < p.x) b.taken = true
    this.berriesTaken = berries
    this.placeAt(p.x, p.y)
    this.maxX = this.x
    this.started = true
    this.startTick = this.tick - ticks
  }

  /** The bloom the vine would catch now, or `null`. */
  target(): Anchor | null {
    return this.regrow > 0 ? null : this.reachable()
  }

  /** The bloom in reach, whether or not the vine has grown again. */
  reachable(): Anchor | null {
    return pickAnchor(this.world.anchors, this.x, this.y, this.last, this.airTime)
  }

  /** One tick with the button held or not. */
  step(hold: boolean): void {
    const ev = this.events
    ev.length = 0
    this.tick += 1
    this.t += DT
    this.moveThings(DT)
    if (!hold) this.needFresh = false
    this.wasHolding = hold
    if (this.regrow > 0) this.regrow = Math.max(0, this.regrow - DT)

    switch (this.mode) {
      case "fallen":
        return
      case "done":
        this.settle()
        return
      case "popped":
        this.popTime += DT
        if (this.popTime >= POP_TIME) {
          if (this.respawns) this.respawn(hold)
          else {
            this.mode = "fallen"
            ev.push({ k: "fallen" })
          }
        }
        return
      case "perch":
        if (!hold || this.needFresh) return
        this.mode = "air"
        this.vx = HOP_VX
        this.vy = HOP_VY
        this.airTime = 0
        if (!this.started) {
          this.started = true
          this.startTick = this.tick
        }
        ev.push({ k: "hop" })
        break
      default:
        break
    }

    if (this.mode === "air") {
      if (hold && !this.needFresh) {
        this.reaching += DT
        if (this.reaching > AT_ONCE) this.missed = true
      } else if (this.reaching > 0) {
        this.missed = true
        this.reaching = 0
      }
    }
    if (this.mode === "air" && hold && !this.needFresh) {
      const a = this.target()
      if (a) this.attach(a)
    } else if (this.mode === "swing" && !hold) this.release()

    this.integrate()
    if (this.popped()) return
    this.collide()
    if (this.popped()) return
    this.collect()
    this.fly()
    this.progress()
  }

  /** Read through a call: TypeScript narrows `mode` across the steps above and cannot see a step pop Bobbin. */
  private popped(): boolean {
    return this.mode === "popped"
  }

  private attach(a: Anchor): void {
    // The same vine again, or one behind, is no way on.
    this.sure = this.missed || (this.last && a.x <= this.last.x + 1) ? 0 : this.sure + 1
    this.missed = false
    this.reaching = 0
    const dx = this.x - a.x
    const dy = this.y - a.y
    const d = Math.hypot(dx, dy) || 1e-6
    this.len = Math.min(RANGE, Math.max(LEN_MIN, d))
    this.reelTo = Math.max(LEN_MIN, Math.min(this.len - REEL_SNAP, REEL_TO))
    if (d >= this.len - 1e-6) this.turn(dx / d, dy / d)
    if (!this.slipped || this.chain === 0) this.chain += 1
    this.slipped = false
    this.heldFor = 0
    this.mode = "swing"
    this.anchor = a
    this.last = a
    a.flare = 0
    a.held = 0
    this.events.push({ k: "attach", a, chain: this.chain })
  }

  /**
   * The vine goes taut: speed away from the bloom turns, mostly, into speed
   * around it, so a catch or a slack vine snapping tight swings Bobbin on
   * rather than stopping it dead. (rx, ry): from the bloom to Bobbin, unit.
   */
  private turn(rx: number, ry: number): void {
    const vr = this.vx * rx + this.vy * ry
    if (vr <= 0) return
    this.vx -= vr * rx
    this.vy -= vr * ry
    const tx = -ry
    const ty = rx
    const s = this.vx * tx + this.vy * ty
    const sign = Math.abs(s) > 0.5 ? Math.sign(s) : tx >= 0 ? 1 : -1
    this.vx += tx * sign * vr * KEEP
    this.vy += ty * sign * vr * KEEP
  }

  /** Let go. `thrown`: a puff, a cap or a snapdragon let go, not the child. */
  private release(thrown = false): void {
    const a = this.anchor
    if (a) a.held = 0
    this.anchor = null
    this.mode = "air"
    this.airTime = 0
    this.swung = this.heldFor >= WAKE || this.sure >= SURE
    let sweet = false
    let perfect = false
    const quick = !thrown && this.heldFor < QUICK
    if (quick) {
      this.regrow = REGROW
      this.slipped = true
    }
    const deg = (Math.atan2(this.vy, this.vx) * 180) / Math.PI
    const speed = Math.hypot(this.vx, this.vy)
    if (!thrown && !quick && this.vx > 0 && this.vy > 0 && speed >= SWEET_MIN_SPEED) {
      if (deg >= SWEET_MIN_DEG && deg <= SWEET_MAX_DEG) {
        sweet = true
        perfect = deg >= PERFECT_MIN_DEG && deg <= PERFECT_MAX_DEG && speed >= PERFECT_SPEED
        this.sweets += 1
        this.vx += (this.vx / speed) * SWEET_PUSH
        this.vy += (this.vy / speed) * SWEET_PUSH
      }
    }
    if (sweet) this.sweetRun += 1
    else if (!thrown) this.sweetRun = 0
    this.events.push({ k: "release", sweet, perfect, run: this.sweetRun, deg })
  }

  private integrate(): void {
    const a = this.anchor
    this.airTime += DT
    this.heldFor += DT
    this.weather()
    this.vy -= GRAVITY * (this.inMoon ? MOON_GRAVITY : 1) * DT
    if (this.inDraft && this.mode === "air" && this.vy < DRAFT_TOP) this.vy = Math.min(DRAFT_TOP, this.vy + DRAFT_LIFT * DT)
    if (a && this.mode === "swing") {
      const dx = this.x - a.x
      const dy = this.y - a.y
      const d = Math.hypot(dx, dy) || 1e-6
      if (d >= this.len - 0.05) {
        const below = -dy / d
        if (below > 0) {
          const tx = -dy / d
          const ty = dx / d
          const s = this.vx * tx + this.vy * ty
          // Along the swing; from rest, forward at the very bottom only. Pushed forward anywhere, a slow swing came to lean and hang still.
          const sign = Math.abs(s) > 0.02 ? Math.sign(s) : Math.abs(dx) < d * 0.06 ? 1 : 0
          this.vx += tx * sign * PUMP * below * DT
          this.vy += ty * sign * PUMP * below * DT
        }
      }
    }
    const keep = 1 - DRAG * DT
    this.vx *= keep
    this.vy *= keep
    const speed = Math.hypot(this.vx, this.vy)
    if (speed > MAX_SPEED) {
      this.vx *= MAX_SPEED / speed
      this.vy *= MAX_SPEED / speed
    }
    if (a && this.mode === "swing") {
      if (this.len > this.reelTo) this.len = Math.max(this.reelTo, this.len - REEL_SPEED * DT)
      // A slack vine snapping taut this tick: turn the speed, do not lose it.
      const nx = this.x + this.vx * DT - a.x
      const ny = this.y + this.vy * DT - a.y
      const nd = Math.hypot(nx, ny)
      const cd = Math.hypot(this.x - a.x, this.y - a.y)
      if (nd > this.len && cd < this.len - 0.02) this.turn(nx / nd, ny / nd)
    }
    let px = this.x + this.vx * DT
    let py = this.y + this.vy * DT
    if (a && this.mode === "swing") {
      const dx = px - a.x
      const dy = py - a.y
      const d = Math.hypot(dx, dy)
      if (d > this.len) {
        px = a.x + (dx / d) * this.len
        py = a.y + (dy / d) * this.len
      }
      this.vx = (px - this.x) / DT
      this.vy = (py - this.y) / DT
      if (a.kind === "puff") {
        a.held += DT
        if (a.held >= PUFF_HOLD) {
          a.gone = PUFF_REGROW
          this.events.push({ k: "puff", a })
          this.release(true)
        }
      } else if (a.kind === "fling") {
        this.len = Math.max(LEN_MIN, this.len - REEL_SPEED * 1.6 * DT)
        a.held += DT
        if (a.held >= FLING_HOLD) {
          this.vx = FLING_VX
          this.vy = FLING_VY
          this.events.push({ k: "fling", a })
          this.release(true)
        }
      }
    }
    this.x = px
    this.y = py
    if (this.y < MIST_Y) this.pop("mist")
  }

  /** Which air Bobbin is in: an updraft, moonlight. */
  private weather(): void {
    let draft = false
    let moon = false
    for (const z of this.world.zones) {
      if (Math.abs(z.x - this.x) > z.rx || Math.abs(z.y - this.y) > z.ry) continue
      if (z.kind === "draft") draft = true
      else if (((z.x - this.x) / z.rx) ** 2 + ((z.y - this.y) / z.ry) ** 2 < 1) moon = true
    }
    if (draft && !this.inDraft) this.events.push({ k: "draft", x: this.x, y: this.y })
    if (moon && !this.inMoon) this.events.push({ k: "moon", x: this.x, y: this.y })
    this.inDraft = draft
    this.inMoon = moon
  }

  private collide(): void {
    const R = HERO_R
    for (const c of this.world.caps) {
      if (Math.abs(c.x - this.x) > c.rx + 2) continue
      // The cap: an ellipse grown by Bobbin's radius.
      const ex = c.rx + R
      const ey = c.ry + R
      const sx = (this.x - c.x) / ex
      const sy = (this.y - c.y) / ey
      const s = Math.hypot(sx, sy)
      if (s < 1) {
        const k = s > 1e-6 ? 1 / s : 1
        this.x = c.x + sx * k * ex
        this.y = c.y + (s > 1e-6 ? sy * k : 1) * ey
        let nx = sx / ex
        let ny = sy / ey
        const nl = Math.hypot(nx, ny) || 1
        nx /= nl
        ny /= nl
        const vn = this.vx * nx + this.vy * ny
        if (vn < 0) {
          this.vx -= (1 + BOUNCE) * vn * nx
          this.vy -= (1 + BOUNCE) * vn * ny
          if (ny > 0.35 && this.vy < BOUNCE_MIN) this.vy = BOUNCE_MIN
          c.squash = 1
          if (this.mode === "swing") this.release(true)
          this.events.push({ k: "bounce", cap: c, speed: -vn })
        }
        continue
      }
      // The stem, from under the cap down into the mist.
      const stem = c.rx * 0.26 + R
      if (this.y < c.y && Math.abs(this.x - c.x) < stem) {
        const side = this.x < c.x ? -1 : 1
        this.x = c.x + side * stem
        if (this.vx * side < 0) {
          this.vx = -this.vx * 0.35
          this.events.push({ k: "bump" })
        }
      }
    }
    for (const th of this.world.thorns) {
      if (th.asleep) continue
      if (touchesThorn(th, this.x, this.y, R * 0.78)) {
        this.pop("thorn", th)
        return
      }
    }
  }

  private collect(): void {
    const R = HERO_R
    this.comboTime += DT
    if (this.comboTime > 1) this.combo = 0
    for (const b of this.world.berries) {
      if (b.taken || Math.abs(b.x - this.x) > 1.4) continue
      const dx = b.x - this.x
      const dy = b.y - this.y
      if (dx * dx + dy * dy < (R + 0.55) ** 2) {
        b.taken = true
        this.berriesTaken += 1
        this.combo += 1
        this.comboTime = 0
        this.events.push({ k: "berry", b, combo: this.combo })
      }
    }
    const vine = this.mode === "swing" ? this.anchor : null
    const full = this.heldFor >= WAKE
    if (vine && (full || vine.kind === "fling")) {
      for (const d of this.world.drops) {
        if (d.awake || d.taken || (!full && Math.abs(d.x - vine.x) > THROW_WAKES)) continue
        d.awake = true
        if (!d.owned) this.events.push({ k: "wake", d })
      }
    }
    // A sure hand, let go and at rest: the drops ahead of this flight wake to it.
    if (this.mode === "air" && this.sure >= SURE && this.reaching === 0 && !this.missed && this.airTime > SETTLE) {
      for (const d of this.world.drops) {
        if (d.awake || d.taken || d.x < this.x - DROP_REACH || d.x > this.x + THROW_WAKES) continue
        d.awake = true
        if (!d.owned) this.events.push({ k: "wake", d })
      }
    }
    for (const d of this.world.drops) {
      if (!d.awake) {
        // It turns over in its sleep, once each time Bobbin comes by.
        if (!d.taken && !d.owned && Math.hypot(d.x - this.x, d.y - this.y) < DROP_REACH && this.tick - this.dozed > TICK_HZ) {
          this.dozed = this.tick
          this.events.push({ k: "doze", d })
        }
        continue
      }
      if (!d.taken && this.call > 0 && this.swung && this.mode === "air") {
        const far = Math.hypot(this.x - d.x, this.y - d.y)
        if (far < this.call && far > 0.1) {
          const go = Math.min(1, (DROP_FLOAT * DT) / far)
          d.x += (this.x - d.x) * go
          d.y += (this.y - d.y) * go
        }
      }
      if (d.taken || Math.abs(d.x - this.x) > DROP_REACH) continue
      const dx = d.x - this.x
      const dy = d.y - this.y
      if (dx * dx + dy * dy < DROP_REACH ** 2) {
        d.taken = true
        this.events.push({ k: "drop", d })
      }
    }
  }

  private fly(): void {
    for (const h of this.world.hoops) {
      if (h.used || Math.abs(h.x - this.x) > h.r || this.vx <= 0) continue
      const dx = h.x - this.x
      const dy = h.y - this.y
      if (dx * dx + dy * dy > h.r * h.r) continue
      h.used = true
      const speed = Math.hypot(this.vx, this.vy) || 1
      this.vx = Math.max(HOOP_VX, this.vx + (this.vx / speed) * HOOP_PUSH)
      this.vy = Math.max(this.vy + (this.vy / speed) * HOOP_PUSH, 3) + 2
      this.events.push({ k: "hoop", h })
    }
  }

  private progress(): void {
    if (this.x > this.maxX) this.maxX = this.x
    const perches = this.world.perches
    for (let i = this.perch + 1; i < perches.length; i++) {
      const p = perches[i] as Perch
      if (this.x < p.x) break
      p.lit = true
      this.perch = i
      this.stuck = 0
      this.events.push({ k: "checkpoint", p })
    }
    const finish = this.world.finish
    if (finish && this.x >= finish.x) {
      if (this.mode === "swing") this.release(true)
      this.mode = "done"
      this.endTick = this.tick
      this.events.push({ k: "finish" })
    }
    if (this.grower) {
      this.grower.grow(this.world, this.x + 80)
      if (this.tick % TICK_HZ === 0) this.grower.prune(this.world, this.x - 40)
    }
  }

  private lull(x: number, near: number): void {
    for (const o of this.world.thorns) if (Math.abs(o.bx - x) < near) o.asleep = true
    this.helped.push(-x)
  }

  private grow(x: number): void {
    this.world.caps.push({ x, y: 2.4, rx: 2.8, ry: 1.5, squash: 1 })
    this.helped.push(x)
  }

  /** Every third fall from one pad, the place that keeps catching Bobbin turns kind. */
  private help(why: "thorn" | "mist", th: Thorn | null): void {
    this.stuck += 1
    if (!this.kind || !this.respawns || this.stuck % HELP_EVERY !== 0) return
    if (why === "thorn" && th) {
      this.lull(th.bx, 0.5)
      this.events.push({ k: "help", what: "sleep", x: this.x, y: this.y })
      return
    }
    const p = this.world.perches[this.perch]
    const x = Math.max(this.x, (p?.x ?? 0) + 3)
    for (const o of [...this.world.thorns]) if (!o.asleep && Math.abs(o.bx - x) < 4 && o.by < 8) this.lull(o.bx, 0.5)
    if (this.world.caps.some((c) => Math.abs(c.x - x) < 2.6)) return
    this.grow(x)
    this.events.push({ k: "help", what: "cap", x, y: 2.4 })
  }

  private pop(why: "thorn" | "mist", th: Thorn | null = null): void {
    if (this.mode === "swing" && this.anchor) this.anchor.held = 0
    this.anchor = null
    this.mode = "popped"
    this.popTime = 0
    this.chain = 0
    this.combo = 0
    this.sweetRun = 0
    this.regrow = 0
    this.falls += 1
    this.sure = 0
    this.events.push({ k: "pop", why, x: this.x, y: Math.max(this.y, MIST_Y) })
    this.help(why, th)
  }

  private respawn(hold: boolean): void {
    const p = this.world.perches[this.perch]
    this.placeAt(p ? p.x : 0, p ? p.y : 8)
    this.last = null
    this.needFresh = hold
    for (const a of this.world.anchors) a.gone = 0
    for (const h of this.world.hoops) h.used = false
    this.events.push({ k: "respawn" })
  }

  /** Endless: float Bobbin back up under the last bloom passed, ready to hop. */
  revive(): void {
    if (this.mode !== "fallen" && this.mode !== "popped") return
    let best: Anchor | null = null
    for (const a of this.world.anchors) {
      if (a.x <= this.maxX + 2 && (!best || a.x > best.x)) best = a
    }
    if (best) {
      best.gone = 0
      this.placeAt(best.x - 1.2, Math.max(2.5, best.y - 4))
    } else this.placeAt(this.x, 8)
    this.last = null
    this.needFresh = this.wasHolding
    // Nothing that would pop Bobbin the moment it hops stays close.
    for (const th of this.world.thorns) {
      if (Math.abs(th.x - this.x) < 3 && Math.abs(th.y - this.y) < 3) th.y = -50
    }
  }

  /** At the gate: Bobbin drifts into the lantern's light. */
  private settle(): void {
    const f = this.world.finish
    if (!f) return
    const k = 1 - Math.exp(-3.5 * DT)
    const tx = f.x + 1.6
    const ty = f.y
    this.vx += ((tx - this.x) * 6 - this.vx) * k
    this.vy += ((ty - this.y) * 6 - this.vy) * k
    this.x += this.vx * DT
    this.y += this.vy * DT
  }

  private moveThings(dt: number): void {
    const t = this.t
    for (const a of this.world.anchors) {
      if (a.motion) {
        a.x = moveX(a.bx, a.motion, t)
        a.y = moveY(a.by, a.motion, t)
      }
      if (a.gone > 0) a.gone = Math.max(0, a.gone - dt)
      a.flare += dt
    }
    for (const th of this.world.thorns) {
      if (th.motion && th.y > -40) {
        th.x = moveX(th.bx, th.motion, t)
        th.y = moveY(th.by, th.motion, t)
      }
    }
    for (const c of this.world.caps) if (c.squash > 0) c.squash = Math.max(0, c.squash - dt * 3)
  }

  // ─── For the solver: the whole changing state, as numbers ─────────────────

  snapshot(): number[] {
    const s = [
      this.tick, this.t, modeIndex(this.mode), this.x, this.y, this.vx, this.vy, this.world.anchors.indexOf(this.anchor as Anchor), this.len, this.reelTo, this.airTime,
      this.popTime, this.chain, this.combo, this.comboTime, this.sweets, this.falls, this.perch, this.started ? 1 : 0, this.startTick, this.endTick, this.maxX,
      this.world.anchors.indexOf(this.last as Anchor), this.wasHolding ? 1 : 0, this.needFresh ? 1 : 0,
      this.berriesTaken, this.sweetRun, this.regrow, this.heldFor, this.slipped ? 1 : 0, this.swung ? 1 : 0, this.sure, this.reaching, this.missed ? 1 : 0, this.inDraft ? 1 : 0, this.inMoon ? 1 : 0,
    ]
    for (const a of this.world.anchors) s.push(a.gone, a.held, a.flare)
    for (const b of this.world.berries) s.push(b.taken ? 1 : 0)
    for (const d of this.world.drops) s.push(d.taken ? 1 : 0, d.awake ? 1 : 0, d.x, d.y)
    for (const p of this.world.perches) s.push(p.lit ? 1 : 0)
    for (const h of this.world.hoops) s.push(h.used ? 1 : 0)
    return s
  }

  restore(s: readonly number[]): void {
    let i = 0
    const n = () => s[i++] as number
    this.tick = n()
    this.t = n()
    this.mode = MODES[n()] as Mode
    this.x = n()
    this.y = n()
    this.vx = n()
    this.vy = n()
    const ai = n()
    this.anchor = ai >= 0 ? (this.world.anchors[ai] as Anchor) : null
    this.len = n()
    this.reelTo = n()
    this.airTime = n()
    this.popTime = n()
    this.chain = n()
    this.combo = n()
    this.comboTime = n()
    this.sweets = n()
    this.falls = n()
    this.perch = n()
    this.started = n() === 1
    this.startTick = n()
    this.endTick = n()
    this.maxX = n()
    const li = n()
    this.last = li >= 0 ? (this.world.anchors[li] as Anchor) : null
    this.wasHolding = n() === 1
    this.needFresh = n() === 1
    this.berriesTaken = n()
    this.sweetRun = n()
    this.regrow = n()
    this.heldFor = n()
    this.slipped = n() === 1
    this.swung = n() === 1
    this.sure = n()
    this.reaching = n()
    this.missed = n() === 1
    this.inDraft = n() === 1
    this.inMoon = n() === 1
    for (const a of this.world.anchors) {
      a.gone = n()
      a.held = n()
      a.flare = n()
    }
    for (const b of this.world.berries) b.taken = n() === 1
    for (const d of this.world.drops) {
      d.taken = n() === 1
      d.awake = n() === 1
      d.x = n()
      d.y = n()
    }
    for (const p of this.world.perches) p.lit = n() === 1
    for (const h of this.world.hoops) h.used = n() === 1
    this.moveThings(0)
  }
}

const MODES: readonly Mode[] = ["perch", "air", "swing", "popped", "fallen", "done"]
const modeIndex = (m: Mode) => MODES.indexOf(m)

/**
 * The bloom a vine thrown from (x, y) catches: within reach, above, not
 * popped; the nearest, leaning toward the ones ahead. The bloom just let go
 * of is the last choice for a moment, so a late press goes forward.
 */
export function pickAnchor(anchors: readonly Anchor[], x: number, y: number, last: Anchor | null, airTime: number): Anchor | null {
  let best: Anchor | null = null
  let bestScore = Number.POSITIVE_INFINITY
  for (const a of anchors) {
    if (a.gone > 0) continue
    const dx = a.x - x
    if (dx > RANGE || dx < -RANGE) continue
    const dy = a.y - y
    if (dy < 0.4) continue
    const d = Math.hypot(dx, dy)
    if (d > RANGE) continue
    let score = d - 0.45 * dx
    if (dx < 0) score += -dx * 0.8
    if (a === last && airTime < 0.8) score += 8
    if (score < bestScore) {
      bestScore = score
      best = a
    }
  }
  return best
}

export function touchesThorn(th: Thorn, x: number, y: number, r: number): boolean {
  const reach = th.r + r
  if (th.x2 === null || th.y2 === null) {
    const dx = x - th.x
    const dy = y - th.y
    return dx * dx + dy * dy < reach * reach
  }
  const ox = th.x - th.bx
  const oy = th.y - th.by
  return segmentDistance(x, y, th.x, th.y, th.x2 + ox, th.y2 + oy) < reach
}

export function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax
  const vy = by - ay
  const len2 = vx * vx + vy * vy
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2)) : 0
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t))
}
