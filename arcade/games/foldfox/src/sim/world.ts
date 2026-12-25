// One run: the runner on its track, stars, power-ups, teaching moments, the
// score and what the run counts for missions. Pure and deterministic, no DOM.

import {
  type Action,
  act,
  airTime,
  BLOCK_H,
  gravity,
  HALF_D,
  HEDGE_H,
  jumpSpeed,
  laneX,
  type Move,
  newRunner,
  type Obstacle,
  OBST_HALF_W,
  type Runner,
  runnerHeight,
  speedAt,
  STEP,
  step,
  supportAt,
  TICK,
} from "./physics.ts"
import { biomeAt, type Form, type Item, type PowerKind, type Sheet, type Star, Track } from "./track.ts"

/** Everything that runs for a while: power-ups, and what a sheet was folded into. */
export type Timed = PowerKind | Form
export const TIMED: readonly Timed[] = ["plane", "boat", "hopper", "fan", "gold"]
export const isForm = (kind: Timed): kind is Form => kind === "plane" || kind === "boat" || kind === "hopper"

/** The ways to fold each shape: two swipes, and three once a child has folded many. */
export const FOLDS: Record<Form, { readonly short: readonly (readonly Action[])[]; readonly long: readonly (readonly Action[])[] }> = {
  plane: {
    short: [
      ["left", "right"],
      ["right", "left"],
    ],
    long: [
      ["left", "right", "jump"],
      ["right", "left", "jump"],
      ["jump", "left", "right"],
    ],
  },
  boat: {
    short: [
      ["jump", "left"],
      ["jump", "right"],
    ],
    long: [
      ["jump", "left", "slide"],
      ["jump", "right", "slide"],
      ["slide", "right", "left"],
    ],
  },
  hopper: {
    short: [
      ["slide", "jump"],
      ["slide", "left"],
      ["slide", "right"],
    ],
    long: [
      ["slide", "jump", "slide"],
      ["slide", "left", "jump"],
      ["slide", "right", "jump"],
    ],
  },
}
/** Folds ever made before a sheet may ask for three, and what the longer fold adds to its shape, seconds. */
export const LONG_FROM = 30
export const LONG_ADDS = 2

/** How this sheet folds: the same sheet always the same way. */
export function waysOf(sheet: Sheet, folded: number): readonly Action[] {
  const n = Math.floor(sheet.z * 7.3)
  const set = FOLDS[sheet.form][folded >= LONG_FROM && n % 2 === 0 ? "long" : "short"]
  return set[Math.floor(n / 2) % set.length] as readonly Action[]
}

/** Seconds a lesson or a fold stands still, or other moves that come, before the move is shown plainly; and how long it is shown so at the least. */
const PLAIN_AFTER = 3
const PLAIN_TRIES = 3
const PLAIN_FOR = 1.8
/** Then it is made for the child: after so many other moves, or seconds, or seconds with no touch at all. */
const SHOW_TRIES = 6
const SHOW_AFTER = 7
const SHOW_IDLE = 12
/** A sheet nobody has touched is in no hurry. */
const SHOW_SHEET = 30

export type WorldEvent =
  | { readonly type: "jump" }
  | { readonly type: "land"; readonly hard: boolean }
  | { readonly type: "slide" }
  /** A slide asked for in the air: down at once, and a slide on landing. */
  | { readonly type: "dive" }
  | { readonly type: "lane"; readonly dir: -1 | 1 }
  | { readonly type: "star"; readonly streak: number; readonly x: number; readonly y: number; readonly z: number; readonly pulled: boolean }
  | { readonly type: "power"; readonly kind: PowerKind; readonly x: number; readonly y: number; readonly z: number }
  | { readonly type: "power-end"; readonly kind: Timed }
  | { readonly type: "crash"; readonly obstacle: Obstacle }
  | { readonly type: "guard"; readonly obstacle: Obstacle }
  | { readonly type: "bump"; readonly obstacle: Obstacle }
  | { readonly type: "near"; readonly bonus: number }
  | { readonly type: "pal"; readonly x: number; readonly y: number; readonly z: number }
  | { readonly type: "cleared"; readonly kind: "hedge" | "arch" }
  | { readonly type: "biome"; readonly index: number }
  | { readonly type: "taught"; readonly move: Move }
  /** A sheet reached: the child folds it. Then each fold, and the shape it makes. */
  | { readonly type: "sheet"; readonly form: Form }
  | { readonly type: "fold"; readonly step: number }
  | { readonly type: "folded"; readonly form: Form }
  /** The boat goes through something, the hopper springs off something. */
  | { readonly type: "smash"; readonly obstacle: Obstacle }
  | { readonly type: "boing"; readonly obstacle: Obstacle }
  /** A move that does nothing now: a lesson or a fold asks for another. */
  | { readonly type: "wobble" }
  /** A move done for a child it would not come from. */
  | { readonly type: "shown" }
  /** A press that cannot move the runner now: off the road's edge, or in the air. It still gets an answer. */
  | { readonly type: "nudge"; readonly action: Action }

