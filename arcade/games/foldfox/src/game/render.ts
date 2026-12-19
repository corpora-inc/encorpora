// The scene, in perspective from behind the runner, on a 2D canvas. The track
// is folded paper strips; everything on it is a box of flat faces, drawn far
// to near. The road bends and rolls as you go; that is only paint, the lanes
// themselves run straight.

import { type Biome, BIOMES, mix, type Palette, paletteOf } from "../biomes.ts"
import { ARCH_LOW, BLOCK_H, CART_H, cartZ, HEDGE_H, laneX, type Obstacle, OBST_HALF_W, WALL_H } from "../sim/physics.ts"
import { BIOME_LEN, biomeAt, BIOMES as BIOME_COUNT, type PowerKind } from "../sim/track.ts"
import type { World } from "../sim/world.ts"
import type { AnimalId, TrailId } from "../wardrobe.ts"
import { decorSprites, drawPowerIcon, drawRunner, type PaperLook, poly, type Pose, powerSprite, star } from "./art.ts"
import { CONFETTI, Particles, PUFF, SPARK } from "./particles.ts"

type Ctx = CanvasRenderingContext2D

/** How far ahead is drawn, metres. */
const FAR = 125
const FADE = 22
const NEAR = 0.8
/** The runner's depth in front of the camera. */
const RUNNER_DZ = 6
/** Half the width of the track, lanes and a margin. */
const TRACK_HALF = 3.3
const BAND = 3

export type Look = { readonly animal: AnimalId; readonly paper: PaperLook; readonly trail: TrailId }

export type SceneInput = {
  readonly world: World
  readonly look: Look
  readonly scheme: "light" | "dark"
  readonly calm: boolean
  readonly time: number
  readonly dt: number
  /** Seconds since the crash, or -1. */
  readonly crashed: number
  /** The scene sits behind a card: dimmed, no screen effects. */
  readonly dim: boolean
}

type Item = { z: number; kind: number; ref: unknown; a: number; b: number }

const K_OBST = 0
const K_STAR = 1
const K_ITEM = 2
const K_DECOR = 3
const K_RUNNER = 4
const K_GATE = 5

