// One level being played: the fixed-step simulation fed by the controls, the
// recording that becomes a ghost, the ghost itself, and everything a run
// makes you feel (dust, thumps, shake, squash, hit-stop, the flourish).

import type { LevelRef } from "../levels.ts"
import { trackOf } from "../levels.ts"
import { Bag, Rng } from "../../../../parts/rng/index.ts"
import { Guide } from "../sim/guide.ts"
import { type Body, coast, gateReady, createSim, type Sim, step, TICK, TICK_HZ } from "../sim/sim.ts"
import { Recorder, type Tape, TapePlayer } from "../sim/tape.ts"
import type { Track } from "../sim/track.ts"
import type { Vehicle } from "../sim/vehicles.ts"
import type { Art } from "./art.ts"
import type { Backdrop } from "./backdrop.ts"
import { Camera, type Frame } from "./camera.ts"
import { P, Particles } from "./particles.ts"
import { Ribbon } from "./ribbon.ts"
import { landingAt, Lesson, type Pad } from "./lesson.ts"
import { drawScene, emptyPose, type Mood, type Pose, type Rider } from "./scene.ts"
import { crashShow, CRASHES, FINISHES, finishShow, OPENS, openShow, type Show, SHUTS, shutShow } from "./shows.ts"
import type { Sound } from "./sound.ts"
import type { Paint, Palette, WheelSet } from "./theme.ts"

export type Look3 = { readonly paint: Paint; readonly wheels: WheelSet; readonly decal: string }

export type Ghost = { readonly tape: Tape; readonly vehicle: Vehicle; readonly look: Look3; readonly startBoost: number; /** Times turned back at a gate before it began. */ readonly misses?: number }

export type Finish = {
  readonly ticks: number
  readonly tape: Tape
  readonly attempts: number
  readonly flips: number
  readonly perfects: number
  readonly bestAir: number
  readonly startBoost: number
  /** Times turned back at a gate before this run began: its replay needs them. */
  readonly misses?: number
}

export type Stunt = { readonly flips: number; readonly back: boolean; readonly perfect: boolean; /** Seconds in the air. */ readonly air: number }

/** Seconds in the air that make a jump a long one. */
export const LONG_JUMP = 1.3

export type RunHooks = {
  /** The flag is crossed: called on that very tick, so nothing that follows can lose it. */
  readonly onFinish: (finish: Finish) => void
  /** The flourish after the flag is over: time for the card. */
  readonly onSettled: () => void
  readonly onStunt: (stunt: Stunt) => void
  readonly onCrash: () => void
  /** Flag `n` of the road, from 1. */
  readonly onCheckpoint: (n: number) => void
  /** A flip gate opened, or turned the buggy back; `misses`: how many times it has, as the next run takes them on. */
  readonly onGate: (open: boolean, misses: number) => void
  /** Called on the first input of each attempt. */
  readonly onStart: () => void
  readonly others: () => readonly Rider[]
}

export type RunSettings = { readonly reducedMotion: () => boolean }

/** How long a crash shows before the level starts again. */
const RESTART_MS = 240
const FINISH_HOLD_MS = 1100

/** How far ahead (m) a crossing starts to pull the camera back. */
const CROSSING_LOOK = 40
/** On an upright phone, later: the buggy stays large until the jump is near. */
const CROSSING_LOOK_UPRIGHT = 24
/** How far ahead the guide looks each frame (ticks). */
const GUIDE_TICKS = 60
/** And how far ahead of the child it drives (ticks): a length or two in front, in plain sight. */
const GUIDE_LEAD = 32
/** Where the arch's middle stands from the finish line, and how far past it the camera rests: the arch, and room to stop. */
const REST_PAST = 2.8

/** One bag of each, for the whole visit: no two crashes or finishes alike in a row. */
const rng = new Rng(Math.floor(Math.random() * 2 ** 32))
const crashes = new Bag(CRASHES, rng)
const opens = new Bag(OPENS, rng)
const shuts = new Bag(SHUTS, rng)
const finishes = new Bag(FINISHES, rng)

