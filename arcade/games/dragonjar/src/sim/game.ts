// One run in one jar: the dropper, the queue, merges and chains, the score,
// the powers, gusts and rocking, and the overflow. Pure and deterministic,
// with no DOM: the screens read its state and drain its events.

import { DRAGON, DRAGON_POINTS, DROP_WEIGHTS, EGG, KINDS, kindOf, radiusOf } from "./kinds.ts"
import type { Jar } from "./jars.ts"
import { type Body, Physics, TICK_HZ } from "./physics.ts"
import { Rng } from "./rng.ts"

/** What magic brings. */
export type MagicKind = "pop" | "rainbow" | "shrink"
/** What a hatched dragon brings: each its own trick, let go like a power but touching the whole jar. */
export type TrickKind = "flame" | "petals" | "moonlight" | "spark" | "honey" | "snow"
export type PowerKind = MagicKind | TrickKind
export const POWERS: readonly MagicKind[] = ["pop", "rainbow", "shrink"]
export const TRICKS: readonly TrickKind[] = ["flame", "petals", "moonlight", "spark", "honey", "snow"]
export const isTrick = (power: PowerKind): power is TrickKind => (TRICKS as readonly PowerKind[]).includes(power)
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
  /** How far under the danger line those reach at most; left out, 4. */
  readonly under?: number
  /** No powers this run. */
  readonly noPowers?: boolean
  /** How rough everything is, times the jar's. */
  readonly friction?: number
  /** The dropper serves everything twice. */
  readonly pairs?: boolean
  /** An egg on the floor from the start: a rainbow hatches it. */
  readonly egg?: boolean
  /** A power to begin with. */
  readonly gift?: MagicKind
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
  /** The trick of the dragon that came along, for the start of the run. */
  readonly trick?: TrickKind | null
  /** 0..1: how kindly the parasol serves, after a few short runs (`easeOf`). */
  readonly ease?: number
}

export type GameEvent =
  | { readonly type: "drop"; readonly x: number; readonly piece: Piece }
  | { readonly type: "impact"; readonly id: number; readonly tier: number; readonly speed: number; readonly nx: number; readonly ny: number; readonly x: number; readonly y: number }
  | { readonly type: "merge"; readonly tier: number; readonly id: number; readonly x: number; readonly y: number; readonly chain: number; readonly mult: number; /** What set it off was aimed: a creature let go on its own twin, or a power. */ readonly aimed: boolean; readonly points: number }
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
  /** What was let go landed first on its own twin: a match, `run` of them in a row. */
  | { readonly type: "match"; readonly run: number; readonly points: number; readonly x: number; readonly y: number }
  | { readonly type: "trick"; readonly trick: TrickKind; readonly at: readonly (readonly [number, number])[] }
  | { readonly type: "shake-warn" }
  | { readonly type: "shake" }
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
/** A match is worth its creature's points three times again, and as much more for each step of the child's eye, up to this many. */
export const MATCH_MOST = 6
export const MATCH_PAYS = 3
/** What a filled jar starts with: mostly small kinds. */
const FILL_WEIGHTS = [2, 3, 4, 4, 3, 2, 1]

export type Stats = {
  score: number
  drops: number
  merges: number
  bestChain: number
  bestStreak: number
  /** The most drops in a row that each landed first on their own twin. */
  bestMatch: number
  /** The highest kind made this run (by merging), -1 if none. */
  highest: number
  dragons: number
  powersUsed: number
  /** How many of each kind were made this run. */
  made: number[]
}

