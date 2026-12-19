// A run: one level, one endless flight, or the swing behind the title. It
// steps the physics at a fixed rate, turns what happened into feel (petals,
// sparks, squash, a shake, a note), keeps the camera, and draws.

import type { LevelRef } from "../levels.ts"
import { EndlessGrower, emptyWorld } from "../sim/endless.ts"
import { pilot, steady } from "../sim/pilot.ts"
import { DT, GRAVITY, HERO_R, MIST_Y, Sim, type SimEvent } from "../sim/sim.ts"
import { buildWorld, type Drop } from "../sim/world.ts"
import type { Backdrop } from "./backdrop.ts"
import { Camera, type Frame } from "./camera.ts"
import { type HeroLook, type Pose, restPose } from "./hero.ts"
import { P, Particles } from "./particles.ts"
import { type HeroDraw, render } from "./render.ts"
import type { Sound } from "./sound.ts"
import { type Glow, type Look, PALETTES, type Palette } from "./theme.ts"

export type RunKind =
  | { readonly kind: "level"; readonly level: LevelRef }
  | { readonly kind: "endless"; readonly seed: number }
  /** The flight behind the title and menus: the pilot plays, nothing counts. */
  | { readonly kind: "attract"; readonly seed: number; readonly look: Look }
  /** The stress check: endless at its hardest, the pilot flying, particles full. */
  | { readonly kind: "stress"; readonly seed: number }

export type RunHooks = {
  onFinish(run: Run): void
  /** Endless: Bobbin fell; the run waits for `revive()` or its end. */
  onFall(run: Run): void
  onDrop(drop: Drop): void
  onBerry(count: number): void
  onCall(text: string, big: boolean): void
  onCheckpoint(): void
}