/** What a run counts, for missions and the results card. */
export type RunCounts = {
  stars: number
  hops: number
  ducks: number
  near: number
  lanes: number
  powers: number
  planes: number
  roof: number
  carts: number
  /** The land it is in, by index. */
  biome: number
  /** Gates into another land run through. */
  gates: number
  /** Lands run in, one bit each. */
  seen: number
  folds: number
  smashes: number
  boings: number
  /** Stars taken one after another, with no pause between. */
  streak: number
  bestStreak: number
  /** Pal pieces found. */
  pals: number
}

export const emptyCounts = (): RunCounts => ({ stars: 0, hops: 0, ducks: 0, near: 0, lanes: 0, powers: 0, planes: 0, roof: 0, carts: 0, biome: 0, gates: 0, seen: 0, folds: 0, smashes: 0, boings: 0, streak: 0, bestStreak: 0, pals: 0 })

/** How long each power-up lasts, seconds. The crane's guard lasts until it is used. */
export const POWER_TIME: Record<Timed, number> = { plane: 6.5, boat: 8, hopper: 9, fan: 9, gold: 10, crane: 0 }
/** How much quicker the hopper leaves the ground: high enough to clear anything. */
export const SPRING = 1.72
/** Stars a smash or a boing shakes loose. */
export const LOOSE = 2
/** Seconds before the last moment a hedge can be jumped at: two slow frames. */
const LAST = 0.06
/** Seconds without a star that end a chain of them. */
export const CHAIN = 1.1
export const FLY_Y = 4.3
/** How far ahead the fan pulls stars from, metres. */
export const FAN_REACH = 26
/** A press this long before it can happen still happens (a jump pressed just before landing). */
export const BUFFER = 0.2
/** Points for slipping past a wall or cart at the last moment, times the multiplier. */
export const NEAR_BONUS = 25

export type WorldOptions = {
  readonly seed: number
  /** Moves already learned: no teaching moment for them. */
  readonly learned?: readonly Move[]
  /** Start with a paper plane, from a gift. */
  readonly headStart?: boolean
  /** The heaviest representative load: deep in a run, every effect on, nothing can end it. */
  readonly stress?: boolean
  /** Nothing ends the run (the title screen's runner). */
  readonly invincible?: boolean
  /** Score multiplier, from the child's rank. */
  readonly multiplier?: number
  /** Where it starts (stress starts deep). */
  readonly from?: number
  /** Quiet help for a child whose runs have been short, 0 to 1. */
  readonly ease?: number
  /** What sheets may fold into; none, no sheets. */
  readonly forms?: readonly Form[]
  /** Sheets this child has folded before. */
  readonly folded?: number
  /** The lands the road passes through, in order, and which of them it starts in. */
  readonly lands?: readonly number[]
  readonly startLand?: number
}

export class World {
  readonly track: Track
  readonly runner: Runner
  readonly start: number
  readonly multiplier: number
  readonly counts: RunCounts = emptyCounts()
  status: "running" | "crashed" = "running"
  /** Somebody has made a move in it. */
  moved = false
  /** The obstacle it crashed into. */
  crashedInto: Obstacle | null = null
  /** Seconds of play, unscaled by teaching. */
  time = 0
  /** Time runs this much slower in a teaching moment. */
  timeScale = 1
  /** Seconds left of each timed power-up. */
  readonly power: Record<Timed, number> = { plane: 0, boat: 0, hopper: 0, fan: 0, gold: 0, crane: 0 }
  /** Seconds each was given when it began: its ring is measured against this. */
  readonly given: Record<Timed, number> = { plane: 0, boat: 0, hopper: 0, fan: 0, gold: 0, crane: 0 }
  /** The crane's guard is up. */
  guard = false
  /** Seconds in which nothing is solid. */
  ghost = 0
  /** What a teaching moment is asking for now, or null. */
  teaching: { readonly move: Move; readonly dir: -1 | 0 | 1; readonly obstacle: Obstacle } | null = null
  /** A sheet being folded: time stands still, and the next swipe it wants. */
  folding: { readonly form: Form; readonly ways: readonly Action[]; readonly want: Action; readonly step: number } | null = null
  readonly events: WorldEvent[] = []
  readonly revives: number[] = []

