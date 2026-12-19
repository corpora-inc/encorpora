// One run in one jar: the dropper, the queue, merges and chains, the score,
// the powers, gusts and rocking, and the overflow. Pure and deterministic,
// with no DOM: the screens read its state and drain its events.

import { DRAGON, DRAGON_POINTS, DROP_WEIGHTS, EGG, KINDS, kindOf, radiusOf } from "./kinds.ts"
import type { Jar } from "./jars.ts"
import { type Body, Physics, TICK_HZ } from "./physics.ts"
import { Rng } from "./rng.ts"

export type PowerKind = "pop" | "rainbow" | "shrink"
export const POWERS: readonly PowerKind[] = ["pop", "rainbow", "shrink"]
const POWER_WEIGHTS = [4, 3.5, 2.5]
export const POWER_RADIUS = 0.42

/** What the dropper holds. */
export type Piece = { readonly tier: number } | { readonly power: PowerKind }

/** A daily challenge bends the rules a little. */
export type Twist = {
  /** Gravity, times the jar's. */
  readonly gravity?: number
  /** The kinds the dropper serves, smallest and largest. */
  readonly drops?: readonly [number, number]
  /** Creatures already in the jar at the start. */
  readonly fill?: number
  /** No powers this run. */
  readonly noPowers?: boolean
  /** Bounce, times the jar's. */
  readonly bounce?: number
}

export type RunConfig = {
  readonly jar: Jar
  readonly seed: number
  readonly twist?: Twist | null
  /** The heaviest load: a full jar, overflow swept away by itself. */
  readonly stress?: boolean
  /** The nest is warm: the run starts with an egg on the floor, and a rainbow flies straight to it. */
  readonly nest?: boolean
}

export type GameEvent =
  | { readonly type: "drop"; readonly x: number; readonly piece: Piece }
  | { readonly type: "impact"; readonly id: number; readonly tier: number; readonly speed: number; readonly nx: number; readonly ny: number; readonly x: number; readonly y: number }
  | { readonly type: "merge"; readonly tier: number; readonly id: number; readonly x: number; readonly y: number; readonly chain: number; readonly mult: number; readonly points: number }
  | { readonly type: "dragon"; readonly x: number; readonly y: number; readonly chain: number; readonly points: number }
  /** A moment after the eggs meet, the dragon roars: what is near is thrown up. */
  | { readonly type: "roar"; readonly x: number; readonly y: number }
  /** A rainbow let go in a nest run flies to the nest's egg. */
  | { readonly type: "seek"; readonly fromX: number; readonly fromY: number; readonly x: number; readonly y: number }
  | { readonly type: "power-ready"; readonly power: PowerKind }
  | { readonly type: "power"; readonly power: PowerKind; readonly x: number; readonly y: number; readonly tier: number; readonly points: number }
  | { readonly type: "fizzle"; readonly x: number; readonly y: number }
  | { readonly type: "bumper"; readonly x: number; readonly y: number }
  | { readonly type: "gust-warn"; readonly dir: number }
  | { readonly type: "gust"; readonly dir: number }
  | { readonly type: "streak"; readonly streak: number }
  | { readonly type: "swept"; readonly tier: number; readonly x: number; readonly y: number; readonly r: number }
  | { readonly type: "overflow" }

/** How long the chain's count stays on show after its last merge, in ticks. */
export const CHAIN_TICKS = Math.round(TICK_HZ * 0.95)
/** Magic for a power. Each merge adds its chain step. */
export const MAGIC_FULL = 22
/** Ticks between a drop and the next piece being ready. */
export const DROP_COOLDOWN = Math.round(TICK_HZ * 0.36)
/** A creature counts toward overflow once it has been in the jar this long. */
const SETTLE_TICKS = Math.round(TICK_HZ * 1.2)
/** Above the line this long, in all, and the jar overflows. */
export const OVERFLOW_TICKS = Math.round(TICK_HZ * 2.2)
/** A power that has touched nothing alive by this age fizzles. */
const POWER_LIFE = Math.round(TICK_HZ * 1.6)
/** The line a sweep clears down to, below the danger line. */
const SWEEP_DEPTH = 3.4
/** Sim ticks between two eggs meeting and the roar. The screen holds the jar still meanwhile, and roars when its show is ready. */
export const ROAR_TICKS = Math.round(TICK_HZ * 0.3)
/** What a filled jar starts with: mostly small kinds. */
const FILL_WEIGHTS = [2, 3, 4, 4, 3, 2, 1]