export class LevelRun {
  readonly level: LevelRef
  readonly track: Track
  private sim: Sim
  private ghostSim: Sim | null = null
  private ghostPlayer: TapePlayer | null = null
  private recorder = new Recorder()
  attempts = 1
  private acc = 0
  private freezeUntil = 0
  private restartAt = 0
  private finishedAt = 0
  private settled = false
  /** Clean landings worth saying: after a flip or a long jump. */
  private cleans = 0
  private readonly prev = emptyPose()
  private readonly cur = emptyPose()
  private readonly gPrev = emptyPose()
  private readonly gCur = emptyPose()
  private readonly pose = emptyPose()
  private readonly gPose = emptyPose()
  private squash = 0
  private squashV = 0
  private headX = 0
  private headY = 0
  private headVX = 0
  private headVY = 0
  private lastVX = 0
  private lastVY = 0
  readonly particles = new Particles()
  readonly camera = new Camera()
  /** Grows with clean landings in a row. */
  readonly ribbon = new Ribbon()
  private time = 0
  private springAge: number[]
  /** Per gate: seconds since its bar went up, or since it last turned the buggy back, and how it moves then. */
  private readonly gateAge: { open: number; shut: number; show: Show }[]
  /** The one who shows how to flip, after the first time turned back. */
  private guide: Guide | null = null
  private guideOff = false
  private readonly teacher = new Lesson()
  private readonly guidePose = emptyPose()
  private readonly guidePrev = emptyPose()
  private readonly guideCur = emptyPose()
  /** Seconds the driver goes on looking glad, or shaken. */
  private glad = 0
  private shaken = 0
  private flash = 0
  started = false

  private readonly vehicle: Vehicle
  private readonly look: Look3
  private readonly startBoost: number
  /** Times turned back at a gate before this run began. */
  private misses: number
  private readonly ghost: Ghost | null
  private readonly hooks: RunHooks
  private readonly sound: Sound
  private readonly settings: RunSettings
  /** The road has been rebuilt since this child left it: a sign stands at its start. */
  newRoad = false
  /** Going on from a flag: the world holds still until a pedal is pressed. */
  private waiting = false

  constructor(level: LevelRef, vehicle: Vehicle, look: Look3, startBoost: number, ghost: Ghost | null, hooks: RunHooks, sound: Sound, settings: RunSettings, resume: { readonly tape: Tape; readonly attempts: number; /** Driven on the roads before these. */ readonly before?: boolean } | null = null, misses = 0) {
    this.level = level
    this.track = trackOf(level)
    this.vehicle = vehicle
    this.look = look
    this.startBoost = startBoost
    this.ghost = ghost
    this.hooks = hooks
    this.sound = sound
    this.settings = settings
    this.springAge = this.track.springs.map(() => 9)
    this.gateAge = this.track.flipGates.map(() => ({ open: 9, shut: 9, show: SHUTS[0] as Show }))
    this.misses = misses
    this.sim = this.fresh()
    if (resume) this.resumeAt(resume.tape, resume.attempts, resume.before ?? false)
  }

  /**
   * Drive the kept inputs again, at once: the same run, at its flag. A tape
   * ends on the tick its flag was taken, so one from the roads `before` these
   * has come to the same place if it takes a flag on its last tick, and only
   * then. Else the road is new, and a sign at its start says so.
   */
  private resumeAt(tape: Tape, attempts: number, before: boolean): void {
    const player = new TapePlayer(tape)
    let ticks = 0
    let flagLast = false
    for (let i = 0; i < tape.length; i += 2) ticks += tape[i] as number
    for (let t = 0; t < ticks; t++) {
      const input = player.next()
      this.recorder.push(input)
      step(this.sim, input)
      flagLast = this.sim.events.some((event) => event.kind === "checkpoint")
      for (const event of this.sim.events) this.grow(event)
      this.sim.events.length = 0
      if (this.ghostSim && this.ghostPlayer && this.ghostSim.status !== "finished") step(this.ghostSim, this.ghostPlayer.next())
    }
    if (this.ghostSim) {
      this.ghostSim.events.length = 0
      snapshot(this.ghostSim, this.gCur)
      copyPose(this.gCur, this.gPrev)
    }
    if (this.sim.status !== "running" || this.sim.checkpoint < 0 || (before && !flagLast)) {
      this.sim = this.fresh()
      this.newRoad = before
      return
    }
    this.attempts = attempts
    this.started = true
    this.waiting = true
    snapshot(this.sim, this.cur)
    copyPose(this.cur, this.prev)
    this.follow()
  }