  private readonly learned: Set<Move>
  private readonly stress: boolean
  private readonly invincible: boolean
  private acc = 0
  private buffered: { action: Action; until: number } | null = null
  private passedTo: number
  private lastLane = { from: 1, at: -10 }
  private biome = 0
  private readonly lands: readonly number[]
  private readonly landFrom: number
  /** Sheets folded before this run. */
  readonly folded: number
  private lastStar = -10
  /** Time comes back slowly after the host's pause. */
  private waking = false
  private flyY: number | null = null
  private justTaught: Move | null = null
  /** The right move, pressed before its spot in a teaching moment: done at the spot. */
  private held: { action: Action; obstacle: Obstacle; move: Move } | null = null
  private readonly answered = new Set<number>()
  /** What is asked for now, seconds it has stood still for it, other moves that came instead, and seconds it has been shown plainly. */
  private asked = ""
  private waited = 0
  private tries = 0
  private plain = 0
  /** Moves done for the child in this run: asked for again, they are shown plainly at once. */
  private readonly showed = new Set<Action>()
  /** The last crease of this sheet was made for the child. */
  private made = false
  /** The move now made is the game's own. */
  private showing = false
  /** A lesson's move carries the runner to here before another is taken. */
  private carried = 0

  constructor(options: WorldOptions) {
    this.start = options.from ?? 0
    this.stress = options.stress ?? false
    this.invincible = (options.invincible ?? false) || this.stress
    this.multiplier = options.multiplier ?? 1
    this.learned = new Set(options.learned ?? [])
    const intro = this.stress || this.learned.size >= 3 ? [] : (["hop-row", "duck-row", "side-step", "ramp-up"] as const).filter((id) => !this.learned.has(moveOf(id)))
    this.track = new Track(options.seed, { intro, from: this.start, noItems: this.stress, noPals: this.stress || (options.invincible ?? false), ease: options.ease ?? 0, forms: this.invincible ? [] : (options.forms ?? []) })
    this.runner = newRunner(this.start, 1)
    this.passedTo = this.start
    this.folded = options.folded ?? 0
    this.lands = options.lands ?? [0, 1, 2, 3, 4]
    this.landFrom = Math.max(0, this.lands.indexOf(options.startLand ?? this.lands[0] ?? 0))
    this.biome = biomeAt(this.start)
    this.counts.biome = this.landAt(this.start)
    this.counts.seen = 1 << this.counts.biome
    if (options.headStart) this.takePower("plane", POWER_TIME.plane + 2)
    if (this.stress) {
      this.power.fan = 1e9
      this.power.gold = 1e9
      this.guard = true
    }
    this.track.extend(this.start + 160)
  }

  get distance(): number {
    return this.runner.z - this.start
  }

  get speed(): number {
    return speedAt(this.runner.z, this.track.ease)
  }

  get score(): number {
    return (Math.floor(this.distance) + this.counts.near * NEAR_BONUS) * this.multiplier + this.counts.stars * 10
  }

  get flying(): boolean {
    return this.flyY !== null
  }

  /** The land at a depth. */
  landAt(z: number): number {
    return this.lands[(this.landFrom + biomeAt(z)) % this.lands.length] ?? 0
  }

  get biomeIndex(): number {
    return this.landAt(this.runner.z)
  }

  /** How much of a timed thing is left, 1 to 0. */
  left(kind: Timed): number {
    return this.given[kind] > 0 ? Math.max(0, Math.min(1, this.power[kind] / this.given[kind])) : 0
  }

  /** The folded shape it goes as now, if any. */
  get form(): Form | null {
    return this.power.plane > 0 ? "plane" : this.power.boat > 0 ? "boat" : this.power.hopper > 0 ? "hopper" : null
  }

