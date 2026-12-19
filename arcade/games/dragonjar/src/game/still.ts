// Still pictures: a jar with a pile of creatures resting in it (for the jar
// cards, the wardrobe and its swatches), a creature in a hat, and a trail.
// A pile is settled once by the game's own physics, so it rests the way it
// would in play, and kept.

import { type Jar, JARS } from "../sim/jars.ts"
import { radiusOf } from "../sim/kinds.ts"
import { Physics, TICK_HZ } from "../sim/physics.ts"
import type { Item } from "../wardrobe.ts"
import { drawPower, type GlassId, jarLayers, sprite, type TrailId } from "./art.ts"
import { dragonOf, drawDragon, drawFace, type FaceState, type HatId, SPRITE_SPAN } from "./creatures.ts"

type Resting = { readonly tier: number; readonly x: number; readonly y: number; readonly r: number }

/** Dropped in this order, at these points across the jar (0..1). */
const PILE: readonly (readonly [number, number])[] = [
  [7, 0.3],
  [6, 0.75],
  [5, 0.5],
  [4, 0.15],
  [6, 0.85],
  [3, 0.4],
  [5, 0.2],
  [2, 0.62],
  [4, 0.78],
  [1, 0.35],
  [3, 0.55],
  [0, 0.7],
  [2, 0.25],
  [1, 0.5],
]

const piles = new Map<string, Resting[]>()

/** The jar's pile at rest. */
export function restingPile(jar: Jar): readonly Resting[] {
  const known = piles.get(jar.id)
  if (known) return known
  const phys = new Physics(jar)
  for (const [tier, fx] of PILE) {
    const r = radiusOf(tier)
    phys.add(tier, Math.max(r + 0.5, Math.min(jar.width - r - 0.5, fx * jar.width)), jar.depth * 0.35, r)
    for (let i = 0; i < TICK_HZ / 3; i++) phys.step()
  }
  for (let i = 0; i < TICK_HZ * 2; i++) phys.step()
  const pile = phys.bodies.map((b) => ({ tier: b.tier, x: b.x, y: b.y, r: b.r }))
  piles.set(jar.id, pile)
  return pile
}

const happy: FaceState = { lookX: 0, lookY: -0.3, blink: 0, wide: false, mood: "happy" }

/** A creature with its face, centred on the origin, R pixels in radius. */
export function drawCreature(g: CanvasRenderingContext2D, tier: number, R: number, hat: HatId = "none", face: FaceState = happy): void {
  const img = sprite(tier, hat, R * 2)
  const span = SPRITE_SPAN * R
  g.drawImage(img, -span / 2, -span / 2, span, span)
  drawFace(g, tier, R, face)
}

export type JarScene = { readonly glass?: GlassId; readonly hat?: HatId; readonly pile?: boolean; readonly dragon?: boolean; readonly locked?: boolean }

/** A jar and its pile, fitted to w×h pixels and centred. */
export function drawJarScene(g: CanvasRenderingContext2D, jar: Jar, w: number, h: number, scene: JarScene = {}): number {
  const s = Math.min(w / (jar.width + 2.6), h / (jar.depth + 1.8))
  g.save()
  g.translate((w - jar.width * s) / 2, (h - jar.depth * s) / 2 + 0.35 * s)
  const layers = jarLayers(jar, scene.glass ?? "clear", s)
  g.drawImage(layers.back, layers.x0, layers.y0)
  if (scene.pile !== false && !scene.locked) {
    for (const b of restingPile(jar)) {
      g.save()
      g.translate(b.x * s, b.y * s)
      drawCreature(g, b.tier, b.r * s, scene.hat ?? "none")
      g.restore()
    }
  }
  if (scene.dragon) {
    g.save()
    g.translate(jar.width * 0.5 * s, jar.depth * 0.18 * s)
    drawDragon(g, dragonOf(jar.id), jar.width * 0.46 * s, 1.1, 0)
    g.restore()
  }
  g.drawImage(layers.front, layers.x0, layers.y0)
  g.restore()
  return s
}

/** A trail falling behind a little creature, in a box r pixels from its middle. */
export function paintTrail(g: CanvasRenderingContext2D, trail: TrailId, r: number): void {
  const R = r * 0.3
  const headY = r * 0.5
  const n = 7
  const rainbow = ["#ff5f6d", "#ffa94a", "#ffe45c", "#5fe08a", "#4cc3ff", "#9b6bff", "#ff7fd0"]
  for (let i = n - 1; i >= 0; i--) {
    const k = 1 - i / n
    const y = headY - R * 0.9 - i * r * 0.2
    const x = Math.sin(i * 1.1) * r * 0.1
    const size = r * 0.13 * (0.45 + k * 0.55)
    g.globalAlpha = 0.35 + k * 0.65
    if (trail === "hearts") {
      g.fillStyle = i % 2 ? "#ff9ac4" : "#ff5f9e"
      g.beginPath()
      g.moveTo(x, y + size)
      g.bezierCurveTo(x - size * 1.6, y - size * 0.2, x - size * 0.6, y - size * 1.4, x, y - size * 0.4)
      g.bezierCurveTo(x + size * 0.6, y - size * 1.4, x + size * 1.6, y - size * 0.2, x, y + size)
      g.fill()
    } else if (trail === "bubbles") {
      g.strokeStyle = "rgba(210, 245, 255, 0.95)"
      g.lineWidth = Math.max(1.5, size * 0.3)
      g.beginPath()
      g.arc(x, y, size, 0, Math.PI * 2)
      g.stroke()
      g.fillStyle = "rgba(255,255,255,0.9)"
      g.beginPath()
      g.arc(x - size * 0.35, y - size * 0.35, size * 0.22, 0, Math.PI * 2)
      g.fill()
    } else if (trail === "comet") {
      const flame = g.createRadialGradient(x, y, 0, x, y, size * 1.5)
      flame.addColorStop(0, "#fff3b0")
      flame.addColorStop(0.45, i < 3 ? "#ffb347" : "#ff7a3d")
      flame.addColorStop(1, "rgba(255, 90, 60, 0)")
      g.fillStyle = flame
      g.beginPath()
      g.arc(x, y, size * 1.5, 0, Math.PI * 2)
      g.fill()
    } else if (trail === "rainbow") {
      g.fillStyle = rainbow[i] as string
      g.beginPath()
      g.arc(x, y, size * 1.1, 0, Math.PI * 2)
      g.fill()
    } else {
      // Sparkles: four-pointed glints.
      g.fillStyle = "#fff6c8"
      g.beginPath()
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2
        const rr = p % 2 ? size * 0.35 : size * 1.3
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      }
      g.closePath()
      g.fill()
    }
  }
  g.globalAlpha = 1
  g.save()
  g.translate(0, headY)
  drawCreature(g, 1, R, "none", { lookX: 0, lookY: -1, blink: 0, wide: true, mood: "oh" })
  g.restore()
}

