// The hatching: the event of the whole game, about two and a half seconds.
// The jar holds still while the egg rocks and cracks and light leaks out;
// then it bursts, the dragon fills the jar and roars (sound, a shake, light,
// the creatures thrown about in slow motion), circles once and flies off, and
// its page goes into the Book. A tap skips it. With reduced motion it is a
// glow and a fade, with no shake, zoom, flash or flight.
//
// Drawn in jar units, over the jar; the vignette and the Book's page in
// screen pixels.

import { EGG, radiusOf } from "../sim/kinds.ts"
import { sprite } from "./art.ts"
import { type DragonLook, drawDragon } from "./creatures.ts"
import { Kind, type Particles } from "./particles.ts"

const TAU = Math.PI * 2
const RAINBOW = ["#ff5f6d", "#ffa94a", "#ffe45c", "#5fe08a", "#4cc3ff", "#9b6bff"]

/** What the hatching does to the world around it. */
export type HatchWorld = {
  readonly particles: Particles
  /** The dragon roars in the game: what is near is thrown. */
  roar(): void
  /** The moment it bursts: shake, flash, sound, the name called. */
  burst(): void
  crack(step: number): void
}

const ease = (k: number) => k * k * (3 - 2 * k)
const clamp01 = (k: number) => Math.max(0, Math.min(1, k))
/** Overshoots past 1, then settles. */
const back = (k: number) => {
  const c = 1.9
  return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2
}

/** Fire, petals, starlight, snow or sparks. */
export const breathKind = (look: DragonLook) => (look.kind === "ember" || look.kind === "honey" ? Kind.Flame : look.kind === "jade" ? Kind.Confetti : look.kind === "storm" ? Kind.Spark : Kind.Star)

/** The ways a dragon takes to the air, loops and leaves: two sides of each of four flights. */
export const WAYS = 8
/** Which flight: round the jar, a figure of eight, a corkscrew out of the top, or two swoops low over the creatures. */
const flightOf = (way: number): "round" | "eight" | "corkscrew" | "swoop" => (["round", "eight", "corkscrew", "swoop"] as const)[Math.floor(way / 2) % 4] as "round"

export class Hatch {
  t = 0
  done = false
  private roared = false
  private cracks = 0
  readonly x: number
  readonly y: number
  readonly look: DragonLook
  readonly calm: boolean
  readonly first: boolean
  /** The rainbow's flight to the nest's egg, if that is how it hatched. */
  private readonly from: { x: number; y: number } | null
  private readonly seek: number
  private readonly crackFor: number
  /** Where the dragon was last drawn, for its trail and the Book's page. */
  private dx = 0
  private dy = 0

  /** Which of `WAYS`. */
  readonly way: number
  private readonly jarW: number
  private readonly jarD: number

  constructor(x: number, y: number, jar: { readonly width: number; readonly depth: number }, look: DragonLook, calm: boolean, first: boolean, from: { x: number; y: number } | null, way = 0) {
    this.way = way
    this.jarW = jar.width
    this.jarD = jar.depth
    this.x = x
    this.y = y
    this.look = look
    this.calm = calm
    this.first = first
    this.from = calm ? null : from
    this.seek = this.from ? 0.42 : 0
    this.crackFor = calm ? 0.4 : 0.75
  }

  /** When it bursts, seconds from the start. */
  get burstAt(): number {
    return this.seek + this.crackFor
  }

  private get length(): number {
    return this.burstAt + (this.calm ? 1.7 : 2.45)
  }

  /** The jar holds still until it bursts. */
  get frozen(): boolean {
    return !this.done && this.t < this.burstAt
  }

  /** The game's speed now: held, then slow while the creatures tumble, then back. */
  rate(): number {
    if (this.done) return 1
    const u = this.t - this.burstAt
    if (u < 0) return 0
    if (this.calm) return 1
    if (u < 0.85) return 0.3
    return 0.3 + 0.7 * clamp01((u - 0.85) / 0.6)
  }

  /** How far in to look at the egg (1: not at all). */
  zoom(): number {
    if (this.calm || this.done) return 1
    const c = this.t - this.seek
    if (c < 0) return 1
    if (c < this.crackFor) return 1 + 0.1 * ease(c / this.crackFor)
    return 1 + 0.1 * (1 - ease(clamp01((c - this.crackFor) / 0.25)))
  }