  /** A move from the child. Held a moment if it cannot happen yet. */
  input(action: Action): void {
    if (this.status !== "running") return
    this.moved = true
    this.askedFor()
    if (this.folding) {
      this.fold(action)
      return
    }
    // The newest move wins: one still waiting never comes back to undo it. A step off the road's edge is not kept.
    this.buffered = null
    if (this.apply(action)) return
    // A jump in the air is kept a moment for the landing: it is answered then, or when the moment has gone.
    if (action === "jump") this.buffered = { action, until: this.time + BUFFER }
    else this.events.push({ type: "nudge", action })
  }

  /**
   * What a jump would do now, for a thumb that rests on the glass and may yet
   * swipe. "good": it clears the hedge ahead, or a lesson asks for it. "last":
   * a moment later it would not. null: nothing here to jump.
   */
  get jump(): "good" | "last" | null {
    const r = this.runner
    if (this.status !== "running" || this.folding || this.flyY !== null || this.held) return null
    if (this.teaching) return this.teaching.move === "jump" ? "good" : null
    if ((!r.grounded && r.coyote <= 0) || this.power.boat > 0) return null
    const speed = this.speed
    const g = gravity(speed)
    const v = jumpSpeed(speed) * (this.power.hopper > 0 ? SPRING : 1)
    const root = Math.sqrt(Math.max(0, v * v - 2 * g * Math.max(0, HEDGE_H - r.y)))
    // Seconds from the jump until its feet are over a hedge, and until they are not.
    const up = (v - root) / g
    const down = (v + root) / g
    for (const o of this.track.near(r.z, r.z + speed * down + 1)) {
      if (o.kind !== "hedge" || o.broken || o.lane !== r.lane) continue
      const d = o.z - (r.z + HALF_D)
      if (d <= 0) continue
      if (d <= speed * (up + LAST)) return "last"
      return d + o.len + HALF_D * 2 <= speed * down ? "good" : null
    }
    return null
  }

  /** One swipe of a fold: the right one creases the paper, any other is a wobble. */
  private fold(action: Action): void {
    const f = this.folding
    if (!f) return
    if (action !== f.want) {
      this.tries += 1
      this.events.push({ type: "wobble" })
      return
    }
    this.made = this.showing
    this.events.push({ type: "fold", step: f.step })
    const next = f.ways[f.step + 1]
    if (next) {
      this.folding = { ...f, want: next, step: f.step + 1 }
      return
    }
    this.folding = null
    this.counts.folds += 1
    this.events.push({ type: "folded", form: f.form })
    this.takePower(f.form, POWER_TIME[f.form] + (f.ways.length > 2 ? LONG_ADDS : 0))
    this.ghost = Math.max(this.ghost, 0.8)
    this.timeScale = 0.25
    this.buffered = null
  }

  /** How the move asked for is to be shown: plainly, once it has not come for a while or others came instead. */
  get help(): "plain" | null {
    return this.asked !== "" && this.plain > 0 ? "plain" : null
  }

  /**
   * Time stands still for a lesson or a fold, but not for ever: a child who
   * knows only how to tap, or does nothing, sees the move more plainly, and
   * then it is made for them and the run goes on.
   */
  private helpOn(dt: number): void {
    const move = this.askedFor()
    if (move === null || (this.folding === null && this.timeScale > 0)) return
    this.waited += dt
    // A move made for them before is shown plainly at once, and theirs to make as long as any.
    if (this.made || this.showed.has(move) || this.waited >= PLAIN_AFTER || this.tries >= PLAIN_TRIES) this.plain += dt
    const tried = this.tries > 0 || this.made || (this.folding?.step ?? 0) > 0
    if (this.plain < PLAIN_FOR || (this.tries < SHOW_TRIES && this.waited < (tried ? SHOW_AFTER : this.folding ? SHOW_SHEET : SHOW_IDLE))) return
    if (this.folding === null && !this.runner.grounded) return
    this.showed.add(move)
    this.showing = true
    this.events.push({ type: "shown" })
    if (this.folding) this.fold(move)
    else this.apply(move)
    this.showing = false
  }

  /** The move a lesson or a crease asks for now. The waiting for it begins with it, and not a frame later. */
  private askedFor(): Action | null {
    const t = this.teaching
    const f = this.folding
    const ask = f ? `fold ${f.step}` : t ? `lesson ${t.obstacle.id}` : ""
    if (ask !== this.asked) {
      this.asked = ask
      this.waited = 0
      this.tries = 0
      this.plain = 0
      if (f === null || f.step === 0) this.made = false
    }
    if (f) return f.want
    if (!t) return null
    return t.move === "lane" ? (t.dir < 0 ? "left" : "right") : t.move === "jump" ? "jump" : "slide"
  }