  /** The inputs so far, for keeping the run at a flag. */
  get tape(): Tape {
    return this.recorder.tape
  }

  get vehicleId(): string {
    return this.vehicle.id
  }

  /** Going on from a flag, and waiting for a pedal. */
  get held(): boolean {
    return this.waiting
  }

  get boostAtStart(): number {
    return this.startBoost
  }

  get missesAtStart(): number {
    return this.misses
  }

  private fresh(): Sim {
    const sim = createSim(this.track, this.vehicle, { startBoost: this.startBoost, gateMisses: this.misses })
    this.guide = null
    this.recorder = new Recorder()
    if (this.ghost) {
      this.ghostSim = createSim(this.track, this.ghost.vehicle, { startBoost: this.ghost.startBoost, gateMisses: this.ghost.misses ?? 0 })
      this.ghostPlayer = new TapePlayer(this.ghost.tape)
      snapshot(this.ghostSim, this.gCur)
      copyPose(this.gCur, this.gPrev)
    }
    snapshot(sim, this.cur)
    copyPose(this.cur, this.prev)
    this.particles.clear()
    this.ribbon.drop()
    this.ribbon.clear()
    this.acc = 0
    this.restartAt = 0
    this.finishedAt = 0
    this.settled = false
    this.cleans = 0
    this.started = false
    this.squash = this.squashV = 0
    this.lastVX = this.lastVY = 0
    return sim
  }

  get status(): Sim["status"] {
    return this.sim.status
  }

  /** The pad to press now, for the hand to show. `flipped`: the child has made a flip, ever. */
  lesson(flipped: boolean): Pad | null {
    if (this.waiting) return null
    const gate = this.track.flipGates[this.sim.gatesOpen]
    return this.teacher.pad(this.sim, flipped, gate !== undefined && gate.x - this.sim.chassis.x < 130 && !gateReady(this.sim))
  }

  /** For the pilot, which looks and never changes it. */
  get world(): Sim {
    return this.sim
  }

  /** Seconds on the run's clock. */
  get seconds(): number {
    return (this.sim.status === "finished" ? this.sim.finishTick : this.sim.tick) / TICK_HZ
  }

  get boosting(): boolean {
    return this.sim.boost > 0
  }

  get airborne(): boolean {
    return this.sim.status === "running" && this.sim.wheelAir > 6
  }

  /** Ticks since the wheels last touched. */
  get airTicks(): number {
    return this.sim.wheelAir
  }

  get progress(): number {
    return Math.max(0, Math.min(1, this.sim.chassis.x / this.track.finishX))
  }

  get ghostProgress(): number | null {
    return this.ghostSim ? Math.max(0, Math.min(1, this.ghostSim.chassis.x / this.track.finishX)) : null
  }

  /** For room messages: where the buggy is. */
  get state(): { x: number; y: number; c: number; s: number } {
    const ch = this.sim.chassis
    return { x: ch.x, y: ch.y, c: ch.c, s: ch.s }
  }

  /** Start the level over: a crash, or the child asked. Free, instant, forever. */
  restart(): void {
    this.attempts += 1
    // The help a gate has come to give goes on.
    this.misses = this.sim.gateMisses
    this.waiting = false
    this.sim = this.fresh()
    this.sound.respawn()
  }

  /** As it is drawn now. */
  get drawn(): Readonly<Pose> {
    return this.pose
  }

  snapCamera(frame: Frame): void {
    this.camera.calm = this.settings.reducedMotion()
    this.camera.snap(this.sim.chassis.x, this.sim.chassis.y, frame)
  }

