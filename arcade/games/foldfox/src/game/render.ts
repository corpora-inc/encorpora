// The scene, in perspective from behind the runner, on a 2D canvas. The track
// is folded paper strips; everything on it is a box of flat faces, drawn far
// to near. The road bends and rolls as you go; that is only paint, the lanes
// themselves run straight.

import { type Biome, BIOMES, mix, type Palette, paletteOf } from "../biomes.ts"
import { ARCH_LOW, BLOCK_H, CART_H, cartZ, HEDGE_H, laneX, type Obstacle, OBST_HALF_W, WALL_H } from "../sim/physics.ts"
import { BIOME_LEN, biomeAt, type PowerKind, type Sheet } from "../sim/track.ts"
import { waysOf, type World } from "../sim/world.ts"
import type { AnimalId, PalId, TrailId } from "../wardrobe.ts"
import { decorSprites, drawForm, type Mood, drawPal, drawPowerIcon, drawRunner, drawSheet, type PaperLook, palPiece, poly, type Pose, powerSprite, star } from "./art.ts"
import { createFalls, type Ending } from "./falls.ts"
import { CONFETTI, Particles, PUFF, SPARK } from "./particles.ts"
import { Air, type CartSkin, drawEdge, drawRails, drawRoadDetail, drawSet, HAY_BED, hash, LANDS, SNOW_EDGE, streamAt, type View } from "./scenery.ts"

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

export type Look = { readonly animal: AnimalId; readonly paper: PaperLook; readonly trail: TrailId; readonly pal: PalId }

