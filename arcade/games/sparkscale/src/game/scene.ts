// The living place: dragons fly in sooty, queue, soak, get scrubbed, rinsed,
// fluffed and shined by otters, and fly off sparkling; geysers fill and
// burst; dragon friends doze in their nests. The model (../model/state.ts)
// decides what is earned; the scene shows it honestly: the queue forms in
// front of the slowest station, each station's speed comes from its crew, and
// the pearls a leaving dragon shows are what the place earned since the last.

import { COMMONS, commonsAt, friendship, type Species, speciesById } from "../model/dragons.ts"
import { GEYSERS, STATIONS } from "../model/economy.ts"
import { short } from "../model/numbers.ts"
import type { Rates, State } from "../model/state.ts"
import { type Rect, drawBathhouse, drawCliff, drawGarden, drawSky } from "./backdrop.ts"
import { type DragonLook, drawDragon, type Mood, star } from "./dragon.ts"
import { drawOtter } from "./otter.ts"
import { Particles } from "./particles.ts"
import { glow, mix, pearl, withAlpha } from "./sprites.ts"
import { LANTERNS, PALETTES, type Palette, PIPS, RAINBOW, stationTier, TIER_TRIM } from "./theme.ts"

export type { Rect }

export type Hit =
  | { kind: "station"; index: number }
  | { kind: "geyser"; index: number }
  | { kind: "nest"; index: number }
  | { kind: "visitor" }
  | { kind: "crate" }
  | { kind: "pip" }
  | { kind: "ground" }

export type Target = { area: number; index: number } | null

export type SceneInput = {
  state: State
  rates: Rates
  look: string
  roof: string
  lantern: string
  pip: string
  /** Rooms in the nest cliff. */
  rooms: number
  /** Whether the crate may show (a problem could open it). */
  crate: boolean
  /** The best purchase now: a bouncing arrow over it. */
  arrow: Target
  /** A ring that says "tap here", for the first steps. */
  teach: Target
  selected: Target
  calm: boolean
}

type DState = "fly" | "walk" | "queue" | "serve" | "leave"

type VD = {
  id: number
  sp: Species
  x: number
  y: number
  tx: number
  ty: number
  state: DState
  goal: "queue" | "serve" | "exit"
  station: number
  timer: number
  dur: number
  soot: number
  mood: Mood
  f: number
  t: number
  shine: number
  vx: number
  vy: number
}

type Popup = { x: number; y: number; text: string; life: number; max: number; big: boolean; color: string }

/** Soot left after each station: the line washes a dragon clean. */
const SOOT_AFTER = [0.55, 0.25, 0.08, 0.03, 0]

const STATION_BASE = 1.5

export class Scene {
  readonly particles = new Particles()
  rect: Rect = { x: 0, y: 0, w: 1, h: 1 }
  /** The whole canvas, CSS px. */
  full = { w: 1, h: 1 }
  dpr = 1
  /** Which area is shown: 0 baths, 1 geysers, 2 nests; the camera eases there. */
  area = 0
  camera = 0
  time = 0

  private dragons: VD[] = []
  private nextId = 1
  private queues: number[][] = [[], [], [], [], []]
  private occupant: (number | null)[] = [null, null, null, null, null]
  private spawnIn = 0.5
  private popups: Popup[] = []
  private pending = 0
  private sinceExit = 0
  private bumped: number[] = [0, 0, 0, 0, 0]
  private geyserBump: number[] = [0, 0, 0]
  private bursting: number[] = [0, 0, 0]
  private pipCheer = 0
  private visitorPop = 0
  private drift: { x: number; y: number; v: number; s: number; p: number }[] = []
  private flock: { x: number; y: number; v: number; s: number; sp: Species }[] = []
  private caches = new Map<string, HTMLCanvasElement>()
  private ridgeY = 0
  private eaveY = 0
  private lastInput: SceneInput | null = null
  /** The governor's share of the busy bits (ambient drift, flocks). */
  effects = 1
  /** Called when a clean dragon flies off (a chime). */
  onLeave: () => void = () => {}

  // ─── Layout ──────────────────────────────────────────────────────────────

  setRect(rect: Rect, full: { w: number; h: number }, dpr: number): void {
    this.rect = rect
    this.full = full
    this.dpr = dpr
    this.caches.clear()
    // Dragons keep their place in the line; their spots move with the layout.
    for (const d of this.dragons) {
      if (d.state === "serve") {
        const p = this.stationPos(d.station)
        d.x = d.tx = p.x
        d.y = d.ty = p.y
      }
    }
    this.retarget(true)
  }

  private get wide(): boolean {
    return this.rect.w / this.rect.h >= 1.3
  }

  /** The size of a station: everything else in the baths is measured from it. */
  get stationSize(): number {
    const r = this.rect
    return this.wide ? Math.min(r.w * 0.16, r.h * 0.34) : Math.min(r.w * 0.27, r.h * 0.25)
  }

  get dragonSize(): number {
    return this.stationSize * 0.46
  }

  /** Where station i stands (its floor), in the baths' own coordinates. */
  stationPos(i: number): { x: number; y: number } {
    const r = this.rect
    if (this.wide) return { x: r.x + r.w * (0.19 + i * 0.165), y: r.y + r.h * 0.8 }
    if (i < 3) return { x: r.x + r.w * (0.22 + i * 0.29), y: r.y + r.h * 0.6 }
    return { x: r.x + r.w * (i === 3 ? 0.71 : 0.42), y: r.y + r.h * 0.9 }
  }

  /** Where the k-th dragon waits for station i. */
  private queueSpot(i: number, k: number): { x: number; y: number } {
    const p = this.stationPos(i)
    const s = this.dragonSize
    const leftward = this.wide || i < 3
    const dir = leftward ? -1 : 1
    const first = this.stationSize * 0.52
    return { x: p.x + dir * (first + k * s * 0.55), y: p.y + s * 0.06 * ((k % 2) * 2 - 1) - s * 0.03 }
  }

  private gate(): { x: number; y: number } {
    const r = this.rect
    return this.wide ? { x: r.x + r.w * 0.04, y: r.y + r.h * 0.8 } : { x: r.x + r.w * 0.05, y: r.y + r.h * 0.6 }
  }

  private exit(last: number): { x: number; y: number } {
    const p = this.stationPos(last)
    const s = this.stationSize
    if (this.wide || last < 3) return { x: p.x + s * 0.7, y: p.y }
    return { x: p.x - s * 0.75, y: p.y }
  }

  geyserPos(i: number): { x: number; y: number; s: number } {
    const r = this.rect
    const s = this.wide ? Math.min(r.w * 0.2, r.h * 0.34) : Math.min(r.w * 0.28, r.h * 0.26)
    return { x: r.x + r.w * (0.2 + i * 0.3), y: r.y + r.h * (this.wide ? 0.82 : 0.8) - (i === 1 ? r.h * 0.05 : 0), s }
  }

  /** Nest spots shown: six, or nine once there are more rooms. */
  nestSlots(rooms: number): number {
    return rooms > 6 ? 9 : 6
  }

  nestPos(i: number, slots = 6): { x: number; y: number; s: number } {
    const r = this.rect
    const rows = slots / 3
    const top = r.y + r.h * (rows === 3 ? 0.36 : 0.5)
    const step = (r.y + r.h * 0.92 - top) / rows
    const s = Math.min(this.wide ? r.w * 0.16 : r.w * 0.26, step * 1.05)
    const col = i % 3
    const row = Math.floor(i / 3)
    return { x: r.x + r.w * (0.2 + col * 0.3), y: top + step * (row + 0.35) + (col === 1 ? -s * 0.12 : 0), s }
  }

  private visitorPos(): { x: number; y: number } {
    const r = this.rect
    return this.wide ? { x: r.x + r.w * 0.07, y: r.y + r.h * 0.58 } : { x: r.x + r.w * 0.11, y: r.y + r.h * 0.4 }
  }

  private cratePos(): { x: number; y: number; s: number } {
    const r = this.rect
    const s = this.stationSize * 0.42
    return this.wide ? { x: r.x + r.w * 0.94, y: r.y + r.h * 0.6, s } : { x: r.x + r.w * 0.9, y: r.y + r.h * 0.41, s }
  }

  private pipPos(): { x: number; y: number } {
    return { x: this.rect.x + this.rect.w * 0.5, y: this.ridgeY }
  }

  /** The offset an area is drawn at now (it slides in from the side). */
  private areaOffset(area: number): number {
    return (area - this.camera) * this.full.w
  }

  // ─── What the app calls ──────────────────────────────────────────────────

