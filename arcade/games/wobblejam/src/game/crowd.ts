// The life round the edge of an arena, drawn only: tiny spectators who jump
// at a bonk, gasp at a pin and cheer the leader; bunting on posts; what moves
// in the air (butterflies, petals, snow, cloud wisps, steam); fish under the
// pond's water; and night, with lanterns and fireflies. Nothing here touches
// the round, and nothing moves when motion is reduced.

import type { Arena } from "../sim/arenas.ts"
import { shadow } from "./art.ts"
import { outline } from "./scenery.ts"
import { ellipseAt } from "./theme.ts"
import { project, TILT, toAxes, type View } from "./view.ts"

type Fan = { x: number; y: number; body: string; dark: string; ph: number; ears: boolean; z: number; vz: number; cheer: number; size: number }
type Mote = { x: number; y: number; z: number; ph: number; speed: number }

const FANS = ["#b98258", "#5fe0c0", "#9a6cf0", "#7fb2e8", "#ff8a3d", "#86d45a", "#f08ab4", "#ffd04a", "#ff6f6f", "#c9b8ff", "#74e2bf", "#ffffff"]
const DARKS: Record<string, string> = {
  "#b98258": "#4a2a14",
  "#5fe0c0": "#0c4a42",
  "#9a6cf0": "#2a1660",
  "#7fb2e8": "#1a2f4a",
  "#ff8a3d": "#4a1a04",
  "#86d45a": "#1e4a10",
  "#f08ab4": "#4a1430",
  "#ffd04a": "#6a4a04",
  "#ff6f6f": "#4a0c18",
  "#c9b8ff": "#2c1a66",
  "#74e2bf": "#0c4a3a",
  "#ffffff": "#5a6070",
}