export type SceneInput = {
  readonly world: World
  readonly look: Look
  readonly scheme: "light" | "dark"
  readonly calm: boolean
  readonly time: number
  readonly dt: number
  /** Seconds since the crash, or -1. */
  readonly crashed: number
  /** The runner turns to look at us, and how it feels. */
  readonly face?: Mood | null
  readonly wave?: number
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
const K_EDGE = 6
const K_SET = 7
const K_RAILS = 8
const K_SHEET = 9

/** Floating words (a near miss's bonus) and rings (a star taken), in the world. */
type Label = { text: string; x: number; y: number; z: number; t: number; color: string }
type Ring = { x: number; y: number; z: number; t: number; color: string }

export class Renderer implements View {
  readonly particles = new Particles(320)
  private readonly canvas: HTMLCanvasElement
  readonly g: Ctx
  W = 1
  H = 1
  dpr = 1
  // Projection.
  private f = 1
  hy = 0
  private cx = 0
  private camX = 0
  private camY = 3
  camZ = 0
  private baseCamY = 3
  private bendX = 0
  private bendY = 0
  px = 0
  py = 0
  ps = 0
  /** 1 for everything; lower, the governor's step down, draws less small detail. */
  detail = 1
  private readonly air = new Air()
  private readonly labels: Label[] = []
  private readonly rings: Ring[] = []
  private dustT = 0
  private palX = 1.2
  private readonly glows = new Map<string, HTMLCanvasElement>()
  // Effects.
  private shakeT = 0
  private shakeMag = 0
  private flash = 0
  private squash = 1
  private squashV = 0
  private lean = 0
  private phase = 0
  private trailT = 0
  /** The land at a depth, in this run's order. */
  private land: (z: number) => number = () => 0
  // The fold under way: how many are made, and how far the last has gone over.
  private folds = 0
  private turn = 1
  private lastForm: "plane" | "boat" | "hopper" | null = null
  private readonly falls = createFalls()
  private ending: Ending = { fall: "ball", end: 0 }
  private endingFor: Obstacle | null = null
  /** The next picture is taken from where the camera should be, not on its way there. */
  private snap = true
  /** Seconds a new pal has been flying in, and which it is. */
  private palNow: PalId = "none"
  private palIn = 1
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
    this.snap = true
    this.vignette = null
    this.skies.clear()
    this.glows.clear()
  }

  shake(mag: number, time = 0.35): void {
    this.shakeMag = Math.max(this.shakeMag, mag)
    this.shakeT = Math.max(this.shakeT, time)
  }

  flashOnce(alpha: number): void {
    this.flash = Math.max(this.flash, alpha)
  }

  /** A press that cannot move it: it leans that way and comes back. */
  nudge(dir: -1 | 0 | 1): void {
    if (dir === 0) this.squash = 1.08
    else this.lean = dir * 0.95
  }

  /** Where the runner's feet and head are drawn, in CSS pixels, for the layout tool. */
  runnerBox(world: World, cssW: number): { readonly x: number; readonly top: number; readonly feet: number } {
    const k = cssW / this.W
    this.project(world.runner.x, world.runner.y, world.runner.z)
    const [x, feet] = [this.px * k, this.py * k]
    this.project(world.runner.x, world.runner.y + 1.5, world.runner.z)
    return { x, top: this.py * k, feet }
  }

  /** A landing or take-off: squash (< 1) or stretch (> 1). */
  bounce(amount: number): void {
    this.squash = amount
    this.squashV = 0
  }

  project(x: number, y: number, z: number): boolean {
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
    this.land = (z) => w.landAt(z)

    // Camera: behind, a little lag sideways, rising with the runner (all the way up on a plane).
    const targetX = r.x * 0.55
    const targetY = this.baseCamY + r.y * (w.flying ? 0.92 : 0.55)
    const k = Math.min(1, dt * 7)
    this.camX += (targetX - this.camX) * k
    this.camY += (targetY - this.camY) * Math.min(1, dt * 5)
    if (this.snap || Math.abs(this.camY - targetY) > 8) this.camY = targetY
    if (this.snap) this.camX = targetX
    this.snap = false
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
    drawRoadDetail(
      this,
      (z) => this.land(z),
      (z) => paletteOf(this.land(z), input.scheme),
      input.time,
      this.detail,
    )
    this.gather(input)
    this.drawItems(input)
    this.drawParticles(input)
    this.drawMarks(input)
    g.setTransform(1, 0, 0, 1, 0, 0)
    this.air.draw(this, this.land(r.z), w.status === "running" ? w.speed * w.timeScale : 0, input.dim ? 0 : dt, input.time, calm, this.detail)
    if (!calm && !input.dim) this.drawSpeedLines(input)
    if (!input.dim) this.drawPowerGlow(input)
    this.drawVignette()
    if (this.flash > 0) {
      if (!calm) {
        g.fillStyle = `rgba(255,255,255,${this.flash})`
        g.fillRect(0, 0, this.W, this.H)
      }
      this.flash = Math.max(0, this.flash - dt * 3)
    }
    if (input.dim) {
      g.fillStyle = "rgba(24,18,48,0.46)"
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
    const cur = this.land(r.z)
    const into = r.z - absBiome * BIOME_LEN
    // Cross-fade over the first stretch of a new land.
    const t = absBiome > 0 ? Math.min(1, into / 60) : 1
    const shift = -this.W * 0.25 - this.bendX * 9000 * this.f * 0.0035
    const drawOne = (biome: number, alpha: number) => {
      const sky = this.skyFor(biome, input.scheme)
      g.globalAlpha = alpha
      g.drawImage(sky, Math.max(-this.W * 0.5, Math.min(0, shift)), 0)
    }
    if (t < 1) drawOne(this.land(absBiome * BIOME_LEN - 1), 1)
    drawOne(cur, t)
    g.globalAlpha = 1
  }

  // ─── The ground: paper strips ──────────────────────────────────────────────

  private drawGround(input: SceneInput): void {
    const g = this.g
    const W = this.W
    const H = this.H
    const p0 = paletteOf(this.land(input.world.runner.z), input.scheme)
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
      const biome = this.land(zFar)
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
      // Sides: alternate strips, in this land's colour; water under a bridge.
      const water = LANDS[biome]?.stream === true && streamAt(zFar - 0.1)
      if (water) {
        quad(0, 2, odd ? "#5bb8e8" : "#4aa8dc")
        quad(7, 9, odd ? "#5bb8e8" : "#4aa8dc")
      } else if (odd || biome !== this.land(input.world.runner.z)) {
        quad(0, 1, odd ? p.side[1] : p.side[0])
        quad(8, 9, odd ? p.side[1] : p.side[0])
      }
      // The kerb: paper tape in two tones, so the edge streams past.
      const kerb = odd ? p.edge : mix(p.edge, "#ffffff", 0.45)
      if (!water) {
        quad(1, 2, kerb)
        quad(7, 8, kerb)
      }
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
    // Things beside the track: a cell every 5 m each side, chosen by a hash; bigger ones further out.
    const c0 = Math.floor(z0 / 5)
    const c1 = Math.floor(z1 / 5)
    for (let c = c0; c <= c1; c++) {
      for (const side of [-1, 1]) {
        const h = hash(c * 2 + (side > 0 ? 1 : 0))
        if (h % 10 >= 8) continue
        const z = c * 5 + ((h >>> 5) % 4)
        if (z < z0 || z > z1) continue
        this.push(z, K_DECOR, null, side * (5.6 + ((h >>> 9) % 6) * 1.1), h)
      }
    }
    const f0 = Math.floor(z0 / 9)
    const f1 = Math.floor(z1 / 9)
    for (let c = f0; c <= f1; c++) {
      for (const side of [-1, 1]) {
        const h = hash(c * 2 + (side > 0 ? 1 : 0) + 77777)
        if (h % 10 >= 7) continue
        const z = c * 9 + ((h >>> 5) % 6)
        if (z < z0 + 6 || z > z1) continue
        this.push(z, K_DECOR, null, side * (13 + ((h >>> 9) % 8) * 1.6), h)
      }
    }
    // Close at the road's edge, every 4 m each side: these whip past and sell the speed.
    const near = this.camZ + (this.detail < 1 ? 45 : 70)
    for (let z = Math.ceil(z0 / 4) * 4; z <= near; z += 4) {
      if (LANDS[this.land(z)]?.stream && streamAt(z)) continue
      for (const side of [-1, 1]) this.push(z, K_EDGE, null, side, hash(Math.round(z) * 3 + side))
    }
    // Set pieces: bunting, lantern strings, leaping fish, ice and star arches, each land its own.
    const zs = z0
    for (let b = biomeAt(zs); b <= biomeAt(z1); b++) {
      const which = this.land(b * BIOME_LEN + 1)
      const land = LANDS[which]
      if (!land) continue
      const start = b * BIOME_LEN + 30
      const end = (b + 1) * BIOME_LEN - 20
      const every = land.setEvery
      for (let z = start + Math.max(0, Math.ceil((zs - start) / every)) * every; z <= Math.min(end, z1); z += every) {
        if (land.set === "ice-arches") {
          for (let i = 0; i < 6; i++) if (z + i * 4 >= zs && z + i * 4 <= z1) this.push(z + i * 4, K_SET, null, which, i)
        } else this.push(z, K_SET, null, which, hash(Math.round(z)))
      }
      if (land.stream) {
        for (let z = Math.floor(Math.max(zs, b * BIOME_LEN) / 150) * 150 + 84; z <= Math.min(end, z1); z += 150) if (z + 6 >= zs && z >= b * BIOME_LEN) this.push(z, K_RAILS, null, z, z + 6)
      }
    }
    // A gate into each new land.
    const g0 = Math.ceil(z0 / BIOME_LEN)
    for (let b = g0; b * BIOME_LEN <= z1; b++) if (b > 0) this.push(b * BIOME_LEN, K_GATE, null, b)
    for (const sheet of w.track.sheets) if (!sheet.taken && sheet.z >= z0 && sheet.z <= z1) this.push(sheet.z, K_SHEET, sheet)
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
      else if (it.kind === K_EDGE) {
        const land = LANDS[this.land(it.z)]
        if (land) drawEdge(this, land.edge, it.a, it.z, it.b, paletteOf(this.land(it.z), input.scheme), input.time)
      } else if (it.kind === K_SET) {
        const land = LANDS[it.a]
        if (land) drawSet(this, land.set, it.z, it.b, input.time)
      } else if (it.kind === K_SHEET) this.drawHanging(it.ref as Sheet, input)
      else if (it.kind === K_RAILS) drawRails(this, it.a, it.b)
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
    const i = this.land(z)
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
    } else if (o.kind === "cart" && (LANDS[this.land(o.z)]?.cart ?? "lantern") !== "lantern") {
      this.drawRoller(LANDS[this.land(o.z)]?.cart ?? "hay", p, x, cartZ(o, input.world.runner.z), o, input)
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

  /** A cart in each land's own shape: a hay wagon, a barrel, a snowball, a comet. Same size, same rule: go round it. */
  private drawRoller(skin: CartSkin, p: Palette, x: number, z: number, o: Obstacle, input: SceneInput): void {
    const g = this.g
    const hw = OBST_HALF_W
    this.shadow(x, 0, z + o.len * 0.5, hw, 1.2)
    const spin = input.time * 9
    if (skin === "hay") {
      if (!this.box(x - hw * 0.9, x + hw * 0.9, 0.3, 0.85, z, z + o.len, HAY_BED, "#b5782e", "#5c340b")) return
      if (!this.box(x - hw * 0.85, x + hw * 0.85, 0.85, CART_H, z + 0.1, z + o.len - 0.1, "#f2d36b", "#ffe9a0", "#d4b04a")) return
      // Straws sticking out, and the wheels turning.
      if (this.project(x, CART_H, z + 0.1)) {
        const s = this.ps
        g.strokeStyle = "#c99a2e"
        g.lineWidth = Math.max(1, 0.04 * s)
        g.beginPath()
        for (let i = 0; i < 7; i++) {
          const dx = (i - 3) * 0.22 * s
          g.moveTo(this.px + dx, this.py + 0.15 * s)
          g.lineTo(this.px + dx * 1.15, this.py - 0.12 * s)
        }
        g.stroke()
      }
      this.wheels(x, z, "#5b3a1e", spin)
    } else if (skin === "barrel") {
      // Lying across the lane, rolling at you: the round end faces you.
      if (!this.project(x, 0.78, z)) return
      const s = this.ps
      const r = 0.78 * s
      const cx = this.px
      const cy = this.py
      if (this.project(x, 0.78, z + o.len)) {
        g.fillStyle = "#7a4f2c"
        g.beginPath()
        g.moveTo(cx - r, cy)
        g.lineTo(this.px - r * (this.ps / s), this.py)
        g.lineTo(this.px + r * (this.ps / s), this.py)
        g.lineTo(cx + r, cy)
        g.closePath()
        g.fill()
      }
      g.fillStyle = "#a8743f"
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = "#5a3a1e"
      g.lineWidth = Math.max(1, 0.08 * s)
      g.beginPath()
      g.arc(cx, cy, r * 0.92, 0, Math.PI * 2)
      g.moveTo(cx + Math.cos(spin) * r * 0.9, cy + Math.sin(spin) * r * 0.9)
      g.lineTo(cx - Math.cos(spin) * r * 0.9, cy - Math.sin(spin) * r * 0.9)
      g.moveTo(cx + Math.cos(spin + 1.57) * r * 0.9, cy + Math.sin(spin + 1.57) * r * 0.9)
      g.lineTo(cx - Math.cos(spin + 1.57) * r * 0.9, cy - Math.sin(spin + 1.57) * r * 0.9)
      g.stroke()
      g.fillStyle = "rgba(255,255,255,0.18)"
      g.beginPath()
      g.arc(cx - r * 0.3, cy - r * 0.3, r * 0.45, 0, Math.PI * 2)
      g.fill()
    } else if (skin === "snowball") {
      if (!this.project(x, 0.8, z + 0.6)) return
      const s = this.ps
      const r = 0.85 * s
      g.fillStyle = "#ffffff"
      g.strokeStyle = SNOW_EDGE
      g.lineWidth = Math.max(1.5, 0.07 * s)
      g.beginPath()
      g.arc(this.px, this.py, r, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      g.fillStyle = "rgba(120,150,210,0.35)"
      g.beginPath()
      g.arc(this.px + r * 0.25, this.py + r * 0.2, r * 0.8, -0.3, 2.2)
      g.fill()
      // Lumps of snow turning with it.
      g.fillStyle = "#e3edff"
      for (let i = 0; i < 4; i++) {
        const a = spin * 0.6 + (i * Math.PI) / 2
        const ry = Math.sin(a) * r * 0.55
        if (Math.cos(a) < 0) continue
        g.beginPath()
        g.arc(this.px + (i - 1.5) * r * 0.35, this.py + ry, r * 0.16, 0, Math.PI * 2)
        g.fill()
      }
      // Snow kicked up in front.
      if (this.project(x, 0.05, z - 0.2)) {
        g.fillStyle = "rgba(255,255,255,0.8)"
        g.beginPath()
        g.ellipse(this.px, this.py, r * 1.1, r * 0.18, 0, 0, Math.PI * 2)
        g.fill()
      }
    } else if (skin === "drum") {
      // A great red drum on its side, its pale skin facing you, studs going round.
      if (!this.project(x, 0.8, z)) return
      const s = this.ps
      const r = 0.8 * s
      const cx = this.px
      const cy = this.py
      if (this.project(x, 0.8, z + o.len)) {
        const k = this.ps / s
        poly(g, [[cx - r, cy], [this.px - r * k, this.py], [this.px + r * k, this.py], [cx + r, cy]], p.cart[1])
        g.fillStyle = p.cart[1]
        g.beginPath()
        g.arc(this.px, this.py, r * k, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = p.cart[0]
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#fff0dc"
      g.beginPath()
      g.arc(cx, cy, r * 0.72, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#ffd86b"
      for (let i = 0; i < 8; i++) {
        const a = spin + (i * Math.PI) / 4
        g.beginPath()
        g.arc(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86, r * 0.07, 0, Math.PI * 2)
        g.fill()
      }
      // Three commas chasing each other on the skin.
      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI * 2) / 3
        g.fillStyle = p.cart[0]
        g.beginPath()
        g.arc(cx + Math.cos(a) * r * 0.32, cy + Math.sin(a) * r * 0.32, r * 0.2, 0, Math.PI * 2)
        g.fill()
      }
    } else if (skin === "shell") {
      // A spiral shell bowling along the sand.
      if (!this.project(x, 0.78, z)) return
      const s = this.ps
      const r = 0.78 * s
      g.save()
      g.translate(this.px, this.py)
      g.rotate(spin * 0.8)
      const n = 11
      const ring: [number, number][] = []
      for (let i = 0; i < n; i++) ring.push([Math.cos((i / n) * Math.PI * 2) * r * (i % 2 === 0 ? 1.04 : 0.92), Math.sin((i / n) * Math.PI * 2) * r * (i % 2 === 0 ? 1.04 : 0.92)])
      for (let i = 0; i < n; i++) poly(g, [[0, 0], ring[i] as [number, number], ring[(i + 1) % n] as [number, number]], i % 2 === 0 ? p.cart[0] : mix(p.cart[0], "#ffffff", 0.25))
      g.strokeStyle = "#ffe3f3"
      g.lineCap = "round"
      g.lineWidth = Math.max(1.5, 0.11 * s)
      g.beginPath()
      for (let i = 0; i <= 26; i++) {
        const a = i * 0.42
        const q = r * 0.86 * (1 - i / 28)
        if (i === 0) g.moveTo(Math.cos(a) * q, Math.sin(a) * q)
        else g.lineTo(Math.cos(a) * q, Math.sin(a) * q)
      }
      g.stroke()
      g.restore()
      if (this.project(x, 0.05, z - 0.2)) {
        g.fillStyle = "rgba(255,240,205,0.8)"
        g.beginPath()
        g.ellipse(this.px, this.py, r, r * 0.15, 0, 0, Math.PI * 2)
        g.fill()
      }
    } else if (skin === "thunder") {
      // A small cross cloud, low over the road, with a bolt under it.
      if (!this.project(x, 0.95 + Math.sin(input.time * 5 + o.id) * 0.05, z)) return
      const s = this.ps
      const cx = this.px
      const cy = this.py
      const flash = (input.time * 2 + o.id * 0.37) % 1 < 0.75
      poly(g, [[cx + 0.05 * s, cy + 0.1 * s], [cx - 0.24 * s, cy + 0.6 * s], [cx - 0.02 * s, cy + 0.56 * s], [cx - 0.14 * s, cy + 0.98 * s], [cx + 0.26 * s, cy + 0.42 * s], [cx + 0.04 * s, cy + 0.46 * s], [cx + 0.24 * s, cy + 0.1 * s]], flash ? "#ffd23f" : "#fff6c4")
      for (const [dx, dy, r] of [
        [-0.5, 0.05, 0.38],
        [0.5, 0.05, 0.36],
        [-0.18, -0.2, 0.46],
        [0.26, -0.18, 0.42],
        [0, 0.1, 0.42],
      ] as const) {
        g.fillStyle = dy < -0.1 ? mix(p.cart[0], "#ffffff", 0.16) : p.cart[0]
        g.beginPath()
        g.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2)
        g.fill()
      }
      // Its brows are down, but it is only a cloud.
      g.strokeStyle = "#ffffff"
      g.lineCap = "round"
      g.lineWidth = Math.max(1.5, 0.07 * s)
      g.beginPath()
      for (const side of [-1, 1]) {
        g.moveTo(cx + side * 0.34 * s, cy - 0.18 * s)
        g.lineTo(cx + side * 0.12 * s, cy - 0.08 * s)
      }
      g.stroke()
      g.fillStyle = "#ffffff"
      for (const side of [-1, 1]) {
        g.beginPath()
        g.arc(cx + side * 0.22 * s, cy + 0.03 * s, 0.07 * s, 0, Math.PI * 2)
        g.fill()
      }
    } else {
      // A comet: a bright star on a tail of light, low over the road.
      if (!this.project(x, 0.9, z)) return
      const s = this.ps
      const hx = this.px
      const hy2 = this.py
      if (this.project(x, 1.1, z + o.len + 2.5)) {
        const grad = g.createLinearGradient(hx, hy2, this.px, this.py)
        grad.addColorStop(0, "rgba(255,230,140,0.85)")
        grad.addColorStop(1, "rgba(255,180,240,0)")
        g.fillStyle = grad
        g.beginPath()
        g.moveTo(hx - 0.7 * s, hy2)
        g.lineTo(this.px, this.py)
        g.lineTo(hx + 0.7 * s, hy2)
        g.closePath()
        g.fill()
      }
      g.fillStyle = "rgba(255,240,170,0.35)"
      g.beginPath()
      g.arc(hx, hy2, 1.0 * s, 0, Math.PI * 2)
      g.fill()
      const size = 1.25 * s
      g.save()
      g.translate(hx, hy2)
      g.rotate(spin * 0.3)
      g.drawImage(star(), -size / 2, -size / 2, size, size)
      g.restore()
    }
    void p
  }

  private wheels(x: number, z: number, color: string, a: number): void {
    const g = this.g
    for (const side of [-1, 1]) {
      if (!this.project(x + side * OBST_HALF_W * 0.62, 0.28, z)) return
      const r = 0.28 * this.ps
      g.fillStyle = color
      g.beginPath()
      g.arc(this.px, this.py, r, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = "rgba(255,255,255,0.6)"
      g.lineWidth = Math.max(1, r * 0.18)
      g.beginPath()
      g.moveTo(this.px + Math.cos(a) * r * 0.7, this.py + Math.sin(a) * r * 0.7)
      g.lineTo(this.px - Math.cos(a) * r * 0.7, this.py - Math.sin(a) * r * 0.7)
      g.stroke()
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
    } else if (b.wallSkin === "screen") {
      // A folding screen: three gold-edged panels, a blossom branch across them.
      g.strokeStyle = p.wall[3]
      g.lineWidth = Math.max(1, 0.07 * s)
      g.strokeRect(cx - (hw - 0.08) * s, cy - (top * 0.5 - 0.08) * s, (hw - 0.08) * 2 * s, (top - 0.16) * s)
      g.beginPath()
      for (const dx of [-0.28, 0.28]) {
        g.moveTo(cx + dx * s, cy - top * 0.5 * s)
        g.lineTo(cx + dx * s, cy + top * 0.5 * s)
      }
      g.stroke()
      g.strokeStyle = "#2e0d18"
      g.lineWidth = Math.max(1, 0.08 * s)
      g.beginPath()
      g.moveTo(cx - 0.72 * s, cy + 0.75 * s)
      g.quadraticCurveTo(cx - 0.2 * s, cy + 0.1 * s, cx + 0.6 * s, cy - 0.65 * s)
      g.stroke()
      for (const [i, [dx, dy]] of (
        [
          [-0.5, 0.42],
          [-0.1, 0.08],
          [0.18, -0.32],
          [0.5, -0.5],
          [0.42, -0.05],
        ] as const
      ).entries()) {
        g.fillStyle = i % 2 === 0 ? "#ffd3e0" : "#ff9dbd"
        g.beginPath()
        g.arc(cx + dx * s, cy + dy * s, 0.13 * s, 0, Math.PI * 2)
        g.fill()
      }
    } else if (b.wallSkin === "coral") {
      // A coral stack: knobs along the top, holes through it, a starfish holding on.
      for (const [dx, r] of [
        [-0.6, 0.26],
        [-0.2, 0.34],
        [0.24, 0.28],
        [0.62, 0.24],
      ] as const) {
        g.fillStyle = p.wall[1]
        g.beginPath()
        g.arc(cx + dx * s, cy - top * 0.5 * s, r * s, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = p.wall[2]
      for (const [dx, dy, r] of [
        [-0.45, -0.55, 0.13],
        [0.4, -0.75, 0.1],
        [-0.55, 0.7, 0.11],
        [0.5, 0.55, 0.15],
      ] as const) {
        g.beginPath()
        g.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2)
        g.fill()
      }
      const pts: [number, number][] = []
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5 + 0.2
        const r = (i % 2 === 0 ? 0.42 : 0.17) * s
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
      }
      poly(g, pts, p.wall[3])
    } else if (b.wallSkin === "keep") {
      // A castle gate: battlements, a shut door, a pennant.
      g.fillStyle = p.wall[1]
      for (const dx of [-0.68, -0.23, 0.23, 0.68]) g.fillRect(cx + (dx - 0.15) * s, cy - (top * 0.5 + 0.26) * s, 0.3 * s, 0.3 * s)
      poly(g, [[cx - 0.4 * s, cy + top * 0.5 * s], [cx - 0.4 * s, cy + 0.1 * s], [cx, cy - 0.35 * s], [cx + 0.4 * s, cy + 0.1 * s], [cx + 0.4 * s, cy + top * 0.5 * s]], p.wall[2])
      g.strokeStyle = p.wall[1]
      g.lineWidth = Math.max(1, 0.05 * s)
      g.beginPath()
      g.moveTo(cx, cy - 0.35 * s)
      g.lineTo(cx, cy + top * 0.5 * s)
      g.stroke()
      const wave = Math.sin(o.z + cx * 0.01) * 0.05
      poly(g, [[cx, cy - (top * 0.5 + 0.95) * s], [cx + 0.6 * s, cy - (top * 0.5 + 0.75 + wave) * s], [cx, cy - (top * 0.5 + 0.5) * s]], p.wall[3])
      g.strokeStyle = p.wall[2]
      g.beginPath()
      g.moveTo(cx, cy - top * 0.5 * s)
      g.lineTo(cx, cy - (top * 0.5 + 0.98) * s)
      g.stroke()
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

  private drawStar(s: { z: number; lane: number; y: number; pal?: true }, input: SceneInput): void {
    const bob = Math.sin(input.time * 3 + s.z) * 0.08
    if (!this.project(laneX(s.lane), s.y + bob, s.z)) return
    if (s.pal) {
      // A pal piece: bigger, turning slowly, in a glow that breathes.
      const g = this.g
      const size = 0.95 * this.ps
      const pulse = 1 + Math.sin(input.time * 5) * 0.12
      g.fillStyle = "rgba(200,140,255,0.3)"
      g.beginPath()
      g.arc(this.px, this.py, size * 0.85 * pulse, 0, Math.PI * 2)
      g.fill()
      const w = size * (0.55 + 0.45 * Math.abs(Math.cos(input.time * 1.8)))
      g.drawImage(palPiece(), this.px - w / 2, this.py - size / 2, w, size)
      return
    }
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
    const biome = this.land(z)
    const b = BIOMES[biome] as Biome
    const kind = b.decor[h % b.decor.length] ?? "tree"
    const list = decorSprites(biome, input.scheme, kind)
    const sp = list[(h >>> 13) % list.length]
    if (!sp) return
    if (!this.project(x, 0, z)) return
    const scale = (0.9 + ((h >>> 17) % 5) * 0.08) * (Math.abs(x) > 12 ? 1.6 : 1)
    const w = sp.w * this.ps * scale
    const hh = sp.h * this.ps * scale
    if (this.px + w / 2 < -20 || this.px - w / 2 > this.W + 20) return
    this.g.drawImage(sp.canvas, this.px - w / 2, this.py - hh, w, hh)
  }

  private drawGate(z: number, index: number, input: SceneInput): void {
    const g = this.g
    const biome = this.land(index * BIOME_LEN + 1)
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
    if (w.crashedInto !== this.endingFor) {
      this.endingFor = w.crashedInto
      if (w.crashedInto) this.ending = this.falls(w.crashedInto.kind)
    }
    const ghost = w.ghost > 0 && w.status === "running" && !w.flying
    if (ghost) g.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(input.time * 16))
    const pose: Pose = {
      phase: this.phase,
      slide: r.slide > 0 ? 1 : 0,
      air: !r.grounded,
      lean: this.lean,
      squash: this.squash,
      crumple: crumple > 0 ? Math.max(0.01, crumple) : 0,
      fall: this.ending.fall,
      end: this.ending.end,
      after: Math.max(0, Math.min(1, (input.crashed - 0.5) / 0.42)),
      plane: w.flying,
      time: input.time,
    }
    const form = w.status === "running" && crumple === 0 ? w.form : null
    if (w.folding) {
      this.drawFolding(input, this.px, this.py, s, pose)
      return
    }
    if (form !== this.lastForm) {
      this.lastForm = form
      this.folds = 0
      this.turn = 1
    }
    if (form === "boat" || form === "hopper") drawForm(g, form, this.px, this.py, s, input.look.animal, input.look.paper, pose)
    else drawRunner(g, this.px, this.py, s, input.look.animal, input.look.paper, input.face ? { ...pose, face: input.face, wave: input.wave ?? 0 } : pose)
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
    this.drawCompanion(input)
    this.emitTrail(input)
  }

  /** A sheet hung across the road on a line between two poles, waiting to be folded. */
  private drawHanging(sheet: Sheet, input: SceneInput): void {
    const g = this.g
    const sway = Math.sin(input.time * 2.2 + sheet.z) * 0.08
    const line: [number, number][] = []
    for (const side of [-1, 1]) {
      if (!this.project(side * 3.9, 0, sheet.z)) return
      const [bx, by, s] = [this.px, this.py, this.ps]
      this.project(side * 3.9, 4.3, sheet.z)
      line.push([this.px, this.py])
      g.strokeStyle = "#fff4dc"
      g.lineCap = "round"
      g.lineWidth = Math.max(1.5, 0.16 * s)
      g.beginPath()
      g.moveTo(bx, by)
      g.lineTo(this.px, this.py)
      g.stroke()
    }
    const [a, b] = line as [[number, number], [number, number]]
    g.strokeStyle = "rgba(60,40,70,0.8)"
    g.lineWidth = Math.max(1, 0.05 * this.ps)
    g.beginPath()
    g.moveTo(a[0], a[1])
    g.quadraticCurveTo((a[0] + b[0]) / 2, a[1] + 0.5 * this.ps, b[0], b[1])
    g.stroke()
    if (!this.project(sway, 2.75, sheet.z)) return
    const s = this.ps
    g.fillStyle = `rgba(255,255,255,${0.22 + 0.1 * Math.sin(input.time * 4)})`
    g.beginPath()
    g.arc(this.px, this.py, 1.9 * s, 0, Math.PI * 2)
    g.fill()
    g.save()
    g.translate(this.px, this.py)
    g.rotate(sway * 0.6)
    drawSheet(g, 1.2 * s, input.look.paper, [], 1, waysOf(sheet, input.world.folded + input.world.counts.folds)[0] ?? null, input.time)
    g.scale(s / 40, s / 40)
    drawPowerIcon(g, sheet.form, 20)
    g.restore()
  }

  /** The fold: the runner turns round to us, holding up the sheet the child is folding. */
  private drawFolding(input: SceneInput, x: number, y: number, s: number, pose: Pose): void {
    const g = this.g
    const f = input.world.folding
    if (!f) return
    if (f.step !== this.folds) {
      this.folds = f.step
      this.turn = f.step === 0 ? 1 : 0
    }
    this.turn = Math.min(1, this.turn + input.dt * (input.calm ? 8 : 4.5))
    const float = input.calm ? 0 : Math.sin(input.time * 3) * 0.05
    // In the middle of the frame, where the finger is shown (`.hint.folding`), whichever lane the runner is in.
    const tall = this.H > this.W
    const cx = this.W / 2
    const cy = this.H * (tall ? 0.53 : 0.43) - float * s
    const size = Math.min(1.45 * s, this.H * (tall ? 0.125 : 0.17))
    g.fillStyle = "rgba(255,255,255,0.28)"
    g.beginPath()
    g.arc(cx, cy, size * 1.5, 0, Math.PI * 2)
    g.fill()
    drawRunner(g, x, y, s, input.look.animal, input.look.paper, { ...pose, slide: 0, air: false, squash: 1, crumple: 0, plane: false, lean: 0, face: f.step === 0 ? "wow" : "happy", wave: 1 })
    g.save()
    g.translate(cx, cy)
    drawSheet(g, size, input.look.paper, f.ways.slice(0, f.step), this.turn, this.turn >= 1 ? f.want : null, input.time)
    g.restore()
  }

  /** The paper pal: beside the runner, on the side with more room, bobbing. */
  private drawCompanion(input: SceneInput): void {
    const id = input.look.pal
    if (id !== this.palNow) {
      // A new one flies in from high ahead, round to its place.
      this.palIn = this.palNow === "none" && id !== "none" && input.world.distance > 5 ? 0 : 1
      this.palNow = id
    }
    if (id === "none" || input.crashed >= 0) return
    this.palIn = Math.min(1, this.palIn + input.dt / 1.6)
    const away = (1 - this.palIn) ** 2
    const r = input.world.runner
    const out = input.world.flying ? 1.9 : 1.25
    const want = r.lane === 2 ? -out : out
    this.palX += (want - this.palX) * Math.min(1, input.dt * 3)
    // It keeps just behind the runner's shoulder, low, so it never covers what is ahead; the whale swims high and wide.
    const big = id === "whale"
    const bob = Math.sin(input.time * (big ? 1.6 : 3.2)) * (big ? 0.2 : 0.14)
    const y = r.y + (big ? 3.6 : 0.62) + bob
    if (!this.project(r.x + this.palX * (big ? 2.1 : 1) * (1 + away * 2 * Math.cos(this.palIn * 9)), y + away * 4.5, r.z + (big ? -0.5 : -0.9) + away * 16)) return
    const g = this.g
    g.save()
    g.translate(this.px, this.py)
    if (this.palX < 0) g.scale(-1, 1)
    drawPal(g, id, this.ps * (big ? 0.8 : 0.44) * (1 + away), input.time)
    g.restore()
  }

  private emitTrail(input: SceneInput): void {
    const w = input.world
    if (w.status !== "running" || input.calm || w.timeScale < 0.5) return
    const r = w.runner
    // Dust behind a slide, all the way along it.
    if (r.slide > 0 && r.grounded) {
      this.dustT -= input.dt
      if (this.dustT <= 0) {
        this.dustT = 0.045
        const dust = this.land(r.z) === 3 ? "rgba(255,255,255,0.85)" : "rgba(235,215,185,0.75)"
        this.particles.add(PUFF, r.x + (Math.random() - 0.5) * 0.7, r.support + 0.08, r.z - 0.5, (Math.random() - 0.5) * 1.5, 0.8, -3, 0.4, 0.17, dust, 0)
      }
    }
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
    else if (trail === "leaves") this.particles.add(CONFETTI, x, y, z, (Math.random() - 0.5) * 2, 1.2, -2, 1.1, 0.13, (["#e8833a", "#f2b01e", "#b8452a"] as const)[(Math.random() * 3) | 0] as string, 3)
    else if (trail === "bubbles") this.particles.add(PUFF, x, y, z, (Math.random() - 0.5) * 1.2, 1.4, -2, 0.9, 0.09, Math.random() < 0.5 ? "rgba(210,250,255,0.95)" : "rgba(255,225,250,0.95)", 0)
    else if (trail === "snow") this.particles.add(CONFETTI, x, y, z, (Math.random() - 0.5) * 2.2, 0.8, -1.5, 1.4, 0.1, Math.random() < 0.6 ? "#ffffff" : "#8db6ec", 1)
    else if (trail === "comet") {
      this.particles.add(SPARK, r.x, r.y + 0.6, z, (Math.random() - 0.5) * 0.6, 0.2, -4, 0.7, 0.12, "#fff3b0", 0)
      this.particles.add(PUFF, r.x, r.y + 0.6, z, 0, 0, -3, 0.45, 0.13, "rgba(255,150,90,0.8)", 0)
    }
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

  /** Words that float up from a point and fade (a near miss's bonus). */
  label(text: string, x: number, y: number, z: number, color: string): void {
    if (this.labels.length > 6) this.labels.shift()
    this.labels.push({ text, x, y, z, t: 0, color })
  }

  /** A ring that opens out from a point and fades (a star or a pal piece taken). */
  ring(x: number, y: number, z: number, color: string): void {
    if (this.rings.length > 10) this.rings.shift()
    this.rings.push({ x, y, z, t: 0, color })
  }

  /** A lane change: a flutter of paper off the far side. */
  flutter(dir: -1 | 1, x: number, y: number, z: number, colors: readonly string[]): void {
    for (let i = 0; i < 4; i++) this.particles.add(CONFETTI, x - dir * 0.4, y + 0.4 + Math.random() * 0.8, z - 0.2, -dir * (1.5 + Math.random() * 1.5), 0.6 + Math.random(), -2.5, 0.45, 0.08, colors[i % colors.length] as string, 4)
  }

  private drawMarks(input: SceneInput): void {
    const g = this.g
    const dt = input.dim ? 0 : input.dt
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i] as Ring
      ring.t += dt
      if (ring.t > 0.4) {
        this.rings.splice(i, 1)
        continue
      }
      if (!this.project(ring.x, ring.y, ring.z)) continue
      const k = ring.t / 0.4
      g.globalAlpha = 1 - k
      g.strokeStyle = ring.color
      g.lineWidth = Math.max(1, 0.1 * this.ps * (1 - k))
      g.beginPath()
      g.arc(this.px, this.py, (0.25 + k * 0.7) * this.ps, 0, Math.PI * 2)
      g.stroke()
    }
    g.textAlign = "center"
    g.textBaseline = "middle"
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i] as Label
      l.t += dt
      if (l.t > 0.9) {
        this.labels.splice(i, 1)
        continue
      }
      // It rides along with the runner, rising.
      const r = input.world.runner
      if (!this.project(r.x + (l.x - r.x) * 0.3, l.y + l.t * 1.4, r.z + 0.3)) continue
      const k = l.t / 0.9
      const pop = l.t < 0.12 ? 0.6 + (l.t / 0.12) * 0.6 : 1.2 - Math.min(0.2, (l.t - 0.12) * 0.5)
      const size = Math.max(10 * this.dpr, 0.5 * this.ps * pop)
      g.globalAlpha = 1 - k * k
      g.font = `900 ${Math.round(size)}px ui-rounded, system-ui, sans-serif`
      g.lineWidth = Math.max(2, size * 0.18)
      g.strokeStyle = "rgba(40,20,70,0.85)"
      g.strokeText(l.text, this.px, this.py)
      g.fillStyle = l.color
      g.fillText(l.text, this.px, this.py)
    }
    g.globalAlpha = 1
  }

  /** A soft glow at the frame's edges in a power-up's colour while it runs; it blinks as it ends. */
  private drawPowerGlow(input: SceneInput): void {
    const w = input.world
    if (w.status !== "running" || input.calm) return
    let kind: "plane" | "fan" | "gold" | null = null
    let left = 0
    for (const k of ["plane", "gold", "fan"] as const) {
      const t = w.power[k]
      if (t > 0 && t < 1e6) {
        kind = k
        left = t
        break
      }
    }
    if (!kind) return
    const color = kind === "plane" ? "110,198,255" : kind === "fan" ? "255,122,168" : "255,210,63"
    let glow = this.glows.get(color)
    if (!glow) {
      glow = document.createElement("canvas")
      glow.width = Math.max(1, Math.round(this.W / 4))
      glow.height = Math.max(1, Math.round(this.H / 4))
      const gg = glow.getContext("2d")
      if (gg) {
        const grad = gg.createRadialGradient(glow.width / 2, glow.height / 2, Math.min(glow.width, glow.height) * 0.42, glow.width / 2, glow.height / 2, Math.hypot(glow.width, glow.height) * 0.55)
        grad.addColorStop(0, `rgba(${color},0)`)
        grad.addColorStop(1, `rgba(${color},0.55)`)
        gg.fillStyle = grad
        gg.fillRect(0, 0, glow.width, glow.height)
      }
      this.glows.set(color, glow)
    }
    // Breathing while it runs; in its last two seconds it blinks, quicker towards the end.
    const ending = left < 2
    const a = ending ? (Math.sin(input.time * (10 + (2 - left) * 8)) > 0 ? 0.9 : 0.15) : 0.45 + 0.15 * Math.sin(input.time * 4)
    this.g.globalAlpha = a
    this.g.drawImage(glow, 0, 0, this.W, this.H)
    this.g.globalAlpha = 1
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
      } else if (kind === "mesas") {
        g.lineTo(x - step * 0.85, base - hgt * 1.1)
        g.lineTo(x - step * 0.25, base - hgt * 1.1)
        g.lineTo(x - step * 0.1, base - hgt * 0.35)
        g.lineTo(x, base - hgt * 0.3)
      } else if (kind === "reef") {
        g.lineTo(x - step * 0.75, base - hgt * 0.9)
        g.lineTo(x - step * 0.6, base - hgt * 0.4)
        g.lineTo(x - step * 0.4, base - hgt * 1.25)
        g.lineTo(x - step * 0.2, base - hgt * 0.5)
        g.lineTo(x, base - hgt * 0.7)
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
  landmarks(g, W, hy, b, p, unit)
  // A third fold, furthest and palest, for depth.
  layer(mix(p.far[0], p.haze, 0.55), h * 1.9, b.farKind === "sea" ? "hills" : b.farKind, W / 6, 5)
  layer(p.far[0], h * 1.25, b.farKind, W / 9, 11)
  layer(p.far[1], h * 0.8, b.farKind, W / 14, 29)
  if (b.farKind === "peaks") {
    // Snow caps catch the light.
    g.fillStyle = "rgba(255,255,255,0.55)"
    g.fillRect(0, base - 2, W, 2)
  }
}

/** What each land shows on its horizon, so it reads at a glance. */
function landmarks(g: Ctx, W: number, hy: number, b: Biome, p: Palette, unit: number): void {
  const base = hy + 1
  if (b.farKind === "hills") {
    // A paper balloon, striped, and windmills far off.
    const bx = W * 0.3
    const by = hy * 0.38
    const r = unit * 7
    for (let i = 0; i < 6; i++) {
      const a0 = Math.PI + (i / 6) * Math.PI
      const a1 = Math.PI + ((i + 1) / 6) * Math.PI
      poly(
        g,
        [
          [bx, by + r * 1.3],
          [bx + Math.cos(a0) * r, by + Math.sin(a0) * r],
          [bx + Math.cos(a1) * r, by + Math.sin(a1) * r],
        ],
        i % 2 === 0 ? "#ff6b6b" : "#ffd23f",
      )
    }
    g.fillStyle = "#9a6a43"
    g.fillRect(bx - r * 0.18, by + r * 1.45, r * 0.36, r * 0.3)
    for (const [fx, fh] of [
      [0.12, 0.22],
      [0.78, 0.26],
      [1.22, 0.2],
    ] as const) {
      const x = fx * W
      const top = base - hy * fh
      g.fillStyle = mix(p.far[0], "#ffffff", 0.25)
      g.fillRect(x - unit * 0.6, top, unit * 1.2, base - top)
      g.strokeStyle = mix(p.far[0], "#ffffff", 0.4)
      g.lineWidth = Math.max(1, unit * 0.5)
      g.beginPath()
      for (let i = 0; i < 4; i++) {
        const a = 0.4 + (i * Math.PI) / 2
        g.moveTo(x, top)
        g.lineTo(x + Math.cos(a) * unit * 5, top + Math.sin(a) * unit * 5)
      }
      g.stroke()
    }
  } else if (b.farKind === "roofs") {
    // Sky lanterns rising, and kites.
    let s = 3
    const rnd = () => {
      s = (s * 16807) % 2147483647
      return s / 2147483647
    }
    for (let i = 0; i < 16; i++) {
      const x = rnd() * W
      const y = hy * (0.1 + rnd() * 0.65)
      const r = unit * (0.7 + rnd() * 1.3)
      g.fillStyle = "rgba(255,190,110,0.3)"
      g.beginPath()
      g.arc(x, y, r * 2.2, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = i % 3 === 0 ? "#ffcf7a" : "#ff9f5a"
      g.fillRect(x - r * 0.7, y - r, r * 1.4, r * 2)
    }
    for (const [kx, ky, c] of [
      [0.2, 0.2, "#ff6f61"],
      [1.05, 0.15, "#4fb3ff"],
    ] as const) {
      const x = kx * W
      const y = ky * hy
      const r = unit * 3
      poly(
        g,
        [
          [x, y - r],
          [x + r * 0.7, y],
          [x, y + r * 1.3],
          [x - r * 0.7, y],
        ],
        c,
      )
      g.strokeStyle = "rgba(60,30,60,0.4)"
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(x, y + r * 1.3)
      g.quadraticCurveTo(x + r * 2, y + r * 4, x + r, y + r * 7)
      g.stroke()
    }
  } else if (b.farKind === "sea") {
    // An island with its lighthouse, sails on the line, a whale's tail.
    const ix = W * 0.85
    g.fillStyle = mix(p.far[1], "#2a6e4a", 0.5)
    g.beginPath()
    g.moveTo(ix - unit * 16, base)
    g.quadraticCurveTo(ix, base - unit * 9, ix + unit * 16, base)
    g.fill()
    g.fillStyle = "#ffffff"
    g.fillRect(ix - unit * 1.1, base - unit * 15, unit * 2.2, unit * 9)
    g.fillStyle = "#e94e4e"
    g.fillRect(ix - unit * 1.1, base - unit * 12.5, unit * 2.2, unit * 2)
    g.fillRect(ix - unit * 1.4, base - unit * 16.5, unit * 2.8, unit * 1.6)
    g.fillStyle = "rgba(255,250,200,0.7)"
    g.beginPath()
    g.moveTo(ix, base - unit * 15.7)
    g.lineTo(ix - unit * 14, base - unit * 19)
    g.lineTo(ix - unit * 14, base - unit * 13)
    g.closePath()
    g.fill()
    for (const sx of [0.22, 0.48, 1.25]) {
      const x = sx * W
      poly(
        g,
        [
          [x, base - unit * 6],
          [x + unit * 3, base - unit * 1],
          [x, base - unit * 1],
        ],
        "#ffffff",
      )
      g.fillStyle = "#8a6440"
      g.fillRect(x - unit * 2, base - unit * 1, unit * 5, unit * 0.9)
    }
    const tx = W * 0.62
    poly(
      g,
      [
        [tx, base],
        [tx - unit * 3.5, base - unit * 4],
        [tx, base - unit * 2.2],
        [tx + unit * 3.5, base - unit * 4],
      ],
      mix(p.far[1], "#1d3b5c", 0.4),
    )
  } else if (b.farKind === "peaks") {
    // Birds over the peaks.
    g.strokeStyle = "rgba(70,90,140,0.6)"
    g.lineWidth = Math.max(1, unit * 0.4)
    g.beginPath()
    for (const [bx, by] of [
      [0.25, 0.3],
      [0.29, 0.34],
      [0.33, 0.29],
      [1.1, 0.25],
    ] as const) {
      const x = bx * W
      const y = by * hy
      g.moveTo(x - unit * 1.6, y - unit * 0.6)
      g.quadraticCurveTo(x - unit * 0.6, y - unit * 1.2, x, y)
      g.quadraticCurveTo(x + unit * 0.6, y - unit * 1.2, x + unit * 1.6, y - unit * 0.6)
    }
    g.stroke()
  } else if (b.farKind === "clouds") {
    // Ribbons of light, and a ringed world.
    for (const [y0, c] of [
      [0.2, "rgba(120,255,200,0.16)"],
      [0.3, "rgba(170,140,255,0.16)"],
    ] as const) {
      g.fillStyle = c
      g.beginPath()
      g.moveTo(0, hy * y0)
      for (let x = 0; x <= W; x += W / 12) g.lineTo(x, hy * (y0 + 0.06 * Math.sin(x / (W / 5)) + 0.02 * Math.sin(x / (W / 23))))
      for (let x = W; x >= 0; x -= W / 12) g.lineTo(x, hy * (y0 + 0.1 + 0.05 * Math.sin(x / (W / 5) + 0.6)))
      g.closePath()
      g.fill()
    }
    const px = W * 0.25
    const py = hy * 0.3
    const r = unit * 5
    g.fillStyle = "#ff9ad5"
    g.beginPath()
    g.arc(px, py, r, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.25)"
    g.beginPath()
    g.arc(px - r * 0.3, py - r * 0.3, r * 0.55, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = "#fff3b0"
    g.lineWidth = Math.max(1, unit * 0.7)
    g.beginPath()
    g.ellipse(px, py, r * 1.8, r * 0.45, -0.3, 0, Math.PI * 2)
    g.stroke()
  }
}
