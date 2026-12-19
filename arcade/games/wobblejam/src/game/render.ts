// One frame of the arena, from the round's state. Reads the state and the
// bots' intents; keeps its own memory of how each critter looks (a jiggle,
// a stride, a blink) and never writes the round.

import { type Arena, ARENAS, edgeDistance } from "../sim/arenas.ts"
import { dashRange, type Intent } from "../sim/bots.ts"
import { RIVALS } from "../sim/cast.ts"
import { BASE_SPEED, CHARGE_FULL, type Critter, GOLD, inPlay, type Piece, score, type State, standings } from "../sim/sim.ts"
import { colorsOf, drawCritter, drawTopper, JellySprites, layerHeight, type Look, type Pose, shadow, star } from "./art.ts"
import type { Fx } from "./fx.ts"
import { drawFloor, type Floor, makeFloor, outline } from "./scenery.ts"
import { ellipseAt } from "./theme.ts"
import { project, TILT, toAxes, type View } from "./view.ts"

type Vis = { step: number; wob: number; squash: number; oof: number; proud: number; blink: number; seen: number; pop: number; lastN: number; tilt: number }

export type Scene = {
  readonly state: State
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
}

export class Renderer {
  private floor: Floor | null = null
  private readonly sprites = new JellySprites()
  private vis: Vis[] = []
  ratio = 1

  reset(): void {
    this.vis = []
  }

  /** A jiggle on a critter's tower (a bonk taken, a jelly grabbed). */
  shake(id: number, amount: number, mood?: "oof" | "proud"): void {
    const v = this.vis[id]
    if (!v) return
    v.wob = Math.min(1.4, v.wob + amount)
    if (mood === "oof") v.oof = 0.7
    if (mood === "proud") v.proud = 0.6
    v.squash = Math.min(0.35, v.squash + amount * 0.2)
  }

  pop(id: number): void {
    const v = this.vis[id]
    if (v) v.pop = 0.35
  }

  private floorFor(arena: Arena, view: View): Floor {
    const f = this.floor
    if (f && f.id === arena.id && f.scale === view.scale && f.turned === view.turned && f.ratio >= Math.min(this.ratio, f.ratio)) return f
    this.floor = makeFloor(arena, view.scale, view.turned, this.ratio)
    return this.floor
  }

  draw(g: CanvasRenderingContext2D, scene: Scene, fx: Fx): void {
    const { state, view } = scene
    const arena = ARENAS[state.cfg.arena]
    while (this.vis.length < state.cs.length) this.vis.push({ step: 0, wob: 0, squash: 0, oof: 0, proud: 0, blink: 2 + this.vis.length * 0.7, seen: 0, pop: 0, lastN: 0, tilt: 0 })
    for (const c of state.cs) this.animate(c, scene)

    drawFloor(g, this.floorFor(arena, view), view)
    this.floorLife(g, scene, arena)
    fx.drawFloor(g, view)

    // Everything that stands, back to front.
    type Item = { depth: number; draw: () => void }
    const items: Item[] = []
    const depth = (x: number, y: number) => toAxes(view.turned, x, y)[1]
    for (const o of arena.obstacles) items.push({ depth: depth(o.x, o.y), draw: () => this.obstacle(g, view, o, scene.time) })
    for (const p of state.ps) if (p.wash === 0) items.push({ depth: depth(p.x, p.y), draw: () => this.piece(g, view, p) })
    for (const c of state.cs) if (inPlay(c)) items.push({ depth: depth(c.x, c.y) + 0.01, draw: () => this.critter(g, scene, c) })
    items.sort((a, b) => a.depth - b.depth)
    for (const it of items) it.draw()

    if (arena.spoon > 0) this.spoon(g, view, state, arena)
    this.overheads(g, scene)
    fx.drawAir(g, view)
    if (scene.hasChild) this.pointers(g, scene)
  }