  /** Empty the place: a new mountain, or a save loaded. */
  reset(): void {
    this.dragons = []
    this.queues = [[], [], [], [], []]
    this.occupant = [null, null, null, null, null]
    this.popups = []
    this.flock = []
    this.pending = 0
    this.spawnIn = 0.3
    this.caches.clear()
    this.particles.clear()
  }

  setArea(area: number, instant = false): void {
    this.area = area
    if (instant) this.camera = area
  }

  /** Pearls earned this step: shown when the next dragon leaves. */
  income(pearls: number): void {
    if (pearls > 0) this.pending += pearls
  }

  /** A tap washes the dragon in a station with no otters yet (the first steps). */
  manualTap(): void {
    for (let i = 0; i < 5; i++) {
      const id = this.occupant[i]
      const d = id === null ? undefined : this.dragons.find((x) => x.id === id)
      if (d && d.state === "serve" && (this.lastInput?.state.run.ot[i] ?? 0) <= 0) {
        d.timer += d.dur * 0.25 + 0.001
        const p = this.stationPos(i)
        this.particles.burst("bubble", p.x, p.y - this.stationSize * 0.25, 5, this.stationSize * 0.9, this.stationSize * 0.16)
        this.particles.burst("drop", p.x, p.y - this.stationSize * 0.2, 4, this.stationSize * 1.5, this.stationSize * 0.08, "#bff6ff")
        return
      }
    }
  }

  /** A splash where the child tapped. */
  splash(x: number, y: number): void {
    const s = this.stationSize
    this.particles.burst("drop", x, y, 7, s * 1.8, s * 0.09, "#bff6ff", 0.6)
    this.particles.add("ring", x, y, 0, 0, 0.45, s * 0.35, "#ffffff")
  }

  bought(kind: "level" | "otter" | "open" | "geyser", index: number): void {
    const s = this.stationSize
    if (kind === "geyser") {
      const p = this.geyserPos(index)
      this.geyserBump[index] = 1
      this.particles.burst("sparkle", p.x + this.areaOffset(1), p.y - p.s * 0.3, 10, p.s * 1.4, p.s * 0.22, "#fff3a0")
      return
    }
    const p = this.stationPos(index)
    this.bumped[index] = 1
    const color = kind === "otter" ? "#ffd9a8" : kind === "open" ? "#ffe36a" : "#bff6ff"
    this.particles.burst("sparkle", p.x, p.y - s * 0.4, kind === "open" ? 24 : 10, s * (kind === "open" ? 2.2 : 1.4), s * 0.2, color)
    if (kind === "open") this.particles.burst("confetti", p.x, p.y - s * 0.6, 26, s * 2.4, s * 0.1, RAINBOW[index % 6] as string, 1.4)
  }

  burst(index: number, pearls: number): void {
    const p = this.geyserPos(index)
    const ox = this.areaOffset(1)
    this.bursting[index] = 1.6
    if (this.onArea(1)) {
      this.particles.burst("drop", p.x + ox, p.y - p.s * 0.6, 26, p.s * 3, p.s * 0.1, "#bff6ff", 1.1)
      this.particles.burst("steam", p.x + ox, p.y - p.s * 0.8, 6, p.s * 0.8, p.s * 0.9, "#ffffff", 1.6)
      this.particles.add("ring", p.x + ox, p.y - p.s * 0.1, 0, 0, 0.7, p.s * 0.9, "#ffffff")
      this.pop(p.x + ox, p.y - p.s * 1.6, `+${short(pearls)}`, true, "#fff6c8")
    }
    // The rush: a flock flies to the baths.
    const look = this.lastInput?.state.mountain ?? 0
    const pool = commonsAt(look)
    for (let i = 0; i < Math.round(5 * this.effects); i++) {
      this.flock.push({ x: this.rect.x - Math.random() * this.rect.w * 0.4, y: this.rect.y + this.rect.h * (0.08 + Math.random() * 0.25), v: this.rect.w * (0.25 + Math.random() * 0.15), s: this.dragonSize * (0.35 + Math.random() * 0.2), sp: pool[i % pool.length] as Species })
    }
  }

  cheerPip(): void {
    this.pipCheer = 1.2
    const p = this.pipPos()
    this.particles.burst("heart", p.x, p.y - this.dragonSize * 0.8, 5, this.dragonSize * 1.5, this.dragonSize * 0.35, "#ff7aa0")
  }

  greeted(): void {
    const p = this.visitorPos()
    this.visitorPop = 1
    this.particles.burst("sparkle", p.x, p.y - this.dragonSize * 0.6, 22, this.dragonSize * 3, this.dragonSize * 0.4, "#fff3a0", 1.2)
    this.particles.burst("heart", p.x, p.y - this.dragonSize * 0.8, 8, this.dragonSize * 2.5, this.dragonSize * 0.4, "#ff7aa0", 1.2)
  }

  /** Pearls showering out of an opened crate. */
  crateOpened(pearls: number): void {
    const p = this.cratePos()
    this.particles.burst("pearl", p.x, p.y - p.s, 24, p.s * 6, p.s * 0.5, "#ffffff", 1.4)
    this.particles.burst("confetti", p.x, p.y - p.s, 20, p.s * 5, p.s * 0.25, "#ffd23a", 1.4)
    this.pop(p.x, p.y - p.s * 2.4, `+${short(pearls)}`, true, "#fff6c8")
  }

  pop(x: number, y: number, text: string, big = false, color = "#ffffff"): void {
    if (this.popups.length > 14) this.popups.shift()
    this.popups.push({ x, y, text, life: big ? 1.8 : 1.2, max: big ? 1.8 : 1.2, big, color })
  }

  /** Fill the line at once: the stress load, and a returning child's busy place. */
  fill(state: State): void {
    const open = state.run.lv.filter((lv) => lv > 0).length
    for (let i = 0; i < open; i++) {
      const sp = this.pickSpecies(state)
      const p = this.stationPos(i)
      const d = this.makeDragon(sp, p.x, p.y)
      d.state = "serve"
      d.station = i
      d.dur = 1.5
      d.timer = Math.random() * 1.2
      d.soot = i === 0 ? 1 : (SOOT_AFTER[i - 1] as number)
      this.occupant[i] = d.id
      for (let k = 0; k < (i === 0 ? 3 : 1); k++) {
        const q = this.queueSpot(i, k)
        const w = this.makeDragon(this.pickSpecies(state), q.x, q.y)
        w.state = "queue"
        w.goal = "queue"
        w.station = i
        w.soot = i === 0 ? 1 : (SOOT_AFTER[i - 1] as number)
        ;(this.queues[i] as number[]).push(w.id)
      }
    }
  }

  // ─── Moving on ───────────────────────────────────────────────────────────

  private pickSpecies(state: State): Species {
    const pool = commonsAt(state.mountain)
    let total = 0
    for (const s of pool) total += s.weight
    let r = Math.random() * total
    for (const s of pool) {
      r -= s.weight
      if (r <= 0) return s
    }
    return (pool[0] ?? COMMONS[0]) as Species
  }

  private makeDragon(sp: Species, x: number, y: number): VD {
    const d: VD = { id: this.nextId++, sp, x, y, tx: x, ty: y, state: "walk", goal: "queue", station: 0, timer: 0, dur: 1, soot: 1, mood: "wait", f: 1, t: Math.random() * 10, shine: 0, vx: 0, vy: 0 }
    this.dragons.push(d)
    return d
  }

  private openCount(state: State): number {
    let n = 0
    while (n < 5 && (state.run.lv[n] as number) > 0) n++
    return n
  }

  /** Point every waiting dragon at its spot in its line. */
  private retarget(snap = false): void {
    for (let i = 0; i < 5; i++) {
      const q = this.queues[i] as number[]
      for (let k = 0; k < q.length; k++) {
        const d = this.dragons.find((x) => x.id === q[k])
        if (!d) continue
        const spot = this.queueSpot(i, k)
        d.tx = spot.x
        d.ty = spot.y
        if (snap || d.state === "queue") {
          if (snap) {
            d.x = spot.x
            d.y = spot.y
          } else d.state = "walk"
          d.goal = "queue"
        }
      }
    }
  }