/** A jar put away in the middle of a run (`Game.keep`, `Game.resume`). */
export type KeptJar = {
  /** Each creature: its kind, where it is, how far it has rolled. */
  readonly bodies: readonly (readonly [number, number, number, number])[]
  /** Which of them is the nest's egg, or -1. */
  readonly egg: number
  readonly hatched: boolean
  readonly rng: number
  readonly gust: number
  readonly tick: number
  readonly now: number
  readonly next: number
  readonly powers: readonly PowerKind[]
  readonly magic: number
  readonly streak: number
  readonly match: number
  readonly eye: number
  readonly merged: boolean
  /** With pairs: the second of two has been served. */
  readonly paired: boolean
  readonly revives: number
  readonly over: boolean
  readonly stats: Stats
}

export class Game {
  readonly jar: Jar
  readonly phys: Physics
  readonly rng: Rng
  readonly twist: Twist
  readonly stress: boolean
  readonly events: GameEvent[] = []
  readonly stats: Stats = { score: 0, drops: 0, merges: 0, bestChain: 0, bestStreak: 0, bestMatch: 0, highest: -1, dragons: 0, powersUsed: 0, made: KINDS.map(() => 0) }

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
  /** A press made a moment early: where to let go as soon as the next piece is ready. */
  private early: number | null = null
  chain = 0
  chainTicks = 0
  streak = 0
  /** Matches in a row, and what was let go last, until it touches something. */
  match = 0
  /** How good the child's eye is just now, 0..MATCH_MOST: a match raises it, a miss lowers it by one. It multiplies what a match pays. */
  eye = 0
  /** The last drop landed on its twin: what it sets off was meant, and the chain and the streak multiply it. What comes about by itself pays its face value. */
  private aimed = false
  private fresh: number | null = null
  /** Powers waiting for the slot to be free. */
  readonly queue: PowerKind[] = []
  private readonly ease: number
  /** Ticks the moon's light still holds the jar up. */
  floatTicks = 0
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
  /** The globe is about to be shaken. */
  shaking = false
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
    this.ease = Math.max(0, Math.min(1, config.ease ?? 0))
    this.phys = new Physics(this.jar)
    this.phys.gy = this.jar.gravity * (this.twist.gravity ?? 1)
    this.phys.bounce = this.jar.bounce * (this.twist.bounce ?? 1)
    this.phys.friction = this.jar.friction * (this.twist.friction ?? 1)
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
    if (this.twist.gift) this.held = this.twist.gift
    if (config.nest || this.twist.egg) this.layNestEgg()
    // The nest's egg waits for a rainbow: no trick takes the slot.
    else if (config.trick && !this.twist.noPowers && !this.stress) this.held = config.trick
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

  /** With pairs: the second of two has been served. */
  private paired = true

  private dropRange(): readonly [number, number] {
    return this.twist.drops ?? [0, DROP_WEIGHTS.length - 1]
  }

  private serve(): number {
    if (this.twist.pairs && !this.paired) {
      this.paired = true
      return this.next
    }
    this.paired = false
    const [lo, hi] = this.dropRange()
    const weights = DROP_WEIGHTS.slice(0, hi - lo + 1)
    while (weights.length < hi - lo + 1) weights.push(1)
    const drawn = lo + this.rng.pick(weights)
    if (this.ease <= 0) return drawn
    // After a few short runs the parasol is kinder: now and then it holds a twin of what lies open on top.
    const kind = this.rng.next()
    const pickFrom = this.rng.next()
    if (kind >= this.ease * 0.6) return drawn
    const open = this.phys.bodies.filter((b) => !b.dead && b.tier >= lo && b.tier <= hi && this.isOpen(b))
    return open.length > 0 ? (open[Math.floor(pickFrom * open.length)] as Body).tier : drawn
  }

