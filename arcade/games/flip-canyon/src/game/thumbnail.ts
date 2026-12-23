// A level's picture on the map: not the whole road, which is a jagged line for
// every one of them, but the stretch no other level of its world has more of.

import { LEVELS, type LevelRef, trackOf } from "../levels.ts"
import { SURFACE, type Track } from "../sim/track.ts"
import { type Art, drawSprite } from "./art.ts"
import type { Palette } from "./theme.ts"

/** How much road the picture shows, in metres. */
const ACROSS = 92

/** What a level has more of than its neighbours do, and is not the picture of one before it: where that is. */
export function signature(level: LevelRef): number {
  return signatures(level.world).get(level.index) ?? 0
}

const known = new Map<number, Map<number, number>>()
function signatures(world: number): Map<number, number> {
  const have = known.get(world)
  if (have) return have
  const levels = LEVELS.filter((l) => l.world === world)
  const counts = levels.map((l) => {
    const n = new Map<string, number>()
    for (const f of trackOf(l).features) if (f.kind !== "kicker") n.set(f.kind, (n.get(f.kind) ?? 0) + 1)
    return n
  })
  const total = new Map<string, number>()
  for (const n of counts) for (const [kind, k] of n) total.set(kind, (total.get(kind) ?? 0) + k)
  const used = new Map<string, number>()
  const out = new Map<number, number>()
  levels.forEach((level, i) => {
    const features = trackOf(level).features.filter((f) => f.kind !== "kicker")
    // Its share of all there are of a kind in this world; a kind already pictured counts for less.
    const worth = (kind: string) => (counts[i]?.get(kind) ?? 0) / (total.get(kind) ?? 1) / (1 + (used.get(kind) ?? 0) * 1.5)
    const best = features.reduce((a, b) => (worth(b.kind) > worth(a.kind) ? b : a))
    const same = features.filter((f) => f.kind === best.kind)
    const nth = used.get(best.kind) ?? 0
    used.set(best.kind, nth + 1)
    out.set(level.index, (same[nth % same.length] ?? best).x)
  })
  known.set(world, out)
  return out
}

export function drawThumbnail(g: CanvasRenderingContext2D, track: Track, at: number, p: Palette, art: Art, W: number, H: number): void {
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, p.sky[0])
  sky.addColorStop(1, p.sky[2])
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  const x0 = Math.max(-6, at - ACROSS * 0.42)
  const x1 = x0 + ACROSS
  // The road in the picture, low in the frame.
  let sum = 0
  let n = 0
  for (const chain of track.chains) {
    if (chain.kind !== "ground") continue
    for (let i = 0; i < chain.points.length; i += 2) {
      const x = chain.points[i] as number
      if (x < x0 || x > x1) continue
      sum += chain.points[i + 1] as number
      n++
    }
  }
  const scale = W / ACROSS
  const mid = (n > 0 ? sum / n : 0) + (H / scale) * 0.1
  g.save()
  g.setTransform(scale, 0, 0, -scale, -x0 * scale, H / 2 + mid * scale)
  const bottom = mid - H / scale
  g.lineJoin = "round"
  for (const chain of track.chains) {
    const pts = chain.points
    if ((pts[0] as number) > x1 + 14 || (pts[pts.length - 2] as number) < x0 - 14) continue
    g.beginPath()
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i] as number, pts[i + 1] as number)
    if (chain.kind === "ground") {
      g.lineTo(pts[pts.length - 2] as number, bottom)
      g.lineTo(pts[0] as number, bottom)
      g.closePath()
      g.fillStyle = p.ground
      g.fill()
      g.beginPath()
      for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i] as number, pts[i + 1] as number)
    }
    g.lineWidth = 1.2
    g.strokeStyle = p.crust
    g.stroke()
    // Ice and boost, in their own colours.
    if (chain.kind !== "ground") continue
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const surface = chain.surfaces[i / 2]
      if (surface !== SURFACE.ice && surface !== SURFACE.boost) continue
      g.beginPath()
      g.moveTo(pts[i] as number, pts[i + 1] as number)
      g.lineTo(pts[i + 2] as number, pts[i + 3] as number)
      g.strokeStyle = surface === SURFACE.ice ? p.ice : "#ff3d7f"
      g.stroke()
    }
  }
  for (const m of track.movers) {
    g.fillStyle = p.accent
    g.fillRect(m.x + m.dx * 0.4, m.y + m.dy * 0.4 - 0.9, m.width, 1.1)
  }
  for (const plank of track.planks) {
    g.fillStyle = "#b77b45"
    g.fillRect(plank.ax + 0.1, plank.y - 0.8, plank.bx - plank.ax - 0.2, 0.9)
  }
  for (const saw of track.seesaws) {
    g.strokeStyle = "#c98a4b"
    g.lineWidth = 0.9
    g.beginPath()
    g.moveTo(saw.px - saw.half, saw.py - saw.half * saw.limit)
    g.lineTo(saw.px + saw.half, saw.py + saw.half * saw.limit)
    g.stroke()
    g.fillStyle = p.rockDark
    g.beginPath()
    g.moveTo(saw.px - 1.4, saw.py - 2.6)
    g.lineTo(saw.px, saw.py - 0.3)
    g.lineTo(saw.px + 1.4, saw.py - 2.6)
    g.fill()
  }
  for (const spring of track.springs) drawSprite(g, art.pickup("spring", p), spring.x, spring.y - 0.1, 1, 0, 2, 3)
  if (track.finishX < x1) drawSprite(g, art.pickup("flag", p), track.finishX - 1.86, track.finishY)
  g.restore()
}
