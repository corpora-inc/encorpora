// A run as it is seen and heard: the game's events become squash, pops,
// sparks, fireworks, a hatching dragon and sound; and each frame draws the
// place, the jar, the creatures (who watch what you hold, and light up when
// it would land on one of their own kind), the dropper with its aim, and the
// chain of kinds.

import { cast, type Landing } from "../sim/cast.ts"
import { type Game, type GameEvent, isTrick, POWER_RADIUS, type PowerKind } from "../sim/game.ts"
import { DRAGON, KINDS, radiusOf } from "../sim/kinds.ts"
import type { Body } from "../sim/physics.ts"
import { backdrop, drawPower, type GlassId, jarLayers, POWER_COLORS, portrait, sprite, type TrailId } from "./art.ts"
import { type DragonLook, dragonOf, drawDragon, drawFace, type FaceState, type HatId, PALETTES, SPRITE_SPAN, shadowOf } from "./creatures.ts"
import { breathKind, Hatch, WAYS, type HatchWorld } from "./hatch.ts"
import { AIM, AIM_TWIN, css, EDGE, line } from "./ink.ts"
import type { Layout } from "./layout.ts"
import { ARRIVALS, HABITS, type Manner } from "./manners.ts"
import { Kind, Particles } from "./particles.ts"
import type { Sound } from "./sound.ts"
import { trailShape } from "./still.ts"

export type Look = { hat: HatId; glass: GlassId; trail: TrailId }

export type SceneHooks = {
  /** A kind appeared in the jar (dropped or made). */
  onKind(tier: number): void
  onMerge(tier: number, chain: number, mult: number): void
  onDragon(): void
  /** The hatching burst: the dragon is out. */
  onRoar(): void
  onOverflow(): void
  onPowerReady(power: PowerKind): void
  onStreak(streak: number): void
  onGust(dir: number): void
  /** Drops in a row that each landed on their own twin. */
  onMatch(run: number): void
}

/** The dragon that came along: who it is, and how old. */
export type Mate = { readonly look: DragonLook; readonly age: 0 | 1 | 2 | 3 }

/** Its height on the rim, in jar units, by age. */
const MATE_SIZE = [1.7, 2, 2.25, 2.45] as const
/** Seconds between the sounds of landings, at least. */
const LAND_GAP = 0.12
/** How long the fly-past of every dragon takes, in seconds. */
const PARADE = 3.4
/** How long its trick's flight takes. */
const FLIGHT = 1.05

export const quietHooks: SceneHooks = { onKind() {}, onMerge() {}, onDragon() {}, onRoar() {}, onOverflow() {}, onPowerReady() {}, onStreak() {}, onGust() {}, onMatch() {} }

type Vis = { manner: Manner | null; since: number; sq: number; sqv: number; sqx: number; sqy: number; born: number; seed: number }

const TAU = Math.PI * 2

/** Every way of hatching before any comes again. */
let ways: number[] = []
function nextWay(): number {
  if (ways.length === 0) {
    ways = Array.from({ length: WAYS }, (_, i) => i)
    for (let i = ways.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ways[i], ways[j]] = [ways[j] as number, ways[i] as number]
    }
  }
  return ways.pop() as number
}
const RAINBOW = ["#ff5f6d", "#ffa94a", "#ffe45c", "#5fe08a", "#4cc3ff", "#9b6bff"]

export class Scene {
  readonly game: Game
  readonly particles = new Particles()
  look: Look
  /** Which kinds this child has met (bits), for the chain strip. */
  met = 0
  /** Whether this jar's dragon has hatched before, for the strip's last place. */
  dragonKnown = false
  /** Seconds since the scene began. */
  time = 0
  /** The jar is shown, not played (a still behind a card, or the title). */
  scenery = false
  /** The title's jar: no strip, no aim guide. */
  attract = false
  private readonly vis = new Map<number, Vis>()
  /** A dragon hatching, while it does. */
  hatch: Hatch | null = null
  private hatchPoints = 0
  private seekFrom: { x: number; y: number } | null = null
  private shake = 0
  private flash = 0
  private bumperGlow: number[] = []
  private warnAt = 0
  private lightning = 0
  private readonly sound: Sound
  private readonly hooks: SceneHooks
  private readonly calm: () => boolean
  landing: Landing | null = null
  /** The dragon on the rim, and where it is: -1 on the left post, 1 on the right. */
  mate: Mate | null = null
  private mateAt = 1
  private mateSide = 1
  /** Seconds left of its cheer, and of its trick's flight. */
  private cheer = 0
  private flight = 0
  /** Where the title's dragon is. */
  private readonly titleDragon = { x: 0, y: 0, face: 1 }
  private hopIn = 1.5
  /** When a landing last sounded. */
  private landedAt = -1
  /** Arrivals not used yet: all of them before any again. */
  private arrivals: Manner[] = []
  private habitIn = 2
  /** Every dragon the child has hatched, and how long until their fly-past is over. */
  friends: readonly DragonLook[] = []
  private parade = 0
  /** A short screen: the title's words leave the dragon less room. */
  titleSmall = false

  constructor(game: Game, look: Look, sound: Sound, hooks: SceneHooks, calm: () => boolean) {
    this.game = game
    this.look = look
    this.sound = sound
    this.hooks = hooks
    this.calm = calm
    this.bumperGlow = game.jar.bumpers.map(() => 0)
  }

  // ─── Time ──────────────────────────────────────────────────────────────────