  /** Time stopped for a lesson with the runner in the air: it is set down where it is, for nothing can be jumped from there. */
  private setDown(dt: number): void {
    const r = this.runner
    if (r.grounded || this.teaching === null || this.timeScale > 0) return
    r.y = Math.max(r.support, r.y - 9 * dt)
    r.vy = 0
    if (r.y > r.support) return
    r.grounded = true
    // A jump pressed on the way down.
    const next = this.buffered?.action
    this.buffered = null
    if (next) this.apply(next)
  }

  /** After the host's pause: time comes back over about a second, so nobody lands in a wall. */
  wake(): void {
    if (this.status !== "running") return
    this.timeScale = Math.min(this.timeScale, 0.08)
    this.waking = true
  }

  private apply(action: Action): boolean {
    const r = this.runner
    // In a teaching moment, the right jump or slide pressed early waits for its spot: it always works.
    if (this.held && action === this.held.action) return true
    const t = this.teaching
    if (t && (t.move === "jump" || t.move === "slide") && action === t.move && this.held === null) {
      const d = t.obstacle.z - (r.z + HALF_D)
      if (d > teachDistance(t.move, this.speed) + 0.05) {
        this.held = { action, obstacle: t.obstacle, move: t.move }
        this.answered.add(t.obstacle.id)
        this.teaching = null
        return true
      }
    }
    if (this.flyY !== null) {
      // In the air on a plane only lanes change.
      if (action !== "left" && action !== "right") {
        this.events.push({ type: "nudge", action })
        return true
      }
    }
    // A lesson cannot be failed: any other move while it asks, or before what was asked is behind, is a wobble.
    if ((t && !this.answers(action)) || (!t && (this.held !== null || r.z < this.carried))) {
      if (t) this.tries += 1
      this.events.push({ type: "wobble" })
      return true
    }
    const lane = r.lane
    const grounded = r.grounded
    const ok = act(r, action, this.speed, this.power.hopper > 0 ? SPRING : 1)
    if (!ok) return false
    if (action === "left" || action === "right") {
      this.lastLane = { from: lane, at: this.time }
      this.counts.lanes += 1
      this.events.push({ type: "lane", dir: action === "left" ? -1 : 1 })
    } else if (action === "jump") this.events.push({ type: "jump" })
    else if (action === "slide") this.events.push({ type: grounded ? "slide" : "dive" })
    this.answerTeaching(action)
    return true
  }

  /** Advance by dt seconds of the frame. */
  update(dt: number): void {
    if (this.status !== "running") return
    this.setDown(Math.min(dt, 0.1))
    this.helpOn(Math.min(dt, 0.1))
    if (this.folding) return
    this.acc += Math.min(dt, 0.1) * this.timeScale
    while (this.acc >= TICK && this.status === "running" && !this.folding) {
      this.acc -= TICK
      this.tick()
    }
    this.updateTeaching(dt)
  }

