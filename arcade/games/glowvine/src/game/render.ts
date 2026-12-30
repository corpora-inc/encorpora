// Drawing a course: the sky and hills, the mist, mushrooms, brambles,
// blooms, berries and moon drops, perches and the lantern gate, the vine,
// Bobbin, and the particles. All in code, in CSS pixels on a canvas scaled to
// the device. Glows are pre-drawn sprites added with "lighter": no blur
// filters, no shadows.

import type { Dot } from "../sim/aim.ts"
import { HERO_R, LEN_MIN, MIST_Y, PUFF_HOLD, PUFF_REGROW, REGROW, type Sim } from "../sim/sim.ts"
import type { Anchor, Cap, Drop, Hoop, Perch, Thorn, World, Zone } from "../sim/world.ts"
import { type Backdrop, mix, STRIP_TALL } from "./backdrop.ts"
import type { Camera, Frame } from "./camera.ts"
import { drawHero, type HeroLook, type Pose } from "./hero.ts"
import { P, type ParticleKind, type Particles } from "./particles.ts"
import { drawFriend } from "./friend.ts"
import type { Friend, Glow, Palette } from "./theme.ts"

const TAU = Math.PI * 2
/** Bobbin is drawn a little larger than the body the physics moves: easier to see on a phone, and kinder at the edges. */
const HERO_DRAW_R = HERO_R * 1.15

// ─── Glow sprites, one per colour ────────────────────────────────────────────

const glows = new Map<string, HTMLCanvasElement>()

export function glowSprite(color: string): HTMLCanvasElement {
  const known = glows.get(color)
  if (known) return known
  const c = document.createElement("canvas")
  c.width = 64
  c.height = 64
  const g = c.getContext("2d")
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, color)
    grad.addColorStop(0.25, `${color}aa`)
    grad.addColorStop(0.6, `${color}33`)
    grad.addColorStop(1, `${color}00`)
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 64)
  }
  glows.set(color, c)
  return c
}

export type View = {
  readonly ctx: CanvasRenderingContext2D
  readonly dpr: number
  readonly frame: Frame
  readonly camera: Camera
  readonly backdrop: Backdrop
  readonly palette: Palette
  /** The place coming into view, and how much of it is here, 0..1. */
  readonly next: { readonly backdrop: Backdrop; readonly palette: Palette; readonly mix: number } | null
  /** The colours of what stands at `x`: Endless passes from place to place. */
  readonly at: (x: number) => Palette
  readonly time: number
  readonly calm: boolean
}

export type HeroDraw = {
  readonly x: number
  readonly y: number
  readonly pose: Pose
  readonly look: HeroLook
  readonly glow: Glow
  /** Seconds since the vine caught, for its throw. */
  readonly vineAge: number
  /** Hidden while popped. */
  readonly hidden: boolean
  /** A bubble round Bobbin (perched after a revive), 0..1. */
  readonly bubble: number
  /** Who flies along behind, and where. */
  readonly friend: { readonly who: Friend; readonly x: number; readonly y: number } | null
}

export type Marks = {
  /** Endless: a signpost every this many metres, and the best so far. */
  readonly every: number | null
  readonly best: number | null
  readonly origin: number
  /** Metres flown this run: posts behind are lit. */
  readonly reached: number
  /** The vine's glow, for the best marker's ribbon. */
  readonly glow: string
  /** How far the lantern has risen. */
  readonly lift: number
  /** For a child learning to aim: where letting go now would fly to. */
  readonly aim: { readonly way: readonly Dot[]; readonly now: boolean; readonly near: number; readonly ring: number; readonly drop: number } | null
}