  update(dt: number, input: SceneInput): void {
    this.lastInput = input
    this.time += dt
    const ease = input.calm ? 1 : Math.min(1, dt * 7)
    this.camera += (this.area - this.camera) * ease
    if (Math.abs(this.area - this.camera) < 0.002) this.camera = this.area
    const state = input.state
    const rt = input.rates
    const r = state.run
    const s = this.dragonSize
    const speed = (1 + r.hurry * 0.8) * (r.rush > 0 ? 1.3 : 1)
    const open = this.openCount(state)
    const maxD = 18

    // Service time at each station, from its crew against the line's speed.
    const durs: number[] = []
    for (let i = 0; i < 5; i++) {
      const cap = rt.caps[i] ?? 0
      durs.push(cap <= 0 ? 1 : Math.max(0.6, Math.min(3, STATION_BASE * (rt.flow / cap) ** 0.7)) / speed)
    }
    let slowestDur = 0.6
    for (let i = 0; i < open; i++) slowestDur = Math.max(slowestDur, durs[i] as number)

    // Arrivals: a little faster than the slowest station, so its line shows.
    this.spawnIn -= dt * (r.rush > 0 ? 1.4 : 1)
    const firstQueue = (this.queues[0] as number[]).length
    if (this.spawnIn <= 0 && open > 0 && firstQueue < 3 && this.dragons.length < maxD) {
      this.spawnIn = rt.flow > 0 ? slowestDur * 0.9 : 2.2
      const sp = this.pickSpecies(state)
      const gate = this.gate()
      const d = this.makeDragon(sp, gate.x - this.rect.w * 0.25, this.rect.y - s * 1.5)
      d.state = "fly"
      d.goal = "queue"
      d.station = 0
      d.tx = gate.x
      d.ty = gate.y
    }

    // Each station takes the next in its line when free.
    for (let i = 0; i < open; i++) {
      const q = this.queues[i] as number[]
      if (this.occupant[i] !== null || q.length === 0) continue
      const head = this.dragons.find((x) => x.id === q[0])
      if (head?.state !== "queue") continue
      q.shift()
      this.occupant[i] = head.id
      const p = this.stationPos(i)
      head.tx = p.x
      head.ty = p.y
      head.state = "walk"
      head.goal = "serve"
      head.station = i
      this.retarget()
    }

    for (let k = this.dragons.length - 1; k >= 0; k--) {
      const d = this.dragons[k] as VD
      d.t += dt
      d.shine = Math.max(0, d.shine - dt * 0.6)
      switch (d.state) {
        case "fly": {
          const dx = d.tx - d.x
          const dy = d.ty - d.y
          const dist = Math.hypot(dx, dy)
          const v = s * 4.5
          d.f = dx >= 0 ? 1 : -1
          if (dist < v * dt + 1) {
            d.x = d.tx
            d.y = d.ty
            this.joinQueue(d, 0)
            this.particles.add("ring", d.x, d.y, 0, 0, 0.4, s * 0.5, "#ffffff")
          } else {
            d.x += (dx / dist) * v * dt
            d.y += (dy / dist) * v * dt
          }
          break
        }
        case "walk": {
          const dx = d.tx - d.x
          const dy = d.ty - d.y
          const dist = Math.hypot(dx, dy)
          const v = s * 2.6 * speed
          if (Math.abs(dx) > 1) d.f = dx >= 0 ? 1 : -1
          if (dist < v * dt + 0.5) {
            d.x = d.tx
            d.y = d.ty
            if (d.goal === "queue") {
              d.state = "queue"
              d.mood = "wait"
            } else if (d.goal === "serve") {
              d.state = "serve"
              d.timer = 0
              d.dur = durs[d.station] as number
              d.mood = "calm"
              d.f = this.wide || d.station < 3 ? 1 : -1
            } else {
              d.state = "leave"
              d.mood = "happy"
              d.vx = (this.wide || d.station < 3 ? 1 : -1) * s * 2.2
              d.vy = -s * 4.2
              d.f = d.vx >= 0 ? 1 : -1
              this.leaving(d)
            }
          } else {
            d.x += (dx / dist) * v * dt
            d.y += (dy / dist) * v * dt
          }
          break
        }
        case "serve": {
          const i = d.station
          const manual = (r.ot[i] ?? 0) <= 0
          d.dur = durs[i] as number
          if (!manual) d.timer += dt
          const k2 = Math.min(1, d.timer / d.dur)
          const from = i === 0 ? 1 : (SOOT_AFTER[i - 1] as number)
          d.soot = from + ((SOOT_AFTER[i] as number) - from) * k2
          this.stationFx(i, dt, manual)
          if (d.timer >= d.dur) {
            this.occupant[i] = null
            if (i === 4) d.shine = 1.4
            if (i + 1 < open) this.joinQueue(d, i + 1)
            else {
              const ex = this.exit(i)
              d.tx = ex.x
              d.ty = ex.y
              d.state = "walk"
              d.goal = "exit"
              d.mood = "happy"
            }
          }
          break
        }
        case "leave": {
          d.vy -= s * 2 * dt
          d.x += d.vx * dt
          d.y += d.vy * dt
          if (d.y < this.rect.y - s * 3 || d.x < -s * 3 || d.x > this.full.w + s * 3) this.dragons.splice(k, 1)
          break
        }
        case "queue":
          break
      }
    }

    // Bumps and bursts settle.
    for (let i = 0; i < 5; i++) this.bumped[i] = Math.max(0, (this.bumped[i] as number) - dt * 3)
    for (let i = 0; i < 3; i++) {
      this.geyserBump[i] = Math.max(0, (this.geyserBump[i] as number) - dt * 3)
      this.bursting[i] = Math.max(0, (this.bursting[i] as number) - dt)
    }
    this.pipCheer = Math.max(0, this.pipCheer - dt)
    this.visitorPop = Math.max(0, this.visitorPop - dt * 2)
    this.sinceExit += dt
    // With nobody leaving for a while (a long line), show the pearls anyway.
    if (this.sinceExit > 4 && this.pending > 0 && rt.flow > 0 && this.onArea(0)) {
      const p = this.stationPos(Math.max(0, open - 1))
      this.pop(p.x, p.y - this.stationSize * 1.1, `+${short(this.pending)}`)
      this.pending = 0
      this.sinceExit = 0
    }
    for (const p of this.popups) {
      p.life -= dt
      p.y -= dt * this.stationSize * (p.big ? 0.5 : 0.7)
    }
    this.popups = this.popups.filter((p) => p.life > 0)
    for (const f of this.flock) f.x += f.v * dt
    this.flock = this.flock.filter((f) => f.x < this.full.w + f.s * 4)
    this.updateDrift(dt, PALETTES[input.look] ?? (PALETTES["ember"] as Palette))
    this.particles.update(dt)
  }

  private joinQueue(d: VD, i: number): void {
    const q = this.queues[i] as number[]
    q.push(d.id)
    d.station = i
    const spot = this.queueSpot(i, q.length - 1)
    d.tx = spot.x
    d.ty = spot.y
    d.state = "walk"
    d.goal = "queue"
    d.mood = "wait"
  }

  private leaving(d: VD): void {
    const s = this.dragonSize
    if (!this.onArea(0)) return
    this.onLeave()
    this.particles.burst("heart", d.x, d.y - s, 3, s * 1.6, s * 0.3, "#ff7aa0", 1)
    this.particles.burst("sparkle", d.x, d.y - s * 0.6, 4, s * 1.6, s * 0.3, "#fff3a0", 0.8)
    if (this.pending > 0) {
      this.pop(d.x, d.y - s * 1.4, `+${short(this.pending)}`)
      this.particles.add("pearl", d.x, d.y - s, 0, -s * 3, 0.6, s * 0.35)
    }
    this.pending = 0
    this.sinceExit = 0
  }

  private onArea(area: number): boolean {
    return Math.abs(this.camera - area) < 0.5
  }

  private stationFx(i: number, dt: number, manual: boolean): void {
    if (!this.onArea(0)) return
    const p = this.stationPos(i)
    const S = this.stationSize
    const rate = (manual ? 0.3 : 1) * this.effects
    if (Math.random() > dt * 8 * rate) return
    switch (i) {
      case 0:
        this.particles.add("soot", p.x + (Math.random() - 0.5) * S * 0.3, p.y - S * 0.45, (Math.random() - 0.5) * 10, -S * 0.5, 1.2, S * 0.3)
        break
      case 1:
        this.particles.add("bubble", p.x + (Math.random() - 0.5) * S * 0.6, p.y - S * (0.2 + Math.random() * 0.4), (Math.random() - 0.5) * 20, -S * 0.4, 1.2, S * (0.08 + Math.random() * 0.1))
        break
      case 2:
        this.particles.add("drop", p.x + (Math.random() - 0.3) * S * 0.4, p.y - S * 0.3, (Math.random() - 0.5) * S, -S * 0.3, 0.5, S * 0.07, "#bff6ff")
        break
      case 3:
        this.particles.add("steam", p.x - S * 0.2, p.y - S * 0.35, S * 1.2, -S * 0.1, 0.5, S * 0.18)
        break
      case 4:
        this.particles.add("sparkle", p.x + (Math.random() - 0.5) * S * 0.5, p.y - S * (0.2 + Math.random() * 0.5), 0, -S * 0.2, 0.7, S * 0.16, "#fff3a0")
        break
    }
  }