export class Renderer {
  readonly particles = new Particles(320)
  private readonly canvas: HTMLCanvasElement
  private readonly g: Ctx
  private W = 1
  private H = 1
  private dpr = 1
  // Projection.
  private f = 1
  private hy = 0
  private cx = 0
  private camX = 0
  private camY = 3
  private camZ = 0
  private baseCamY = 3
  private bendX = 0
  private bendY = 0
  private px = 0
  private py = 0
  private ps = 0
  // Effects.
  private shakeT = 0
  private shakeMag = 0
  private flash = 0
  private squash = 1
  private squashV = 0
  private lean = 0
  private phase = 0
  private trailT = 0
  private readonly items: Item[] = []
  private itemCount = 0
  private vignette: HTMLCanvasElement | null = null
  private readonly skies = new Map<string, HTMLCanvasElement>()
  private readonly speedSeed = new Float32Array(48)

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const g = canvas.getContext("2d", { alpha: false })
    if (!g) throw new Error("foldfox needs a 2D canvas")
    this.g = g
    for (let i = 0; i < this.speedSeed.length; i++) this.speedSeed[i] = Math.random()
  }

  /** Size in device pixels; the layout follows the frame's shape. */
  resize(cssW: number, cssH: number, dpr: number): void {
    this.dpr = dpr
    this.W = Math.max(1, Math.round(cssW * dpr))
    this.H = Math.max(1, Math.round(cssH * dpr))
    this.canvas.width = this.W
    this.canvas.height = this.H
    const W = this.W
    const H = this.H
    const tall = H > W * 1.15
    // Pixels a metre at the runner: as big as the frame allows, the track inside the width.
    const s = Math.min((H * (tall ? 0.125 : 0.2)) / 1.5, (W * (tall ? 0.94 : 0.7)) / 6.6)
    this.f = s * RUNNER_DZ
    this.hy = H * (tall ? 0.27 : 0.3)
    const feet = H * (tall ? 0.77 : 0.8)
    this.baseCamY = (feet - this.hy) / s
    this.cx = W / 2
    this.vignette = null
    this.skies.clear()
  }

  shake(mag: number, time = 0.35): void {
    this.shakeMag = Math.max(this.shakeMag, mag)
    this.shakeT = Math.max(this.shakeT, time)
  }

  flashOnce(alpha: number): void {
    this.flash = Math.max(this.flash, alpha)
  }

  /** A landing or take-off: squash (< 1) or stretch (> 1). */
  bounce(amount: number): void {
    this.squash = amount
    this.squashV = 0
  }

  private project(x: number, y: number, z: number): boolean {
    // A point placed on the near plane (camZ + NEAR) can land a hair short of it in floating point.
    const dz = Math.max(NEAR, z - this.camZ)
    if (z - this.camZ < NEAR - 1e-6) return false
    const inv = this.f / dz
    this.px = this.cx + (x - this.camX + this.bendX * dz * dz) * inv
    this.py = this.hy + (this.camY - y - this.bendY * dz * dz) * inv
    this.ps = inv
    return true
  }

  draw(input: SceneInput): void {
    const g = this.g
    const w = input.world
    const r = w.runner
    const dt = input.dt
    const calm = input.calm

    // Camera: behind, a little lag sideways, rising with the runner (all the way up on a plane).
    const targetX = r.x * 0.55
    const targetY = this.baseCamY + r.y * (w.flying ? 0.92 : 0.55)
    const k = Math.min(1, dt * 7)
    this.camX += (targetX - this.camX) * k
    this.camY += (targetY - this.camY) * Math.min(1, dt * 5)
    if (Math.abs(this.camY - targetY) > 8) this.camY = targetY
    this.camZ = r.z - RUNNER_DZ
    const bendScale = calm ? 0.45 : 1
    this.bendX = (0.0008 * Math.sin(this.camZ / 210) + 0.00045 * Math.sin(this.camZ / 87 + 1)) * bendScale
    this.bendY = 0.00028 * Math.sin(this.camZ / 300 + 2) * bendScale

    // Shake.
    let sx = 0
    let sy = 0
    if (this.shakeT > 0) {
      this.shakeT -= dt
      if (!calm && !input.dim) {
        const m = this.shakeMag * this.dpr * Math.max(0, this.shakeT) * 3
        sx = (Math.random() - 0.5) * m
        sy = (Math.random() - 0.5) * m
      }
      if (this.shakeT <= 0) this.shakeMag = 0
    }
    g.setTransform(1, 0, 0, 1, sx, sy)

    const here = biomeAt(r.z)
    this.drawSky(input, here)
    this.drawGround(input)
    this.gather(input)
    this.drawItems(input)
    this.drawParticles(input)
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (!calm && !input.dim) this.drawSpeedLines(input)
    this.drawVignette()
    if (this.flash > 0) {
      if (!calm) {
        g.fillStyle = `rgba(255,255,255,${this.flash})`
        g.fillRect(0, 0, this.W, this.H)
      }
      this.flash = Math.max(0, this.flash - dt * 3)
    }
    if (input.dim) {
      g.fillStyle = "rgba(24,18,48,0.38)"
      g.fillRect(0, 0, this.W, this.H)
    }
  }

  // ─── Sky and far land ──────────────────────────────────────────────────────

  private skyFor(biome: number, scheme: "light" | "dark"): HTMLCanvasElement {
    const key = `${biome}:${scheme}`
    let c = this.skies.get(key)
    if (c) return c
    if (this.skies.size > 4) this.skies.clear()
    c = document.createElement("canvas")
    const W = Math.round(this.W * 1.5)
    const H = Math.round(this.hy + this.H * 0.05)
    c.width = W
    c.height = H
    const g = c.getContext("2d")
    const b = BIOMES[biome] as Biome
    const p = paletteOf(biome, scheme)
    if (g) paintSky(g, W, H, this.hy, b, p, this.dpr)
    this.skies.set(key, c)
    return c
  }

  private drawSky(input: SceneInput, absBiome: number): void {
    const g = this.g
    const r = input.world.runner
    const cur = absBiome % BIOME_COUNT
    const into = r.z - absBiome * BIOME_LEN
    // Cross-fade over the first stretch of a new land.
    const t = absBiome > 0 ? Math.min(1, into / 60) : 1
    const shift = -this.W * 0.25 - this.bendX * 9000 * this.f * 0.0035
    const drawOne = (biome: number, alpha: number) => {
      const sky = this.skyFor(biome, input.scheme)
      g.globalAlpha = alpha
      g.drawImage(sky, Math.max(-this.W * 0.5, Math.min(0, shift)), 0)
    }
    if (t < 1) drawOne((absBiome - 1 + BIOME_COUNT * 100) % BIOME_COUNT, 1)
    drawOne(cur, t)
    g.globalAlpha = 1
  }

  // ─── The ground: paper strips ──────────────────────────────────────────────

  private drawGround(input: SceneInput): void {
    const g = this.g
    const W = this.W
    const H = this.H
    const p0 = paletteOf(biomeAt(input.world.runner.z) % BIOME_COUNT, input.scheme)
    // Below the horizon, the side colour of the land here.
    g.fillStyle = p0.side[0]
    g.fillRect(-20, this.hy - 2, W + 40, H - this.hy + 40)

    const zNear = this.camZ + NEAR + 0.4
    const first = Math.floor(zNear / BAND) * BAND
    const last = this.camZ + FAR
    // Boundaries from far to near; bands far apart in the distance.
    const bounds: number[] = []
    for (let z = first; z <= last; z += BAND * (z - this.camZ > 50 ? 2 : 1)) bounds.push(z)
    const xs = [-60, -TRACK_HALF - 0.35, -TRACK_HALF, -1.04, -0.96, 0.96, 1.04, TRACK_HALF, TRACK_HALF + 0.35, 60]
    const n = xs.length
    const cx: number[][] = []
    const cy: number[] = []
    for (let i = bounds.length - 1; i >= 0; i--) {
      const z = Math.max(bounds[i] as number, zNear)
      const row: number[] = []
      let yy = 0
      for (let j = 0; j < n; j++) {
        this.project(xs[j] as number, 0, z)
        row.push(this.px)
        yy = this.py
      }
      cx.push(row)
      cy.push(yy)
    }
    // cx[0] is the farthest boundary.
    for (let i = 0; i < cx.length - 1; i++) {
      const a = cx[i] as number[]
      const b = cx[i + 1] as number[]
      const ya = cy[i] as number
      const yb = cy[i + 1] as number
      if (yb < this.hy - 2) continue
      const zFar = bounds[bounds.length - 1 - i] as number
      const biome = biomeAt(zFar) % BIOME_COUNT
      const p = paletteOf(biome, input.scheme)
      const odd = Math.round(zFar / BAND) % 2 === 0
      const quad = (j0: number, j1: number, color: string) => {
        g.beginPath()
        g.moveTo(a[j0] as number, ya)
        g.lineTo(a[j1] as number, ya)
        g.lineTo(b[j1] as number, yb)
        g.lineTo(b[j0] as number, yb)
        g.closePath()
        g.fillStyle = color
        g.fill()
      }
      // Sides: alternate strips, in this land's colour.
      if (odd || biome !== (biomeAt(input.world.runner.z) % BIOME_COUNT)) {
        quad(0, 1, odd ? p.side[1] : p.side[0])
        quad(8, 9, odd ? p.side[1] : p.side[0])
      }
      quad(1, 2, p.edge)
      quad(7, 8, p.edge)
      quad(2, 7, odd ? p.ground[0] : p.ground[1])
      const dz = zFar - this.camZ
      if (dz < 80) {
        // Lane folds: a crease and its lit edge.
        quad(3, 4, p.crease)
        quad(5, 6, p.crease)
      }
    }
    // Haze where the ground meets the sky.
    const haze = g.createLinearGradient(0, this.hy - 4, 0, this.hy + H * 0.09)
    haze.addColorStop(0, p0.haze)
    haze.addColorStop(1, hexAlpha(p0.haze, 0))
    g.fillStyle = haze
    g.fillRect(-20, this.hy - 4, W + 40, H * 0.09 + 4)
  }

  // ─── What is on and beside the track, far to near ──────────────────────────

  private push(z: number, kind: number, ref: unknown, a = 0, b = 0): void {
    let it = this.items[this.itemCount]
    if (!it) {
      it = { z, kind, ref, a, b }
      this.items.push(it)
    } else {
      it.z = z
      it.kind = kind
      it.ref = ref
      it.a = a
      it.b = b
    }
    this.itemCount += 1
  }

  private gather(input: SceneInput): void {
    this.itemCount = 0
    const w = input.world
    const r = w.runner
    const z0 = this.camZ + NEAR
    const z1 = this.camZ + FAR
    for (const o of w.track.near(z0 - 2, z1)) {
      if (o.broken) continue
      const z = o.kind === "cart" ? cartZ(o, r.z) : o.z
      if (z > z1 || z + o.len < z0) continue
      this.push(o.kind === "block" ? Math.max(z, Math.min(z + o.len, r.z + 0.6)) : z, K_OBST, o)
    }
    for (const s of w.track.stars) {
      if (s.z > z1) break
      if (s.taken || s.z < z0) continue
      this.push(s.z, K_STAR, s)
    }
    for (const it of w.track.items) {
      if (it.z > z1) break
      if (it.taken || it.z < z0) continue
      this.push(it.z, K_ITEM, it)
    }
    // Things beside the track: one cell every 7 m each side, chosen by a hash.
    const c0 = Math.floor(z0 / 7)
    const c1 = Math.floor(z1 / 7)
    for (let c = c0; c <= c1; c++) {
      for (const side of [-1, 1]) {
        const h = hash(c * 2 + (side > 0 ? 1 : 0))
        if (h % 10 >= 7) continue
        const z = c * 7 + ((h >>> 5) % 5)
        if (z < z0 || z > z1) continue
        this.push(z, K_DECOR, null, side * (5.2 + ((h >>> 9) % 6) * 1.25), h)
      }
    }
    // A gate into each new land.
    const g0 = Math.ceil(z0 / BIOME_LEN)
    for (let b = g0; b * BIOME_LEN <= z1; b++) if (b > 0) this.push(b * BIOME_LEN, K_GATE, null, b)
    this.push(r.z, K_RUNNER, null)
    const list = this.items
    const count = this.itemCount
    // Insertion sort, far first: the list is nearly sorted frame to frame.
    for (let i = 1; i < count; i++) {
      const it = list[i] as Item
      let j = i - 1
      while (j >= 0 && (list[j] as Item).z < it.z) {
        list[j + 1] = list[j] as Item
        j--
      }
      list[j + 1] = it
    }
  }

  private drawItems(input: SceneInput): void {
    const g = this.g
    for (let i = 0; i < this.itemCount; i++) {
      const it = this.items[i] as Item
      const dz = it.z - this.camZ
      const fade = dz > FAR - FADE ? Math.max(0, (FAR - dz) / FADE) : 1
      if (fade <= 0) continue
      g.globalAlpha = fade
      if (it.kind === K_OBST) this.drawObstacle(it.ref as Obstacle, input)
      else if (it.kind === K_STAR) this.drawStar(it.ref as { z: number; lane: number; y: number }, input)
      else if (it.kind === K_ITEM) this.drawPower(it.ref as { z: number; lane: number; y: number; kind: PowerKind }, input)
      else if (it.kind === K_DECOR) this.drawDecor(it.z, it.a, it.b, input)
      else if (it.kind === K_GATE) this.drawGate(it.z, it.a, input)
      else {
        g.globalAlpha = 1
        this.drawRunner(input)
      }
    }
    g.globalAlpha = 1
  }

  // ─── Boxes ─────────────────────────────────────────────────────────────────

  private readonly bx = new Float32Array(16)

  /** A box of flat faces. Colours: front, top, side. Returns false when wholly behind the camera. */
  private box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, front: string, top: string, side: string, crease = true): boolean {
    const g = this.g
    const zf = Math.max(z0, this.camZ + NEAR)
    if (z1 <= zf) return false
    const p = this.bx
    // Front: 0 bl, 1 br, 2 tr, 3 tl; back: 4..7.
    const corner = (i: number, x: number, y: number, z: number) => {
      this.project(x, y, z)
      p[i * 2] = this.px
      p[i * 2 + 1] = this.py
    }
    corner(0, x0, y0, zf)
    corner(1, x1, y0, zf)
    corner(2, x1, y1, zf)
    corner(3, x0, y1, zf)
    corner(4, x0, y0, z1)
    corner(5, x1, y0, z1)
    corner(6, x1, y1, z1)
    corner(7, x0, y1, z1)
    const quad = (a: number, b: number, c: number, d: number, color: string) => {
      g.beginPath()
      g.moveTo(p[a * 2] as number, p[a * 2 + 1] as number)
      g.lineTo(p[b * 2] as number, p[b * 2 + 1] as number)
      g.lineTo(p[c * 2] as number, p[c * 2 + 1] as number)
      g.lineTo(p[d * 2] as number, p[d * 2 + 1] as number)
      g.closePath()
      g.fillStyle = color
      g.fill()
    }
    // Left side seen when its far edge lies left of its near edge... from the right.
    if ((p[8] as number) < (p[0] as number) - 0.5) quad(0, 4, 7, 3, side)
    if ((p[10] as number) > (p[2] as number) + 0.5) quad(1, 5, 6, 2, side)
    if ((p[13] as number) < (p[5] as number) - 0.5) quad(3, 2, 6, 7, top)
    quad(0, 1, 2, 3, front)
    if (crease) {
      // The fold: the upper-left half of the front catches the light.
      g.beginPath()
      g.moveTo(p[0] as number, p[1] as number)
      g.lineTo(p[6] as number, p[7] as number)
      g.lineTo(p[4] as number, p[5] as number)
      g.closePath()
      g.fillStyle = "rgba(255,255,255,0.13)"
      g.fill()
    }
    return true
  }

  private paletteAt(z: number, scheme: "light" | "dark"): { p: Palette; b: Biome } {
    const i = biomeAt(z) % BIOME_COUNT
    return { p: paletteOf(i, scheme), b: BIOMES[i] as Biome }
  }

  private drawObstacle(o: Obstacle, input: SceneInput): void {
    const { p, b } = this.paletteAt(o.z, input.scheme)
    const x = laneX(o.lane)
    const hw = OBST_HALF_W
    const g = this.g
    if (o.kind === "hedge") {
      this.shadow(x, 0, o.z + o.len * 0.5, hw * 1.1, 0.5)
      if (!this.box(x - hw, x + hw, 0, HEDGE_H * 0.82, o.z, o.z + o.len, p.hedge[0], p.hedge[1], p.hedge[2])) return
      // A scalloped top and blooms.
      for (let i = 0; i < 4; i++) {
        const bx = x - hw + ((i + 0.5) / 4) * hw * 2
        if (!this.project(bx, HEDGE_H * 0.8, o.z)) return
        const r = 0.26 * this.ps
        g.fillStyle = i % 2 === 0 ? p.hedge[1] : p.hedge[0]
        g.beginPath()
        g.arc(this.px, this.py, r, Math.PI, 0)
        g.fill()
        if (i % 2 === 0) {
          g.fillStyle = p.bloom
          g.beginPath()
          g.arc(this.px + r * 0.2, this.py - r * 0.35, r * 0.28, 0, Math.PI * 2)
          g.fill()
        }
      }
    } else if (o.kind === "arch") {
      const z = o.z
      this.shadow(x, 0, z + 0.3, hw * 1.05, 0.35)
      this.box(x - hw - 0.08, x - hw + 0.12, 0, 2.3, z, z + o.len, p.arch[0], p.arch[0], mix(p.arch[0], "#000000", 0.2), false)
      this.box(x + hw - 0.12, x + hw + 0.08, 0, 2.3, z, z + o.len, p.arch[0], p.arch[0], mix(p.arch[0], "#000000", 0.2), false)
      // The banner: a band of paper, the fringe hanging under it.
      if (!this.box(x - hw, x + hw, ARCH_LOW + 0.25, 2.05, z + 0.15, z + 0.35, p.arch[1], p.arch[1], mix(p.arch[1], "#000000", 0.25))) return
      this.fringe(b.fringe, p, x, z + 0.15)
      // A chevron that says "down".
      if (this.project(x, 1.68, z + 0.15)) {
        const s = this.ps
        g.lineWidth = Math.max(1, 0.09 * s)
        g.strokeStyle = "rgba(255,255,255,0.85)"
        g.lineCap = "round"
        g.lineJoin = "round"
        g.beginPath()
        g.moveTo(this.px - 0.28 * s, this.py - 0.1 * s)
        g.lineTo(this.px, this.py + 0.12 * s)
        g.lineTo(this.px + 0.28 * s, this.py - 0.1 * s)
        g.stroke()
      }
    } else if (o.kind === "wall") {
      this.shadow(x, 0, o.z + o.len * 0.5, hw * 1.15, 1.2)
      this.drawWall(b, p, x, o)
    } else if (o.kind === "cart") {
      const z = cartZ(o, input.world.runner.z)
      this.shadow(x, 0, z + o.len * 0.5, hw, 1.2)
      if (!this.box(x - hw * 0.9, x + hw * 0.9, 0.28, CART_H, z, z + o.len, p.cart[0], mix(p.cart[0], "#ffffff", 0.25), p.cart[1])) return
      // Wheels spinning, and a bright lamp: it is coming.
      for (const side of [-1, 1]) {
        if (!this.project(x + side * hw * 0.62, 0.28, z)) return
        const r = 0.28 * this.ps
        g.fillStyle = p.cart[2]
        g.beginPath()
        g.arc(this.px, this.py, r, 0, Math.PI * 2)
        g.fill()
        const a = input.time * 14
        g.strokeStyle = "rgba(255,255,255,0.6)"
        g.lineWidth = Math.max(1, r * 0.18)
        g.beginPath()
        g.moveTo(this.px + Math.cos(a) * r * 0.7, this.py + Math.sin(a) * r * 0.7)
        g.lineTo(this.px - Math.cos(a) * r * 0.7, this.py - Math.sin(a) * r * 0.7)
        g.stroke()
      }
      if (this.project(x, 0.95, z)) {
        const r = 0.3 * this.ps
        g.fillStyle = "rgba(255,240,170,0.35)"
        g.beginPath()
        g.arc(this.px, this.py, r * 2, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = "#fff6c4"
        g.beginPath()
        g.arc(this.px, this.py, r, 0, Math.PI * 2)
        g.fill()
      }
    } else {
      this.drawBlock(p, x, o, input)
    }
  }

  private fringe(kind: Biome["fringe"], p: Palette, x: number, z: number): void {
    const g = this.g
    const hw = OBST_HALF_W
    const n = 5
    for (let i = 0; i < n; i++) {
      const fx = x - hw + ((i + 0.5) / n) * hw * 2
      if (!this.project(fx, ARCH_LOW + 0.27, z)) return
      const s = this.ps
      const tx = this.px
      const ty = this.py
      g.fillStyle = i % 2 === 0 ? p.arch[2] : mix(p.arch[2], "#ffffff", 0.35)
      if (kind === "flags" || kind === "icicles") {
        const len = kind === "flags" ? 0.32 : 0.22 + (i % 2) * 0.14
        const half = kind === "flags" ? 0.15 : 0.07
        g.beginPath()
        g.moveTo(tx - half * s, ty)
        g.lineTo(tx + half * s, ty)
        g.lineTo(tx, ty + len * s)
        g.closePath()
        g.fill()
      } else if (kind === "lanterns" || kind === "stars") {
        g.beginPath()
        g.arc(tx, ty + 0.14 * s, 0.11 * s, 0, Math.PI * 2)
        g.fill()
      } else {
        g.strokeStyle = p.arch[2]
        g.lineWidth = Math.max(1, 0.03 * s)
        g.beginPath()
        g.moveTo(tx - 0.17 * s, ty)
        g.lineTo(tx + 0.17 * s, ty + 0.25 * s)
        g.moveTo(tx + 0.17 * s, ty)
        g.lineTo(tx - 0.17 * s, ty + 0.25 * s)
        g.stroke()
      }
    }
  }

  private drawWall(b: Biome, p: Palette, x: number, o: Obstacle): void {
    const g = this.g
    const hw = OBST_HALF_W
    const z0 = o.z
    const z1 = o.z + o.len
    const top = WALL_H - 0.6
    if (!this.box(x - hw, x + hw, 0, top, z0, z1, p.wall[0], p.wall[1], p.wall[2])) return
    // A roof or crown by land.
    const zf = Math.max(z0, this.camZ + NEAR)
    if (b.wallSkin === "barn" || b.wallSkin === "tower" || b.wallSkin === "stall") {
      const peak = b.wallSkin === "tower" ? 1.3 : 0.75
      const pts: [number, number][] = []
      for (const [px, py] of [
        [x - hw - 0.12, top],
        [x + hw + 0.12, top],
        [x, top + peak],
      ] as const) {
        if (!this.project(px, py, zf)) return
        pts.push([this.px, this.py])
      }
      poly(g, pts, p.wall[3])
      const [, right, peakPt] = pts as [[number, number], [number, number], [number, number]]
      poly(g, [right, peakPt, [peakPt[0], right[1]]], "rgba(20,10,40,0.15)")
    }
    // The face: a cross on a barn, windows on a tower, slats on crates, a glint on ice.
    if (!this.project(x, top * 0.5, zf)) return
    const s = this.ps
    const cx = this.px
    const cy = this.py
    g.lineCap = "round"
    if (b.wallSkin === "barn") {
      g.strokeStyle = p.wall[1]
      g.lineWidth = Math.max(1, 0.12 * s)
      g.beginPath()
      g.moveTo(cx - 0.55 * s, cy - 0.7 * s)
      g.lineTo(cx + 0.55 * s, cy + 0.7 * s)
      g.moveTo(cx + 0.55 * s, cy - 0.7 * s)
      g.lineTo(cx - 0.55 * s, cy + 0.7 * s)
      g.stroke()
    } else if (b.wallSkin === "tower") {
      g.fillStyle = p.wall[3]
      for (const [dx, dy] of [
        [-0.35, -0.5],
        [0.35, -0.5],
        [-0.35, 0.3],
        [0.35, 0.3],
      ] as const)
        g.fillRect(cx + (dx - 0.14) * s, cy + (dy - 0.2) * s, 0.28 * s, 0.4 * s)
    } else if (b.wallSkin === "stall") {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 === 0 ? p.wall[3] : "#ffffff"
        g.fillRect(cx + (-hw + (i * hw) / 2) * s, cy - (top * 0.5 - 0.05) * s, (hw / 2) * s + 1, 0.5 * s)
      }
      g.fillStyle = "rgba(255,220,120,0.9)"
      g.fillRect(cx - 0.4 * s, cy + 0.1 * s, 0.8 * s, 0.35 * s)
    } else if (b.wallSkin === "crates") {
      g.strokeStyle = p.wall[2]
      g.lineWidth = Math.max(1, 0.06 * s)
      g.beginPath()
      g.moveTo(cx - hw * s, cy)
      g.lineTo(cx + hw * s, cy)
      g.moveTo(cx, cy - top * 0.5 * s)
      g.lineTo(cx, cy + top * 0.5 * s)
      g.stroke()
    } else {
      g.fillStyle = "rgba(255,255,255,0.55)"
      g.beginPath()
      g.moveTo(cx - 0.5 * s, cy - 0.6 * s)
      g.lineTo(cx - 0.2 * s, cy - 0.9 * s)
      g.lineTo(cx + 0.1 * s, cy + 0.4 * s)
      g.lineTo(cx - 0.2 * s, cy + 0.7 * s)
      g.closePath()
      g.fill()
    }
  }

  private drawBlock(p: Palette, x: number, o: Obstacle, input: SceneInput): void {
    const g = this.g
    const hw = OBST_HALF_W
    const zRamp = o.z + o.ramp
    const zEnd = o.z + o.len
    // The flat part, then the ramp in front of it.
    this.box(x - hw, x + hw, 0, BLOCK_H, zRamp, zEnd, p.block[0], p.block[1], p.block[2])
    // A stripe along the side, like a painted wagon.
    if (o.ramp > 0 && zRamp > this.camZ + NEAR) {
      // The ramp's surface, cut at the near plane where its front is behind the camera.
      const zFront = Math.max(o.z, this.camZ + NEAR)
      const yFront = (BLOCK_H * (zFront - o.z)) / o.ramp
      const pts: [number, number][] = []
      for (const [px, py, pz] of [
        [x - hw, yFront, zFront],
        [x + hw, yFront, zFront],
        [x + hw, BLOCK_H, zRamp],
        [x - hw, BLOCK_H, zRamp],
      ] as const) {
        if (!this.project(px, py, pz)) return
        pts.push([this.px, this.py])
      }
      poly(g, pts, p.block[3])
      // Chevrons up the ramp.
      g.strokeStyle = "rgba(255,255,255,0.9)"
      g.lineCap = "round"
      g.lineJoin = "round"
      for (let i = 0; i < 3; i++) {
        const t = (i + 0.6) / 3.4
        const z = o.z + o.ramp * t
        if (z < this.camZ + NEAR) continue
        if (!this.project(x, BLOCK_H * t, z)) continue
        const s = this.ps
        const cx = this.px
        const cy = this.py
        g.lineWidth = Math.max(1, 0.1 * s)
        g.beginPath()
        g.moveTo(cx - 0.4 * s, cy + 0.12 * s)
        g.lineTo(cx, cy - 0.12 * s)
        g.lineTo(cx + 0.4 * s, cy + 0.12 * s)
        g.stroke()
      }
    }
    void input
  }

  private shadow(x: number, y: number, z: number, hw: number, hd: number): void {
    if (!this.project(x, y, z)) return
    const g = this.g
    const s = this.ps
    const back = this.f / Math.max(NEAR, z + hd - this.camZ)
    g.fillStyle = "rgba(30,20,60,0.16)"
    g.beginPath()
    g.ellipse(this.px, this.py, hw * s * 1.1, Math.max(1, hd * (s - back) * 0.5 + 0.06 * s), 0, 0, Math.PI * 2)
    g.fill()
  }

  // ─── Stars, power-ups, scenery, gates ──────────────────────────────────────

  private drawStar(s: { z: number; lane: number; y: number }, input: SceneInput): void {
    const bob = Math.sin(input.time * 3 + s.z) * 0.08
    if (!this.project(laneX(s.lane), s.y + bob, s.z)) return
    const size = 0.66 * this.ps
    const spin = Math.cos(input.time * 3.2 + s.z * 0.7)
    const w = size * (0.35 + 0.65 * Math.abs(spin))
    this.g.drawImage(star(), this.px - w / 2, this.py - size / 2, w, size)
  }

  private drawPower(it: { z: number; lane: number; y: number; kind: PowerKind }, input: SceneInput): void {
    const g = this.g
    const bob = Math.sin(input.time * 2.4 + it.z) * 0.12
    if (!this.project(laneX(it.lane), it.y + bob + 0.2, it.z)) return
    const size = 1.05 * this.ps
    const pulse = 1 + Math.sin(input.time * 6) * 0.06
    g.fillStyle = "rgba(255,255,255,0.3)"
    g.beginPath()
    g.arc(this.px, this.py, size * 0.7 * pulse, 0, Math.PI * 2)
    g.fill()
    g.drawImage(powerSprite(it.kind), this.px - size / 2, this.py - size / 2, size, size)
  }

  private drawDecor(z: number, x: number, h: number, input: SceneInput): void {
    const biome = biomeAt(z) % BIOME_COUNT
    const b = BIOMES[biome] as Biome
    const kind = b.decor[h % b.decor.length] ?? "tree"
    const list = decorSprites(biome, input.scheme, kind)
    const sp = list[(h >>> 13) % list.length]
    if (!sp) return
    if (!this.project(x, 0, z)) return
    const scale = 0.9 + ((h >>> 17) % 5) * 0.08
    const w = sp.w * this.ps * scale
    const hh = sp.h * this.ps * scale
    if (this.px + w / 2 < -20 || this.px - w / 2 > this.W + 20) return
    this.g.drawImage(sp.canvas, this.px - w / 2, this.py - hh, w, hh)
  }

  private drawGate(z: number, index: number, input: SceneInput): void {
    const g = this.g
    const biome = index % BIOME_COUNT
    const p = paletteOf(biome, input.scheme)
    for (const side of [-1, 1]) this.box(side * 4.6 - 0.3, side * 4.6 + 0.3, 0, 6.8, z, z + 0.6, p.arch[1], mix(p.arch[1], "#ffffff", 0.3), mix(p.arch[1], "#000000", 0.25))
    this.box(-4.9, 4.9, 5.4, 6.6, z, z + 0.4, p.arch[0], mix(p.arch[0], "#ffffff", 0.3), mix(p.arch[0], "#000000", 0.2))
    // Bunting under the banner, and a big star in the middle.
    for (let i = 0; i < 9; i++) {
      const fx = -4.3 + i * 1.075
      if (!this.project(fx, 5.4, z)) return
      const s = this.ps
      g.fillStyle = i % 2 === 0 ? p.arch[2] : p.bloom
      g.beginPath()
      g.moveTo(this.px - 0.3 * s, this.py)
      g.lineTo(this.px + 0.3 * s, this.py)
      g.lineTo(this.px, this.py + 0.55 * s)
      g.closePath()
      g.fill()
    }
    if (this.project(0, 6.0, z)) {
      const s = 1.3 * this.ps
      g.drawImage(star(), this.px - s / 2, this.py - s / 2, s, s)
    }
  }

  // ─── The runner ────────────────────────────────────────────────────────────

  private drawRunner(input: SceneInput): void {
    const g = this.g
    const w = input.world
    const r = w.runner
    const dt = input.dt
    // Run cycle, faster with speed.
    if (w.status === "running") this.phase += dt * (8 + w.speed * 0.55) * (w.timeScale || 0.0001)
    // Spring the squash back.
    this.squashV += ((1 - this.squash) * 180 - this.squashV * 14) * dt
    this.squash += this.squashV * dt
    const leanTarget = Math.max(-1, Math.min(1, (laneX(r.lane) - r.x) / 1.2))
    this.lean += (leanTarget - this.lean) * Math.min(1, dt * 14)

    // Its shadow on what it stands over.
    if (this.project(r.x, r.support, r.z)) {
      const s = this.ps
      const lift = Math.max(0, r.y - r.support)
      const a = Math.max(0.06, 0.24 - lift * 0.05)
      g.fillStyle = `rgba(30,20,60,${a})`
      g.beginPath()
      g.ellipse(this.px, this.py, (0.48 - Math.min(0.2, lift * 0.06)) * s, 0.13 * s, 0, 0, Math.PI * 2)
      g.fill()
    }
    if (!this.project(r.x, r.y, r.z)) return
    const s = this.ps
    const crumple = input.crashed >= 0 ? Math.min(1, input.crashed / 0.5) : 0
    const ghost = w.ghost > 0 && w.status === "running" && !w.flying
    if (ghost) g.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(input.time * 16))
    const pose: Pose = {
      phase: this.phase,
      slide: r.slide > 0 ? 1 : 0,
      air: !r.grounded,
      lean: this.lean,
      squash: this.squash,
      crumple: crumple > 0 ? Math.max(0.01, crumple) : 0,
      plane: w.flying,
      time: input.time,
    }
    drawRunner(g, this.px, this.py, s, input.look.animal, input.look.paper, pose)
    g.globalAlpha = 1

    // The crane's guard circles; the fan turns by the shoulder; gold shimmers.
    if (w.guard && w.status === "running") {
      const a = input.time * 3.2
      const ox = Math.cos(a) * 0.75
      const oy = 0.9 + Math.sin(a * 2) * 0.15
      const front = Math.sin(a) > 0
      if (this.project(r.x + ox, r.y + oy, r.z + (front ? -0.4 : 0.4))) {
        g.save()
        g.translate(this.px, this.py)
        g.scale(this.ps / 70, this.ps / 70)
        drawPowerIcon(g, "crane", 20)
        g.restore()
      }
      g.strokeStyle = "rgba(123,224,138,0.5)"
      g.lineWidth = Math.max(1, 0.05 * s)
      if (this.project(r.x, r.y + 0.8, r.z)) {
        g.beginPath()
        g.ellipse(this.px, this.py, 0.85 * this.ps, 1.0 * this.ps, 0, 0, Math.PI * 2)
        g.stroke()
      }
    }
    if (w.power.fan > 0 && w.status === "running" && this.project(r.x + 0.55, r.y + 1.55, r.z)) {
      g.save()
      g.translate(this.px, this.py)
      g.rotate(Math.sin(input.time * 10) * 0.5)
      g.scale(this.ps / 70, this.ps / 70)
      drawPowerIcon(g, "fan", 18)
      g.restore()
    }
    this.emitTrail(input)
  }

  private emitTrail(input: SceneInput): void {
    const w = input.world
    if (w.status !== "running" || input.calm || w.timeScale < 0.5) return
    const r = w.runner
    this.trailT -= input.dt
    const gold = w.power.gold > 0
    const trail = input.look.trail
    if (this.trailT > 0 || (trail === "none" && !gold && !w.flying)) return
    this.trailT = w.flying ? 0.03 : 0.05
    const x = r.x + (Math.random() - 0.5) * 0.4
    const y = r.y + 0.3 + Math.random() * 0.6
    const z = r.z - 0.4
    if (gold) this.particles.add(SPARK, x, y + 0.4, z, (Math.random() - 0.5) * 2, 1 + Math.random(), -2, 0.5, 0.08, "#ffe066", 2)
    if (w.flying) this.particles.add(PUFF, r.x, r.y - 0.1, z, 0, 0, -w.speed * 0.3, 0.6, 0.18, "rgba(255,255,255,0.6)", 0)
    if (trail === "confetti") this.particles.add(CONFETTI, x, y, z, (Math.random() - 0.5) * 3, 2, -3, 0.9, 0.11, CONFETTI_COLORS[(Math.random() * 5) | 0] as string, 6)
    else if (trail === "petals") this.particles.add(CONFETTI, x, y, z, (Math.random() - 0.5) * 2, 1, -2, 1.2, 0.1, Math.random() < 0.5 ? "#ffb3cf" : "#ffe0ec", 2)
    else if (trail === "sparkle") this.particles.add(SPARK, x, y, z, (Math.random() - 0.5) * 1.5, 1.5, -2, 0.7, 0.07, Math.random() < 0.5 ? "#ffffff" : "#bfe6ff", 1)
    else if (trail === "ribbon") {
      const hue = (input.time * 120) % 360
      this.particles.add(PUFF, r.x, r.y + 0.6, z, 0, 0, -1, 0.5, 0.16, `hsl(${hue} 90% 65%)`, 0)
    }
  }

  // ─── Particles ─────────────────────────────────────────────────────────────

  private drawParticles(input: SceneInput): void {
    const g = this.g
    const P = this.particles
    if (!input.dim) P.update(input.dt)
    for (let i = 0; i < P.count; i++) {
      if (!this.project(P.x[i] as number, P.y[i] as number, P.z[i] as number)) continue
      const t = (P.life[i] as number) / (P.span[i] as number)
      const size = (P.size[i] as number) * this.ps
      if (size < 0.4) continue
      const k = P.kind[i]
      g.fillStyle = P.color[i] as string
      if (k === CONFETTI) {
        const a = P.rot[i] as number
        const c = Math.cos(a) * size
        const s = Math.sin(a) * size * 0.6
        g.globalAlpha = Math.min(1, t * 3)
        g.beginPath()
        g.moveTo(this.px + c, this.py + s)
        g.lineTo(this.px - s, this.py + c * 0.6)
        g.lineTo(this.px - c, this.py - s)
        g.closePath()
        g.fill()
      } else if (k === SPARK) {
        g.globalAlpha = Math.min(1, t * 2)
        const r = size * (0.4 + t * 0.6)
        g.fillRect(this.px - r, this.py - r, r * 2, r * 2)
      } else {
        g.globalAlpha = t * 0.7
        g.beginPath()
        g.arc(this.px, this.py, size * (1.6 - t), 0, Math.PI * 2)
        g.fill()
      }
    }
    g.globalAlpha = 1
  }

  /** A burst of paper at a point in the world. */
  burst(x: number, y: number, z: number, count: number, colors: readonly string[], speed = 4): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = speed * (0.4 + Math.random() * 0.8)
      this.particles.add(CONFETTI, x, y, z, Math.cos(a) * v, 2 + Math.random() * speed, Math.sin(a) * v * 0.5, 0.7 + Math.random() * 0.6, 0.09 + Math.random() * 0.08, colors[i % colors.length] as string, 9)
    }
  }

  sparkle(x: number, y: number, z: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      this.particles.add(SPARK, x, y, z, Math.cos(a) * 2.2, Math.sin(a) * 2.2 + 1, -1, 0.35 + Math.random() * 0.2, 0.07, color, 0)
    }
  }

  puff(x: number, y: number, z: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) this.particles.add(PUFF, x + (Math.random() - 0.5) * 0.8, y + 0.1, z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 2, 0.6, -1.5, 0.45, 0.2, color, 0)
  }

  // ─── Screen effects ────────────────────────────────────────────────────────

  private drawSpeedLines(input: SceneInput): void {
    const w = input.world
    if (w.status !== "running") return
    const speed = w.speed * (w.flying ? 1.25 : 1) * w.timeScale
    const amount = Math.max(0, (speed - 14) / 10)
    if (amount <= 0) return
    const g = this.g
    const W = this.W
    const H = this.H
    const cx = this.cx
    const cy = this.hy
    const n = Math.min(this.speedSeed.length, Math.floor(8 + amount * 28))
    g.strokeStyle = `rgba(255,255,255,${Math.min(0.35, 0.12 + amount * 0.2)})`
    g.lineWidth = Math.max(1, this.dpr * 1.5)
    g.beginPath()
    const t = input.time * 3.5
    for (let i = 0; i < n; i++) {
      const seed = this.speedSeed[i] as number
      const a = seed * Math.PI * 2
      const phase = (t + seed * 7) % 1
      const reach = Math.hypot(W, H) * 0.6
      const r0 = reach * (0.35 + phase * 0.65)
      const r1 = r0 + reach * 0.12 * (0.5 + amount)
      const dx = Math.cos(a)
      const dy = Math.sin(a) * 0.8
      // Only near the edges: the middle stays clear.
      if (Math.abs(dx) < 0.45 && Math.abs(dy) < 0.45) continue
      g.moveTo(cx + dx * r0, cy + dy * r0)
      g.lineTo(cx + dx * r1, cy + dy * r1)
    }
    g.stroke()
  }

  private drawVignette(): void {
    if (!this.vignette) {
      const c = document.createElement("canvas")
      c.width = Math.max(1, Math.round(this.W / 4))
      c.height = Math.max(1, Math.round(this.H / 4))
      const g = c.getContext("2d")
      if (g) {
        const grad = g.createRadialGradient(c.width / 2, c.height * 0.55, Math.min(c.width, c.height) * 0.35, c.width / 2, c.height * 0.55, Math.hypot(c.width, c.height) * 0.62)
        grad.addColorStop(0, "rgba(20,10,40,0)")
        grad.addColorStop(1, "rgba(20,10,40,0.28)")
        g.fillStyle = grad
        g.fillRect(0, 0, c.width, c.height)
      }
      this.vignette = c
    }
    this.g.drawImage(this.vignette, 0, 0, this.W, this.H)
  }
}