export function render(view: View, sim: Sim, hero: HeroDraw, particles: Particles, marks: Marks, target: Anchor | null): void {
  const { ctx: g, dpr, frame, camera, palette: p, time } = view
  const W = frame.width
  const H = frame.height
  const ppm = camera.ppm
  const shake = view.calm ? 0 : camera.shake
  const ox = shake > 0 ? Math.sin(time * 61) * shake * 6 : 0
  const oy = shake > 0 ? Math.cos(time * 53) * shake * 6 : 0
  const cx = camera.x
  const cy = camera.y
  const X = (x: number) => (x - cx) * ppm + W / 2 + ox
  const Y = (y: number) => H / 2 - (y - cy) * ppm + oy
  const left = cx - W / 2 / ppm - 3
  const right = cx + W / 2 / ppm + 3

  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = "source-over"
  g.globalAlpha = 1
  drawLand(g, view, view.backdrop, Y(MIST_Y))
  if (view.next && view.next.mix > 0) {
    g.globalAlpha = Math.min(1, view.next.mix)
    drawLand(g, view, view.next.backdrop, Y(MIST_Y))
    g.globalAlpha = 1
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0)

  // Fireflies drifting in the air, slowly.
  g.globalCompositeOperation = "lighter"
  const fly = glowSprite(p.firefly)
  const span = W + 60
  for (let i = 0; i < 16; i++) {
    const depth = 0.35 + (i % 3) * 0.2
    const sx = ((((i * 137.3 - cx * ppm * depth + time * 9 * (1 + (i % 4))) % span) + span) % span) - 30
    const sy = ((i * 71.7) % (H * 0.6)) + H * 0.12 + Math.sin(time * 0.8 + i) * 12 + (cy - 8) * ppm * depth * 0.3
    const blink = 0.3 + 0.4 * Math.sin(time * 2 + i * 1.7)
    if (blink <= 0.05) continue
    const s = ppm * 0.55 * depth * 1.6
    g.globalAlpha = blink
    g.drawImage(fly, sx - s / 2, sy - s / 2, s, s)
  }
  g.globalAlpha = 1
  g.globalCompositeOperation = "source-over"

  drawMist(g, view, X, Y, false)

  const world = sim.world
  for (const z of world.zones) if (z.x + z.rx > left && z.x - z.rx < right) drawZone(g, z, view.at(z.x), X, Y, ppm, view.calm ? 0 : time)
  for (const o of world.hoops) if (o.x + 3 > left && o.x - 3 < right) drawHoop(g, o, X, Y, ppm, time, true)
  for (const c of world.caps) if (c.x + c.rx > left && c.x - c.rx < right) drawCap(g, c, view.at(c.x), X, Y, ppm)
  for (const perch of world.perches) if (perch.x > left && perch.x < right) drawPerch(g, perch, p, X, Y, ppm, time)
  if (marks.every !== null) drawMarks(g, marks, view, X, Y, left, right)
  if (world.finish && world.finish.x > left - 6 && world.finish.x < right + 6) drawGate(g, world, p, X, (y) => Y(y + marks.lift), ppm, time, sim.mode === "done")
  for (const th of world.thorns) if (th.x > left - 6 && th.x < right + 6) drawThorn(g, th, view.at(th.bx), X, Y, ppm, time)
  for (const a of world.anchors) if (a.x > left && a.x < right) drawAnchor(g, a, view.at(a.bx), X, Y, ppm, time, a === target && sim.mode !== "swing", sim.anchor === a)
  drawPickups(g, world, view.at, X, Y, ppm, time, left, right)

  if (marks.aim) {
    // The way to the moon drop, whole, from Bobbin to the drop: small dots along
    // the rest of the swing, larger ones along the flight. They light one after
    // another as the moment nears, and are all gold while it lasts.
    const { way, now, near, ring } = marks.aim
    const beat = now ? 1 + 0.18 * Math.sin(time * 22) : 1
    const goal = world.drops.find((d) => d.index === marks.aim?.drop)
    for (const [i, q] of way.entries()) {
      // The line ends at the ring: nothing lies over the drop's face.
      if (goal && Math.hypot(q.x - goal.x, q.y - goal.y) < 0.85) continue
      const lit = now || (i + 1) / way.length <= near
      const flown = q.part === "flight"
      const r = Math.max(flown ? (now ? 4.6 : 3.2) : 2.2, ppm * (flown ? (now ? 0.22 : lit ? 0.17 : 0.12) : now ? 0.12 : 0.09)) * beat
      g.globalAlpha = lit ? 1 : 0.5
      g.fillStyle = "rgba(38, 18, 66, 0.85)"
      g.beginPath()
      g.arc(X(q.x), Y(q.y), r + Math.max(1.2, ppm * 0.05), 0, TAU)
      g.fill()
      g.fillStyle = now ? "#ffd84a" : lit ? "#fff0b0" : "#ffffff"
      g.beginPath()
      g.arc(X(q.x), Y(q.y), r, 0, TAU)
      g.fill()
    }
    g.globalAlpha = 1
    const drop = world.drops.find((d) => d.index === marks.aim?.drop && !d.taken)
    if (drop) {
      // The ring is the promise: it touches the drop when letting go is just right.
      g.lineWidth = Math.max(2.5, ppm * (now ? 0.2 : 0.11))
      g.strokeStyle = now ? "#ffd84a" : `rgba(255, 255, 255, ${0.25 + 0.6 * near})`
      g.beginPath()
      g.arc(X(drop.x), Y(drop.y), ppm * (0.85 + ring * 2.2), 0, TAU)
      g.stroke()
    }
  }

  if (hero.friend) drawFriend(g, hero.friend.who, X(hero.friend.x), Y(hero.friend.y), ppm * 0.3, time * 22)

  // The vine, then Bobbin.
  if (!hero.hidden) {
    const a = sim.anchor
    if (a && sim.mode === "swing") drawVine(g, hero, a, sim.len, X, Y, ppm, time)
    if (hero.bubble > 0) {
      g.globalCompositeOperation = "lighter"
      const s = ppm * HERO_R * 4.2 * (0.9 + 0.1 * Math.sin(time * 3))
      g.globalAlpha = hero.bubble * 0.8
      g.drawImage(glowSprite("#bfefff"), X(hero.x) - s / 2, Y(hero.y) - s / 2, s, s)
      g.globalAlpha = 1
      g.globalCompositeOperation = "source-over"
      g.strokeStyle = `rgba(220, 250, 255, ${0.8 * hero.bubble})`
      g.lineWidth = Math.max(1.5, ppm * 0.06)
      g.beginPath()
      g.arc(X(hero.x), Y(hero.y), ppm * HERO_R * 1.6, 0, TAU)
      g.stroke()
    }
    drawHero(g, X(hero.x), Y(hero.y), ppm * HERO_DRAW_R, hero.pose, hero.look)
    // A vine let go of too soon: a curl of green, growing back.
    if (sim.regrow > 0) {
      const k = 1 - sim.regrow / REGROW
      g.strokeStyle = "#7be08a"
      g.lineCap = "round"
      g.lineWidth = Math.max(2, ppm * 0.12)
      g.beginPath()
      g.arc(X(hero.x + 0.5), Y(hero.y + 1.05), ppm * 0.3, Math.PI, Math.PI + TAU * (0.2 + 0.7 * k))
      g.stroke()
    }
  }

  for (const o of world.hoops) if (o.x + 3 > left && o.x - 3 < right) drawHoop(g, o, X, Y, ppm, time, false)
  drawParticles(g, particles, X, Y, ppm, left, right)
  drawMist(g, view, X, Y, true)
}

/** The sky and the three strips of land, slower than the world; high up, the land sinks away a little. */
function drawLand(g: CanvasRenderingContext2D, view: View, backdrop: Backdrop, horizon: number): void {
  const { frame, dpr, camera } = view
  const W = frame.width
  const H = frame.height
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.drawImage(backdrop.sky, 0, 0, g.canvas.width, g.canvas.height)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  const sh = H * STRIP_TALL
  for (const strip of backdrop.strips) {
    const sw = (strip.canvas.width / strip.canvas.height) * sh
    const top = H - sh + Math.max(0, horizon - H) * strip.factor * 0.9
    const off = -((((camera.x * camera.ppm * strip.factor) % sw) + sw) % sw)
    for (let x = off; x < W; x += sw) g.drawImage(strip.canvas, x, top, sw + 0.5, sh)
  }
}

// ─── The mist ────────────────────────────────────────────────────────────────

function drawMist(g: CanvasRenderingContext2D, view: View, X: (x: number) => number, Y: (y: number) => number, front: boolean): void {
  const { frame, time, camera } = view
  const mist = view.next ? mix(view.palette.mist, view.next.palette.mist, Math.min(1, view.next.mix)) : view.palette.mist
  const W = frame.width
  const H = frame.height
  const ppm = camera.ppm
  const bands = front ? [0] : [1, 2]
  for (const b of bands) {
    const base = Y(MIST_Y + (front ? -0.2 : 0.6 + b * 0.5))
    if (base > H + 20) continue
    const amp = ppm * (0.35 + b * 0.12)
    const len = ppm * (6 + b * 3)
    const speed = (front ? 0.5 : 0.25 + b * 0.1) * ppm
    const off = (camera.x * ppm * (front ? 1.05 : 0.8 - b * 0.15) + time * speed) % (len * TAU)
    g.fillStyle = mist
    g.globalAlpha = front ? 0.85 : 0.28 + b * 0.08
    g.beginPath()
    g.moveTo(0, H)
    const step = Math.max(12, W / 40)
    for (let x = 0; x <= W + step; x += step) {
      const y = base - amp * (0.6 + 0.4 * Math.sin((x + off) / len + b * 1.7)) * (front ? 1 : 1.4)
      g.lineTo(x, y)
    }
    g.lineTo(W, H)
    g.closePath()
    g.fill()
    if (front && base < H) {
      g.globalAlpha = 1
      g.fillRect(0, Math.max(0, base + amp * 0.2), W, H)
    }
  }
  g.globalAlpha = 1
  void X
}

// ─── Mushrooms ───────────────────────────────────────────────────────────────