export type Stats = {
  score: number
  drops: number
  merges: number
  bestChain: number
  bestStreak: number
  /** The highest kind made this run (by merging), -1 if none. */
  highest: number
  dragons: number
  powersUsed: number
  /** How many of each kind were made this run. */
  made: number[]
}

export class Game {
  readonly jar: Jar
  readonly phys: Physics
  readonly rng: Rng
  readonly twist: Twist
  readonly stress: boolean
  readonly events: GameEvent[] = []
  readonly stats: Stats = { score: 0, drops: 0, merges: 0, bestChain: 0, bestStreak: 0, highest: -1, dragons: 0, powersUsed: 0, made: KINDS.map(() => 0) }

  tick = 0
  /** Where the dropper is, in jar units. */
  aimX: number
  current: Piece
  next: number
  held: PowerKind | null = null
  /** The child chose to drop the held power: it is in the dropper, the creature waits. */
  armed = false
  magic = 0
  cooldown = 0
  chain = 0
  chainTicks = 0
  streak = 0
  /** Something merged since the last drop. */
  private mergedSinceDrop = false
  private dropsMade = 0
  overflowTicks = 0
  over = false
  revives = 0
  /** Slow motion: sim seconds per real second, and for how long (real seconds). */
  slow = 1
  slowFor = 0
  /** The jar's lean now (radians), and the gust blowing (-1, 0, 1). */
  lean = 0
  gustDir = 0
  gustWarn = 0
  private gustSign: number
  private readonly powers = new Map<number, PowerKind>()
  private acc = 0
  private roar: { x: number; y: number; at: number } | null = null
  /** The nest's egg, while it is in the jar. */
  nestEgg: number | null = null
  /** The nest's egg hatched this run. */
  nestHatched = false

  constructor(config: RunConfig) {
    this.jar = config.jar
    this.rng = new Rng(config.seed)
    this.twist = config.twist ?? {}
    this.stress = config.stress === true
    this.phys = new Physics(this.jar)
    this.phys.gy = this.jar.gravity * (this.twist.gravity ?? 1)
    this.phys.bounce = this.jar.bounce * (this.twist.bounce ?? 1)
    this.gustSign = this.rng.next() < 0.5 ? -1 : 1
    this.aimX = this.jar.width / 2
    // The first two are small, so the first merge comes quickly.
    const [lo] = this.dropRange()
    this.current = { tier: lo }
    this.next = lo
    this.fill(this.twist.fill ?? (this.stress ? 46 : 0))
    if (this.stress) {
      this.held = "rainbow"
      this.magic = MAGIC_FULL - 2
    }
    if (config.nest) this.layNestEgg()
  }

  /** The nest's egg, on the floor in the middle, settled before the run starts. */
  private layNestEgg(): void {
    const r = radiusOf(EGG)
    const egg = this.phys.add(EGG, this.jar.width / 2, this.jar.depth - r - 0.4, r)
    egg.age = SETTLE_TICKS
    this.nestEgg = egg.id
    for (let i = 0; i < TICK_HZ; i++) {
      this.weather()
      this.phys.step()
    }
    egg.hit = 0
    this.tick = 0
  }

  /** The nest's egg, if it is still in the jar as an egg. */
  nestEggBody(): Body | null {
    if (this.nestEgg === null) return null
    const egg = this.phys.bodies.find((b) => b.id === this.nestEgg && !b.dead)
    return egg && egg.tier === EGG ? egg : null
  }

  // ─── The dropper ───────────────────────────────────────────────────────────

  private dropRange(): readonly [number, number] {
    return this.twist.drops ?? [0, DROP_WEIGHTS.length - 1]
  }

  private serve(): number {
    const [lo, hi] = this.dropRange()
    const weights = DROP_WEIGHTS.slice(0, hi - lo + 1)
    while (weights.length < hi - lo + 1) weights.push(1)
    return lo + this.rng.pick(weights)
  }

  /** The radius of what the dropper holds. */
  currentRadius(): number {
    const c = this.current
    return "tier" in c ? radiusOf(c.tier) : POWER_RADIUS
  }

  /** Where a piece is let go, above the jar's mouth. */
  dropY(r = this.currentRadius()): number {
    return -r - 0.35
  }

  /** How far left and right the dropper may go with what it holds. */
  aimSpan(): [number, number] {
    const r = this.currentRadius()
    const y = this.dropY(r)
    let lo = -Infinity
    let hi = Infinity
    for (const p of this.jar.planes) {
      if (Math.abs(p.nx) < 1e-6) continue
      const x = (p.d + r + 0.02 - p.ny * y) / p.nx
      if (p.nx > 0) lo = Math.max(lo, x)
      else hi = Math.min(hi, x)
    }
    return [lo, hi]
  }

