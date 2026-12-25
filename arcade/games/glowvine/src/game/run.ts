// A run: one level, one endless flight, or the swing behind the title. It
// steps the physics at a fixed rate, turns what happened into feel (petals,
// sparks, squash, a shake, a note), keeps the camera, and draws.

import type { LevelRef } from "../levels.ts"
import type { Flight } from "../save.ts"
import { EndlessGrower, emptyWorld, type Way } from "../sim/endless.ts"
import { type Dot, dropAhead, looking, type Moment, SIGN, wayOf } from "../sim/aim.ts"
import { learner, pilot, steady } from "../sim/pilot.ts"
import { callOf, DT, GRAVITY, HERO_R, MIST_Y, Sim, type SimEvent } from "../sim/sim.ts"
import { type Special, tonight } from "../sim/tonight.ts"
import { buildWorld, type Drop } from "../sim/world.ts"
import type { Backdrop } from "./backdrop.ts"
import { Camera, type Frame } from "./camera.ts"
import { type HeroLook, type Pose, restPose } from "./hero.ts"
import { Caller } from "./calls.ts"
import { placeOf } from "./friend.ts"
import { P, type ParticleKind, Particles } from "./particles.ts"
import { type HeroDraw, render } from "./render.ts"
import { type Sound, stepOf } from "./sound.ts"
import { type Glow, type Look, PALETTES, type Palette, type Trail, TRAILS, type Friend, FRIENDS } from "./theme.ts"

export type RunKind =
  | { readonly kind: "level"; readonly level: LevelRef }
  | { readonly kind: "endless"; readonly seed: number; /** The places flown through, in turn, and the ways to swing met so far. */ readonly places: readonly Look[]; readonly ways: readonly Way[] }
  /** Tonight's garden. */
  | { readonly kind: "night"; readonly day: string; readonly special?: Special | null; readonly look: Look; readonly ways: readonly Way[] }
  /** The flight behind the title and menus: the pilot plays, nothing counts. */
  | { readonly kind: "attract"; readonly seed: number; readonly look: Look }
  /** The stress check: endless at its hardest, the pilot flying, particles full. */
  | { readonly kind: "stress"; readonly seed: number }

export type RunHooks = {
  /** The lantern is reached. */
  onArrive(run: Run): void
  /** The arrival has been seen: time for the card. */
  onFinish(run: Run): void
  /** Endless: Bobbin fell; the run waits for `revive()` or its end. */
  onFall(run: Run): void
  onDrop(drop: Drop): void
  onBerry(count: number): void
  onCall(text: string, big: boolean): void
  /** Bobbin fell. */
  onPop(run: Run): void
  /** A lily pad reached. */
  onCheckpoint(run: Run): void
}

export const noHooks: RunHooks = { onArrive() {}, onFinish() {}, onFall() {}, onDrop() {}, onBerry() {}, onCall() {}, onCheckpoint() {}, onPop() {} }

export type Settings = { readonly calm: () => boolean }

/**
 * For scripted checks only (tools/layout.ts, tools/play.ts): set
 * `window.glowvineAutopilot = true` inside the game's frame and the pilot flies
 * the child's run, so a script can reach a level's end without a person; a
 * number flies it with a child's timing instead (`steady`, that seed).
 */
let steadySeed: number | null = null
let steadyPress: ((sim: Sim) => boolean) | null = null
function autopilot(sim: Sim): boolean | null {
  const on = (globalThis as { glowvineAutopilot?: unknown }).glowvineAutopilot
  if (on === true) return pilot(sim)
  if (typeof on !== "number") return null
  if (steadySeed !== on || !steadyPress) {
    steadySeed = on
    steadyPress = steady(on)
  }
  return steadyPress(sim)
}

/** Endless difficulty for the stress check: as hard as the course gets. */
const STRESS_START = 1500
/** Endless: a signpost, and a cheer, every this many metres. */
const MILESTONE = 100
/** Endless: metres of each place, and over how many the next comes into view. */
export const PLACE_LONG = 300
const PLACE_BLEND = 26

const TRAIL_KIND: Record<Trail["shape"], ParticleKind> = { dust: P.trail, petal: P.petal, leaf: P.petal, star: P.star, bubble: P.bubble, note: P.note, snow: P.shard, heart: P.heart, spark: P.spark, comet: P.star, moon: P.moonlet }