function drawCap(g: CanvasRenderingContext2D, c: Cap, p: Palette, X: (x: number) => number, Y: (y: number) => number, ppm: number): void {
  const sq = c.squash
  const wob = sq * Math.sin(sq * 18)
  const rx = c.rx * ppm * (1 + 0.14 * wob)
  const ry = c.ry * ppm * (1 - 0.22 * wob)
  const x = X(c.x)
  const y = Y(c.y)
  // Stem into the mist.
  const sw = c.rx * 0.5 * ppm
  const bottom = Y(MIST_Y - 2)
  g.fillStyle = p.stem
  g.beginPath()
  g.moveTo(x - sw * 0.5, y)
  g.quadraticCurveTo(x - sw * 0.62, (y + bottom) / 2, x - sw * 0.7, bottom)
  g.lineTo(x + sw * 0.7, bottom)
  g.quadraticCurveTo(x + sw * 0.62, (y + bottom) / 2, x + sw * 0.5, y)
  g.closePath()
  g.fill()
  g.fillStyle = "rgba(0, 0, 0, 0.12)"
  g.fillRect(x + sw * 0.1, y, sw * 0.4, bottom - y)
  // Underside and gills.
  g.fillStyle = p.capUnder
  g.beginPath()
  g.ellipse(x, y, rx * 0.96, ry * 0.42, 0, 0, TAU)
  g.fill()
  // The dome.
  g.fillStyle = p.cap
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, Math.PI, TAU)
  g.ellipse(x, y, rx, ry * 0.3, 0, 0, Math.PI)
  g.fill()
  // Shine and spots.
  g.fillStyle = "rgba(255, 255, 255, 0.22)"
  g.beginPath()
  g.ellipse(x - rx * 0.35, y - ry * 0.6, rx * 0.28, ry * 0.18, -0.3, 0, TAU)
  g.fill()
  g.fillStyle = p.capSpot
  for (const [sx, sy, sr] of [
    [-0.55, -0.35, 0.13],
    [0.05, -0.72, 0.15],
    [0.55, -0.4, 0.12],
    [-0.15, -0.3, 0.08],
    [0.3, -0.12, 0.07],
  ] as const) {
    g.beginPath()
    g.ellipse(x + sx * rx, y + sy * ry, sr * rx, sr * rx * 0.75, 0, 0, TAU)
    g.fill()
  }
}

// ─── Brambles ────────────────────────────────────────────────────────────────

function drawThorn(g: CanvasRenderingContext2D, th: Thorn, p: Palette, X: (x: number) => number, Y: (y: number) => number, ppm: number, time: number): void {
  if (th.asleep) g.globalAlpha = 0.32
  drawThornAwake(g, th, p, X, Y, ppm, th.asleep ? 0 : time)
  g.globalAlpha = 1
}

function drawThornAwake(g: CanvasRenderingContext2D, th: Thorn, p: Palette, X: (x: number) => number, Y: (y: number) => number, ppm: number, time: number): void {
  const r = th.r * ppm * (th.asleep ? 0.6 : 1)
  if (th.x2 === null || th.y2 === null) {
    spikyBall(g, X(th.x), Y(th.y), r, p, time * 0.6 + th.bx)
    return
  }
  const ox = th.x - th.bx
  const oy = th.y - th.by
  const ax = X(th.x)
  const ay = Y(th.y)
  const bx = X(th.x2 + ox)
  const by = Y(th.y2 + oy)
  const len = Math.hypot(bx - ax, by - ay)
  const ux = (bx - ax) / (len || 1)
  const uy = (by - ay) / (len || 1)
  // A thorny stem: spikes along both sides, each lit at its tip, and a pale edge that shows on any sky.
  const spikes = (grow: number, fill: string) => {
    g.fillStyle = fill
    const n = Math.max(2, Math.round(len / (r * 1.25)))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const px = ax + (bx - ax) * t
      const py = ay + (by - ay) * t
      for (const side of [-1, 1]) {
        const nx = -uy * side
        const ny = ux * side
        g.beginPath()
        g.moveTo(px + ux * r * 0.42 * grow, py + uy * r * 0.42 * grow)
        g.lineTo(px + nx * r * 1.75 * (0.9 + grow * 0.1), py + ny * r * 1.75 * (0.9 + grow * 0.1))
        g.lineTo(px - ux * r * 0.42 * grow, py - uy * r * 0.42 * grow)
        g.closePath()
        g.fill()
      }
    }
    for (const [ex, ey, s] of [
      [ax, ay, -1],
      [bx, by, 1],
    ] as const) {
      g.beginPath()
      g.moveTo(ex - uy * r * 0.5 * grow, ey + ux * r * 0.5 * grow)
      g.lineTo(ex + ux * s * r * 1.8, ey + uy * s * r * 1.8)
      g.lineTo(ex + uy * r * 0.5 * grow, ey - ux * r * 0.5 * grow)
      g.closePath()
      g.fill()
    }
  }
  spikes(1.3, p.thornTip)
  g.lineCap = "round"
  g.strokeStyle = p.thornTip
  g.lineWidth = r * 1.7
  g.beginPath()
  g.moveTo(ax, ay)
  g.lineTo(bx, by)
  g.stroke()
  g.strokeStyle = p.thorn
  g.lineWidth = r * 1.38
  g.stroke()
  // The twist of the stem.
  g.strokeStyle = p.thornTip
  g.lineWidth = Math.max(1, r * 0.14)
  const turns = Math.max(1, Math.round(len / (r * 1.6)))
  for (let i = 0; i < turns; i++) {
    const t = (i + 0.5) / turns
    const px = ax + (bx - ax) * t
    const py = ay + (by - ay) * t
    g.beginPath()
    g.moveTo(px - uy * r * 0.55 - ux * r * 0.3, py + ux * r * 0.55 - uy * r * 0.3)
    g.lineTo(px + uy * r * 0.55 + ux * r * 0.3, py - ux * r * 0.55 + uy * r * 0.3)
    g.stroke()
  }
}