  aim(x: number): void {
    const [lo, hi] = this.aimSpan()
    this.aimX = Math.max(lo, Math.min(hi, x))
  }

  get ready(): boolean {
    return !this.over && this.cooldown <= 0
  }

  /** Let go of what the dropper holds. Whether it dropped. */
  drop(): boolean {
    if (!this.ready) return false
    this.aim(this.aimX)
    const piece = this.current
    const r = this.currentRadius()
    const egg = "power" in piece && piece.power === "rainbow" ? this.nestEggBody() : null
    const body = egg ? null : this.phys.add("tier" in piece ? piece.tier : -1, this.aimX, this.dropY(r), r, 0, 3)
    if ("power" in piece) {
      if (body) this.powers.set(body.id, piece.power)
      this.armed = false
      this.stats.powersUsed += 1
      // The creature that waited comes back to the dropper.
      this.current = { tier: this.waiting ?? this.serve() }
      this.waiting = null
    } else {
      this.current = { tier: this.next }
      this.next = this.serve()
    }
    this.stats.drops += 1
    this.dropsMade += 1
    if (this.dropsMade > 1) {
      if (this.mergedSinceDrop) {
        this.streak += 1
        if (this.streak > this.stats.bestStreak) this.stats.bestStreak = this.streak
        if (this.streak >= 3) this.events.push({ type: "streak", streak: this.streak })
      } else this.streak = 0
    }
    this.mergedSinceDrop = false
    // A chain is what one drop sets off: the next drop starts a new one.
    this.chain = 0
    this.cooldown = DROP_COOLDOWN
    this.events.push({ type: "drop", x: this.aimX, piece })
    if (egg) {
      // The nest's egg has waited for this: the rainbow goes straight to it, wherever it was let go.
      this.events.push({ type: "seek", fromX: this.aimX, fromY: this.dropY(r), x: egg.x, y: egg.y })
      this.events.push({ type: "power", power: "rainbow", x: egg.x, y: egg.y, tier: EGG, points: 0 })
      const twin = this.phys.add(EGG, egg.x, egg.y, egg.r)
      twin.age = egg.age
      this.merge(egg, twin)
      this.phys.sweep()
    }
    this.aim(this.aimX)
    return true
  }

  /** The creature set aside while a power is in the dropper. */
  waiting: number | null = null

  /** Put the held power in the dropper, or take it back out. Whether anything changed. */
  togglePower(): boolean {
    if (this.over) return false
    if (this.armed) {
      this.armed = false
      this.held = (this.current as { power: PowerKind }).power
      this.current = { tier: this.waiting ?? this.serve() }
      this.waiting = null
      this.aim(this.aimX)
      return true
    }
    if (!this.held) return false
    const c = this.current
    this.waiting = "tier" in c ? c.tier : null
    this.current = { power: this.held }
    this.held = null
    this.armed = true
    this.aim(this.aimX)
    return true
  }

  // ─── Time ──────────────────────────────────────────────────────────────────

  /** Advance by real seconds (slow motion applied). */
  update(dt: number): void {
    let scaled = dt
    if (this.slowFor > 0) {
      this.slowFor -= dt
      scaled *= this.slow
    }
    this.acc += scaled
    let guard = 0
    while (this.acc >= 1 / TICK_HZ && guard < 16) {
      this.acc -= 1 / TICK_HZ
      this.step()
      guard++
    }
    if (guard >= 16) this.acc = 0
  }

  /** Slow the jar for a moment (a first meeting, a hatching). */
  slowDown(rate: number, seconds: number): void {
    this.slow = rate
    this.slowFor = Math.max(this.slowFor, seconds)
  }

  /** One fixed tick. */
  step(): void {
    this.tick += 1
    if (this.cooldown > 0) this.cooldown -= 1
    if (this.chainTicks > 0) this.chainTicks -= 1
    this.weather()
    this.phys.step()
    this.resolve()
    this.phys.sweep()
    if (this.roar && this.tick >= this.roar.at) this.roarNow()
    this.impacts()
    this.watchOverflow()
  }

  /** Whether a dragon has hatched and not yet roared. */
  get roarPending(): boolean {
    return this.roar !== null
  }