  private tick(): void {
    const r = this.runner
    this.time += TICK
    const speed = this.speed
    this.track.extend(r.z + 160)

    if (this.buffered) {
      if (this.time > this.buffered.until) {
        this.events.push({ type: "nudge", action: this.buffered.action })
        this.buffered = null
      }
      else if (this.apply(this.buffered.action)) this.buffered = null
    }
    if (this.held) {
      const h = this.held
      const d = h.obstacle.z - (r.z + HALF_D)
      if (Math.abs(r.x - laneX(h.obstacle.lane)) > 0.5 || d < -1) this.held = null
      else if (d <= teachDistance(h.move, speed) && act(r, h.action, speed)) {
        this.held = null
        this.events.push({ type: h.move === "jump" ? "jump" : "slide" })
        this.learned.add(h.move)
        this.justTaught = h.move
        this.carried = h.obstacle.z + h.obstacle.len + HALF_D
      }
    }

    // Power-ups wear off.
    for (const kind of TIMED) {
      if (this.power[kind] <= 0) continue
      this.power[kind] -= TICK
      if (this.power[kind] <= 0) {
        this.power[kind] = 0
        if (kind === "plane") {
          this.flyY = null
          r.vy = 0
        }
        if (isForm(kind)) this.ghost = Math.max(this.ghost, 1.6)
        this.events.push({ type: "power-end", kind })
      }
    }
    // Safety never runs out inside something, nor right in front of it.
    if (this.ghost > 0 && (this.ghost > TICK || this.clearHere(speed))) this.ghost = Math.max(0, this.ghost - TICK)

    const wasGrounded = r.grounded
    const vyBefore = r.vy
    const ghost = this.ghost > 0 || this.invincible
    const hit = step(r, this.track.near, TICK, speed, ghost, this.flyY)
    if (ghost && this.flyY === null) {
      // Nothing is solid, but nobody runs inside a block: step up onto it.
      const s = supportAt(this.track.near, r.x, r.z)
      if (s > r.y + STEP && r.vy <= 0) {
        r.y = s
        r.vy = 0
        r.grounded = true
      }
    }
    if (hit.landed && !wasGrounded) this.events.push({ type: "land", hard: vyBefore < -9 })
    if (hit.bump) {
      this.counts.streak = 0
      this.events.push({ type: "bump", obstacle: hit.bump })
    }
    if (hit.crash) {
      const o = hit.crash
      const low = o.kind === "hedge" || o.kind === "arch" || o.kind === "cart"
      if (this.power.boat > 0 && low) {
        o.broken = true
        this.counts.smashes += 1
        this.counts.stars += LOOSE
        this.events.push({ type: "smash", obstacle: o })
      } else if (this.power.hopper > 0 && !r.grounded) {
        o.broken = true
        r.vy = jumpSpeed(speed) * 1.3
        this.counts.boings += 1
        this.counts.stars += LOOSE
        this.events.push({ type: "boing", obstacle: o })
      } else if (this.power.boat > 0 || this.power.hopper > 0) {
        // The shape takes the knock and comes unfolded.
        const kind = this.power.boat > 0 ? "boat" : "hopper"
        this.power[kind] = 0
        o.broken = true
        this.ghost = Math.max(this.ghost, 1.2)
        this.events.push({ type: "guard", obstacle: o }, { type: "power-end", kind })
      } else if (this.guard) {
        this.guard = false
        hit.crash.broken = true
        this.ghost = Math.max(this.ghost, 0.8)
        this.events.push({ type: "guard", obstacle: hit.crash })
      } else {
        this.status = "crashed"
        this.crashedInto = hit.crash
        this.counts.streak = 0
        this.events.push({ type: "crash", obstacle: hit.crash })
        return
      }
    }

    if (r.grounded && r.support >= BLOCK_H - 0.01) this.counts.roof += speed * TICK
    this.collect()
    this.passObstacles()
    this.reachSheet()

    const biome = biomeAt(r.z)
    if (biome !== this.biome) {
      this.biome = biome
      const land = this.landAt(r.z)
      this.counts.biome = land
      this.counts.gates += 1
      this.counts.seen |= 1 << land
      this.events.push({ type: "biome", index: land })
    }
    this.track.forget(r.z)
  }

  /** Whether nothing solid is around the runner, or about to be, in its lane. */
  private clearHere(speed: number): boolean {
    const r = this.runner
    for (const o of this.track.near(r.z - HALF_D - 0.1, r.z + HALF_D + speed * 0.3)) {
      if (o.broken || o.kind === "block") continue
      if (Math.abs(r.x - laneX(o.lane)) < OBST_HALF_W + 0.3 || o.lane === r.lane) return false
    }
    return true
  }

  /** A sheet hangs across every lane: reaching it is folding it, unless already in a shape. */
  private reachSheet(): void {
    const r = this.runner
    for (const s of this.track.sheets as Sheet[]) {
      if (s.z > r.z + 0.6) break
      if (s.taken) continue
      s.taken = true
      if (this.form !== null || s.z < r.z - 3) continue
      const ways = waysOf(s, this.folded + this.counts.folds)
      this.folding = { form: s.form, ways, want: ways[0] as Action, step: 0 }
      this.teaching = null
      this.held = null
      this.events.push({ type: "sheet", form: s.form })
      return
    }
  }

  // ─── Stars and power-ups ─────────────────────────────────────────────────