function spikyBall(g: CanvasRenderingContext2D, x: number, y: number, r: number, p: Palette, spin: number): void {
  g.fillStyle = p.thornTip
  const n = 11
  g.beginPath()
  for (let i = 0; i < n * 2; i++) {
    const a = spin + (i / (n * 2)) * TAU
    const d = i % 2 === 0 ? r * 1.55 : r * 0.92
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  g.closePath()
  g.fill()
  g.fillStyle = p.thorn
  g.beginPath()
  g.arc(x, y, r * 0.88, 0, TAU)
  g.fill()
  // Tangled stems, one way and the other.
  g.strokeStyle = p.thornTip
  g.lineWidth = Math.max(1, r * 0.1)
  for (const k of [0, 1, 2]) {
    g.beginPath()
    g.ellipse(x, y, r * 0.74, r * 0.28, spin + (k * Math.PI) / 3, 0, TAU)
    g.stroke()
  }
}

// ─── Air and light ───────────────────────────────────────────────────────────

function drawZone(g: CanvasRenderingContext2D, z: Zone, p: Palette, X: (x: number) => number, Y: (y: number) => number, ppm: number, time: number): void {
  const x = X(z.x)
  const w = z.rx * ppm
  g.save()
  if (z.kind === "draft") {
    // A column of rising air: pale, soft-edged, with streaks and leaves going up it.
    const top = Y(z.y + z.ry)
    const bottom = Y(Math.max(MIST_Y, z.y - z.ry))
    const tall = bottom - top
    const across = g.createLinearGradient(x - w, 0, x + w, 0)
    across.addColorStop(0, "rgba(255, 255, 255, 0)")
    across.addColorStop(0.3, "rgba(255, 255, 255, 0.2)")
    across.addColorStop(0.7, "rgba(255, 255, 255, 0.2)")
    across.addColorStop(1, "rgba(255, 255, 255, 0)")
    g.fillStyle = across
    // Fading out at the top, a band at a time.
    const bands = 12
    for (let i = 0; i < bands; i++) {
      g.globalAlpha = (i + 1) / (bands + 1)
      g.fillRect(x - w, top + (tall * 0.4 * i) / bands, w * 2, (tall * 0.4) / bands)
    }
    g.globalAlpha = 1
    g.fillRect(x - w, top + tall * 0.4, w * 2, tall * 0.6)
    g.lineCap = "round"
    for (let i = 0; i < 9; i++) {
      const u = (((i * 0.37 + time * (0.55 + (i % 3) * 0.12)) % 1) + 1) % 1
      const sx = x + ((((i * 0.61) % 1) - 0.5) * 1.5 + Math.sin(u * 6 + i) * 0.08) * w
      const sy = bottom - u * tall
      const fade = Math.min(1, u * 5, (1 - u) * 3)
      g.globalAlpha = fade * 0.85
      if (i % 3 === 0) {
        g.fillStyle = "#b8ec9a"
        g.beginPath()
        g.ellipse(sx, sy, ppm * 0.26, ppm * 0.11, u * 9 + i, 0, TAU)
        g.fill()
      } else {
        g.strokeStyle = "#ffffff"
        g.lineWidth = Math.max(1.5, ppm * 0.07)
        g.beginPath()
        g.moveTo(sx, sy)
        g.quadraticCurveTo(sx + ppm * 0.16, sy + ppm * 0.6, sx, sy + ppm * 1.2)
        g.stroke()
      }
    }
    // Chevrons: up.
    g.strokeStyle = "#ffffff"
    g.lineWidth = Math.max(2, ppm * 0.12)
    for (let i = 0; i < 3; i++) {
      const u = (((i / 3 + time * 0.45) % 1) + 1) % 1
      const cy = bottom - u * tall * 0.9
      g.globalAlpha = Math.min(1, u * 4, (1 - u) * 3) * 0.6
      g.beginPath()
      g.moveTo(x - ppm * 0.7, cy + ppm * 0.45)
      g.lineTo(x, cy)
      g.lineTo(x + ppm * 0.7, cy + ppm * 0.45)
      g.stroke()
    }
  } else if (z.rx > 60) {
    // A whole night of it: no shape, only light. It falls in long slanting
    // beams, soft at both sides and fading away upward, with slow motes in them.
    const top = Y(z.y + z.ry)
    const bottom = Y(MIST_Y)
    const wash = g.createLinearGradient(0, top, 0, bottom)
    wash.addColorStop(0, "rgba(206, 226, 255, 0)")
    wash.addColorStop(0.6, "rgba(206, 226, 255, 0.1)")
    wash.addColorStop(1, "rgba(206, 226, 255, 0.2)")
    g.fillStyle = wash
    g.fillRect(x - w, top, w * 2, bottom - top)
    const lean = (bottom - top) * 0.32
    const seen = g.canvas.width
    g.transform(1, 0, -0.32, 1, 0.32 * bottom, 0)
    for (let i = 0; i * 9 < z.rx * 2; i++) {
      const wide = ppm * (2.6 + ((i * 0.37) % 1) * 2.6)
      const bx = X(z.x - z.rx + i * 9 + ((i * 0.61) % 1) * 4)
      if (bx < -lean - wide || bx > seen + lean + wide) continue
      const breath = 0.75 + 0.25 * Math.sin(time * 0.5 + i * 1.7)
      // Fading upward a band at a time; each band soft at its sides.
      const beam = g.createLinearGradient(bx - wide, 0, bx + wide, 0)
      beam.addColorStop(0, "rgba(232, 243, 255, 0)")
      beam.addColorStop(0.5, "rgba(232, 243, 255, 0.34)")
      beam.addColorStop(1, "rgba(232, 243, 255, 0)")
      g.fillStyle = beam
      const bands = 24
      const edge = (k: number) => Math.round(top + ((bottom - top) * k) / bands)
      for (let k = 0; k < bands; k++) {
        g.globalAlpha = ((k + 0.5) / bands) * breath
        g.fillRect(bx - wide, edge(k), wide * 2, edge(k + 1) - edge(k))
      }
      g.fillStyle = "#ffffff"
      for (let k = 0; k < 4; k++) {
        const u = (((i * 0.29 + k * 0.27 + time * 0.035) % 1) + 1) % 1
        g.globalAlpha = Math.sin(u * Math.PI) * (0.45 + 0.35 * Math.sin(time * 1.6 + k * 2 + i))
        sparkle(g, bx + Math.sin(time * 0.6 + k * 2.1 + i) * wide * 0.4, top + (bottom - top) * (0.15 + u * 0.8), ppm * (0.12 + (k % 3) * 0.06))
      }
    }
  } else {
    // Moonlight: a great soft bubble of it, slow motes inside.
    const y = Y(z.y)
    const h = z.ry * ppm
    g.translate(x, y)
    g.scale(w, h)
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    glow.addColorStop(0, "rgba(226, 240, 255, 0.34)")
    glow.addColorStop(0.75, "rgba(210, 230, 255, 0.2)")
    glow.addColorStop(0.97, "rgba(240, 250, 255, 0.34)")
    glow.addColorStop(1, "rgba(240, 250, 255, 0)")
    g.fillStyle = glow
    g.beginPath()
    g.arc(0, 0, 1, 0, TAU)
    g.fill()
    g.restore()
    g.save()
    g.fillStyle = "#ffffff"
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + time * 0.13
      const d = Math.sqrt((i + 0.5) / 12) * 0.86
      g.globalAlpha = 0.5 + 0.4 * Math.sin(time * 1.4 + i * 2)
      sparkle(g, x + Math.cos(a) * d * w, y + Math.sin(a * 1.1) * d * h, ppm * (0.12 + (i % 3) * 0.06))
    }
  }
  g.restore()
  void p
}

/** A ring of light, seen a little from the side: its far half behind Bobbin, its near half in front. */
function drawHoop(g: CanvasRenderingContext2D, o: Hoop, X: (x: number) => number, Y: (y: number) => number, ppm: number, time: number, behind: boolean): void {
  const x = X(o.x)
  const y = Y(o.y)
  const ry = o.r * ppm
  const rx = ry * 0.42
  const from = behind ? Math.PI / 2 : -Math.PI / 2
  g.save()
  if (behind) {
    g.globalCompositeOperation = "lighter"
    g.globalAlpha = o.used ? 0.2 : 0.55
    const s = ry * 3.2
    g.drawImage(glowSprite("#ffd25c"), x - s * 0.4, y - s / 2, s * 0.8, s)
    g.globalCompositeOperation = "source-over"
  }
  g.globalAlpha = o.used ? 0.4 : 1
  for (const [color, width] of [
    ["#b8661c", 0.42],
    ["#ffcf4a", 0.3],
    ["#fff7cf", 0.1],
  ] as const) {
    g.strokeStyle = color
    g.lineWidth = Math.max(1.5, ppm * width)
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, from, from + Math.PI)
    g.stroke()
  }
  if (!behind && !o.used) {
    g.fillStyle = "#ffffff"
    for (let i = 0; i < 4; i++) {
      const a = time * 1.5 + (i / 4) * TAU
      sparkle(g, x + Math.cos(a) * rx, y + Math.sin(a) * ry, ppm * 0.24)
    }
  }
  g.restore()
}

// ─── Blooms ──────────────────────────────────────────────────────────────────

