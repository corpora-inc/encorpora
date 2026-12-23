// Cached pictures: creature sprites, powers, the jars' glass, the backdrops.
// Each is drawn once for a size and kept, so a frame is mostly drawImage.

import type { PowerKind, TrickKind } from "../sim/game.ts"
import type { Jar, JarId } from "../sim/jars.ts"
import { EGG } from "../sim/kinds.ts"
import { drawBody, drawHat, drawPortrait, type HatId, SPRITE_SPAN } from "./creatures.ts"
import { ABOVE, BELOW, type Layout, SIDE } from "./layout.ts"

export const GLASS_IDS = ["clear", "honey", "frost", "starry", "rainbow", "mint", "rose", "sea", "amber", "night", "gold", "dragon", "coral", "lime", "plum", "lagoon", "moonstone", "opal"] as const
export type GlassId = (typeof GLASS_IDS)[number]
export const TRAIL_IDS = ["sparkle", "hearts", "bubbles", "comet", "rainbow", "petals", "snow", "stars", "confetti", "leaves", "lightning", "dragonfire", "notes", "clovers", "moons", "paws"] as const
export type TrailId = (typeof TRAIL_IDS)[number]
export const PARASOL_IDS = ["stripes", "dots", "sunny", "hearts", "melon", "stars", "daisies", "candy", "moons", "waves", "rainbow", "scales"] as const
export type ParasolId = (typeof PARASOL_IDS)[number]

const TAU = Math.PI * 2

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = Math.max(1, Math.ceil(w))
  c.height = Math.max(1, Math.ceil(h))
  return c
}

function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext("2d")
  if (!g) throw new Error("dragonjar needs a 2D canvas")
  return g
}

// ─── Creature sprites ─────────────────────────────────────────────────────────

const sprites = new Map<string, HTMLCanvasElement>()

/** A kind's body and hat at R device pixels, in a square SPRITE_SPAN radii across. */
export function sprite(tier: number, hat: HatId, R: number): HTMLCanvasElement {
  const px = Math.max(4, Math.round(R))
  const key = `${tier}:${hat}:${px}`
  let c = sprites.get(key)
  if (c) return c
  if (sprites.size > 120) sprites.clear()
  const side = Math.ceil(px * SPRITE_SPAN)
  c = canvas(side, side)
  const g = ctx2d(c)
  g.translate(side / 2, side / 2)
  drawBody(g, tier, px)
  drawHat(g, tier, px, hat)
  sprites.set(key, c)
  return c
}

const portraits = new Map<string, HTMLCanvasElement>()

/** A finished picture (face and all), for the chain strip, cards and the Book. */
export function portrait(tier: number, R: number, hat: HatId = "none", silhouette = false): HTMLCanvasElement {
  const px = Math.max(4, Math.round(R))
  const key = `${tier}:${px}:${hat}:${silhouette ? 1 : 0}`
  let c = portraits.get(key)
  if (c) return c
  if (portraits.size > 160) portraits.clear()
  const side = Math.ceil(px * SPRITE_SPAN)
  c = canvas(side, side)
  const g = ctx2d(c)
  g.translate(side / 2, side / 2)
  drawPortrait(g, Math.min(EGG, tier), px, hat, silhouette)
  portraits.set(key, c)
  return c
}

// ─── Powers ───────────────────────────────────────────────────────────────────

export const POWER_COLORS: Record<PowerKind, string> = { pop: "#ff5f8f", rainbow: "#ffd34a", shrink: "#62e6ff", flame: "#ff8a3d", petals: "#8fe08a", moonlight: "#cdd8ff", spark: "#ffe45c", honey: "#ffb93a", snow: "#d6f6ff" }

/** A power's look, centred on 0,0, radius R px. */
export function drawPower(g: CanvasRenderingContext2D, kind: PowerKind, R: number, t = 0): void {
  g.save()
  if (kind === "pop") {
    // A spiky pink star with a bright core.
    g.rotate(t * 1.5)
    g.fillStyle = "#ff5f8f"
    g.beginPath()
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU
      const r = k % 2 ? R * 0.62 : R * 1.08
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.closePath()
    g.fill()
    g.strokeStyle = "#a8204f"
    g.lineWidth = Math.max(1, R * 0.08)
    g.stroke()
    const core = g.createRadialGradient(-R * 0.15, -R * 0.15, 0, 0, 0, R * 0.62)
    core.addColorStop(0, "#ffffff")
    core.addColorStop(0.5, "#ffd0e0")
    core.addColorStop(1, "#ff5f8f")
    g.fillStyle = core
    g.beginPath()
    g.arc(0, 0, R * 0.55, 0, TAU)
    g.fill()
  } else if (kind === "rainbow") {
    // A ball of every colour, turning.
    const colors = ["#ff5f6d", "#ffa94a", "#ffe45c", "#5fe08a", "#4cc3ff", "#9b6bff"]
    g.rotate(t * 2)
    colors.forEach((c, i) => {
      g.fillStyle = c
      g.beginPath()
      g.moveTo(0, 0)
      g.arc(0, 0, R, (i / colors.length) * TAU, ((i + 1) / colors.length) * TAU)
      g.closePath()
      g.fill()
    })
    g.rotate(-t * 2)
    const shine = g.createRadialGradient(-R * 0.35, -R * 0.4, 0, 0, 0, R)
    shine.addColorStop(0, "rgba(255,255,255,0.9)")
    shine.addColorStop(0.35, "rgba(255,255,255,0.15)")
    shine.addColorStop(1, "rgba(255,255,255,0)")
    g.fillStyle = shine
    g.beginPath()
    g.arc(0, 0, R, 0, TAU)
    g.fill()
    g.strokeStyle = "rgba(255,255,255,0.9)"
    g.lineWidth = Math.max(1, R * 0.08)
    g.stroke()
  } else if (kind !== "shrink") {
    drawTrick(g, kind, R, t)
  } else {
    // A little potion: drink-me blue, a cork, a bubble.
    g.fillStyle = "#d9f6ff"
    g.fillRect(-R * 0.22, -R * 1.0, R * 0.44, R * 0.42)
    g.fillStyle = "#b07a4a"
    g.fillRect(-R * 0.26, -R * 1.12, R * 0.52, R * 0.22)
    const liquid = g.createRadialGradient(-R * 0.2, 0, 0, 0, R * 0.15, R * 0.85)
    liquid.addColorStop(0, "#c8fbff")
    liquid.addColorStop(0.5, "#62e6ff")
    liquid.addColorStop(1, "#1f8fd0")
    g.fillStyle = liquid
    g.beginPath()
    g.arc(0, R * 0.2, R * 0.78, 0, TAU)
    g.fill()
    g.strokeStyle = "rgba(255,255,255,0.85)"
    g.lineWidth = Math.max(1, R * 0.08)
    g.stroke()
    g.fillStyle = "rgba(255,255,255,0.85)"
    g.beginPath()
    g.arc(-R * 0.28, R * 0.02, R * 0.14, 0, TAU)
    g.arc(R * 0.18, R * 0.38, R * 0.08, 0, TAU)
    g.fill()
  }
  g.restore()
}