  private collect(): void {
    const r = this.runner
    const h = runnerHeight(r)
    const fan = this.power.fan > 0
    const reach = fan ? FAN_REACH : 0.9
    for (const s of this.track.stars) {
      if (s.z > r.z + reach) break
      if (s.taken || s.z < r.z - 1.5) continue
      const dx = Math.abs(laneX(s.lane) - r.x)
      const dz = s.z - r.z
      const close = Math.abs(dz) < 0.9 && dx < 0.95 && s.y > r.y - 0.4 && s.y < r.y + h + 0.5
      // A pal piece is never pulled: it is taken on its risky line.
      const pulled = fan && !close && dz >= -0.5 && !s.pal
      if (!close && !pulled) continue
      this.takeStar(s, pulled)
    }
    for (const item of this.track.items) {
      if (item.z > r.z + 1) break
      if (item.taken || item.z < r.z - 1.5) continue
      if (Math.abs(item.z - r.z) < 1 && Math.abs(laneX(item.lane) - r.x) < 1 && item.y > r.y - 0.5 && item.y < r.y + runnerHeight(r) + 0.6) this.takeItem(item)
    }
  }

  private takeStar(s: Star, pulled: boolean): void {
    s.taken = true
    if (s.pal) {
      this.counts.pals += 1
      this.events.push({ type: "pal", x: laneX(s.lane), y: s.y, z: s.z })
      return
    }
    const n = this.power.gold > 0 ? 2 : 1
    this.counts.stars += n
    this.counts.streak = this.time - this.lastStar > CHAIN ? 1 : this.counts.streak + 1
    this.lastStar = this.time
    this.counts.bestStreak = Math.max(this.counts.bestStreak, this.counts.streak)
    this.events.push({ type: "star", streak: this.counts.streak, x: laneX(s.lane), y: s.y, z: s.z, pulled })
  }

  private takeItem(item: Item): void {
    item.taken = true
    this.counts.powers += 1
    this.events.push({ type: "power", kind: item.kind, x: laneX(item.lane), y: item.y, z: item.z })
    this.takePower(item.kind, POWER_TIME[item.kind])
  }

  private takePower(kind: Timed, seconds: number): void {
    if (kind === "crane") {
      this.guard = true
      return
    }
    if (isForm(kind)) for (const other of ["boat", "hopper"] as const) this.power[other] = 0
    this.power[kind] = Math.max(this.power[kind], seconds)
    this.given[kind] = this.power[kind]
    if (kind === "plane") {
      this.counts.planes += 1
      this.flyY = FLY_Y
      this.runner.slide = 0
      this.layPlaneStars(seconds)
    }
  }

  /** A weave of stars in the sky for a plane's flight. */
  private layPlaneStars(seconds: number): void {
    const r = this.runner
    const from = r.z + 14
    const to = r.z + this.speed * (seconds - 0.6)
    let lane = r.lane
    let z = from
    let i = 0
    while (z < to) {
      if (i % 9 === 8) lane = Math.max(0, Math.min(2, lane + (lane === 1 ? (Math.floor(z) % 2 === 0 ? -1 : 1) : lane === 0 ? 1 : -1)))
      this.track.stars.push({ z, lane, y: FLY_Y + 0.6, taken: false })
      z += 2.6
      i++
    }
    this.track.stars.sort((a, b) => a.z - b.z)
  }

  // ─── What the run went past ──────────────────────────────────────────────

  private passObstacles(): void {
    const r = this.runner
    const back = r.z - HALF_D - 2.5
    if (back <= this.passedTo) return
    for (const o of this.track.near(this.passedTo, back)) {
      if (o.z <= this.passedTo || o.z > back || o.kind === "block") continue
      const inLane = Math.abs(r.x - laneX(o.lane)) < OBST_HALF_W + 0.3
      if (inLane && !o.broken && this.flyY === null && this.ghost === 0) {
        if (o.kind === "hedge") {
          this.counts.hops += 1
          this.events.push({ type: "cleared", kind: "hedge" })
        } else if (o.kind === "arch") {
          this.counts.ducks += 1
          this.events.push({ type: "cleared", kind: "arch" })
        }
      } else if (!inLane && this.flyY === null && (o.kind === "wall" || o.kind === "cart") && this.lastLane.from === o.lane && this.time - this.lastLane.at < 0.5) {
        this.counts.near += 1
        this.events.push({ type: "near", bonus: NEAR_BONUS * this.multiplier })
      }
      if (o.kind === "cart" && !inLane && this.flyY === null) this.counts.carts += 1
    }
    this.passedTo = back
  }