  private updateDrift(dt: number, pal: Palette): void {
    const want = Math.round(22 * this.effects)
    while (this.drift.length < want) this.drift.push({ x: Math.random() * this.full.w, y: Math.random() * this.full.h, v: 0.5 + Math.random(), s: 0.6 + Math.random(), p: Math.random() * 6 })
    if (this.drift.length > want) this.drift.length = want
    const h = this.full.h
    for (const d of this.drift) {
      d.p += dt
      if (pal.drift === "embers") {
        d.y -= d.v * h * 0.03 * dt
        d.x += Math.sin(d.p) * 8 * dt
      } else if (pal.drift === "snow" || pal.drift === "petals") {
        d.y += d.v * h * 0.04 * dt
        d.x += Math.sin(d.p * 1.3) * 14 * dt
      } else {
        d.x += Math.sin(d.p * 0.7) * 10 * dt
        d.y += Math.cos(d.p * 0.5) * 6 * dt
      }
      if (d.y < -10) d.y = h + 10
      if (d.y > h + 10) d.y = -10
      if (d.x < -10) d.x = this.full.w + 10
      if (d.x > this.full.w + 10) d.x = -10
    }
  }

  // ─── Drawing ─────────────────────────────────────────────────────────────

  private cached(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
    let c = this.caches.get(key)
    if (!c) {
      c = make()
      this.caches.set(key, c)
    }
    return c
  }

  draw(g: CanvasRenderingContext2D, input: SceneInput): void {
    const dpr = this.dpr
    const pal = PALETTES[input.look] ?? (PALETTES["ember"] as Palette)
    const W = this.full.w
    const H = this.full.h
    g.setTransform(1, 0, 0, 1, 0, 0)
    const flags = input.state.mountain
    g.drawImage(this.cached(`sky:${input.look}:${flags}`, () => drawSky(pal, W * dpr, H * dpr, flags)), 0, 0)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.drawDrift(g, pal)
    for (let a = 0; a < 3; a++) {
      const off = this.areaOffset(a)
      if (Math.abs(off) >= W) continue
      g.save()
      g.translate(off, 0)
      if (a === 0) this.drawBaths(g, input, pal)
      else if (a === 1) this.drawGeysers(g, input, pal)
      else this.drawNests(g, input, pal)
      g.restore()
    }
    // Flock of a rush, over everything.
    for (const f of this.flock) drawDragon(g, f.x, f.y, f.s, f.sp, { f: 1, t: this.time + f.x * 0.01, mood: "happy", soot: 0.8, flap: 1, shine: 0, squash: 1 })
    this.particles.draw(g)
    this.drawPopups(g)
  }

  private drawDrift(g: CanvasRenderingContext2D, pal: Palette): void {
    for (const d of this.drift) {
      const a = 0.35 + Math.sin(d.p * 2) * 0.25
      switch (pal.drift) {
        case "embers":
          g.fillStyle = withAlpha("#ffb35c", a)
          g.fillRect(d.x, d.y, 2 * d.s, 2 * d.s)
          break
        case "snow":
          g.fillStyle = withAlpha("#ffffff", 0.7)
          g.beginPath()
          g.arc(d.x, d.y, 1.6 * d.s, 0, Math.PI * 2)
          g.fill()
          break
        case "fireflies":
          g.globalAlpha = Math.max(0, a)
          g.drawImage(glow("#e8ff8a"), d.x - 6 * d.s, d.y - 6 * d.s, 12 * d.s, 12 * d.s)
          g.globalAlpha = 1
          break
        case "petals":
          g.fillStyle = withAlpha("#ffc0d8", 0.8)
          g.beginPath()
          g.ellipse(d.x, d.y, 3 * d.s, 1.6 * d.s, d.p, 0, Math.PI * 2)
          g.fill()
          break
        case "stars":
          g.globalAlpha = Math.max(0, a)
          star(g, d.x, d.y, 2.5 * d.s, "#fff6c8")
          g.globalAlpha = 1
          break
      }
    }
  }

  private drawBaths(g: CanvasRenderingContext2D, input: SceneInput, pal: Palette): void {
    const r = this.rect
    const state = input.state
    const S = this.stationSize
    const top = r.y + r.h * 0.04
    const bottom = this.wide ? r.y + r.h * 0.6 : r.y + r.h * 0.34
    const deckTop = this.wide ? r.y + r.h * 0.6 : r.y + r.h * 0.34
    const key = `bath:${input.look}:${input.roof}:${r.w}x${r.h}`
    const house = this.cached(key, () => {
      const out = drawBathhouse(pal, input.roof, this.full.w * this.dpr, this.full.h * this.dpr, top * this.dpr, bottom * this.dpr, deckTop * this.dpr)
      this.ridgeY = out.ridgeY / this.dpr
      this.eaveY = out.eaveY / this.dpr
      return out.canvas
    })
    g.drawImage(house, 0, 0, this.full.w, this.full.h)
    this.drawLanterns(g, input, r.x + r.w * 0.12, r.x + r.w * 0.88, this.eaveY + S * 0.05)
    this.drawPip(g, input)

    const open = this.openCount(state)
    // Paths between stations.
    g.strokeStyle = withAlpha(pal.deckDark, 0.5)
    g.lineWidth = S * 0.18
    g.lineCap = "round"
    g.beginPath()
    const gate = this.gate()
    g.moveTo(gate.x, gate.y + S * 0.05)
    for (let i = 0; i < 5; i++) {
      const p = this.stationPos(i)
      if (!this.wide && i === 3) {
        const p2 = this.stationPos(2)
        g.lineTo(p2.x + S * 0.45, p2.y + S * 0.05)
        g.lineTo(p.x + S * 0.6, p.y + S * 0.05)
      }
      g.lineTo(p.x, p.y + S * 0.05)
    }
    g.stroke()

    // Stations back to front: the row further up first.
    const order = this.wide ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4]
    for (const i of order) this.drawStation(g, i, input, pal, i < open)

    // Dragons not at a station, nearest last.
    const free = this.dragons.filter((d) => d.state !== "serve").sort((a, b) => a.y - b.y)
    const ds = this.dragonSize
    for (const d of free) {
      const flying = d.state === "fly" || d.state === "leave"
      drawDragon(g, d.x, d.y, ds, d.sp, { f: d.f, t: d.t, mood: d.mood, soot: d.soot, flap: flying ? 1 : 0, shine: d.shine, squash: d.state === "walk" ? 1 + Math.sin(d.t * 14) * 0.03 : 1 })
    }

    // A special visitor at the gate.
    if (state.visitor) {
      const sp = speciesById(state.visitor.species)
      if (sp) {
        const p = this.visitorPos()
        const bob = Math.sin(this.time * 2.2) * ds * 0.06
        g.globalAlpha = 0.75 + Math.sin(this.time * 3) * 0.2
        g.drawImage(glow("#fff3a0"), p.x - ds * 1.2, p.y - ds * 1.8 + bob, ds * 2.4, ds * 2.4)
        g.globalAlpha = 1
        drawDragon(g, p.x, p.y + bob, ds * 1.15, sp, { f: 1, t: this.time, mood: "wow", soot: 0, flap: 0.6, shine: 0.6, squash: 1 })
        this.drawBubble(g, p.x + ds * 0.55, p.y - ds * 1.55 + bob, ds * 0.32)
        if (Math.random() < 0.08 * this.effects && this.onArea(0)) this.particles.add("sparkle", p.x + (Math.random() - 0.5) * ds, p.y - ds * Math.random() * 1.2, 0, -ds * 0.4, 0.7, ds * 0.25, "#fff3a0")
      }
    }
    // A crate on the dock.
    if (input.crate && state.crate) this.drawCrate(g)