  /** Nothing lies above this creature: a drop can reach it. */
  private isOpen(b: Body): boolean {
    return !this.phys.bodies.some((o) => o !== b && !o.dead && o.age > 0 && o.y < b.y && Math.abs(o.x - b.x) < (o.r + b.r) * 0.7)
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

  /** Let go of what the dropper holds. Whether it dropped. A press while the next piece is still growing is kept, and lets go the moment it is ready. */
  drop(): boolean {
    if (!this.ready) {
      if (!this.over) this.early = this.aimX
      return false
    }
    this.early = null
    this.aim(this.aimX)
    const piece = this.current
    if ("power" in piece && isTrick(piece.power)) return this.letTrickGo(piece.power)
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
      this.nextPower()
    } else {
      this.fresh = body?.id ?? null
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
    this.aimed = "power" in piece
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

  /** The slot is free: what waited for it comes in. */
  private nextPower(): void {
    const next = this.queue.shift()
    if (next) this.held = next
  }

  /** A power for the slot now, or as soon as it is free. */
  give(power: PowerKind): void {
    if (this.held === null && !this.armed) this.held = power
    else this.queue.push(power)
  }

  // ─── A dragon's trick ──────────────────────────────────────────────────────

  /** Creatures in the jar, smallest kind first, then lowest. */
  private creatures(): Body[] {
    return this.phys.bodies.filter((b) => !b.dead && b.tier >= 0 && b.id !== this.nestEgg).sort((a, b) => a.tier - b.tier || b.y - a.y || a.id - b.id)
  }

  /** The nearest pair of each kind that has two, smallest kind first. */
  private twins(): [Body, Body][] {
    const out: [Body, Body][] = []
    const all = this.creatures()
    for (let tier = 0; tier < EGG; tier++) {
      const same = all.filter((b) => b.tier === tier)
      let best: [Body, Body] | null = null
      let near = Infinity
      for (let i = 0; i < same.length; i++) {
        for (let j = i + 1; j < same.length; j++) {
          const a = same[i] as Body
          const b = same[j] as Body
          const d = Math.hypot(a.x - b.x, a.y - b.y)
          if (d < near) {
            near = d
            best = [a, b]
          }
        }
      }
      if (best) out.push(best)
    }
    return out
  }

  /** Whether a trick would do anything in the jar as it is. */
  trickHelps(trick: TrickKind): boolean {
    if (trick === "flame") return this.creatures().some((b) => b.tier <= 1)
    if (trick === "petals" || trick === "honey") return this.twins().length > 0
    if (trick === "snow") return this.creatures().some((b) => b.tier >= 2)
    if (trick === "spark") return this.creatures().some((b) => b.tier < EGG)
    return this.creatures().length > 0
  }

  /** The dragon flies through the jar and does its trick. */
  private letTrickGo(trick: TrickKind): boolean {
    this.armed = false
    this.stats.powersUsed += 1
    this.current = { tier: this.waiting ?? this.serve() }
    this.waiting = null
    this.nextPower()
    this.cooldown = DROP_COOLDOWN
    // What a trick or a power sets off was meant, and is one chain of its own.
    this.chain = 0
    this.aimed = true
    const at: [number, number][] = []
    const mark = (b: Body) => at.push([b.x, b.y])
    if (trick === "flame") {
      for (const b of this.creatures()) {
        if (b.tier > 1) continue
        mark(b)
        b.dead = true
        this.stats.score += kindOf(b.tier).points
      }
    } else if (trick === "petals") {
      const pair = this.twins().at(-1)
      if (pair) this.bring(pair, mark)
    } else if (trick === "honey") {
      for (const pair of this.twins().slice(0, 4)) this.bring(pair, mark)
    } else if (trick === "moonlight") {
      this.floatTicks = Math.round(TICK_HZ * 1.3)
      for (const b of this.creatures()) mark(b)
    } else if (trick === "spark") {
      for (const b of this.creatures().slice(0, 3)) {
        if (b.tier >= EGG) continue
        mark(b)
        b.tier += 1
        this.phys.setRadius(b, radiusOf(b.tier))
      }
    } else {
      for (const b of this.creatures().reverse().slice(0, 3)) {
        if (b.tier < 2) continue
        mark(b)
        b.tier = Math.max(0, b.tier - 2)
        this.phys.setRadius(b, radiusOf(b.tier))
      }
    }
    this.phys.sweep()
    this.phys.wakeAll()
    this.events.push({ type: "trick", trick, at })
    this.aim(this.aimX)
    return true
  }

  /** Two alike are carried together: they merge where the lower one is. */
  private bring([a, b]: [Body, Body], mark: (b: Body) => void): void {
    mark(a)
    mark(b)
    const [low, high] = a.y >= b.y ? [a, b] : [b, a]
    high.x = low.x
    high.y = low.y
    this.merge(low, high)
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
    if (isTrick(this.held) && !this.trickHelps(this.held)) return false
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
    if (this.cooldown > 0) {
      this.cooldown -= 1
      if (this.cooldown === 0 && this.early !== null) {
        this.aim(this.early)
        this.drop()
      }
    }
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
    const shake = jar.shake
    if (shake) {
      const phase = this.tick % Math.round(shake.every * TICK_HZ)
      const at = Math.round((shake.every - 1) * TICK_HZ)
      if (phase === at - Math.round(shake.warn * TICK_HZ)) this.events.push({ type: "shake-warn" })
      this.shaking = phase >= at - Math.round(shake.warn * TICK_HZ) && phase < at
      if (phase === at) {
        this.phys.wakeAll()
        // Every creature hops, the small ones highest: what lay underneath gets a turn on top.
        for (const b of this.phys.bodies) if (!b.dead) b.vy -= shake.hop / Math.sqrt(b.r)
        this.events.push({ type: "shake" })
      }
    }
    // A rocking jar keeps everything awake; a gust wakes the jar.
    const sleepy = !jar.tilt && this.gustDir === 0 && this.floatTicks <= 0
    if (!sleepy && this.phys.canSleep) this.phys.wakeAll()
    this.phys.canSleep = sleepy
    this.phys.gx = gx
    this.phys.gy = gy
    if (this.floatTicks > 0) {
      // The moon's light: everything drifts up, then comes down again somewhere new.
      this.floatTicks -= 1
      this.phys.gx = Math.sin(this.tick * 0.05) * 9
      this.phys.gy = this.floatTicks > TICK_HZ * 0.5 ? -9 : 9
    }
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
      if (a.tier === b.tier && a.tier >= 0) {
        const matched = a.id === this.fresh || b.id === this.fresh
        if (matched) this.aimed = true
        this.merge(a, b)
        if (matched) this.matched((a.x + b.x) / 2, Math.min(a.y, b.y))
      }
    }
    // What was let go touched another kind first, or came to rest alone: the row of matches starts again.
    if (this.fresh !== null) {
      const id = this.fresh
      const body = this.phys.bodies.find((b) => b.id === id && !b.dead)
      const missed = !body || body.age > TICK_HZ * 1.5 || this.phys.touches.some((t) => t.a.id === id || t.b.id === id)
      if (missed) {
        this.fresh = null
        this.match = 0
        this.eye = Math.max(0, this.eye - 1)
      }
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

  /** What was let go landed first on its twin: points for the aim, more for each in a row. */
  private matched(x: number, y: number): void {
    const twin = this.phys.bodies.at(-1)
    const tier = twin && !twin.dead ? twin.tier : 1
    this.fresh = null
    this.match += 1
    if (this.match > this.stats.bestMatch) this.stats.bestMatch = this.match
    const points = kindOf(tier).points * MATCH_PAYS * (1 + this.eye)
    this.eye = Math.min(MATCH_MOST, this.eye + 1)
    this.stats.score += points
    this.events.push({ type: "match", run: this.match, points, x, y })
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
    return this.aimed ? this.chain + Math.floor(this.streak / 3) : 1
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
    this.events.push({ type: "merge", tier: up, id: born.id, x, y, chain: this.chain, mult, aimed: this.aimed, points })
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
    this.early = null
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
    this.fresh = null
  }

  /** Carry on after an overflow: the top is swept away. */
  revive(): void {
    if (!this.over) return
    this.sweepTop()
    this.over = false
    this.revives += 1
    this.cooldown = DROP_COOLDOWN
  }

  // ─── A jar kept for later ──────────────────────────────────────────────────

  /** Nothing falling to its twin, no chain running, no power in the air, nothing still to be told: kept now, the jar comes back just as it is. */
  get atRest(): boolean {
    return this.fresh === null && this.chainTicks <= 0 && this.roar === null && this.powers.size === 0 && this.events.length === 0
  }

  /** The jar as it is, to be put away and carried on with later. Plain numbers and words. */
  keep(): KeptJar {
    // Plus zero: JSON has no minus zero.
    const round = (n: number) => Math.round(n * 1000) / 1000 + 0
    const bodies = this.phys.bodies.filter((b) => !b.dead && b.tier >= 0)
    // A power still in the air goes back to its slot.
    const flying = this.phys.bodies.map((b) => (b.dead ? null : (this.powers.get(b.id) ?? null))).filter((p): p is PowerKind => p !== null)
    const held = this.armed && "power" in this.current ? this.current.power : this.held
    const powers = [...(held ? [held] : []), ...flying, ...this.queue]
    return {
      bodies: bodies.map((b) => [b.tier, round(b.x), round(b.y), round(b.angle)] as const),
      egg: bodies.findIndex((b) => b.id === this.nestEgg),
      hatched: this.nestHatched,
      rng: this.rng.state,
      gust: this.gustSign,
      tick: this.tick,
      now: "tier" in this.current ? this.current.tier : (this.waiting ?? this.next),
      next: this.next,
      powers,
      magic: this.magic,
      streak: this.streak,
      match: this.match,
      eye: this.eye,
      merged: this.mergedSinceDrop,
      paired: this.paired,
      revives: this.revives,
      over: this.over,
      stats: { ...this.stats, made: [...this.stats.made] },
    }
  }

  /** Carry on with a jar put away earlier, settled where it was. */
  resume(kept: KeptJar): void {
    this.phys.bodies.length = 0
    this.powers.clear()
    this.nestEgg = null
    kept.bodies.forEach(([tier, x, y, angle], i) => {
      const body = this.phys.add(tier, x, y, radiusOf(tier))
      body.angle = angle
      body.age = SETTLE_TICKS
      if (i === kept.egg) this.nestEgg = body.id
    })
    this.nestHatched = kept.hatched
    this.rng.state = kept.rng
    this.gustSign = kept.gust < 0 ? -1 : 1
    this.tick = kept.tick
    this.current = { tier: kept.now }
    this.next = kept.next
    this.armed = false
    this.waiting = null
    this.held = kept.powers[0] ?? null
    this.queue.splice(0, this.queue.length, ...kept.powers.slice(1))
    this.magic = kept.magic
    this.streak = kept.streak
    this.match = kept.match
    this.eye = kept.eye
    this.mergedSinceDrop = kept.merged
    this.paired = kept.paired
    this.dropsMade = kept.stats.drops
    this.revives = kept.revives
    this.over = kept.over
    Object.assign(this.stats, { ...kept.stats, made: [...kept.stats.made] })
    this.events.length = 0
    this.aim(this.jar.width / 2)
  }

  // ─── Setting up ────────────────────────────────────────────────────────────

  /**
   * Creatures already in the jar, before the run starts: rained in one by one
   * until the pile reaches its line, then settled. Nothing they do scores.
   */
  private fill(count: number): void {
    if (count <= 0) return
    // A full stress jar runs close to the line; a half-full daily jar leaves room.
    this.rain(count, this.jar.danger + (this.stress ? 2.2 : (this.twist.under ?? 4)))
    Object.assign(this.stats, { score: 0, merges: 0, bestChain: 0, bestMatch: 0, highest: -1, dragons: 0, made: KINDS.map(() => 0) })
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
