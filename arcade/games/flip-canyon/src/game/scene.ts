// Drawing one frame of a level: the sky and parallax, the ground with its
// strata and crust, the track's moving parts, props, buggies, particles.
// Reads the simulation; never changes it.

import { groundAt, SURFACE, type Track } from "../sim/track.ts"
import { gateReady, moverAt, plankDelay, type Sim } from "../sim/sim.ts"
import type { Vehicle } from "../sim/vehicles.ts"
import { type Art, drawSprite, headAt, type Mood, type PropKind } from "./art.ts"
import { barAngle, type Show } from "./shows.ts"
import type { Backdrop } from "./backdrop.ts"
import type { Camera, Frame } from "./camera.ts"
import type { Particles } from "./particles.ts"
import type { Ribbon } from "./ribbon.ts"
import type { Look, Paint, Palette, WheelSet } from "./theme.ts"

export type { Mood }
export type WheelPose = { x: number; y: number; spin: number }
export type Pose = {
  x: number
  y: number
  c: number
  s: number
  wheels: [WheelPose, WheelPose]
  boost: boolean
  /** Squash and stretch: positive squashes. */
  squash: number
  /** The driver's head lags the body a little (metres, chassis frame). */
  headX: number
  headY: number
  /** How the driver feels, for how long the run has gone on, and how fast the buggy turns. */
  mood: Mood
  age: number
  turn: number
  /** The way the driver throws their weight, the moment a pad is pressed in the air: 1 back, -1 forward. */
  lean: number
}

export const emptyPose = (): Pose => ({
  x: 0,
  y: 0,
  c: 1,
  s: 0,
  wheels: [
    { x: 0, y: 0, spin: 0 },
    { x: 0, y: 0, spin: 0 },
  ],
  boost: false,
  squash: 0,
  headX: 0,
  headY: 0,
  mood: "calm",
  age: 0,
  turn: 0,
  lean: 0,
})

export type Rider = {
  readonly pose: Pose
  readonly vehicle: Vehicle
  readonly paint: Paint
  readonly wheels: WheelSet
  readonly decal: string
  /** 1 for the player; less for ghosts. */
  readonly alpha: number
  /** A small coloured marker above a room ghost. */
  readonly marker: string | null
}

type Prop = { x: number; y: number; kind: PropKind; variant: number; scale: number }

const propCache = new WeakMap<Track, Prop[]>()

/** Scenery along the ground, the same every visit: seeded by the level. */
export function propsFor(track: Track, seed: number): Prop[] {
  const known = propCache.get(track)
  if (known) return known
  let a = (seed * 2654435761) >>> 0 || 1
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const props: Prop[] = []
  const busy = (x: number) => track.features.some((f) => x > f.x - 6 && x < f.x + 14) || Math.abs(x - track.finishX) < 5
  for (const chain of track.chains) {
    if (chain.kind !== "ground") continue
    const pts = chain.points
    let x = (pts[0] as number) + 3 + rnd() * 6
    const end = pts[pts.length - 2] as number
    let k = 0
    while (x < end - 2) {
      while (k + 2 < pts.length - 2 && (pts[k + 2] as number) < x) k += 2
      const x0 = pts[k] as number
      const x1 = pts[k + 2] as number
      const t = x1 > x0 ? (x - x0) / (x1 - x0) : 0
      const y = (pts[k + 1] as number) + ((pts[k + 3] as number) - (pts[k + 1] as number)) * t
      const slope = Math.abs(((pts[k + 3] as number) - (pts[k + 1] as number)) / Math.max(0.01, x1 - x0))
      if (!busy(x) && slope < 0.5 && x > 4) {
        const r = rnd()
        const kind: PropKind = r < 0.3 ? "tall" : r < 0.6 ? "small" : r < 0.88 ? "rock" : "extra"
        props.push({ x, y: y - 0.12, kind, variant: Math.floor(rnd() * 4), scale: 0.8 + rnd() * 0.45 })
      }
      x += 7 + rnd() * 12
    }
  }
  // A warning sign before each jump and loop.
  for (const f of track.features) {
    if (f.kind === "gap" || f.kind === "kicker" || f.kind === "loop" || f.kind === "bridge" || f.kind === "ferry" || f.kind === "lift") {
      const sx = f.x - (f.kind === "gap" ? 14 : 9)
      // Only where there is ground to stand it on.
      if (sx > 6 && groundAt(track, sx) !== null) props.push({ x: sx, y: groundY(track, sx) - 0.1, kind: "sign", variant: 0, scale: 1 })
    }
  }
  props.sort((p, q) => p.x - q.x)
  propCache.set(track, props)
  return props
}