export class Run {
  readonly sim: Sim
  readonly kind: RunKind
  readonly look: Look
  readonly palette: Palette
  readonly camera = new Camera()
  readonly particles = new Particles()
  readonly origin: number
  hero: HeroLook
  glow: Glow
  /** Endless: revives used this run. */
  revives = 0
  /** Its berries and its round are already kept. */
  banked = false
  /** Shown behind a still screen: drawn once, not stepped. */
  scenery = false
  private readonly hooks: RunHooks
  private readonly sound: Sound
  private readonly settings: Settings
  private readonly pose: Pose = restPose()
  private acc = 0
  private px = 0
  private py = 0
  private time = 0
  private vineAge = 9
  private spin = 0
  private squash = 0
  private squashAngle = 0
  private moodTime = 0
  private mood: Pose["mood"] = "calm"
  private blinkAt = 2
  private slow = 0
  private finishedAt = -1
  private bubble = 0
  private trailColor = 0
  private readonly trail: Trail
  private readonly caller = new Caller()
  private readonly places: readonly Look[]
  /** The step of the tune each catch played: the flight, as a song. `sweet`: it answered a sweet release. */
  readonly song: { step: number; sweet: number }[] = []
  private lastQuality: 0 | 1 | 2 = 0
  private self: ((sim: Sim) => boolean) | null = null
  /** At the lantern: how far the arrival has played, 0..1. */
  arrival = 0
  /** Show a child still learning where letting go now would fly to, while a moon drop is ahead. */
  teachAim = false
  /** Who flies along, and where. */
  friend: Friend = FRIENDS[0] as Friend
  private fx = 0
  private fy = 0
  /** The flight to the drop ahead; `now`: let go. Before that, how near the moment is, 0..1. */
  aim: { readonly way: readonly Dot[]; readonly now: boolean; readonly near: number; readonly ring: number; readonly drop: number } | null = null
  private moment: Moment | null = null
  private lookAgain = 0
  /** A look ahead that is not finished: it goes on a slice a frame, for as long as the same vine is held. */
  private ahead: { readonly on: unknown; readonly steps: ReturnType<typeof looking> } | null = null
  private told = 0
  /** The flight is held still, until a child coming back to it presses. `on`: Bobbin hangs on a vine; `off`: in the air. */
  waiting: "on" | "off" | null = null
  /** Seconds a press that woke the flight in the air is not yet a catch. */
  private waking = 0
  /** Turns of what is seen often, so that it never looks the same twice running. */
  private catchWay = 0
  private fallWay = 0
  private spinWay = 0
  /** Turns, and how much of a wiggle is in it. */
  private spinTurns = 1
  private spinRock = 0
  /** Metres the lantern has risen with Bobbin in it. */
  private lift = 0

  constructor(kind: RunKind, hero: HeroLook, glow: Glow, hooks: RunHooks, sound: Sound, settings: Settings, trail: Trail = TRAILS[0] as Trail, had = 1000) {
    const call = callOf(had)
    this.trail = trail
    this.kind = kind
    this.hero = hero
    this.glow = glow
    this.hooks = hooks
    this.sound = sound
    this.settings = settings
    this.places = kind.kind === "endless" && kind.places.length > 0 ? kind.places : []
    if (kind.kind === "night") {
      this.look = kind.look
      this.sim = new Sim(tonight(kind.day, kind.ways, kind.special ?? null), { respawn: true, call })
    } else if (kind.kind === "level") {
      this.look = kind.level.worldData.look
      this.sim = new Sim(buildWorld(kind.level.data), { respawn: true, call })
    } else {
      this.look = kind.kind === "attract" ? kind.look : kind.kind === "stress" ? "peaks" : (this.places[0] ?? "falls")
      const start = kind.kind === "stress" ? STRESS_START : kind.kind === "attract" ? 300 : 0
      const world = emptyWorld()
      if (start > 0) (world.perches[0] as { x: number }).x = start
      const grower = new EndlessGrower(kind.seed, { startAt: start, ...(kind.kind === "endless" ? { ways: kind.ways } : kind.kind === "stress" ? { ways: ["breezes", "snaps", "rings", "floats"] as const } : {}) })
      this.sim = new Sim(world, { respawn: false, grower })
    }
    this.origin = this.sim.world.perches[0]?.x ?? 0
    this.palette = PALETTES[this.look]
    this.px = this.sim.x
    this.py = this.sim.y
    this.particles.calm = settings.calm()
  }

  /** Is the pilot flying? */
  get piloted(): boolean {
    return this.kind.kind === "attract" || this.kind.kind === "stress"
  }

  get metres(): number {
    return Math.max(0, Math.floor(this.sim.maxX - this.origin))
  }

  get status(): "ready" | "flying" | "fallen" | "done" {
    const m = this.sim.mode
    return m === "perch" && !this.sim.started ? "ready" : m === "fallen" ? "fallen" : m === "done" ? "done" : "flying"
  }

  /** Let a simulated child fly it (`settings.pilot`). */
  flySelf(seed: number, better: boolean): void {
    this.self = better ? steady(seed, 0.95) : learner(seed, 0.8)
  }

  /** The place at `x`, for Endless. */
  private placeAt(x: number): Look {
    const n = this.places.length
    if (n === 0) return this.look
    return this.places[Math.max(0, Math.floor((x - this.origin) / PLACE_LONG)) % n] as Look
  }

  private readonly paletteAt = (x: number): Palette => PALETTES[this.placeAt(x)]

  /** The place Bobbin is in, and the one coming into view with how much of it is here. */
  get scene(): { look: Look; next: Look | null; mix: number } {
    const look = this.placeAt(this.sim.x)
    if (this.places.length < 2) return { look, next: null, mix: 0 }
    const into = (this.sim.x - this.origin) % PLACE_LONG
    const left = PLACE_LONG - into
    // Its picture is made a little before it shows, so the change never stutters.
    if (left < PLACE_BLEND * 3) return { look, next: this.placeAt(this.sim.x + PLACE_BLEND * 3), mix: Math.max(0, 1 - left / PLACE_BLEND) }
    return { look, next: null, mix: 0 }
  }