/** A dragon's trick: its sign on a dark medal with a bright rim, so it is never taken for magic. */
function drawTrick(g: CanvasRenderingContext2D, kind: TrickKind, R: number, t: number): void {
  const medal = g.createRadialGradient(-R * 0.3, -R * 0.35, 0, 0, 0, R)
  medal.addColorStop(0, "#5b3a8c")
  medal.addColorStop(1, "#24123f")
  g.fillStyle = medal
  g.beginPath()
  g.arc(0, 0, R, 0, TAU)
  g.fill()
  g.strokeStyle = POWER_COLORS[kind]
  g.lineWidth = Math.max(1.5, R * 0.13)
  g.stroke()
  g.fillStyle = POWER_COLORS[kind]
  g.strokeStyle = POWER_COLORS[kind]
  g.lineCap = "round"
  g.lineJoin = "round"
  const pulse = 1 + Math.sin(t * 5) * 0.05
  g.scale(pulse, pulse)
  g.beginPath()
  if (kind === "flame") {
    g.moveTo(0, -R * 0.68)
    g.bezierCurveTo(R * 0.12, -R * 0.3, R * 0.56, -R * 0.12, R * 0.44, R * 0.28)
    g.bezierCurveTo(R * 0.34, R * 0.66, -R * 0.34, R * 0.66, -R * 0.44, R * 0.28)
    g.bezierCurveTo(-R * 0.5, 0, -R * 0.2, -R * 0.08, -R * 0.16, -R * 0.3)
    g.bezierCurveTo(-R * 0.06, -R * 0.4, -R * 0.02, -R * 0.52, 0, -R * 0.68)
    g.fill()
    g.fillStyle = "#fff0a8"
    g.beginPath()
    g.ellipse(0, R * 0.3, R * 0.17, R * 0.23, 0, 0, TAU)
    g.fill()
  } else if (kind === "petals") {
    // Two twins under one leaf.
    g.arc(-R * 0.27, R * 0.2, R * 0.27, 0, TAU)
    g.moveTo(R * 0.54, R * 0.2)
    g.arc(R * 0.27, R * 0.2, R * 0.27, 0, TAU)
    g.fill()
    g.fillStyle = "#ffd1e8"
    g.beginPath()
    g.moveTo(-R * 0.5, -R * 0.26)
    g.quadraticCurveTo(0, -R * 0.85, R * 0.5, -R * 0.26)
    g.quadraticCurveTo(0, -R * 0.12, -R * 0.5, -R * 0.26)
    g.fill()
  } else if (kind === "moonlight") {
    g.arc(0, 0, R * 0.58, -Math.PI * 0.62, Math.PI * 0.62, false)
    g.quadraticCurveTo(R * 0.3, 0, -R * 0.2, -R * 0.54)
    g.fill()
  } else if (kind === "spark") {
    g.moveTo(R * 0.16, -R * 0.66)
    g.lineTo(-R * 0.38, R * 0.1)
    g.lineTo(-R * 0.02, R * 0.1)
    g.lineTo(-R * 0.16, R * 0.66)
    g.lineTo(R * 0.4, -R * 0.14)
    g.lineTo(R * 0.04, -R * 0.14)
    g.closePath()
    g.fill()
  } else if (kind === "honey") {
    g.moveTo(0, -R * 0.64)
    g.quadraticCurveTo(R * 0.52, 0, R * 0.42, R * 0.26)
    g.arc(0, R * 0.2, R * 0.43, 0.15, Math.PI - 0.15, false)
    g.quadraticCurveTo(-R * 0.52, 0, 0, -R * 0.64)
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.8)"
    g.beginPath()
    g.ellipse(-R * 0.16, R * 0.16, R * 0.08, R * 0.15, 0.3, 0, TAU)
    g.fill()
  } else {
    g.lineWidth = R * 0.12
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI + Math.PI / 6
      const [c, d] = [Math.cos(a), Math.sin(a)]
      g.moveTo(-c * R * 0.62, -d * R * 0.62)
      g.lineTo(c * R * 0.62, d * R * 0.62)
      for (const side of [-1, 1]) {
        g.moveTo(side * c * R * 0.36, side * d * R * 0.36)
        g.lineTo(side * c * R * 0.5 - d * R * 0.18, side * d * R * 0.5 + c * R * 0.18)
      }
    }
    g.stroke()
  }
}

// ─── The parasol ──────────────────────────────────────────────────────────────