function groundY(track: Track, x: number): number {
  let best = Number.NEGATIVE_INFINITY
  for (const chain of track.chains) {
    if (chain.kind !== "ground") continue
    const pts = chain.points
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const x0 = pts[i] as number
      const x1 = pts[i + 2] as number
      if (x >= x0 && x <= x1 && x1 > x0) {
        const y = (pts[i + 1] as number) + (((pts[i + 3] as number) - (pts[i + 1] as number)) * (x - x0)) / (x1 - x0)
        if (y > best) best = y
      }
    }
  }
  return Number.isFinite(best) ? best : 0
}

export type SceneInput = {
  readonly ctx: CanvasRenderingContext2D
  readonly dpr: number
  readonly frame: Frame
  readonly camera: Camera
  readonly backdrop: Backdrop
  readonly palette: Palette
  readonly look: Look
  readonly art: Art
  readonly track: Track
  readonly sim: Sim
  readonly riders: readonly Rider[]
  readonly particles: Particles
  readonly ribbon: Ribbon | null
  readonly time: number
  readonly seed: number
  /** Seconds since each spring last launched, for its bounce. */
  readonly springAge: readonly number[]
  /** Seconds since each flip gate's bar went up, and since it last turned a buggy back, and how. */
  readonly gateAge: readonly { readonly open: number; readonly shut: number; readonly show: Show }[]
  /** A sign at the start: the road is a new one. */
  readonly newRoad: boolean
  /** Planks' fall times are in sim ticks. */
  readonly tick: number
}