  /** The dragon roars: everything near is thrown up and out. The screen calls it when its show is ready. */
  roarNow(): void {
    const roar = this.roar
    if (!roar) return
    this.roar = null
    this.phys.blast(roar.x, roar.y, 7, 16)
    this.phys.wakeAll()
    this.events.push({ type: "roar", x: roar.x, y: roar.y })
  }

  /** The teacup rocks; the storm bottle gusts. Both turn gravity. */
  private weather(): void {
    const jar = this.jar
    const g = this.jar.gravity * (this.twist.gravity ?? 1)
    const t = this.tick / TICK_HZ
    this.lean = jar.tilt ? jar.tilt.amp * Math.sin((t * Math.PI * 2) / jar.tilt.period) : 0
    let gx = g * Math.sin(this.lean)
    const gy = g * Math.cos(this.lean)
    const gust = jar.gust
    if (gust) {
      const every = Math.round(gust.every * TICK_HZ)
      const phase = this.tick % every
      const start = every - Math.round((gust.length + gust.warn) * TICK_HZ)
      const blowAt = every - Math.round(gust.length * TICK_HZ)
      const cycle = Math.floor(this.tick / every)
      const dir = (cycle % 2 === 0 ? 1 : -1) * this.gustSign
      if (phase === start) {
        this.gustWarn = dir
        this.events.push({ type: "gust-warn", dir })
      }
      if (phase === blowAt) this.events.push({ type: "gust", dir })
      this.gustDir = phase >= blowAt ? dir : 0
      if (phase < start) this.gustWarn = 0
      if (this.gustDir !== 0) gx += this.gustDir * gust.force
    }
    // A rocking jar keeps everything awake; a gust wakes the jar.
    const sleepy = !jar.tilt && this.gustDir === 0
    if (!sleepy && this.phys.canSleep) this.phys.wakeAll()
    this.phys.canSleep = sleepy
    this.phys.gx = gx
    this.phys.gy = gy
  }

  // ─── Merges and powers ─────────────────────────────────────────────────────

  private resolve(): void {
    for (const t of this.phys.touches) {
      const a = t.a
      const b = t.b
      if (a.dead || b.dead) continue
      const pa = this.powers.get(a.id)
      const pb = this.powers.get(b.id)
      if (pa || pb) {
        if (pa && pb) continue
        const power = (pa ?? pb) as PowerKind
        const p = pa ? a : b
        const other = pa ? b : a
        this.usePower(power, p, other)
        continue
      }
      if (a.tier === b.tier && a.tier >= 0) this.merge(a, b)
    }
    // Powers that touched nothing alive fizzle.
    for (const b of this.phys.bodies) {
      if (b.dead || !this.powers.has(b.id) || b.age < POWER_LIFE) continue
      b.dead = true
      this.powers.delete(b.id)
      this.phys.wakeAll()
      this.events.push({ type: "fizzle", x: b.x, y: b.y })
    }
  }

  private bump(): number {
    this.chain += 1
    this.chainTicks = CHAIN_TICKS
    if (this.chain > this.stats.bestChain) this.stats.bestChain = this.chain
    this.mergedSinceDrop = true
    this.stats.merges += 1
    if (!this.twist.noPowers) {
      this.magic = Math.min(MAGIC_FULL, this.magic + this.chain)
      if (this.magic >= MAGIC_FULL && this.held === null && !this.armed) {
        this.magic = 0
        // An egg in the jar calls a rainbow: one rainbow on an egg hatches its dragon.
        const egg = this.phys.bodies.some((b) => !b.dead && b.tier === EGG)
        this.held = egg ? "rainbow" : (POWERS[this.rng.pick(POWER_WEIGHTS)] as PowerKind)
        this.events.push({ type: "power-ready", power: this.held })
      }
    }
    return this.chain + Math.floor(this.streak / 3)
  }