const CONFETTI_COLORS = ["#ff6b6b", "#ffd23f", "#4fb3ff", "#7be08a", "#ff7aa8"]

function hash(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return (x ^ (x >>> 16)) >>> 0
}

function hexAlpha(color: string, a: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color)
  if (!m) return `rgba(255,255,255,${a})`
  const n = Number.parseInt(m[1] as string, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

/** The sky of a land, its sun or moon, and its far skyline: painted once. */
function paintSky(g: Ctx, W: number, H: number, hy: number, b: Biome, p: Palette, dpr: number): void {
  const grad = g.createLinearGradient(0, 0, 0, hy)
  grad.addColorStop(0, p.sky[0])
  grad.addColorStop(0.6, p.sky[1])
  grad.addColorStop(1, p.sky[2])
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  // Paper rays.
  const sunX = W * 0.62
  const sunY = hy * 0.42
  const unit = Math.min(W / 1.5, hy * 2.2) / 100
  if (!b.night) {
    g.save()
    g.translate(sunX, sunY)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      g.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.04)"
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(Math.cos(a) * W, Math.sin(a) * W)
      g.lineTo(Math.cos(a + 0.22) * W, Math.sin(a + 0.22) * W)
      g.closePath()
      g.fill()
    }
    g.restore()
  } else {
    // Stars.
    let seed = 7
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W
      const y = rnd() * hy * 0.9
      const r = (0.6 + rnd() * 1.6) * dpr
      g.fillStyle = `rgba(255,245,200,${0.4 + rnd() * 0.6})`
      g.fillRect(x - r / 2, y - r / 2, r, r)
    }
  }
  // Sun or moon: a faceted disc.
  g.fillStyle = p.sunGlow
  g.beginPath()
  g.arc(sunX, sunY, unit * 16, 0, Math.PI * 2)
  g.fill()
  const n = 12
  const R = unit * 9
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2
    const a1 = ((i + 1) / n) * Math.PI * 2
    poly(
      g,
      [
        [sunX, sunY],
        [sunX + Math.cos(a0) * R, sunY + Math.sin(a0) * R],
        [sunX + Math.cos(a1) * R, sunY + Math.sin(a1) * R],
      ],
      i % 2 === 0 ? p.sun : mix(p.sun, b.night ? "#c9b98a" : "#ffd27a", 0.35),
    )
  }
  if (b.night) {
    g.fillStyle = p.sky[0]
    g.beginPath()
    g.arc(sunX + R * 0.45, sunY - R * 0.25, R * 0.85, 0, Math.PI * 2)
    g.fill()
  }
  // Paper clouds (by day).
  if (!b.night) {
    for (const [cx, cy, cr] of [
      [0.18, 0.3, 1],
      [0.42, 0.18, 0.7],
      [0.86, 0.34, 0.9],
      [1.15, 0.22, 0.8],
      [1.38, 0.32, 0.6],
    ] as const) {
      const x = cx * W
      const y = cy * hy
      const r = unit * 6 * cr
      g.fillStyle = "rgba(255,255,255,0.85)"
      for (const [dx, dy, rr] of [
        [-1.1, 0.2, 0.8],
        [0, 0, 1],
        [1.1, 0.25, 0.75],
      ] as const) {
        g.beginPath()
        g.arc(x + dx * r, y + dy * r, rr * r, Math.PI, 0)
        g.fill()
      }
      g.fillRect(x - 1.9 * r, y + 0.25 * r - 1, 3.8 * r, 0.02 * r + 2)
    }
  }
  // The far land, two folds deep.
  const base = hy + 1
  const layer = (color: string, height: number, kind: Biome["farKind"], step: number, seed: number) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, base)
    let s = seed
    const rnd = () => {
      s = (s * 16807) % 2147483647
      return s / 2147483647
    }
    for (let x = 0; x <= W + step; x += step) {
      const hgt = height * (0.5 + rnd() * 0.5)
      if (kind === "hills") {
        g.lineTo(x - step * 0.5, base - hgt)
        g.lineTo(x, base - hgt * 0.75)
      } else if (kind === "roofs") {
        g.lineTo(x - step * 0.9, base - hgt * 0.7)
        g.lineTo(x - step * 0.5, base - hgt)
        g.lineTo(x - step * 0.1, base - hgt * 0.7)
        g.lineTo(x, base - hgt * 0.4)
      } else if (kind === "sea") {
        g.lineTo(x - step * 0.5, base - hgt * 0.25)
        g.lineTo(x, base - hgt * 0.1)
      } else if (kind === "peaks") {
        g.lineTo(x - step * 0.5, base - hgt * 1.4)
        g.lineTo(x, base - hgt * 0.3)
      } else {
        g.lineTo(x - step * 0.7, base - hgt * 0.6)
        g.lineTo(x - step * 0.3, base - hgt * 0.8)
        g.lineTo(x, base - hgt * 0.5)
      }
    }
    g.lineTo(W, base)
    g.closePath()
    g.fill()
  }
  const h = hy * 0.16
  layer(p.far[0], h * 1.25, b.farKind, W / 9, 11)
  layer(p.far[1], h * 0.8, b.farKind, W / 14, 29)
  if (b.farKind === "peaks") {
    // Snow caps catch the light.
    g.fillStyle = "rgba(255,255,255,0.55)"
    g.fillRect(0, base - 2, W, 2)
  }
}