  snapCamera(frame: Frame): void {
    this.camera.snap(frame, this.sim.x, this.sim.y)
  }

  /** Endless: float back up and go on. */
  revive(): void {
    this.revives += 1
    this.sim.revive()
    this.px = this.sim.x
    this.py = this.sim.y
    this.bubble = 1
    this.sound.respawn()
  }

  /** Endless: this flight as it is now, to be gone on with if the page is closed. */
  get flight(): Flight | null {
    if (this.kind.kind !== "endless") return null
    const { seed, places, ways } = this.kind
    const s = this.sim
    return { seed, places: [...places], ways: [...ways], m: this.metres, berries: s.berriesTaken, ticks: s.tick - s.startTick, revives: this.revives, best: this.best ?? 0 }
  }

  /** Go on with a flight the page was closed on. */
  goOn(from: Flight): void {
    this.sim.flyOn(from.m, from.berries, from.ticks)
    this.revives = from.revives
    this.best = from.best
    this.passedBest = from.best > 0 && from.m > from.best
    this.nextMilestone = (Math.floor(from.m / MILESTONE) + 1) * MILESTONE
    this.px = this.sim.x
    this.py = this.sim.y
  }

  /** The lantern on the screen: its middle, and half its height, in pixels. */
  lanternAt(frame: Frame): [number, number, number] {
    const f = this.sim.world.finish
    const { x, y, ppm } = this.camera
    if (!f) return [0, 0, 0]
    return [(f.x + 1.6 - x) * ppm + frame.width / 2, frame.height / 2 - (f.y + this.lift - y) * ppm, 1.6 * ppm]
  }

  /** Coming back from a menu or a pause: in flight, everything stays as it was until the child is ready and presses. */
  holdStill(): void {
    if (this.piloted || this.self || autopilot(this.sim) !== null) return
    const { mode } = this.sim
    if (mode === "swing") this.waiting = "on"
    else if (mode === "air") this.waiting = "off"
  }

  update(dt: number, hold: boolean, frame: Frame): void {
    if (this.waiting !== null) {
      if (!hold) {
        // Only Bobbin breathes, and the sky.
        this.time += dt
        this.feel(dt, this.drawX, this.drawY)
        return
      }
      // On the vine the press is the hand that held it. In the air it only sets things going, unless it stays down.
      this.waking = this.waiting === "off" ? 0.14 : 0
      this.waiting = null
    }
    if (this.waking > 0) {
      this.waking -= dt
      hold = false
    }
    const calm = this.settings.calm()
    this.particles.calm = calm
    let scale = 1
    if (this.slow > 0) {
      this.slow -= dt
      scale = 0.35
    }
    const step = dt * scale
    this.time += step
    this.acc += step
    let steps = 0
    const gold = this.aim?.now === true
    while (this.acc >= DT && steps < 12) {
      this.acc -= DT
      steps++
      this.px = this.sim.x
      this.py = this.sim.y
      const press = this.piloted ? pilot(this.sim) : (autopilot(this.sim) ?? (this.self ? this.self(this.sim) : hold))
      const held = this.sim.mode === "swing"
      this.sim.step(press)
      if (gold && held && this.sim.mode === "air") this.sim.answered()
      for (const e of this.sim.events) this.react(e)
      if (this.piloted && this.sim.mode === "fallen") {
        this.sim.revive()
        this.px = this.sim.x
        this.py = this.sim.y
      }
    }
    if (steps >= 12) this.acc = 0
    this.milestones()
    const k = this.acc / DT
    const hx = this.px + (this.sim.x - this.px) * k
    const hy = this.py + (this.sim.y - this.py) * k + this.lift
    if (this.sim.mode === "done") {
      this.arrival = Math.min(1, this.arrival + step / 1.2)
      // The lantern where a card will leave it in sight: high on an upright screen, to the left on a wide one.
      this.camera.stage = frame.height > frame.width ? [0.5, frame.height < 620 ? 0.2 : 0.27] : frame.height < 460 ? [0.12, 0.52] : [0.27, 0.46]
      // On a tall screen the lantern carries Bobbin up into the sky, the ground still in sight below.
      const rise = this.camera.liftTo(frame, this.sim.world.finish?.y ?? 0)
      if (calm && this.lift !== rise) {
        // Less motion: the lantern is simply there.
        this.lift = rise
        this.camera.snap(frame, this.sim.x, this.sim.y + rise)
      } else this.lift += (rise - this.lift) * Math.min(1, step * 2.4 * this.arrival)
      if (!calm && this.particles.rand() < dt * 9) {
        const f = this.sim.world.finish
        if (f) this.particles.spawn(P.star, f.x + 1.6 + (this.particles.rand() - 0.5) * 7, f.y + this.lift - 3 + this.particles.rand() * 3, 0, 1.6, 1.8, 0.2, "#ffe9a0", 0)
      }
    }
    if (!this.piloted) this.tellStage()
    this.aim = this.teachAim ? this.aimNow() : null
    this.camera.see = this.sim.mode === "swing" && this.sim.anchor ? (dropAhead(this.sim.world, this.sim.anchor.x)?.x ?? null) : null
    this.camera.follow(frame, dt, hx, hy, this.sim.vx, this.sim.vy, calm)
    this.feel(dt, hx, hy)
    // The friend dances round Bobbin in its own way; one that points flies out to a moon drop ahead and circles it.
    const [ox, oy] = placeOf(this.friend.manner, this.time, Math.hypot(this.sim.vx, this.sim.vy))
    let bx = hx + ox
    let by = hy + oy
    const seen = this.friend.does === "point" ? this.sim.world.drops.find((d) => !d.taken && !d.owned && d.x > hx + 1 && d.x < hx + 13) : undefined
    if (seen) {
      bx = seen.x + Math.cos(this.time * 5) * 1.2
      by = seen.y + Math.sin(this.time * 5) * 1
    }
    if (this.friend.kind !== null && this.friend.does === "glow" && !calm && this.particles.rand() < dt * 10) this.particles.spawn(P.star, this.fx, this.fy, 0, -0.4, 0.9, 0.16, this.friend.light, 0)
    if (Math.abs(bx - this.fx) > 14 || this.fx === 0) {
      this.fx = bx
      this.fy = by
    }
    const near = Math.min(1, step * (this.friend.manner === "ride" && !seen ? 16 : 5))
    this.fx += (bx - this.fx) * near
    this.fy += (by - this.fy) * near
    this.particles.update(step, GRAVITY * 0.25)
    if (this.finishedAt >= 0 && this.time - this.finishedAt > 1.7) {
      this.finishedAt = -1
      this.hooks.onFinish(this)
    }
    this.drawX = hx
    this.drawY = hy
  }