  /** Advance by a frame's seconds with the controls' bits. */
  update(dt: number, input: number, now: number, frame: Frame): void {
    this.time += dt
    this.camera.calm = this.settings.reducedMotion()
    this.particles.calm = this.camera.calm
    for (let i = 0; i < this.springAge.length; i++) this.springAge[i] = (this.springAge[i] as number) + dt
    for (const age of this.gateAge) {
      age.open += dt
      age.shut += dt
    }
    this.glad = Math.max(0, this.glad - dt)
    this.shaken = Math.max(0, this.shaken - dt)
    this.guide?.think(GUIDE_TICKS)

    if (this.restartAt > 0 && now >= this.restartAt) this.restart()

    if (now >= this.freezeUntil) {
      this.acc += dt
      let n = 0
      while (this.acc >= TICK && n < 12) {
        this.acc -= TICK
        n += 1
        this.tick(input, now)
      }
      if (n === 12) this.acc = 0
    }

    // Visual springs: squash from landings, the head's lag.
    const k = 220
    const damp = 16
    this.squashV += (-k * this.squash - damp * this.squashV) * dt
    this.squash += this.squashV * dt
    this.squash = Math.max(-0.12, Math.min(0.2, this.squash))
    const ch = this.sim.chassis
    const ax = (ch.vx - this.lastVX) / Math.max(dt, 1e-3)
    const ay = (ch.vy - this.lastVY) / Math.max(dt, 1e-3)
    this.lastVX = ch.vx
    this.lastVY = ch.vy
    const localAx = ax * ch.c + ay * ch.s
    const localAy = -ax * ch.s + ay * ch.c
    const kick = this.camera.calm ? 0 : 0.0016
    this.headVX += (-160 * this.headX - 14 * this.headVX - localAx * kick * 60) * dt
    this.headVY += (-160 * this.headY - 14 * this.headVY - localAy * kick * 40) * dt
    this.headX = Math.max(-0.12, Math.min(0.12, this.headX + this.headVX * dt))
    this.headY = Math.max(-0.1, Math.min(0.1, this.headY + this.headVY * dt))

    // Dust from tyres on the ground.
    this.emitDust(dt)
    this.particles.update(dt, this.track.gravity)
    this.ribbon.update(dt, ch.x - ch.c * 1.2, ch.y - ch.s * 1.2)
    this.flash = Math.max(0, this.flash - dt * 3)

    // Interpolate for drawing.
    const alpha = this.acc / TICK
    lerpPose(this.prev, this.cur, alpha, this.pose)
    this.pose.squash = this.squash
    this.pose.headX = this.headX
    this.pose.headY = this.headY
    this.pose.boost = this.sim.boost > 0
    this.pose.mood = this.mood(ch)
    this.pose.age = this.time
    this.pose.turn = ch.w
    this.pose.lean = this.sim.wheelAir > 2 ? this.sim.leaning : 0
    if (this.guide) lerpPose(this.guidePrev, this.guideCur, alpha, this.guidePose)
    if (this.ghostSim) {
      lerpPose(this.gPrev, this.gCur, alpha, this.gPose)
      this.gPose.boost = this.ghostSim.boost > 0
    }
    this.camera.update(dt, this.pose.x, this.pose.y, ch.vx, ch.vy, frame, this.sim.wheelAir > 10 && this.sim.status === "running", this.crossingAhead(this.pose.x, frame), this.sim.status === "finished" ? { x: this.track.finishX + REST_PAST, y: this.track.finishY } : null, this.airborne ? landingAt(this.sim) : null)

    // Sound.
    this.sound.frame(this.sim, input, this.progress, dt)

    if (this.finishedAt > 0 && !this.settled && now >= this.finishedAt + FINISH_HOLD_MS) {
      this.settled = true
      this.hooks.onSettled()
    }
  }

  /** How the driver looks: glad of a landing, wide-eyed in the air, eyes shut in a crash. */
  private mood(ch: Body): Mood {
    if (this.sim.status === "finished" || this.glad > 0) return "glad"
    if (this.sim.status === "crashed" || this.shaken > 0) return "shaken"
    return this.sim.wheelAir > 40 && ch.vy < 2 ? "wide" : "calm"
  }

  private finish(): void {
    this.hooks.onFinish({
      ticks: this.sim.finishTick,
      tape: this.recorder.tape,
      attempts: this.attempts,
      flips: this.sim.stats.flips,
      perfects: this.cleans,
      bestAir: this.sim.stats.bestAir,
      startBoost: this.startBoost,
      misses: this.misses,
    })
  }