function drawAnchor(g: CanvasRenderingContext2D, a: Anchor, p: Palette, X: (x: number) => number, Y: (y: number) => number, ppm: number, time: number, targeted: boolean, held: boolean): void {
  const x = X(a.x)
  const y = Y(a.y)
  const r = ppm * 0.55
  if (a.motion) {
    // Where a drifting bloom goes: a faint dotted loop.
    g.strokeStyle = `${p.petal}55`
    g.lineWidth = Math.max(1, ppm * 0.06)
    g.setLineDash([ppm * 0.15, ppm * 0.35])
    g.beginPath()
    const m = a.motion
    if (m.ax !== 0 && m.ay !== 0) g.ellipse(X(a.bx), Y(a.by), Math.abs(m.ax) * ppm, Math.abs(m.ay) * ppm, 0, 0, TAU)
    else {
      g.moveTo(X(a.bx - m.ax), Y(a.by - m.ay))
      g.lineTo(X(a.bx + m.ax), Y(a.by + m.ay))
    }
    g.stroke()
    g.setLineDash([])
  }
  if (a.gone > 0) {
    // A popped puff grows back from a little bud.
    const grow = 1 - a.gone / PUFF_REGROW
    g.fillStyle = "#7bbf6a"
    g.beginPath()
    g.arc(x, y, r * (0.18 + 0.25 * grow), 0, TAU)
    g.fill()
    return
  }
  // The glow: brighter when it is the one a press would catch.
  const flare = Math.max(0, 1 - a.flare * 2.5)
  const pulse = 0.5 + 0.5 * Math.sin(time * 3 + a.bx)
  g.globalCompositeOperation = "lighter"
  const hs = r * (targeted ? 5.2 + pulse * 0.8 : 3.6) * (1 + flare * 0.8)
  g.globalAlpha = targeted ? 0.9 : held ? 0.75 : 0.45
  g.drawImage(glowSprite(a.kind === "puff" ? "#f4f0ff" : p.petal), x - hs / 2, y - hs / 2, hs, hs)
  g.globalAlpha = 1
  g.globalCompositeOperation = "source-over"
  if (targeted) {
    // A ring that turns: this one.
    g.strokeStyle = "rgba(255, 255, 255, 0.9)"
    g.lineWidth = Math.max(2, ppm * 0.09)
    g.setLineDash([r * 0.5, r * 0.35])
    g.lineDashOffset = -time * r * 2
    g.beginPath()
    g.arc(x, y, r * (1.75 + 0.12 * pulse), 0, TAU)
    g.stroke()
    g.setLineDash([])
  }
  if (a.kind === "puff") {
    // A dandelion clock: fluff on fine spokes, thinning as it is held.
    const left = 1 - Math.min(1, a.held / PUFF_HOLD)
    const shiver = held ? Math.sin(time * 50) * r * 0.06 * (1 - left) : 0
    g.strokeStyle = "rgba(255, 255, 255, 0.85)"
    g.lineWidth = Math.max(1, ppm * 0.035)
    const n = 16
    g.beginPath()
    for (let i = 0; i < n; i++) {
      if (i / n > left + 0.05 && held) continue
      const ang = (i / n) * TAU + a.bx
      g.moveTo(x + shiver, y)
      g.lineTo(x + shiver + Math.cos(ang) * r * 1.05, y + Math.sin(ang) * r * 1.05)
    }
    g.stroke()
    g.fillStyle = "#ffffff"
    for (let i = 0; i < n; i++) {
      if (i / n > left + 0.05 && held) continue
      const ang = (i / n) * TAU + a.bx
      g.beginPath()
      g.arc(x + shiver + Math.cos(ang) * r * 1.1, y + Math.sin(ang) * r * 1.1, r * 0.16, 0, TAU)
      g.fill()
    }
    g.fillStyle = "#cfd9a8"
    g.beginPath()
    g.arc(x, y, r * 0.3, 0, TAU)
    g.fill()
    return
  }
  if (a.kind === "fling") {
    snapdragon(g, x, y, r * 1.35, p, held ? Math.min(1, a.held / 0.3) : 0, time + a.bx)
    return
  }
  // A glowing bloom: six petals that open wide when caught.
  const open = 1 + flare * 0.45
  const turn = time * 0.4 + a.bx
  g.fillStyle = p.petalDeep
  for (let i = 0; i < 6; i++) {
    const ang = turn + (i / 6) * TAU
    g.beginPath()
    g.ellipse(x + Math.cos(ang) * r * 0.62 * open, y + Math.sin(ang) * r * 0.62 * open, r * 0.55, r * 0.3, ang, 0, TAU)
    g.fill()
  }
  g.fillStyle = p.petal
  for (let i = 0; i < 6; i++) {
    const ang = turn + ((i + 0.5) / 6) * TAU
    g.beginPath()
    g.ellipse(x + Math.cos(ang) * r * 0.5 * open, y + Math.sin(ang) * r * 0.5 * open, r * 0.45, r * 0.24, ang, 0, TAU)
    g.fill()
  }
  g.fillStyle = p.core
  g.beginPath()
  g.arc(x, y, r * 0.36, 0, TAU)
  g.fill()
}

/** A snapdragon: a round flower with a mouth that points the way it throws, biting down as it winds up. */
function snapdragon(g: CanvasRenderingContext2D, x: number, y: number, r: number, p: Palette, wound: number, time: number): void {
  const gape = 0.5 + 0.08 * Math.sin(time * 3) - wound * 0.42
  g.save()
  g.translate(x, y)
  g.rotate(-0.7 - wound * 0.25)
  // The neck and its sepals.
  g.fillStyle = "#6fc46a"
  g.beginPath()
  g.ellipse(-r * 0.85, 0, r * 0.42, r * 0.34, 0, 0, TAU)
  g.fill()
  for (const side of [-1, 1]) {
    g.save()
    g.rotate(side * gape * 0.6)
    const jaw = g.createLinearGradient(-r, 0, r * 1.2, 0)
    jaw.addColorStop(0, p.petalDeep)
    jaw.addColorStop(1, p.petal)
    g.fillStyle = jaw
    g.beginPath()
    g.moveTo(-r * 0.85, 0)
    g.bezierCurveTo(-r * 0.7, side * r * 1.15, r * 0.7, side * r * 1.05, r * 1.2, side * r * 0.28)
    g.bezierCurveTo(r * 1.05, side * r * 0.02, r * 0.3, 0, -r * 0.85, 0)
    g.fill()
    g.fillStyle = p.core
    for (const t of [0.35, 0.62, 0.88]) {
      g.beginPath()
      g.arc(r * t, side * r * 0.12, r * 0.085, 0, TAU)
      g.fill()
    }
    g.restore()
  }
  g.fillStyle = "#2a1c3a"
  g.beginPath()
  g.arc(r * 0.1, -r * 0.66, r * 0.13, 0, TAU)
  g.fill()
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.arc(r * 0.06, -r * 0.7, r * 0.05, 0, TAU)
  g.fill()
  g.restore()
}

// ─── Berries, moon drops, perches, the gate ──────────────────────────────────

