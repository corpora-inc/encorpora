// One frame of the arena, from the round's state. Reads the state and the
// bots' intents; keeps its own memory of how each critter looks (a jiggle,
// a stride, a blink, a knock, a tower whipping over) and never writes the
// round.

import type { Arena } from "../sim/arenas.ts"
import { dashRange, type Intent } from "../sim/bots.ts"
import { RIVALS } from "../sim/cast.ts"
import { BASE_SPEED, CHARGE_FULL, type Critter, GOLD, hopping, inPlay, JAM_R, JAM_TICKS, OUT_TICKS, type Piece, PUFF_R, STAR, score, type State, standings, windy } from "../sim/sim.ts"
import { colorsOf, drawCritter, drawTopper, JellySprites, type Layer, layerHeight, layerWidth, type Look, type Pose, restPose, shadow, star, towerLayers } from "./art.ts"
import { Crowd } from "./crowd.ts"
import type { Fx } from "./fx.ts"
import { drawFloor, type Floor, makeFloor, outline } from "./scenery.ts"
import { words } from "./lines.ts"
import type { Box } from "./place.ts"
import { ellipseAt } from "./theme.ts"
import { project, TILT, toAxes, type View } from "./view.ts"

type Vis = {
  step: number
  wob: number
  squash: number
  oof: number
  proud: number
  blink: number
  pop: number
  lastN: number
  /** The tower whipping over after a knock (screen sideways), and its speed. */
  bend: number
  bendV: number
  /** A knock: the way it came on screen, and how long ago (counts down). */
  kx: number
  kt: number
  /** Jellies on top of the tower still flying to it, not drawn yet. */
  hold: number
  /** A big jelly just set from ten, or cracked back into ten (counts down). */
  set: number
  tens: number
  /** How far off the floor it is in a winner's hop, on screen, and the most it will be. */
  hop: number
  leap: number
  /** Where the tower's top and its number were drawn this frame. */
  topX: number
  topY: number
  topZ: number
  badgeX: number
  badgeY: number
}

type Flyer = { k: number; x: number; y: number; z: number; to: number; t: number; dur: number; spin: number }
type Faller = { look: Look; x: number; y: number; nx: number; ny: number; r: number; t: number; edge: "water" | "cloud"; splashed: boolean; lost: number }

export type Scene = {
  readonly state: State
  readonly arena: Arena
  readonly view: View
  readonly looks: readonly Look[]
  readonly intents: readonly (Intent | null)[]
  readonly child: number
  readonly time: number
  readonly dt: number
  /** Show names over the rivals (the count-in). */
  readonly names: boolean
  /** Draw the child's ring and badge (not on the title's attract round). */
  readonly hasChild: boolean
  /** The lowest a tower's number may hide: below the HUD's strip. */
  readonly ceiling: number
  readonly calm: boolean
  /** The zoom the floor is painted at (the camera's closest). */
  readonly floorScale: number
  /** The bonk button's box, which no name may go under. */
  readonly button: Box | null
  /** Fewer fans and no night glow on a slow device. */
  readonly lean: boolean
}

export class Renderer {
  private floor: Floor | null = null
  private crowd: Crowd | null = null
  private readonly sprites = new JellySprites()
  private vis: Vis[] = []
  private flyers: Flyer[] = []
  private fallers: Faller[] = []
  /** Obstacles knocked by a pin (index → time left), and pins on the wall. */
  private bumped = new Map<number, number>()
  private dents: { x: number; y: number; t: number }[] = []
  private fx: Fx | null = null
  ratio = 1
  /** From the bell on: who has the round, and when it rang (`Scene.time`). */
  over: { readonly winners: ReadonlySet<number>; readonly at: number } | null = null
  /** The numbers no call may cover, as last drawn, crowns and all, in CSS pixels: the child's own, and after the bell the winners'. */
  badges: Box[] = []
  /** Where the child's "You" is in the count-in. */
  label: Box | null = null

  reset(): void {
    this.vis = []
    this.flyers = []
    this.fallers = []
    this.bumped.clear()
    this.dents = []
  }

  private visOf(id: number): Vis | undefined {
    return this.vis[id]
  }

  /** A jiggle on a critter's tower (a jelly grabbed, a topple). */
  shake(id: number, amount: number, mood?: "oof" | "proud"): void {
    const v = this.visOf(id)
    if (!v) return
    v.wob = Math.min(1.4, v.wob + amount)
    if (mood === "oof") v.oof = 0.7
    if (mood === "proud") v.proud = 0.6
    v.squash = Math.min(0.35, v.squash + amount * 0.2)
  }

  pop(id: number): void {
    const v = this.visOf(id)
    if (v) v.pop = 0.35
  }

  /**
   * A bonk lands: both critters squash, the struck one is knocked over the
   * way the bonk went and its tower whips, and the jellies the bonker
   * snatched fly over to its tower one by one.
   */
  hit(state: State, view: View | null, a: number, v: number, nx: number, ny: number, pow: number, pinned: boolean, snatched: number): void {
    const va = this.visOf(a)
    const vv = this.visOf(v)
    const [sa] = view ? toAxes(view.turned, nx, ny) : [nx]
    if (vv) {
      vv.kx = Math.max(-1, Math.min(1, sa * 1.4))
      vv.kt = pinned ? 0.5 : 0.36
      vv.squash = Math.min(0.42, vv.squash + 0.3)
      vv.bendV += sa * (5 + 6 * pow) * (pinned ? 1.7 : 1)
      vv.wob = Math.min(1.6, vv.wob + 0.7 + pow)
      vv.oof = 0.8
    }
    if (va) {
      va.squash = Math.min(0.42, va.squash + 0.26)
      va.kx = -Math.max(-1, Math.min(1, sa)) * 0.4
      va.kt = 0.2
      va.proud = 0.7
    }
    const from = state.cs[v]
    const to = state.cs[a]
    if (!from || !to || snatched <= 0) return
    const z = vv ? vv.topZ : 1.5
    for (let i = 0; i < snatched; i++) {
      const k = to.stack[to.stack.length - 1 - i] ?? 0
      this.flyers.push({ k, x: from.x, y: from.y, z: Math.max(1, z - i * 0.15), to: a, t: -i * 0.06, dur: 0.42 + Math.min(0.2, i * 0.02), spin: (i % 2 ? 1 : -1) * (2 + i) })
    }
    if (va) va.hold += snatched
  }

  /** A pin: the stump or mushroom it was pinned on jumps, or the wall takes a dent. */
  pinAt(state: State, arena: Arena, x: number, y: number, nx: number, ny: number): void {
    const v = state.cs.find((c) => Math.hypot(c.x - x, c.y - y) < 2)
    const px = (v?.x ?? x) + nx * ((v?.r ?? 0.5) + 0.6)
    const py = (v?.y ?? y) + ny * ((v?.r ?? 0.5) + 0.6)
    let near = -1
    arena.obstacles.forEach((o, i) => {
      if (Math.hypot(px - o.x, py - o.y) < o.r + 0.5) near = i
    })
    if (near >= 0) this.bumped.set(near, 0.6)
    else this.dents.push({ x: px, y: py, t: 0.7 })
  }

  /** The child or a rival goes over the edge: a tumble, a splash, a bob in a rubber ring. */
  fall(state: State, arena: Arena, id: number, look: Look, x: number, y: number, lost: number): void {
    const c = state.cs[id]
    if (!c || arena.edge === "wall") return
    const len = Math.hypot(x, y) || 1
    // Outward, roughly: from the middle through where it went over.
    this.fallers.push({ look, x, y, nx: x / len, ny: y / len, r: c.r, t: 0, edge: arena.edge, splashed: false, lost })
  }

  private floorFor(arena: Arena, view: View, floorScale: number): Floor {
    const f = this.floor
    if (f && f.arena === arena && f.scale === floorScale && f.turned === view.turned && f.ratio >= Math.min(this.ratio, 1.6, f.ratio)) return f
    this.floor = makeFloor(arena, floorScale, view.turned, this.ratio)
    return this.floor
  }