const GORES = [-1, -0.62, -0.21, 0.21, 0.62, 1] as const
/** The gores' two colours, left out where they are the dragon's own and cream. */
const PARASOL_COLORS: Partial<Record<ParasolId, readonly string[]>> = {
  dots: ["#4cc3ff", "#4cc3ff"],
  sunny: ["#ffd34a", "#ffb02e"],
  hearts: ["#ffd6e6", "#ffc2d9"],
  melon: ["#ff5f6d", "#ff7480"],
  stars: ["#3b3a8c", "#4b4aa8"],
  daisies: ["#8fd46a", "#7cc65a"],
  candy: ["#ff7fb0", "#ffffff"],
  moons: ["#5a4a92", "#46387a"],
  waves: ["#2fa7c9", "#bdeeff"],
  rainbow: ["#ff5f6d", "#ffa94a", "#ffe45c", "#5fe08a", "#4cc3ff"],
  scales: ["#ff7a3d", "#ff9550"],
}

/** The parasol, open, its rim's middle at the origin, in units of a jar (its width is 1.9). `body` and `trim` are the jar's dragon's. */
export function drawParasol(g: CanvasRenderingContext2D, id: ParasolId, body: string, trim: string): void {
  const half = 0.95
  g.save()
  g.lineJoin = "round"
  g.lineCap = "round"
  g.strokeStyle = "#6b4226"
  g.lineWidth = 0.09
  g.beginPath()
  g.moveTo(0, 0.2)
  g.lineTo(0, -0.62)
  g.stroke()
  const colors = PARASOL_COLORS[id] ?? [body, "#fff8ea"]
  for (let i = 0; i + 1 < GORES.length; i++) {
    const [from, to] = [GORES[i] as number, GORES[i + 1] as number]
    g.fillStyle = colors[i % colors.length] as string
    // One gore of the canopy: from the tip down to a scallop at the rim.
    g.beginPath()
    g.moveTo(0, -0.66)
    g.quadraticCurveTo(from * half * 0.95, -0.6, from * half, 0)
    g.quadraticCurveTo(((from + to) / 2) * half, -0.16, to * half, 0)
    g.quadraticCurveTo(to * half * 0.95, -0.6, 0, -0.66)
    g.fill()
  }
  // Its pattern: small marks set along the canopy.
  const spots = [
    [-0.62, -0.24],
    [-0.33, -0.42],
    [0, -0.3],
    [0.33, -0.42],
    [0.62, -0.24],
  ] as const
  const dot = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.fill()
  }
  for (const [x, y] of spots) {
    if (id === "dots") dot(x, y, 0.085, "#ffffff")
    else if (id === "melon") {
      g.fillStyle = "#3a1a2a"
      g.beginPath()
      g.ellipse(x, y, 0.035, 0.06, x * 0.6, 0, TAU)
      g.fill()
    } else if (id === "daisies") {
      for (let k = 0; k < 5; k++) dot(x + Math.cos((k / 5) * TAU) * 0.07, y + Math.sin((k / 5) * TAU) * 0.07, 0.048, "#ffffff")
      dot(x, y, 0.045, "#ffcf4a")
    } else if (id === "hearts") {
      g.fillStyle = "#ff4f7a"
      g.beginPath()
      g.moveTo(x, y + 0.09)
      g.bezierCurveTo(x - 0.17, y - 0.03, x - 0.06, y - 0.14, x, y - 0.04)
      g.bezierCurveTo(x + 0.06, y - 0.14, x + 0.17, y - 0.03, x, y + 0.09)
      g.fill()
    } else if (id === "stars") {
      g.fillStyle = "#ffe45c"
      g.beginPath()
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU - Math.PI / 2
        const r = k % 2 ? 0.045 : 0.1
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      }
      g.closePath()
      g.fill()
    } else if (id === "moons") {
      g.fillStyle = "#fff6c8"
      g.beginPath()
      g.arc(x, y, 0.085, -Math.PI * 0.6, Math.PI * 0.6, false)
      g.quadraticCurveTo(x + 0.04, y, x + 0.085 * Math.cos(Math.PI * 0.6), y - 0.085 * Math.sin(Math.PI * 0.6))
      g.fill()
    } else if (id === "scales") {
      g.strokeStyle = "#a8361a"
      g.lineWidth = 0.035
      g.beginPath()
      g.arc(x, y, 0.11, 0.1, Math.PI - 0.1)
      g.stroke()
    }
  }
  g.strokeStyle = "rgba(40, 14, 60, 0.45)"
  g.lineWidth = 0.05
  g.beginPath()
  g.moveTo(-half, 0)
  g.quadraticCurveTo(-half * 0.95, -0.6, 0, -0.66)
  g.quadraticCurveTo(half * 0.95, -0.6, half, 0)
  g.stroke()
  dot(0, -0.7, 0.09, id === "melon" ? "#3f9a4a" : trim)
  g.restore()
}

// ─── The glass ────────────────────────────────────────────────────────────────