function drawPickups(g: CanvasRenderingContext2D, world: World, at: (x: number) => Palette, X: (x: number) => number, Y: (y: number) => number, ppm: number, time: number, left: number, right: number): void {
  const r = ppm * 0.28
  g.globalCompositeOperation = "lighter"
  g.globalAlpha = 0.45
  for (const b of world.berries) {
    if (b.taken || b.x < left || b.x > right) continue
    const s = r * 4
    g.drawImage(glowSprite(at(b.x).berry), X(b.x) - s / 2, Y(b.y) - s / 2 - Math.sin(time * 3 + b.x) * r * 0.3, s, s)
  }
  g.globalAlpha = 1
  g.globalCompositeOperation = "source-over"
  for (const b of world.berries) {
    if (b.taken || b.x < left || b.x > right) continue
    const x = X(b.x)
    const y = Y(b.y) - Math.sin(time * 3 + b.x) * r * 0.3
    g.fillStyle = at(b.x).berry
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.fill()
    g.fillStyle = "rgba(255, 255, 255, 0.7)"
    g.beginPath()
    g.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, TAU)
    g.fill()
    g.fillStyle = "#5fc46b"
    g.beginPath()
    g.ellipse(x + r * 0.35, y - r * 1.0, r * 0.45, r * 0.2, -0.5, 0, TAU)
    g.fill()
  }
  for (const d of world.drops) if (d.owned && !d.taken && d.x > left && d.x < right) drawOwned(g, at(d.x), X(d.x), Y(d.y), ppm * 0.55)
  for (const d of world.drops) if (!d.owned && !d.taken && d.x > left && d.x < right) drawDrop(g, d, at(d.x), X(d.x), Y(d.y) - Math.sin(time * 2 + d.index) * ppm * 0.15, ppm * 0.55, time)
}

/** One the child has already: only its outline hangs there. */
function drawOwned(g: CanvasRenderingContext2D, p: Pick<Palette, "drop">, x: number, y: number, r: number): void {
  g.globalAlpha = 0.5
  g.strokeStyle = p.drop
  g.lineWidth = Math.max(1.5, r * 0.16)
  g.setLineDash([r * 0.4, r * 0.3])
  g.beginPath()
  g.arc(x, y, r, 0.12 * Math.PI, 1.62 * Math.PI)
  g.stroke()
  g.setLineDash([])
  g.globalAlpha = 1
}

export function drawDrop(g: CanvasRenderingContext2D, d: Pick<Drop, "index"> | null, p: Pick<Palette, "drop">, x: number, y: number, r: number, time: number): void {
  g.globalAlpha = 0.7
  g.globalCompositeOperation = "lighter"
  const s = r * (5 + Math.sin(time * 4 + (d?.index ?? 0)) * 0.6)
  g.drawImage(glowSprite(p.drop), x - s / 2, y - s / 2, s, s)
  g.globalCompositeOperation = "source-over"
  g.globalAlpha = 1
  const face = crescent(p.drop)
  const w = r * 2.5
  g.save()
  g.translate(x, y)
  g.rotate(Math.sin(time * 1.6 + (d?.index ?? 0)) * 0.12)
  g.drawImage(face, -w / 2, -w / 2, w, w)
  g.restore()
  g.fillStyle = "#ffffff"
  const tw = 0.5 + 0.5 * Math.sin(time * 5 + (d?.index ?? 0) * 2)
  sparkle(g, x + r * 0.62, y - r * 0.5, r * (0.3 + 0.22 * tw))
}

const crescents = new Map<string, HTMLCanvasElement>()

/**
 * A moon drop: a plump crescent, one bright eye open, with a pale edge. Drawn once per
 * colour on a canvas of its own, so what is cut out of the moon is clear and
 * the sky shows through it.
 */
function crescent(color: string): HTMLCanvasElement {
  const known = crescents.get(color)
  if (known) return known
  const c = document.createElement("canvas")
  c.width = 160
  c.height = 160
  const g = c.getContext("2d")
  if (g) {
    g.translate(80, 80)
    const R = 60
    const moon = () => {
      g.beginPath()
      g.arc(0, 0, R, 0.12 * Math.PI, 1.62 * Math.PI)
      // Back along the inside of the crescent, tip to tip.
      const [x1, y1] = [Math.cos(1.62 * Math.PI) * R, Math.sin(1.62 * Math.PI) * R]
      const [x2, y2] = [Math.cos(0.12 * Math.PI) * R, Math.sin(0.12 * Math.PI) * R]
      g.bezierCurveTo(x1 - R * 0.62, y1 + R * 0.62, x2 - R * 0.86, y2 + R * 0.12, x2, y2)
      g.closePath()
    }
    const body = g.createLinearGradient(-R, -R, R * 0.4, R)
    body.addColorStop(0, "#ffffff")
    body.addColorStop(0.45, color)
    body.addColorStop(1, mix(color, "#6a7ad8", 0.3))
    moon()
    g.lineJoin = "round"
    g.lineWidth = 14
    g.strokeStyle = mix(color, "#24305e", 0.55)
    g.stroke()
    g.fillStyle = body
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = "#ffffff"
    g.stroke()
    g.strokeStyle = "#3a4a80"
    g.lineCap = "round"
    g.lineWidth = 5
    g.fillStyle = "#26335f"
    g.beginPath()
    g.ellipse(-31, 3, 8, 11, 0, 0, TAU)
    g.fill()
    g.fillStyle = "#ffffff"
    g.beginPath()
    g.arc(-34, -1, 3.6, 0, TAU)
    g.fill()
    g.beginPath()
    g.arc(-17, 26, 6, 0.0, 0.75 * Math.PI)
    g.stroke()
    g.fillStyle = "rgba(255, 130, 170, 0.5)"
    g.beginPath()
    g.ellipse(-38, 21, 8, 5, 0.3, 0, TAU)
    g.fill()
  }
  crescents.set(color, c)
  return c
}

function sparkle(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath()
  g.moveTo(x, y - r)
  g.quadraticCurveTo(x, y, x + r, y)
  g.quadraticCurveTo(x, y, x, y + r)
  g.quadraticCurveTo(x, y, x - r, y)
  g.quadraticCurveTo(x, y, x, y - r)
  g.fill()
}

function drawPerch(g: CanvasRenderingContext2D, perch: Perch, p: Palette, X: (x: number) => number, Y: (y: number) => number, ppm: number, time: number): void {
  const x = X(perch.x)
  const y = Y(perch.y)
  const w = ppm * 1.7
  // A big floating leaf.
  g.fillStyle = "#3f9a5a"
  g.beginPath()
  g.ellipse(x, y + ppm * 0.08, w, ppm * 0.32, 0, 0, TAU)
  g.fill()
  g.fillStyle = "#62c17a"
  g.beginPath()
  g.ellipse(x, y, w, ppm * 0.26, 0, 0, TAU)
  g.fill()
  g.strokeStyle = "#3f9a5a"
  g.lineWidth = Math.max(1, ppm * 0.05)
  g.beginPath()
  g.moveTo(x - w * 0.85, y)
  g.lineTo(x + w * 0.85, y)
  g.stroke()
  // A lantern on a curl of stem.
  const lx = x + w * 0.8
  const ly = y - ppm * 1.4
  g.strokeStyle = "#3f9a5a"
  g.lineWidth = Math.max(1.5, ppm * 0.08)
  g.beginPath()
  g.moveTo(x + w * 0.6, y)
  g.quadraticCurveTo(x + w * 1.05, y - ppm * 0.8, lx, ly - ppm * 0.25)
  g.stroke()
  if (perch.lit) {
    g.globalCompositeOperation = "lighter"
    const s = ppm * (2.4 + 0.2 * Math.sin(time * 3 + perch.x))
    g.drawImage(glowSprite("#ffd27a"), lx - s / 2, ly - s / 2, s, s)
    g.globalCompositeOperation = "source-over"
  }
  g.fillStyle = perch.lit ? "#ffd27a" : "#8a7a9a"
  g.beginPath()
  g.ellipse(lx, ly + ppm * 0.1, ppm * 0.22, ppm * 0.28, 0, 0, TAU)
  g.fill()
  void p
}