  draw(g: CanvasRenderingContext2D, scene: Scene, fx: Fx): void {
    const { state, view, arena } = scene
    this.fx = fx
    while (this.vis.length < state.cs.length)
      this.vis.push({ step: 0, wob: 0, squash: 0, oof: 0, proud: 0, blink: 2 + this.vis.length * 0.7, pop: 0, lastN: 0, bend: 0, bendV: 0, kx: 0, kt: 0, hold: 0, set: 0, tens: 0, hop: 0, leap: 0, topX: 0, topY: 0, topZ: 1, badgeX: 0, badgeY: 0 })
    for (const c of state.cs) this.animate(c, scene)
    if (!this.crowd || this.crowd.arena !== arena) this.crowd = new Crowd(arena, !scene.lean)
    const crowd = this.crowd
    crowd.ctx = g
    const top = standings(state)[0]
    const leader = top && score(top) > 0 && inPlay(top) ? top : null
    crowd.update(scene.dt, scene.calm, leader)
    this.age(scene.dt)

    drawFloor(g, this.floorFor(arena, view, scene.floorScale), view)
    crowd.under(view, scene.time, scene.calm)
    this.floorLife(g, scene)
    fx.drawFloor(g, view)
    fx.drawPows(g, view)
    crowd.bunting(view, scene.time, scene.calm, state.cfg.night === true)

    // Everything that stands, back to front.
    type Item = { depth: number; draw: () => void }
    const items: Item[] = []
    const depth = (x: number, y: number) => toAxes(view.turned, x, y)[1]
    for (const [i, o] of arena.obstacles.entries()) items.push({ depth: depth(o.x, o.y), draw: () => this.obstacle(g, scene, o, this.bumped.get(i) ?? 0) })
    for (const p of state.ps) if (p.wash === 0) items.push({ depth: depth(p.x, p.y), draw: () => this.piece(g, scene, p) })
    for (const c of state.cs) if (inPlay(c)) items.push({ depth: depth(c.x, c.y) + 0.01, draw: () => this.critter(g, scene, c) })
    for (const c of state.cs) if (c.gone && c.ghost && state.tick - c.goneAt >= OUT_TICKS) items.push({ depth: depth(c.x, c.y) + 2, draw: () => this.bubble(g, scene, c) })
    for (const f of this.fallers) items.push({ depth: depth(f.x + f.nx * 2, f.y + f.ny * 2), draw: () => this.faller(g, scene, f) })
    crowd.items(view, scene.time, scene.calm, (d, draw) => items.push({ depth: d, draw }))
    items.sort((a, b) => a.depth - b.depth)
    for (const it of items) it.draw()

    this.showThrough(g, scene)
    if (arena.spoon > 0) this.spoon(g, view, state, arena)
    crowd.air(view, scene.time, scene.calm)
    this.starBeam(g, scene)
    if (state.cfg.night) {
      const lights = state.cs.filter(inPlay).map((c) => ({ x: c.x, y: c.y, r: 2.6 + c.r }))
      if (state.hap.warned >= 0 && state.cfg.happenings?.[state.hap.warned]?.kind === "star") lights.push({ x: state.hap.x, y: state.hap.y, r: 2.4 })
      crowd.darkness(view, lights, scene.time, scene.calm, this.ratio)
    }
    this.drawFlyers(g, scene)
    // The faces at the edge go under the names and numbers: a number is never covered.
    if (scene.hasChild) this.pointers(g, scene, leader?.id ?? -1)
    this.overheads(g, scene)
    fx.drawAir(g, view)
  }

  /** How high a critter's tower stood last frame, in metres: where to put a word over it. */
  topOf(id: number): number {
    return this.vis[id]?.topZ ?? 1.5
  }

  /** The crowd's reaction to something at (x, y): 0.5 a bonk, 1 a pin. */
  cheer(x: number, y: number, strength: number, reach = 9): void {
    this.crowd?.react(x, y, strength, reach)
  }

  private age(dt: number): void {
    for (const [i, t] of this.bumped) {
      if (t - dt <= 0) this.bumped.delete(i)
      else this.bumped.set(i, t - dt)
    }
    for (const d of this.dents) d.t -= dt
    this.dents = this.dents.filter((d) => d.t > 0)
  }

  private animate(c: Critter, scene: Scene): void {
    const v = this.vis[c.id] as Vis
    const dt = scene.dt
    const speed = Math.hypot(c.vx, c.vy)
    if (!this.over) v.step += speed * dt * 2.6
    v.wob = Math.max(0, v.wob - dt * 1.6)
    v.squash = Math.max(0, v.squash - dt * 1.8)
    v.oof = Math.max(0, v.oof - dt)
    v.proud = Math.max(0, v.proud - dt)
    v.pop = Math.max(0, v.pop - dt)
    v.kt = Math.max(0, v.kt - dt)
    v.set = Math.max(0, v.set - dt)
    // The tower's whip: a spring, quick and a little bouncy.
    v.bendV += (-v.bend * 70 - v.bendV * 7) * dt
    v.bend += v.bendV * dt
    if (scene.calm) v.bend = v.bendV = 0
    v.blink -= dt
    if (v.blink < -0.12) v.blink = 2 + ((c.id * 1.37 + scene.time) % 2.5)
    const n = c.stack.length - v.hold
    if (n > v.lastN) {
      v.wob = Math.min(1.2, v.wob + 0.25)
      v.squash = Math.min(0.3, v.squash + 0.08)
    }
    v.lastN = n
    const tens = Math.floor(Math.max(0, n) / 10)
    if (tens !== v.tens) {
      if (tens > v.tens) v.set = 0.45
      else if (this.fx && inPlay(c)) {
        // A big jelly cracks back into small ones.
        this.fx.burst("bit", c.x, c.y, v.topZ * 0.8, 10, ["#ffffff", "#ffe0f0", "#fff6a8"], 2.6, 3)
        v.set = 0.3
      }
      v.tens = tens
    }
    if (!inPlay(c)) v.hold = 0
  }

  // ─── The floor's own life ──────────────────────────────────────────────────