type GlassLook = { tint: string; edge: string; shine: string; rim: string }
const GLASS: Record<GlassId, GlassLook> = {
  clear: { tint: "rgba(190, 225, 255, 0.10)", edge: "rgba(215, 240, 255, 0.55)", shine: "rgba(255,255,255,0.55)", rim: "rgba(235, 248, 255, 0.85)" },
  honey: { tint: "rgba(255, 180, 60, 0.26)", edge: "rgba(255, 205, 110, 0.65)", shine: "rgba(255,245,200,0.6)", rim: "rgba(255, 214, 120, 0.95)" },
  frost: { tint: "rgba(225, 245, 255, 0.3)", edge: "rgba(245, 252, 255, 0.8)", shine: "rgba(255,255,255,0.7)", rim: "rgba(255, 255, 255, 0.95)" },
  starry: { tint: "rgba(40, 40, 140, 0.4)", edge: "rgba(150, 150, 255, 0.65)", shine: "rgba(220,220,255,0.55)", rim: "rgba(190, 190, 255, 0.95)" },
  rainbow: { tint: "rgba(255, 190, 250, 0.18)", edge: "rgba(255, 255, 255, 0.6)", shine: "rgba(255,255,255,0.6)", rim: "rgba(255, 255, 255, 0.95)" },
  mint: { tint: "rgba(90, 240, 180, 0.24)", edge: "rgba(150, 255, 215, 0.65)", shine: "rgba(235,255,245,0.6)", rim: "rgba(170, 255, 220, 0.95)" },
  rose: { tint: "rgba(255, 110, 160, 0.24)", edge: "rgba(255, 170, 200, 0.7)", shine: "rgba(255,235,242,0.6)", rim: "rgba(255, 185, 210, 0.95)" },
  sea: { tint: "rgba(30, 150, 210, 0.34)", edge: "rgba(90, 210, 240, 0.65)", shine: "rgba(215,250,255,0.55)", rim: "rgba(130, 230, 250, 0.95)" },
  amber: { tint: "rgba(200, 80, 10, 0.32)", edge: "rgba(245, 140, 50, 0.7)", shine: "rgba(255,225,180,0.6)", rim: "rgba(255, 165, 80, 0.95)" },
  night: { tint: "rgba(20, 10, 60, 0.55)", edge: "rgba(110, 90, 210, 0.75)", shine: "rgba(190,180,255,0.5)", rim: "rgba(150, 130, 245, 0.95)" },
  gold: { tint: "rgba(255, 205, 60, 0.2)", edge: "rgba(255, 207, 74, 0.95)", shine: "rgba(255,250,215,0.75)", rim: "rgba(255, 225, 120, 1)" },
  coral: { tint: "rgba(255, 120, 100, 0.26)", edge: "rgba(255, 165, 145, 0.75)", shine: "rgba(255,255,255,0.6)", rim: "rgba(255, 165, 145, 0.95)" },
  lime: { tint: "rgba(170, 230, 50, 0.26)", edge: "rgba(200, 245, 100, 0.75)", shine: "rgba(255,255,255,0.6)", rim: "rgba(200, 245, 100, 0.95)" },
  plum: { tint: "rgba(150, 60, 170, 0.26)", edge: "rgba(195, 120, 220, 0.75)", shine: "rgba(255,255,255,0.6)", rim: "rgba(195, 120, 220, 0.95)" },
  lagoon: { tint: "rgba(20, 190, 180, 0.26)", edge: "rgba(90, 230, 215, 0.75)", shine: "rgba(255,255,255,0.6)", rim: "rgba(90, 230, 215, 0.95)" },
  moonstone: { tint: "rgba(200, 205, 240, 0.26)", edge: "rgba(225, 230, 255, 0.75)", shine: "rgba(255,255,255,0.6)", rim: "rgba(225, 230, 255, 0.95)" },
  opal: { tint: "rgba(235, 200, 255, 0.26)", edge: "rgba(255, 240, 255, 0.75)", shine: "rgba(255,255,255,0.6)", rim: "rgba(255, 240, 255, 0.95)" },
  dragon: { tint: "rgba(255, 90, 60, 0.2)", edge: "rgba(255, 120, 80, 0.8)", shine: "rgba(255,230,190,0.6)", rim: "rgba(255, 180, 90, 0.95)" },
}

const WALL = 0.32

function tracePath(g: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[], s: number, from: number): void {
  g.beginPath()
  pts.forEach(([x, y], i) => {
    const yy = Math.max(from, y)
    if (i === 0) g.moveTo(x * s, yy * s)
    else g.lineTo(x * s, yy * s)
  })
}

export type JarLayers = { back: HTMLCanvasElement; front: HTMLCanvasElement; x0: number; y0: number }

const jarCache = new Map<string, JarLayers>()