function drawGate(g: CanvasRenderingContext2D, world: World, p: Palette, X: (x: number) => number, Y: (y: number) => number, ppm: number, time: number, reached: boolean): void {
  const f = world.finish
  if (!f) return
  const x = X(f.x + 1.6)
  const y = Y(f.y)
  // The string it hangs from.
  g.strokeStyle = "rgba(255, 240, 210, 0.6)"
  g.lineWidth = Math.max(1, ppm * 0.05)
  g.beginPath()
  g.moveTo(x, y - ppm * 1.4)
  g.lineTo(x, Math.min(y - ppm * 1.4, -10))
  g.stroke()
  g.globalCompositeOperation = "lighter"
  const s = ppm * (reached ? 11 : 8) * (1 + 0.05 * Math.sin(time * 2.5))
  g.drawImage(glowSprite("#ffcf7a"), x - s / 2, y - s / 2, s, s)
  g.globalCompositeOperation = "source-over"
  // The great lantern: ribbed paper, warm inside.
  const rw = ppm * 1.25
  const rh = ppm * 1.45
  g.fillStyle = "#ff9d4d"
  g.beginPath()
  g.ellipse(x, y, rw, rh, 0, 0, TAU)
  g.fill()
  g.fillStyle = "#ffd27a"
  g.beginPath()
  g.ellipse(x, y, rw * 0.62, rh * 0.95, 0, 0, TAU)
  g.fill()
  g.strokeStyle = "rgba(160, 60, 30, 0.45)"
  g.lineWidth = Math.max(1, ppm * 0.05)
  for (let i = -2; i <= 2; i++) {
    g.beginPath()
    g.ellipse(x, y, Math.abs(i) * rw * 0.33 + 1, rh, 0, 0, TAU)
    g.stroke()
  }
  g.fillStyle = "#7a3b2a"
  g.fillRect(x - rw * 0.45, y - rh - ppm * 0.18, rw * 0.9, ppm * 0.22)
  g.fillRect(x - rw * 0.45, y + rh - ppm * 0.04, rw * 0.9, ppm * 0.22)
  // A ring of sparkles round it.
  g.fillStyle = "#fff6d6"
  for (let i = 0; i < 6; i++) {
    const a = time * 0.8 + (i / 6) * TAU
    sparkle(g, x + Math.cos(a) * rw * 2.1, y + Math.sin(a) * rh * 1.7, ppm * 0.14)
  }
  void p
}

function drawMarks(g: CanvasRenderingContext2D, marks: Marks, view: View, X: (x: number) => number, Y: (y: number) => number, left: number, right: number): void {
  const every = marks.every
  if (every === null) return
  const ppm = view.camera.ppm
  const time = view.time
  g.textAlign = "center"
  g.textBaseline = "middle"
  // Signposts: a stem out of the mist and a round lantern sign, lit once passed.
  const first = Math.ceil((left - 2 - marks.origin) / every) * every
  for (let m = Math.max(every, first); m + marks.origin < right + 2; m += every) {
    const lit = marks.reached >= m
    const x = X(marks.origin + m)
    const top = Y(3.2)
    const r = ppm * 0.95
    g.strokeStyle = lit ? "rgba(255, 230, 170, 0.8)" : "rgba(210, 200, 255, 0.35)"
    g.lineWidth = Math.max(2, ppm * 0.14)
    g.beginPath()
    g.moveTo(x, Y(MIST_Y))
    g.quadraticCurveTo(x + ppm * 0.4, (Y(MIST_Y) + top) / 2, x, top + r)
    g.stroke()
    if (lit) {
      g.globalCompositeOperation = "lighter"
      const s = r * 5 * (0.92 + 0.08 * Math.sin(time * 3 + m))
      g.drawImage(glowSprite("#ffd25c"), x - s / 2, top - s / 2, s, s)
      g.globalCompositeOperation = "source-over"
    }
    g.fillStyle = lit ? "#ffe3a0" : "rgba(60, 44, 110, 0.85)"
    g.beginPath()
    g.arc(x, top, r, 0, TAU)
    g.fill()
    g.strokeStyle = lit ? "#ffb53d" : "rgba(210, 200, 255, 0.5)"
    g.lineWidth = Math.max(1.5, ppm * 0.08)
    g.stroke()
    g.fillStyle = lit ? "#3a2350" : "rgba(240, 235, 255, 0.85)"
    g.font = `900 ${Math.round(Math.max(10, ppm * (m >= 1000 ? 0.5 : 0.62)))}px ui-rounded, system-ui, sans-serif`
    g.fillText(`${m}`, x, top + ppm * 0.03)
  }
  // The best so far: a pole of light, a star on top and a ribbon in the vine's glow.
  if (marks.best !== null && marks.best > 0) {
    const bx = marks.origin + marks.best
    if (bx > left - 3 && bx < right + 3) {
      const x = X(bx)
      const top = Y(17.5)
      const bottom = Y(MIST_Y)
      const passed = marks.reached > marks.best
      g.globalCompositeOperation = "lighter"
      const beam = g.createLinearGradient(0, top, 0, bottom)
      beam.addColorStop(0, "rgba(255, 220, 140, 0.55)")
      beam.addColorStop(1, "rgba(255, 220, 140, 0)")
      g.fillStyle = beam
      g.fillRect(x - ppm * 0.35, top, ppm * 0.7, bottom - top)
      g.fillStyle = "rgba(255, 240, 200, 0.9)"
      g.fillRect(x - 1, top, 2, bottom - top)
      const s = ppm * (passed ? 7 : 5.5) * (0.9 + 0.1 * Math.sin(time * 2.5))
      g.drawImage(glowSprite("#ffd25c"), x - s / 2, top - s / 2, s, s)
      // Sparkles circling the star.
      g.fillStyle = "#fff6d6"
      for (let i = 0; i < 5; i++) {
        const a = time * 1.2 + (i / 5) * TAU
        sparkle(g, x + Math.cos(a) * ppm * 1.4, top + Math.sin(a) * ppm * 0.8, ppm * (0.12 + 0.06 * Math.sin(time * 4 + i)))
      }
      g.globalCompositeOperation = "source-over"
      // The ribbon, fluttering.
      const rw = ppm * 3.2
      const rh = ppm * 0.95
      const ry = top + ppm * 1.3
      g.fillStyle = marks.glow
      g.beginPath()
      g.moveTo(x, ry)
      for (let i = 0; i <= 8; i++) {
        const t = i / 8
        g.lineTo(x + rw * t, ry + Math.sin(time * 4 - t * 4) * ppm * 0.18 * t)
      }
      g.lineTo(x + rw + ppm * 0.5, ry + rh / 2 + Math.sin(time * 4 - 4) * ppm * 0.18)
      for (let i = 8; i >= 0; i--) {
        const t = i / 8
        g.lineTo(x + rw * t, ry + rh + Math.sin(time * 4 - t * 4) * ppm * 0.18 * t)
      }
      g.closePath()
      g.fill()
      g.fillStyle = "#2a1848"
      g.font = `900 ${Math.round(Math.max(10, ppm * 0.55))}px ui-rounded, system-ui, sans-serif`
      g.fillText("BEST", x + rw * 0.48, ry + rh / 2 + Math.sin(time * 4 - 2) * ppm * 0.09)
      // The star.
      g.fillStyle = "#ffe27a"
      g.strokeStyle = "#ffb53d"
      g.lineWidth = Math.max(1.5, ppm * 0.08)
      star(g, x, top, ppm * 0.75, time * 0.6)
    }
  }
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number): void {
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = turn + (i / 10) * TAU - Math.PI / 2
    const rr = i % 2 === 0 ? r : r * 0.45
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
  g.stroke()
}