  private drawX = 0
  private drawY = 0

  /** The kinds of thing well in sight just now. */
  nearby(): string[] {
    const { x, world } = this.sim
    const by = (o: { readonly x: number }) => o.x > x - 1 && o.x < x + 9
    return [...new Set([...world.anchors.filter(by).map((a) => a.kind), ...world.zones.filter((z) => by(z) || z.rx > 60).map((z) => z.kind), ...(world.hoops.some((h) => by(h) && !h.used) ? ["hoop"] : []), ...(world.caps.some(by) ? ["cap"] : [])])]
  }

  private aimNow(): Run["aim"] {
    const s = this.sim
    if (s.mode !== "swing") {
      this.ahead = null
      this.moment = null
      this.told = 0
      return null
    }
    const { moment } = this
    if (moment && (s.t > moment.to || s.world.drops.find((d) => d.index === moment.drop)?.taken !== false)) {
      this.moment = null
      this.told = 0
    }
    if (!this.moment && this.time >= this.lookAgain && this.vineAge > 0.08) {
      if (this.ahead?.on !== s.anchor) this.ahead = { on: s.anchor, steps: looking(s) }
      const next = this.ahead?.steps.next()
      if (next?.done) {
        this.ahead = null
        this.lookAgain = this.time + 0.1
        // The child has swung on meanwhile: the sign begins now if it should have begun, and lasts as long as any. Found too late to be answered, it waits for the next swing's.
        const m = next.value
        const from = m ? Math.max(m.from, s.t) : 0
        this.moment = m && m.best > s.t + 0.15 ? { ...m, from, to: Math.max(m.to, from + SIGN) } : null
      }
    }
    const m = this.moment
    if (!m) return null
    const left = m.from - s.t
    // Heard as well: a rise into it, and the note itself.
    if (this.told === 0 && left < 0.42) {
      this.told = 1
      this.sound.nearly()
    }
    if (this.told === 1 && left <= 0) {
      this.told = 2
      this.sound.now()
    }
    const drop = s.world.drops.find((d) => d.index === m.drop)
    if (!drop) return null
    // The ring draws in all the way, through the gold, and touches the drop at the very middle of the moment.
    return { way: wayOf(m, s.t, s, s.world, drop), now: left <= 0, near: Math.max(0, Math.min(1, 1 - left / 0.9)), ring: Math.max(0, Math.min(1, (m.best - s.t) / 0.9)), drop: m.drop }
  }

  /** What a score should know of the moment. */
  private tellStage(): void {
    const s = this.sim
    const { stage } = this.sound
    const length = s.world.finish?.x ?? 1200
    const where = { look: this.placeAt(s.x), progress: Math.min(1, Math.max(0, (s.x - this.origin) / length)), ...(this.kind.kind === "night" ? { night: true } : {}) }
    if (s.mode === "done") {
      if (this.finishedAt >= 0) stage.state("lantern", 0, where)
    } else if (s.mode === "popped" || s.mode === "fallen") stage.state("fall", 0, where)
    else if (s.mode === "air" && s.y < 3.5 && s.vy < -3 && s.target() === null) stage.state("danger", 0, where)
    else if (s.sweetRun >= 3 || s.chain >= 8) stage.state("streak", Math.min(1, Math.max(s.sweetRun / 10, s.chain / 30)), where)
    else if (this.kind.kind === "endless" && this.metres > 300) stage.state("rush", Math.min(1, this.metres / 1200), where)
    else stage.state("calm", 0, where)
  }