/** The jar's glass in two layers (behind the creatures and in front), in device pixels. */
export function jarLayers(jar: Jar, glass: GlassId, scale: number): JarLayers {
  const key = `${jar.id}:${glass}:${scale.toFixed(2)}`
  const known = jarCache.get(key)
  if (known) return known
  if (jarCache.size > 8) jarCache.clear()
  const s = scale
  const x0 = -(SIDE + 1.2) * s
  const y0 = -1.2 * s
  const w = (jar.width + (SIDE + 1.2) * 2) * s
  const h = (jar.depth + BELOW + 2.6) * s
  const look = GLASS[glass]
  const pts = jar.outline
  const back = canvas(w, h)
  const front = canvas(w, h)
  const b = ctx2d(back)
  const f = ctx2d(front)
  b.translate(-x0, -y0)
  f.translate(-x0, -y0)

  // Behind: what stands under the jar, and the tint of the glass's far side.
  if (jar.id === "teacup") {
    const sy = (jar.depth + 0.45) * s
    const grad = b.createLinearGradient(0, sy - 0.4 * s, 0, sy + 0.6 * s)
    grad.addColorStop(0, "#ffffff")
    grad.addColorStop(1, "#d8cde8")
    b.fillStyle = grad
    b.beginPath()
    b.ellipse((jar.width / 2) * s, sy, (jar.width / 2 + 0.9) * s, 0.5 * s, 0, 0, TAU)
    b.fill()
    b.strokeStyle = "#e8b84a"
    b.lineWidth = 0.08 * s
    b.beginPath()
    b.ellipse((jar.width / 2) * s, sy, (jar.width / 2 + 0.6) * s, 0.36 * s, 0, 0, TAU)
    b.stroke()
  }
  tracePath(b, pts, s, -0.05)
  b.closePath()
  const tint = b.createLinearGradient(0, 0, jar.width * s, 0)
  tint.addColorStop(0, look.tint)
  tint.addColorStop(0.5, "rgba(255,255,255,0.03)")
  tint.addColorStop(1, look.tint)
  b.fillStyle = tint
  b.fill()
  if (glass === "dragon") {
    // Scales, rising from the floor and thinning out.
    b.save()
    b.clip()
    b.strokeStyle = "rgba(255, 170, 110, 0.3)"
    b.lineWidth = Math.max(1, 0.05 * s)
    for (let row = 0; row < 7; row++) {
      b.globalAlpha = 1 - row / 7
      for (let x = row % 2 ? -0.6 : 0; x < jar.width + 1; x += 1.2) {
        b.beginPath()
        b.arc(x * s, (jar.depth - row * 0.62) * s, 0.6 * s, Math.PI, TAU)
        b.stroke()
      }
    }
    b.restore()
  }
  if (glass === "starry" || glass === "night") {
    b.save()
    b.clip()
    b.fillStyle = "rgba(255,255,255,0.7)"
    for (let i = 0; i < 40; i++) {
      const x = ((i * 37) % 97) / 97
      const y = ((i * 61) % 89) / 89
      b.beginPath()
      b.arc(x * jar.width * s, y * jar.depth * s, (0.02 + (i % 3) * 0.015) * s, 0, TAU)
      b.fill()
    }
    b.restore()
  }

  // In front: the glass walls, a rim, light streaks.
  f.lineJoin = "round"
  f.lineCap = "round"
  // A soft dark edge first, so the glass reads on a bright sky as well as a dark room.
  tracePath(f, pts, s, -0.05)
  f.lineWidth = WALL * s + Math.max(2, 0.1 * s)
  f.strokeStyle = jar.id === "teacup" || jar.id === "honey" || jar.id === "globe" ? "rgba(110, 50, 90, 0.45)" : "rgba(10, 0, 30, 0.25)"
  f.stroke()
  tracePath(f, pts, s, -0.05)
  f.lineWidth = WALL * s
  if (glass === "rainbow" || glass === "opal") {
    const rb = f.createLinearGradient(0, 0, jar.width * s, jar.depth * s)
    for (const [i, c] of ["#ff8aa0", "#ffd36a", "#8af0a8", "#7ad0ff", "#c69bff"].entries()) rb.addColorStop(i / 4, c)
    f.strokeStyle = rb
    f.globalAlpha = 0.75
  } else f.strokeStyle = look.edge
  f.stroke()
  f.globalAlpha = 1
  tracePath(f, pts, s, -0.05)
  f.lineWidth = Math.max(1, 0.06 * s)
  f.strokeStyle = "rgba(255,255,255,0.75)"
  f.stroke()
  // Streaks of light down the left and right walls.
  f.strokeStyle = look.shine
  f.lineWidth = 0.18 * s
  f.beginPath()
  f.moveTo(0.42 * s, 0.6 * s)
  f.lineTo(0.42 * s, jar.depth * 0.55 * s)
  f.stroke()
  f.lineWidth = 0.08 * s
  f.globalAlpha = 0.6
  f.beginPath()
  f.moveTo(0.75 * s, 0.8 * s)
  f.lineTo(0.75 * s, jar.depth * 0.3 * s)
  f.stroke()
  f.beginPath()
  f.moveTo((jar.width - 0.4) * s, 1 * s)
  f.lineTo((jar.width - 0.4) * s, jar.depth * 0.42 * s)
  f.stroke()
  f.globalAlpha = 1
  if (glass === "frost") {
    f.fillStyle = "rgba(255,255,255,0.55)"
    for (let i = 0; i < 26; i++) {
      const left = i % 2 === 0
      const y = jar.depth * (0.55 + ((i * 29) % 40) / 100)
      const x = left ? 0.25 + ((i * 7) % 5) * 0.1 : jar.width - 0.25 - ((i * 11) % 5) * 0.1
      f.beginPath()
      f.arc(x * s, y * s, (0.05 + (i % 4) * 0.03) * s, 0, TAU)
      f.fill()
    }
  }
  // The rim at the mouth.
  const lip = (x: number) => {
    f.fillStyle = look.rim
    f.beginPath()
    f.ellipse(x * s, -0.05 * s, 0.3 * s, 0.16 * s, 0, 0, TAU)
    f.fill()
  }
  if (jar.id === "teacup") {
    f.strokeStyle = "#f0c04a"
    f.lineWidth = 0.16 * s
    f.beginPath()
    f.moveTo(-0.1 * s, -0.05 * s)
    f.lineTo(-0.02 * s, 0.05 * s)
    f.moveTo((jar.width + 0.1) * s, -0.05 * s)
    f.lineTo((jar.width + 0.02) * s, 0.05 * s)
    f.stroke()
    // The handle.
    f.beginPath()
    f.moveTo((jar.width - 0.25) * s, 2.2 * s)
    f.bezierCurveTo((jar.width + 1.5) * s, 1.8 * s, (jar.width + 1.6) * s, 6.2 * s, (jar.width - 0.8) * s, 6.6 * s)
    f.strokeStyle = "rgba(150, 70, 120, 0.45)"
    f.lineWidth = 0.34 * s + Math.max(2, 0.1 * s)
    f.stroke()
    f.strokeStyle = look.edge
    f.lineWidth = 0.34 * s
    f.stroke()
    f.strokeStyle = "rgba(255,255,255,0.7)"
    f.lineWidth = 0.07 * s
    f.stroke()
  }
  lip(0)
  lip(jar.width)
  // A painted band near the top (the teacup's gold, a jar's label line).
  if (jar.id === "pantry" || jar.id === "storm") {
    f.strokeStyle = "rgba(255,255,255,0.18)"
    f.lineWidth = 0.1 * s
    f.beginPath()
    f.moveTo(0.1 * s, 0.35 * s)
    f.lineTo((jar.width - 0.1) * s, 0.35 * s)
    f.stroke()
  }
  const layers = { back, front, x0, y0 }
  jarCache.set(key, layers)
  return layers
}

// ─── Backdrops ────────────────────────────────────────────────────────────────

export type Backdrop = { readonly canvas: HTMLCanvasElement; readonly key: string }