  /** The far side of the next crossing, once it is close (or while crossing it). */
  private crossingAhead(x: number, frame: Frame): { x: number; y: number } | null {
    const look = Camera.upright(frame) ? CROSSING_LOOK_UPRIGHT : CROSSING_LOOK
    for (const feature of this.track.features) {
      if (!feature.to || feature.to.x < x) continue
      return feature.x - x < look ? feature.to : null
    }
    return null
  }

  private tick(input: number, now: number): void {
    const sim = this.sim
    if (this.waiting) {
      if (input === 0) return
      this.waiting = false
    }
    copyPose(this.cur, this.prev)
    if (sim.status === "finished") {
      coast(sim)
    } else {
      if (sim.status === "ready" && input === 0) return
      if (sim.status === "ready") {
        this.started = true
        this.hooks.onStart()
      }
      this.recorder.push(input)
      step(sim, input)
    }
    snapshot(sim, this.cur)
    if (this.ghostSim && this.ghostPlayer && this.started) {
      copyPose(this.gCur, this.gPrev)
      if (this.ghostSim.status === "finished") coast(this.ghostSim)
      else step(this.ghostSim, this.ghostPlayer.next())
      this.ghostSim.events.length = 0
      snapshot(this.ghostSim, this.gCur)
    }
    for (const event of sim.events) this.react(event, now)
    sim.events.length = 0
    this.guideOn(input)
  }

  /** The guide drives beside the child, a tick for a tick, until the gate or its own end. */
  private guideOn(input: number): void {
    const { guide } = this
    // It sets off when the child does.
    if (!guide || (!this.guideOff && input === 0)) return
    if (!this.guideOff) for (let t = 0; t < GUIDE_LEAD; t++) guide.step()
    this.guideOff = true
    copyPose(this.guideCur, this.guidePrev)
    guide.step()
    snapshot(guide.sim, this.guideCur)
    if (guide.done || guide.sim.gatesOpen > this.sim.gatesOpen) this.guide = null
  }

  /** At a flag, on the way to a gate that has turned this child back: someone goes along and shows how. */
  private follow(): void {
    const gate = this.track.flipGates[this.sim.gatesOpen]
    if (this.sim.gateMisses === 0 || !gate || gateReady(this.sim) || gate.x - this.sim.chassis.x > 170) return
    this.guide = new Guide(this.sim)
    this.guideOff = false
    snapshot(this.guide.sim, this.guideCur)
    copyPose(this.guideCur, this.guidePrev)
  }

  /** What a landing or a crash does to the ribbon. */
  private grow(event: Sim["events"][number]): void {
    if (event.kind === "stunt") this.ribbon.landed(event.flips, event.perfect)
    else if (event.kind === "hard" || (event.kind === "crash" && event.why !== "gate")) this.ribbon.drop()
  }