/** An item of the wardrobe, as its swatch shows it, centred at (cx, cy) in a box r pixels from its middle. */
export function paintItem(g: CanvasRenderingContext2D, item: Item, cx: number, cy: number, r: number): void {
  g.save()
  g.translate(cx, cy)
  if (item.shelf === "hat") {
    // A Bean wearing it, low in the box so the hat has room.
    const R = r * 0.6
    g.translate(0, r * 0.34)
    drawCreature(g, 3, R, item.id as HatId, { lookX: 0, lookY: -0.6, blink: 0, wide: false, mood: "happy" })
  } else if (item.shelf === "glass") {
    // The jar up close, so its glass is what shows.
    const jar = JARS[0] as Jar
    g.translate(-r * 1.25, -r * 1.12)
    drawJarScene(g, jar, r * 2.5, r * 2.5, { glass: item.id as GlassId })
  } else paintTrail(g, item.id as TrailId, r)
  g.restore()
}

/** A power, for the moment after a gift. */
export function paintPower(g: CanvasRenderingContext2D, power: Parameters<typeof drawPower>[1], cx: number, cy: number, R: number): void {
  g.save()
  g.translate(cx, cy)
  drawPower(g, power, R, 0.4)
  g.restore()
}

/** The nest: a twig bowl with its egg, a ring of warmth round it (`fill` 0..1), glowing when the egg is ready. */
export function paintNest(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: number, ready: boolean): void {
  const TAU = Math.PI * 2
  g.save()
  g.translate(cx, cy)
  if (ready) {
    const glow = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.05)
    glow.addColorStop(0, "rgba(255, 228, 120, 0.75)")
    glow.addColorStop(1, "rgba(255, 228, 120, 0)")
    g.fillStyle = glow
    g.fillRect(-r * 1.1, -r * 1.1, r * 2.2, r * 2.2)
  }
  // The ring: how warm.
  g.lineCap = "round"
  g.lineWidth = Math.max(2, r * 0.13)
  g.strokeStyle = "rgba(255, 255, 255, 0.18)"
  g.beginPath()
  g.arc(0, 0, r * 0.9, 0, TAU)
  g.stroke()
  if (fill > 0) {
    g.strokeStyle = ready ? "#ffe45c" : "#ffb347"
    g.beginPath()
    g.arc(0, 0, r * 0.9, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, fill))
    g.stroke()
  }
  // The egg, sitting in it.
  const er = r * 0.36
  const egg = g.createRadialGradient(-er * 0.3, -er * 0.5, er * 0.1, 0, -er * 0.1, er * 1.2)
  egg.addColorStop(0, "#ffffff")
  egg.addColorStop(0.6, "#fff1cf")
  egg.addColorStop(1, "#dcb062")
  g.fillStyle = egg
  g.beginPath()
  g.ellipse(0, -r * 0.08, er * 0.82, er, 0, 0, TAU)
  g.fill()
  g.fillStyle = "#ff9a4a"
  for (const [x, y, s] of [
    [-0.3, -0.3, 0.13],
    [0.25, 0.05, 0.1],
    [-0.05, 0.35, 0.09],
  ] as const) {
    g.beginPath()
    g.arc(x * er, -r * 0.08 + y * er, s * er, 0, TAU)
    g.fill()
  }
  // The twigs, in front.
  g.fillStyle = "#8a5a2b"
  g.beginPath()
  g.ellipse(0, r * 0.25, r * 0.62, r * 0.24, 0, 0, Math.PI)
  g.fill()
  g.strokeStyle = "#c08a4a"
  g.lineWidth = Math.max(1, r * 0.06)
  for (let i = 0; i < 4; i++) {
    g.beginPath()
    g.moveTo(-r * 0.6 + i * r * 0.12, r * 0.22 + (i % 2) * r * 0.06)
    g.quadraticCurveTo(0, r * (0.42 + (i % 2) * 0.05), r * 0.6 - i * r * 0.1, r * 0.2 + ((i + 1) % 2) * r * 0.07)
    g.stroke()
  }
  g.restore()
}

/** What a goal is about, as a picture: the creature it asks for, or the jar's dragon. Null for a goal with no creature. */
export function paintGoal(g: CanvasRenderingContext2D, tier: number, jarId: string, size: number): void {
  const c = size / 2
  g.save()
  g.translate(c, c)
  if (tier >= 10) drawDragon(g, dragonOf(jarId), size * 0.95, 1.1, 0)
  else drawCreature(g, tier, size * 0.4)
  g.restore()
}