export function drawScene(input: SceneInput): void {
  const { ctx, dpr, frame, camera, backdrop, palette: p, art, track, sim } = input
  const W = frame.width
  const H = frame.height
  const ppm = camera.ppm
  const cx = camera.x + camera.shakeX
  const cy = camera.y + camera.shakeY
  const centerY = frame.safeTop + (H - frame.safeTop - frame.safeBottom) / 2

  // ─── Sky and parallax (screen space, device pixels) ───
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const DW = W * dpr
  const DH = H * dpr
  ctx.drawImage(backdrop.sky, 0, 0, DW, DH)
  if (backdrop.clouds) {
    const cw = backdrop.clouds.width
    const offset = -((((cx * ppm * dpr * 0.04 + input.time * 6 * dpr) % cw) + cw) % cw)
    const scale = DW / backdrop.sky.width
    const ch = backdrop.clouds.height * scale
    for (let x = offset * scale; x < DW; x += cw * scale) ctx.drawImage(backdrop.clouds, x, DH * 0.06, cw * scale, ch)
  }
  // The far hills rise and sink a little with the buggy's height on this
  // track, never off the screen: high up, we look down on them.
  const span = Math.max(8, track.maxY - track.minY)
  const height = Math.max(0, Math.min(1, (cy - track.minY) / span)) - 0.5
  const horizon = DH * (0.7 + height * 0.1)
  for (const layer of backdrop.layers) {
    const lw = layer.canvas.width
    const lh = layer.canvas.height
    const scale = DH / backdrop.sky.height
    const sw = lw * scale
    const sh = lh * scale
    const offset = -((((cx * ppm * dpr * layer.factor) % sw) + sw) % sw)
    const top = horizon - sh + height * DH * layer.lift * 1.6
    for (let x = offset; x < DW; x += sw) ctx.drawImage(layer.canvas, x, top, sw + 1, sh)
    if (top + sh < DH) {
      ctx.fillStyle = backdrop.palette.layers[backdrop.layers.indexOf(layer)] as string
      ctx.fillRect(0, top + sh - 1, DW, DH - top - sh + 1)
    }
  }

  // ─── World space: metres, y up ───
  const s = ppm * dpr
  ctx.setTransform(s, 0, 0, -s, (W / 2 - cx * ppm) * dpr, (centerY + cy * ppm) * dpr)
  const left = cx - W / 2 / ppm - 1
  const right = cx + W / 2 / ppm + 1
  const bottom = cy - (H - centerY) / ppm - 1
  ctx.lineJoin = "round"
  ctx.lineCap = "round"

  // Loops' supports and rings sit behind the ground.
  for (const f of track.features) {
    if (f.kind !== "loop" || f.x < left - 12 || f.x > right + 12) continue
    drawLoopBack(ctx, f.x, f.y, loopRadius(track, f.x, f.y), p)
  }

  // Chasms: shade the drop between two cliffs so a gap reads as a fall.
  const grounds = track.chains.filter((c) => c.kind === "ground")
  for (let i = 0; i + 1 < grounds.length; i++) {
    const a = (grounds[i] as Track["chains"][number]).points
    const b = (grounds[i + 1] as Track["chains"][number]).points
    const ax = a[a.length - 2] as number
    const bx = b[0] as number
    if (bx < left || ax > right || bx - ax < 0.5) continue
    const lip = Math.min(a[a.length - 1] as number, b[1] as number)
    const top = lip - 1.2
    const grad = ctx.createLinearGradient(0, top, 0, top - 9)
    grad.addColorStop(0, "rgba(20, 12, 30, 0)")
    grad.addColorStop(1, "rgba(20, 12, 30, 0.72)")
    ctx.fillStyle = grad
    ctx.fillRect(ax, Math.min(top, bottom), bx - ax, Math.max(0, top - bottom))
  }

  // Ground fill.
  const visible: { pts: number[]; from: number; to: number; surfaces: number[] }[] = []
  for (const chain of track.chains) {
    if (chain.kind !== "ground") continue
    const pts = chain.points
    if ((pts[0] as number) > right || (pts[pts.length - 2] as number) < left) continue
    let from = 0
    let lo = 0
    let hi = pts.length / 2 - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if ((pts[mid * 2] as number) < left) lo = mid + 1
      else hi = mid
    }
    from = Math.max(0, lo - 1)
    let to = from
    while (to < pts.length / 2 - 1 && (pts[to * 2] as number) < right) to++
    visible.push({ pts, from, to, surfaces: chain.surfaces })
  }
  const trace = (pts: number[], from: number, to: number, dy: number) => {
    ctx.moveTo(pts[from * 2] as number, (pts[from * 2 + 1] as number) + dy)
    for (let i = from + 1; i <= to; i++) ctx.lineTo(pts[i * 2] as number, (pts[i * 2 + 1] as number) + dy)
  }
  ctx.fillStyle = p.ground
  ctx.beginPath()
  for (const v of visible) {
    trace(v.pts, v.from, v.to, 0)
    ctx.lineTo(v.pts[v.to * 2] as number, bottom)
    ctx.lineTo(v.pts[v.from * 2] as number, bottom)
    ctx.closePath()
  }
  ctx.fill()
  // Deeper rock, a shade darker, following the surface's shape.
  ctx.fillStyle = p.strata[0]
  ctx.globalAlpha = 0.55
  ctx.beginPath()
  for (const v of visible) {
    trace(v.pts, v.from, v.to, -6.5)
    ctx.lineTo(v.pts[v.to * 2] as number, bottom)
    ctx.lineTo(v.pts[v.from * 2] as number, bottom)
    ctx.closePath()
  }
  ctx.fill()
  ctx.globalAlpha = 1
  // Pebbles in the rock, one or two per stretch, always the same ones.
  for (let cell = Math.floor(left / 2.5); cell <= Math.ceil(right / 2.5); cell++) {
    let h = (cell * 2654435761) >>> 0
    const next = () => {
      h = (h ^ (h >>> 15)) >>> 0
      h = Math.imul(h, 2246822519) >>> 0
      h = (h ^ (h >>> 13)) >>> 0
      return h / 4294967296
    }
    const x = cell * 2.5 + next() * 2.5
    const surface = groundAt(track, x)
    if (surface === null) continue
    const depth = 1.4 + next() * 7
    const y = surface - depth
    if (y < bottom - 1) continue
    const r = 0.12 + next() * 0.22
    ctx.fillStyle = depth > 6.5 ? p.strata[1] : p.strata[0]
    ctx.beginPath()
    ctx.ellipse(x, y, r * 1.5, r, next() * 0.6 - 0.3, 0, Math.PI * 2)
    ctx.fill()
  }
  // Strata: the surface's shape, repeated deeper.
  ctx.lineWidth = 0.34
  ctx.strokeStyle = p.strata[0]
  ctx.beginPath()
  for (const v of visible) trace(v.pts, v.from, v.to, -2.4)
  ctx.stroke()
  ctx.lineWidth = 0.16
  ctx.strokeStyle = p.strata[1]
  ctx.beginPath()
  for (const v of visible) trace(v.pts, v.from, v.to, -1.3)
  ctx.stroke()
  ctx.beginPath()
  for (const v of visible) trace(v.pts, v.from, v.to, -4.2)
  ctx.stroke()
  // Cliff edges.
  ctx.lineWidth = 0.09
  ctx.strokeStyle = p.outline
  ctx.beginPath()
  for (const v of visible) {
    if (v.from === 0) {
      ctx.moveTo(v.pts[0] as number, v.pts[1] as number)
      ctx.lineTo(v.pts[0] as number, bottom)
    }
    const last = v.pts.length / 2 - 1
    if (v.to === last) {
      ctx.moveTo(v.pts[last * 2] as number, v.pts[last * 2 + 1] as number)
      ctx.lineTo(v.pts[last * 2] as number, bottom)
    }
  }
  ctx.stroke()

  // Props stand on the ground, behind the crust.
  const props = propsFor(track, input.seed)
  for (const prop of props) {
    if (prop.x < left - 3 || prop.x > right + 3) continue
    const sprite = art.prop(input.look, p, prop.kind, prop.variant)
    drawSprite(ctx, sprite, prop.x, prop.y, 1, 0, prop.scale, prop.scale)
  }

  // Crust: a thick band whose top is the surface, then a dark edge.
  ctx.lineWidth = 0.6
  ctx.strokeStyle = p.crust
  ctx.beginPath()
  for (const v of visible) trace(v.pts, v.from, v.to, -0.3)
  ctx.stroke()
  ctx.lineWidth = 0.1
  ctx.strokeStyle = p.crustLight
  ctx.beginPath()
  for (const v of visible) trace(v.pts, v.from, v.to, -0.12)
  ctx.stroke()
  ctx.lineWidth = 0.08
  ctx.strokeStyle = p.outline
  ctx.beginPath()
  for (const v of visible) trace(v.pts, v.from, v.to, 0)
  ctx.stroke()

  // Special surfaces: ice and boost pads.
  for (const v of visible) {
    let i = v.from
    while (i < v.to) {
      const surface = v.surfaces[i] ?? SURFACE.ground
      if (surface !== SURFACE.ice && surface !== SURFACE.boost) {
        i++
        continue
      }
      let j = i
      while (j < v.to && v.surfaces[j] === surface) j++
      if (surface === SURFACE.ice) drawIce(ctx, v.pts, i, j, p)
      else drawBoostPad(ctx, v.pts, i, j, input.time)
      i = j
    }
  }

  // Loops in front: the ring the buggy drives inside.
  for (const f of track.features) {
    if (f.kind !== "loop" || f.x < left - 12 || f.x > right + 12) continue
    drawLoopRing(ctx, f.x, f.y, track, p)
  }

  // Track pieces.
  for (let i = 0; i < track.springs.length; i++) {
    const spring = track.springs[i] as Track["springs"][number]
    if (spring.x < left - 2 || spring.x > right + 2) continue
    const age = input.springAge[i] ?? 9
    const bounce = age < 0.5 ? Math.sin(age * 25) * Math.exp(-age * 7) : 0
    drawSprite(ctx, art.pickup("spring", p), spring.x, spring.y - 0.05, 1, 0, 1, 0.8 + bounce * 0.9)
  }
  for (let i = 0; i < track.planks.length; i++) {
    const plank = track.planks[i] as Track["planks"][number]
    if (plank.bx < left || plank.ax > right) continue
    const touched = sim.planks[i] as number
    const fallAt = touched >= 0 ? touched + plankDelay(sim, i) * 120 : Number.POSITIVE_INFINITY
    let dy = 0
    let turn = 0
    let shake = 0
    if (input.tick >= fallAt) {
      const t = (input.tick - fallAt) / 120
      dy = -12 * t * t
      turn = t * (i % 2 === 0 ? 1.4 : -1.2)
      if (dy < -30) continue
    } else if (touched >= 0) {
      shake = Math.sin(input.time * 60) * 0.03
    }
    const width = plank.bx - plank.ax - 0.06
    drawSprite(ctx, art.pickup("plank", p), plank.ax + 0.03 + shake, plank.y + dy, Math.cos(turn), Math.sin(turn), width, 1.4)
  }
  for (let i = 0; i < track.movers.length; i++) {
    const m = track.movers[i] as Track["movers"][number]
    const at = moverAt(sim, i)
    const x = at.x
    const y = at.y
    if (x + m.width < left || x > right) continue
    if (m.dy !== 0) {
      // A piston below a lift, in a sleeve.
      ctx.strokeStyle = p.outline
      ctx.lineWidth = 0.08
      ctx.fillStyle = p.rockDark
      ctx.beginPath()
      ctx.rect(x + m.width / 2 - 0.45, bottom, 0.9, m.y - 1.45 - bottom)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = "#c9cede"
      ctx.beginPath()
      ctx.rect(x + m.width / 2 - 0.25, bottom, 0.5, y - 1.45 - bottom)
      ctx.fill()
      ctx.stroke()
    } else {
      // A rail across the chasm, on a post at each end.
      ctx.strokeStyle = p.outline
      ctx.lineWidth = 0.16
      ctx.beginPath()
      ctx.moveTo(m.x, m.y - 1.6)
      ctx.lineTo(m.x + m.dx + m.width, m.y - 1.6)
      ctx.stroke()
      ctx.strokeStyle = p.rock
      ctx.lineWidth = 0.07
      ctx.stroke()
    }
    if ((sim.moverPace[i] as number) > 1 && at.f > 0 && at.f < 1) drawJets(ctx, x, y, m.width, m.dy !== 0, input.time)
    drawPlatform(ctx, p, x, y, m.width, at.f)
  }
  for (let i = 0; i < track.seesaws.length; i++) {
    const saw = track.seesaws[i] as Track["seesaws"][number]
    if (saw.px + saw.half < left || saw.px - saw.half > right) continue
    drawSprite(ctx, art.pickup("fulcrum", p), saw.px, saw.py - 0.05, 1, 0, 1, (saw.py - (saw.py - 1.25)) / 1.25)
    const c = sim.seesaws[i * 3] as number
    const sn = sim.seesaws[i * 3 + 1] as number
    // The plank's surface is the collision line: draw it just below.
    drawSprite(ctx, art.pickup("seesaw", p), saw.px + sn * 0.16, saw.py - c * 0.16, c, sn, saw.half, 1)
  }
  track.checkpoints.forEach((point, i) => {
    if (point.x < left - 2 || point.x > right + 2) return
    drawSprite(ctx, art.pickup(sim.checkpoint >= i ? "checkpoint-on" : "checkpoint", p), point.x - 1.5, point.y - 0.1)
  })
  if (input.newRoad && left < 8) drawNewRoad(ctx, p, 4.6, groundY(track, 4.6), input.time)
  // Flip gates: a striped bar between posts, a turning arrow on it; up and out of the way once a flip has opened it.
  track.flipGates.forEach((gate, i) => {
    if (gate.x < left - 5 || gate.x > right + 5) return
    const age = input.gateAge[i]
    // Up in a third of a second, a little too far and back; a shut one shakes when it is met.
    const up = i < sim.gatesOpen ? Math.min(1, (age?.open ?? 9) / 0.34) : 0
    const angle = up > 0 ? (Math.PI / 2) * (up + Math.sin(up * Math.PI) * 0.12) : age ? barAngle(age.show, age.shut) : 0
    drawFlipGate(ctx, p, gate.x, gate.y, angle, up, i < sim.gatesOpen || gateReady(sim), input.time)
  })
  if (track.finishX > left - 5 && track.finishX < right + 5) {
    drawSprite(ctx, art.pickup("flag", p), track.finishX - 1.86, track.finishY - 0.1)
  }

  // Buggies: ghosts first, the player last.
  input.ribbon?.draw(ctx)
  for (const rider of input.riders) drawRider(ctx, art, rider, camera.calm)

  input.particles.draw(ctx, left, right)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}