function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export class Crowd {
  readonly arena: Arena
  private fans: Fan[] = []
  private posts: [number, number][] = []
  private motes: Mote[] = []
  private fish: { a: number; r: number; speed: number; size: number }[] = []
  private night: HTMLCanvasElement | null = null
  private rand: () => number

  constructor(arena: Arena, dense = true) {
    this.arena = arena
    this.rand = seeded(arena.w * 1000 + arena.d * 7 + arena.obstacles.length)
    const r = this.rand
    // Two loose rows of fans just outside the edge, with gaps.
    const wall = arena.edge === "wall"
    for (const [pad, step] of [
      [wall ? 1.45 : 1.6, 1.05],
      [wall ? 2.35 : 2.6, 1.25],
    ] as const) {
      const pts = outline(arena, pad, 1, 200)
      let along = r() * step
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1] as [number, number]
        const [bx, by] = pts[i] as [number, number]
        const seg = Math.hypot(bx - ax, by - ay)
        along -= seg
        if (along > 0) continue
        along = step * (0.7 + r() * 0.8)
        if (r() < (dense ? 0.28 : 0.55)) continue
        const body = FANS[Math.floor(r() * FANS.length)] as string
        this.fans.push({ x: bx + (r() - 0.5) * 0.3, y: by + (r() - 0.5) * 0.3, body, dark: DARKS[body] ?? "#333", ph: r() * 6.28, ears: r() < 0.5, z: 0, vz: 0, cheer: 0, size: 0.24 + r() * 0.08 })
      }
    }
    // Posts for the bunting (and the lanterns at night), every few metres.
    const ring = outline(arena, wall ? 0.75 : 0.55, 1, 120)
    let along = 0
    for (let i = 1; i < ring.length; i++) {
      const [ax, ay] = ring[i - 1] as [number, number]
      const [bx, by] = ring[i] as [number, number]
      along += Math.hypot(bx - ax, by - ay)
      if (along >= 4.2) {
        along = 0
        this.posts.push([bx, by])
      }
    }
    for (let i = 0; i < 14; i++) this.motes.push({ x: (r() - 0.5) * arena.w * 1.6, y: (r() - 0.5) * arena.d * 1.6, z: 1 + r() * 3, ph: r() * 6.28, speed: 0.5 + r() })
    if (arena.id === "pond") for (let i = 0; i < 7; i++) this.fish.push({ a: r() * 6.28, r: 1.2 + r() * 4, speed: (0.08 + r() * 0.1) * (r() < 0.5 ? 1 : -1), size: 0.35 + r() * 0.3 })
  }

  /** A bonk, a pin or a splash at (x, y): the fans near it jump. */
  react(x: number, y: number, strength: number, reach = 9): void {
    for (const f of this.fans) {
      const d = Math.hypot(f.x - x, f.y - y)
      if (d > reach) continue
      const k = strength * (1 - d / (reach * 1.2))
      if (f.z <= 0.01) f.vz = Math.max(f.vz, 1.2 + k * 2.4 + this.rand() * 0.8)
      f.cheer = Math.max(f.cheer, Math.min(1.5, k + 0.4))
    }
  }

  update(dt: number, calm: boolean, leader: { x: number; y: number } | null): void {
    for (const f of this.fans) {
      if (f.z > 0 || f.vz > 0) {
        f.vz -= 14 * dt
        f.z = Math.max(0, f.z + f.vz * dt)
        if (f.z === 0) f.vz = 0
      }
      f.cheer = Math.max(0, f.cheer - dt * 0.7)
      // The fans near the leader keep cheering it on.
      if (leader && !calm && Math.hypot(f.x - leader.x, f.y - leader.y) < 6) f.cheer = Math.max(f.cheer, 0.45)
    }
    if (calm) {
      for (const f of this.fans) {
        f.z = 0
        f.vz = 0
      }
    }
  }

  /** The fans, each as something to sort among what stands. */
  items(view: View, time: number, calm: boolean, push: (depth: number, draw: () => void) => void): void {
    const s = view.scale
    for (const f of this.fans) {
      const [px, py] = project(view, f.x, f.y)
      if (px < -s || px > view.width + s || py < -s || py > view.height + s * 2) continue
      push(toAxes(view.turned, f.x, f.y)[1], () => this.fan(view, f, px, py, time, calm))
    }
  }

  private fan(view: View, f: Fan, px: number, py: number, time: number, calm: boolean): void {
    const g = this.ctx
    if (!g) return
    const s = view.scale
    const r = Math.max(3, f.size * s)
    shadow(g, px, py, r * 0.9, 0.18)
    const bob = calm ? 0 : Math.abs(Math.sin(time * 3 + f.ph)) * r * 0.12 * (0.3 + f.cheer)
    const y = py - f.z * s * 0.92 - bob
    const cy = y - r
    // Arms up when cheering.
    if (f.cheer > 0.3) {
      const wave = calm ? 0 : Math.sin(time * 14 + f.ph) * r * 0.25
      g.strokeStyle = f.dark
      g.lineWidth = Math.max(1.2, r * 0.22)
      g.beginPath()
      g.moveTo(px - r * 0.7, cy)
      g.lineTo(px - r * 1.05 - wave, cy - r * 0.95)
      g.moveTo(px + r * 0.7, cy)
      g.lineTo(px + r * 1.05 + wave, cy - r * 0.95)
      g.stroke()
    }
    if (f.ears) {
      g.fillStyle = f.body
      ellipseAt(g, px - r * 0.55, cy - r * 0.75, r * 0.28, r * 0.3)
      g.fill()
      ellipseAt(g, px + r * 0.55, cy - r * 0.75, r * 0.28, r * 0.3)
      g.fill()
    }
    g.fillStyle = f.body
    ellipseAt(g, px, cy, r, r * 1.02)
    g.fill()
    g.strokeStyle = f.dark
    g.lineWidth = Math.max(1, r * 0.12)
    g.stroke()
    // Eyes; a gasp is an O.
    g.fillStyle = "#1d1430"
    ellipseAt(g, px - r * 0.32, cy - r * 0.12, r * 0.13, r * 0.16)
    g.fill()
    ellipseAt(g, px + r * 0.32, cy - r * 0.12, r * 0.13, r * 0.16)
    g.fill()
    if (f.cheer > 0.9) {
      ellipseAt(g, px, cy + r * 0.38, r * 0.16, r * 0.2)
      g.fill()
    }
  }

  /** Bunting on posts along the far side: behind everything that stands. */
  bunting(view: View, time: number, calm: boolean, nightLamps: boolean): void {
    const g = this.ctx
    if (!g) return
    const s = view.scale
    const { arena } = this
    const far = (x: number, y: number) => toAxes(view.turned, x, y)[1] < (view.turned ? arena.w : arena.d) * 0.12
    const cols = ["#ff4f7b", "#ffd04a", "#5fb6ff", "#86d45a", "#ff9a2e", "#c49bff"]
    const posts = this.posts.filter(([x, y]) => far(x, y))
    const height = 1.5
    for (const [x, y] of posts) {
      const [bx, by] = project(view, x, y)
      const [tx, ty] = project(view, x, y, height)
      g.strokeStyle = "#7a5230"
      g.lineWidth = Math.max(1.5, s * 0.07)
      g.beginPath()
      g.moveTo(bx, by)
      g.lineTo(tx, ty)
      g.stroke()
      if (nightLamps) {
        const glow = g.createRadialGradient(tx, ty, 0, tx, ty, s * 0.7)
        glow.addColorStop(0, "rgba(255,220,120,0.9)")
        glow.addColorStop(1, "rgba(255,200,80,0)")
        g.fillStyle = glow
        g.fillRect(tx - s * 0.7, ty - s * 0.7, s * 1.4, s * 1.4)
        g.fillStyle = "#ffe9a0"
        ellipseAt(g, tx, ty, s * 0.12, s * 0.14)
        g.fill()
      }
    }
    // Strings between neighbouring posts, flags hanging off them.
    for (let i = 0; i < this.posts.length; i++) {
      const a = this.posts[i] as [number, number]
      const b = this.posts[(i + 1) % this.posts.length] as [number, number]
      if (!far(a[0], a[1]) || !far(b[0], b[1]) || Math.hypot(a[0] - b[0], a[1] - b[1]) > 6) continue
      const [ax, ay] = project(view, a[0], a[1], height)
      const [bx, by] = project(view, b[0], b[1], height)
      const sag = s * 0.35
      g.strokeStyle = "rgba(255,255,255,0.8)"
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(ax, ay)
      g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag * 2, bx, by)
      g.stroke()
      const n = 6
      for (let k = 1; k < n; k++) {
        const t = k / n
        const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * ((ax + bx) / 2) + t * t * bx
        const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * ((ay + by) / 2 + sag * 2) + t * t * by
        const sway = calm ? 0 : Math.sin(time * 2.2 + i * 1.3 + k) * s * 0.06
        g.fillStyle = cols[(i + k) % cols.length] as string
        g.beginPath()
        g.moveTo(x - s * 0.13, y)
        g.lineTo(x + s * 0.13, y)
        g.lineTo(x + sway, y + s * 0.32)
        g.closePath()
        g.fill()
      }
    }
  }

  /** What moves under the floor's edge: fish under the pond's water. */
  under(view: View, time: number, calm: boolean): void {
    const g = this.ctx
    if (!g || this.fish.length === 0) return
    const s = view.scale
    const { arena } = this
    for (const f of this.fish) {
      const a = f.a + (calm ? 0 : time * f.speed)
      const x = Math.cos(a) * (arena.w / 2 + f.r)
      const y = Math.sin(a) * (arena.d / 2 + f.r)
      const [px, py] = project(view, x, y)
      if (px < -s * 2 || px > view.width + s * 2 || py < -s * 2 || py > view.height + s * 2) continue
      const [dx, dy] = toAxes(view.turned, -Math.sin(a) * Math.sign(f.speed) * arena.w, Math.cos(a) * Math.sign(f.speed) * arena.d)
      const ang = Math.atan2(dy * TILT, dx)
      g.save()
      g.translate(px, py)
      g.rotate(ang)
      g.fillStyle = "rgba(10,40,90,0.3)"
      ellipseAt(g, 0, 0, f.size * s, f.size * s * 0.38)
      g.fill()
      g.beginPath()
      g.moveTo(-f.size * s * 0.9, 0)
      g.lineTo(-f.size * s * 1.4, -f.size * s * 0.3 * (1 + Math.sin(time * 8 + f.a) * 0.3))
      g.lineTo(-f.size * s * 1.4, f.size * s * 0.3)
      g.closePath()
      g.fill()
      g.restore()
    }
    // Light playing on the water.
    if (!calm) {
      g.strokeStyle = "rgba(255,255,255,0.18)"
      g.lineWidth = Math.max(1, s * 0.04)
      for (let i = 0; i < 10; i++) {
        const a = i * 0.63 + time * 0.05
        const rr = 1.4 + (i % 4) * 1.6
        const x = Math.cos(a) * (arena.w / 2 + rr)
        const y = Math.sin(a) * (arena.d / 2 + rr)
        const [px, py] = project(view, x, y)
        const w = s * (0.6 + Math.sin(time * 1.3 + i) * 0.25)
        g.beginPath()
        g.moveTo(px - w, py)
        g.quadraticCurveTo(px, py - s * 0.12 * Math.sin(time * 2 + i), px + w, py)
        g.stroke()
      }
    }
  }

  /** What drifts in the air: butterflies, petals, snow, wisps, steam. Light, few, never over the middle for long. */
  air(view: View, time: number, calm: boolean): void {
    const g = this.ctx
    if (!g || calm) return
    const s = view.scale
    const id = this.arena.id
    for (const [i, m] of this.motes.entries()) {
      if (id === "green") {
        if (i > 3) continue
        // A butterfly round the edge.
        const a = time * 0.25 * m.speed + m.ph
        const x = Math.cos(a) * (this.arena.w / 2 + 0.8) + Math.sin(time * 1.7 + i) * 0.8
        const y = Math.sin(a) * (this.arena.d / 2 + 0.8) + Math.cos(time * 1.3 + i) * 0.6
        const [px, py] = project(view, x, y, 1.2 + Math.sin(time * 2 + i) * 0.4)
        const flap = Math.abs(Math.sin(time * 18 + i))
        g.fillStyle = i % 2 === 0 ? "#ffe066" : "#ffffff"
        ellipseAt(g, px - s * 0.09, py, s * 0.1 * flap + 1, s * 0.08)
        g.fill()
        ellipseAt(g, px + s * 0.09, py, s * 0.1 * flap + 1, s * 0.08)
        g.fill()
      } else if (id === "bloom") {
        // Petals drifting down across the garden.
        const fall = (time * 0.35 * m.speed + m.ph) % 1
        const x = m.x + Math.sin(time * 1.4 + m.ph) * 1.2
        const y = m.y + fall * 4
        const [px, py] = project(view, x, y, (1 - fall) * 4)
        g.fillStyle = i % 2 === 0 ? "rgba(255,150,190,0.85)" : "rgba(255,255,255,0.85)"
        ellipseAt(g, px, py, s * 0.08, s * 0.045, time * 3 + m.ph)
        g.fill()
      } else if (id === "pond") {
        // Snow, in screen space, gently.
        for (let k = 0; k < 2; k++) {
          const sx = ((m.x * 37 + k * 211 + Math.sin(time * 0.6 + m.ph + k) * 18) % view.width + view.width) % view.width
          const sy = ((time * 26 * m.speed + m.ph * 100 + k * 330) % (view.height + 20)) - 10
          g.fillStyle = "rgba(255,255,255,0.8)"
          ellipseAt(g, sx, sy, 1.6 + (i % 3) * 0.6, 1.6 + (i % 3) * 0.6)
          g.fill()
        }
      } else if (id === "clouds") {
        if (i > 4) continue
        // Wisps passing over, slow and faint.
        const sx = ((time * 9 * m.speed + m.ph * 200) % (view.width + 300)) - 150
        const sy = (m.ph / 6.28) * view.height
        g.fillStyle = "rgba(255,255,255,0.16)"
        ellipseAt(g, sx, sy, 90, 26)
        g.fill()
      } else if (id === "factory") {
        if (i > 5) continue
        // Steam from vents beyond the walls.
        const a = (i / 6) * Math.PI * 2 + 0.4
        const x = Math.cos(a) * (this.arena.w / 2 + 1.8)
        const y = Math.sin(a) * (this.arena.d / 2 + 1.8)
        const t = (time * 0.5 + m.ph) % 1
        const [px, py] = project(view, x, y, 0.5 + t * 2.5)
        g.fillStyle = `rgba(255,255,255,${0.35 * (1 - t)})`
        ellipseAt(g, px, py, s * (0.2 + t * 0.4), s * (0.16 + t * 0.3))
        g.fill()
      }
    }
  }

  /**
   * Night: the arena darkened, with pools of light round every critter and
   * lantern, and fireflies. Drawn over the floor and what stands, under the
   * numbers and the effects.
   */
  darkness(view: View, lights: readonly { x: number; y: number; r: number }[], time: number, calm: boolean, ratio: number): void {
    const g = this.ctx
    if (!g) return
    const s = view.scale
    const q = 0.5
    const w = Math.max(1, Math.ceil(view.width * q))
    const h = Math.max(1, Math.ceil(view.height * q))
    if (!this.night) this.night = document.createElement("canvas")
    const c = this.night
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    const n = c.getContext("2d") as CanvasRenderingContext2D
    n.setTransform(1, 0, 0, 1, 0, 0)
    n.globalCompositeOperation = "source-over"
    n.clearRect(0, 0, w, h)
    n.fillStyle = "rgba(12,16,58,0.58)"
    n.fillRect(0, 0, w, h)
    n.globalCompositeOperation = "destination-out"
    const pool = (x: number, y: number, r: number) => {
      const [px, py] = project(view, x, y)
      const rr = r * s * q
      const grad = n.createRadialGradient(px * q, py * q - rr * 0.3, rr * 0.15, px * q, py * q - rr * 0.3, rr)
      grad.addColorStop(0, "rgba(0,0,0,0.95)")
      grad.addColorStop(1, "rgba(0,0,0,0)")
      n.fillStyle = grad
      n.fillRect(px * q - rr, py * q - rr * 1.3, rr * 2, rr * 2)
    }
    for (const l of lights) pool(l.x, l.y, l.r)
    for (const [x, y] of this.posts) pool(x, y, 2.2)
    n.globalCompositeOperation = "source-over"
    void ratio
    g.drawImage(c, 0, 0, view.width, view.height)
    if (!calm) {
      for (const [i, m] of this.motes.entries()) {
        const x = m.x * 0.6 + Math.sin(time * 0.7 * m.speed + m.ph) * 2
        const y = m.y * 0.6 + Math.cos(time * 0.5 * m.speed + m.ph) * 1.5
        const [px, py] = project(view, x, y, 1 + Math.sin(time + i) * 0.5)
        const on = 0.5 + 0.5 * Math.sin(time * 3 + m.ph * 3)
        g.fillStyle = `rgba(255,240,140,${0.25 + 0.6 * on})`
        ellipseAt(g, px, py, 2 + on * 1.5, 2 + on * 1.5)
        g.fill()
      }
    }
  }

  /** The drawing context for this frame (set by the renderer). */
  ctx: CanvasRenderingContext2D | null = null
}