  /** How dark the world around it is. */
  dim(): number {
    if (this.done) return 0
    const c = this.t - this.seek
    const peak = this.calm ? 0.3 : 0.5
    if (c < 0) return peak * clamp01(this.t / Math.max(0.01, this.seek)) * 0.5
    if (c < this.crackFor) return peak * ease(c / this.crackFor)
    const u = this.t - this.burstAt
    return peak * (1 - ease(clamp01((u - 0.7) / 0.9)))
  }

  /** A tap skips it only once the dragon is out: a tap already on its way as the eggs met must not throw the moment away. */
  get skippable(): boolean {
    return !this.done && this.t >= this.burstAt + (this.calm ? 0.2 : 0.5)
  }

  skip(world: HatchWorld): void {
    if (this.done) return
    if (!this.roared) {
      this.roared = true
      world.roar()
    }
    this.done = true
  }

  update(dt: number, world: HatchWorld): void {
    if (this.done) return
    this.t += dt
    const p = world.particles
    const c = this.t - this.seek
    // The rainbow on its way.
    if (this.from && this.t < this.seek) {
      const k = this.t / this.seek
      const [x, y] = this.seekPoint(k)
      for (let i = 0; i < 3; i++) p.add(Kind.Spark, x, y, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5, 0.45, 0.14, RAINBOW[Math.floor(Math.random() * RAINBOW.length)] as string, 0)
    }
    // Three cracks, closer together.
    const marks = [0.25, 0.55, 0.8]
    while (this.cracks < marks.length && c >= (marks[this.cracks] as number) * this.crackFor) {
      world.crack(this.cracks)
      this.cracks += 1
      if (!this.calm) p.burst(this.x, this.y - radiusOf(EGG) * 0.9, "#fff1cf", 3 + this.cracks * 2, 2.5, 0.08)
    }
    if (!this.roared && this.t >= this.burstAt) {
      this.roared = true
      world.roar()
      world.burst()
      this.shell(p)
    }
    const u = this.t - this.burstAt
    // It breathes while it roars, and leaves a trail as it flies.
    if (u > 0.3 && u < 0.85 && !this.calm) this.breathe(p)
    if (u > 0.85 && !this.calm && Math.random() < 0.8) {
      p.add(Kind.Star, this.dx + (Math.random() - 0.5) * 1.2, this.dy + (Math.random() - 0.2) * 1.2, (Math.random() - 0.5) * 1.5, 1.2, 0.7, 0.16, Math.random() < 0.5 ? this.look.trim : this.look.wing, 2)
    }
    if (this.t >= this.length) this.done = true
  }

  private seekPoint(k: number): [number, number] {
    const from = this.from as { x: number; y: number }
    const e = ease(k)
    const x = from.x + (this.x - from.x) * e
    // An arc that rises a little before it falls to the egg.
    const y = from.y + (this.y - from.y) * e - Math.sin(e * Math.PI) * 2.2
    return [x, y]
  }