/**
 * A moving platform: a thick deck in the world's rock, a lighter top to drive
 * on, hazard chevrons at the ends, a soft shadow below, and the lips that
 * hold the buggy on (up while it travels; the front one also while it waits).
 */
function drawPlatform(ctx: CanvasRenderingContext2D, p: Palette, x: number, y: number, width: number, f: number): void {
  const depth = 1.5
  ctx.fillStyle = "rgba(10, 8, 30, 0.22)"
  ctx.beginPath()
  ctx.roundRect(x + 0.35, y - depth - 0.45, width - 0.2, 0.55, 0.25)
  ctx.fill()
  ctx.strokeStyle = p.outline
  ctx.lineWidth = 0.09
  ctx.fillStyle = p.rock
  ctx.beginPath()
  ctx.roundRect(x, y - depth, width, depth, 0.2)
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = p.rockDark
  ctx.fillRect(x, y - depth, width, 0.45)
  ctx.fillStyle = p.accent
  for (const end of [x, x + width - 0.7]) {
    for (let k = 0; k < 2; k++) {
      ctx.beginPath()
      const cx = end + 0.12 + k * 0.3
      ctx.moveTo(cx, y - 0.25)
      ctx.lineTo(cx + 0.16, y - 0.25)
      ctx.lineTo(cx + 0.3, y - depth + 0.46)
      ctx.lineTo(cx + 0.14, y - depth + 0.46)
      ctx.closePath()
      ctx.fill()
    }
  }
  ctx.fillStyle = p.rockDark
  for (let bx = x + 1.1; bx < x + width - 1; bx += 0.9) {
    ctx.beginPath()
    ctx.arc(bx, y - 0.75, 0.09, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  ctx.beginPath()
  ctx.roundRect(x, y - depth, width, depth, 0.2)
  ctx.stroke()
  ctx.fillStyle = p.crustLight
  ctx.beginPath()
  ctx.roundRect(x - 0.06, y - 0.24, width + 0.12, 0.3, 0.12)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = p.accent
  ctx.lineWidth = 0.07
  const lips: number[] = []
  if (f < 1) lips.push(x + width - 0.24)
  if (f > 0 && f < 1) lips.push(x)
  for (const lx of lips) {
    ctx.beginPath()
    ctx.roundRect(lx, y - 0.05, 0.24, 0.8, 0.08)
    ctx.fill()
    ctx.stroke()
  }
}

/** A platform the buggy boosted onto travels on rocket jets: behind a ferry, under a lift. */
function drawJets(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, lift: boolean, time: number): void {
  const flicker = 0.8 + 0.2 * Math.sin(time * 70)
  const jets: [number, number, number, number][] = lift
    ? [
        [x + 0.9, y - 1.5, 0, -1],
        [x + width - 0.9, y - 1.5, 0, -1],
      ]
    : [[x, y - 0.75, -1, 0]]
  for (const [jx, jy, dx, dy] of jets) {
    const length = 1.6 * flicker
    for (const [color, scale] of [
      ["#ff8a2a", 1],
      ["#ffd23f", 0.55],
    ] as const) {
      const half = 0.32 * scale
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(jx - dy * half, jy + dx * half)
      ctx.lineTo(jx + dx * length * scale, jy + dy * length * scale)
      ctx.lineTo(jx + dy * half, jy - dx * half)
      ctx.closePath()
      ctx.fill()
    }
  }
}

/** No words: a roller, a fresh road over a hill, and stars that shine on it. A child sees that it has just been made. */
function drawNewRoad(ctx: CanvasRenderingContext2D, p: Palette, x: number, y: number, time: number): void {
  ctx.strokeStyle = p.outline
  ctx.lineWidth = 0.1
  ctx.fillStyle = "#6b4a2b"
  for (const px of [x - 1.05, x + 0.9]) {
    ctx.beginPath()
    ctx.roundRect(px, y - 0.1, 0.16, 1.5, 0.05)
    ctx.fill()
    ctx.stroke()
  }
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x - 1.5, y + 1.2, 3, 1.9, 0.2)
  ctx.fillStyle = "#7fd0ff"
  ctx.fill()
  ctx.stroke()
  ctx.clip()
  // The road: dark and smooth, with a bright line, over green.
  const hill = (up: number) => {
    ctx.beginPath()
    ctx.moveTo(x - 1.6, y + 1.45 + up)
    ctx.quadraticCurveTo(x - 0.4, y + 1.35 + up, x + 0.3, y + 1.75 + up)
    ctx.quadraticCurveTo(x + 0.9, y + 2.05 + up, x + 1.6, y + 1.8 + up)
  }
  hill(0)
  ctx.lineWidth = 0.9
  ctx.strokeStyle = "#5fbf5a"
  ctx.stroke()
  hill(0.16)
  ctx.lineWidth = 0.34
  ctx.strokeStyle = "#2b2734"
  ctx.stroke()
  hill(0.16)
  ctx.lineWidth = 0.06
  ctx.strokeStyle = "#ffd23f"
  ctx.setLineDash([0.22, 0.18])
  ctx.stroke()
  ctx.setLineDash([])
  ctx.restore()
  // The roller that has just been over it.
  ctx.strokeStyle = p.outline
  ctx.lineWidth = 0.08
  ctx.fillStyle = "#ffd23f"
  ctx.beginPath()
  ctx.roundRect(x - 0.86, y + 2.02, 0.62, 0.34, 0.07)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = "#c9cede"
  for (const [wx, r] of [[x - 0.34, 0.2], [x - 0.84, 0.15]] as const) {
    ctx.beginPath()
    ctx.arc(wx, y + 1.9, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.fillStyle = "#ffffff"
  for (const [sx, sy, turn] of [[0.55, 2.75, 0], [1.15, 2.5, 2], [1.5, 3.2, 4]] as const) {
    const size = 0.22 * (0.75 + 0.25 * Math.sin(time * 4 + turn))
    ctx.beginPath()
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      const r = k % 2 === 0 ? size : size * 0.3
      ctx.lineTo(x + sx + Math.cos(a) * r, y + sy + Math.sin(a) * r)
    }
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
  }
}

/**
 * A bar across the road on a post, `angle` from level, `up` 0 to 1 as it
 * opens; and over it a little buggy that turns over and over: what opens it.
 */
function drawFlipGate(ctx: CanvasRenderingContext2D, p: Palette, x: number, y: number, angle: number, up: number, lit: boolean, time: number): void {
  ctx.strokeStyle = p.outline
  ctx.lineWidth = 0.1
  ctx.fillStyle = "#f4f4f8"
  ctx.beginPath()
  ctx.roundRect(x - 0.14, y - 0.1, 0.28, 3.5, 0.1)
  ctx.fill()
  ctx.stroke()
  // The bar hangs at the post and reaches back over the road.
  ctx.save()
  ctx.translate(x, y + 1.1 + up * 0.5)
  ctx.rotate(-angle)
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = k % 2 === 0 ? "#ff4f5e" : "#ffffff"
    ctx.fillRect(-2 + k * 0.6, -0.17, 0.6, 0.34)
  }
  ctx.beginPath()
  ctx.roundRect(-2, -0.17, 2.4, 0.34, 0.1)
  ctx.stroke()
  ctx.restore()
  ctx.fillStyle = lit ? "#5ee87a" : "#ffcf3f"
  ctx.beginPath()
  ctx.arc(x, y + 4.1, 0.92, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = "#1f1a2e"
  ctx.lineWidth = 0.1
  ctx.beginPath()
  ctx.arc(x, y + 4.1, 0.7, 0.6, Math.PI * 1.75)
  ctx.stroke()
  ctx.save()
  ctx.translate(x, y + 4.1)
  ctx.rotate(lit ? 0 : time * 3)
  ctx.fillStyle = "#1f1a2e"
  ctx.beginPath()
  ctx.roundRect(-0.38, -0.08, 0.76, 0.2, 0.07)
  ctx.roundRect(-0.16, 0.08, 0.34, 0.2, 0.08)
  for (const wx of [-0.22, 0.22]) {
    ctx.moveTo(wx + 0.13, -0.14)
    ctx.arc(wx, -0.14, 0.13, 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.restore()
}

function drawIce(ctx: CanvasRenderingContext2D, pts: number[], from: number, to: number, p: Palette): void {
  const trace = (dy: number) => {
    ctx.beginPath()
    ctx.moveTo(pts[from * 2] as number, (pts[from * 2 + 1] as number) + dy)
    for (let i = from + 1; i <= to; i++) ctx.lineTo(pts[i * 2] as number, (pts[i * 2 + 1] as number) + dy)
  }
  ctx.lineWidth = 0.5
  ctx.strokeStyle = p.ice
  trace(-0.25)
  ctx.stroke()
  ctx.lineWidth = 0.08
  ctx.strokeStyle = p.iceShine
  ctx.setLineDash([0.6, 1.4])
  trace(-0.14)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineWidth = 0.08
  ctx.strokeStyle = p.outline
  trace(0)
  ctx.stroke()
}

function drawBoostPad(ctx: CanvasRenderingContext2D, pts: number[], from: number, to: number, time: number): void {
  const x0 = pts[from * 2] as number
  const x1 = pts[to * 2] as number
  ctx.lineWidth = 0.42
  ctx.strokeStyle = "#ff3d7f"
  ctx.beginPath()
  ctx.moveTo(x0, (pts[from * 2 + 1] as number) - 0.22)
  for (let i = from + 1; i <= to; i++) ctx.lineTo(pts[i * 2] as number, (pts[i * 2 + 1] as number) - 0.22)
  ctx.stroke()
  // Chevrons that run forward.
  ctx.fillStyle = "#ffe14d"
  const phase = (time * 3) % 1
  for (let x = x0 + phase * 1.2; x < x1 - 0.4; x += 1.2) {
    let k = from
    while (k < to && (pts[(k + 1) * 2] as number) < x) k++
    const ax = pts[k * 2] as number
    const bx = pts[(k + 1) * 2] as number
    const ay = pts[k * 2 + 1] as number
    const by = pts[(k + 1) * 2 + 1] as number
    const y = ay + (by - ay) * ((x - ax) / Math.max(0.001, bx - ax)) - 0.22
    ctx.beginPath()
    ctx.moveTo(x - 0.25, y + 0.15)
    ctx.lineTo(x + 0.05, y)
    ctx.lineTo(x - 0.25, y - 0.15)
    ctx.lineTo(x - 0.1, y)
    ctx.closePath()
    ctx.fill()
  }
}

function loopRadius(track: Track, cx: number, cy: number): number {
  const ring = track.chains.find((c) => c.kind === "ring" && Math.abs((c.points[0] as number) - cx) < 0.01)
  return ring ? cy - (ring.points[1] as number) : 5
}

function drawLoopBack(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, p: Palette): void {
  // Two legs behind the ring.
  ctx.strokeStyle = p.outline
  ctx.lineWidth = 0.42
  ctx.beginPath()
  // From the ground up to the ring's shoulders, outside it.
  for (const side of [-1, 1]) {
    ctx.moveTo(cx + side * (r + 1.8), cy - r - 1)
    ctx.lineTo(cx + side * r * 0.75, cy + r * 0.68)
  }
  ctx.stroke()
  ctx.strokeStyle = p.layerRim[2]
  ctx.lineWidth = 0.26
  ctx.stroke()
}

function drawLoopRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, track: Track, p: Palette): void {
  const r = loopRadius(track, cx, cy) + 0.32
  ctx.lineWidth = 0.76
  ctx.strokeStyle = p.outline
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 0.56
  ctx.strokeStyle = p.crust
  ctx.stroke()
  ctx.lineWidth = 0.1
  ctx.strokeStyle = p.accent
  ctx.setLineDash([0.5, 0.5])
  ctx.beginPath()
  ctx.arc(cx, cy, r + 0.05, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
}

// ─── A buggy ─────────────────────────────────────────────────────────────────

export function drawRider(ctx: CanvasRenderingContext2D, art: Art, rider: Rider, calm = false): void {
  const { pose, vehicle } = rider
  ctx.globalAlpha = rider.alpha
  const c = pose.c
  const s = pose.s
  // Struts and springs, so the suspension can be seen working.
  for (let i = 0; i < 2; i++) {
    const [mx, my] = vehicle.mounts[i] as readonly [number, number]
    const ax = pose.x + c * mx - s * my
    const ay = pose.y + s * mx + c * my
    const w = pose.wheels[i] as WheelPose
    const dx = w.x - ax
    const dy = w.y - ay
    const len = Math.sqrt(dx * dx + dy * dy) || 1
    const nx = -dy / len
    const ny = dx / len
    ctx.strokeStyle = "#1f1a2e"
    ctx.lineWidth = 0.2
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(w.x, w.y)
    ctx.stroke()
    ctx.strokeStyle = "#ffd23f"
    ctx.lineWidth = 0.07
    ctx.beginPath()
    const coils = 5
    for (let k = 0; k <= coils * 2; k++) {
      const t = 0.12 + (k / (coils * 2)) * 0.62
      const side = k % 2 === 0 ? -0.13 : 0.13
      const x = ax + dx * t + nx * side
      const y = ay + dy * t + ny * side
      if (k === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  for (let i = 0; i < 2; i++) {
    const w = pose.wheels[i] as WheelPose
    drawSprite(ctx, art.wheel(vehicle, i as 0 | 1, rider.wheels), w.x, w.y, Math.cos(w.spin), Math.sin(w.spin))
  }
  // Boost flame from the exhaust.
  if (pose.boost) {
    const ex = pose.x + c * -1.45 - s * 0.28
    const ey = pose.y + s * -1.45 + c * 0.28
    const flicker = 0.8 + Math.random() * 0.4
    ctx.save()
    ctx.transform(c, s, -s, c, ex, ey)
    ctx.fillStyle = "#ff6b2c"
    ctx.beginPath()
    ctx.moveTo(0, 0.16)
    ctx.quadraticCurveTo(-0.9 * flicker, 0.1, -1.2 * flicker, 0)
    ctx.quadraticCurveTo(-0.9 * flicker, -0.1, 0, -0.16)
    ctx.fill()
    ctx.fillStyle = "#ffe14d"
    ctx.beginPath()
    ctx.moveTo(0, 0.09)
    ctx.quadraticCurveTo(-0.5 * flicker, 0.05, -0.65 * flicker, 0)
    ctx.quadraticCurveTo(-0.5 * flicker, -0.05, 0, -0.09)
    ctx.fill()
    ctx.restore()
  }
  const squash = pose.squash
  drawSprite(ctx, art.body(vehicle, rider.paint, rider.decal), pose.x, pose.y, c, s, 1 + squash * 0.5, 1 - squash)
  const seat = headAt(vehicle.look.shape, pose.mood, pose.age, pose.turn, calm)
  const hx = -0.04 + pose.headX + seat.x - pose.lean * 0.13
  const hy = 0.7 * (1 - squash) + pose.headY + seat.y
  const tc = Math.cos(seat.tilt + pose.lean * 0.38)
  const ts = Math.sin(seat.tilt + pose.lean * 0.38)
  drawSprite(ctx, art.head(vehicle, rider.paint, pose.mood), pose.x + c * hx - s * hy, pose.y + s * hx + c * hy, c * tc - s * ts, s * tc + c * ts)
  if (rider.marker) {
    ctx.fillStyle = rider.marker
    ctx.strokeStyle = "#1f1a2e"
    ctx.lineWidth = 0.08
    ctx.beginPath()
    const my = pose.y + 2.1
    ctx.moveTo(pose.x, my - 0.3)
    ctx.lineTo(pose.x - 0.28, my + 0.1)
    ctx.lineTo(pose.x + 0.28, my + 0.1)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}