  /** Advance the game (when playing) and everything seen. */
  update(dt: number, play: boolean): void {
    this.time += dt
    const rate = this.hatch ? this.hatch.rate() : 1
    if (play && rate > 0) this.game.update(dt * rate)
    this.drain()
    if (this.hatch) {
      this.hatch.update(dt, this.hatchWorld())
      if (this.hatch.done) this.hatch = null
    }
    this.particles.update(dt)
    this.trails(dt)
    for (const v of this.vis.values()) {
      // A spring back to round.
      v.sqv += (-v.sq * 260 - v.sqv * 16) * dt
      v.sq += v.sqv * dt
    }
    this.shake = Math.max(0, this.shake - dt * 2.4)
    this.flash = Math.max(0, this.flash - dt * 1.8)
    for (let i = 0; i < this.bumperGlow.length; i++) this.bumperGlow[i] = Math.max(0, (this.bumperGlow[i] as number) - dt * 3)
    if (this.game.jar.id === "storm") {
      this.lightning = Math.max(0, this.lightning - dt * 3)
      if (!this.calm() && play && Math.sin(this.time * 0.37) > 0.995 && this.lightning <= 0) this.lightning = 1
    }
    this.moveMate(dt)
    this.habits(dt)
    if (this.attract) this.moveTitle(dt)
    // Warning ticks while the jar is over the line.
    if (play && this.game.overflowing > 0 && !this.game.over && this.time >= this.warnAt) {
      this.sound.warn(this.game.overflowing)
      this.warnAt = this.time + 0.5 - 0.32 * this.game.overflowing
    }
    if (this.vis.size > this.game.phys.bodies.length + 40) {
      const alive = new Set(this.game.phys.bodies.map((b) => b.id))
      for (const id of this.vis.keys()) if (!alive.has(id)) this.vis.delete(id)
    }
    if (!this.scenery && !this.attract) this.aimLanding()
  }

  /** The dragon on the rim keeps clear of the parasol, cheers, and comes back from its trick. */
  private moveMate(dt: number): void {
    if (!this.mate) return
    const along = this.game.aimX / this.game.jar.width
    if (along > 0.62) this.mateSide = -1
    else if (along < 0.38) this.mateSide = 1
    this.mateAt += (this.mateSide - this.mateAt) * Math.min(1, dt * (this.calm() ? 30 : 5))
    this.cheer = Math.max(0, this.cheer - dt)
    this.flight = Math.max(0, this.flight - dt)
    if (this.flight > 0 && !this.calm()) this.breath(this.matePose().x, this.matePose().y, this.mate.look, this.matePose().face)
  }

  private breath(x: number, y: number, look: DragonLook, face: number): void {
    for (let i = 0; i < 2; i++) {
      const a = (Math.random() - 0.3) * 0.9
      const v = 5 + Math.random() * 4
      this.particles.add(breathKind(look), x + face * 1.1, y - 0.6, Math.cos(a) * v * face, Math.sin(a) * v, 0.5, 0.2, look.breath[Math.floor(Math.random() * look.breath.length)] ?? "#ffffff", 0)
    }
  }

  /** Where the dragon on the rim is now, which way it faces, and how it flaps. */
  private matePose(): { x: number; y: number; face: number; flap: number } {
    const jar = this.game.jar
    const half = jar.width / 2
    const px = half + this.mateAt * (half - 1.7)
    // Crossing from post to post it flies a low arc over the mouth.
    const between = 1 - Math.min(1, Math.abs(this.mateAt))
    const calm = this.calm()
    if (this.flight > 0 && !calm) {
      const k = 1 - this.flight / FLIGHT
      const phi = k * TAU
      return { x: half + Math.cos(phi) * (half - 1.6) * Math.sign(this.mateAt || 1), y: -0.9 + Math.sin(k * Math.PI) * jar.depth * 0.5, face: Math.sin(phi) * Math.sign(this.mateAt || 1) > 0 ? -1 : 1, flap: this.time * 20 }
    }
    const hop = calm ? 0 : Math.abs(Math.sin(this.cheer * 9)) * Math.min(0.5, this.cheer)
    const flap = calm ? 0.6 : between > 0.1 || this.cheer > 0 ? this.time * 16 : -1.1 + Math.sin(this.time * 1.7) * 0.25
    return { x: px, y: -1.0 - between * 0.9 - hop, face: this.mateSide === 1 ? -1 : 1, flap }
  }

  private drawMate(g: CanvasRenderingContext2D, s: number): void {
    const mate = this.mate
    if (!mate) return
    const pose = this.matePose()
    const blink = (this.time + 1.3) % 3.7 < 0.14
    g.save()
    g.translate(pose.x, pose.y)
    g.scale(pose.face / s, 1 / s)
    drawDragon(g, mate.look, (MATE_SIZE[mate.age] as number) * s, pose.flap, this.calm() ? 0 : this.time, { age: mate.age, blink, mouth: this.cheer > 0 || this.flight > 0 ? 0.8 : 0 })
    g.restore()
  }

  /** Every dragon hatched so far flies across the sky. */
  flyPast(): void {
    if (this.friends.length > 0 && this.parade <= 0 && !this.calm()) this.parade = PARADE
  }

  private arrival(): Manner {
    if (this.arrivals.length === 0) {
      this.arrivals = [...ARRIVALS]
      for (let i = this.arrivals.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[this.arrivals[i], this.arrivals[j]] = [this.arrivals[j] as Manner, this.arrivals[i] as Manner]
      }
    }
    return this.arrivals.pop() as Manner
  }

  /** Every little while a creature at rest does something of its own. */
  private habits(dt: number): void {
    this.parade = Math.max(0, this.parade - dt)
    if (this.calm()) return
    this.habitIn -= dt
    if (this.habitIn > 0) return
    this.habitIn = 0.7 + Math.random() * 1.3
    const resting = this.game.phys.bodies.filter((b) => !b.dead && b.tier >= 0 && b.age > 200 && Math.abs(b.vx) + Math.abs(b.vy) < 1)
    const b = resting[Math.floor(Math.random() * resting.length)]
    if (!b) return
    const v = this.visOf(b)
    if (v.manner && this.time - v.since < v.manner.seconds) return
    v.manner = (HABITS[b.tier] as readonly [Manner, Manner])[Math.random() < 0.6 ? 0 : 1]
    v.since = this.time
  }