  /** The shell flies apart, with confetti and fireworks. */
  private shell(p: Particles): void {
    if (this.calm) {
      p.ring(this.x, this.y, 3, "#fff4c0", 0.8)
      return
    }
    const pal = ["#fff1cf", "#dcb062", "#ffffff"]
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU
      const s = 4 + Math.random() * 9
      p.add(Kind.Shard, this.x, this.y, Math.cos(a) * s, Math.sin(a) * s - 5, 1.2 + Math.random() * 0.6, 0.22 + Math.random() * 0.3, pal[i % 3] as string, 16)
    }
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * TAU
      const s = 2 + Math.random() * 10
      p.add(Kind.Confetti, this.x, this.y, Math.cos(a) * s, Math.sin(a) * s - 6, 1.8 + Math.random(), 0.15, RAINBOW[i % RAINBOW.length] as string, 7)
    }
    p.ring(this.x, this.y, 3, "#fff4c0", 0.6)
    p.ring(this.x, this.y, 6, this.look.trim, 0.9)
  }

  /** Fire, petals, starlight or sparks, from the mouth. */
  private breathe(p: Particles): void {
    const S = this.size() / 2
    const mx = this.dx + S * 1.15
    const my = this.dy - S * 0.75
    const colors = this.look.breath
    for (let i = 0; i < 2; i++) {
      const a = 0.25 + (Math.random() - 0.5) * 0.7
      const s = 6 + Math.random() * 5
      const color = colors[Math.floor(Math.random() * colors.length)] ?? "#ffffff"
      const kind = breathKind(this.look)
      p.add(kind, mx, my, Math.cos(a) * s, Math.sin(a) * s, 0.5 + Math.random() * 0.3, kind === Kind.Flame ? 0.4 : 0.18, color, kind === Kind.Confetti ? 3 : 0)
    }
  }

  /** The dragon's height in jar units: it fills the jar. */
  private size(): number {
    return this.jarW * 0.64
  }

  /** Where the dragon is, how big (times its full size), which way it faces, and how open its mouth is. */
  pose(): { x: number; y: number; k: number; face: number; mouth: number; alpha: number; flap: number } {
    const cx = this.jarW / 2
    const cy = this.jarD * 0.42
    const u = this.t - this.burstAt
    if (this.calm) {
      const alpha = u < 0.3 ? u / 0.3 : u > 1.3 ? Math.max(0, 1 - (u - 1.3) / 0.4) : 1
      return { x: cx, y: cy, k: 0.9, face: 1, mouth: clamp01(u / 0.3) * 0.7, alpha, flap: this.t * 4 }
    }
    if (u < 0.3) {
      const k = u / 0.3
      const e = ease(k)
      return { x: this.x + (cx - this.x) * e, y: this.y + (cy - this.y) * e, k: 0.25 + 0.75 * back(k), face: 1, mouth: k, alpha: 1, flap: this.t * 16 }
    }
    if (u < 0.85) {
      const hover = Math.sin(this.t * 7) * 0.15
      return { x: cx, y: cy + hover, k: 1, face: 1, mouth: 1, alpha: 1, flap: this.t * 12 }
    }
    // To the right, or the same turned round.
    const side = this.way % 2 === 0 ? 1 : -1
    const flight = flightOf(this.way)
    const w = this.jarW
    const d = this.jarD
    if (u < 1.75) {
      const k = (u - 0.85) / 0.9
      const phi = ease(k) * TAU
      const k2 = 1 - 0.35 * k
      const mouth = Math.max(0, 0.6 - k * 2)
      const flap = this.t * 18
      if (flight === "eight") return { x: cx + side * w * 0.22 * Math.sin(phi), y: cy - d * 0.09 * Math.sin(phi * 2), k: k2, face: Math.cos(phi) * side >= 0 ? 1 : -1, mouth, alpha: 1, flap }
      // Turning on the spot, up and up: its width goes with the turn.
      if (flight === "corkscrew") return { x: cx + side * w * 0.05 * Math.sin(phi * 2), y: cy - d * 0.12 * ease(k), k: k2, face: Math.cos(phi * 2) * side || 0.05, mouth, alpha: 1, flap: this.t * 26 }
      if (flight === "swoop") return { x: cx + side * w * 0.22 * Math.sin(phi), y: cy + d * 0.2 * Math.abs(Math.sin(phi)), k: k2, face: Math.cos(phi) * side >= 0 ? 1 : -1, mouth: 0.7 * Math.abs(Math.sin(phi)), alpha: 1, flap }
      // One loop round the jar, up and over.
      return { x: cx + side * w * 0.2 * Math.sin(phi), y: cy - d * 0.16 * (1 - Math.cos(phi)), k: k2, face: Math.cos(phi) * side >= 0 ? 1 : -1, mouth, alpha: 1, flap }
    }
    // Up and away, out of the jar's mouth.
    const k = clamp01((u - 1.75) / 0.6)
    const e = k * k
    const alpha = 1 - clamp01((k - 0.7) / 0.3)
    if (flight === "corkscrew") return { x: cx, y: cy - d * (0.12 + 1.1 * e), k: 0.65 - 0.2 * k, face: Math.cos(k * TAU * 2) * side || 0.05, mouth: 0, alpha, flap: this.t * 28 }
    return { x: cx + side * w * 0.9 * e, y: cy - d * 1.1 * e, k: 0.65 - 0.25 * k, face: side, mouth: 0, alpha, flap: this.t * 22 }
  }

  /** The egg, the dragon, its light: in jar units (the canvas scaled to them), `s` pixels a unit. */
  draw(g: CanvasRenderingContext2D, s: number, time: number): void {
    if (this.done) return
    if (this.t < this.burstAt) {
      if (this.from && this.t < this.seek) this.drawSeek(g)
      this.drawEgg(g, s)
      return
    }
    const pose = this.pose()
    this.dx = pose.x
    this.dy = pose.y
    const size = this.size() * pose.k
    const u = this.t - this.burstAt
    // Light behind it: a flash at the burst, then slow rays while it roars.
    g.save()
    g.globalCompositeOperation = "lighter"
    g.globalAlpha = pose.alpha
    const glow = g.createRadialGradient(pose.x, pose.y, size * 0.1, pose.x, pose.y, size * 1.3)
    glow.addColorStop(0, `rgba(255, 240, 190, ${(0.55 * (1 - clamp01((u - 1.2) / 1))).toFixed(3)})`)
    glow.addColorStop(1, "rgba(255, 240, 190, 0)")
    g.fillStyle = glow
    g.fillRect(pose.x - size * 1.4, pose.y - size * 1.4, size * 2.8, size * 2.8)
    const rays = this.calm ? 0 : 1 - clamp01((u - 0.9) / 0.5)
    if (rays > 0) {
      // Plain paint, not light: on a bright room, light would wash it all white.
      g.globalCompositeOperation = "source-over"
      g.fillStyle = this.look.trim
      g.globalAlpha = 0.2 * rays
      const n = 12
      const spin = time * 0.6
      for (let i = 0; i < n; i++) {
        const a = spin + (i / n) * TAU
        g.beginPath()
        g.moveTo(pose.x, pose.y)
        g.arc(pose.x, pose.y, size * 1.6, a, a + TAU / n / 2)
        g.closePath()
        g.fill()
      }
    }
    g.restore()
    g.save()
    g.globalAlpha = pose.alpha
    g.translate(pose.x, pose.y)
    g.scale(pose.face / s, 1 / s)
    drawDragon(g, this.look, size * s, pose.flap, time, { mouth: pose.mouth })
    g.restore()
  }

  private drawSeek(g: CanvasRenderingContext2D): void {
    const k = this.t / this.seek
    g.save()
    g.lineCap = "round"
    for (let i = 0; i < RAINBOW.length; i++) {
      g.strokeStyle = RAINBOW[i] as string
      g.lineWidth = 0.09
      g.beginPath()
      for (let j = 0; j <= 16; j++) {
        const q = Math.max(0, k - 0.35) + (Math.min(1, k) - Math.max(0, k - 0.35)) * (j / 16)
        const [x, y] = this.seekPoint(q)
        const off = (i - 2.5) * 0.08
        if (j === 0) g.moveTo(x + off, y + off)
        else g.lineTo(x + off, y + off)
      }
      g.stroke()
    }
    const [hx, hy] = this.seekPoint(k)
    g.fillStyle = "#ffffff"
    g.beginPath()
    g.arc(hx, hy, 0.28, 0, TAU)
    g.fill()
    g.restore()
  }

  /** The egg: rocking harder, cracking, light leaking through. */
  private drawEgg(g: CanvasRenderingContext2D, s: number): void {
    const c = Math.max(0, this.t - this.seek)
    const k = clamp01(c / this.crackFor)
    const R = radiusOf(EGG) * 1.2
    const wobble = this.calm ? 0 : Math.sin(c * (14 + k * 26)) * (0.04 + k * 0.16)
    g.save()
    g.translate(this.x, this.y + R * 0.15)
    // Light from inside, growing.
    g.save()
    g.globalCompositeOperation = "lighter"
    const glow = g.createRadialGradient(0, -R * 0.2, R * 0.2, 0, -R * 0.2, R * (1.6 + k * 1.4))
    glow.addColorStop(0, `rgba(255, 236, 160, ${(0.25 + k * 0.6).toFixed(3)})`)
    glow.addColorStop(1, "rgba(255, 236, 160, 0)")
    g.fillStyle = glow
    g.fillRect(-R * 3.2, -R * 3.4, R * 6.4, R * 6.4)
    g.restore()
    g.translate(0, R * 0.85)
    g.rotate(wobble)
    g.translate(0, -R * 0.85)
    const img = sprite(EGG, "none", R * s)
    const span = 2.4 * R
    g.drawImage(img, -span / 2, -span / 2, span, span)
    // The cracks, more of them as it goes, glowing.
    const lines: (readonly [number, number])[][] = [
      [
        [-0.1, -0.9],
        [0.05, -0.6],
        [-0.12, -0.35],
        [0.1, -0.1],
      ],
      [
        [-0.75, -0.2],
        [-0.45, -0.05],
        [-0.55, 0.2],
        [-0.25, 0.35],
      ],
      [
        [0.75, -0.35],
        [0.45, -0.15],
        [0.6, 0.1],
        [0.3, 0.25],
      ],
    ]
    const shown = this.cracks
    g.lineJoin = "round"
    g.lineCap = "round"
    for (let i = 0; i < shown; i++) {
      const pts = lines[i] as (readonly [number, number])[]
      for (const [width, color] of [
        [0.16, "rgba(255, 230, 140, 0.55)"],
        [0.06, "#7a4a12"],
      ] as const) {
        g.strokeStyle = color
        g.lineWidth = width
        g.beginPath()
        pts.forEach(([x, y], j) => {
          if (j === 0) g.moveTo(x * R, y * R)
          else g.lineTo(x * R, y * R)
        })
        g.stroke()
      }
    }
    g.restore()
  }

  /** The world darkens round the egg: in screen pixels, `at` the egg on screen. */
  drawDim(g: CanvasRenderingContext2D, w: number, h: number, at: { x: number; y: number }): void {
    if (this.done) return
    const d = this.dim()
    if (d <= 0.005) return
    const hole = Math.min(w, h) * 0.18
    const v = g.createRadialGradient(at.x, at.y, hole, at.x, at.y, Math.max(w, h) * 0.8)
    v.addColorStop(0, "rgba(8, 2, 20, 0)")
    v.addColorStop(1, `rgba(8, 2, 20, ${d.toFixed(3)})`)
    g.fillStyle = v
    g.fillRect(0, 0, w, h)
  }

  /** The Book's new page, popping in and flying to where the Book lives (`book`, screen pixels). */
  drawPage(g: CanvasRenderingContext2D, w: number, h: number, book: { x: number; y: number }, dpr: number, name: string): void {
    if (this.done) return
    const u = this.t - this.burstAt
    const from = this.calm ? 0.35 : 0.85
    if (u < from) return
    // The page: it pops in, holds, then flies to the Book.
    const k = u - from
    const end = this.length - this.burstAt - from
    let x = w / 2
    let y = Math.max(140 * dpr, h * 0.22)
    let scale = this.calm ? 1 : back(clamp01(k / 0.25))
    let alpha = this.calm ? clamp01(k / 0.3) : 1
    const fly = end - 0.55
    if (k > fly) {
      const q = clamp01((k - fly) / 0.5)
      if (this.calm) alpha = 1 - q
      else {
        const e = q * q
        x += (book.x - x) * e
        y += (book.y - y) * e
        scale *= 1 - 0.8 * e
        alpha = 1 - clamp01((q - 0.75) / 0.25)
      }
    }
    if (alpha <= 0.01) return
    const cw = 150 * dpr
    const ch = 132 * dpr
    g.save()
    g.globalAlpha = alpha
    g.translate(x, y)
    g.scale(scale, scale)
    g.fillStyle = "rgba(0, 0, 0, 0.3)"
    g.beginPath()
    g.roundRect(-cw / 2, -ch / 2 + 5 * dpr, cw, ch, 16 * dpr)
    g.fill()
    const paper = g.createLinearGradient(0, -ch / 2, 0, ch / 2)
    paper.addColorStop(0, "#fff8e6")
    paper.addColorStop(1, "#f3dfb6")
    g.fillStyle = paper
    g.beginPath()
    g.roundRect(-cw / 2, -ch / 2, cw, ch, 16 * dpr)
    g.fill()
    g.strokeStyle = this.look.dark
    g.lineWidth = 3 * dpr
    g.stroke()
    g.save()
    g.translate(4 * dpr, -12 * dpr)
    drawDragon(g, this.look, 66 * dpr, 1.2 + this.t * 6, this.t)
    g.restore()
    g.fillStyle = "#3a2050"
    g.font = `800 ${15 * dpr}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText(name, 0, ch / 2 - 18 * dpr, cw - 16 * dpr)
    if (this.first) {
      // A new page: a ribbon on its corner.
      g.fillStyle = "#ff5f8f"
      g.beginPath()
      g.roundRect(cw / 2 - 46 * dpr, -ch / 2 - 10 * dpr, 54 * dpr, 24 * dpr, 12 * dpr)
      g.fill()
      g.fillStyle = "#ffffff"
      g.font = `900 ${13 * dpr}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
      g.fillText("New!", cw / 2 - 19 * dpr, -ch / 2 + 2 * dpr)
    }
    g.restore()
  }
}