  private floorLife(g: CanvasRenderingContext2D, scene: Scene): void {
    const { state, view, time, arena } = scene
    const s = view.scale
    if (arena.edge === "water") {
      // Ripples lapping at the ice.
      g.strokeStyle = "rgba(255,255,255,0.45)"
      g.lineWidth = Math.max(1, s * 0.05)
      const pts = outline(arena, 0.9 + Math.sin(time * 1.5) * 0.15, 1, 48)
      g.beginPath()
      pts.forEach(([x, y], i) => {
        const [px, py] = project(view, x, y)
        if (i % 2 === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      })
      g.stroke()
    }
    if (state.shrink < 0.999) {
      // The edge closing in: the floor beyond it fades to water or cloud, or a fence moves in.
      const pts = outline(arena, 0, state.shrink, 96)
      const trace = () => {
        pts.forEach(([x, y], i) => {
          const [px, py] = project(view, x, y)
          if (i === 0) g.moveTo(px, py)
          else g.lineTo(px, py)
        })
        g.closePath()
      }
      g.save()
      g.beginPath()
      g.rect(0, 0, view.width, view.height)
      trace()
      g.fillStyle = arena.edge === "cloud" ? "rgba(150,200,255,0.55)" : arena.edge === "water" ? "rgba(40,120,200,0.55)" : "rgba(30,50,25,0.4)"
      g.fill("evenodd")
      g.restore()
      if (arena.edge === "wall") {
        g.strokeStyle = "#6e4320"
        g.lineWidth = Math.max(3, s * 0.18)
        g.beginPath()
        trace()
        g.stroke()
        g.strokeStyle = "#e8c48a"
        g.lineWidth = Math.max(1.5, s * 0.07)
        g.stroke()
      } else {
        g.setLineDash([s * 0.3, s * 0.2])
        g.lineDashOffset = -time * s
        g.strokeStyle = "rgba(255,255,255,0.9)"
        g.lineWidth = Math.max(2, s * 0.08)
        g.beginPath()
        trace()
        g.stroke()
        g.setLineDash([])
      }
    }
    for (const belt of arena.belts) {
      // Chevrons riding along.
      const alongX = belt.vx !== 0
      const length = alongX ? belt.w : belt.d
      const n = Math.round(length / 1.2)
      const v = alongX ? belt.vx : belt.vy
      const dir = Math.sign(v) || 1
      const shift = ((time * Math.abs(v)) % 1.2) * dir
      g.strokeStyle = "rgba(255,210,70,0.75)"
      g.lineWidth = Math.max(2, s * 0.1)
      const across = alongX ? belt.d : belt.w
      for (let i = 0; i < n; i++) {
        const u = -length / 2 + 0.6 + i * 1.2 + shift
        if (Math.abs(u) > length / 2 - 0.3) continue
        const at = (along: number, side: number): [number, number] => (alongX ? project(view, belt.x + along, belt.y + side) : project(view, belt.x + side, belt.y + along))
        const [p0x, p0y] = at(u - dir * 0.25, -across * 0.3)
        const [p1x, p1y] = at(u + dir * 0.2, 0)
        const [p2x, p2y] = at(u - dir * 0.25, across * 0.3)
        g.beginPath()
        g.moveTo(p0x, p0y)
        g.lineTo(p1x, p1y)
        g.lineTo(p2x, p2y)
        g.stroke()
      }
    }
    if (windy(state) && state.wind.phase > 0) {
      // Streamers: faint and few before a gust (the tell), many and bold in it.
      const strong = state.wind.phase === 2
      const n = strong ? 26 : 12
      g.strokeStyle = strong ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.5)"
      g.lineWidth = Math.max(1.5, s * (strong ? 0.07 : 0.05))
      for (let i = 0; i < n; i++) {
        const seed = i * 97.13
        const along = ((time * (strong ? 9 : 4) + seed) % 30) - 15
        const across = ((seed * 7.7) % 18) - 9
        const x = state.wind.x * along - state.wind.y * across
        const y = state.wind.y * along + state.wind.x * across
        const len = strong ? 1.6 : 0.8
        const [ax, ay] = project(view, x, y, 0.4)
        const [bx, by] = project(view, x + state.wind.x * len, y + state.wind.y * len, 0.4)
        g.beginPath()
        g.moveTo(ax, ay)
        g.lineTo(bx, by)
        g.stroke()
      }
    }
    // Gloop's jam: glossy puddles that fade as they dry.
    for (const j of state.jam) {
      const [px, py] = project(view, j.x, j.y)
      const fade = Math.min(1, j.t / 40) * Math.min(1, (JAM_TICKS - j.t) / 8 + 0.2)
      g.globalAlpha = 0.85 * fade
      g.fillStyle = "#b0174e"
      ellipseAt(g, px, py, JAM_R * s, JAM_R * s * TILT)
      g.fill()
      g.fillStyle = "#e0306e"
      ellipseAt(g, px - s * 0.15, py - s * 0.05, JAM_R * s * 0.72, JAM_R * s * 0.6 * TILT)
      g.fill()
      g.fillStyle = "rgba(255,255,255,0.55)"
      ellipseAt(g, px - JAM_R * s * 0.35, py - JAM_R * s * 0.22 * TILT, s * 0.22, s * 0.08)
      g.fill()
      g.globalAlpha = 1
    }
    // Home pads of the critters out of play: where they will pop back.
    for (const c of state.cs) {
      if (c.out === 0 || c.gone) continue
      const [px, py] = project(view, c.hx * state.shrink, c.hy * state.shrink)
      const col = colorsOf(scene.looks[c.id] as Look).body
      g.globalAlpha = 0.5 + 0.3 * Math.sin(time * 8)
      g.strokeStyle = col
      g.lineWidth = Math.max(2, s * 0.08)
      ellipseAt(g, px, py, c.r * s * 1.2, c.r * s * 1.2 * TILT)
      g.stroke()
      g.globalAlpha = 1
    }
    // Shadows of jellies on their way down: where they will land.
    for (const p of state.ps) {
      if (p.wash > 0 || p.z < 0.3) continue
      const [px, py] = project(view, p.x, p.y)
      const big = p.k === STAR ? 1.8 : 1
      const t = Math.min(1, p.z / (p.k === STAR ? 15 : 7))
      shadow(g, px, py, s * (0.26 + t * 0.2) * big, 0.32 - t * 0.16)
    }
    // The big gold jelly's landing spot, from the warning until it lands.
    const star0 = this.starSpot(state)
    if (star0) {
      const [px, py] = project(view, star0.x, star0.y)
      const pulse = scene.calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 9)
      g.strokeStyle = `rgba(255,210,40,${0.55 + 0.4 * pulse})`
      g.lineWidth = Math.max(3, s * 0.12)
      ellipseAt(g, px, py, s * (1 + pulse * 0.2), s * (1 + pulse * 0.2) * TILT)
      g.stroke()
      g.fillStyle = "rgba(255,230,120,0.22)"
      g.fill()
    }
    // Gobbo's slurp: breath lines drawn in to it.
    for (const c of state.cs) {
      if (!c.trick || c.cast !== "gobbo" || c.charge < 8 || !inPlay(c)) continue
      const [cx, cy] = project(view, c.x, c.y, 0.3)
      g.strokeStyle = "rgba(255,255,255,0.75)"
      g.lineWidth = Math.max(1.5, s * 0.05)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + c.id
        const t = scene.calm ? 0.5 : (time * 1.6 + i * 0.37) % 1
        const rr = 3.2 * (1 - t) + 0.6
        const [ox, oy] = project(view, c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr, 0.3)
        const [mx, my] = project(view, c.x + Math.cos(a + 0.4) * rr * 0.6, c.y + Math.sin(a + 0.4) * rr * 0.6, 0.3)
        g.globalAlpha = 0.8 * Math.sin(t * Math.PI)
        g.beginPath()
        g.moveTo(ox, oy)
        g.quadraticCurveTo(mx, my, cx, cy)
        g.stroke()
      }
      g.globalAlpha = 1
    }
    // A pin's dent in the wall: a starred crack and a puff, for a moment.
    for (const d of this.dents) {
      const [px, py] = project(view, d.x, d.y, 0.4)
      const t = d.t / 0.7
      g.strokeStyle = `rgba(255,255,255,${t})`
      g.lineWidth = Math.max(2, s * 0.07)
      g.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3
        g.moveTo(px, py)
        g.lineTo(px + Math.cos(a) * s * 0.6 * (1.2 - t * 0.4), py + Math.sin(a) * s * 0.4 * (1.2 - t * 0.4))
      }
      g.stroke()
    }
    // The child's ring.
    if (scene.hasChild) {
      const me = state.cs[scene.child]
      if (me && inPlay(me)) {
        const [px, py] = project(view, me.x, me.y)
        g.strokeStyle = "rgba(255,255,255,0.95)"
        g.lineWidth = Math.max(2.5, s * 0.09)
        ellipseAt(g, px, py, me.r * s * 1.35, me.r * s * 1.35 * TILT)
        g.stroke()
        g.strokeStyle = "rgba(255,200,40,0.9)"
        g.lineWidth = Math.max(1.5, s * 0.045)
        ellipseAt(g, px, py, me.r * s * 1.35, me.r * s * 1.35 * TILT)
        g.stroke()
      }
    }
    // Wind-ups: an arrow on the floor shows where the bonk will go and how far.
    for (const c of state.cs) {
      if (!inPlay(c) || c.charge === 0) continue
      if (c.trick && c.cast === "gobbo") continue
      const t = Math.min(1, c.charge / CHARGE_FULL)
      const reach = dashRange(c, c.charge) - c.r
      const col = c.id === scene.child && scene.hasChild ? "255,235,120" : c.boss ? "255,90,90" : "255,255,255"
      const x0 = c.x + c.fx * c.r * 1.1
      const y0 = c.y + c.fy * c.r * 1.1
      const x1 = c.x + c.fx * (c.r + reach)
      const y1 = c.y + c.fy * (c.r + reach)
      const [ax, ay] = project(view, x0, y0)
      const [bx, by] = project(view, x1, y1)
      if (c.boss && c.charge >= CHARGE_FULL * 0.5) {
        // Big Wob's stomp: a ring that fills as it rises.
        g.strokeStyle = `rgba(255,90,90,${0.3 + 0.5 * t})`
        g.lineWidth = Math.max(2, s * 0.1)
        const rr = (c.r + (state.angry ? 4.4 : 3.6)) * s
        const [cx, cy] = project(view, c.x, c.y)
        ellipseAt(g, cx, cy, rr * t, rr * t * TILT)
        g.stroke()
        ellipseAt(g, cx, cy, rr, rr * TILT)
        g.globalAlpha = 0.35
        g.stroke()
        g.globalAlpha = 1
        continue
      }
      g.strokeStyle = `rgba(${col},${0.35 + 0.5 * t})`
      g.fillStyle = `rgba(${col},${0.35 + 0.5 * t})`
      g.lineWidth = Math.max(3, s * (0.12 + 0.12 * t))
      g.beginPath()
      g.moveTo(ax, ay)
      g.lineTo(bx, by)
      g.stroke()
      const ang = Math.atan2(by - ay, bx - ax)
      const head = s * (0.32 + 0.18 * t)
      g.beginPath()
      g.moveTo(bx + Math.cos(ang) * head * 0.6, by + Math.sin(ang) * head * 0.6)
      g.lineTo(bx + Math.cos(ang + 2.4) * head, by + Math.sin(ang + 2.4) * head)
      g.lineTo(bx + Math.cos(ang - 2.4) * head, by + Math.sin(ang - 2.4) * head)
      g.closePath()
      g.fill()
    }
  }

  /** Where the big gold jelly will land, while it is still to come or falling. */
  private starSpot(state: State): { x: number; y: number } | null {
    const w = state.hap.warned
    if (w < 0 || state.cfg.happenings?.[w]?.kind !== "star") return null
    if (state.hap.next <= w) return { x: state.hap.x, y: state.hap.y }
    const p = state.ps.find((q) => q.k === STAR && q.from === -1 && q.z > 0)
    return p ? { x: p.x, y: p.y } : null
  }

  /** A shaft of light down onto the big gold jelly's spot. */
  private starBeam(g: CanvasRenderingContext2D, scene: Scene): void {
    const spot = this.starSpot(scene.state)
    if (!spot) return
    const { view } = scene
    const s = view.scale
    const [px, py] = project(view, spot.x, spot.y)
    const grad = g.createLinearGradient(px, 0, px, py)
    grad.addColorStop(0, "rgba(255,240,160,0)")
    grad.addColorStop(1, "rgba(255,230,120,0.35)")
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(px - s * 0.5, 0)
    g.lineTo(px + s * 0.5, 0)
    g.lineTo(px + s * 1.05, py)
    g.lineTo(px - s * 1.05, py)
    g.closePath()
    g.fill()
  }

  /** In a crowd, the child's critter shows faintly through whoever stands in front of it: it is never lost. */
  private showThrough(g: CanvasRenderingContext2D, scene: Scene): void {
    const { state, view } = scene
    const me = scene.hasChild ? state.cs[scene.child] : undefined
    if (!me || !inPlay(me)) return
    const [mx, my] = project(view, me.x, me.y)
    const r = me.r * view.scale
    const hidden = state.cs.some((c) => {
      if (c === me || !inPlay(c)) return false
      const [px, py] = project(view, c.x, c.y)
      const tall = (2.4 * c.r + c.stack.length * 0.12) * view.scale
      return py > my && Math.abs(px - mx) < r + c.r * view.scale * 0.6 && py - tall < my - r * 0.4
    })
    if (!hidden) return
    g.save()
    g.globalAlpha = 0.5
    const look = scene.looks[me.id] as Look
    drawCritter(g, look, { ...restPose(scene.time), mood: me.dizzy > 0 ? "dizzy" : me.charge > 0 ? "fierce" : "happy", face: toAxes(view.turned, me.fx, me.fy)[0], charge: Math.min(1, me.charge / CHARGE_FULL) }, mx, my, r)
    g.restore()
  }

  /** The child, out of Splash Out: afloat in a bubble, swelling as it draws breath. */
  private bubble(g: CanvasRenderingContext2D, scene: Scene, c: Critter): void {
    const { view, time } = scene
    const s = view.scale
    const bob = scene.calm ? 0 : Math.sin(time * 2.4) * 0.12
    const [px, py] = project(view, c.x, c.y, 1.3 + bob)
    const [sx, sy] = project(view, c.x, c.y)
    const t = Math.min(1, c.charge / CHARGE_FULL)
    const r = c.r * s
    shadow(g, sx, sy, r * 0.9, 0.16)
    g.save()
    g.globalAlpha = 0.85
    drawCritter(g, scene.looks[c.id] as Look, { ...restPose(time), mood: c.cool > 25 ? "proud" : "happy", squash: -t * 0.12, lookX: toAxes(view.turned, c.vx, c.vy)[0] / 6 }, px, py + r * 0.8, r * 0.8, false)
    g.restore()
    const rr = r * (1.35 + t * 0.3)
    g.fillStyle = "rgba(200,238,255,0.22)"
    ellipseAt(g, px, py, rr, rr * (scene.calm ? 1 : 1 + Math.sin(time * 5) * 0.03))
    g.fill()
    g.strokeStyle = "rgba(255,255,255,0.95)"
    g.lineWidth = Math.max(2.5, s * 0.07)
    g.stroke()
    g.strokeStyle = "rgba(60,120,180,0.55)"
    g.lineWidth = Math.max(1, s * 0.025)
    ellipseAt(g, px, py, rr * 1.05, rr * 1.05)
    g.stroke()
    g.fillStyle = "rgba(255,255,255,0.8)"
    ellipseAt(g, px - rr * 0.42, py - rr * 0.48, rr * 0.2, rr * 0.11, -0.7)
    g.fill()
    if (t > 0.15) {
      // How far the puff will reach.
      g.strokeStyle = `rgba(216,243,255,${0.4 + 0.5 * t})`
      g.lineWidth = Math.max(2, s * 0.08)
      ellipseAt(g, sx, sy, PUFF_R * s * t, PUFF_R * s * t * TILT)
      g.stroke()
    }
  }

  // ─── Things that stand ─────────────────────────────────────────────────────

  private obstacle(g: CanvasRenderingContext2D, scene: Scene, o: Arena["obstacles"][number], bumped: number): void {
    const { view, arena, time } = scene
    const s = view.scale
    const [px, py] = project(view, o.x, o.y)
    // Knocked by a pin: a squash and a bounce back.
    const jolt = bumped > 0 && !scene.calm ? Math.sin((0.6 - bumped) * 22) * (bumped / 0.6) * 0.22 : 0
    const r = o.r * s * (1 + jolt * 0.4)
    shadow(g, px, py + r * 0.1, r * 1.1, 0.3)
    if (o.kind === "stump" && arena.id === "pond") {
      this.snowman(g, px, py, r, jolt)
      return
    }
    if (o.kind === "stump" && arena.id === "clouds") {
      this.post(g, px, py, r, s, jolt, time)
      return
    }
    if (o.kind === "stump") {
      const h = s * 0.55 * (1 - jolt)
      g.fillStyle = "#8a5a32"
      g.strokeStyle = "#5a3618"
      g.lineWidth = Math.max(1.5, s * 0.05)
      g.beginPath()
      g.ellipse(px, py, r, r * TILT, 0, 0, Math.PI)
      g.lineTo(px - r, py - h)
      g.lineTo(px + r, py - h)
      g.closePath()
      g.fill()
      g.stroke()
      g.fillStyle = "rgba(60,30,10,0.25)"
      g.fillRect(px - r * 0.55, py - h, r * 0.12, h + r * TILT * 0.8)
      g.fillRect(px + r * 0.3, py - h, r * 0.1, h + r * TILT * 0.9)
      g.fillStyle = "#e8c48a"
      ellipseAt(g, px, py - h, r, r * TILT)
      g.fill()
      g.stroke()
      g.strokeStyle = "rgba(140,90,40,0.6)"
      for (const k of [0.65, 0.35]) {
        ellipseAt(g, px, py - h, r * k, r * k * TILT)
        g.stroke()
      }
      return
    }
    // A bouncy mushroom.
    const bounce = 1 + (scene.calm ? 0 : Math.sin(time * 3 + o.x) * 0.03) + jolt
    const stemH = s * 0.45
    g.fillStyle = "#fff4e0"
    g.beginPath()
    g.roundRect(px - r * 0.42, py - stemH, r * 0.84, stemH, r * 0.2)
    g.fill()
    g.strokeStyle = "#b89a74"
    g.lineWidth = Math.max(1.5, s * 0.05)
    g.stroke()
    const capY = py - stemH - r * 0.1
    g.fillStyle = "#ff4d5e"
    g.beginPath()
    g.ellipse(px, capY, r * 1.05 * bounce, (r * 0.78) / bounce, 0, Math.PI, 0)
    g.ellipse(px, capY, r * 1.05 * bounce, r * 0.3, 0, 0, Math.PI)
    g.fill()
    g.strokeStyle = "#a81e33"
    g.stroke()
    g.fillStyle = "#ffffff"
    for (const [dx, dy, rr] of [
      [-0.5, -0.35, 0.16],
      [0.15, -0.6, 0.2],
      [0.6, -0.25, 0.14],
      [-0.1, -0.15, 0.12],
    ] as const) {
      ellipseAt(g, px + dx * r, capY + dy * r, rr * r, rr * r * 0.8)
      g.fill()
    }
  }

  /** On the pond: a snowman, carrot nose and all. */
  private snowman(g: CanvasRenderingContext2D, px: number, py: number, r: number, jolt: number): void {
    const lean = jolt * 0.6
    g.save()
    g.translate(px, py)
    g.rotate(lean)
    g.fillStyle = "#ffffff"
    g.strokeStyle = "#9ab8d8"
    g.lineWidth = Math.max(1.5, r * 0.06)
    for (const [y, rr] of [
      [-r * 0.55, r * 0.95],
      [-r * 1.75, r * 0.68],
    ] as const) {
      ellipseAt(g, 0, y, rr, rr * 0.92)
      g.fill()
      g.stroke()
    }
    g.fillStyle = "#1d2a3a"
    ellipseAt(g, -r * 0.22, -r * 1.85, r * 0.08, r * 0.08)
    g.fill()
    ellipseAt(g, r * 0.22, -r * 1.85, r * 0.08, r * 0.08)
    g.fill()
    g.fillStyle = "#ff8a2e"
    g.beginPath()
    g.moveTo(0, -r * 1.72)
    g.lineTo(r * 0.45, -r * 1.66)
    g.lineTo(0, -r * 1.6)
    g.closePath()
    g.fill()
    g.fillStyle = "#e2475f"
    g.fillRect(-r * 0.6, -r * 1.25, r * 1.2, r * 0.16)
    g.restore()
  }

  /** In the clouds: a striped post, sunk in a puff. */
  private post(g: CanvasRenderingContext2D, px: number, py: number, r: number, s: number, jolt: number, time: number): void {
    const h = s * 0.9 * (1 - jolt)
    g.fillStyle = "#fff6fb"
    g.strokeStyle = "#c9a3d9"
    g.lineWidth = Math.max(1.5, s * 0.05)
    g.beginPath()
    g.roundRect(px - r * 0.45, py - h, r * 0.9, h, r * 0.3)
    g.fill()
    g.stroke()
    const cols = ["#ff8fc0", "#ffd04a", "#7fd1ff"]
    for (let i = 0; i < 3; i++) {
      g.fillStyle = cols[i] as string
      g.fillRect(px - r * 0.45, py - h + h * (0.15 + i * 0.28), r * 0.9, h * 0.12)
    }
    g.fillStyle = "rgba(255,255,255,0.95)"
    for (const [dx, rr] of [
      [-0.6, 0.45],
      [0, 0.6],
      [0.6, 0.45],
    ] as const) {
      ellipseAt(g, px + dx * r, py - r * 0.1 + Math.sin(time + dx) * 0.5, rr * r, rr * r * 0.55)
      g.fill()
    }
  }

  private piece(g: CanvasRenderingContext2D, scene: Scene, p: Piece): void {
    const { view } = scene
    const s = view.scale
    const big = p.k === STAR
    const [px, py] = project(view, p.x, p.y, p.z)
    const w = s * 0.62 * (big ? 1.55 : 1)
    if (p.z < 0.3) {
      const [sx, sy] = project(view, p.x, p.y)
      shadow(g, sx, sy, w * 0.5, 0.26)
    }
    if (big && p.z < 0.3) {
      // On the floor: a glow round it, so nobody misses it.
      const glow = g.createRadialGradient(px, py - w * 0.25, 0, px, py - w * 0.25, w * 1.2)
      glow.addColorStop(0, "rgba(255,240,150,0.65)")
      glow.addColorStop(1, "rgba(255,220,80,0)")
      g.fillStyle = glow
      g.fillRect(px - w * 1.2, py - w * 1.45, w * 2.4, w * 2.4)
    }
    if (p.z > 0.3 && !scene.calm && !big) {
      // In the air it tumbles.
      const a = (p.z * 1.7 + p.id) * (p.id % 2 ? 1 : -1)
      g.save()
      g.translate(px, py - w * 0.22)
      g.rotate(a)
      this.sprites.draw(g, p.k, 0, w * 0.22, w, this.ratio)
      g.restore()
    } else this.sprites.draw(g, p.k, px, py, w, this.ratio)
    if (p.k === GOLD || big) {
      g.fillStyle = "rgba(255,250,200,0.9)"
      const t = (p.id * 0.37 + scene.time / 0.6) % 1
      star(g, px + w * 0.35, py - w * 0.45 - t * 4, w * 0.12, w * 0.05)
      g.fill()
    }
  }

  private critter(g: CanvasRenderingContext2D, scene: Scene, c: Critter): void {
    const { view, state } = scene
    const v = this.vis[c.id] as Vis
    const s = view.scale
    const [px, floor] = project(view, c.x, c.y)
    const pop = v.pop > 0 ? 1 - Math.sin((v.pop / 0.35) * Math.PI) * 0.3 : 1
    const r = c.r * s * pop
    shadow(g, px, floor, r * 1.1, 0.3)
    // After the bell the winners hop and the rest sit, whoever they are.
    const over = this.over
    const won = over?.winners.has(c.id) ?? false
    const since = over ? scene.time - over.at : 0
    v.leap = won && !scene.calm ? r * 0.75 : 0
    v.hop = Math.abs(Math.sin(since * 6.5)) * v.leap
    const py = floor - v.hop
    const look = scene.looks[c.id] as Look
    const intent = scene.intents[c.id]
    const [fa, fb] = toAxes(view.turned, c.fx, c.fy)
    let lookX = fa
    let lookY = fb * 0.6 + 0.2
    if (intent && intent.target >= 0) {
      const t = state.cs[intent.target]
      if (t) {
        const [ta, tb] = toAxes(view.turned, t.x - c.x, t.y - c.y)
        const d = Math.hypot(ta, tb) || 1
        lookX = ta / d
        lookY = (tb / d) * 0.8
      }
    }
    const angry = c.boss && state.angry
    const mood: Pose["mood"] =
      over ? (won ? "proud" : "happy") : c.dizzy > 0 ? "dizzy" : v.oof > 0 ? "oof" : angry || c.charge > 0 || c.dash > 0 ? "fierce" : intent?.kind === "flee" ? "scared" : v.proud > 0 ? "proud" : intent?.kind === "hunt" ? "fierce" : "happy"
    const speed = over ? 0 : Math.hypot(c.vx, c.vy)
    const pose: Pose = {
      squash: v.squash - (c.dash > 0 ? 0.12 : 0) + (over && !won ? 0.3 * Math.min(1, since * 5) : 0),
      face: Math.max(-1, Math.min(1, fa)),
      lookX,
      lookY,
      mood,
      charge: c.charge > 0 ? Math.min(1, c.charge / CHARGE_FULL) : 0,
      step: v.step,
      stride: Math.min(1, speed / BASE_SPEED),
      blink: v.blink < 0,
      time: scene.time + c.id,
    }
    // A shiver while winding up (not with reduced motion).
    const shiver = c.charge > 0 && !scene.calm ? Math.sin(scene.time * 60) * Math.min(1, c.charge / CHARGE_FULL) * r * 0.05 : 0
    // A knock leans the whole critter over the way it came, then it rights itself.
    const knock = v.kt > 0 && !scene.calm ? Math.sin((v.kt / 0.5) * Math.PI) * v.kx * 0.42 : 0
    if (angry && !scene.calm) {
      // Big Wob, cross: a red glow and steam.
      const glow = g.createRadialGradient(px, py - r, r * 0.4, px, py - r, r * 2)
      glow.addColorStop(0, "rgba(255,60,40,0.4)")
      glow.addColorStop(1, "rgba(255,60,40,0)")
      g.fillStyle = glow
      g.fillRect(px - r * 2, py - r * 3, r * 4, r * 4)
    }
    g.save()
    g.translate(px + shiver, py)
    if (knock !== 0) g.rotate(knock)
    const tray = drawCritter(g, look, pose, 0, 0, r)
    this.tower(g, scene, c, v, tray.trayX, tray.trayY, r, px + shiver, py, knock)
    g.restore()
    if (angry && !scene.calm) {
      g.fillStyle = "rgba(255,255,255,0.7)"
      for (let i = 0; i < 2; i++) {
        const t = (scene.time * 1.2 + i * 0.5) % 1
        ellipseAt(g, px + (i ? 1 : -1) * r * (0.5 + t * 0.4), py - r * 2 - t * r * 1.2, r * (0.15 + t * 0.2), r * (0.12 + t * 0.15))
        g.fill()
      }
    }
    // Clank's shell, up while it winds: the tell that a bonk from the front comes back.
    if (c.trick && c.cast === "clank" && c.charge > 0) {
      const ang = Math.atan2(fb * TILT, fa)
      g.strokeStyle = "rgba(190,235,255,0.9)"
      g.lineWidth = Math.max(3, s * 0.12)
      g.beginPath()
      g.ellipse(px, py - r * 0.9, r * 1.35, r * 1.2, 0, ang - 1.1, ang + 1.1)
      g.stroke()
      g.strokeStyle = "rgba(255,255,255,0.9)"
      g.lineWidth = Math.max(1.5, s * 0.04)
      g.stroke()
    }
    // Snoot's swipe: its paws glow while it winds up.
    if (c.trick && c.cast === "snoot" && c.charge > 0) {
      g.fillStyle = "#fff3a0"
      for (let i = 0; i < 4; i++) {
        const a = scene.time * 9 + i * 1.57
        star(g, px + Math.cos(a) * r * 1.1, py - r * 1.2 + Math.sin(a) * r * 0.4, r * 0.16, r * 0.07)
        g.fill()
      }
    }
    if (hopping(c)) {
      g.fillStyle = "rgba(220,255,245,0.8)"
      for (let i = 0; i < 4; i++) {
        ellipseAt(g, px - Math.cos(i) * r * (0.6 + i * 0.3) * Math.sign(c.vx || 1), py - r * (0.3 + i * 0.25), r * 0.12, r * 0.12)
        g.fill()
      }
    }
    if (c.shield > 0) {
      g.globalAlpha = 0.35 + 0.15 * Math.sin(scene.time * 10)
      g.strokeStyle = "#bfe9ff"
      g.lineWidth = Math.max(2, s * 0.08)
      ellipseAt(g, px, py - r * 1.1, r * 1.6, r * 1.7)
      g.stroke()
      g.fillStyle = "rgba(190,230,255,0.25)"
      g.fill()
      g.globalAlpha = 1
    }
    if (c.dizzy > 0 && !over) {
      g.fillStyle = "#ffe14a"
      for (let i = 0; i < 3; i++) {
        const a = scene.time * 7 + (i * Math.PI * 2) / 3
        star(g, px + Math.cos(a) * r * 0.9, py - r * 2.1 + Math.sin(a) * r * 0.3, r * 0.2, r * 0.09)
        g.fill()
      }
    }
  }

  /**
   * The tower: big jellies set from tens at the bottom, small ones on top,
   * bending with the lean, whipping after a knock, jiggling after a grab.
   * Never taller than the room above it: a tower that would leave the screen
   * is pressed down to fit (its number says how tall it really is).
   */
  private tower(g: CanvasRenderingContext2D, scene: Scene, c: Critter, v: Vis, x: number, y: number, r: number, sx: number, sy: number, knock: number): void {
    const s = scene.view.scale
    const all = towerLayers(c.stack)
    // Jellies still flying over to this tower are not on it yet.
    const cut = c.stack.length - v.hold
    const layers: Layer[] = all.filter((l) => l.from < cut)
    const w = Math.max(10, r * 1.45)
    const heights = layers.map((l, j) => layerHeight(j, s, l.tier))
    let total = heights.reduce((a, b) => a + b, 0)
    // Room above the tray, below the HUD, for the tower and its number (and the leader's crown).
    const size = Math.max(11, Math.min(20, s * 0.42))
    const room = sy + y - (scene.ceiling + size * 3.2)
    const fit = total > room && room > 0 ? Math.max(0.25, room / total) : 1
    total *= fit
    const [la] = toAxes(scene.view.turned, c.lx, c.ly)
    const bend = Math.max(-1.5, Math.min(1.5, la * 1.5 + v.bend * 0.12))
    let h = 0
    let topX = x
    for (let j = 0; j < layers.length; j++) {
      const l = layers[j] as Layer
      const t = total > 0 ? h / total : 0
      const off = bend * total * t * t
      const jig = scene.calm ? 0 : v.wob * Math.sin(scene.time * 17 - j * 0.55) * 0.12
      // The newest big one pops as it sets.
      const set = l.tier > 0 && j === layers.findLastIndex((q) => q.tier > 0) && v.set > 0 ? 1 + Math.sin((v.set / 0.45) * Math.PI) * 0.18 : 1
      this.sprites.draw(g, l.k, x + off, y - h + 2, layerWidth(l.tier, w) * set, this.ratio, 1 + jig, (1 - jig * 0.6) * fit * set, l.tier)
      h += (heights[j] as number) * fit
      topX = x + bend * total * (h / Math.max(1, total)) ** 2
    }
    const look = scene.looks[c.id] as Look
    if (look.cast === "you" && look.topper && look.topper !== "none") drawTopper(g, look.topper, topX, y - h + 2, w, scene.time)
    // Where the top is on screen (the transform is a translate and a small turn), for the number and the flyers.
    const cos = Math.cos(knock)
    const sin = Math.sin(knock)
    const lx = topX
    const ly = y - h
    v.topX = sx + lx * cos - ly * sin
    v.topY = sy + lx * sin + ly * cos
    v.topZ = Math.max(0.8, (sy - v.topY) / (s * 0.92))
    v.badgeX = v.topX
    v.badgeY = Math.max(v.topY - size * 1.05, scene.ceiling + size * 2.4)
  }

  private drawFlyers(g: CanvasRenderingContext2D, scene: Scene): void {
    const { view, state } = scene
    const s = view.scale
    const keep: Flyer[] = []
    for (const f of this.flyers) {
      f.t += scene.dt
      const to = state.cs[f.to]
      const vt = this.vis[f.to]
      if (!to || !vt || !inPlay(to)) {
        if (vt) vt.hold = Math.max(0, vt.hold - 1)
        continue
      }
      const p = Math.max(0, Math.min(1, f.t / f.dur))
      if (p >= 1) {
        vt.hold = Math.max(0, vt.hold - 1)
        vt.wob = Math.min(1.4, vt.wob + 0.2)
        vt.squash = Math.min(0.3, vt.squash + 0.05)
        continue
      }
      keep.push(f)
      if (f.t < 0) continue
      const [ax, ay] = project(view, f.x, f.y, f.z)
      const bx = vt.topX
      const by = vt.topY
      const e = p * p * (3 - 2 * p)
      const px = ax + (bx - ax) * e
      const py = ay + (by - ay) * e - Math.sin(p * Math.PI) * s * 1.6
      const w = Math.max(10, to.r * s * 1.45)
      g.save()
      g.translate(px, py)
      g.rotate(scene.calm ? 0 : f.spin * p)
      this.sprites.draw(g, f.k, 0, w * 0.22, w, this.ratio)
      g.restore()
    }
    this.flyers = keep
  }

  /** Over the edge: a tumble out, a splash (or a poof of cloud), then a bob in a rubber ring. */
  private faller(g: CanvasRenderingContext2D, scene: Scene, f: Faller): void {
    const { view } = scene
    const s = view.scale
    f.t += scene.dt
    const T1 = 0.55
    const r = f.r * s
    const fx = this.fx
    const pose = (mood: Pose["mood"], t: number): Pose => ({ squash: 0, face: 0, lookX: 0, lookY: -0.4, mood, charge: 0, step: t * 30, stride: 1, blink: false, time: scene.time })
    if (f.t < T1) {
      const p = f.t / T1
      const x = f.x + f.nx * p * 1.8
      const y = f.y + f.ny * p * 1.8
      const z = 2.4 * p * (1 - p) * 2 - (f.edge === "cloud" ? p * p * 2.5 : 0)
      const [px, py] = project(view, x, y, z)
      g.save()
      g.translate(px, py)
      g.rotate((scene.calm ? 0 : 1) * p * 2.4 * (f.nx >= 0 ? 1 : -1))
      if (f.edge === "cloud") g.globalAlpha = 1 - p * 0.6
      drawCritter(g, f.look, pose("oof", f.t), 0, 0, r * (f.edge === "cloud" ? 1 - p * 0.4 : 1))
      g.restore()
      return
    }
    const ex = f.x + f.nx * 1.8
    const ey = f.y + f.ny * 1.8
    const [px, py] = project(view, ex, ey)
    if (!f.splashed) {
      f.splashed = true
      if (fx) {
        if (f.edge === "water") {
          fx.burst("drop", ex, ey, 0.2, 30, ["#bfe6ff", "#ffffff", "#5fb6ff"], 4.5, 7.5)
          fx.ring(ex, ey, 0.4, 5, "#ffffff", 0.7, 3)
          fx.ring(ex, ey, 0.2, 3, "#bfe6ff", 1, 2)
          fx.word(words.draw("splash"), ex, ey, 1.8, "#ffffff", true, 1.1)
        } else {
          fx.burst("dust", ex, ey, -0.5, 16, ["#ffffff", "#e6eeff"], 3, 1)
          fx.word(words.draw("fall"), ex, ey, 1.2, "#ffffff", true, 1)
        }
      }
      this.crowd?.react(ex, ey, 1, 10)
    }
    if (f.edge !== "water") {
      if (f.t > T1 + 0.2) this.fallers = this.fallers.filter((q) => q !== f)
      return
    }
    // Bobbing in a rubber ring, arms waving, then down with a blub.
    const T2 = T1 + 1.25
    const sink = f.t > T2 ? Math.min(1, (f.t - T2) / 0.35) : 0
    if (sink >= 1) {
      fx?.burst("drop", ex, ey, 0.1, 5, ["#ffffff", "#bfe6ff"], 1, 2)
      this.fallers = this.fallers.filter((q) => q !== f)
      return
    }
    const bob = scene.calm ? 0 : Math.sin(f.t * 7) * r * 0.08
    const water = py
    g.save()
    g.beginPath()
    g.rect(px - r * 3, water - r * 4, r * 6, r * 4 - r * 0.15)
    g.clip()
    drawCritter(g, f.look, pose("oof", f.t), px, water + r * 0.9 + bob + sink * r * 1.6, r, false)
    g.restore()
    if (!scene.calm && sink === 0) {
      // Arms waving.
      const c = colorsOf(f.look)
      g.strokeStyle = c.dark
      g.lineWidth = Math.max(2, r * 0.18)
      const wave = Math.sin(f.t * 16) * r * 0.3
      g.beginPath()
      g.moveTo(px - r * 0.7, water - r * 0.1 + bob)
      g.lineTo(px - r * 1.2, water - r * 0.9 + wave + bob)
      g.moveTo(px + r * 0.7, water - r * 0.1 + bob)
      g.lineTo(px + r * 1.2, water - r * 0.9 - wave + bob)
      g.stroke()
    }
    // The ring, striped.
    const rr = r * 1.15
    g.lineWidth = Math.max(3, r * 0.32)
    g.strokeStyle = "#ffffff"
    ellipseAt(g, px, water + bob * 0.5, rr, rr * 0.38)
    g.stroke()
    g.strokeStyle = "#ff4f5e"
    g.setLineDash([rr * 0.5, rr * 0.5])
    g.stroke()
    g.setLineDash([])
  }

  private spoon(g: CanvasRenderingContext2D, view: View, state: State, arena: Arena): void {
    const s = view.scale
    const a = state.spoon.a + (state.spoon.shake > 0 ? Math.sin(state.tick * 1.3) * 0.05 : 0)
    const L = arena.spoon
    const ux = Math.cos(a)
    const uy = Math.sin(a)
    const [p0x, p0y] = project(view, -ux * L, -uy * L, 0.35)
    const [p1x, p1y] = project(view, ux * L, uy * L, 0.35)
    const [c0x, c0y] = project(view, -ux * L, -uy * L)
    const [c1x, c1y] = project(view, ux * L, uy * L)
    g.strokeStyle = "rgba(60,30,10,0.25)"
    g.lineWidth = s * 0.55
    g.beginPath()
    g.moveTo(c0x, c0y)
    g.lineTo(c1x, c1y)
    g.stroke()
    g.strokeStyle = "#6e4320"
    g.lineWidth = s * 0.5
    g.beginPath()
    g.moveTo(p0x, p0y)
    g.lineTo(p1x, p1y)
    g.stroke()
    g.strokeStyle = "#c98d52"
    g.lineWidth = s * 0.36
    g.stroke()
    // The bowls at both ends, dripping jam.
    for (const [bx, by] of [
      [p0x, p0y],
      [p1x, p1y],
    ] as const) {
      g.fillStyle = "#c98d52"
      ellipseAt(g, bx, by, s * 0.5, s * 0.36)
      g.fill()
      g.strokeStyle = "#6e4320"
      g.lineWidth = Math.max(1.5, s * 0.06)
      g.stroke()
      g.fillStyle = "#e2475f"
      ellipseAt(g, bx, by - s * 0.04, s * 0.3, s * 0.2)
      g.fill()
    }
    const [mx, my] = project(view, 0, 0, 0.5)
    g.fillStyle = "#6e4320"
    ellipseAt(g, mx, my, s * 0.3, s * 0.22)
    g.fill()
    if (state.spoon.shake > 0) {
      g.fillStyle = "#ffffff"
      g.font = `900 ${Math.max(14, s * 0.6)}px system-ui, sans-serif`
      g.textAlign = "center"
      g.fillText("↺", mx, my - s * 0.8)
    }
  }

  // ─── Over everyone's heads ─────────────────────────────────────────────────

  private overheads(g: CanvasRenderingContext2D, scene: Scene): void {
    const { state, view } = scene
    const s = view.scale
    const top = standings(state)[0]
    const lead = top && score(top) > 0 && state.cs.filter((c) => score(c) === score(top)).length === 1 ? top.id : -1
    g.textAlign = "center"
    g.textBaseline = "middle"
    this.badges = []
    this.label = null
    for (const c of state.cs) {
      if (!inPlay(c)) continue
      const [px, py] = project(view, c.x, c.y)
      const r = c.r * s
      const v = this.vis[c.id] as Vis
      const n = score(c)
      const mine = c.id === scene.child && scene.hasChild
      const leading = this.over ? this.over.winners.has(c.id) : c.id === lead
      const size = Math.max(11, Math.min(20, s * 0.42)) * (mine ? 1.15 : 1) * (leading ? 1.12 : 1)
      const bx = v.badgeX
      const by = v.badgeY
      if (n > 0 || mine || leading) {
        const text = String(n)
        g.font = `900 ${size}px system-ui, sans-serif`
        const tw = g.measureText(text).width + size * 0.8
        g.fillStyle = leading ? "#ffe680" : mine ? "#fff6c9" : "rgba(255,255,255,0.92)"
        g.strokeStyle = leading ? "#a87800" : mine ? "#e0a400" : colorsOf(scene.looks[c.id] as Look).dark
        g.lineWidth = mine || leading ? 2.5 : 1.5
        g.beginPath()
        g.roundRect(bx - tw / 2, by - size * 0.72, tw, size * 1.44, size * 0.72)
        g.fill()
        g.stroke()
        g.fillStyle = "#2a1f3d"
        g.fillText(text, bx, by + 1)
        if (leading) {
          // The crown floats over the leader; after the bell it is the winner's, and grows.
          const cw = size * (this.over ? 2.3 : 1.6)
          const cy = by - size * (this.over ? 1.55 : 1.35) + (scene.calm ? 0 : Math.sin(scene.time * 4) * 2)
          this.crown(g, bx, cy, cw)
        }
        if (mine || (this.over && leading)) this.badges.push({ left: bx - tw / 2 - 2, right: bx + tw / 2 + 2, top: by - size * (leading ? (this.over ? 2.4 : 1.95) : 0.8) - 2 + v.hop - v.leap, bottom: by + size * 0.8 + v.hop })
      }
      if (this.over) continue
      // A bot that has just picked its target says so.
      const intent = scene.intents[c.id]
      if (intent?.fresh && intent.kind === "hunt" && !scene.calm) {
        const ex = px + r * 1.1
        const ey = py - r * 2.4
        const size2 = Math.max(12, s * 0.45)
        g.fillStyle = intent.target === scene.child && scene.hasChild ? "#ff4d5e" : "#ff9a2e"
        ellipseAt(g, ex, ey, size2 * 0.55, size2 * 0.6)
        g.fill()
        g.fillStyle = "#ffffff"
        g.font = `900 ${size2}px system-ui, sans-serif`
        g.fillText("!", ex, ey + 1)
      }
      // One under the strip or out of view is named by its face at the edge (`pointers`), not twice.
      if (scene.names && c.cast !== "you" && py > scene.ceiling) {
        const name = RIVALS[c.cast as keyof typeof RIVALS]?.name ?? ""
        const size3 = Math.max(12, Math.min(17, s * 0.42))
        g.font = `800 ${size3}px system-ui, sans-serif`
        const tw = g.measureText(name).width + size3
        const ny = py + r * 0.55 + size3 * 0.7
        g.fillStyle = "rgba(30,20,50,0.75)"
        g.beginPath()
        g.roundRect(px - tw / 2, ny - size3 * 0.65, tw, size3 * 1.3, size3 * 0.65)
        g.fill()
        g.fillStyle = "#ffffff"
        g.fillText(name, px, ny + 1)
      }
      if (scene.names && c.id === scene.child && scene.hasChild) {
        const size3 = Math.max(12, Math.min(17, s * 0.42))
        g.font = `900 ${size3}px system-ui, sans-serif`
        const ny = py + r * 0.55 + size3 * 0.7
        const tw = g.measureText("You").width + size3
        const b = scene.button
        const under = b !== null && px + tw / 2 + 4 > b.left && px - tw / 2 < b.right && ny + size3 > b.top
        const nx = under ? b.left - tw / 2 - 4 : px
        this.label = { left: nx - tw / 2, right: nx + tw / 2, top: ny - size3 * 0.65, bottom: ny + size3 * 0.65 }
        g.fillStyle = "#ffd22e"
        g.beginPath()
        g.roundRect(nx - tw / 2, ny - size3 * 0.65, tw, size3 * 1.3, size3 * 0.65)
        g.fill()
        g.fillStyle = "#3a2600"
        g.fillText("You", nx, ny + 1)
      }
    }
  }

  private crown(g: CanvasRenderingContext2D, bx: number, cy: number, cw: number): void {
    g.fillStyle = "#ffd22e"
    g.beginPath()
    g.moveTo(bx - cw / 2, cy + cw * 0.25)
    g.lineTo(bx - cw / 2, cy - cw * 0.15)
    g.lineTo(bx - cw / 4, cy + cw * 0.05)
    g.lineTo(bx, cy - cw * 0.3)
    g.lineTo(bx + cw / 4, cy + cw * 0.05)
    g.lineTo(bx + cw / 2, cy - cw * 0.15)
    g.lineTo(bx + cw / 2, cy + cw * 0.25)
    g.closePath()
    g.fill()
    g.strokeStyle = "#a87800"
    g.lineWidth = 1.5
    g.stroke()
  }

  /** Faces at the screen's edge for critters out of view, pointing the way; the leader's wears its crown. */
  private pointers(g: CanvasRenderingContext2D, scene: Scene, lead: number): void {
    const { state, view } = scene
    const pad = 24
    const put: [number, number][] = []
    for (const c of state.cs) {
      if (!inPlay(c) || c.id === scene.child) continue
      const [px, py] = project(view, c.x, c.y, 0.6)
      // Its feet in view (its name and number with them): no need to point at it.
      const feet = project(view, c.x, c.y)[1]
      if (px > 0 && px < view.width && feet > scene.ceiling && py < view.height) continue
      let x = Math.max(pad, Math.min(view.width - pad, px))
      let y = Math.max(scene.ceiling + pad + 6, Math.min(view.height - pad, py))
      // Two the same way stand side by side, along the edge they are on.
      const side = x <= pad || x >= view.width - pad
      for (let tries = 0; tries < 6 && put.some(([qx, qy]) => Math.hypot(qx - x, qy - y) < 29); tries++) {
        if (side) y = y > view.height / 2 ? y - 15 : y + 15
        else x = x > view.width / 2 ? x - 15 : x + 15
      }
      put.push([x, y])
      const ang = Math.atan2(py - y, px - x)
      const col = colorsOf(scene.looks[c.id] as Look)
      const r = 13
      g.fillStyle = col.dark
      g.beginPath()
      g.moveTo(x + Math.cos(ang) * (r + 9), y + Math.sin(ang) * (r + 9))
      g.lineTo(x + Math.cos(ang + 0.6) * r, y + Math.sin(ang + 0.6) * r)
      g.lineTo(x + Math.cos(ang - 0.6) * r, y + Math.sin(ang - 0.6) * r)
      g.closePath()
      g.fill()
      g.fillStyle = col.body
      ellipseAt(g, x, y, r, r)
      g.fill()
      g.lineWidth = 2
      g.strokeStyle = col.dark
      g.stroke()
      g.fillStyle = "#1d1430"
      ellipseAt(g, x - r * 0.32, y - r * 0.05, r * 0.16, r * 0.2)
      g.fill()
      ellipseAt(g, x + r * 0.32, y - r * 0.05, r * 0.16, r * 0.2)
      g.fill()
      if (c.id === lead) {
        g.fillStyle = "#ffd22e"
        star(g, x, y - r - 3, 7, 3.5, 5)
        g.fill()
      }
      if (scene.names && c.cast !== "you") {
        // The count-in is where names are told: one out of view has it by its face.
        const name = RIVALS[c.cast].name
        g.font = "800 12px system-ui, sans-serif"
        g.textAlign = "center"
        g.textBaseline = "middle"
        const tw = g.measureText(name).width + 12
        const nx = Math.max(tw / 2 + 4, Math.min(view.width - tw / 2 - 4, x))
        g.fillStyle = "rgba(30,20,50,0.75)"
        g.beginPath()
        g.roundRect(nx - tw / 2, y + r + 4, tw, 16, 8)
        g.fill()
        g.fillStyle = "#ffffff"
        g.fillText(name, nx, y + r + 12.5)
      }
    }
  }
}