  private animate(c: Critter, scene: Scene): void {
    const v = this.vis[c.id] as Vis
    const dt = scene.dt
    const speed = Math.hypot(c.vx, c.vy)
    v.step += speed * dt * 2.6
    v.wob = Math.max(0, v.wob - dt * 1.6)
    v.squash = Math.max(0, v.squash - dt * 1.8)
    v.oof = Math.max(0, v.oof - dt)
    v.proud = Math.max(0, v.proud - dt)
    v.pop = Math.max(0, v.pop - dt)
    v.blink -= dt
    if (v.blink < -0.12) v.blink = 2 + ((c.id * 1.37 + scene.time) % 2.5)
    if (c.stack.length > v.lastN) {
      v.wob = Math.min(1.2, v.wob + 0.25)
      v.squash = Math.min(0.3, v.squash + 0.08)
    }
    v.lastN = c.stack.length
  }

  // ─── The floor's own life ──────────────────────────────────────────────────

  private floorLife(g: CanvasRenderingContext2D, scene: Scene, arena: Arena): void {
    const { state, view, time } = scene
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
    if (state.cfg.mode === "splash" && state.shrink < 0.999) {
      // The edge closing in: the floor beyond it fades to water or cloud.
      const pts = outline(arena, 0, state.shrink, 96)
      g.save()
      g.beginPath()
      g.rect(0, 0, view.width, view.height)
      pts.forEach(([x, y], i) => {
        const [px, py] = project(view, x, y)
        if (i === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      })
      g.closePath()
      g.fillStyle = arena.edge === "cloud" ? "rgba(150,200,255,0.55)" : "rgba(40,120,200,0.55)"
      g.fill("evenodd")
      g.restore()
      g.setLineDash([s * 0.3, s * 0.2])
      g.lineDashOffset = -time * s
      g.strokeStyle = "rgba(255,255,255,0.9)"
      g.lineWidth = Math.max(2, s * 0.08)
      g.beginPath()
      pts.forEach(([x, y], i) => {
        const [px, py] = project(view, x, y)
        if (i === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      })
      g.closePath()
      g.stroke()
      g.setLineDash([])
    }
    for (const belt of arena.belts) {
      // Chevrons riding along.
      const n = Math.round(belt.w / 1.2)
      const dir = Math.sign(belt.vx) || 1
      const shift = ((time * Math.abs(belt.vx)) % 1.2) * dir
      g.strokeStyle = "rgba(255,210,70,0.75)"
      g.lineWidth = Math.max(2, s * 0.1)
      for (let i = 0; i < n; i++) {
        const x = belt.x - belt.w / 2 + 0.6 + i * 1.2 + shift
        if (Math.abs(x - belt.x) > belt.w / 2 - 0.3) continue
        const [p0x, p0y] = project(view, x - dir * 0.25, belt.y - belt.d * 0.3)
        const [p1x, p1y] = project(view, x + dir * 0.2, belt.y)
        const [p2x, p2y] = project(view, x - dir * 0.25, belt.y + belt.d * 0.3)
        g.beginPath()
        g.moveTo(p0x, p0y)
        g.lineTo(p1x, p1y)
        g.lineTo(p2x, p2y)
        g.stroke()
      }
    }
    if (arena.wind && state.wind.phase > 0) {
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
      const t = Math.min(1, p.z / 7)
      g.fillStyle = `rgba(20,30,40,${0.28 - t * 0.18})`
      ellipseAt(g, px, py, s * (0.22 + t * 0.2), s * (0.22 + t * 0.2) * TILT)
      g.fill()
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
        const rr = (c.r + 3.6) * s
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

  // ─── Things that stand ─────────────────────────────────────────────────────

  private obstacle(g: CanvasRenderingContext2D, view: View, o: Arena["obstacles"][number], time: number): void {
    const s = view.scale
    const [px, py] = project(view, o.x, o.y)
    const r = o.r * s
    shadow(g, px, py + r * 0.15, r * 1.05, 0.25)
    if (o.kind === "stump") {
      const h = s * 0.55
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
    const bounce = 1 + Math.sin(time * 3 + o.x) * 0.03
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
    g.ellipse(px, capY, r * 1.05 * bounce, r * 0.78 / bounce, 0, Math.PI, 0)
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

  private piece(g: CanvasRenderingContext2D, view: View, p: Piece): void {
    const s = view.scale
    const [px, py] = project(view, p.x, p.y, p.z)
    const w = s * 0.62
    if (p.z < 0.3) {
      const [sx, sy] = project(view, p.x, p.y)
      shadow(g, sx, sy, w * 0.5, 0.2)
    }
    this.sprites.draw(g, p.k, px, py, w, this.ratio)
    if (p.k === GOLD) {
      g.fillStyle = "rgba(255,250,200,0.9)"
      const t = (p.id * 0.37 + performance.now() / 600) % 1
      star(g, px + w * 0.35, py - w * 0.45 - t * 4, w * 0.12, w * 0.05)
      g.fill()
    }
  }

  private critter(g: CanvasRenderingContext2D, scene: Scene, c: Critter): void {
    const { view, state } = scene
    const v = this.vis[c.id] as Vis
    const s = view.scale
    const [px, py] = project(view, c.x, c.y)
    const pop = v.pop > 0 ? 1 - Math.sin((v.pop / 0.35) * Math.PI) * 0.3 : 1
    const r = c.r * s * pop
    shadow(g, px, py, r * 1.05)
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
    const mood: Pose["mood"] =
      c.dizzy > 0 ? "dizzy" : v.oof > 0 ? "oof" : c.charge > 0 || c.dash > 0 ? "fierce" : intent?.kind === "flee" ? "scared" : v.proud > 0 ? "proud" : intent?.kind === "hunt" ? "fierce" : "happy"
    const speed = Math.hypot(c.vx, c.vy)
    const pose: Pose = {
      squash: v.squash - (c.dash > 0 ? 0.12 : 0),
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
    const tray = drawCritter(g, look, pose, px + shiver, py, r)
    this.tower(g, scene, c, v, tray.trayX, tray.trayY, r)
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
    if (c.dizzy > 0) {
      g.fillStyle = "#ffe14a"
      for (let i = 0; i < 3; i++) {
        const a = scene.time * 7 + (i * Math.PI * 2) / 3
        star(g, px + Math.cos(a) * r * 0.9, py - r * 2.1 + Math.sin(a) * r * 0.3, r * 0.2, r * 0.09)
        g.fill()
      }
    }
  }

  /** The tower: jellies stacked on the tray, bending with the lean, jiggling after a knock. */
  private tower(g: CanvasRenderingContext2D, scene: Scene, c: Critter, v: Vis, x: number, y: number, r: number): void {
    const n = c.stack.length
    const s = scene.view.scale
    const w = Math.max(10, r * 1.45)
    const [la] = toAxes(scene.view.turned, c.lx, c.ly)
    let h = 0
    let total = 0
    for (let i = 0; i < n; i++) total += layerHeight(i, s)
    const bend = Math.max(-1.2, Math.min(1.2, la * 1.5))
    let topX = x
    for (let i = 0; i < n; i++) {
      const t = total > 0 ? h / total : 0
      const off = bend * total * t * t
      const jig = scene.calm ? 0 : v.wob * Math.sin(scene.time * 17 - i * 0.55) * 0.12
      const k = c.stack[i] as number
      this.sprites.draw(g, k, x + off, y - h + 2, w, this.ratio, 1 + jig, 1 - jig * 0.6)
      h += layerHeight(i, s)
      topX = x + bend * total * (h / Math.max(1, total)) ** 2
    }
    const look = scene.looks[c.id] as Look
    if (look.cast === "you" && look.topper && look.topper !== "none") drawTopper(g, look.topper, topX, y - h + 2, w, scene.time)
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
    for (const c of state.cs) {
      if (!inPlay(c)) continue
      const [px, py] = project(view, c.x, c.y)
      const r = c.r * s
      let h = r * 2.35
      for (let i = 0; i < c.stack.length; i++) h += layerHeight(i, s)
      const v = this.vis[c.id] as Vis
      const [la] = toAxes(view.turned, c.lx, c.ly)
      const bx = px + Math.max(-1.2, Math.min(1.2, la * 1.5)) * (h - r * 2.35)
      const n = score(c)
      const mine = c.id === scene.child && scene.hasChild
      const size = Math.max(11, Math.min(18, s * 0.42)) * (mine ? 1.15 : 1)
      // A tower taller than the screen keeps its number in sight, below the HUD (and the crown above it).
      const by = Math.max(py - h - s * 0.32, scene.ceiling + size * (c.id === lead ? 2.4 : 1))
      if (n > 0 || mine) {
        const text = String(n)
        g.font = `900 ${size}px system-ui, sans-serif`
        const tw = g.measureText(text).width + size * 0.8
        g.fillStyle = mine ? "#fff6c9" : "rgba(255,255,255,0.92)"
        g.strokeStyle = mine ? "#e0a400" : colorsOf(scene.looks[c.id] as Look).dark
        g.lineWidth = mine ? 2.5 : 1.5
        g.beginPath()
        g.roundRect(bx - tw / 2, by - size * 0.72, tw, size * 1.44, size * 0.72)
        g.fill()
        g.stroke()
        g.fillStyle = "#2a1f3d"
        g.fillText(text, bx, by + 1)
        if (c.id === lead) {
          // The crown floats over the leader.
          const cy = by - size * 1.35 + Math.sin(scene.time * 4) * 2
          const cw = size * 1.5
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
      }
      // A bot that has just picked its target says so.
      const intent = scene.intents[c.id]
      if (intent?.fresh && intent.kind === "hunt" && !scene.calm) {
        const ex = px + r * 1.1
        const ey = py - r * 2.4
        const size = Math.max(12, s * 0.45)
        g.fillStyle = intent.target === scene.child && scene.hasChild ? "#ff4d5e" : "#ff9a2e"
        ellipseAt(g, ex, ey, size * 0.55, size * 0.6)
        g.fill()
        g.fillStyle = "#ffffff"
        g.font = `900 ${size}px system-ui, sans-serif`
        g.fillText("!", ex, ey + 1)
      }
      if (scene.names && c.cast !== "you") {
        const name = RIVALS[c.cast as keyof typeof RIVALS]?.name ?? ""
        const size = Math.max(12, Math.min(17, s * 0.42))
        g.font = `800 ${size}px system-ui, sans-serif`
        const tw = g.measureText(name).width + size
        const ny = py + r * 0.55 + size * 0.7
        g.fillStyle = "rgba(30,20,50,0.75)"
        g.beginPath()
        g.roundRect(px - tw / 2, ny - size * 0.65, tw, size * 1.3, size * 0.65)
        g.fill()
        g.fillStyle = "#ffffff"
        g.fillText(name, px, ny + 1)
      }
      if (scene.names && c.id === scene.child && scene.hasChild) {
        const size = Math.max(12, Math.min(17, s * 0.42))
        g.font = `900 ${size}px system-ui, sans-serif`
        const ny = py + r * 0.55 + size * 0.7
        const tw = g.measureText("You").width + size
        g.fillStyle = "#ffd22e"
        g.beginPath()
        g.roundRect(px - tw / 2, ny - size * 0.65, tw, size * 1.3, size * 0.65)
        g.fill()
        g.fillStyle = "#3a2600"
        g.fillText("You", px, ny + 1)
      }
      void v
    }
  }

  /** Arrows at the screen's edge for critters out of view, and for the child when hidden. */
  private pointers(g: CanvasRenderingContext2D, scene: Scene): void {
    const { state, view } = scene
    const pad = 22
    for (const c of state.cs) {
      if (!inPlay(c) || c.id === scene.child) continue
      const [px, py] = project(view, c.x, c.y, 0.6)
      if (px > 0 && px < view.width && py > 0 && py < view.height) continue
      const x = Math.max(pad, Math.min(view.width - pad, px))
      const y = Math.max(pad + 50, Math.min(view.height - pad, py))
      const ang = Math.atan2(py - y, px - x)
      const col = colorsOf(scene.looks[c.id] as Look)
      g.fillStyle = col.body
      g.strokeStyle = col.dark
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(x + Math.cos(ang) * 14, y + Math.sin(ang) * 14)
      g.lineTo(x + Math.cos(ang + 2.5) * 10, y + Math.sin(ang + 2.5) * 10)
      g.lineTo(x + Math.cos(ang - 2.5) * 10, y + Math.sin(ang - 2.5) * 10)
      g.closePath()
      g.fill()
      g.stroke()
    }
    void edgeDistance
  }
}