  /** The dragons in a line across the sky, each at its own height, behind the jar. */
  private drawParade(g: CanvasRenderingContext2D, layout: Layout, dpr: number): void {
    if (this.parade <= 0) return
    const k = 1 - this.parade / PARADE
    const size = Math.max(40, Math.min(86, layout.scale * 2.6)) * dpr
    const gap = size * 1.7
    const w = layout.width * dpr
    const x0 = -size + (w + gap * this.friends.length + size * 2) * k
    const y = (layout.oy + layout.scale * 3.4) * dpr
    this.friends.forEach((look, i) => {
      const x = x0 - i * gap
      if (x < -size * 1.5 || x > w + size * 1.5) return
      g.save()
      g.translate(x, y + Math.sin(this.time * 4 + i * 1.3) * size * 0.25)
      drawDragon(g, look, size, this.time * 15 + i, this.time + i, { mouth: (i + Math.floor(this.time * 3)) % 3 === 0 ? 0.8 : 0 })
      g.restore()
    })
  }

  /** The title: a dragon at home in its jar, and the creatures under it, who now and then jump for it. */
  private moveTitle(dt: number): void {
    const jar = this.game.jar
    const t = this.calm() ? 0 : this.time
    const at = this.titleDragon
    const x = jar.width * (0.5 + 0.13 * Math.sin(t * 0.55))
    if (Math.abs(Math.cos(t * 0.55)) > 0.25) at.face = Math.cos(t * 0.55) >= 0 ? 1 : -1
    at.x = x
    at.y = jar.depth * (this.titleSmall ? 0.31 : 0.4) + Math.sin(t * 1.4) * 0.35
    if (this.calm()) return
    if (t % 7 > 5.9 && t % 7 < 6.6) this.breath(at.x + at.face * 1.4, at.y - 0.7, dragonOf(jar.id), at.face)
    // On the title a pop tosses nobody out of the jar, even on the moon.
    const most = Math.sqrt(2 * this.game.phys.gy * 0.9)
    for (const b of this.game.phys.bodies) if (b.vy < -most) b.vy = -most
    this.hopIn -= dt
    if (this.hopIn > 0) return
    this.hopIn = 0.9 + Math.random() * 1.6
    // Only the small ones, with nothing on top of the jar's upper half: a jump never leaves the jar, however light things are there.
    const resting = this.game.phys.bodies.filter((b) => !b.dead && b.touching > 0 && b.tier <= 3 && b.y > jar.depth * 0.5)
    const one = resting[Math.floor(Math.random() * resting.length)]
    if (!one) return
    this.game.phys.wakeAll()
    one.vy -= Math.sqrt(2 * this.game.phys.gy * 0.7)
    this.visOf(one).sq = 0.16
  }

  private drawTitleDragon(g: CanvasRenderingContext2D, s: number): void {
    const jar = this.game.jar
    const at = this.titleDragon
    const look = dragonOf(jar.id)
    const size = jar.width * (this.titleSmall ? 0.34 : 0.4)
    const roar = this.time % 7 > 5.8 && this.time % 7 < 6.7 && !this.calm()
    g.save()
    const glow = g.createRadialGradient(at.x, at.y, size * 0.1, at.x, at.y, size * 1.1)
    glow.addColorStop(0, "rgba(255, 236, 170, 0.5)")
    glow.addColorStop(1, "rgba(255, 236, 170, 0)")
    g.fillStyle = glow
    g.fillRect(at.x - size * 1.1, at.y - size * 1.1, size * 2.2, size * 2.2)
    g.translate(at.x, at.y)
    g.scale(at.face / s, 1 / s)
    drawDragon(g, look, size * s, this.calm() ? 1.2 : this.time * 5.5, this.calm() ? 0 : this.time, { mouth: roar ? 0.9 : 0, blink: this.time % 4.1 < 0.15 })
    g.restore()
  }

  /** A dragon is hatching: play waits for it (a tap skips it). */
  get busy(): boolean {
    return this.hatch !== null && !this.hatch.done
  }

  skipHatch(): void {
    if (!this.hatch) return
    this.hatch.skip(this.hatchWorld())
    this.hatch = null
  }

  private hatchWorld(): HatchWorld {
    const hatch = this.hatch
    return {
      particles: this.particles,
      roar: () => this.game.roarNow(),
      crack: (step) => this.sound.crack(step),
      burst: () => {
        if (!hatch) return
        const calm = this.calm()
        this.particles.text(hatch.x, hatch.y - 2.6, `+${this.hatchPoints}`, "#ffe45c", 1.1)
        if (!calm) {
          this.flash = 1
          this.shake = 1
          for (let i = 0; i < 6; i++) this.particles.firework(0.6 + Math.random() * (this.game.jar.width - 1.2), -0.3, RAINBOW[i] as string, 3 + Math.random() * 3)
        }
        this.sound.roar(hatch.look.kind)
        this.hooks.onRoar()
      },
    }
  }

  private visOf(b: Body): Vis {
    let v = this.vis.get(b.id)
    if (!v) {
      v = { manner: null, since: 0, sq: 0, sqv: 0, sqx: 0, sqy: 1, born: -10, seed: (b.id * 2654435761) % 1000 }
      this.vis.set(b.id, v)
    }
    return v
  }

  private bodyById(id: number): Body | undefined {
    return this.game.phys.bodies.find((b) => b.id === id)
  }

  private drain(): void {
    const events = this.game.events
    if (events.length === 0) return
    const calm = this.calm()
    let swept = false
    for (const e of events) this.handle(e, calm, () => (swept = true))
    if (swept) this.sound.sweep()
    events.length = 0
  }