  /** Turn one thing that happened into feel. */
  private react(e: SimEvent): void {
    const s = this.sim
    const p = this.particles
    const pal = this.places.length > 0 ? this.paletteAt(this.sim.x) : this.palette
    const quiet = this.piloted
    switch (e.k) {
      case "hop":
        p.burst(P.fluff, s.x, s.y - HERO_R, 6, 3, 0.5, 0.25, [this.hero.fur.belly], 0.2)
        this.squash = 0.7
        this.squashAngle = Math.PI / 2
        if (!quiet) this.sound.hop()
        break
      case "attach": {
        this.vineAge = 0
        this.bloomOpens(e.a.x, e.a.y, pal)
        if (!quiet) {
          this.song.push({ step: stepOf(e.chain), sweet: this.lastQuality })
          this.lastQuality = 0
          this.sound.attach(e.chain)
          if (this.friend.kind !== null && this.friend.does === "sing") {
            p.spawn(P.note, this.fx, this.fy + 0.6, 0.4, 1.6, 0.9, 0.3, this.friend.light, 0)
            this.sound.friend(e.chain)
          }
          if (e.chain % 10 === 0) this.hooks.onCall(`${e.chain} swings!`, e.chain >= 10)
        }
        break
      }
      case "release": {
        const quality = e.perfect ? 2 : e.sweet ? 1 : 0
        if (e.sweet) {
          this.spin = 1
          // Forward, back, half round and back, twice, not at all; with none, a small or a great wiggle in it: fifteen ways.
          this.spinWay = this.other(this.spinWay, 5)
          this.spinTurns = [1, -1, 0.5, 2, 0][this.spinWay] as number
          this.spinRock = this.spinTurns === 0 ? 0.12 + p.rand() * 0.08 : [0, 0.05, 0.1][Math.floor(p.rand() * 3)] as number
          this.setMood(p.rand() < 0.6 ? "wow" : "happy", 0.5)
          p.burst(P.spark, s.x, s.y, e.perfect ? 18 : 11, e.perfect ? 9 : 7, 0.6, 0.35, this.glow.colors, 0)
          if (e.perfect) p.spawn(P.ring, s.x, s.y, 0, 0, 0.4, 1.8, this.glow.colors[0] as string)
          // Not every time: the first of a run, then every third.
          if (!quiet && e.run % 3 === 1) this.hooks.onCall(this.caller.say(e.perfect ? "perfect" : "sweet"), e.run >= 10)
        }
        this.lastQuality = quality
        if (!quiet) this.sound.release(quality, e.run, s.chain)
        break
      }
      case "fling":
        p.burst(P.petal, e.a.x, e.a.y, 12, 8, 0.8, 0.3, [pal.petal, pal.petalDeep], 0.4)
        this.spin = 1
        this.spinTurns = 2
        this.spinRock = 0
        this.setMood("wow", 0.7)
        if (!quiet) {
          this.sound.fling()
          if (this.particles.rand() < 0.5) this.hooks.onCall(this.caller.say("fling"), false)
        }
        break
      case "hoop":
        p.burst(P.star, e.h.x, e.h.y, 16, 9, 0.7, 0.3, ["#ffd25c", "#fff7cf", "#ffffff"], 0)
        p.spawn(P.ring, e.h.x, e.h.y, 0, 0, 0.45, 2.4, "#ffe9a0")
        this.setMood("happy", 0.8)
        if (!quiet) {
          this.sound.hoop()
          if (this.particles.rand() < 0.4) this.hooks.onCall(this.caller.say("hoop"), false)
        }
        break
      case "draft":
        p.burst(P.petal, s.x, s.y - 1, 8, 5, 0.9, 0.22, ["#b8ec9a", "#ffffff"], -0.8)
        if (!quiet) this.sound.draft()
        break
      case "moon":
        p.burst(P.star, s.x, s.y, 8, 4, 1, 0.22, ["#ffffff", "#dff2ff"], 0)
        if (!quiet) this.sound.moonlight()
        break
      case "help":
        p.burst(P.star, e.x, e.y + 1, 20, 6, 1.1, 0.3, [pal.cap, "#ffffff", "#ffe9a0"], -0.2)
        if (!quiet) {
          this.sound.help()
          this.hooks.onCall(this.caller.say(e.what === "cap" ? "help" : "sleep"), false)
        }
        break
      case "bounce":
        this.squash = Math.min(1, e.speed / 14)
        this.squashAngle = Math.PI / 2
        p.burst(P.spark, s.x, s.y - HERO_R, 8, 5, 0.5, 0.25, [pal.capSpot, pal.cap], 0.3)
        if (!this.settings.calm()) this.camera.shake = Math.min(0.4, e.speed / 50)
        if (!quiet) this.sound.bounce(e.speed)
        this.setMood("happy", 0.6)
        break
      case "bump":
        if (!quiet) this.sound.bump()
        break
      case "berry":
        p.spawn(P.ring, e.b.x, e.b.y, 0, 0, 0.3, 0.6, pal.berry)
        p.burst(P.spark, e.b.x, e.b.y, 4, 3, 0.35, 0.22, [pal.berry, "#ffffff"], 0)
        if (!quiet) {
          this.sound.berry(e.combo)
          this.hooks.onBerry(s.berriesTaken)
        }
        break
      case "drop":
        // It leaps to Bobbin: a thread of light between the two.
        for (let i = 1; i <= 5; i++) p.spawn(P.star, e.d.x + ((s.x - e.d.x) * i) / 6, e.d.y + ((s.y - e.d.y) * i) / 6, 0, 0, 0.25 + i * 0.06, 0.24, pal.drop, 0)
        p.burst(P.spark, e.d.x, e.d.y, 22, 9, 0.9, 0.45, [pal.drop, "#ffffff", pal.petal], 0)
        p.spawn(P.ring, e.d.x, e.d.y, 0, 0, 0.5, 2.2, pal.drop)
        this.setMood("wow", 0.8)
        if (!quiet) {
          this.sound.drop(e.d.index)
          this.slow = this.settings.calm() ? 0 : 0.16
          this.hooks.onDrop(e.d)
          this.hooks.onCall(this.caller.say("drop"), false)
        }
        break
      case "puff":
        p.burst(P.petal, e.a.x, e.a.y, 14, 4, 1.6, 0.2, ["#ffffff", "#f4f0ff"], -0.3)
        if (!quiet) this.sound.puff()
        break
      case "pop":
        this.fallBursts(e.x, Math.max(e.y, MIST_Y + 0.3), pal)
        if (e.why === "thorn") p.burst(P.fluff, e.x, e.y, 18, 7, 0.8, 0.35, [this.hero.fur.body, this.hero.fur.belly, this.hero.fur.ear], 0.3)
        else p.burst(P.spray, e.x, Math.max(e.y, MIST_Y + 0.3), 16, 7, 0.8, 0.22, [pal.mist, "#ffffff"], 1.2)
        if (!this.settings.calm()) this.camera.shake = 0.5
        if (!quiet) {
          this.sound.pop(e.why)
          this.hooks.onPop(this)
        }
        this.setMood("oops", 1.2)
        break
      case "checkpoint":
        p.burst(P.spark, e.p.x + 1.4, e.p.y + 1.4, 14, 5, 0.8, 0.3, ["#ffd27a", "#ffffff"], 0)
        if (!quiet) {
          this.sound.checkpoint()
          this.hooks.onCheckpoint(this)
        }
        break
      case "respawn":
        this.px = s.x
        this.py = s.y
        this.squash = 0.8
        this.squashAngle = Math.PI / 2
        p.burst(P.spark, s.x, s.y, 10, 4, 0.5, 0.3, this.glow.colors, 0)
        if (!quiet) {
          this.sound.respawn()
          if (s.falls % 2 === 1) this.hooks.onCall(this.caller.say("back"), false)
        }
        this.setMood("calm", 0)
        break
      case "fallen":
        if (!quiet) this.hooks.onFall(this)
        break
      case "finish": {
        const f = s.world.finish
        if (f) p.burst(P.confetti, f.x + 1.6, f.y, 40, 10, 1.6, 0.35, ["#ffd25c", "#ff7fb0", "#6ff3ff", "#b48cff", "#7cf5c4"], 0.5)
        this.setMood("happy", 9)
        this.finishedAt = this.time
        if (!quiet) {
          this.hooks.onArrive(this)
          this.sound.arrive(this.song.map((n) => n.step))
        }
        break
      }
    }
  }