/** Each place's sky, top to bottom. */
export const SKY: Readonly<Record<JarId, readonly string[]>> = {
  pantry: ["#3b1f5c", "#7a3a52", "#4a2236"],
  teacup: ["#8fd3ff", "#ffd9ec", "#ffe9c8"],
  moon: ["#0b1033", "#1c2a6b", "#22346f"],
  honey: ["#4b86c9", "#f7c06a", "#f4a63e"],
  globe: ["#1f3f7a", "#6f8fd0", "#e3b9d8"],
  storm: ["#1a1033", "#3b2266", "#24163d"],
}

const backdrops = new Map<string, HTMLCanvasElement>()

/** The place around a jar, for the whole frame, in device pixels. */
export function backdrop(jarId: JarId, jar: Jar, layout: Layout, dpr: number): HTMLCanvasElement {
  const key = `${jarId}:${layout.width}x${layout.height}:${layout.scale.toFixed(2)}:${layout.ox.toFixed(1)}:${dpr.toFixed(2)}`
  const known = backdrops.get(key)
  if (known) return known
  if (backdrops.size > 4) backdrops.clear()
  const W = layout.width * dpr
  const H = layout.height * dpr
  const c = canvas(W, H)
  const g = ctx2d(c)
  g.scale(dpr, dpr)
  const w = layout.width
  const h = layout.height
  const s = layout.scale
  const floorY = layout.oy + (jar.depth + BELOW * 0.55) * s
  const cx = layout.ox + (jar.width / 2) * s
  const rand = (i: number) => {
    const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  if (jarId === "pantry") {
    const sky = g.createLinearGradient(0, 0, 0, h)
    SKY.pantry.forEach((color, i) => void sky.addColorStop([0, 0.55, 1][i] as number, color))
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    // Planks.
    g.strokeStyle = "rgba(0,0,0,0.18)"
    g.lineWidth = 2
    const plank = Math.max(40, s * 2.6)
    for (let x = (cx % plank) - plank; x < w; x += plank) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, floorY)
      g.stroke()
    }
    // Warm candlelight behind the jar.
    const glow = g.createRadialGradient(cx, floorY - jar.depth * s * 0.55, 10, cx, floorY - jar.depth * s * 0.55, Math.max(w, h) * 0.7)
    glow.addColorStop(0, "rgba(255, 196, 112, 0.55)")
    glow.addColorStop(1, "rgba(255, 190, 110, 0)")
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
    // Things on the shelf, in shadow: a crock, a bottle, a stack of bowls, a candle that lights it all.
    const thing = (x: number, draw: (u: number) => void) => {
      if (x < -s * 2 || x > w + s * 2) return
      g.save()
      g.translate(x, floorY)
      draw(s)
      g.restore()
    }
    g.fillStyle = "rgba(40, 14, 44, 0.5)"
    const near = (jar.width / 2 + 2.4) * s
    thing(cx - near, (u) => {
      g.beginPath()
      g.roundRect(-u * 1.3, -u * 3.4, u * 2.6, u * 3.4, u * 0.6)
      g.roundRect(-u * 1.0, -u * 4.0, u * 2.0, u * 0.8, u * 0.2)
      g.fill()
    })
    thing(cx - near - s * 3.4, (u) => {
      g.beginPath()
      g.roundRect(-u * 0.8, -u * 3.6, u * 1.6, u * 3.6, u * 0.5)
      g.roundRect(-u * 0.32, -u * 5.6, u * 0.64, u * 2.4, u * 0.2)
      g.fill()
    })
    thing(cx + near + s * 3.6, (u) => {
      for (let i = 0; i < 3; i++) {
        g.beginPath()
        g.ellipse(0, -u * (0.5 + i * 0.7), u * (1.7 - i * 0.18), u * 0.55, 0, 0, Math.PI)
        g.rect(-u * (1.7 - i * 0.18), -u * (0.62 + i * 0.7), u * (3.4 - i * 0.36), u * 0.16)
        g.fill()
      }
    })
    thing(cx + near, (u) => {
      const halo = g.createRadialGradient(0, -u * 4.1, 0, 0, -u * 4.1, u * 4.5)
      halo.addColorStop(0, "rgba(255, 220, 140, 0.75)")
      halo.addColorStop(1, "rgba(255, 200, 120, 0)")
      g.save()
      g.fillStyle = halo
      g.fillRect(-u * 4.6, -u * 8.7, u * 9.2, u * 9.2)
      g.fillStyle = "#f6e3c2"
      g.beginPath()
      g.roundRect(-u * 0.55, -u * 3.2, u * 1.1, u * 3.2, u * 0.2)
      g.fill()
      g.fillStyle = "#ffd34a"
      g.beginPath()
      g.moveTo(0, -u * 4.7)
      g.quadraticCurveTo(u * 0.5, -u * 3.7, 0, -u * 3.35)
      g.quadraticCurveTo(-u * 0.5, -u * 3.7, 0, -u * 4.7)
      g.fill()
      g.restore()
    })
    // The shelf.
    const shelf = g.createLinearGradient(0, floorY, 0, floorY + s * 1.4)
    shelf.addColorStop(0, "#a8673a")
    shelf.addColorStop(0.25, "#7a4426")
    shelf.addColorStop(1, "#3d1f18")
    g.fillStyle = shelf
    g.fillRect(0, floorY, w, h - floorY)
    g.fillStyle = "rgba(255, 220, 170, 0.35)"
    g.fillRect(0, floorY, w, 2)
    // Dust motes in the light.
    g.fillStyle = "rgba(255, 230, 190, 0.5)"
    for (let i = 0; i < 40; i++) {
      g.beginPath()
      g.arc(rand(i) * w, rand(i + 99) * floorY, 0.6 + rand(i + 7) * 1.6, 0, TAU)
      g.fill()
    }
  } else if (jarId === "teacup") {
    const sky = g.createLinearGradient(0, 0, 0, h)
    SKY.teacup.forEach((color, i) => void sky.addColorStop([0, 0.55, 1][i] as number, color))
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    g.fillStyle = "rgba(255,255,255,0.75)"
    for (let i = 0; i < 6; i++) {
      const x = rand(i) * w
      const y = rand(i + 3) * h * 0.4
      const r = 20 + rand(i + 5) * 40
      for (let k = 0; k < 4; k++) {
        g.beginPath()
        g.arc(x + k * r * 0.6, y + (k % 2) * r * 0.15, r * (0.6 + (k % 2) * 0.25), 0, TAU)
        g.fill()
      }
    }
    // A hedge, then the table.
    g.fillStyle = "#5fbf6a"
    for (let x = -20; x < w + 40; x += 34) {
      g.beginPath()
      g.arc(x, floorY - 8, 30 + rand(x) * 12, 0, TAU)
      g.fill()
    }
    g.fillStyle = "#fff4f8"
    g.fillRect(0, floorY, w, h - floorY)
    g.fillStyle = "rgba(255, 120, 160, 0.35)"
    const sq = Math.max(16, s * 1.2)
    for (let y = floorY; y < h; y += sq) {
      for (let x = ((Math.floor((y - floorY) / sq) % 2) * sq) % (sq * 2); x < w; x += sq * 2) g.fillRect(x, y, sq, sq)
    }
  } else if (jarId === "moon") {
    const sky = g.createLinearGradient(0, 0, 0, h)
    SKY.moon.forEach((color, i) => void sky.addColorStop([0, 0.7, 1][i] as number, color))
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(255,255,255,${0.3 + rand(i + 5) * 0.7})`
      g.beginPath()
      g.arc(rand(i) * w, rand(i + 40) * h * 0.85, 0.5 + rand(i + 9) * 1.4, 0, TAU)
      g.fill()
    }
    // Upright, the moon hangs in the sky above the bowl; sideways the score is there, so it rises behind the bowl.
    const wide = layout.mode === "wide"
    const mx = wide ? cx + jar.width * 0.22 * s : w * 0.82
    const my = wide ? layout.oy + 2.4 * s : h * 0.16
    const mr = wide ? 1.7 * s : Math.min(w, h) * 0.1
    const moonGlow = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3)
    moonGlow.addColorStop(0, "rgba(220, 230, 255, 0.35)")
    moonGlow.addColorStop(1, "rgba(220, 230, 255, 0)")
    g.fillStyle = moonGlow
    g.fillRect(0, 0, w, h)
    g.fillStyle = "#f4f1dc"
    g.beginPath()
    g.arc(mx, my, mr, 0, TAU)
    g.fill()
    g.fillStyle = "rgba(180, 175, 150, 0.45)"
    for (const [dx, dy, r] of [
      [-0.3, -0.2, 0.22],
      [0.25, 0.1, 0.15],
      [-0.05, 0.35, 0.12],
    ] as const) {
      g.beginPath()
      g.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU)
      g.fill()
    }
    // A stone pedestal.
    g.fillStyle = "#3a3f73"
    g.fillRect(0, floorY, w, h - floorY)
    g.fillStyle = "#5a619e"
    g.fillRect(cx - (jar.width / 2 + 1.2) * s, floorY - 0.15 * s, (jar.width + 2.4) * s, 0.5 * s)
  } else if (jarId === "honey") {
    // A sunny meadow by the hives.
    const sky = g.createLinearGradient(0, 0, 0, h)
    SKY.honey.forEach((color, i) => void sky.addColorStop([0, 0.5, 1][i] as number, color))
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    const sunX = layout.mode === "wide" ? cx + jar.width * 0.95 * s : w * 0.8
    const sun = g.createRadialGradient(sunX, h * 0.32, 4, sunX, h * 0.32, Math.max(w, h) * 0.45)
    sun.addColorStop(0, "rgba(255, 250, 215, 0.95)")
    sun.addColorStop(0.12, "rgba(255, 236, 160, 0.6)")
    sun.addColorStop(1, "rgba(255, 220, 130, 0)")
    g.fillStyle = sun
    g.fillRect(0, 0, w, h)
    for (const [base, color] of [
      [0.62, "#b9a24a"],
      [0.72, "#8f9a3c"],
      [0.84, "#5f8436"],
    ] as const) {
      g.fillStyle = color
      g.beginPath()
      g.moveTo(0, floorY)
      for (let x = 0; x <= w + 20; x += 20) g.lineTo(x, floorY * base + Math.sin(x / (90 + base * 60) + base * 20) * 16)
      g.lineTo(w, floorY)
      g.fill()
    }
    // Hives of straw.
    for (const x of [cx - (jar.width / 2 + 3.2) * s, cx + (jar.width / 2 + 3.4) * s]) {
      for (let i = 0; i < 4; i++) {
        const rw = s * (1.9 - i * i * 0.13)
        g.fillStyle = i % 2 ? "#d9983a" : "#e8ad4c"
        g.beginPath()
        g.roundRect(x - rw, floorY - s * (0.95 + i * 0.85), rw * 2, s * 0.95, s * 0.45)
        g.fill()
      }
      g.fillStyle = "#5a3212"
      g.beginPath()
      g.arc(x, floorY - s * 0.75, s * 0.42, Math.PI, 0)
      g.fill()
    }
    for (let i = 0; i < 40; i++) {
      const x = rand(i + 11) * w
      const y = floorY * (0.8 + rand(i + 31) * 0.19)
      g.fillStyle = ["#fff4e2", "#ff9ac4", "#ffe066"][i % 3] as string
      g.beginPath()
      g.arc(x, y, 1.6 + rand(i) * 2.2, 0, TAU)
      g.fill()
    }
    const board = g.createLinearGradient(0, floorY, 0, h)
    board.addColorStop(0, "#c98a48")
    board.addColorStop(1, "#7a4622")
    g.fillStyle = board
    g.fillRect(0, floorY, w, h - floorY)
    g.fillStyle = "rgba(255, 240, 200, 0.45)"
    g.fillRect(0, floorY, w, 2)
  } else if (jarId === "globe") {
    // A window on a snowy town at dusk.
    const sky = g.createLinearGradient(0, 0, 0, h)
    SKY.globe.forEach((color, i) => void sky.addColorStop([0, 0.55, 1][i] as number, color))
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    for (const [base, color, snow] of [
      [0.6, "#5a78b8", "#dfeaff"],
      [0.74, "#46609c", "#eef5ff"],
    ] as const) {
      const step = Math.max(110, s * 6)
      for (let x = -step; x < w + step; x += step) {
        const top = floorY * (base - 0.12 - rand(x + base) * 0.1)
        g.fillStyle = color
        g.beginPath()
        g.moveTo(x - step * 0.75, floorY)
        g.lineTo(x, top)
        g.lineTo(x + step * 0.75, floorY)
        g.fill()
        g.fillStyle = snow
        g.beginPath()
        g.moveTo(x - step * 0.16, top + (floorY - top) * 0.21)
        g.lineTo(x, top)
        g.lineTo(x + step * 0.16, top + (floorY - top) * 0.21)
        g.quadraticCurveTo(x, top + (floorY - top) * 0.12, x - step * 0.16, top + (floorY - top) * 0.21)
        g.fill()
      }
    }
    // Little houses with their lights on.
    for (let i = 0, x = s; x < w; i++, x += s * 3.4) {
      const hh = s * (1.5 + rand(i + 3) * 1.1)
      g.fillStyle = "#3a2f63"
      g.fillRect(x - s * 0.9, floorY - hh, s * 1.8, hh)
      g.fillStyle = "#f4f9ff"
      g.beginPath()
      g.moveTo(x - s * 1.2, floorY - hh)
      g.lineTo(x, floorY - hh - s * 1.1)
      g.lineTo(x + s * 1.2, floorY - hh)
      g.fill()
      g.fillStyle = "#ffd98a"
      g.fillRect(x - s * 0.5, floorY - hh * 0.65, s * 0.36, s * 0.42)
      g.fillRect(x + s * 0.16, floorY - hh * 0.65, s * 0.36, s * 0.42)
    }
    g.fillStyle = "rgba(255,255,255,0.85)"
    for (let i = 0; i < 70; i++) {
      g.beginPath()
      g.arc(rand(i + 60) * w, rand(i + 90) * floorY, 0.8 + rand(i + 9) * 1.8, 0, TAU)
      g.fill()
    }
    const sill = g.createLinearGradient(0, floorY, 0, h)
    sill.addColorStop(0, "#ffffff")
    sill.addColorStop(0.3, "#c9daf6")
    sill.addColorStop(1, "#5e74ab")
    g.fillStyle = sill
    g.fillRect(0, floorY, w, h - floorY)
  } else {
    const sky = g.createLinearGradient(0, 0, 0, h)
    SKY.storm.forEach((color, i) => void sky.addColorStop([0, 0.6, 1][i] as number, color))
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    // Two banks of storm cloud across the top: billows lit from above, dark beneath.
    const bank = (base: number, size: number, top: string, under: string, seed: number) => {
      const step = size * 0.9
      g.save()
      g.shadowColor = "rgba(10, 4, 30, 0.5)"
      g.shadowBlur = size * 0.4
      for (let x = -size + (rand(seed) - 0.5) * step; x < w + size; x += step * (0.7 + rand(x + seed) * 0.5)) {
        const r = size * (0.7 + rand(x * 0.3 + seed) * 0.6)
        const y = base - rand(x + seed * 3) * size * 0.5
        const fill = g.createLinearGradient(0, y - r, 0, y + r)
        fill.addColorStop(0, top)
        fill.addColorStop(1, under)
        g.fillStyle = fill
        g.beginPath()
        g.arc(x, y, r, 0, TAU)
        g.fill()
      }
      g.fillStyle = under
      g.fillRect(0, 0, w, base)
      g.restore()
    }
    const cloud = Math.max(40, Math.min(w, h) * 0.13)
    bank(h * 0.05, cloud * 1.2, "#3a2c66", "#22173f", 3)
    bank(h * 0.0, cloud, "#5a4a92", "#2e2152", 17)
    g.strokeStyle = "rgba(180, 190, 255, 0.18)"
    g.lineWidth = 1.2
    for (let i = 0; i < 70; i++) {
      const x = rand(i + 50) * w
      const y = rand(i + 80) * h
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x - 6, y + 16)
      g.stroke()
    }
    g.fillStyle = "#2a2346"
    g.fillRect(0, floorY, w, h - floorY)
    g.fillStyle = "rgba(160, 140, 255, 0.3)"
    g.fillRect(0, floorY, w, 2)
  }
  // A soft shadow under the jar.
  const shadow = g.createRadialGradient(cx, floorY + 2, 2, cx, floorY + 2, (jar.width / 2 + 1) * s)
  shadow.addColorStop(0, "rgba(0,0,0,0.35)")
  shadow.addColorStop(1, "rgba(0,0,0,0)")
  g.fillStyle = shadow
  g.save()
  g.translate(cx, floorY + 2)
  g.scale(1, 0.18)
  g.beginPath()
  g.arc(0, 0, (jar.width / 2 + 1) * s, 0, TAU)
  g.fill()
  g.restore()
  // A vignette.
  const vig = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75)
  vig.addColorStop(0, "rgba(0,0,0,0)")
  vig.addColorStop(1, "rgba(10,0,20,0.45)")
  g.fillStyle = vig
  g.fillRect(0, 0, w, h)
  backdrops.set(key, c)
  return c
}

/** How tall the jar's whole picture is, in jar units (for cards). */
export const JAR_UNITS_H = ABOVE + BELOW