  private merge(a: Body, b: Body): void {
    const tier = a.tier
    const wa = a.r * a.r
    const wb = b.r * b.r
    const x = (a.x * wa + b.x * wb) / (wa + wb)
    const y = (a.y * wa + b.y * wb) / (wa + wb)
    a.dead = true
    b.dead = true
    this.phys.wakeAll()
    const mult = this.bump()
    if (tier === EGG) {
      const points = DRAGON_POINTS * mult
      this.stats.score += points
      this.stats.dragons += 1
      this.stats.highest = DRAGON
      if (a.id === this.nestEgg || b.id === this.nestEgg) {
        this.nestHatched = true
        this.nestEgg = null
      }
      // A second hatching before the first roared: the first roars now.
      this.roarNow()
      this.roar = { x, y, at: this.tick + ROAR_TICKS }
      this.events.push({ type: "dragon", x, y, chain: this.chain, points })
      return
    }
    const up = tier + 1
    const born = this.phys.add(up, x, y, Math.max(a.r, b.r), (a.vx + b.vx) / 2, (a.vy + b.vy) / 2 - 1.5)
    this.phys.setRadius(born, radiusOf(up))
    born.age = Math.max(a.age, b.age)
    this.phys.blast(x, y, radiusOf(up) + 0.9, 3.2 + up * 0.25, born)
    const points = kindOf(up).points * mult
    this.stats.score += points
    this.stats.made[up] = (this.stats.made[up] ?? 0) + 1
    if (up > this.stats.highest) this.stats.highest = up
    this.events.push({ type: "merge", tier: up, id: born.id, x, y, chain: this.chain, mult, points })
  }

  private usePower(power: PowerKind, p: Body, other: Body): void {
    if (other.tier < 0) return
    p.dead = true
    this.powers.delete(p.id)
    this.phys.wakeAll()
    const tier = other.tier
    if (power === "pop") {
      other.dead = true
      const points = kindOf(tier).points
      this.stats.score += points
      this.phys.blast(other.x, other.y, other.r + 1.2, 4)
      this.events.push({ type: "power", power, x: other.x, y: other.y, tier, points })
      return
    }
    if (power === "shrink") {
      if (tier === 0) other.dead = true
      else {
        other.tier = tier - 1
        this.phys.setRadius(other, radiusOf(tier - 1))
      }
      this.events.push({ type: "power", power, x: other.x, y: other.y, tier, points: 0 })
      return
    }
    // A rainbow becomes the creature it touches, and the two merge.
    this.events.push({ type: "power", power, x: other.x, y: other.y, tier, points: 0 })
    const twin = this.phys.add(tier, p.x, p.y, p.r, p.vx, p.vy)
    twin.age = other.age
    this.merge(other, twin)
  }

  /** Hits hard enough to see and hear. */
  private impacts(): void {
    for (const b of this.phys.bodies) {
      if (b.hit > 2.2) {
        const bumper = this.jar.bumpers.some((k) => Math.hypot(b.x - k.x, b.y - k.y) < b.r + k.r + 0.05)
        if (bumper && b.hit > 3) this.events.push({ type: "bumper", x: b.x, y: b.y })
        this.events.push({ type: "impact", id: b.id, tier: b.tier, speed: b.hit, nx: b.hitNx, ny: b.hitNy, x: b.x, y: b.y })
      }
      b.hit = 0
    }
  }

  // ─── Overflow ──────────────────────────────────────────────────────────────

  /** How near the jar is to the top, 0..1, for the warning glow. */
  danger = 0

  private watchOverflow(): void {
    let top = Infinity
    let over = false
    for (const b of this.phys.bodies) {
      if (b.tier < 0 || b.age < SETTLE_TICKS) continue
      const t = b.y - b.r
      if (t < top) top = t
      // Only a creature at rest up there counts: one thrown up by a pop comes down.
      if (t < this.jar.danger && Math.abs(b.vx) + Math.abs(b.vy) < 3) over = true
    }
    this.danger = top === Infinity ? 0 : Math.max(0, Math.min(1, (this.jar.danger + 2.6 - top) / 2.6))
    if (this.over) return
    if (over) this.overflowTicks += 1
    else this.overflowTicks = Math.max(0, this.overflowTicks - 2)
    if (this.overflowTicks < OVERFLOW_TICKS) return
    if (this.stress) {
      this.sweepTop()
      return
    }
    this.over = true
    this.chain = 0
    this.chainTicks = 0
    this.events.push({ type: "overflow" })
  }

  /** How long the jar has been over the line, 0..1. */
  get overflowing(): number {
    return Math.min(1, this.overflowTicks / OVERFLOW_TICKS)
  }

  /** Clear the top of the jar (a revive, or stress keeping itself going). */
  sweepTop(): void {
    const line = this.jar.danger + SWEEP_DEPTH
    for (const b of this.phys.bodies) {
      if (b.y - b.r < line) {
        b.dead = true
        this.powers.delete(b.id)
        this.events.push({ type: "swept", tier: b.tier, x: b.x, y: b.y, r: b.r })
      }
    }
    this.phys.sweep()
    this.phys.wakeAll()
    this.overflowTicks = 0
  }