  /** One of `n`, never the one before. */
  private other(last: number, n: number): number {
    return (last + 1 + Math.floor(this.particles.rand() * (n - 1))) % n
  }

  /**
   * A bloom caught opens: how its pieces fly (6), what they are (4) and how
   * many rings go out (3), each chosen anew: seventy-two ways, and never the
   * same flight twice running.
   */
  private bloomOpens(x: number, y: number, pal: Palette): void {
    const p = this.particles
    this.catchWay = this.other(this.catchWay, 6)
    const [kind, size] = ([[P.petal, 0.3], [P.star, 0.24], [P.fluff, 0.18], [P.bubble, 0.16]] as const)[Math.floor(p.rand() * 4)] as readonly [ParticleKind, number]
    const colors = kind === P.star ? [pal.core, "#ffffff"] : kind === P.bubble ? ["#ffffff", pal.petal] : [pal.petal, pal.petalDeep, pal.core]
    const piece = (i: number, vx: number, vy: number, life: number, weight: number) => p.spawn(kind, x, y, vx, vy, life, size * (0.8 + p.rand() * 0.4), colors[i % colors.length] as string, weight)
    const n = 7 + Math.floor(p.rand() * 4)
    const turn = p.rand() * Math.PI * 2
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2
      const side = i - (n - 1) / 2
      if (this.catchWay === 0) piece(i, Math.cos(a) * (2 + p.rand() * 3), Math.sin(a) * (2 + p.rand() * 3), 0.9, 0.6)
      else if (this.catchWay === 1) piece(i, Math.cos(a) * 5, Math.sin(a) * 5, 0.7, 0.15)
      else if (this.catchWay === 2) piece(i, side * 1.1, 5.8 - Math.abs(side) * 0.8, 1, 1)
      else if (this.catchWay === 3) piece(i, side * 0.35, 0.6 + p.rand(), 1.2, 0.5)
      else if (this.catchWay === 4) piece(i, Math.cos(a) * (1 + i * 0.6), Math.sin(a) * (1 + i * 0.6), 0.9, 0)
      else piece(i, (i % 2 === 0 ? 1 : -1) * (3 + p.rand() * 2.5), 0.6 + p.rand() * 1.6, 0.8, 0.5)
    }
    const rings = Math.floor(p.rand() * 3)
    for (let i = 0; i <= rings; i++) p.spawn(P.ring, x, y, 0, 0, 0.35 + i * 0.18, 1 + i * 0.6, [pal.core, "#ffffff", pal.petal][i] as string)
  }

  /** A fall ends in what came off Bobbin (5 ways), with or without rings (3) and to one side or another: fifteen and more. */
  private fallBursts(x: number, y: number, pal: Palette): void {
    const p = this.particles
    this.fallWay = this.other(this.fallWay, 5)
    const lean = (p.rand() - 0.5) * 2
    for (let i = 0; i < 7; i++) {
      const side = i - 3
      if (this.fallWay === 0) p.spawn(P.bubble, x + side * 0.4, y, side * 0.4 + lean, 2 + p.rand() * 2, 1, 0.18 + p.rand() * 0.16, "#e8fbff", -0.2)
      else if (this.fallWay === 1) p.spawn(P.star, x + Math.cos(i) * 0.9, y + 1 + Math.sin(i) * 0.4, -Math.sin(i) * 2 + lean, Math.cos(i) * 1.2 + 1, 0.8, 0.24, "#ffe9a0", 0)
      else if (this.fallWay === 2) p.spawn(P.fluff, x, y, side * 1.2 + lean, 4 - Math.abs(side), 1, 0.26, this.hero.fur.belly, 0.7)
      else if (this.fallWay === 3) p.spawn(P.petal, x, y + 0.4, side * 0.8 + lean, 3 + p.rand() * 2, 1.2, 0.24, i % 2 ? pal.petal : pal.petalDeep, 0.5)
      else p.spawn(P.shard, x + side * 0.3, y + 0.3, side * 1.6, 1.5 + p.rand() * 2.5, 0.7, 0.22, "#ffffff", 0.3)
    }
    const rings = Math.floor(p.rand() * 3)
    for (let i = 0; i < rings; i++) p.spawn(P.ring, x, y, 0, 0, 0.5 + i * 0.3, 1.4 + i * 0.8, i ? "#ffffff" : pal.mist)
  }

  private setMood(mood: Pose["mood"], seconds: number): void {
    this.mood = mood
    this.moodTime = seconds
  }

  /** Bobbin's pose from the motion: lean, stretch, the arm on the vine, where the eyes look. */
  private feel(dt: number, hx: number, hy: number): void {
    const s = this.sim
    const pose = this.pose
    this.vineAge += dt
    this.bubble = s.mode === "perch" && this.bubble > 0 ? 1 : Math.max(0, this.bubble - dt * 3)
    const speed = Math.hypot(s.vx, s.vy)
    const a = s.anchor
    let tilt = 0
    if (a && s.mode === "swing") {
      const dx = a.x - hx
      const dy = a.y - hy
      const d = Math.hypot(dx, dy) || 1
      tilt = Math.max(-1.3, Math.min(1.3, Math.atan2(dx, dy)))
      pose.handX = dx / d
      pose.handY = -dy / d
    } else {
      pose.handX = null
      pose.handY = null
      tilt = s.mode === "air" ? Math.max(-0.45, Math.min(0.45, s.vx * 0.025)) : 0
    }
    if (this.spin > 0) {
      this.spin = Math.max(0, this.spin - dt / 0.5)
      const t = 1 - this.spin
      const eased = t * t * (3 - 2 * t)
      // Half a turn goes there and back; the wiggle dies away with it.
      const round = this.spinTurns === 0.5 ? Math.sin(t * Math.PI) * 0.45 : eased * this.spinTurns
      const turn = round + Math.sin(t * Math.PI * 4) * this.spinRock * (1 - t)
      tilt += turn * Math.PI * 2
    }
    pose.tilt += (tilt - pose.tilt) * Math.min(1, dt * 14)
    if (this.spin > 0) pose.tilt = tilt
    // Stretch along the motion; a squash after a bounce or a hop springs back.
    if (this.squash > 0) {
      this.squash = Math.max(0, this.squash - dt * 4)
      const wob = Math.sin((1 - this.squash) * Math.PI * 3) * this.squash
      pose.stretch = 1 - 0.28 * wob
      pose.stretchAngle = this.squashAngle
    } else if (s.mode === "air" || s.mode === "swing") {
      pose.stretch = 1 + Math.min(0.26, Math.max(0, speed - 6) * 0.014)
      pose.stretchAngle = Math.atan2(-s.vy, s.vx)
    } else {
      pose.stretch = 1 + Math.sin(this.time * 2.4) * 0.03
      pose.stretchAngle = Math.PI / 2
    }
    // Eyes on the bloom ahead, else on the way Bobbin goes.
    const target = s.mode === "swing" ? null : s.target()
    if (target) {
      const dx = target.x - hx
      const dy = target.y - hy
      const d = Math.hypot(dx, dy) || 1
      pose.lookX = dx / d
      pose.lookY = -dy / d
    } else if (speed > 1) {
      pose.lookX = s.vx / speed
      pose.lookY = -s.vy / speed
    } else {
      pose.lookX = 0.4
      pose.lookY = 0
    }
    // Blink now and then.
    this.blinkAt -= dt
    if (this.blinkAt < 0) {
      pose.blink = Math.min(1, -this.blinkAt / 0.06)
      if (this.blinkAt < -0.14) this.blinkAt = 2.5 + ((this.time * 7919) % 2)
    } else pose.blink = 0
    if (this.moodTime > 0) {
      this.moodTime -= dt
      pose.mood = this.mood
    } else pose.mood = s.mode === "swing" && speed > 12 ? "happy" : "calm"
    // The trail Bobbin wears, when flying fast: always a thread of glow, and the trail's own shapes along it.
    if ((s.mode === "air" || s.mode === "swing") && speed > 9) {
      const colors = this.trail.colors && this.trail.shape === "dust" ? this.trail.colors : this.glow.colors
      this.trailColor = (this.trailColor + 1) % 3600
      const n = this.kind.kind === "stress" ? 3 : 1
      for (let i = 0; i < n; i++) {
        this.particles.spawn(P.trail, hx - s.vx * 0.012 * i, hy - s.vy * 0.012 * i, 0, 0, 0.35, 0.42, colors[Math.floor(this.trailColor / 3) % colors.length] as string, 0)
      }
      const own = this.trail.colors
      if (own && this.trail.shape !== "dust" && this.trailColor % 5 === 0) {
        const r = this.particles.rand()
        this.particles.spawn(TRAIL_KIND[this.trail.shape], hx - 0.3 + r * 0.6, hy - 0.4 + this.particles.rand() * 0.8, -s.vx * 0.05, 0.4 - r, 0.9, this.trail.shape === "moon" || this.trail.shape === "comet" ? 0.34 : 0.26, own[Math.floor(r * own.length)] as string, this.trail.shape === "bubble" ? -0.3 : 0.15)
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, dpr: number, frame: Frame, backdrop: Backdrop, next: Backdrop | null = null, mix = 0): void {
    const s = this.sim
    const hero: HeroDraw = {
      x: this.drawX || s.x,
      y: this.drawY || s.y,
      pose: this.pose,
      look: this.hero,
      glow: this.glow,
      vineAge: this.vineAge,
      hidden: s.mode === "popped" || s.mode === "fallen",
      bubble: this.bubble,
      friend: this.friend.kind === null ? null : { who: this.friend, x: this.fx, y: this.fy },
    }
        render(
      { ctx, dpr, frame, camera: this.camera, backdrop, palette: PALETTES[backdrop.look], next: next ? { backdrop: next, palette: PALETTES[next.look], mix } : null, at: this.paletteAt, time: this.time, calm: this.settings.calm() },
      s,
      hero,
      this.particles,
      { every: this.kind.kind === "endless" ? MILESTONE : null, best: this.best, origin: this.origin, reached: this.metres, glow: this.glow.colors[0] as string, lift: this.lift, aim: this.aim },
      s.mode === "air" || s.mode === "perch" ? s.target() : null,
    )
  }

  /** Endless: the best distance, drawn as a ribbon on a pole of light. */
  best: number | null = null
  private nextMilestone = MILESTONE
  private passedBest = false

  /** Endless: a cheer at each hundred metres, and a bigger one passing the best. */
  private milestones(): void {
    if (this.kind.kind !== "endless") return
    const m = this.metres
    const s = this.sim
    const p = this.particles
    if (m >= this.nextMilestone) {
      const at = this.nextMilestone
      this.nextMilestone += MILESTONE
      const big = at % 500 === 0
      this.hooks.onCall(`${at} m`, big)
      this.sound.milestone(big)
      p.spawn(P.ring, s.x, s.y, 0, 0, 0.5, 2.2, "#ffe9a0")
      p.burst(P.spark, s.x, s.y, big ? 26 : 14, 7, 0.8, 0.35, ["#ffe9a0", "#ffd25c", "#ffffff"], 0.3)
    }
    if (!this.passedBest && this.best !== null && this.best > 0 && m > this.best) {
      this.passedBest = true
      this.hooks.onCall("New best!", true)
      this.sound.best()
      p.burst(P.confetti, s.x, s.y + 1, 40, 9, 1.4, 0.32, ["#ffd25c", "#ff7fb0", "#6ff3ff", "#b58cff", "#7be08a"], 1)
    }
  }

  /** Restart a level from its start. */
  static again(run: Run, hooks: RunHooks, sound: Sound, settings: Settings): Run {
    return new Run(run.kind, run.hero, run.glow, hooks, sound, settings)
  }
}