  private handle(e: GameEvent, calm: boolean, swept: () => void): void {
    const p = this.particles
    switch (e.type) {
      case "drop": {
        this.sound.drop("tier" in e.piece ? e.piece.tier : 1)
        if ("tier" in e.piece) this.hooks.onKind(e.piece.tier)
        break
      }
      case "impact": {
        const b = this.bodyById(e.id)
        if (b) {
          const v = this.visOf(b)
          const k = Math.min(0.32, e.speed * 0.022) * (calm ? 0.5 : 1)
          if (k > Math.abs(v.sq)) {
            v.sq = k
            v.sqv = 0
            v.sqx = e.nx
            v.sqy = e.ny
          }
        }
        // A pile settling is a few soft plops, not a rattle: each ends before many more begin.
        if (e.speed > 3.2 && this.time - this.landedAt >= LAND_GAP) {
          this.landedAt = this.time
          this.sound.land(Math.max(0, e.tier), e.speed)
        }
        if (e.speed > 8 && e.tier >= 4) p.burst(e.x, e.y + radiusOf(e.tier) * 0.8, "rgba(255,255,255,0.8)", 4, 2.5, 0.06)
        break
      }
      case "merge": {
        const b = this.bodyById(e.id)
        if (b) {
          const v = this.visOf(b)
          v.born = this.time
          v.manner = this.arrival()
          v.since = this.time
        }
        // A chain worth stopping for: every dragon hatched so far flies past to see.
        if (e.chain === 6) this.flyPast()
        const pal = PALETTES[e.tier] as (typeof PALETTES)[number]
        const r = radiusOf(e.tier)
        p.ring(e.x, e.y, r, pal.light, 0.42)
        p.burst(e.x, e.y, pal.body, 8 + e.tier * 2, 4 + e.tier * 0.5, 0.1 + e.tier * 0.012)
        p.burst(e.x, e.y, "#ffffff", 4 + e.tier, 3, 0.07)
        const label = e.mult > 1 ? `+${e.points}  ×${e.mult}` : `+${e.points}`
        if (!this.attract) p.text(e.x, e.y - r - 0.2, label, e.mult > 1 ? "#ffe45c" : "#ffffff", 0.55 + Math.min(0.35, e.mult * 0.06))
        if (e.chain >= 3 && !this.attract) {
          const n = Math.min(5, e.chain - 2)
          for (let i = 0; i < n; i++) p.firework(0.8 + Math.random() * (this.game.jar.width - 1.6), -0.4, RAINBOW[(e.chain + i) % RAINBOW.length] as string, 2.6 + Math.random() * 2.4)
        }
        if (e.tier >= 6 && !calm) this.shake = Math.min(1, this.shake + 0.12 * (e.tier - 5))
        this.sound.merge(e.tier, e.chain)
        if (e.chain >= 3 || e.tier >= 6) this.cheer = 0.9
        this.hooks.onKind(e.tier)
        this.hooks.onMerge(e.tier, e.chain, e.mult)
        break
      }
      case "seek":
        this.seekFrom = { x: e.fromX, y: e.fromY }
        break
      case "dragon": {
        // A second one before the first has flown: the first is done at once.
        if (this.hatch) this.skipHatch()
        const first = !this.dragonKnown
        this.hatchPoints = e.points
        this.hatch = new Hatch(e.x, e.y, this.game.jar, dragonOf(this.game.jar.id), calm, first, this.seekFrom, nextWay())
        this.seekFrom = null
        this.hooks.onDragon()
        break
      }
      case "roar":
        break
      case "power-ready": {
        this.sound.powerReady()
        this.hooks.onPowerReady(e.power)
        break
      }
      case "match": {
        // A ring of light where the twins met, and a chime that climbs with each in a row.
        p.ring(e.x, e.y, 0.9, "#ffe45c", 0.5)
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU
          p.add(Kind.Star, e.x, e.y, Math.cos(a) * 3, Math.sin(a) * 3, 0.45, 0.12, "#fff3a8", 0)
        }
        if (e.run >= 2) p.text(e.x, e.y + 0.8, `+${e.points}`, "#8ff5c8", 0.5)
        this.sound.match(e.run)
        this.hooks.onMatch(e.run)
        break
      }
      case "trick": {
        const color = POWER_COLORS[e.trick]
        this.flight = FLIGHT
        this.cheer = FLIGHT + 0.4
        for (const [x, y] of e.at) {
          p.ring(x, y, 1, color, 0.6)
          p.burst(x, y, color, 12, 5, 0.14)
        }
        if (this.mate) this.sound.trick(this.mate.look.kind)
        break
      }
      case "power": {
        if (isTrick(e.power)) break
        const color = POWER_COLORS[e.power]
        if (e.power === "pop") {
          p.ring(e.x, e.y, radiusOf(e.tier) + 0.4, color, 0.5)
          p.burst(e.x, e.y, (PALETTES[e.tier] as (typeof PALETTES)[number]).body, 18, 6, 0.14)
          p.burst(e.x, e.y, color, 10, 5, 0.12)
          if (e.points > 0) p.text(e.x, e.y - 0.6, `+${e.points}`, "#ffffff", 0.55)
        } else if (e.power === "rainbow") {
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * TAU
            p.add(Kind.Star, e.x, e.y, Math.cos(a) * 5, Math.sin(a) * 5, 0.7, 0.16, RAINBOW[i % RAINBOW.length] as string, 2)
          }
        } else {
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU
            const r = radiusOf(e.tier) + 0.8
            p.add(Kind.Glint, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, -Math.cos(a) * 3, -Math.sin(a) * 3, 0.3, 0.1, color, 0)
          }
          p.ring(e.x, e.y, radiusOf(e.tier), color, 0.4)
        }
        this.sound.power()
        break
      }
      case "fizzle": {
        p.burst(e.x, e.y, "rgba(255,255,255,0.7)", 6, 2, 0.08)
        this.sound.fizzle()
        break
      }
      case "bumper": {
        this.game.jar.bumpers.forEach((k, i) => {
          if (Math.hypot(k.x - e.x, k.y - e.y) < 3) this.bumperGlow[i] = 1
        })
        p.burst(e.x, e.y, "#ffe45c", 5, 3, 0.07)
        this.sound.bumper()
        break
      }
      case "shake-warn":
        this.sound.shakeWarn()
        break
      case "shake":
        this.sound.shake()
        if (!calm) this.shake = 0.8
        for (let i = 0; i < 40; i++) p.add(Kind.Spark, Math.random() * this.game.jar.width, Math.random() * this.game.jar.depth, (Math.random() - 0.5) * 5, -3 - Math.random() * 5, 1.6, 0.09, "#ffffff", 5)
        break
      case "gust-warn":
        this.sound.gustWarn()
        this.hooks.onGust(e.dir)
        break
      case "gust":
        this.sound.gust()
        break
      case "streak":
        this.sound.streak(e.streak)
        this.hooks.onStreak(e.streak)
        break
      case "swept": {
        const color = e.tier >= 0 ? (PALETTES[e.tier] as (typeof PALETTES)[number]).body : "#ffffff"
        p.burst(e.x, e.y, color, 8, 4, 0.12)
        p.add(Kind.Bubble, e.x, e.y, 0, -2.5, 1, e.r * 0.6, "rgba(255,255,255,0.7)", -1)
        swept()
        break
      }
      case "overflow":
        this.sound.overflow()
        this.hooks.onOverflow()
        break
    }
  }

  /** Falling creatures leave the trail the child wears. */
  private trails(dt: number): void {
    if (this.scenery) return
    const trail = this.look.trail
    for (const b of this.game.phys.bodies) {
      if (b.age > 150 || b.vy < 2.5 || b.touching > 0) continue
      const chance = dt * 40
      if (Math.random() > chance) continue
      const x = b.x + (Math.random() - 0.5) * b.r
      const y = b.y - b.r * 0.6
      const p = this.particles
      if (trail === "hearts") p.add(Kind.Heart, x, y, (Math.random() - 0.5) * 0.6, -0.6, 0.6, 0.14, "#ff7fb0", -1)
      else if (trail === "bubbles") p.add(Kind.Bubble, x, y, (Math.random() - 0.5) * 0.5, -0.8, 0.7, 0.1 + Math.random() * 0.08, "rgba(200,240,255,0.85)", -2)
      else if (trail === "comet") p.add(Kind.Flame, x, y, (Math.random() - 0.5) * 0.4, -0.4, 0.4, 0.16, Math.random() < 0.5 ? "#ffb347" : "#ff6a3d", 0)
      else if (trail === "rainbow") p.add(Kind.Spark, x, y, 0, -0.3, 0.5, 0.11, RAINBOW[Math.floor(this.time * 12) % RAINBOW.length] as string, 0)
      else if (trail === "dragonfire") p.add(Kind.Flame, x, y, (Math.random() - 0.5) * 0.4, -0.4, 0.45, 0.18, ["#ff5f3d", "#35c98a", "#9db4ff", "#b48bff"][Math.floor(this.time * 9) % 4] as string, 0)
      else if (trail !== "sparkle") p.shape(((i) => (g, rot) => trailShape(g, trail, 0, 0, 0.15, i, rot))(Math.floor(Math.random() * 30)), x, y, (Math.random() - 0.5) * 0.9, trail === "lightning" ? 0 : -0.5, trail === "lightning" ? 0.3 : 0.75)
      else p.add(Kind.Glint, x, y, (Math.random() - 0.5) * 0.4, -0.3, 0.45, 0.07, Math.random() < 0.5 ? "#fff6c8" : "#ffffff", 0)
    }
  }

  private aimLanding(): void {
    const g = this.game
    if (!g.ready) {
      this.landing = null
      return
    }
    const r = g.currentRadius()
    const dx = Math.sin(g.lean)
    const dy = Math.cos(g.lean)
    this.landing = cast(g.jar, g.phys.bodies, g.aimX, g.dropY(r), r, dx, dy)
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  /** The whole frame. */
  draw(g: CanvasRenderingContext2D, layout: Layout, dpr: number): void {
    const game = this.game
    const jar = game.jar
    const calm = this.calm()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.drawImage(backdrop(jar.id, jar, layout, dpr), 0, 0)
    if (this.lightning > 0) {
      g.fillStyle = `rgba(200, 210, 255, ${(this.lightning * 0.25).toFixed(3)})`
      g.fillRect(0, 0, layout.width * dpr, layout.height * dpr)
    }
    this.drawParade(g, layout, dpr)
    const s = layout.scale * dpr
    // The globe trembles before it is shaken.
    const tremble = game.shaking && !calm ? Math.sin(this.time * 44) * 0.05 * s : 0
    const shakeX = calm ? 0 : tremble + Math.sin(this.time * 61) * this.shake * 0.12 * s
    const shakeY = calm ? 0 : Math.cos(this.time * 53) * this.shake * 0.1 * s
    const pivotX = jar.width / 2
    const pivotY = jar.depth + 0.3
    // The jar's frame: rocking about its foot.
    const hatch = this.hatch
    const zoom = hatch ? hatch.zoom() : 1
    const setJar = () => {
      g.setTransform(1, 0, 0, 1, 0, 0)
      if (hatch && zoom !== 1) {
        // Leaning in to the egg.
        const ex = layout.ox * dpr + hatch.x * s
        const ey = layout.oy * dpr + hatch.y * s
        g.translate(ex, ey)
        g.scale(zoom, zoom)
        g.translate(-ex, -ey)
      }
      g.translate(layout.ox * dpr + pivotX * s + shakeX, layout.oy * dpr + pivotY * s + shakeY)
      g.rotate(game.lean)
      g.translate(-pivotX * s, -pivotY * s)
    }
    setJar()
    const layers = jarLayers(jar, this.look.glass, s)
    g.drawImage(layers.back, layers.x0, layers.y0)
    this.drawBumpers(g, s)
    this.drawDanger(g, s)
    g.scale(s, s)
    // Unit space from here: 1 = one jar unit.
    const bodies = game.phys.bodies
    const target = this.landing?.body ?? null
    const holding = game.current
    const matchTier = "tier" in holding ? holding.tier : -2
    const lookAtX = this.attract ? this.titleDragon.x : game.aimX
    const lookAtY = this.attract ? this.titleDragon.y : game.dropY()
    if (!this.scenery && !this.attract && target && target.tier === matchTier && game.ready) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 9)
      g.save()
      g.globalCompositeOperation = "lighter"
      const glow = g.createRadialGradient(target.x, target.y, target.r * 0.6, target.x, target.y, target.r * 1.5)
      glow.addColorStop(0, `rgba(255, 236, 140, ${(0.35 + pulse * 0.3).toFixed(3)})`)
      glow.addColorStop(1, "rgba(255, 236, 140, 0)")
      g.fillStyle = glow
      g.fillRect(target.x - target.r * 1.6, target.y - target.r * 1.6, target.r * 3.2, target.r * 3.2)
      g.restore()
    }
    const nestEgg = this.scenery ? null : game.nestEggBody()
    const seeking = nestEgg !== null && "power" in holding && holding.power === "rainbow"
    if (nestEgg) this.drawNestGlow(g, nestEgg, seeking)
    if (this.attract) this.drawTitleDragon(g, s)
    for (const b of bodies) this.drawBody(g, b, s, b === target && target.tier === matchTier, lookAtX, lookAtY)
    if (nestEgg && seeking && game.ready) this.drawSeekPath(g, nestEgg)
    if (!this.scenery && this.flight <= 0) this.drawMate(g, s)
    if (!this.scenery) this.drawDropper(g, s)
    if (!this.scenery && this.flight > 0) this.drawMate(g, s)
    // A still behind a card or a shelf has nothing caught in the air.
    if (!this.scenery) this.particles.draw(g, s, calm)
    g.setTransform(1, 0, 0, 1, 0, 0)
    setJar()
    g.drawImage(layers.front, layers.x0, layers.y0)
    this.drawGust(g, s)
    if (hatch) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      hatch.drawDim(g, layout.width * dpr, layout.height * dpr, { x: layout.ox * dpr + hatch.x * s, y: layout.oy * dpr + hatch.y * s })
      setJar()
      g.scale(s, s)
      hatch.draw(g, s, this.time)
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (this.flash > 0) {
      g.fillStyle = `rgba(255, 248, 220, ${(this.flash * 0.55).toFixed(3)})`
      g.fillRect(0, 0, layout.width * dpr, layout.height * dpr)
    }
    if (game.overflowing > 0 && !this.scenery) {
      const a = game.overflowing * (0.35 + 0.25 * Math.sin(this.time * 10))
      const w = layout.width * dpr
      const h = layout.height * dpr
      const edge = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.75)
      edge.addColorStop(0, "rgba(255, 60, 90, 0)")
      edge.addColorStop(1, `rgba(255, 60, 90, ${a.toFixed(3)})`)
      g.fillStyle = edge
      g.fillRect(0, 0, w, h)
    }
    if (!this.attract) this.drawLadder(g, layout, dpr)
    if (hatch && !this.attract) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      const book = { x: (layout.menu.x + layout.menu.w / 2) * dpr, y: (layout.menu.y + layout.menu.h / 2) * dpr }
      hatch.drawPage(g, layout.width * dpr, layout.height * dpr, book, dpr, game.jar.dragon)
    }
  }

  private drawBumpers(g: CanvasRenderingContext2D, s: number): void {
    this.game.jar.bumpers.forEach((k, i) => {
      const glow = this.bumperGlow[i] as number
      const x = k.x * s
      const y = k.y * s
      const r = k.r * s
      g.save()
      g.globalCompositeOperation = "lighter"
      const halo = g.createRadialGradient(x, y, r * 0.5, x, y, r * (2.2 + glow))
      halo.addColorStop(0, `rgba(255, 220, 90, ${(0.35 + glow * 0.5).toFixed(3)})`)
      halo.addColorStop(1, "rgba(255, 220, 90, 0)")
      g.fillStyle = halo
      g.fillRect(x - r * 3.5, y - r * 3.5, r * 7, r * 7)
      g.restore()
      const body = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r)
      body.addColorStop(0, "#fffbe0")
      body.addColorStop(0.5, glow > 0.1 ? "#ffe45c" : "#ffc93a")
      body.addColorStop(1, "#c98a12")
      g.fillStyle = body
      g.beginPath()
      g.arc(x, y, r * (1 + glow * 0.15), 0, TAU)
      g.fill()
      g.strokeStyle = "rgba(255,255,255,0.8)"
      g.lineWidth = Math.max(1, r * 0.12)
      g.stroke()
    })
  }

  private drawDanger(g: CanvasRenderingContext2D, s: number): void {
    const game = this.game
    if (this.scenery && game.danger < 0.5) return
    const jar = game.jar
    const y = jar.danger * s
    const d = game.danger
    const o = game.overflowing
    const span = jar.width * s
    g.save()
    g.setLineDash([0.32 * s, 0.24 * s])
    g.lineWidth = Math.max(1.5, 0.07 * s)
    const pulse = o > 0 ? 0.5 + 0.5 * Math.sin(this.time * 12) : 0
    const dashes = () => {
      g.beginPath()
      g.moveTo(0.15 * s, y)
      g.lineTo(span - 0.15 * s, y)
      g.stroke()
    }
    // A light line on a dark edge: seen on a pale sky and a dark one.
    const width = g.lineWidth
    g.strokeStyle = css(EDGE)
    g.lineWidth = width + Math.max(2, 0.09 * s)
    dashes()
    g.strokeStyle = o > 0 ? `rgb(255, ${Math.round(110 - pulse * 40)}, 120)` : css(line(d))
    g.lineWidth = width
    dashes()
    g.setLineDash([])
    if (o > 0) {
      // How long it has been over: a bar that fills along the line.
      g.strokeStyle = "rgba(255, 70, 100, 0.95)"
      g.lineWidth = Math.max(3, 0.16 * s)
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(span / 2 - (span / 2 - 0.2 * s) * o, y)
      g.lineTo(span / 2 + (span / 2 - 0.2 * s) * o, y)
      g.stroke()
    }
    g.restore()
  }

  private drawBody(g: CanvasRenderingContext2D, b: Body, s: number, wide: boolean, lookAtX: number, lookAtY: number): void {
    const power = this.game.powerOf(b)
    const v = this.visOf(b)
    g.save()
    g.translate(b.x, b.y)
    if (Math.abs(v.sq) > 0.002) {
      const dir = Math.atan2(v.sqy, v.sqx)
      g.rotate(dir)
      g.scale(1 - v.sq, 1 + v.sq * 0.55)
      g.rotate(-dir)
    }
    if (power) {
      g.scale(1 / s, 1 / s)
      drawPower(g, power, POWER_RADIUS * s, this.time)
      g.restore()
      return
    }
    const tier = b.tier
    const full = radiusOf(tier)
    const age = this.time - v.born
    let pop = 1
    if (age < 0.4 && !this.calm()) pop = 1 + Math.sin((age / 0.4) * Math.PI) * 0.22 * (1 - age / 0.4)
    const k = (b.r / full) * pop
    // What it is up to: a manner bends it a little, about its foot.
    const manner = v.manner && this.time - v.since < v.manner.seconds && !this.calm() ? v.manner : null
    const through = manner ? (this.time - v.since) / manner.seconds : 0
    const stretch = manner?.stretch?.(through) ?? 0
    if (stretch !== 0) {
      g.translate(0, b.r)
      g.scale(1 - stretch * 0.6, 1 + stretch)
      g.translate(0, -b.r)
    }
    g.rotate(b.angle + (manner?.lean?.(through) ?? 0))
    g.scale(k, k)
    const img = sprite(tier, this.look.hat, full * s)
    const span = SPRITE_SPAN * full
    g.drawImage(img, -span / 2, -span / 2, span, span)
    // The face, live, in pixels.
    g.scale(1 / s, 1 / s)
    const dx = lookAtX - b.x
    const dy = lookAtY - b.y
    const d = Math.hypot(dx, dy) || 1
    const ca = Math.cos(-b.angle)
    const sa = Math.sin(-b.angle)
    const lx = (dx / d) * ca - (dy / d) * sa
    const ly = (dx / d) * sa + (dy / d) * ca
    const blinkPhase = (this.time + v.seed * 0.0047) % (3.2 + (v.seed % 7) * 0.3)
    const speed = Math.abs(b.vx) + Math.abs(b.vy)
    const face: FaceState = {
      lookX: this.scenery ? 0.1 : lx,
      lookY: this.scenery ? 0.2 : ly,
      blink: blinkPhase < 0.12 ? 1 : 0,
      wide,
      mood: age < 0.7 && !manner ? "grin" : speed > 9 ? "oh" : b.y - b.r < this.game.jar.danger + 1.4 && b.age > 120 ? "worried" : wide ? "grin" : "happy",
    }
    // A twin on its way, a fall or the danger line matter more than any habit.
    const busy = wide || speed > 9 || face.mood === "worried"
    drawFace(g, tier, full * s, manner && !busy ? { ...face, ...manner.face(through) } : face)
    g.restore()
  }

  private drawDropper(g: CanvasRenderingContext2D, s: number): void {
    const game = this.game
    if (game.over) return
    const r = game.currentRadius()
    const x = game.aimX
    const y = game.dropY(r)
    const ready = game.ready
    const grow = ready ? 1 : Math.max(0.2, 1 - game.cooldown / 30)
    const bob = this.calm() ? 0 : Math.sin(this.time * 3.2) * 0.05
    // The aim: a dotted fall to where it will land (a rainbow for the nest's egg goes there wherever it is let go).
    const land = this.landing
    const toNest = "power" in game.current && game.current.power === "rainbow" && game.nestEggBody() !== null
    if (ready && land && !this.attract && !toNest) {
      const match = land.body !== null && "tier" in game.current && land.body.tier === game.current.tier
      g.save()
      for (const [ink, wider] of [
        [EDGE, 0.07],
        [match ? AIM_TWIN : AIM, 0],
      ] as const) {
        g.strokeStyle = css(ink)
        g.lineWidth = 0.07 + wider
        g.setLineDash([0.12, 0.22])
        g.lineDashOffset = -this.time * 1.2
        g.beginPath()
        g.moveTo(x, y + r)
        g.lineTo(land.x, land.y)
        g.stroke()
        g.setLineDash([])
        g.lineWidth = 0.06 + wider
        g.beginPath()
        g.arc(land.x, land.y, r, 0, TAU)
        g.stroke()
      }
      g.restore()
    }
    // The parasol the piece hangs from, in the colours of this jar's dragon. It dips as it lets go.
    const dragon = dragonOf(game.jar.id)
    const cy = y - r - 0.12 + bob + (ready ? 0 : 0.08)
    const half = 0.95
    g.save()
    g.translate(x, cy)
    g.lineJoin = "round"
    g.lineCap = "round"
    g.strokeStyle = "#6b4226"
    g.lineWidth = 0.09
    g.beginPath()
    g.moveTo(0, 0.2)
    g.lineTo(0, -0.62)
    g.stroke()
    const panel = (from: number, to: number) => {
      // One gore of the canopy: from the tip down to a scallop at the rim.
      g.beginPath()
      g.moveTo(0, -0.66)
      g.quadraticCurveTo(from * half * 0.95, -0.6, from * half, 0)
      g.quadraticCurveTo(((from + to) / 2) * half, -0.16, to * half, 0)
      g.quadraticCurveTo(to * half * 0.95, -0.6, 0, -0.66)
      g.fill()
    }
    const rims = [-1, -0.62, -0.21, 0.21, 0.62, 1]
    for (let i = 0; i + 1 < rims.length; i++) {
      g.fillStyle = i % 2 ? "#fff8ea" : dragon.body
      panel(rims[i] as number, rims[i + 1] as number)
    }
    g.strokeStyle = "rgba(40, 14, 60, 0.45)"
    g.lineWidth = 0.05
    g.beginPath()
    g.moveTo(-half, 0)
    g.quadraticCurveTo(-half * 0.95, -0.6, 0, -0.66)
    g.quadraticCurveTo(half * 0.95, -0.6, half, 0)
    g.stroke()
    g.fillStyle = dragon.trim
    g.beginPath()
    g.arc(0, -0.7, 0.09, 0, TAU)
    g.fill()
    g.restore()
    // What it holds.
    const piece = game.current
    g.save()
    g.translate(x, y + bob)
    g.scale(grow, grow)
    if ("power" in piece) {
      g.scale(1 / s, 1 / s)
      g.save()
      g.globalCompositeOperation = "lighter"
      const halo = g.createRadialGradient(0, 0, r * s * 0.6, 0, 0, r * s * 2.2)
      halo.addColorStop(0, "rgba(255,255,255,0.45)")
      halo.addColorStop(1, "rgba(255,255,255,0)")
      g.fillStyle = halo
      g.fillRect(-r * s * 2.3, -r * s * 2.3, r * s * 4.6, r * s * 4.6)
      g.restore()
      drawPower(g, piece.power, POWER_RADIUS * s, this.time)
    } else {
      const img = sprite(piece.tier, this.look.hat, r * s)
      const span = SPRITE_SPAN * r
      g.drawImage(img, -span / 2, -span / 2, span, span)
      g.scale(1 / s, 1 / s)
      const land2 = this.landing
      const match = land2?.body && land2.body.tier === piece.tier
      drawFace(g, piece.tier, r * s, { lookX: 0, lookY: 1, blink: 0, wide: Boolean(match), mood: match ? "grin" : "happy" })
    }
    g.restore()
  }

  /** The nest's egg glows warm; brighter, in rainbow colours, while a rainbow waits to fly to it. */
  private drawNestGlow(g: CanvasRenderingContext2D, egg: Body, seeking: boolean): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * (seeking ? 8 : 3))
    g.save()
    g.globalCompositeOperation = "lighter"
    const glow = g.createRadialGradient(egg.x, egg.y, egg.r * 0.7, egg.x, egg.y, egg.r * (1.6 + pulse * 0.25))
    glow.addColorStop(0, `rgba(255, 220, 120, ${(0.3 + pulse * 0.25).toFixed(3)})`)
    glow.addColorStop(1, "rgba(255, 220, 120, 0)")
    g.fillStyle = glow
    g.fillRect(egg.x - egg.r * 2, egg.y - egg.r * 2, egg.r * 4, egg.r * 4)
    g.restore()
    if (!seeking) return
    g.save()
    g.lineWidth = 0.08
    for (let i = 0; i < RAINBOW.length; i++) {
      g.strokeStyle = RAINBOW[i] as string
      g.beginPath()
      g.arc(egg.x, egg.y, egg.r + 0.18 + i * 0.09 + pulse * 0.1, 0, TAU)
      g.stroke()
    }
    g.restore()
  }

  /** Where a rainbow will fly: an arc of dots from the dropper to the nest's egg. */
  private drawSeekPath(g: CanvasRenderingContext2D, egg: Body): void {
    const game = this.game
    const fx = game.aimX
    const fy = game.dropY()
    g.save()
    for (let j = 1; j < 14; j++) {
      const k = (j + ((this.time * 3) % 1)) / 14
      const x = fx + (egg.x - fx) * k
      const y = fy + (egg.y - fy) * k - Math.sin(k * Math.PI) * 2.2
      g.fillStyle = RAINBOW[j % RAINBOW.length] as string
      g.beginPath()
      g.arc(x, y, 0.09, 0, TAU)
      g.fill()
    }
    g.restore()
  }

  private drawGust(g: CanvasRenderingContext2D, s: number): void {
    const game = this.game
    const dir = game.gustDir !== 0 ? game.gustDir : game.gustWarn
    if (dir === 0) return
    const blowing = game.gustDir !== 0
    const jar = game.jar
    g.save()
    g.strokeStyle = blowing ? "rgba(220, 235, 255, 0.6)" : "rgba(220, 235, 255, 0.28)"
    g.lineWidth = Math.max(1.5, 0.06 * s)
    g.lineCap = "round"
    const n = blowing ? 10 : 4
    for (let i = 0; i < n; i++) {
      const y = (1 + ((i * 37) % 100) / 100 * (jar.depth - 2)) * s
      const phase = ((this.time * (blowing ? 1.6 : 0.6) + i * 0.17) % 1) * (jar.width + 4) - 2
      const x = (dir > 0 ? phase : jar.width - phase) * s
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x - dir * 1.2 * s, y)
      g.stroke()
    }
    g.restore()
  }

  /** The chain of kinds, met ones in colour, the rest as shadows; the biggest made this run ringed. */
  private drawLadder(g: CanvasRenderingContext2D, layout: Layout, dpr: number): void {
    const rect = layout.ladder
    const cols = layout.ladderCols
    const count = KINDS.length + 1
    const rows = Math.ceil(count / cols)
    const cw = rect.w / cols
    const ch = rect.h / rows
    const R = Math.min(cw, ch) * 0.36
    const highest = this.game.stats.highest
    g.save()
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = "rgba(20, 8, 36, 0.45)"
    const radius = Math.min(ch, cw) / 2
    g.beginPath()
    g.roundRect(rect.x - 4, rect.y, rect.w + 8, rect.h, radius)
    g.fill()
    for (let i = 0; i < count; i++) {
      const col = cols === 11 ? i : i % cols
      const row = cols === 11 ? 0 : Math.floor(i / cols)
      const cx = rect.x + cw * (col + 0.5)
      const cy = rect.y + ch * (row + 0.5)
      if (i === highest) {
        g.strokeStyle = "rgba(255, 228, 92, 0.95)"
        g.lineWidth = 2
        g.beginPath()
        g.arc(cx, cy, R * 1.32, 0, TAU)
        g.stroke()
      }
      if (i === DRAGON) {
        g.save()
        g.translate(cx + R * 0.12, cy + R * 0.12)
        if (this.dragonKnown) drawDragon(g, dragonOf(this.game.jar.id), R * 1.5, 1.2, 0)
        else {
          g.globalAlpha = 0.55
          drawDragon(g, shadowOf(this.game.jar.id), R * 1.5, 1.2, 0)
        }
        g.restore()
        continue
      }
      const known = (this.met & (1 << i)) !== 0
      const img = portrait(i, R * dpr, "none", !known)
      const span = SPRITE_SPAN * R * 0.78
      g.drawImage(img, cx - span / 2, cy - span / 2, span, span)
    }
    g.restore()
  }
}