    this.drawMarks(g, input, 0, (i) => {
      const p = this.stationPos(i)
      return { x: p.x, y: p.y - S * 1.05, s: S }
    })
  }

  private drawLanterns(g: CanvasRenderingContext2D, input: SceneInput, x0: number, x1: number, y: number): void {
    const look = LANTERNS[input.lantern] ?? (LANTERNS["paper"] as (typeof LANTERNS)[string])
    const S = this.stationSize
    const n = Math.max(4, Math.round((x1 - x0) / (S * 0.6)))
    g.strokeStyle = "rgba(40,24,20,0.6)"
    g.lineWidth = Math.max(1, S * 0.015)
    g.beginPath()
    g.moveTo(x0, y)
    g.quadraticCurveTo((x0 + x1) / 2, y + S * 0.18, x1, y)
    g.stroke()
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const x = x0 + (x1 - x0) * t
      const yy = y + S * 0.18 * 2 * t * (1 - t) + S * 0.08
      const sway = Math.sin(this.time * 1.5 + i) * 0.08
      const r = S * 0.09
      const color = look.kind === "rainbow" ? (RAINBOW[i % 6] as string) : look.body
      g.save()
      g.translate(x, yy)
      g.rotate(sway)
      g.globalAlpha = 0.55 + Math.sin(this.time * 2 + i * 1.7) * 0.15
      g.drawImage(glow(look.glow), -r * 3, -r * 3, r * 6, r * 6)
      g.globalAlpha = 1
      if (look.kind === "star") star(g, 0, r * 0.3, r * 1.2, color)
      else if (look.kind === "crystal") {
        g.fillStyle = color
        g.beginPath()
        g.moveTo(0, -r)
        g.lineTo(r * 0.8, r * 0.3)
        g.lineTo(0, r * 1.4)
        g.lineTo(-r * 0.8, r * 0.3)
        g.closePath()
        g.fill()
      } else if (look.kind === "jar") {
        g.fillStyle = withAlpha(color, 0.7)
        g.fillRect(-r * 0.7, -r * 0.6, r * 1.4, r * 1.8)
        g.fillStyle = "#e8ff8a"
        g.beginPath()
        g.arc(Math.sin(this.time * 3 + i) * r * 0.3, r * 0.2, r * 0.25, 0, Math.PI * 2)
        g.fill()
      } else {
        g.fillStyle = color
        g.beginPath()
        g.ellipse(0, r * 0.3, r * 0.8, r, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = "rgba(60,20,10,0.6)"
        g.fillRect(-r * 0.5, -r * 0.75, r, r * 0.2)
        g.fillRect(-r * 0.5, r * 1.2, r, r * 0.2)
      }
      g.restore()
    }
  }

  private drawPip(g: CanvasRenderingContext2D, input: SceneInput): void {
    const look = PIPS[input.pip] ?? (PIPS["teal"] as (typeof PIPS)[string])
    const p = this.pipPos()
    const s = this.dragonSize * 0.75
    const hop = this.pipCheer > 0 ? Math.abs(Math.sin(this.time * 9)) * s * 0.3 : 0
    const wave = Math.sin(this.time * 0.6) > 0.9
    drawDragon(g, p.x, p.y + s * 0.05 - hop, s, { body: look.body, belly: look.belly, wing: look.wing, horn: "#fff6e0", feature: input.pip === "galaxy" ? "stars" : input.pip === "gold" ? "gem" : "fin" }, { f: Math.sin(this.time * 0.25) > 0 ? 1 : -1, t: this.time, mood: this.pipCheer > 0 || wave ? "happy" : "calm", soot: 0, flap: this.pipCheer > 0 ? 1 : 0, shine: 0, squash: 1 })
  }

  private drawStation(g: CanvasRenderingContext2D, i: number, input: SceneInput, pal: Palette, open: boolean): void {
    const p = this.stationPos(i)
    const S = this.stationSize
    const state = input.state
    const lv = state.run.lv[i] as number
    if (!open) {
      // Not open yet: a dashed spot with a little building sign.
      const next = i === this.openCount(state)
      g.strokeStyle = withAlpha("#ffffff", next ? 0.55 : 0.25)
      g.setLineDash([S * 0.06, S * 0.05])
      g.lineWidth = Math.max(1, S * 0.025)
      g.beginPath()
      g.ellipse(p.x, p.y - S * 0.05, S * 0.42, S * 0.15, 0, 0, Math.PI * 2)
      g.stroke()
      g.setLineDash([])
      if (next) {
        g.fillStyle = withAlpha("#ffffff", 0.25 + 0.1 * Math.sin(this.time * 3))
        g.beginPath()
        g.ellipse(p.x, p.y - S * 0.05, S * 0.42, S * 0.15, 0, 0, Math.PI * 2)
        g.fill()
        // A signpost with a plus.
        g.fillStyle = pal.deckDark
        g.fillRect(p.x - S * 0.02, p.y - S * 0.45, S * 0.04, S * 0.4)
        g.fillStyle = "#fff4e0"
        g.beginPath()
        g.roundRect(p.x - S * 0.14, p.y - S * 0.62, S * 0.28, S * 0.2, S * 0.04)
        g.fill()
        g.fillStyle = "#e8604a"
        g.fillRect(p.x - S * 0.07, p.y - S * 0.53, S * 0.14, S * 0.03)
        g.fillRect(p.x - S * 0.015, p.y - S * 0.59, S * 0.03, S * 0.14)
      }
      return
    }
    const bump = 1 + (this.bumped[i] as number) * 0.08
    const tier = stationTier(lv)
    const trim = TIER_TRIM[tier] as string
    g.save()
    g.translate(p.x, p.y)
    g.scale(bump, bump)
    // A round deck under every station, trimmed by its tier.
    g.fillStyle = mix(pal.deckDark, "#000000", 0.15)
    g.beginPath()
    g.ellipse(0, S * 0.02, S * 0.5, S * 0.17, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = trim
    g.beginPath()
    g.ellipse(0, 0, S * 0.48, S * 0.15, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = mix(pal.deck, "#ffffff", 0.12)
    g.beginPath()
    g.ellipse(0, -S * 0.01, S * 0.43, S * 0.12, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()

    const id = this.occupant[i]
    const d = id === null ? undefined : this.dragons.find((x) => x.id === id && x.state === "serve")
    const ds = this.dragonSize
    const working = d !== undefined && (state.run.ot[i] ?? 0) > 0
    const t = this.time
    // The otters behind.
    const crew = state.run.ot[i] as number
    const shown = crew <= 0 ? 0 : crew < 3 ? 1 : crew < 10 ? 2 : crew < 25 ? 3 : 4
    const spots: [number, number][] = [
      [-0.38, -0.06],
      [0.4, -0.08],
      [-0.3, 0.1],
      [0.34, 0.11],
    ]
    const os = S * 0.34
    const towel = trim
    const drawCrew = (front: boolean) => {
      for (let k = 0; k < shown; k++) {
        const [ox, oy] = spots[k] as [number, number]
        if (oy > 0 !== front) continue
        drawOtter(g, p.x + ox * S, p.y + oy * S, os, { f: ox < 0 ? 1 : -1, t: t + k * 0.7 + i, working, towel, cheer: this.bumped[i] as number })
      }
    }
    drawCrew(false)

    switch (i) {
      case 0: {
        // Soak Pool: a stone ring of steaming water. The dragon sits in it.
        g.fillStyle = pal.stoneDark
        g.beginPath()
        g.ellipse(p.x, p.y - S * 0.08, S * 0.4, S * 0.17, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = pal.waterDeep
        g.beginPath()
        g.ellipse(p.x, p.y - S * 0.1, S * 0.33, S * 0.12, 0, 0, Math.PI * 2)
        g.fill()
        if (d) this.drawServed(g, d, p.x, p.y - S * 0.0, ds, input)
        g.fillStyle = withAlpha(pal.water, 0.78)
        g.beginPath()
        g.ellipse(p.x, p.y - S * 0.06, S * 0.34, S * 0.1, 0, 0, Math.PI)
        g.fill()
        g.fillStyle = withAlpha("#ffffff", 0.35)
        g.beginPath()
        g.ellipse(p.x - S * 0.12, p.y - S * 0.07, S * 0.08, S * 0.015, 0, 0, Math.PI * 2)
        g.fill()
        g.strokeStyle = pal.stone
        g.lineWidth = S * 0.06
        g.beginPath()
        g.ellipse(p.x, p.y - S * 0.08, S * 0.37, S * 0.14, 0, 0.05 * Math.PI, 0.95 * Math.PI)
        g.stroke()
        if (Math.random() < 0.06 * this.effects && this.onArea(0)) this.particles.add("steam", p.x + (Math.random() - 0.5) * S * 0.5, p.y - S * 0.15, (Math.random() - 0.5) * 8, -S * 0.35, 1.8, S * 0.3)
        break
      }
      case 1: {
        // Scrub Brushes: a frame with two spinning round brushes.
        g.fillStyle = pal.deckDark
        g.fillRect(p.x - S * 0.36, p.y - S * 0.62, S * 0.05, S * 0.6)
        g.fillRect(p.x + S * 0.31, p.y - S * 0.62, S * 0.05, S * 0.6)
        g.fillRect(p.x - S * 0.38, p.y - S * 0.66, S * 0.76, S * 0.06)
        if (d) this.drawServed(g, d, p.x, p.y, ds, input)
        const spin = working || (d && (state.run.ot[i] ?? 0) <= 0) ? t * 8 : 0
        for (const side of [-1, 1]) {
          const bx = p.x + side * S * 0.27
          const by = p.y - S * 0.3
          g.fillStyle = side < 0 ? "#ff8a6a" : "#6ac8ff"
          g.beginPath()
          g.arc(bx, by, S * 0.12, 0, Math.PI * 2)
          g.fill()
          g.strokeStyle = "rgba(255,255,255,0.8)"
          g.lineWidth = S * 0.02
          for (let k = 0; k < 4; k++) {
            const a = spin * side + (k * Math.PI) / 4
            g.beginPath()
            g.moveTo(bx + Math.cos(a) * S * 0.11, by + Math.sin(a) * S * 0.11)
            g.lineTo(bx - Math.cos(a) * S * 0.11, by - Math.sin(a) * S * 0.11)
            g.stroke()
          }
        }
        break
      }
      case 2: {
        // Rinse Falls: a bamboo spout pouring over the dragon.
        g.fillStyle = "#7fb04a"
        g.fillRect(p.x + S * 0.28, p.y - S * 0.85, S * 0.07, S * 0.82)
        g.save()
        g.translate(p.x + S * 0.3, p.y - S * 0.8)
        g.rotate(0.12)
        g.fillRect(-S * 0.36, -S * 0.03, S * 0.38, S * 0.06)
        g.restore()
        g.fillStyle = "#5a8a34"
        g.fillRect(p.x + S * 0.28, p.y - S * 0.6, S * 0.07, S * 0.015)
        if (d) this.drawServed(g, d, p.x, p.y, ds, input)
        if (d || crew > 0) {
          const k = working ? 1 : 0.4
          g.fillStyle = withAlpha("#cff8ff", 0.55 * k)
          const wob = Math.sin(t * 20) * S * 0.01
          g.fillRect(p.x - S * 0.06 + wob, p.y - S * 0.84, S * 0.07, S * 0.82)
          g.fillStyle = withAlpha("#ffffff", 0.5 * k)
          g.fillRect(p.x - S * 0.04 - wob, p.y - S * 0.84, S * 0.02, S * 0.82)
        }
        break
      }
      case 3: {
        // Fluff Fans: a big round fan, blowing.
        const fx = p.x - S * 0.34
        const fy = p.y - S * 0.42
        g.fillStyle = pal.deckDark
        g.fillRect(fx - S * 0.025, fy, S * 0.05, S * 0.42)
        g.strokeStyle = mix(pal.deck, "#ffffff", 0.3)
        g.lineWidth = S * 0.03
        g.beginPath()
        g.arc(fx, fy, S * 0.17, 0, Math.PI * 2)
        g.stroke()
        const a0 = working ? t * 14 : t * 0.5
        for (let k = 0; k < 4; k++) {
          g.fillStyle = k % 2 ? "#fff4e0" : "#7fd3f5"
          g.beginPath()
          g.ellipse(fx + Math.cos(a0 + (k * Math.PI) / 2) * S * 0.08, fy + Math.sin(a0 + (k * Math.PI) / 2) * S * 0.08, S * 0.08, S * 0.035, a0 + (k * Math.PI) / 2, 0, Math.PI * 2)
          g.fill()
        }
        if (d) this.drawServed(g, d, p.x + S * 0.05, p.y, ds, input)
        if (working) {
          g.strokeStyle = withAlpha("#ffffff", 0.5)
          g.lineWidth = S * 0.015
          for (let k = 0; k < 3; k++) {
            const y = fy - S * 0.08 + k * S * 0.08
            const o = ((t * 2 + k * 0.3) % 1) * S * 0.25
            g.beginPath()
            g.moveTo(fx + S * 0.2 + o, y)
            g.lineTo(fx + S * 0.32 + o, y)
            g.stroke()
          }
        }
        break
      }
      case 4: {
        // Shine Bench: a velvet cushion and a lamp.
        g.fillStyle = "#c8405a"
        g.beginPath()
        g.ellipse(p.x, p.y - S * 0.05, S * 0.26, S * 0.08, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = "#e8607a"
        g.beginPath()
        g.ellipse(p.x, p.y - S * 0.08, S * 0.22, S * 0.06, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = pal.deckDark
        g.fillRect(p.x + S * 0.34, p.y - S * 0.8, S * 0.035, S * 0.78)
        g.globalAlpha = 0.6 + Math.sin(t * 3) * 0.2
        g.drawImage(glow("#fff3a0"), p.x + S * 0.12, p.y - S * 1.05, S * 0.5, S * 0.5)
        g.globalAlpha = 1
        g.fillStyle = "#ffe08a"
        g.beginPath()
        g.arc(p.x + S * 0.36, p.y - S * 0.82, S * 0.06, 0, Math.PI * 2)
        g.fill()
        if (d) this.drawServed(g, d, p.x, p.y - S * 0.06, ds, input)
        break
      }
    }
    drawCrew(true)

    // The station's sign: its level, in the tier's colours.
    const sx = p.x - S * 0.42
    const sy = p.y - S * 0.62
    g.fillStyle = pal.deckDark
    g.fillRect(sx - S * 0.01, sy, S * 0.02, S * 0.25)
    g.fillStyle = "#fff4e0"
    g.strokeStyle = trim
    g.lineWidth = Math.max(1, S * 0.025)
    g.beginPath()
    g.roundRect(sx - S * 0.12, sy - S * 0.1, S * 0.24, S * 0.14, S * 0.04)
    g.fill()
    g.stroke()
    g.fillStyle = "#4a2a1a"
    g.font = `800 ${Math.round(S * 0.1)}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText(String(lv), sx, sy - S * 0.03)
    if (input.selected && input.selected.area === 0 && input.selected.index === i) {
      g.strokeStyle = withAlpha("#ffffff", 0.7 + Math.sin(t * 5) * 0.2)
      g.lineWidth = Math.max(2, S * 0.025)
      g.beginPath()
      g.ellipse(p.x, p.y, S * 0.54, S * 0.19, 0, 0, Math.PI * 2)
      g.stroke()
    }
  }

  private drawServed(g: CanvasRenderingContext2D, d: VD, x: number, y: number, s: number, input: SceneInput): void {
    drawDragon(g, x, y, s, d.sp, { f: d.f, t: d.t, mood: d.station === 4 || d.station === 0 ? "happy" : "calm", soot: d.soot, flap: d.station === 3 && (input.state.run.ot[3] ?? 0) > 0 ? 0.6 : 0, shine: d.shine, squash: 1 + Math.sin(d.t * 6) * 0.02 })
  }

  private drawBubble(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    g.fillStyle = "#fff4e0"
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.moveTo(x - r * 0.5, y + r * 0.7)
    g.lineTo(x - r * 0.9, y + r * 1.3)
    g.lineTo(x - r * 0.1, y + r * 0.85)
    g.fill()
    g.fillStyle = "#e8604a"
    g.fillRect(x - r * 0.12, y - r * 0.6, r * 0.24, r * 0.75)
    g.beginPath()
    g.arc(x, y + r * 0.45, r * 0.14, 0, Math.PI * 2)
    g.fill()
  }

  private drawCrate(g: CanvasRenderingContext2D): void {
    const c = this.cratePos()
    const t = this.time
    const sway = Math.sin(t * 2) * 0.06
    g.save()
    g.translate(c.x, c.y)
    // A little balloon it floated in on.
    g.strokeStyle = "rgba(255,255,255,0.6)"
    g.lineWidth = Math.max(1, c.s * 0.04)
    g.beginPath()
    g.moveTo(-c.s * 0.3, -c.s * 0.9)
    g.lineTo(-c.s * 0.05, -c.s * 1.9 + Math.sin(t * 1.5) * c.s * 0.05)
    g.moveTo(c.s * 0.3, -c.s * 0.9)
    g.lineTo(c.s * 0.05, -c.s * 1.9 + Math.sin(t * 1.5) * c.s * 0.05)
    g.stroke()
    g.fillStyle = "#ff7a8a"
    g.beginPath()
    g.ellipse(0, -c.s * 2.2 + Math.sin(t * 1.5) * c.s * 0.05, c.s * 0.42, c.s * 0.5, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.5)"
    g.beginPath()
    g.ellipse(-c.s * 0.14, -c.s * 2.38, c.s * 0.1, c.s * 0.16, -0.4, 0, Math.PI * 2)
    g.fill()
    g.rotate(sway)
    g.globalAlpha = 0.5 + Math.sin(t * 4) * 0.2
    g.drawImage(glow("#fff3a0"), -c.s * 1.4, -c.s * 1.8, c.s * 2.8, c.s * 2.8)
    g.globalAlpha = 1
    g.fillStyle = "#c98a4a"
    g.fillRect(-c.s * 0.5, -c.s * 0.9, c.s, c.s * 0.9)
    g.strokeStyle = "#8a5a2a"
    g.lineWidth = c.s * 0.08
    g.strokeRect(-c.s * 0.5, -c.s * 0.9, c.s, c.s * 0.9)
    g.beginPath()
    g.moveTo(-c.s * 0.5, -c.s * 0.9)
    g.lineTo(c.s * 0.5, 0)
    g.stroke()
    g.fillStyle = "#fff4e0"
    g.font = `900 ${Math.round(c.s * 0.6)}px ui-rounded, system-ui, sans-serif`
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText("?", 0, -c.s * 0.45)
    g.restore()
  }

  private drawGeysers(g: CanvasRenderingContext2D, input: SceneInput, pal: Palette): void {
    const r = this.rect
    const groundTop = r.y + r.h * (this.wide ? 0.62 : 0.58)
    const key = `garden:${input.look}:${r.w}x${r.h}`
    g.drawImage(
      this.cached(key, () => drawGarden(pal, this.full.w * this.dpr, this.full.h * this.dpr, groundTop * this.dpr)),
      0,
      0,
      this.full.w,
      this.full.h,
    )
    const state = input.state
    const t = this.time
    const colors = [
      ["#5ae0d0", "#2aa8a0"],
      ["#ffb05a", "#d0702a"],
      ["#c9a0ff", "#8a5ad0"],
    ] as const
    for (let i = 0; i < 3; i++) {
      const p = this.geyserPos(i)
      const lv = state.run.gl[i] as number
      const built = lv > 0
      const fill = state.run.gf[i] as number
      const [c1, c2] = colors[i] as readonly [string, string]
      const bump = 1 + (this.geyserBump[i] as number) * 0.08
      g.save()
      g.translate(p.x, p.y)
      g.scale(bump, bump)
      // The rock mound.
      g.fillStyle = built ? pal.stoneDark : withAlpha(pal.stoneDark, 0.4)
      g.beginPath()
      g.ellipse(0, 0, p.s * 0.55, p.s * 0.2, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = built ? mix(pal.stone, "#ffffff", 0.1) : withAlpha(pal.stone, 0.4)
      g.beginPath()
      g.moveTo(-p.s * 0.5, 0)
      g.quadraticCurveTo(-p.s * 0.35, -p.s * 0.32, -p.s * 0.14, -p.s * 0.3)
      g.lineTo(p.s * 0.14, -p.s * 0.3)
      g.quadraticCurveTo(p.s * 0.35, -p.s * 0.32, p.s * 0.5, 0)
      g.closePath()
      g.fill()
      if (!built) {
        g.strokeStyle = withAlpha("#ffffff", 0.4)
        g.setLineDash([p.s * 0.05, p.s * 0.04])
        g.lineWidth = Math.max(1, p.s * 0.02)
        g.beginPath()
        g.ellipse(0, -p.s * 0.3, p.s * 0.16, p.s * 0.06, 0, 0, Math.PI * 2)
        g.stroke()
        g.setLineDash([])
        g.restore()
        continue
      }
      // The pool at the top, rising as it fills.
      g.fillStyle = c2
      g.beginPath()
      g.ellipse(0, -p.s * 0.3, p.s * 0.16, p.s * 0.06, 0, 0, Math.PI * 2)
      g.fill()
      const hump = fill * p.s * 0.12
      g.fillStyle = c1
      g.beginPath()
      g.ellipse(0, -p.s * 0.3 - hump * 0.5, p.s * 0.14, p.s * 0.05 + hump * 0.5, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
      // Bubbles grow as it nears bursting.
      if (Math.random() < dtChance(fill) * this.effects && this.onArea(1)) this.particles.add("bubble", p.x + this.areaOffset(1) + (Math.random() - 0.5) * p.s * 0.2, p.y - p.s * 0.35, 0, -p.s * (0.4 + fill), 0.8, p.s * 0.08)
      if (Math.random() < 0.05 * this.effects && this.onArea(1)) this.particles.add("steam", p.x + this.areaOffset(1), p.y - p.s * 0.4, (Math.random() - 0.5) * 6, -p.s * 0.4, 1.6, p.s * 0.3)
      // A fill ring around it.
      g.strokeStyle = withAlpha("#ffffff", 0.25)
      g.lineWidth = Math.max(2, p.s * 0.035)
      g.beginPath()
      g.arc(p.x, p.y + p.s * 0.28, p.s * 0.11, 0, Math.PI * 2)
      g.stroke()
      g.strokeStyle = c1
      g.beginPath()
      g.arc(p.x, p.y + p.s * 0.28, p.s * 0.11, -Math.PI / 2, -Math.PI / 2 + fill * Math.PI * 2)
      g.stroke()
      // The burst: a column of water and steam with a rainbow.
      const b = this.bursting[i] as number
      if (b > 0) {
        const k = Math.min(1, b / 1.6)
        const hgt = p.s * 2.4 * Math.sin(Math.min(1, (1.6 - b) * 3) * Math.PI * 0.5) * (0.4 + k * 0.6)
        const grad = g.createLinearGradient(0, p.y - p.s * 0.3 - hgt, 0, p.y - p.s * 0.3)
        grad.addColorStop(0, withAlpha("#ffffff", 0))
        grad.addColorStop(0.3, withAlpha("#e8fbff", 0.85 * k))
        grad.addColorStop(1, withAlpha(c1, 0.9 * k))
        g.fillStyle = grad
        g.beginPath()
        g.moveTo(p.x - p.s * 0.08, p.y - p.s * 0.3)
        g.quadraticCurveTo(p.x - p.s * 0.2, p.y - p.s * 0.3 - hgt * 0.6, p.x - p.s * 0.12, p.y - p.s * 0.3 - hgt)
        g.lineTo(p.x + p.s * 0.12, p.y - p.s * 0.3 - hgt)
        g.quadraticCurveTo(p.x + p.s * 0.2, p.y - p.s * 0.3 - hgt * 0.6, p.x + p.s * 0.08, p.y - p.s * 0.3)
        g.closePath()
        g.fill()
        g.globalAlpha = 0.35 * k
        for (let c = 0; c < 6; c++) {
          g.strokeStyle = RAINBOW[c] as string
          g.lineWidth = p.s * 0.035
          g.beginPath()
          g.arc(p.x + p.s * 0.6, p.y - p.s * 0.2, p.s * (0.8 - c * 0.035), Math.PI * 1.05, Math.PI * 1.75)
          g.stroke()
        }
        g.globalAlpha = 1
      }
    }
    // Geysers that have not been built yet show nothing to tap but their spot; the first is pointed at in the panel.
    this.drawMarks(g, input, 1, (i) => {
      const p = this.geyserPos(i)
      return { x: p.x, y: p.y - p.s * 0.75, s: p.s }
    })
    void t
  }

  private drawNests(g: CanvasRenderingContext2D, input: SceneInput, pal: Palette): void {
    const r = this.rect
    const key = `cliff:${input.look}:${r.w}x${r.h}`
    g.drawImage(
      this.cached(key, () => drawCliff(pal, this.full.w * this.dpr, this.full.h * this.dpr, (r.y + r.h * 0.22) * this.dpr)),
      0,
      0,
      this.full.w,
      this.full.h,
    )
    const state = input.state
    const t = this.time
    const slots = this.nestSlots(input.rooms)
    for (let i = 0; i < slots; i++) {
      const p = this.nestPos(i, slots)
      const usable = i < input.rooms
      // The ledge.
      g.fillStyle = withAlpha(pal.stoneDark, usable ? 1 : 0.45)
      g.beginPath()
      g.ellipse(p.x, p.y + p.s * 0.08, p.s * 0.55, p.s * 0.14, 0, 0, Math.PI * 2)
      g.fill()
      if (!usable) {
        g.strokeStyle = withAlpha("#ffffff", 0.25)
        g.setLineDash([p.s * 0.05, p.s * 0.04])
        g.lineWidth = Math.max(1, p.s * 0.02)
        g.beginPath()
        g.ellipse(p.x, p.y - p.s * 0.02, p.s * 0.36, p.s * 0.13, 0, 0, Math.PI * 2)
        g.stroke()
        g.setLineDash([])
        continue
      }
      // The woven nest.
      g.fillStyle = "#a8783e"
      g.beginPath()
      g.ellipse(p.x, p.y - p.s * 0.02, p.s * 0.42, p.s * 0.16, 0, 0, Math.PI * 2)
      g.fill()
      const id = state.nests[i] ?? ""
      const sp = id ? speciesById(id) : null
      if (sp) {
        const k = friendship(sp, state.book[id] ?? 0)
        g.globalAlpha = 0.35 + Math.sin(t * 1.5 + i) * 0.1
        g.drawImage(glow(sp.belly), p.x - p.s * 0.6, p.y - p.s * 0.9, p.s * 1.2, p.s * 1.2)
        g.globalAlpha = 1
        drawDragon(g, p.x, p.y - p.s * 0.04, p.s * 0.62, sp, { f: i % 2 ? -1 : 1, t: t + i, mood: Math.sin(t * 0.4 + i * 2) > 0.6 ? "happy" : "sleep", soot: 0, flap: 0, shine: 0, squash: 1 + Math.sin(t * 1.6 + i) * 0.03 })
        // Little hearts for friendship.
        const hearts = Math.min(5, Math.max(1, Math.ceil((k + 1) / 2)))
        for (let h = 0; h < hearts; h++) {
          g.fillStyle = "#ff7aa0"
          g.beginPath()
          g.arc(p.x - p.s * 0.2 + h * p.s * 0.1, p.y + p.s * 0.2, p.s * 0.035, 0, Math.PI * 2)
          g.fill()
        }
        if (Math.random() < 0.01 * this.effects && this.onArea(2)) this.particles.add("heart", p.x, p.y - p.s * 0.5, 0, -p.s * 0.4, 1.2, p.s * 0.2, "#ff9ac0")
      } else {
        g.fillStyle = mix("#a8783e", "#000000", 0.3)
        g.beginPath()
        g.ellipse(p.x, p.y - p.s * 0.06, p.s * 0.3, p.s * 0.09, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = withAlpha("#fff4e0", 0.75 + Math.sin(t * 3 + i) * 0.2)
        g.fillRect(p.x - p.s * 0.1, p.y - p.s * 0.29, p.s * 0.2, p.s * 0.05)
        g.fillRect(p.x - p.s * 0.025, p.y - p.s * 0.37, p.s * 0.05, p.s * 0.21)
      }
      // Twigs on the rim.
      g.strokeStyle = "#7a5228"
      g.lineWidth = Math.max(1, p.s * 0.025)
      g.beginPath()
      g.ellipse(p.x, p.y, p.s * 0.42, p.s * 0.16, 0, 0, Math.PI)
      g.stroke()
      if (input.selected && input.selected.area === 2 && input.selected.index === i) {
        g.strokeStyle = withAlpha("#ffffff", 0.7 + Math.sin(t * 5) * 0.2)
        g.lineWidth = Math.max(2, p.s * 0.03)
        g.beginPath()
        g.ellipse(p.x, p.y + p.s * 0.02, p.s * 0.52, p.s * 0.2, 0, 0, Math.PI * 2)
        g.stroke()
      }
    }
    this.drawMarks(g, input, 2, (i) => {
      const p = this.nestPos(i, slots)
      return { x: p.x, y: p.y - p.s * 0.7, s: p.s }
    })
  }

  /** The arrow over the best purchase, and the "tap here" ring for the first steps. */
  private drawMarks(g: CanvasRenderingContext2D, input: SceneInput, area: number, at: (i: number) => { x: number; y: number; s: number }): void {
    const t = this.time
    if (input.arrow && input.arrow.area === area) {
      const p = at(input.arrow.index)
      const bounce = input.calm ? 0 : Math.abs(Math.sin(t * 4)) * p.s * 0.08
      const a = p.s * 0.13
      g.fillStyle = "#ffe36a"
      g.strokeStyle = "#7a3a1a"
      g.lineWidth = Math.max(1.5, a * 0.18)
      g.beginPath()
      g.moveTo(p.x, p.y + a - bounce)
      g.lineTo(p.x - a, p.y - bounce)
      g.lineTo(p.x - a * 0.4, p.y - bounce)
      g.lineTo(p.x - a * 0.4, p.y - a * 1.1 - bounce)
      g.lineTo(p.x + a * 0.4, p.y - a * 1.1 - bounce)
      g.lineTo(p.x + a * 0.4, p.y - bounce)
      g.lineTo(p.x + a, p.y - bounce)
      g.closePath()
      g.fill()
      g.stroke()
    }
    if (input.teach && input.teach.area === area) {
      const p = at(input.teach.index)
      const k = (t * 1.2) % 1
      g.strokeStyle = withAlpha("#ffffff", 1 - k)
      g.lineWidth = Math.max(2, p.s * 0.03)
      g.beginPath()
      g.arc(p.x, p.y + p.s * 0.75, p.s * (0.2 + k * 0.35), 0, Math.PI * 2)
      g.stroke()
      // A hand, pointing down at it.
      const hx = p.x + p.s * 0.18
      const hy = p.y + p.s * 0.55 - (input.calm ? 0 : Math.abs(Math.sin(t * 4)) * p.s * 0.08)
      g.fillStyle = "#fff4e0"
      g.strokeStyle = "#4a2a1a"
      g.lineWidth = Math.max(1.5, p.s * 0.015)
      g.beginPath()
      g.roundRect(hx - p.s * 0.06, hy - p.s * 0.02, p.s * 0.12, p.s * 0.2, p.s * 0.05)
      g.fill()
      g.stroke()
      g.beginPath()
      g.roundRect(hx - p.s * 0.035, hy - p.s * 0.16, p.s * 0.07, p.s * 0.18, p.s * 0.035)
      g.fill()
      g.stroke()
    }
  }

  private drawPopups(g: CanvasRenderingContext2D): void {
    g.textAlign = "center"
    g.textBaseline = "middle"
    for (const p of this.popups) {
      const k = p.life / p.max
      const size = Math.round(this.stationSize * (p.big ? 0.26 : 0.17))
      g.globalAlpha = Math.min(1, k * 2.5)
      g.font = `900 ${size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
      const w = g.measureText(p.text).width
      g.drawImage(pearl(), p.x - w / 2 - size * 1.05, p.y - size * 0.5, size, size)
      g.lineWidth = Math.max(2, size * 0.18)
      g.strokeStyle = "rgba(42,20,40,0.85)"
      g.strokeText(p.text, p.x + size * 0.1, p.y)
      g.fillStyle = p.color
      g.fillText(p.text, p.x + size * 0.1, p.y)
    }
    g.globalAlpha = 1
  }

  // ─── Taps ────────────────────────────────────────────────────────────────

  /** What is at (x, y) in the area on screen. */
  hit(x: number, y: number): Hit {
    const r = this.rect
    if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return { kind: "ground" }
    const state = this.lastInput?.state
    if (this.area === 0) {
      const S = this.stationSize
      const v = this.visitorPos()
      const ds = this.dragonSize
      if (state?.visitor && Math.hypot(x - v.x, y - (v.y - ds * 0.6)) < ds * 1.1) return { kind: "visitor" }
      const c = this.cratePos()
      if (state?.crate && this.lastInput?.crate && Math.abs(x - c.x) < c.s * 1.1 && y > c.y - c.s * 2.8 && y < c.y + c.s * 0.4) return { kind: "crate" }
      const pp = this.pipPos()
      if (Math.abs(x - pp.x) < ds * 0.7 && Math.abs(y - (pp.y - ds * 0.4)) < ds * 0.7) return { kind: "pip" }
      for (let i = 0; i < 5; i++) {
        const p = this.stationPos(i)
        if (Math.abs(x - p.x) < S * 0.55 && y > p.y - S * 0.95 && y < p.y + S * 0.25) return { kind: "station", index: i }
      }
    } else if (this.area === 1) {
      for (let i = 0; i < 3; i++) {
        const p = this.geyserPos(i)
        if (Math.abs(x - p.x) < p.s * 0.6 && y > p.y - p.s * 0.9 && y < p.y + p.s * 0.45) return { kind: "geyser", index: i }
      }
    } else {
      const slots = this.nestSlots(this.lastInput?.rooms ?? 0)
      for (let i = 0; i < slots; i++) {
        const p = this.nestPos(i, slots)
        if (Math.abs(x - p.x) < p.s * 0.55 && y > p.y - p.s * 0.7 && y < p.y + p.s * 0.3) return { kind: "nest", index: i }
      }
    }
    return { kind: "ground" }
  }

  /** How many dragons are on screen (for the stress check and tests). */
  get dragonCount(): number {
    return this.dragons.length
  }
}

function dtChance(fill: number): number {
  return 0.03 + fill * fill * 0.25
}

export const STATION_NAMES = STATIONS.map((s) => s.name)
export const GEYSER_NAMES = GEYSERS.map((g) => g.name)
export type { DragonLook }