export const noHooks: RunHooks = { onFinish() {}, onFall() {}, onDrop() {}, onBerry() {}, onCall() {}, onCheckpoint() {} }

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

  constructor(kind: RunKind, hero: HeroLook, glow: Glow, hooks: RunHooks, sound: Sound, settings: Settings) {
    this.kind = kind
    this.hero = hero
    this.glow = glow
    this.hooks = hooks
    this.sound = sound
    this.settings = settings
    if (kind.kind === "level") {
      this.look = kind.level.worldData.look
      this.sim = new Sim(buildWorld(kind.level.data), { respawn: true })
    } else {
      this.look = kind.kind === "attract" ? kind.look : kind.kind === "stress" ? "peaks" : "falls"
      const start = kind.kind === "stress" ? STRESS_START : kind.kind === "attract" ? 300 : 0
      const world = emptyWorld()
      if (start > 0) (world.perches[0] as { x: number }).x = start
      const grower = new EndlessGrower(kind.seed, { startAt: start })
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

  update(dt: number, hold: boolean, frame: Frame): void {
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
    while (this.acc >= DT && steps < 12) {
      this.acc -= DT
      steps++
      this.px = this.sim.x
      this.py = this.sim.y
      const press = this.piloted ? pilot(this.sim) : (autopilot(this.sim) ?? hold)
      this.sim.step(press)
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
    const hy = this.py + (this.sim.y - this.py) * k
    this.camera.follow(frame, dt, hx, hy, this.sim.vx, this.sim.vy, calm)
    this.feel(dt, hx, hy)
    this.particles.update(step, GRAVITY * 0.25)
    if (!this.piloted) this.sound.wind(this.sim.mode === "air" || this.sim.mode === "swing" ? Math.hypot(this.sim.vx, this.sim.vy) : 0)
    if (this.finishedAt >= 0 && this.time - this.finishedAt > 1.1) {
      this.finishedAt = -1
      this.hooks.onFinish(this)
    }
    this.drawX = hx
    this.drawY = hy
  }

  private drawX = 0
  private drawY = 0

  /** Turn one thing that happened into feel. */
  private react(e: SimEvent): void {
    const s = this.sim
    const p = this.particles
    const pal = this.palette
    const quiet = this.piloted
    switch (e.k) {
      case "hop":
        p.burst(P.fluff, s.x, s.y - HERO_R, 6, 3, 0.5, 0.25, [this.hero.fur.belly], 0.2)
        this.squash = 0.7
        this.squashAngle = Math.PI / 2
        break
      case "attach": {
        this.vineAge = 0
        p.burst(P.petal, e.a.x, e.a.y, 7, 4, 0.9, 0.3, [pal.petal, pal.petalDeep, pal.core], 0.6)
        p.spawn(P.ring, e.a.x, e.a.y, 0, 0, 0.35, 1.2, "#ffffff")
        if (!quiet) {
          this.sound.attach(e.chain)
          if (e.chain >= 3 && e.chain % 5 === 0) this.hooks.onCall(`${e.chain} swings!`, e.chain >= 10)
        }
        break
      }
      case "release":
        if (e.sweet) {
          this.spin = 1
          this.setMood("wow", 0.5)
          p.burst(P.spark, s.x, s.y, 12, 7, 0.6, 0.35, this.glow.colors, 0)
          if (!quiet) this.hooks.onCall("Sweet!", false)
        }
        if (!quiet) this.sound.release(e.sweet)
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
        p.burst(P.spark, e.d.x, e.d.y, 22, 9, 0.9, 0.45, [pal.drop, "#ffffff", pal.petal], 0)
        p.spawn(P.ring, e.d.x, e.d.y, 0, 0, 0.5, 2.2, pal.drop)
        this.setMood("wow", 0.8)
        if (!quiet) {
          this.sound.drop()
          this.slow = this.settings.calm() ? 0 : 0.16
          this.hooks.onDrop(e.d)
        }
        break
      case "puff":
        p.burst(P.petal, e.a.x, e.a.y, 14, 4, 1.6, 0.2, ["#ffffff", "#f4f0ff"], -0.3)
        if (!quiet) this.sound.puff()
        break
      case "pop":
        if (e.why === "thorn") p.burst(P.fluff, e.x, e.y, 18, 7, 0.8, 0.35, [this.hero.fur.body, this.hero.fur.belly, this.hero.fur.ear], 0.3)
        else p.burst(P.spray, e.x, Math.max(e.y, MIST_Y + 0.3), 16, 7, 0.8, 0.22, [pal.mist, "#ffffff"], 1.2)
        if (!this.settings.calm()) this.camera.shake = 0.5
        if (!quiet) this.sound.pop(e.why)
        this.setMood("oops", 1.2)
        break
      case "checkpoint":
        p.burst(P.spark, e.p.x + 1.4, e.p.y + 1.4, 14, 5, 0.8, 0.3, ["#ffd27a", "#ffffff"], 0)
        if (!quiet) {
          this.sound.checkpoint()
          this.hooks.onCheckpoint()
        }
        break
      case "respawn":
        this.px = s.x
        this.py = s.y
        this.squash = 0.8
        this.squashAngle = Math.PI / 2
        p.burst(P.spark, s.x, s.y, 10, 4, 0.5, 0.3, this.glow.colors, 0)
        if (!quiet) this.sound.respawn()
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
        if (!quiet) this.sound.finish()
        break
      }
    }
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
      tilt += t * t * (3 - 2 * t) * Math.PI * 2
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
    // A trail in the vine's colour when flying fast.
    if ((s.mode === "air" || s.mode === "swing") && speed > 9) {
      const colors = this.glow.colors
      this.trailColor = (this.trailColor + 1) % (colors.length * 3)
      const n = this.kind.kind === "stress" ? 3 : 1
      for (let i = 0; i < n; i++) {
        this.particles.spawn(P.trail, hx - s.vx * 0.012 * i, hy - s.vy * 0.012 * i, 0, 0, 0.35, 0.42, colors[Math.floor(this.trailColor / 3)] as string, 0)
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, dpr: number, frame: Frame, backdrop: Backdrop): void {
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
    }
    const endless = this.kind.kind !== "level"
    render(
      { ctx, dpr, frame, camera: this.camera, backdrop, palette: this.palette, time: this.time, calm: this.settings.calm() },
      s,
      hero,
      this.particles,
      { every: endless && this.kind.kind === "endless" ? MILESTONE : null, best: this.best, origin: this.origin, reached: this.metres, glow: this.glow.colors[0] as string },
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
      this.sound.star(big ? 3 : 1)
      p.spawn(P.ring, s.x, s.y, 0, 0, 0.5, 2.2, "#ffe9a0")
      p.burst(P.spark, s.x, s.y, big ? 26 : 14, 7, 0.8, 0.35, ["#ffe9a0", "#ffd25c", "#ffffff"], 0.3)
    }
    if (!this.passedBest && this.best !== null && this.best > 0 && m > this.best) {
      this.passedBest = true
      this.hooks.onCall("New best!", true)
      this.sound.finish()
      p.burst(P.confetti, s.x, s.y + 1, 40, 9, 1.4, 0.32, ["#ffd25c", "#ff7fb0", "#6ff3ff", "#b58cff", "#7be08a"], 1)
    }
  }

  /** Restart a level from its start. */
  static again(run: Run, hooks: RunHooks, sound: Sound, settings: Settings): Run {
    return new Run(run.kind, run.hero, run.glow, hooks, sound, settings)
  }
}