  private react(event: Sim["events"][number], now: number): void {
    this.grow(event)
    const sim = this.sim
    const ch = sim.chassis
    const calm = this.settings.reducedMotion()
    this.sound.event(event)
    switch (event.kind) {
      case "land": {
        const strength = Math.min(1, event.impact / 14)
        if (event.air > 0.25) {
          this.camera.shake(strength * 0.55)
          this.squashV += strength * 2.4
          for (const w of sim.wheels) this.burst(w, 6 + Math.round(strength * 10), strength)
        }
        break
      }
      case "stunt": {
        if (event.perfect && (event.flips > 0 || event.air >= LONG_JUMP)) this.cleans += 1
        if ((event.flips > 0 || event.perfect) && this.shaken === 0) this.glad = event.flips > 0 ? 1.4 : 0.8
        this.hooks.onStunt({ flips: event.flips, back: event.back, perfect: event.perfect, air: event.air })
        if (event.perfect) {
          // Hit-stop: a short freeze that sells the landing.
          this.freezeUntil = now + 70
          if (!calm) this.flash = 0.35
        }
        break
      }
      case "gate": {
        const gate = this.track.flipGates[event.index] as Track["flipGates"][number]
        ;(this.gateAge[event.index] as { open: number }).open = 0
        openShow(this.particles, opens.draw(), gate.x, gate.y)
        this.hooks.onGate(true, sim.gateMisses)
        break
      }
      case "crash": {
        if (event.why === "gate") {
          const gate = this.track.flipGates[sim.gatesOpen]
          const age = this.gateAge[sim.gatesOpen]
          if (gate && age) {
            age.show = shuts.draw()
            age.shut = 0
            shutShow(this.particles, age.show, gate.x, gate.y)
          }
          this.hooks.onGate(false, sim.gateMisses)
          break
        }
        this.shaken = 0.8
        this.camera.shake(0.5)
        crashShow(this.particles, crashes.draw(), ch.x, ch.y)
        this.hooks.onCrash()
        if (sim.checkpoint < 0) this.restartAt = now + RESTART_MS
        break
      }
      case "hard": {
        // Down on the tail: a thump, a shower of road, a shaken driver.
        this.shaken = 0.7
        this.camera.shake(0.45)
        this.squashV += 3
        this.burst(sim.wheels[0], 14, 1)
        for (let i = 0; i < 4; i++) this.particles.spawn(P.star, ch.x - 0.6, ch.y + 1.1, (Math.random() - 0.5) * 4, 3 + Math.random() * 2, 0.7, 0.26, "#ffd23f")
        break
      }
      case "respawn": {
        this.ribbon.clear()
        copyPose(this.cur, this.prev)
        this.follow()
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2
          this.particles.spawn(P.puff, ch.x + Math.cos(a), ch.y + Math.sin(a) * 0.6, Math.cos(a), Math.sin(a), 0.4, 0.3, "#ffffff")
        }
        break
      }
      case "spring":
        this.springAge[event.index] = 0
        this.camera.shake(0.15)
        break
      case "boost-pad":
        break
      case "plank":
        break
      case "checkpoint":
        this.hooks.onCheckpoint(event.index + 1)
        this.follow()
        break
      case "finish": {
        this.finishedAt = now
        this.finish()
        finishShow(this.particles, finishes.draw(), this.track.finishX, this.track.finishY, calm)
        break
      }
    }
  }

  private burst(w: Body, count: number, strength: number): void {
    const p = this.palette
    if (!p) return
    for (let i = 0; i < count; i++) {
      const a = Math.PI * (0.1 + Math.random() * 0.8)
      const sp = 1.5 + Math.random() * 4 * (0.5 + strength)
      this.particles.spawn(P.chunk, w.x + (Math.random() - 0.5) * 0.6, w.y - 0.3, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + Math.random() * 0.4, 0.09 + Math.random() * 0.08, p.chunk)
      if (i % 2 === 0) this.particles.spawn(P.dust, w.x, w.y - 0.35, Math.cos(a) * sp * 0.5, 0.4, 0.6 + Math.random() * 0.4, 0.28, p.dust)
    }
  }

  private dustClock = 0
  private emitDust(dt: number): void {
    const p = this.palette
    if (!p) return
    const sim = this.sim
    this.dustClock += dt
    const period = 1 / 40
    if (this.dustClock < period) return
    this.dustClock = 0
    const ch = sim.chassis
    for (let i = 0; i < 2; i++) {
      const nx = sim.ground[i * 2] as number
      const ny = sim.ground[i * 2 + 1] as number
      if (nx === 0 && ny === 0) continue
      const w = sim.wheels[i] as Body
      const speed = Math.abs(w.vx) + Math.abs(w.vy)
      const slip = sim.slip[i] as number
      const amount = Math.min(1, speed / 18 + slip / 10)
      if (Math.random() > amount * 0.9) continue
      const r = this.vehicle.wheelRadius[i] as number
      const bx = w.x - nx * r
      const by = w.y - ny * r
      const back = ch.vx >= 0 ? -1 : 1
      this.particles.spawn(P.dust, bx, by + 0.1, back * (1 + Math.random() * 2 + slip * 0.3), 0.6 + Math.random() * 1.2, 0.45 + Math.random() * 0.35, 0.2 + amount * 0.18, p.dust)
      if (slip > 4 && Math.random() < 0.5) {
        this.particles.spawn(P.chunk, bx, by + 0.1, back * (2 + Math.random() * 3), 1.5 + Math.random() * 2, 0.4, 0.08, p.chunk)
      }
    }
    if (sim.boost > 0) {
      const ex = ch.x + ch.c * -1.5 - ch.s * 0.28
      const ey = ch.y + ch.s * -1.5 + ch.c * 0.28
      this.particles.spawn(P.flame, ex, ey, -ch.c * 4 + ch.vx * 0.6, -ch.s * 4 + ch.vy * 0.6, 0.25, 0.26, Math.random() < 0.5 ? "#ff8a2a" : "#ffd23f")
    }
  }

  palette: Palette | null = null
  /** Draw the level alone, with no buggies: a calm ground behind a screen's content. */
  scenery = false

  render(ctx: CanvasRenderingContext2D, dpr: number, frame: Frame, backdrop: Backdrop, art: Art, seed: number): void {
    this.palette = backdrop.palette
    const riders: Rider[] = []
    if (!this.scenery) {
      for (const other of this.hooks.others()) riders.push(other)
      if (this.ghostSim && this.ghost && this.started) {
        riders.push({ pose: this.gPose, vehicle: this.ghost.vehicle, paint: this.ghost.look.paint, wheels: this.ghost.look.wheels, decal: this.ghost.look.decal, alpha: 0.38, marker: null })
      }
      if (this.guide?.ready) riders.push({ pose: this.guidePose, vehicle: this.vehicle, paint: this.look.paint, wheels: this.look.wheels, decal: this.look.decal, alpha: 0.55, marker: "#ffd23f" })
      riders.push({ pose: this.pose, vehicle: this.vehicle, paint: this.look.paint, wheels: this.look.wheels, decal: this.look.decal, alpha: 1, marker: null })
    }
    drawScene({
      ctx,
      dpr,
      frame,
      camera: this.camera,
      backdrop,
      palette: backdrop.palette,
      look: this.level.worldData.look,
      art,
      track: this.track,
      sim: this.sim,
      riders,
      particles: this.particles,
      ribbon: this.scenery ? null : this.ribbon,
      time: this.time,
      seed,
      springAge: this.springAge,
      gateAge: this.gateAge,
      newRoad: this.newRoad,
      tick: this.sim.tick,
    })
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${this.flash * 0.5})`
      ctx.fillRect(0, 0, frame.width * dpr, frame.height * dpr)
    }
  }
}

function snapshot(sim: Sim, pose: Pose): void {
  const ch = sim.chassis
  pose.x = ch.x
  pose.y = ch.y
  pose.c = ch.c
  pose.s = ch.s
  for (let i = 0; i < 2; i++) {
    const w = sim.wheels[i] as Body
    const p = pose.wheels[i] as Pose["wheels"][number]
    p.x = w.x
    p.y = w.y
    p.spin = w.spin
  }
}

function copyPose(from: Pose, to: Pose): void {
  to.x = from.x
  to.y = from.y
  to.c = from.c
  to.s = from.s
  for (let i = 0; i < 2; i++) {
    const a = from.wheels[i] as Pose["wheels"][number]
    const b = to.wheels[i] as Pose["wheels"][number]
    b.x = a.x
    b.y = a.y
    b.spin = a.spin
  }
}

function lerpPose(a: Pose, b: Pose, t: number, out: Pose): void {
  out.x = a.x + (b.x - a.x) * t
  out.y = a.y + (b.y - a.y) * t
  let c = a.c + (b.c - a.c) * t
  let s = a.s + (b.s - a.s) * t
  const n = Math.sqrt(c * c + s * s) || 1
  c /= n
  s /= n
  out.c = c
  out.s = s
  for (let i = 0; i < 2; i++) {
    const wa = a.wheels[i] as Pose["wheels"][number]
    const wb = b.wheels[i] as Pose["wheels"][number]
    const wo = out.wheels[i] as Pose["wheels"][number]
    wo.x = wa.x + (wb.x - wa.x) * t
    wo.y = wa.y + (wb.y - wa.y) * t
    wo.spin = wa.spin + (wb.spin - wa.spin) * t
  }
}