// ─── The vine ────────────────────────────────────────────────────────────────

function drawVine(g: CanvasRenderingContext2D, hero: HeroDraw, a: Anchor, len: number, X: (x: number) => number, Y: (y: number) => number, ppm: number, time: number): void {
  const dx = a.x - hero.x
  const dy = a.y - hero.y
  const d = Math.hypot(dx, dy) || 1
  const hx = hero.x + (dx / d) * HERO_R * 1.45
  const hy = hero.y + (dy / d) * HERO_R * 1.45
  const throwT = Math.min(1, hero.vineAge / 0.07)
  const ex = hx + (a.x - hx) * throwT
  const ey = hy + (a.y - hy) * throwT
  // Slack sags.
  const slack = Math.max(0, Math.min(1.5, len - d)) * (len > LEN_MIN ? 1 : 0.5)
  const mx = (hx + ex) / 2
  const my = (hy + ey) / 2 - slack * 0.8
  const color = hero.glow.colors[Math.floor(time * 6) % hero.glow.colors.length] as string
  g.lineCap = "round"
  g.globalCompositeOperation = "lighter"
  g.strokeStyle = `${color}55`
  g.lineWidth = Math.max(3, ppm * 0.38)
  g.beginPath()
  g.moveTo(X(hx), Y(hy))
  g.quadraticCurveTo(X(mx), Y(my), X(ex), Y(ey))
  g.stroke()
  g.globalCompositeOperation = "source-over"
  g.strokeStyle = "#3f8f4a"
  g.lineWidth = Math.max(2, ppm * 0.13)
  g.stroke()
  g.strokeStyle = color
  g.lineWidth = Math.max(1, ppm * 0.06)
  g.stroke()
  // Little leaves along it.
  g.fillStyle = "#6fd07a"
  const leaves = Math.floor(d / 1.3)
  for (let i = 1; i <= leaves; i++) {
    const t = i / (leaves + 1)
    if (t > throwT) break
    const u = 1 - t
    const lx = u * u * hx + 2 * u * t * mx + t * t * ex
    const ly = u * u * hy + 2 * u * t * my + t * t * ey
    const side = i % 2 === 0 ? 1 : -1
    const ang = Math.atan2(-(ey - hy), ex - hx) + side * 0.9
    g.beginPath()
    g.ellipse(X(lx) + Math.cos(ang) * ppm * 0.18, Y(ly) + Math.sin(ang) * ppm * 0.18, ppm * 0.2, ppm * 0.09, ang, 0, TAU)
    g.fill()
  }
}

// ─── Particles ───────────────────────────────────────────────────────────────

function drawParticles(g: CanvasRenderingContext2D, particles: Particles, X: (x: number) => number, Y: (y: number) => number, ppm: number, left: number, right: number): void {
  // Glowing ones first, added; then solid ones.
  g.globalCompositeOperation = "lighter"
  for (const q of particles.pool) {
    if (!q.live || (q.kind !== P.spark && q.kind !== P.trail) || q.x < left || q.x > right) continue
    const k = q.life / q.max
    const s = q.size * ppm * (q.kind === P.trail ? 0.6 + 0.4 * k : 1) * 2.4
    g.globalAlpha = Math.min(1, k * 1.4)
    g.drawImage(glowSprite(q.color), X(q.x) - s / 2, Y(q.y) - s / 2, s, s)
  }
  g.globalAlpha = 1
  g.globalCompositeOperation = "source-over"
  for (const q of particles.pool) {
    if (!q.live || q.kind === P.spark || q.kind === P.trail || q.x < left || q.x > right) continue
    const k = q.life / q.max
    const x = X(q.x)
    const y = Y(q.y)
    const s = q.size * ppm
    g.globalAlpha = Math.min(1, k * 1.6)
    g.fillStyle = q.color
    if (q.kind === P.ring) {
      g.strokeStyle = q.color
      g.lineWidth = Math.max(1, s * 0.12 * k)
      g.beginPath()
      g.arc(x, y, s * (1.6 - k), 0, TAU)
      g.stroke()
    } else drawShape(g, q.kind, x, y, s * (q.kind === P.fluff || q.kind === P.star || q.kind === P.shard ? 0.55 + 0.45 * k : 1), q.color, q.spin)
  }
  g.globalAlpha = 1
}

function note(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.beginPath()
  g.ellipse(x, y + s * 0.5, s * 0.55, s * 0.4, -0.35, 0, TAU)
  g.fill()
  g.fillRect(x + s * 0.36, y - s * 1.1, Math.max(1, s * 0.18), s * 1.6)
  g.beginPath()
  g.moveTo(x + s * 0.36, y - s * 1.1)
  g.quadraticCurveTo(x + s * 1.1, y - s * 0.7, x + s * 0.95, y - s * 0.1)
  g.quadraticCurveTo(x + s * 0.9, y - s * 0.5, x + s * 0.36, y - s * 0.6)
  g.fill()
}

function heart(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.beginPath()
  g.moveTo(x, y + s * 0.85)
  g.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.7, y - s * 1.15, x, y - s * 0.35)
  g.bezierCurveTo(x + s * 0.7, y - s * 1.15, x + s * 1.5, y - s * 0.2, x, y + s * 0.85)
  g.fill()
}

/** One solid particle, or one of a trail on the shelf. `s`: its size in pixels; the fill is already its colour. */
export function drawShape(g: CanvasRenderingContext2D, kind: ParticleKind, x: number, y: number, s: number, color: string, spin: number): void {
  switch (kind) {
    case P.petal:
      g.beginPath()
      g.ellipse(x, y, s, s * 0.45, spin, 0, TAU)
      g.fill()
      return
    case P.confetti: {
      const c = Math.cos(spin)
      g.fillRect(x - (s * c) / 2, y - s * 0.3, s * c, s * 0.6)
      return
    }
    case P.star:
    case P.shard:
      sparkle(g, x, y, s * 1.3)
      return
    case P.bubble:
      g.strokeStyle = color
      g.lineWidth = Math.max(1, s * 0.2)
      g.beginPath()
      g.arc(x, y, s, 0, TAU)
      g.stroke()
      return
    case P.note:
      note(g, x, y, s)
      return
    case P.heart:
      heart(g, x, y, s)
      return
    case P.moonlet:
      g.drawImage(crescent(color), x - s * 1.3, y - s * 1.3, s * 2.6, s * 2.6)
      return
    default:
      g.beginPath()
      g.arc(x, y, s, 0, TAU)
      g.fill()
  }
}