  /** Carry on after an overflow: the top is swept away. */
  revive(): void {
    if (!this.over) return
    this.sweepTop()
    this.over = false
    this.revives += 1
    this.cooldown = DROP_COOLDOWN
  }

  // ─── Setting up ────────────────────────────────────────────────────────────

  /**
   * Creatures already in the jar, before the run starts: rained in one by one
   * until the pile reaches its line, then settled. Nothing they do scores.
   */
  private fill(count: number): void {
    if (count <= 0) return
    // A full stress jar runs close to the line; a half-full daily jar leaves room.
    this.rain(count, this.jar.danger + (this.stress ? 2.2 : 4))
    Object.assign(this.stats, { score: 0, merges: 0, bestChain: 0, highest: -1, dragons: 0, made: KINDS.map(() => 0) })
    this.chain = 0
    this.chainTicks = 0
    this.magic = 0
    this.held = null
    this.mergedSinceDrop = false
    this.tick = 0
    this.events.length = 0
  }

  /** For scripts (the layout test): the jar fills to its line at once, and overflows. */
  overflowNow(): void {
    if (this.over) return
    this.rain(80, this.jar.danger - 0.2)
    this.over = true
    this.overflowTicks = OVERFLOW_TICKS
    this.chain = 0
    this.chainTicks = 0
    this.events.push({ type: "overflow" })
  }

  /** Creatures rained in until the pile reaches a line, settled, with no merges. */
  private rain(count: number, line: number): void {
    // No merges while it fills: a pile of rain would merge itself down to a few big ones.
    const settle = () => {
      this.weather()
      this.phys.step()
    }
    for (let placed = 0; placed < count; placed++) {
      const tier = this.rng.pick(FILL_WEIGHTS)
      const r = radiusOf(tier)
      const y = line + r
      const [lo, hi] = this.spanFor(y, r + 0.02)
      if (!(hi > lo)) break
      let spot: number | null = null
      // Wait for the last ones to fall clear; still no room after a second: the pile is at the line.
      for (let wait = 0; wait < 12 && spot === null; wait++) {
        for (let k = 0; k < 8 && spot === null; k++) {
          const x = lo + this.rng.next() * (hi - lo)
          if (!this.phys.bodies.some((b) => !b.dead && Math.hypot(b.x - x, b.y - y) < b.r + r + 0.05)) spot = x
        }
        if (spot === null) for (let i = 0; i < 10; i++) settle()
      }
      if (spot === null) break
      this.phys.add(tier, spot, y, r)
      for (let i = 0; i < 10; i++) settle()
    }
    for (let i = 0; i < TICK_HZ * 2; i++) settle()
    // Kin left touching would merge on the first tick: one of each pair shrinks a kind
    // (shrinking never pushes into a neighbour), and the pile settles again.
    for (let round = 0; round < 6; round++) {
      let changed = false
      for (const t of this.phys.touches) {
        if (t.a.dead || t.b.dead || t.a.tier !== t.b.tier) continue
        const b = t.a.id > t.b.id ? t.a : t.b
        if (b.tier === 0) b.dead = true
        else {
          b.tier -= 1
          b.r = b.target = radiusOf(b.tier)
        }
        changed = true
      }
      this.phys.sweep()
      if (!changed) break
      for (let i = 0; i < TICK_HZ / 2; i++) settle()
    }
    for (const b of this.phys.bodies) {
      b.age = SETTLE_TICKS
      b.hit = 0
    }
  }

  private spanFor(y: number, r: number): [number, number] {
    let lo = -Infinity
    let hi = Infinity
    for (const p of this.jar.planes) {
      if (Math.abs(p.nx) < 1e-6) continue
      const x = (p.d + r - p.ny * y) / p.nx
      if (p.nx > 0) lo = Math.max(lo, x)
      else hi = Math.min(hi, x)
    }
    return [lo, hi]
  }

  /** For the stress load (and scripts): two eggs meet in the jar and a dragon hatches. */
  hatchNow(): void {
    const r = radiusOf(EGG)
    const x = this.jar.width / 2
    const y = this.jar.depth * 0.45
    const a = this.phys.add(EGG, x - r, y, r)
    const b = this.phys.add(EGG, x + r, y, r)
    a.age = SETTLE_TICKS
    b.age = SETTLE_TICKS
    this.merge(a, b)
    this.phys.sweep()
  }

  /** The power a body is, if any (for drawing). */
  powerOf(body: Body): PowerKind | null {
    return this.powers.get(body.id) ?? null
  }

  get seconds(): number {
    return this.tick / TICK_HZ
  }
}