  // ─── Teaching by play ────────────────────────────────────────────────────
  //
  // The first hedge, arch and pair of walls a new player meets: time slows to
  // a stop just where the move works, a gesture shows, and the right move
  // carries on. Nothing to read.

  private updateTeaching(dt: number): void {
    const r = this.runner
    let want = 1
    this.teaching = null
    if (this.status === "running" && this.form === null && !this.invincible) {
      const speed = this.speed
      for (const o of this.track.near(r.z, r.z + speed * 1.2 + 4)) {
        if (!o.teach || o.teach === "ramp" || this.learned.has(o.teach) || o.broken || this.answered.has(o.id)) continue
        if (Math.abs(r.x - laneX(o.lane)) > 0.5) continue
        const d = o.z - (r.z + HALF_D)
        if (d < 0) continue
        const at = teachDistance(o.teach, speed)
        if (d > at + speed * 0.9) continue
        // Ease to a stop at the spot where the move works.
        want = d <= at + 0.05 ? 0 : Math.max(0.12, Math.min(1, (d - at) / (speed * 0.9)))
        let dir: -1 | 0 | 1 = 0
        if (o.teach === "lane") dir = this.freeSide(o)
        this.teaching = { move: o.teach, dir, obstacle: o }
        break
      }
    }
    // Back to full speed quickly once taught.
    const rate = want > this.timeScale ? (this.waking ? 2 : 4) : 30
    this.timeScale += (want - this.timeScale) * Math.min(1, dt * rate)
    if (want === 0 && this.timeScale < 0.02) this.timeScale = 0
    if (want === 1 && this.timeScale > 0.98) {
      this.timeScale = 1
      this.waking = false
    }
    if (this.justTaught) {
      this.events.push({ type: "taught", move: this.justTaught })
      this.justTaught = null
    }
  }

  private wallIn(lane: number, o: Obstacle): boolean {
    for (const other of this.track.near(o.z - 2, o.z + o.len + 2)) if (other.lane === lane && other.kind === "wall") return true
    return false
  }

  /** The way to the free lane beside a taught wall. */
  private freeSide(o: Obstacle): -1 | 1 {
    const r = this.runner
    for (const dir of [-1, 1] as const) {
      const lane = r.lane + dir
      if (lane < 0 || lane > 2) continue
      if (!this.wallIn(lane, o)) return dir
    }
    return r.lane === 0 ? 1 : -1
  }

  /** Whether a move is the one the lesson shows. */
  private answers(action: Action): boolean {
    const t = this.teaching
    if (!t) return false
    if (t.move === "lane") return action === (t.dir < 0 ? "left" : "right")
    return action === t.move
  }

  private answerTeaching(action: Action): void {
    const t = this.teaching
    if (!t || !this.answers(action)) return
    this.answered.add(t.obstacle.id)
    this.teaching = null
    // A lane change is learned once it reaches a free lane.
    if (t.move === "lane" && this.wallIn(this.runner.lane, t.obstacle)) return
    if (!this.showing) {
      this.learned.add(t.move)
      this.justTaught = t.move
    }
    this.carried = t.obstacle.z + t.obstacle.len + HALF_D
  }

  hasLearned(move: Move): boolean {
    return this.learned.has(move)
  }

  // ─── After a crash ───────────────────────────────────────────────────────

  /** Carry on after a crash (a problem answered): a moment of safety, then on. */
  revive(): void {
    if (this.status !== "crashed") return
    this.status = "running"
    this.revives.push(this.distance)
    if (this.crashedInto) this.crashedInto.broken = true
    this.crashedInto = null
    const r = this.runner
    r.slide = 0
    r.vy = 0
    this.ghost = 2.2
    this.buffered = null
  }

  /** The events since last asked, oldest first. */
  drain(): WorldEvent[] {
    if (this.events.length === 0) return NO_EVENTS
    const out = this.events.splice(0, this.events.length)
    return out
  }
}

const NO_EVENTS: WorldEvent[] = []

function moveOf(piece: string): Move {
  return piece === "hop-row" ? "jump" : piece === "duck-row" ? "slide" : piece === "side-step" ? "lane" : "ramp"
}

/** How far before an obstacle's front the taught move works best. */
export function teachDistance(move: Move, speed: number): number {
  if (move === "jump") return Math.max(1, (speed * airTime(speed)) / 2 - 0.9)
  if (move === "slide") return 1.6
  return speed * 0.4
}
