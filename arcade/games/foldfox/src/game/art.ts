// Everything drawn is folded paper: flat faces, a crease down the middle, one
// side catching the light. The runner is drawn live from a handful of faces;
// what stands beside the track is baked once into sprites per land.

import { type Biome, BIOMES, type DecorKind, mix, type Palette, paletteOf } from "../biomes.ts"
import type { Fall } from "./falls.ts"
import { ANIMAL_COLORS, type AnimalId, type PalId, type PaperId } from "../wardrobe.ts"

type Ctx = CanvasRenderingContext2D
type Pt = readonly [number, number]

export function poly(g: Ctx, pts: readonly Pt[], fill: string): void {
  g.beginPath()
  g.moveTo((pts[0] as Pt)[0], (pts[0] as Pt)[1])
  for (let i = 1; i < pts.length; i++) g.lineTo((pts[i] as Pt)[0], (pts[i] as Pt)[1])
  g.closePath()
  g.fillStyle = fill
  g.fill()
}

/** A face folded down its middle: the left half lit, the right half in shade. */
function folded(g: Ctx, pts: readonly Pt[], top: Pt, bottom: Pt, color: string, depth = 0.16): void {
  poly(g, pts, color)
  // Shade the right of the crease.
  g.save()
  g.beginPath()
  g.moveTo((pts[0] as Pt)[0], (pts[0] as Pt)[1])
  for (let i = 1; i < pts.length; i++) g.lineTo((pts[i] as Pt)[0], (pts[i] as Pt)[1])
  g.closePath()
  g.clip()
  g.beginPath()
  g.moveTo(top[0], top[1] - 1000)
  g.lineTo(top[0], top[1])
  g.lineTo(bottom[0], bottom[1])
  g.lineTo(bottom[0], bottom[1] + 1000)
  g.lineTo(bottom[0] + 1000, bottom[1] + 1000)
  g.lineTo(top[0] + 1000, top[1] - 1000)
  g.closePath()
  g.fillStyle = `rgba(20,10,40,${depth})`
  g.fill()
  g.restore()
}

// ─── Paper patterns for the runner ───────────────────────────────────────────

export type PaperLook = { readonly base: string; readonly belly: string; readonly accent: string; readonly pattern: PaperId }

export const PAPER_BASE: Record<PaperId, string | null> = {
  own: null,
  sky: "#8fd3ff",
  mint: "#7fe3c4",
  dots: "#ff8fa3",
  stripes: "#4a6cf0",
  washi: "#ffc2d4",
  news: "#ecebe6",
  night: "#2a3478",
  gold: "#f4c440",
  map: "#e8d3a2",
  marble: "#dfe6ee",
  leaf: "#79b85a",
  rainbow: "#ff9d5c",
  galaxy: "#3b1f5e",
  comic: "#ffd84a",
  picnic: "#fff4ea",
  waves: "#1f8fa8",
  aurora: "#123a4a",
  pebbles: "#f3ead9",
  window: "#3f8fd2",
  tartan: "#2f7a58",
  dunes: "#f6cf92",
  berries: "#ffd9e4",
  zigzag: "#fff6e0",
}

export function paperLook(animal: AnimalId, paper: PaperId): PaperLook {
  const [base, belly, accent] = ANIMAL_COLORS[animal]
  return { base: PAPER_BASE[paper] ?? base, belly, accent, pattern: paper }
}

const tiles = new Map<PaperId, HTMLCanvasElement | null>()

/** A small repeating tile for a patterned paper, or null for a plain one. */
function patternTile(paper: PaperId): HTMLCanvasElement | null {
  if (tiles.has(paper)) return tiles.get(paper) ?? null
  let tile: HTMLCanvasElement | null = null
  const make = (size: number, draw: (g: Ctx) => void) => {
    const c = document.createElement("canvas")
    c.width = size
    c.height = size
    const g = c.getContext("2d")
    if (g) draw(g)
    return c
  }
  if (paper === "dots")
    tile = make(24, (g) => {
      g.fillStyle = "rgba(255,255,255,0.9)"
      for (const [x, y] of [
        [6, 6],
        [18, 18],
      ] as const) {
        g.beginPath()
        g.arc(x, y, 3.4, 0, Math.PI * 2)
        g.fill()
      }
    })
  else if (paper === "stripes")
    tile = make(24, (g) => {
      g.fillStyle = "rgba(255,255,255,0.92)"
      g.fillRect(0, 0, 24, 8)
    })
  else if (paper === "washi")
    tile = make(32, (g) => {
      g.fillStyle = "#ff7aa2"
      for (const [x, y] of [
        [8, 8],
        [24, 24],
      ] as const) {
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2
          g.beginPath()
          g.arc(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.4, 0, Math.PI * 2)
          g.fill()
        }
        g.fillStyle = "#ffe38a"
        g.beginPath()
        g.arc(x, y, 1.8, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = "#ff7aa2"
      }
    })
  else if (paper === "news")
    tile = make(32, (g) => {
      g.fillStyle = "rgba(60,60,70,0.55)"
      for (let y = 3; y < 32; y += 5) g.fillRect(2, y, 12 + ((y * 7) % 12), 2)
      for (let y = 3; y < 32; y += 5) g.fillRect(18, y, 6 + ((y * 5) % 8), 2)
    })
  else if (paper === "night")
    tile = make(32, (g) => {
      g.fillStyle = "#ffe58a"
      for (const [x, y, r] of [
        [6, 8, 1.6],
        [22, 4, 1.1],
        [16, 20, 2],
        [28, 27, 1.2],
        [5, 26, 1],
      ] as const) {
        g.beginPath()
        g.arc(x, y, r, 0, Math.PI * 2)
        g.fill()
      }
    })
  else if (paper === "gold")
    tile = make(32, (g) => {
      const grad = g.createLinearGradient(0, 0, 32, 32)
      grad.addColorStop(0, "rgba(255,255,255,0.45)")
      grad.addColorStop(0.5, "rgba(255,255,255,0)")
      grad.addColorStop(1, "rgba(255,255,255,0.3)")
      g.fillStyle = grad
      g.fillRect(0, 0, 32, 32)
    })
  else if (paper === "map")
    tile = make(40, (g) => {
      g.strokeStyle = "rgba(120,80,40,0.55)"
      g.lineWidth = 1.4
      g.beginPath()
      g.moveTo(0, 14)
      g.quadraticCurveTo(12, 4, 22, 16)
      g.quadraticCurveTo(30, 26, 40, 14)
      g.stroke()
      g.setLineDash([3, 3])
      g.strokeStyle = "#d9534f"
      g.beginPath()
      g.moveTo(6, 36)
      g.quadraticCurveTo(18, 22, 32, 32)
      g.stroke()
      g.setLineDash([])
      g.beginPath()
      g.moveTo(29, 28)
      g.lineTo(35, 35)
      g.moveTo(35, 28)
      g.lineTo(29, 35)
      g.stroke()
    })
  else if (paper === "marble")
    tile = make(40, (g) => {
      for (const [color, dy] of [
        ["#7d9bd0", 0],
        ["#c58bb8", 9],
        ["#ffffff", 20],
        ["#5f7fb8", 29],
      ] as const) {
        g.strokeStyle = color
        g.lineWidth = 3
        g.beginPath()
        g.moveTo(0, 4 + dy)
        g.bezierCurveTo(12, 14 + dy, 26, -8 + dy, 40, 4 + dy)
        g.stroke()
      }
    })
  else if (paper === "leaf")
    tile = make(32, (g) => {
      g.strokeStyle = "rgba(235,255,210,0.75)"
      g.lineWidth = 1.6
      g.beginPath()
      g.moveTo(16, 0)
      g.lineTo(16, 32)
      for (const y of [6, 16, 26]) {
        g.moveTo(16, y)
        g.lineTo(4, y - 6)
        g.moveTo(16, y)
        g.lineTo(28, y - 6)
      }
      g.stroke()
    })
  else if (paper === "rainbow")
    tile = make(42, (g) => {
      for (const [i, c] of ["#ff6b6b", "#ffa94d", "#ffd23f", "#69db7c", "#4fb3ff", "#9775fa"].entries()) {
        g.fillStyle = c
        g.fillRect(0, i * 7, 42, 7)
      }
    })
  else if (paper === "comic")
    tile = make(32, (g) => {
      // Newspaper dots, small to large, and a bang.
      g.fillStyle = "#ff5a4a"
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          g.beginPath()
          g.arc(4 + x * 8, 4 + y * 8, 0.9 + y * 0.75, 0, Math.PI * 2)
          g.fill()
        }
      g.strokeStyle = "#2b6fe0"
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(0, 30)
      g.lineTo(9, 19)
      g.lineTo(15, 27)
      g.lineTo(32, 10)
      g.stroke()
    })
  else if (paper === "picnic")
    tile = make(24, (g) => {
      // A checked cloth: where two bands cross the red is full.
      g.fillStyle = "rgba(226,60,72,0.5)"
      g.fillRect(0, 0, 12, 24)
      g.fillRect(0, 0, 24, 12)
    })
  else if (paper === "waves")
    tile = make(32, (g) => {
      // Rows of round waves, each row over the one behind it.
      for (const [y, from] of [
        [16, 0],
        [32, -16],
        [48, 0],
      ] as const)
        for (let x = from; x <= 32; x += 32)
          for (const [r, color] of [
            [16, "#e8fbff"],
            [13, "#1f8fa8"],
            [9, "#bdeef5"],
            [6, "#1f8fa8"],
          ] as const) {
            g.fillStyle = color
            g.beginPath()
            g.arc(x + 16, y, r, Math.PI, Math.PI * 2)
            g.fill()
          }
    })
  else if (paper === "aurora")
    tile = make(48, (g) => {
      for (const [color, y] of [
        ["rgba(90,255,190,0.75)", 8],
        ["rgba(120,200,255,0.6)", 24],
        ["rgba(210,130,255,0.6)", 38],
      ] as const) {
        g.strokeStyle = color
        g.lineWidth = 7
        g.beginPath()
        g.moveTo(0, y)
        g.bezierCurveTo(16, y - 9, 32, y + 9, 48, y)
        g.stroke()
      }
      g.fillStyle = "#ffffff"
      for (const [x, y] of [
        [10, 16],
        [34, 3],
        [40, 31],
        [20, 45],
      ] as const) {
        g.beginPath()
        g.arc(x, y, 1.3, 0, Math.PI * 2)
        g.fill()
      }
    })
  else if (paper === "pebbles")
    tile = make(36, (g) => {
      for (const [x, y, w, h, turn, color] of [
        [8, 8, 7, 5, 0.4, "#e2725b"],
        [26, 6, 6, 4, -0.5, "#4a7c86"],
        [18, 18, 5, 4, 1, "#e9b44c"],
        [6, 26, 6, 4, -0.8, "#7a9e7e"],
        [28, 28, 7, 5, 0.7, "#8a6f9e"],
      ] as const) {
        g.fillStyle = color
        g.beginPath()
        g.ellipse(x, y, w, h, turn, 0, Math.PI * 2)
        g.fill()
      }
    })
  else if (paper === "window")
    tile = make(36, (g) => {
      // Coloured glass, leaded.
      for (const [color, points] of [
        ["#e8505b", [[0, 0], [18, 0], [18, 18]]],
        ["#f9d56e", [[18, 0], [36, 0], [18, 18]]],
        ["#14b1ab", [[0, 0], [18, 18], [0, 36]]],
        ["#9b5de5", [[36, 0], [36, 36], [18, 18]]],
      ] as const) {
        g.fillStyle = color
        g.beginPath()
        for (const [x, y] of points) g.lineTo(x, y)
        g.closePath()
        g.fill()
      }
      g.strokeStyle = "#2a2f45"
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(36, 36)
      g.moveTo(36, 0)
      g.lineTo(0, 36)
      g.moveTo(18, 0)
      g.lineTo(18, 18)
      g.stroke()
    })
  else if (paper === "tartan")
    tile = make(36, (g) => {
      // Wide bands crossed by fine lines, the same both ways.
      for (const [from, wide, color] of [
        [2, 12, "rgba(22,52,92,0.55)"],
        [22, 5, "rgba(214,60,60,0.7)"],
        [30, 1.6, "#ffe08a"],
      ] as const) {
        g.fillStyle = color
        g.fillRect(from, 0, wide, 36)
        g.fillRect(0, from, 36, wide)
      }
    })
  else if (paper === "dunes")
    tile = make(40, (g) => {
      // Sand blown in ripples, each lit on one side.
      for (const y of [6, 19, 32]) {
        for (const [dy, color, wide] of [
          [2.4, "rgba(196,120,52,0.7)", 4],
          [-0.6, "#fff0cf", 2.6],
        ] as const) {
          g.strokeStyle = color
          g.lineWidth = wide
          g.beginPath()
          g.moveTo(0, y + dy)
          g.bezierCurveTo(13, y + dy - 8, 27, y + dy + 8, 40, y + dy)
          g.stroke()
        }
      }
    })
  else if (paper === "berries")
    tile = make(36, (g) => {
      for (const [x, y] of [
        [9, 10],
        [27, 28],
      ] as const) {
        g.fillStyle = "#e8364f"
        g.beginPath()
        g.moveTo(x, y + 9)
        g.bezierCurveTo(x - 11, y + 1, x - 8, y - 6, x, y - 4)
        g.bezierCurveTo(x + 8, y - 6, x + 11, y + 1, x, y + 9)
        g.fill()
        g.fillStyle = "#3f9b4f"
        g.beginPath()
        for (const dx of [-5, 0, 5]) {
          g.moveTo(x, y - 3)
          g.lineTo(x + dx - 2, y - 8)
          g.lineTo(x + dx + 2, y - 8)
        }
        g.fill()
        g.fillStyle = "#ffe08a"
        for (const [dx, dy] of [
          [-3, 0],
          [3, 0],
          [0, 4],
        ] as const) g.fillRect(x + dx - 0.8, y + dy - 0.8, 1.6, 1.6)
      }
    })
  else if (paper === "zigzag")
    tile = make(32, (g) => {
      for (const [y, color] of [
        [2, "#ff7a59"],
        [12.7, "#2bb3a3"],
        [23.3, "#5468d4"],
      ] as const) {
        g.strokeStyle = color
        g.lineWidth = 5
        g.beginPath()
        for (let x = -8; x <= 40; x += 8) g.lineTo(x, y + (Math.round(x / 8) % 2 === 0 ? 0 : 8))
        g.stroke()
      }
    })
  else if (paper === "galaxy")
    tile = make(48, (g) => {
      const glow = g.createRadialGradient(24, 24, 2, 24, 24, 22)
      glow.addColorStop(0, "rgba(255,130,220,0.75)")
      glow.addColorStop(0.5, "rgba(120,110,255,0.4)")
      glow.addColorStop(1, "rgba(60,30,95,0)")
      g.fillStyle = glow
      g.fillRect(0, 0, 48, 48)
      g.fillStyle = "#ffffff"
      for (const [x, y, r] of [
        [6, 9, 1.5],
        [30, 5, 1],
        [41, 20, 1.7],
        [16, 33, 1.2],
        [36, 40, 1.5],
        [5, 43, 1],
      ] as const) {
        g.beginPath()
        g.arc(x, y, r, 0, Math.PI * 2)
        g.fill()
      }
    })
  tiles.set(paper, tile)
  return tile
}

// ─── The runner ──────────────────────────────────────────────────────────────

export type Pose = {
  /** Run cycle phase, radians. */
  readonly phase: number
  /** 0 standing, 1 flat in a slide. */
  readonly slide: number
  /** In the air (tucks the legs). */
  readonly air: boolean
  /** Lean into a lane change, -1..1. */
  readonly lean: number
  /** Squash (<1) and stretch (>1) of height. */
  readonly squash: number
  /** Crumpled into a ball, 0..1. */
  readonly crumple: number
  /** Which way it crumples: a ball, a pleat, a flat sheet, a tumble. */
  readonly fall?: Fall
  /** Which of that fall's ends, and how far into it, 0 to 1. */
  readonly end?: number
  readonly after?: number
  /** Flying a paper plane. */
  readonly plane: boolean
  readonly time: number
  /** Turned to face us, and how it feels; null when it runs away from us. */
  readonly face?: Mood | null
  /** Waves a paw, 0 to 1. */
  readonly wave?: number
}

export type Mood = "happy" | "wow" | "proud" | "oops" | "calm"

/** How each animal is built, against the fox: body and head, wide and high, how long its legs are, and how it goes. */
type Build = { readonly bw: number; readonly bh: number; readonly hw: number; readonly hh: number; readonly leg: number; readonly gait: "trot" | "hop" | "waddle" | "lope" | "stomp" }
const BUILDS: Record<AnimalId, Build> = {
  fox: { bw: 0.9, bh: 1, hw: 1, hh: 1, leg: 1, gait: "trot" },
  frog: { bw: 1.22, bh: 0.62, hw: 1.24, hh: 0.84, leg: 0.7, gait: "hop" },
  bunny: { bw: 0.8, bh: 0.84, hw: 0.88, hh: 0.96, leg: 0.95, gait: "hop" },
  bear: { bw: 1.38, bh: 1.06, hw: 1.16, hh: 1, leg: 0.8, gait: "stomp" },
  penguin: { bw: 1.12, bh: 1.2, hw: 0.86, hh: 0.86, leg: 0.4, gait: "waddle" },
  tiger: { bw: 1.12, bh: 0.96, hw: 1.1, hh: 1.02, leg: 1.05, gait: "lope" },
  raccoon: { bw: 1.14, bh: 0.78, hw: 1.2, hh: 0.88, leg: 0.75, gait: "trot" },
  dragon: { bw: 0.86, bh: 1.16, hw: 0.82, hh: 0.92, leg: 0.9, gait: "stomp" },
}

/**
 * Draw the runner, from behind or facing us, feet at (x, y) on screen, `s` pixels a metre.
 * Every part is a folded face.
 */
export function drawRunner(g: Ctx, x: number, y: number, s: number, animal: AnimalId, paper: PaperLook, pose: Pose): void {
  g.save()
  g.translate(x, y)
  if (pose.crumple > 0) {
    drawCrumple(g, s, animal, paper, pose.crumple, pose.fall ?? "ball", pose.end ?? 0, pose.after ?? 0)
    g.restore()
    return
  }
  if (pose.plane) drawPlane(g, s, pose.time)
  const build = BUILDS[animal]
  const running = !pose.air && pose.slide <= 0.5
  // The penguin rocks from foot to foot; the bear and the dragon a little.
  const rock = running && !pose.plane ? Math.sin(pose.phase) * (build.gait === "waddle" ? 0.15 : build.gait === "stomp" ? 0.05 : 0) : 0
  g.rotate(pose.lean * 0.16 + rock)
  const belly = animal === "penguin" && pose.slide > 0.5
  const sy = pose.squash * (1 - pose.slide * (belly ? 0.62 : 0.55))
  const sx = (1 / Math.sqrt(pose.squash)) * (1 + pose.slide * (belly ? 0.45 : 0.3))
  g.scale(s * sx, -s * sy)
  // Now in metres, y up, feet at 0.
  const stride = Math.abs(Math.sin(pose.phase))
  const bob = running ? stride * (build.gait === "hop" ? 0.17 : build.gait === "stomp" ? 0.035 : 0.06) : 0
  const [base, bellyC, accent] = [paper.base, paper.belly, paper.accent]
  const dark = mix(base, "#1a1030", 0.35)
  const legC = animal === "penguin" ? "#ffb03b" : mix(base, "#1a1030", 0.25)
  const hip = 0.42 * build.leg

  // Legs: folded strips. Hoppers push off with both at once; the others swing.
  if (belly) for (const side of [-1, 1] as const) poly(g, [[side * 0.1, 0.9], [side * 0.34, 0.95], [side * 0.42, 1.22], [side * 0.2, 1.2]], legC)
  else if (!pose.plane) {
    const swing = pose.air ? 0 : Math.sin(pose.phase)
    const hops = build.gait === "hop"
    const apart = 0.15 * build.bw + (animal === "frog" ? 0.12 : 0)
    for (const side of [-1, 1] as const) {
      const lift = pose.air ? 0.22 * build.leg : hops ? bob * 0.8 : Math.max(0, side * swing) * 0.2 * build.leg
      const reach = pose.air ? side * 0.05 : hops ? side * bob * 0.5 : side * swing * 0.06
      const hx = side * apart
      const thick = animal === "bear" ? 1.5 : animal === "frog" ? 1.25 : 1
      poly(g, [[hx - 0.08 * thick, hip + bob], [hx + 0.08 * thick, hip + bob], [hx + 0.07 * thick + reach, lift + 0.02], [hx - 0.09 * thick + reach, lift]], legC)
      // Feet: the frog's and the penguin's are broad.
      const foot = animal === "frog" ? 0.2 : animal === "penguin" ? 0.17 : 0.1 * thick
      poly(g, [[hx - foot + reach, lift], [hx + foot + reach, lift + 0.02], [hx + 0.07 * thick + reach, lift + 0.09], [hx - 0.09 * thick + reach, lift + 0.08]], animal === "penguin" ? "#e8902a" : accent)
      if (animal === "frog") {
        // Haunches, folded out wide.
        const out = pose.air ? 0.1 : 0.34
        poly(g, [[side * 0.3, 0.3 + bob], [side * (0.42 + out * 0.6), 0.34 + bob + out * 0.4], [side * (0.46 + out * 0.3), 0.06 + lift], [side * 0.34, 0.1 + lift]], side < 0 ? mix(base, "#ffffff", 0.12) : dark)
      }
    }
  }

  g.translate(0, hip - 0.42 + bob)
  // The tail, behind the body: drawn first.
  drawTail(g, animal, base, bellyC, accent, pose)

  // Body: a six-sided fold, as wide and as high as the animal is.
  const at = (x: number, y: number): Pt => [x * build.bw, 0.38 + (y - 0.38) * build.bh]
  const body: Pt[] =
    animal === "penguin"
      ? [at(-0.24, 0.38), at(0.24, 0.38), at(0.4, 0.62), at(0.3, 0.94), at(0.15, 1.08), at(-0.15, 1.08), at(-0.3, 0.94), at(-0.4, 0.62)]
      : animal === "bear"
        ? [at(-0.36, 0.38), at(0.36, 0.38), at(0.41, 0.7), at(0.3, 1.02), at(0, 1.1), at(-0.3, 1.02), at(-0.41, 0.7)]
        : [at(-0.34, 0.38), at(0.34, 0.38), at(0.38, 0.86), at(0.2, 1.06), at(-0.2, 1.06), at(-0.38, 0.86)]
  const neck = 0.38 + 0.68 * build.bh
  folded(g, body, [0, neck], [0, 0.38], base)
  patternOver(g, body, paper.pattern)
  // A crisp edge round the body, and later the head.
  g.lineJoin = "round"
  g.lineWidth = 0.035
  g.strokeStyle = "rgba(30,20,50,0.55)"
  const edge = (shape: readonly Pt[]) => {
    g.beginPath()
    for (const [i, [x, y]] of shape.entries()) {
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.closePath()
    g.stroke()
  }
  edge(body)
  g.save()
  // Everything marked on the coat follows its shape.
  g.translate(0, 0.38 * (1 - build.bh))
  g.scale(build.bw, build.bh)
  if (animal === "tiger") {
    for (const yy of [0.55, 0.74, 0.92]) {
      poly(
        g,
        [
          [-0.36, yy],
          [-0.12, yy + 0.04],
          [-0.36, yy + 0.08],
        ],
        accent,
      )
      poly(
        g,
        [
          [0.36, yy],
          [0.12, yy + 0.04],
          [0.36, yy + 0.08],
        ],
        accent,
      )
    }
  }
  if (pose.face && animal !== "penguin") {
    // Its front: a pale bib folded into the coat.
    poly(g, [[-0.2, 1.04], [0.2, 1.04], [0.17, 0.62], [0, 0.46], [-0.17, 0.62]], bellyC)
    poly(g, [[0, 1.04], [0.2, 1.04], [0.17, 0.62], [0, 0.46]], "rgba(20,10,40,0.1)")
  } else if (pose.face) poly(g, [[-0.26, 1.02], [0.26, 1.02], [0.28, 0.6], [0, 0.42], [-0.28, 0.6]], bellyC)
  if (animal === "dragon") {
    drawWings(g, bellyC, accent, pose.time)
    // A row of plates down its back.
    if (!pose.face) for (const yy of [0.52, 0.72, 0.92]) poly(g, [[-0.09, yy], [0.09, yy], [0, yy + 0.2]], bellyC)
  }
  if (animal === "bear") {
    // Heavy arms.
    for (const side of [-1, 1] as const) poly(g, [[side * 0.36, 0.98], [side * 0.5, 0.86], [side * 0.5, 0.52], [side * 0.38, 0.5]], side < 0 ? mix(base, "#1a1030", 0.12) : dark)
  }
  if ((pose.wave ?? 0) > 0) {
    // One paw up, waving.
    const a = 0.5 + Math.sin(pose.time * 9) * 0.28
    const up = (pose.wave ?? 0) * 0.34
    const hx = 0.42 + Math.sin(a) * 0.12
    poly(g, [[0.26, 0.86], [0.36, 0.76], [hx + 0.1, 0.92 + up], [hx - 0.02, 1.0 + up]], base)
    poly(g, [[hx - 0.03, 0.98 + up], [hx + 0.11, 0.9 + up], [hx + 0.12, 1.04 + up], [hx + 0.02, 1.08 + up]], accent)
  }
  if (animal === "penguin") {
    // Flippers out to the sides.
    const flap = Math.sin(pose.phase) * 0.08
    poly(
      g,
      [
        [-0.36, 0.95],
        [-0.56, 0.55 + flap],
        [-0.36, 0.6],
      ],
      dark,
    )
    poly(
      g,
      [
        [0.36, 0.95],
        [0.56, 0.55 - flap],
        [0.36, 0.6],
      ],
      dark,
    )
  }

  g.restore()

  // The head, on the neck, as big as the animal's: a folded diamond.
  g.translate(0, neck - 1.06 * build.hh)
  g.scale(build.hw, build.hh)
  const head: Pt[] =
    animal === "raccoon"
      ? // Cheek tufts out to the sides.
        [[-0.26, 1.08], [0, 0.98], [0.26, 1.08], [0.42, 1.14], [0.3, 1.24], [0.26, 1.38], [0, 1.45], [-0.26, 1.38], [-0.3, 1.24], [-0.42, 1.14]]
      : animal === "bear" || animal === "penguin"
        ? [[-0.24, 1.06], [0.24, 1.06], [0.33, 1.2], [0.25, 1.39], [0, 1.47], [-0.25, 1.39], [-0.33, 1.2]]
        : animal === "frog"
          ? [[-0.33, 1.12], [-0.18, 1.02], [0.18, 1.02], [0.33, 1.12], [0.26, 1.34], [0, 1.38], [-0.26, 1.34]]
          : [[-0.31, 1.08], [0, 0.98], [0.31, 1.08], [0.28, 1.36], [0, 1.46], [-0.28, 1.36]]
  folded(g, head, [0, 1.46], [0, 0.98], base, 0.2)
  patternOver(g, head, paper.pattern)
  drawEars(g, animal, base, bellyC, accent, dark, pose.time, pose.air ? 1 : 0)
  if (pose.face) drawFace(g, animal, base, bellyC, accent, pose.face, pose.time)

  edge(head)
  g.restore()
}

function patternOver(g: Ctx, pts: readonly Pt[], paper: PaperId): void {
  const tile = patternTile(paper)
  if (!tile) return
  const pattern = g.createPattern(tile, "repeat")
  if (!pattern) return
  pattern.setTransform(new DOMMatrix().scale(1 / 90, 1 / 90))
  poly(g, pts, pattern as unknown as string)
}

function drawTail(g: Ctx, animal: AnimalId, base: string, belly: string, accent: string, pose: Pose): void {
  const sway = Math.sin(pose.phase * 0.5 + 0.6) * 0.12 + pose.lean * -0.2
  const up = pose.air ? 0.25 : pose.slide * -0.2
  if (animal === "fox") {
    const tip: Pt = [0.5 + sway, 0.95 + up]
    poly(g, [[0.05, 0.42], [0.42 + sway, 0.62 + up * 0.5], tip, [0.2 + sway * 0.5, 0.8 + up * 0.6]], base)
    poly(g, [[0.36 + sway, 0.78 + up * 0.8], tip, [0.3 + sway, 0.95 + up]], belly)
    poly(g, [[0.05, 0.42], [0.42 + sway, 0.62 + up * 0.5], [0.3 + sway * 0.6, 0.6 + up * 0.3]], "rgba(20,10,40,0.18)")
  } else if (animal === "raccoon") {
    // A fat ringed tail.
    for (let i = 0; i < 5; i++) {
      const t = i / 5
      const u = (i + 1) / 5
      const at = (k: number): Pt => [0.08 + k * 0.5 + sway * k, 0.42 + k * 0.42 + up * k]
      const [ax, ay] = at(t)
      const [bx, by] = at(u)
      const w = 0.1 + 0.06 * Math.sin(u * Math.PI)
      poly(g, [[ax - w * 0.6, ay + w], [ax + w * 0.6, ay - w], [bx + w * 0.6, by - w], [bx - w * 0.6, by + w]], i % 2 === 0 ? base : accent)
    }
  } else if (animal === "bear") {
    g.fillStyle = base
    g.beginPath()
    g.arc(0.06, 0.44, 0.1, 0, Math.PI * 2)
    g.fill()
  } else if (animal === "bunny") {
    g.fillStyle = belly
    g.beginPath()
    g.arc(0, 0.42, 0.13, 0, Math.PI * 2)
    g.fill()
  } else if (animal === "tiger") {
    const pts: Pt[] = [
      [0.1, 0.42],
      [0.35 + sway, 0.4 + up * 0.4],
      [0.55 + sway, 0.62 + up],
      [0.5 + sway, 0.7 + up],
      [0.3 + sway, 0.5 + up * 0.4],
      [0.08, 0.5],
    ]
    poly(g, pts, base)
    poly(g, [[0.5 + sway, 0.6 + up], [0.55 + sway, 0.62 + up], [0.5 + sway, 0.7 + up]], accent)
    poly(g, [[0.3 + sway, 0.42 + up * 0.4], [0.36 + sway, 0.44 + up * 0.4], [0.33 + sway, 0.5 + up * 0.4]], accent)
  } else if (animal === "dragon") {
    poly(
      g,
      [
        [0.05, 0.42],
        [0.45 + sway, 0.3 + up * 0.4],
        [0.62 + sway, 0.45 + up],
        [0.2, 0.55],
      ],
      base,
    )
    for (let i = 0; i < 3; i++) {
      const t = i / 3
      const px = 0.15 + t * 0.4 + sway * t
      const py = 0.5 - t * 0.1 + up * t
      poly(
        g,
        [
          [px, py],
          [px + 0.08, py + 0.14],
          [px + 0.12, py - 0.02],
        ],
        belly,
      )
    }
  }
}

function drawWings(g: Ctx, belly: string, accent: string, time: number): void {
  const flap = Math.sin(time * 9) * 0.12
  for (const side of [-1, 1] as const) {
    poly(
      g,
      [
        [side * 0.18, 0.95],
        [side * (0.72 + flap), 1.25 + flap],
        [side * 0.62, 0.9],
        [side * 0.3, 0.72],
      ],
      mix(belly, accent, 0.25),
    )
    poly(
      g,
      [
        [side * 0.18, 0.95],
        [side * (0.72 + flap), 1.25 + flap],
        [side * 0.46, 0.9],
      ],
      "rgba(20,10,40,0.15)",
    )
  }
}

function drawEars(g: Ctx, animal: AnimalId, base: string, belly: string, accent: string, dark: string, time: number, trailing = 0): void {
  if (animal === "bear") {
    for (const side of [-1, 1] as const) {
      g.fillStyle = side < 0 ? base : dark
      g.beginPath()
      g.arc(side * 0.23, 1.42, 0.12, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = belly
      g.beginPath()
      g.arc(side * 0.23, 1.42, 0.06, 0, Math.PI * 2)
      g.fill()
    }
  } else if (animal === "fox" || animal === "tiger" || animal === "raccoon") {
    const tall = animal === "fox" ? 0.34 : 0.18
    for (const side of [-1, 1] as const) {
      poly(
        g,
        [
          [side * 0.28, 1.28],
          [side * 0.08, 1.4],
          [side * 0.25, 1.4 + tall],
        ],
        side < 0 ? base : dark,
      )
      poly(
        g,
        [
          [side * 0.24, 1.33],
          [side * 0.14, 1.4],
          [side * 0.24, 1.33 + tall * 0.6],
        ],
        accent,
      )
    }
  } else if (animal === "bunny") {
    // Up as it runs; in a jump they stream out behind.
    const flop = Math.sin(time * 6) * 0.03 + trailing * 0.24
    const tip = trailing * 0.22
    for (const side of [-1, 1] as const) {
      poly(
        g,
        [
          [side * 0.2, 1.36],
          [side * 0.06, 1.42],
          [side * (0.12 + flop), 2.0 - tip],
          [side * (0.25 + flop), 1.95 - tip],
        ],
        side < 0 ? base : dark,
      )
      poly(
        g,
        [
          [side * 0.17, 1.45],
          [side * 0.11, 1.47],
          [side * (0.15 + flop), 1.88 - tip],
          [side * (0.2 + flop), 1.86 - tip],
        ],
        belly,
      )
    }
  } else if (animal === "frog") {
    for (const side of [-1, 1] as const) {
      g.fillStyle = side < 0 ? base : dark
      g.beginPath()
      g.arc(side * 0.17, 1.44, 0.12, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = belly
      g.beginPath()
      g.arc(side * 0.17, 1.47, 0.06, 0, Math.PI * 2)
      g.fill()
    }
  } else if (animal === "dragon") {
    for (const side of [-1, 1] as const) {
      poly(
        g,
        [
          [side * 0.2, 1.36],
          [side * 0.1, 1.42],
          [side * 0.4, 1.82],
        ],
        belly,
      )
    }
  } else if (animal === "penguin") {
    // A round head: a small cap of shade.
    poly(
      g,
      [
        [-0.2, 1.4],
        [0, 1.47],
        [0.2, 1.4],
        [0, 1.36],
      ],
      dark,
    )
  }
}

const INK = "#241730"

/** The face, in the runner's own metres: eyes that blink, a nose, and a mouth that says how it feels. */
function drawFace(g: Ctx, animal: AnimalId, base: string, belly: string, accent: string, mood: Mood, time: number): void {
  // Cheeks and muzzle, folded in from the sides.
  if (animal === "penguin") poly(g, [[-0.22, 1.32], [0, 1.24], [0.22, 1.32], [0.23, 1.12], [0, 1.02], [-0.23, 1.12]], belly)
  else if (animal === "bear" || animal === "bunny" || animal === "dragon") poly(g, [[-0.14, 1.16], [0, 1.22], [0.14, 1.16], [0.12, 1.05], [0, 1.0], [-0.12, 1.05]], belly)
  else if (animal === "frog") poly(g, [[-0.28, 1.12], [0.28, 1.12], [0.16, 1.03], [0, 0.99], [-0.16, 1.03]], belly)
  else {
    for (const side of [-1, 1] as const) poly(g, [[side * 0.3, 1.26], [side * 0.04, 1.14], [0, 0.99], [side * 0.3, 1.08]], side < 0 ? belly : mix(belly, "#1a1030", 0.08))
    if (animal === "raccoon") for (const side of [-1, 1] as const) poly(g, [[side * 0.31, 1.3], [side * 0.03, 1.27], [side * 0.05, 1.14], [side * 0.27, 1.13]], accent)
    if (animal === "tiger") for (const side of [-1, 1] as const) poly(g, [[side * 0.05, 1.45], [side * 0.11, 1.42], [side * 0.06, 1.33]], accent)
  }
  if (animal === "tiger") poly(g, [[-0.025, 1.46], [0.025, 1.46], [0, 1.34]], accent)

  // Eyes: a blink every few seconds.
  const frog = animal === "frog"
  const ex = frog ? 0.17 : 0.135
  const ey = frog ? 1.46 : 1.22
  const shut = mood === "calm" || time % 3.4 < 0.13
  const r = mood === "wow" ? 0.068 : 0.054
  for (const side of [-1, 1] as const) {
    if (mood === "proud" || shut) {
      // Closed: a small happy bow, or a line.
      g.strokeStyle = animal === "raccoon" ? "#ffffff" : INK
      g.lineWidth = 0.032
      g.lineCap = "round"
      g.beginPath()
      if (mood === "proud") g.arc(side * ex, ey - 0.03, 0.055, 0.15 * Math.PI, 0.85 * Math.PI)
      else {
        g.moveTo(side * ex - 0.05, ey)
        g.lineTo(side * ex + 0.05, ey)
      }
      g.stroke()
      continue
    }
    if (frog || animal === "raccoon") {
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(side * ex, ey, r * 1.35, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = INK
    g.beginPath()
    g.ellipse(side * ex, ey, r * 0.86, r * 1.1, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#ffffff"
    g.beginPath()
    g.arc(side * ex + 0.018, ey + 0.024, r * 0.36, 0, Math.PI * 2)
    g.fill()
    if (mood === "oops") {
      // Brows up in the middle.
      g.strokeStyle = INK
      g.lineWidth = 0.026
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(side * (ex + 0.06), ey + 0.085)
      g.lineTo(side * (ex - 0.045), ey + 0.125)
      g.stroke()
    }
  }

  // Nose, or a beak.
  if (animal === "penguin") {
    poly(g, [[-0.08, 1.14], [0.08, 1.14], [0, 1.03]], "#ffb03b")
    poly(g, [[0, 1.14], [0.08, 1.14], [0, 1.03]], "#e8902a")
    if (mood === "wow" || mood === "happy") poly(g, [[-0.05, 1.05], [0.05, 1.05], [0, 0.99]], "#d97a20")
    return
  }
  if (animal === "dragon") {
    g.fillStyle = INK
    for (const side of [-1, 1] as const) {
      g.beginPath()
      g.arc(side * 0.045, 1.14, 0.016, 0, Math.PI * 2)
      g.fill()
    }
  } else if (!frog) poly(g, [[-0.045, 1.13], [0.045, 1.13], [0, 1.08]], animal === "bunny" ? "#ff7aa8" : INK)

  // Mouth.
  const my = frog ? 1.1 : 1.06
  g.strokeStyle = INK
  g.lineWidth = 0.024
  g.lineCap = "round"
  if (mood === "wow") {
    g.fillStyle = "#8a2b3d"
    g.beginPath()
    g.ellipse(0, my - 0.02, 0.036, 0.046, 0, 0, Math.PI * 2)
    g.fill()
  } else if (mood === "oops") {
    g.beginPath()
    g.moveTo(-0.05, my - 0.01)
    g.quadraticCurveTo(-0.02, my + 0.02, 0, my - 0.01)
    g.quadraticCurveTo(0.02, my - 0.035, 0.05, my - 0.005)
    g.stroke()
  } else {
    const w = frog ? 0.16 : mood === "happy" || mood === "proud" ? 0.07 : 0.045
    g.beginPath()
    g.moveTo(-w, my)
    g.quadraticCurveTo(0, my - (mood === "calm" ? 0.03 : 0.075), w, my)
    if (mood === "happy") {
      g.closePath()
      g.fillStyle = "#c2465a"
      g.fill()
    }
    g.stroke()
    if (animal === "bunny") {
      g.fillStyle = "#ffffff"
      g.fillRect(-0.022, my - 0.045, 0.044, 0.04)
    }
  }
  void base
}

// ─── What a sheet folds into ─────────────────────────────────────────────────

/** A paper boat, the runner's own paper, with the runner looking out over the bow. */
function drawBoat(g: Ctx, animal: AnimalId, paper: PaperLook, pose: Pose): void {
  const rock = Math.sin(pose.time * 5) * 0.06
  g.save()
  g.rotate(rock + pose.lean * 0.12)
  // The runner's head and shoulders, down in the boat.
  g.save()
  g.translate(0, -0.28)
  g.beginPath()
  g.rect(-1, 0.75, 2, 2)
  g.clip()
  headBehind(g, animal, paper, pose)
  g.restore()
  const hull: Pt[] = [[-0.98, 0.66], [-0.42, 0.44], [0.42, 0.44], [0.98, 0.66], [0.5, 0.0], [-0.5, 0.0]]
  folded(g, hull, [0, 0.66], [0, 0], mix(paper.base, "#ffffff", 0.3), 0.18)
  patternOver(g, hull, paper.pattern)
  poly(g, [[-0.98, 0.66], [-0.42, 0.44], [0, 0.44], [0, 0.32], [-0.6, 0.3]], "rgba(255,255,255,0.45)")
  g.lineWidth = 0.035
  g.strokeStyle = "rgba(30,20,50,0.6)"
  g.lineJoin = "round"
  g.beginPath()
  for (const [i, [x, y]] of hull.entries()) {
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.closePath()
  g.stroke()
  // The wave it pushes.
  const wash = 0.12 + Math.abs(Math.sin(pose.time * 7)) * 0.1
  for (const side of [-1, 1] as const) poly(g, [[side * 0.45, 0], [side * (0.95 + wash), 0.02], [side * (0.8 + wash), 0.22]], "rgba(255,255,255,0.85)")
  g.restore()
}

/** A folded hopper: wide springy legs under it, the runner's head on top. */
function drawHopper(g: Ctx, animal: AnimalId, paper: PaperLook, pose: Pose): void {
  const spread = pose.air ? 0.2 : 0
  const legs = mix(paper.base, "#1a1030", 0.22)
  g.save()
  g.rotate(pose.lean * 0.14)
  for (const side of [-1, 1] as const) {
    poly(g, [[side * 0.2, 0.62], [side * 0.72, 0.5 - spread], [side * (0.5 + spread), 0.0 - spread * 0.6], [side * 0.3, 0.32]], legs)
    poly(g, [[side * 0.72, 0.5 - spread], [side * (0.88 + spread), 0.02 - spread], [side * (0.5 + spread), 0.0 - spread * 0.6]], mix(paper.base, "#ffffff", 0.2))
  }
  const back: Pt[] = [[-0.46, 0.34], [0, 0.18], [0.46, 0.34], [0.34, 0.84], [0, 0.98], [-0.34, 0.84]]
  folded(g, back, [0, 0.98], [0, 0.18], paper.base, 0.18)
  patternOver(g, back, paper.pattern)
  g.translate(0, -0.18)
  headBehind(g, animal, paper, pose)
  g.restore()
}

/** Only the head and ears, from behind. */
function headBehind(g: Ctx, animal: AnimalId, paper: PaperLook, pose: Pose): void {
  const head: Pt[] = [[-0.31, 1.08], [0, 0.98], [0.31, 1.08], [0.28, 1.36], [0, 1.46], [-0.28, 1.36]]
  folded(g, head, [0, 1.46], [0, 0.98], paper.base, 0.2)
  patternOver(g, head, paper.pattern)
  drawEars(g, animal, paper.base, paper.belly, paper.accent, mix(paper.base, "#1a1030", 0.35), pose.time)
}

/** The runner folded into a shape: feet at (x, y), `s` pixels a metre. The plane is drawn under the runner itself. */
export function drawForm(g: Ctx, form: "boat" | "hopper", x: number, y: number, s: number, animal: AnimalId, paper: PaperLook, pose: Pose): void {
  g.save()
  g.translate(x, y)
  g.scale(s / Math.sqrt(pose.squash), -s * pose.squash)
  if (form === "boat") drawBoat(g, animal, paper, pose)
  else drawHopper(g, animal, paper, pose)
  g.restore()
}

/** What is left of a square sheet, in halves of its side, after some folds. */
export type Left = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }

/** The half that turns over in a fold, and the half it lands on. */
export function foldHalves(at: Left, way: "left" | "right" | "jump" | "slide"): { readonly turns: Left; readonly stays: Left } {
  const mx = (at.x0 + at.x1) / 2
  const my = (at.y0 + at.y1) / 2
  if (way === "left") return { turns: { ...at, x0: mx }, stays: { ...at, x1: mx } }
  if (way === "right") return { turns: { ...at, x1: mx }, stays: { ...at, x0: mx } }
  if (way === "jump") return { turns: { ...at, y1: my }, stays: { ...at, y0: my } }
  return { turns: { ...at, y0: my }, stays: { ...at, y1: my } }
}

/**
 * A sheet part folded: centred at 0,0, `r` pixels to a side's middle. `turn`,
 * 0 to 1, is how far the last fold has gone over; `next`, the crease to come.
 */
export function drawSheet(g: Ctx, r: number, paper: PaperLook, ways: readonly ("left" | "right" | "jump" | "slide")[], turn: number, next: "left" | "right" | "jump" | "slide" | null, time: number): void {
  let at: Left = { x0: -1, x1: 1, y0: -1, y1: 1 }
  let turning: { turns: Left; way: "left" | "right" | "jump" | "slide"; stays: Left } | null = null
  for (const [i, way] of ways.entries()) {
    const h = foldHalves(at, way)
    if (i === ways.length - 1 && turn < 1) turning = { ...h, way }
    at = h.stays
  }
  const back = mix(paper.base, "#ffffff", 0.55)
  const box = (q: Left, color: string) => {
    poly(g, [[q.x0 * r, -q.y1 * r], [q.x1 * r, -q.y1 * r], [q.x1 * r, -q.y0 * r], [q.x0 * r, -q.y0 * r]], color)
    g.lineWidth = Math.max(1.5, r * 0.035)
    g.strokeStyle = "rgba(36,23,48,0.75)"
    g.lineJoin = "round"
    g.strokeRect(q.x0 * r, -q.y1 * r, (q.x1 - q.x0) * r, (q.y1 - q.y0) * r)
  }
  g.fillStyle = "rgba(20,10,40,0.22)"
  g.fillRect(at.x0 * r + r * 0.05, -at.y1 * r + r * 0.09, (at.x1 - at.x0) * r, (at.y1 - at.y0) * r)
  box(at, ways.length > 0 && !turning ? back : paper.base)
  if (ways.length > 1 || (ways.length === 1 && !turning)) {
    // Layers show at the folded edge.
    g.strokeStyle = "rgba(255,255,255,0.7)"
    g.lineWidth = Math.max(1, r * 0.03)
    g.strokeRect(at.x0 * r + r * 0.06, -at.y1 * r + r * 0.06, (at.x1 - at.x0) * r - r * 0.12, (at.y1 - at.y0) * r - r * 0.12)
  }
  if (turning) {
    // The half going over: it narrows to the crease, then opens on the other side.
    const c = Math.cos(turn * Math.PI)
    const q = turning.turns
    const flat = turning.way === "left" || turning.way === "right"
    const crease = turning.way === "left" ? q.x0 : turning.way === "right" ? q.x1 : turning.way === "jump" ? q.y1 : q.y0
    const over: Left = flat ? { ...q, x0: crease + (q.x0 - crease) * c, x1: crease + (q.x1 - crease) * c } : { ...q, y0: crease + (q.y0 - crease) * c, y1: crease + (q.y1 - crease) * c }
    box({ x0: Math.min(over.x0, over.x1), x1: Math.max(over.x0, over.x1), y0: Math.min(over.y0, over.y1), y1: Math.max(over.y0, over.y1) }, c > 0 ? mix(paper.base, "#1a1030", 0.2 * (1 - c)) : back)
  } else if (next) {
    // The next crease, dashed, and the half that will go over breathes.
    const h = foldHalves(at, next)
    const q = h.turns
    g.fillStyle = `rgba(255,255,255,${0.22 + 0.2 * Math.sin(time * 5)})`
    g.fillRect(q.x0 * r, -q.y1 * r, (q.x1 - q.x0) * r, (q.y1 - q.y0) * r)
    g.setLineDash([r * 0.12, r * 0.09])
    g.lineWidth = Math.max(2, r * 0.05)
    g.strokeStyle = INK
    g.beginPath()
    if (next === "left" || next === "right") {
      const x = (next === "left" ? q.x0 : q.x1) * r
      g.moveTo(x, -at.y1 * r)
      g.lineTo(x, -at.y0 * r)
    } else {
      const y = -(next === "jump" ? q.y1 : q.y0) * r
      g.moveTo(at.x0 * r, y)
      g.lineTo(at.x1 * r, y)
    }
    g.stroke()
    g.setLineDash([])
  }
}

function drawPlane(g: Ctx, s: number, time: number): void {
  const wob = Math.sin(time * 3) * 0.04
  g.save()
  g.scale(s, -s)
  // A paper plane seen from behind: two wings, a keel.
  poly(
    g,
    [
      [0, 0.12],
      [-1.25, 0.32 + wob],
      [-0.12, -0.02],
    ],
    "#ffffff",
  )
  poly(
    g,
    [
      [0, 0.12],
      [1.25, 0.32 - wob],
      [0.12, -0.02],
    ],
    "#e3e8f2",
  )
  poly(
    g,
    [
      [-0.12, -0.02],
      [0, -0.32],
      [0.12, -0.02],
      [0, 0.12],
    ],
    "#cfd6e6",
  )
  g.lineWidth = 0.03
  g.strokeStyle = "rgba(30,20,50,0.4)"
  g.beginPath()
  g.moveTo(-1.25, 0.32 + wob)
  g.lineTo(0, 0.12)
  g.lineTo(1.25, 0.32 - wob)
  g.stroke()
  g.restore()
}

function drawCrumple(g: Ctx, s: number, animal: AnimalId, paper: PaperLook, t: number, fall: Fall, end: number, after: number): void {
  const ease = after * (2 - after)
  if (fall === "pleat") {
    // Pressed into pleats against a wall. Then it sits; or springs half up again; or leans over like a closed fan.
    const spring = end === 1 ? Math.sin(after * Math.PI * 3) * (1 - after) * 0.3 + ease * 0.35 : 0
    const tall = (1.35 - 0.75 * t + spring) * s
    if (end === 2) g.rotate(ease * 0.62)
    const n = 6
    for (let i = 0; i < n; i++) {
      const y0 = -(i / n) * tall
      const y1 = -((i + 1) / n) * tall
      const out = (i % 2 === 0 ? 1 : -1) * 0.12 * s * t
      const w = (0.4 + 0.08 * t) * s
      poly(g, [[-w + out, y0], [w + out, y0], [w - out, y1], [-w - out, y1]], i % 2 === 0 ? paper.base : mix(paper.base, "#1a1030", 0.18))
    }
    g.lineWidth = 2
    g.strokeStyle = "rgba(30,20,50,0.5)"
    g.beginPath()
    for (let i = 0; i <= n; i++) {
      const y = -(i / n) * tall
      const out = (i % 2 === 0 ? 1 : -1) * 0.12 * s * t
      const w = (0.4 + 0.08 * t) * s
      g.moveTo(-w + out, y)
      g.lineTo(w + out, y)
    }
    g.stroke()
    return
  }
  if (fall === "flat") {
    // Unfolded flat, it rocks down like a dropped sheet.
    const down = (1 - t) * 1.3 * s
    g.translate(Math.sin(t * 9) * (1 - t) * 0.5 * s + (end === 2 ? ease * 0.5 * s : 0), -0.12 * s - down - (end === 2 ? Math.sin(after * Math.PI) * 0.35 * s : 0))
    if (end === 2) g.rotate(ease * Math.PI)
    if (end === 1 && after > 0) {
      // One corner lifts, and the ears look out from under it.
      g.save()
      g.translate(0.1 * s, 0.02 * s)
      g.scale(s * 0.55, -s * 0.55 * ease)
      g.translate(0, -1.2)
      drawEars(g, animal, paper.base, paper.belly, paper.accent, mix(paper.base, "#1a1030", 0.35), 0)
      g.restore()
    }
    g.rotate(Math.sin(t * 9) * (1 - t) * 0.5)
    const w = 0.72 * s
    const h2 = (0.16 + 0.2 * (1 - t)) * s
    poly(g, [[-w, 0], [-w * 0.2, -h2], [w, -h2 * 0.5], [w * 0.25, h2 * 0.7]], paper.base)
    poly(g, [[-w, 0], [w, -h2 * 0.5], [w * 0.25, h2 * 0.7]], "rgba(20,10,40,0.16)")
    g.lineWidth = 2
    g.strokeStyle = "rgba(30,20,50,0.5)"
    g.beginPath()
    g.moveTo(-w, 0)
    g.lineTo(w, -h2 * 0.5)
    g.moveTo(-w * 0.2, -h2)
    g.lineTo(w * 0.25, h2 * 0.7)
    g.stroke()
    return
  }
  if (fall === "tumble") {
    // Bowled over sideways: to the right, to the left, or round and round on the spot.
    const way = end === 1 ? -1 : 1
    g.translate(end === 2 ? 0 : Math.sin(t * Math.PI * 0.5) * 0.7 * s * way + ease * 0.25 * s * way, 0)
    if (end === 2) g.scale(Math.cos(ease * Math.PI * 2) * 0.5 + 0.5 || 0.05, 1)
  }
  // Folded up into a little paper ball, bouncing.
  const r = 0.42 * s
  const bounce = Math.abs(Math.sin(t * Math.PI * 2.2)) * (1 - t) * 0.5 * s
  const rolls = fall === "ball" && end === 0 ? ease * -0.55 * s : 0
  g.translate(rolls, -r - bounce)
  if (fall === "ball" && end === 2 && after > 0.35) {
    // It opens as a paper hat.
    const up = Math.min(1, (after - 0.35) / 0.3)
    const w = r * (1 + 0.35 * up)
    poly(g, [[-w, r], [w, r], [w * 0.62, r * 0.45], [-w * 0.62, r * 0.45]], mix(paper.base, "#ffffff", 0.3))
    poly(g, [[-w * 0.62, r * 0.47], [w * 0.62, r * 0.47], [0, r * 0.45 - r * 1.35 * up]], paper.base)
    poly(g, [[0, r * 0.47], [w * 0.62, r * 0.47], [0, r * 0.45 - r * 1.35 * up]], "rgba(20,10,40,0.18)")
    g.lineWidth = 2
    g.strokeStyle = "rgba(30,20,50,0.5)"
    g.beginPath()
    g.moveTo(-w, r)
    g.lineTo(w, r)
    g.lineTo(w * 0.62, r * 0.47)
    g.lineTo(0, r * 0.45 - r * 1.35 * up)
    g.lineTo(-w * 0.62, r * 0.47)
    g.closePath()
    g.stroke()
    return
  }
  if (fall === "ball" && after > 0 && (end === 1 || end === 4)) {
    // Ears pop out of the top: both, or only the one.
    g.save()
    g.beginPath()
    if (end === 4) g.rect(-2 * s, -2 * s, 2 * s, 4 * s)
    else g.rect(-2 * s, -2 * s, 4 * s, 4 * s)
    g.clip()
    g.scale(s * 0.8, -s * 0.8)
    g.translate(0, -1.32 + 0.3 * ease + (end === 4 ? Math.sin(after * 14) * 0.03 : 0))
    drawEars(g, animal, paper.base, paper.belly, paper.accent, mix(paper.base, "#1a1030", 0.35), 0)
    g.restore()
  }
  if (fall === "ball" && end === 3 && after > 0) {
    // A paw comes out and waves: no harm done.
    const a = Math.sin(after * 16) * 0.3
    g.save()
    g.translate(r * 0.6, -r * 0.55)
    g.rotate(0.5 + a)
    poly(g, [[-0.07 * s, 0], [0.07 * s, 0], [0.08 * s, -0.42 * s * ease], [-0.06 * s, -0.42 * s * ease]], paper.base)
    poly(g, [[-0.09 * s, -0.38 * s * ease], [0.11 * s, -0.38 * s * ease], [0.08 * s, -0.56 * s * ease], [-0.06 * s, -0.56 * s * ease]], paper.accent)
    g.restore()
  }
  g.rotate(t * 5 + (rolls !== 0 ? -ease * 2.5 : 0))
  const n = 9
  const pts: Pt[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const rr = r * (0.82 + ((i * 37) % 7) / 30)
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr])
  }
  poly(g, pts, paper.base)
  for (let i = 0; i < n; i += 2) {
    const a = pts[i] as Pt
    const b = pts[(i + 1) % n] as Pt
    poly(g, [[0, 0], a, b], i % 4 === 0 ? "rgba(255,255,255,0.2)" : "rgba(20,10,40,0.2)")
  }
  g.lineWidth = 2
  g.strokeStyle = "rgba(30,20,50,0.5)"
  g.beginPath()
  for (let i = 0; i < n; i++) {
    const p = pts[i] as Pt
    if (i === 0) g.moveTo(p[0], p[1])
    else g.lineTo(p[0], p[1])
  }
  g.closePath()
  g.stroke()
}

// ─── Stars, power-ups ────────────────────────────────────────────────────────

let starSprite: HTMLCanvasElement | null = null

/** The origami star: five folded points, gold. */
export function star(): HTMLCanvasElement {
  if (starSprite) return starSprite
  const c = document.createElement("canvas")
  c.width = 96
  c.height = 96
  const g = c.getContext("2d")
  if (g) {
    g.translate(48, 50)
    const outer = 40
    const inner = 18
    for (let i = 0; i < 5; i++) {
      const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / 5
      const a1 = a0 + Math.PI / 5
      const a2 = a0 - Math.PI / 5
      const tip: Pt = [Math.cos(a0) * outer, Math.sin(a0) * outer]
      const right: Pt = [Math.cos(a1) * inner, Math.sin(a1) * inner]
      const left: Pt = [Math.cos(a2) * inner, Math.sin(a2) * inner]
      poly(g, [[0, 0], left, tip], "#ffe066")
      poly(g, [[0, 0], tip, right], "#f2b01e")
    }
    g.lineWidth = 3
    g.strokeStyle = "rgba(120,70,0,0.55)"
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 === 0 ? outer : inner
      if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.closePath()
    g.stroke()
  }
  starSprite = c
  return c
}

const powerSprites = new Map<string, HTMLCanvasElement>()

/** A power-up: a paper bubble with its sign. */
export function powerSprite(kind: "plane" | "fan" | "crane" | "gold"): HTMLCanvasElement {
  const known = powerSprites.get(kind)
  if (known) return known
  const c = document.createElement("canvas")
  c.width = 128
  c.height = 128
  const g = c.getContext("2d")
  if (g) {
    g.translate(64, 64)
    const ring = { plane: "#6ec6ff", fan: "#ff7aa8", crane: "#7be08a", gold: "#ffd23f" }[kind]
    // A faceted disc.
    const n = 10
    const pts: Pt[] = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      pts.push([Math.cos(a) * 56, Math.sin(a) * 56])
    }
    poly(g, pts, "#ffffff")
    for (let i = 0; i < n; i++) poly(g, [[0, 0], pts[i] as Pt, pts[(i + 1) % n] as Pt], i % 2 === 0 ? ring : mix(ring, "#ffffff", 0.35))
    const inner: Pt[] = pts.map(([x, y]) => [x * 0.72, y * 0.72])
    poly(g, inner, "#fffaf0")
    g.lineWidth = 4
    g.strokeStyle = "rgba(30,20,50,0.5)"
    g.beginPath()
    for (const [i, [x, y]] of pts.entries()) {
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.closePath()
    g.stroke()
    drawPowerIcon(g, kind, 30)
  }
  powerSprites.set(kind, c)
  return c
}

/** A power-up's sign, centred, about `r` pixels across. */
export function drawPowerIcon(g: Ctx, kind: "plane" | "fan" | "crane" | "gold" | "boat" | "hopper", r: number): void {
  if (kind === "boat") {
    poly(g, [[-r * 0.45, 0], [0, -r * 0.75], [r * 0.45, 0]], "#ffffff")
    poly(g, [[0, 0], [0, -r * 0.75], [r * 0.45, 0]], "#cfd6e6")
    poly(g, [[-r, -r * 0.1], [r, -r * 0.1], [r * 0.5, r * 0.55], [-r * 0.5, r * 0.55]], "#f25f5c")
    poly(g, [[0, -r * 0.1], [r, -r * 0.1], [r * 0.5, r * 0.55], [0, r * 0.55]], "#c4433f")
    return
  }
  if (kind === "hopper") {
    for (const side of [-1, 1]) poly(g, [[side * r * 0.2, r * 0.05], [side * r * 0.95, r * 0.1], [side * r * 0.75, r * 0.7], [side * r * 0.35, r * 0.4]], "#3f9b50")
    poly(g, [[-r * 0.55, r * 0.3], [0, r * 0.5], [r * 0.55, r * 0.3], [r * 0.3, -r * 0.5], [-r * 0.3, -r * 0.5]], "#7be08a")
    poly(g, [[0, r * 0.5], [r * 0.55, r * 0.3], [r * 0.3, -r * 0.5], [0, -r * 0.5]], "#4fb35a")
    return
  }
  if (kind === "plane") {
    poly(
      g,
      [
        [-r, r * 0.1],
        [r, -r * 0.5],
        [-r * 0.2, r * 0.5],
      ],
      "#3a8ee6",
    )
    poly(
      g,
      [
        [-r * 0.2, r * 0.5],
        [r, -r * 0.5],
        [-r * 0.05, r * 0.15],
      ],
      "#1f5fae",
    )
  } else if (kind === "fan") {
    for (let i = 0; i < 6; i++) {
      const a0 = Math.PI + (i / 6) * Math.PI
      const a1 = Math.PI + ((i + 1) / 6) * Math.PI
      poly(
        g,
        [
          [0, r * 0.5],
          [Math.cos(a0) * r, Math.sin(a0) * r + r * 0.5],
          [Math.cos(a1) * r, Math.sin(a1) * r + r * 0.5],
        ],
        i % 2 === 0 ? "#ff4f87" : "#ff8fb1",
      )
    }
  } else if (kind === "crane") {
    poly(
      g,
      [
        [-r, -r * 0.1],
        [0, r * 0.35],
        [r * 0.2, -r * 0.9],
      ],
      "#2fae5a",
    )
    poly(
      g,
      [
        [r, -r * 0.1],
        [0, r * 0.35],
        [-r * 0.1, -r * 0.6],
      ],
      "#55d17e",
    )
    poly(
      g,
      [
        [0, r * 0.35],
        [-r * 0.35, r * 0.7],
        [r * 0.3, r * 0.6],
      ],
      "#1f7d40",
    )
  } else {
    g.drawImage(star(), -r, -r, r * 2, r * 2)
    g.fillStyle = "#7a4a00"
    g.font = `900 ${Math.round(r * 0.75)}px ui-rounded, system-ui, sans-serif`
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText("2", 0, r * 0.1)
  }
}

// ─── What stands beside the track ────────────────────────────────────────────

export type Sprite = { readonly canvas: HTMLCanvasElement; /** metres */ readonly w: number; readonly h: number }

const SPRITE_PX = 150

function sprite(wm: number, hm: number, draw: (g: Ctx, s: number) => void): Sprite {
  const c = document.createElement("canvas")
  const s = SPRITE_PX / Math.max(wm, hm)
  c.width = Math.ceil(wm * s)
  c.height = Math.ceil(hm * s)
  const g = c.getContext("2d")
  if (g) {
    // Metres, y up, origin at the bottom centre.
    g.translate(c.width / 2, c.height)
    g.scale(s, -s)
    draw(g, s)
  }
  return { canvas: c, w: wm, h: hm }
}

function faceted(g: Ctx, cx: number, cy: number, r: number, n: number, a: string, b: string, spin = 0): void {
  const pts: Pt[] = []
  for (let i = 0; i < n; i++) {
    const t = spin + (i / n) * Math.PI * 2
    pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r])
  }
  for (let i = 0; i < n; i++) poly(g, [[cx, cy], pts[i] as Pt, pts[(i + 1) % n] as Pt], (pts[i] as Pt)[0] < cx ? a : b)
}

function drawDecor(kind: DecorKind, p: Palette, variant: number): Sprite {
  const v = variant
  switch (kind) {
    case "tree":
      return sprite(3.2, 4.6, (g) => {
        poly(
          g,
          [
            [-0.18, 0],
            [0.18, 0],
            [0.12, 2],
            [-0.12, 2],
          ],
          "#9a6a43",
        )
        const green = v % 2 === 0 ? ["#5cc46a", "#3f9b50"] : ["#8bd45f", "#5fae45"]
        faceted(g, 0, 2.9, 1.5, 7, green[0] as string, green[1] as string, 0.3)
        faceted(g, -0.5, 2.4, 0.8, 6, green[0] as string, green[1] as string)
      })
    case "flower":
      return sprite(1.6, 2.2, (g) => {
        poly(
          g,
          [
            [-0.04, 0],
            [0.04, 0],
            [0.04, 1.4],
            [-0.04, 1.4],
          ],
          "#3f9b50",
        )
        const petal = ["#ff6fa0", "#ffd23f", "#9b7bff", "#ff8a3d"][v % 4] as string
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.3
          poly(
            g,
            [
              [0, 1.6],
              [Math.cos(a - 0.35) * 0.6, 1.6 + Math.sin(a - 0.35) * 0.6],
              [Math.cos(a + 0.35) * 0.6, 1.6 + Math.sin(a + 0.35) * 0.6],
            ],
            i % 2 === 0 ? petal : mix(petal, "#ffffff", 0.3),
          )
        }
        faceted(g, 0, 1.6, 0.18, 5, "#ffe066", "#f2b01e")
      })
    case "windmill":
      return sprite(3, 5, (g) => {
        poly(
          g,
          [
            [-0.08, 0],
            [0.08, 0],
            [0.05, 3.2],
            [-0.05, 3.2],
          ],
          "#e6e0d2",
        )
        const colors = ["#ff6b6b", "#ffd23f", "#4fb3ff", "#7be08a"]
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + v
          poly(
            g,
            [
              [0, 3.3],
              [Math.cos(a) * 1.3, 3.3 + Math.sin(a) * 1.3],
              [Math.cos(a + 0.6) * 0.7, 3.3 + Math.sin(a + 0.6) * 0.7],
            ],
            colors[i] as string,
          )
        }
      })
    case "house":
      return sprite(4, 5, (g) => {
        const wall = ["#ffe9c9", "#ffd6e0", "#d6ecff"][v % 3] as string
        const roof = ["#d9534f", "#6b4fbf", "#2c7fb8"][v % 3] as string
        folded(
          g,
          [
            [-1.6, 0],
            [1.6, 0],
            [1.6, 2.6],
            [-1.6, 2.6],
          ],
          [0, 2.6],
          [0, 0],
          wall,
          0.1,
        )
        folded(
          g,
          [
            [-1.9, 2.5],
            [1.9, 2.5],
            [0, 4.4],
          ],
          [0, 4.4],
          [0, 2.5],
          roof,
          0.2,
        )
        for (const wx of [-0.9, 0.9]) {
          poly(
            g,
            [
              [wx - 0.35, 1.2],
              [wx + 0.35, 1.2],
              [wx + 0.35, 1.9],
              [wx - 0.35, 1.9],
            ],
            "#ffd66b",
          )
          poly(
            g,
            [
              [wx - 0.35, 1.2],
              [wx + 0.35, 1.2],
              [wx - 0.35, 1.9],
            ],
            "rgba(255,255,255,0.35)",
          )
        }
        poly(
          g,
          [
            [-0.3, 0],
            [0.3, 0],
            [0.3, 1],
            [-0.3, 1],
          ],
          "#7a4a3a",
        )
      })
    case "lantern":
      return sprite(1.6, 3.6, (g) => {
        poly(
          g,
          [
            [-0.06, 0],
            [0.06, 0],
            [0.06, 3],
            [-0.06, 3],
          ],
          "#4a3250",
        )
        poly(
          g,
          [
            [0, 3],
            [0.6, 3],
            [0.6, 2.9],
            [0, 2.9],
          ],
          "#4a3250",
        )
        g.fillStyle = "rgba(255,200,90,0.35)"
        g.beginPath()
        g.arc(0.6, 2.4, 0.6, 0, Math.PI * 2)
        g.fill()
        faceted(g, 0.6, 2.4, 0.34, 8, "#ff9f43", "#ff6b3d")
      })
    case "boat":
      return sprite(3, 2.4, (g) => {
        const sail = ["#ffffff", "#ffe2d6", "#e2f2ff"][v % 3] as string
        folded(
          g,
          [
            [-1.4, 0.7],
            [1.4, 0.7],
            [0.9, 0],
            [-0.9, 0],
          ],
          [0, 0.7],
          [0, 0],
          "#f25f5c",
          0.18,
        )
        folded(
          g,
          [
            [-0.8, 0.7],
            [0.8, 0.7],
            [0, 2.2],
          ],
          [0, 2.2],
          [0, 0.7],
          sail,
          0.14,
        )
      })
    case "wave":
      return sprite(3.6, 1.6, (g) => {
        const blue = ["#4fb3e6", "#3a9fd6"]
        for (let i = 0; i < 3; i++) {
          const x = -1.2 + i * 1.2
          poly(
            g,
            [
              [x - 0.7, 0],
              [x + 0.6, 0],
              [x + 0.3, 1.2 - (i % 2) * 0.3],
            ],
            blue[i % 2] as string,
          )
          poly(
            g,
            [
              [x + 0.3, 1.2 - (i % 2) * 0.3],
              [x + 0.6, 0.9 - (i % 2) * 0.3],
              [x + 0.1, 0.95 - (i % 2) * 0.3],
            ],
            "#ffffff",
          )
        }
      })
    case "lighthouse":
      return sprite(2.4, 7, (g) => {
        for (let i = 0; i < 5; i++) {
          const y0 = i * 1.1
          const w0 = 0.9 - i * 0.08
          const w1 = 0.9 - (i + 1) * 0.08
          folded(
            g,
            [
              [-w0, y0],
              [w0, y0],
              [w1, y0 + 1.1],
              [-w1, y0 + 1.1],
            ],
            [0, y0 + 1.1],
            [0, y0],
            i % 2 === 0 ? "#ffffff" : "#f25f5c",
            0.14,
          )
        }
        poly(
          g,
          [
            [-0.55, 5.5],
            [0.55, 5.5],
            [0.55, 6.2],
            [-0.55, 6.2],
          ],
          "#ffe066",
        )
        folded(
          g,
          [
            [-0.7, 6.2],
            [0.7, 6.2],
            [0, 6.9],
          ],
          [0, 6.9],
          [0, 6.2],
          "#2c4a7a",
        )
      })
    case "pine":
      return sprite(2.8, 4.6, (g) => {
        poly(
          g,
          [
            [-0.14, 0],
            [0.14, 0],
            [0.14, 0.7],
            [-0.14, 0.7],
          ],
          "#8a6a5a",
        )
        const green = v % 2 === 0 ? "#3f8f7a" : "#4a9f6a"
        for (let i = 0; i < 3; i++) {
          const y = 0.6 + i * 1.15
          const w = 1.35 - i * 0.32
          folded(
            g,
            [
              [-w, y],
              [w, y],
              [0, y + 1.6],
            ],
            [0, y + 1.6],
            [0, y],
            green,
            0.22,
          )
          poly(
            g,
            [
              [-w * 0.45, y + 0.9],
              [0, y + 1.6],
              [w * 0.45, y + 0.9],
              [0, y + 1.1],
            ],
            "#ffffff",
          )
        }
      })
    case "snowman":
      return sprite(1.6, 2.4, (g) => {
        faceted(g, 0, 0.55, 0.55, 8, "#ffffff", "#dfe8f5")
        faceted(g, 0, 1.4, 0.4, 8, "#ffffff", "#dfe8f5")
        faceted(g, 0, 2.0, 0.28, 7, "#ffffff", "#dfe8f5")
        poly(
          g,
          [
            [-0.42, 1.25],
            [0.42, 1.25],
            [0.42, 1.12],
            [-0.42, 1.12],
          ],
          "#e94e77",
        )
      })
    case "crystal":
      return sprite(1.8, 2.6, (g) => {
        const a = p.bloom
        folded(
          g,
          [
            [-0.5, 0],
            [0.5, 0],
            [0.7, 1.4],
            [0, 2.4],
            [-0.7, 1.4],
          ],
          [0, 2.4],
          [0, 0],
          mix(a, "#ffffff", 0.45),
          0.2,
        )
        poly(
          g,
          [
            [-0.7, 1.4],
            [0, 2.4],
            [0, 1.2],
          ],
          "rgba(255,255,255,0.35)",
        )
      })
    case "moon-tree":
      return sprite(3, 4.6, (g) => {
        poly(
          g,
          [
            [-0.14, 0],
            [0.14, 0],
            [0.1, 2.2],
            [-0.1, 2.2],
          ],
          "#2a2560",
        )
        faceted(g, 0, 3, 1.4, 7, "#4b3fa0", "#3a3088", 0.2)
        for (const [x, y] of [
          [-0.6, 3.2],
          [0.5, 3.6],
          [0.3, 2.5],
          [-0.2, 3.9],
        ] as const) {
          g.fillStyle = "rgba(255,230,140,0.4)"
          g.beginPath()
          g.arc(x, y, 0.28, 0, Math.PI * 2)
          g.fill()
          faceted(g, x, y, 0.14, 5, "#fff3b0", "#ffd86b")
        }
      })
    case "blossom":
      return sprite(3.4, 4.6, (g) => {
        poly(g, [[-0.2, 0], [0.2, 0], [0.06, 1.3], [0.5, 2.4], [0.3, 2.5], [-0.05, 1.8], [-0.5, 2.6], [-0.66, 2.5], [-0.12, 1.2]], "#6b3a34")
        const pink = [["#ffb3cb", "#f58bb0"], ["#ffd3e0", "#f7a8c4"], ["#ff9dbd", "#e66f9b"]][v % 3] as [string, string]
        faceted(g, -0.6, 2.9, 0.95, 7, pink[0], pink[1], 0.2)
        faceted(g, 0.6, 2.8, 0.9, 7, pink[0], pink[1], 0.5)
        faceted(g, 0, 3.5, 0.95, 7, mix(pink[0], "#ffffff", 0.35), pink[0], 0.1)
      })
    case "mesa":
      return sprite(4.2, 4.4, (g) => {
        for (const [y, w, c] of [
          [0, 1.9, "#b85a3c"],
          [1.2, 1.6, "#d07a52"],
          [2.2, 1.35, "#e39b70"],
          [3.1, 1.2, "#b85a3c"],
        ] as const) folded(g, [[-w, y], [w, y], [w * 0.9, y + 1.1], [-w * 0.9, y + 1.1]], [0, y + 1.1], [0, y], c, 0.18)
      })
    case "coral":
      return sprite(2.6, 3, (g) => {
        const c = ["#ff7a90", "#ffb347", "#c07bff"][v % 3] as string
        for (const [x, h, lean] of [
          [-0.7, 1.7, -0.35],
          [0, 2.8, 0.05],
          [0.7, 2.1, 0.4],
        ] as const) {
          folded(g, [[x - 0.22, 0], [x + 0.22, 0], [x + lean + 0.26, h], [x + lean - 0.26, h]], [x + lean, h], [x, 0], c, 0.2)
          faceted(g, x + lean, h - 0.05, 0.32, 6, mix(c, "#ffffff", 0.35), c)
        }
      })
    case "weed":
      return sprite(2, 4.2, (g) => {
        for (const [x, h] of [
          [-0.5, 2.8],
          [0, 4],
          [0.5, 3.2],
        ] as const) {
          const n = 5
          for (let i = 0; i < n; i++) {
            const y0 = (i / n) * h
            const y1 = ((i + 1) / n) * h
            const bend = i % 2 === 0 ? 0.18 : -0.18
            poly(g, [[x - bend - 0.12, y0], [x - bend + 0.12, y0], [x + bend + 0.1, y1], [x + bend - 0.1, y1]], i % 2 === 0 ? "#2f9f6a" : "#54c98a")
          }
        }
      })
    case "castle":
      return sprite(3.6, 5.4, (g) => {
        const roof = ["#ff9ac0", "#8ea2ff", "#ffd86b"][v % 3] as string
        for (const [x, h, w] of [
          [-1.05, 2.6, 0.5],
          [1.05, 2.6, 0.5],
          [0, 3.6, 0.72],
        ] as const) {
          folded(g, [[x - w, 0], [x + w, 0], [x + w, h], [x - w, h]], [x, h], [x, 0], "#fbf6ff", 0.12)
          folded(g, [[x - w - 0.14, h - 0.02], [x + w + 0.14, h - 0.02], [x, h + w * 2]], [x, h + w * 2], [x, h], roof, 0.18)
          poly(g, [[x - 0.13, h - 0.9], [x + 0.13, h - 0.9], [x + 0.13, h - 0.45], [x, h - 0.3], [x - 0.13, h - 0.45]], "#7a6bc0")
        }
        poly(g, [[-0.26, 0], [0.26, 0], [0.26, 0.7], [0, 1], [-0.26, 0.7]], "#7a6bc0")
      })
    case "balloon":
      return sprite(2.4, 5, (g) => {
        const c = ["#ff7a90", "#5fb8ff", "#ffc247"][v % 3] as string
        for (let i = 0; i < 6; i++) {
          const a0 = Math.PI * (i / 6)
          const a1 = Math.PI * ((i + 1) / 6)
          poly(g, [[0, 2.2], [Math.cos(a0) * 1.1, 3.6 + Math.sin(a0) * 1.1], [Math.cos(a1) * 1.1, 3.6 + Math.sin(a1) * 1.1]], i % 2 === 0 ? c : "#ffffff")
        }
        poly(g, [[-0.26, 1.5], [0.26, 1.5], [0.2, 1.05], [-0.2, 1.05]], "#a8703f")
        poly(g, [[-0.22, 1.5], [-0.18, 1.5], [-0.05, 2.3], [-0.1, 2.3]], "#7a4f2c")
        poly(g, [[0.18, 1.5], [0.22, 1.5], [0.1, 2.3], [0.05, 2.3]], "#7a4f2c")
      })
    case "cloud":
      return sprite(3.6, 3.4, (g) => {
        poly(
          g,
          [
            [-0.05, 0],
            [0.05, 0],
            [0.05, 1.8],
            [-0.05, 1.8],
          ],
          "#8a80d0",
        )
        faceted(g, -0.6, 2.3, 0.7, 7, "#e9e4ff", "#c9c0f2")
        faceted(g, 0.5, 2.4, 0.85, 7, "#e9e4ff", "#c9c0f2")
        faceted(g, 0, 2.8, 0.75, 7, "#ffffff", "#d9d2fa")
      })
  }
}

const decorCache = new Map<string, Sprite[]>()

/** A land's sprites for one kind, in a few variants. */
export function decorSprites(biome: number, scheme: "light" | "dark", kind: DecorKind): Sprite[] {
  const key = `${biome}:${scheme}:${kind}`
  let list = decorCache.get(key)
  if (!list) {
    const p = paletteOf(biome, scheme)
    list = [0, 1, 2].map((v) => drawDecor(kind, p, v))
    if (scheme === "dark" && !(BIOMES[biome] as Biome).night) list = list.map(dusk)
    decorCache.set(key, list)
  }
  return list
}

/** The same sprite in the evening light. */
function dusk(s: Sprite): Sprite {
  const c = document.createElement("canvas")
  c.width = s.canvas.width
  c.height = s.canvas.height
  const g = c.getContext("2d")
  if (g) {
    g.drawImage(s.canvas, 0, 0)
    g.globalCompositeOperation = "source-atop"
    g.fillStyle = "rgba(29,26,69,0.28)"
    g.fillRect(0, 0, c.width, c.height)
  }
  return { canvas: c, w: s.w, h: s.h }
}

// ─── Paper pals ──────────────────────────────────────────────────────────────

/** A piece of a paper pal: a folded square in bright paper, a white fold across it. */
export function palPiece(): HTMLCanvasElement {
  if (palPieceSprite) return palPieceSprite
  const c = document.createElement("canvas")
  c.width = 112
  c.height = 112
  const g = c.getContext("2d")
  if (g) {
    g.translate(56, 56)
    const R = 48
    const top: Pt = [0, -R]
    const right: Pt = [R, 0]
    const bottom: Pt = [0, R]
    const left: Pt = [-R, 0]
    poly(g, [[0, 0], top, right], "#b46cff")
    poly(g, [[0, 0], right, bottom], "#7d3fe0")
    poly(g, [[0, 0], bottom, left], "#ff5fa2")
    poly(g, [[0, 0], left, top], "#ff8fc0")
    // The fold: a white flap turned down from the top.
    poly(g, [[-R * 0.5, -R * 0.5], [R * 0.5, -R * 0.5], [0, R * 0.05]], "#ffffff")
    poly(g, [[0, R * 0.05], [R * 0.5, -R * 0.5], [R * 0.18, -R * 0.12]], "#e9defc")
    g.lineWidth = 4
    g.strokeStyle = "rgba(40,10,70,0.55)"
    g.beginPath()
    g.moveTo(top[0], top[1])
    g.lineTo(right[0], right[1])
    g.lineTo(bottom[0], bottom[1])
    g.lineTo(left[0], left[1])
    g.closePath()
    g.stroke()
  }
  palPieceSprite = c
  return c
}
let palPieceSprite: HTMLCanvasElement | null = null

/** A paper pal, centred at 0,0, about `r` pixels from middle to wingtip. `t` is seconds, for its flap. */
export function drawPal(g: Ctx, id: Exclude<PalId, "none">, r: number, t: number): void {
  if (id === "butterfly") {
    const f = 0.25 + 0.75 * Math.abs(Math.cos(t * 11))
    for (const side of [-1, 1]) {
      poly(g, [[0, -r * 0.1], [side * r * f, -r * 0.85], [side * r * 0.95 * f, r * 0.05]], side < 0 ? "#ff8a3d" : "#ffb066")
      poly(g, [[0, 0], [side * r * 0.8 * f, r * 0.15], [side * r * 0.45 * f, r * 0.75]], side < 0 ? "#ffd23f" : "#ffe680")
    }
    poly(g, [[-r * 0.07, -r * 0.45], [r * 0.07, -r * 0.45], [r * 0.05, r * 0.5], [-r * 0.05, r * 0.5]], "#3b2a2a")
  } else if (id === "bird") {
    const f = Math.sin(t * 14)
    poly(g, [[-r * 0.55, 0], [0, -r * 0.35], [r * 0.6, -r * 0.05], [0, r * 0.35]], "#4fb3ff")
    poly(g, [[0, r * 0.35], [r * 0.6, -r * 0.05], [-r * 0.55, 0]], "#2f86d6")
    poly(g, [[r * 0.6, -r * 0.2], [r * 0.95, -r * 0.08], [r * 0.6, r * 0.04]], "#ffb03b")
    poly(g, [[-r * 0.55, 0], [-r, -r * 0.35], [-r * 0.9, r * 0.2]], "#2f86d6")
    poly(g, [[-r * 0.15, -r * 0.1], [r * 0.25, -r * 0.1], [-r * 0.1, -r * 0.1 - r * 0.85 * f]], "#bfe6ff")
    g.fillStyle = "#1d2240"
    g.fillRect(r * 0.32, -r * 0.2, r * 0.1, r * 0.1)
  } else if (id === "fish") {
    const w = Math.sin(t * 7) * r * 0.2
    poly(g, [[-r * 0.6, w * 0.5], [0, -r * 0.45], [r * 0.75, 0], [0, r * 0.45]], "#ff7a59")
    poly(g, [[-r * 0.6, w * 0.5], [r * 0.75, 0], [0, r * 0.45]], "#e0553a")
    poly(g, [[-r * 0.55, w * 0.5], [-r * 1.05, -r * 0.45 + w], [-r * 0.95, r * 0.45 + w]], "#ffd23f")
    poly(g, [[-r * 0.05, -r * 0.4], [r * 0.25, -r * 0.75], [r * 0.3, -r * 0.25]], "#ffd23f")
    g.fillStyle = "#ffffff"
    g.beginPath()
    g.arc(r * 0.42, -r * 0.08, r * 0.12, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#1d2240"
    g.beginPath()
    g.arc(r * 0.45, -r * 0.08, r * 0.06, 0, Math.PI * 2)
    g.fill()
  } else if (id === "owl") {
    const f = Math.sin(t * 6) * 0.35
    for (const side of [-1, 1]) poly(g, [[side * r * 0.45, -r * 0.2], [side * (r * 0.95 + f * r * 0.3), r * 0.1 - f * r], [side * r * 0.5, r * 0.6]], "#8a5a3c")
    poly(g, [[-r * 0.5, -r * 0.55], [-r * 0.35, -r * 0.9], [0, -r * 0.6], [r * 0.35, -r * 0.9], [r * 0.5, -r * 0.55], [r * 0.5, r * 0.55], [0, r * 0.75], [-r * 0.5, r * 0.55]], "#b07a52")
    poly(g, [[-r * 0.3, 0], [r * 0.3, 0], [r * 0.3, r * 0.5], [0, r * 0.62], [-r * 0.3, r * 0.5]], "#f6e4c8")
    for (const side of [-1, 1]) {
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(side * r * 0.22, -r * 0.3, r * 0.19, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#1d2240"
      g.beginPath()
      g.arc(side * r * 0.22, -r * 0.28, r * 0.09, 0, Math.PI * 2)
      g.fill()
    }
    poly(g, [[-r * 0.07, -r * 0.16], [r * 0.07, -r * 0.16], [0, -r * 0.02]], "#ffb03b")
  } else if (id === "bee") {
    const f = Math.abs(Math.sin(t * 26))
    for (const side of [-1, 1]) poly(g, [[0, -r * 0.2], [side * r * 0.75, -r * (0.5 + 0.5 * f)], [side * r * 0.85, -r * 0.15 * f]], "rgba(230,245,255,0.92)")
    const body: Pt[] = [[-r * 0.75, 0], [-r * 0.35, -r * 0.42], [r * 0.35, -r * 0.42], [r * 0.75, 0], [r * 0.35, r * 0.42], [-r * 0.35, r * 0.42]]
    poly(g, body, "#ffd23f")
    poly(g, [[-r * 0.35, -r * 0.42], [-r * 0.1, -r * 0.42], [-r * 0.1, r * 0.42], [-r * 0.35, r * 0.42]], "#3b2a2a")
    poly(g, [[r * 0.12, -r * 0.42], [r * 0.34, -r * 0.42], [r * 0.34, r * 0.42], [r * 0.12, r * 0.42]], "#3b2a2a")
    poly(g, [[-r * 0.75, 0], [r * 0.75, 0], [r * 0.35, r * 0.42], [-r * 0.35, r * 0.42]], "rgba(20,10,40,0.12)")
    poly(g, [[-r * 0.72, -r * 0.08], [-r, 0], [-r * 0.72, r * 0.08]], "#3b2a2a")
    g.fillStyle = "#1d2240"
    g.beginPath()
    g.arc(r * 0.52, -r * 0.1, r * 0.08, 0, Math.PI * 2)
    g.fill()
  } else if (id === "jelly") {
    const f = Math.sin(t * 4)
    for (let i = 0; i < 4; i++) {
      const x = -r * 0.48 + i * r * 0.32
      const w = Math.sin(t * 4 + i) * r * 0.14
      poly(g, [[x - r * 0.07, r * 0.05], [x + r * 0.07, r * 0.05], [x + w + r * 0.05, r * 0.55], [x - w * 0.6, r * 0.95]], i % 2 === 0 ? "#d58bff" : "#f3b8ff")
    }
    const w = 0.72 + f * 0.1
    poly(g, [[-r * w, r * 0.1], [-r * 0.62, -r * 0.42], [0, -r * 0.82], [r * 0.62, -r * 0.42], [r * w, r * 0.1]], "#b46cff")
    poly(g, [[0, r * 0.1], [0, -r * 0.82], [r * 0.62, -r * 0.42], [r * w, r * 0.1]], "#8f4ad9")
    for (const side of [-1, 1]) {
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(side * r * 0.22, -r * 0.2, r * 0.11, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#1d2240"
      g.beginPath()
      g.arc(side * r * 0.22, -r * 0.18, r * 0.055, 0, Math.PI * 2)
      g.fill()
    }
  } else if (id === "kit") {
    // A very small fox, all head and tail, trotting on air.
    const hop = Math.abs(Math.sin(t * 8)) * r * 0.12
    g.translate(0, -hop)
    poly(g, [[-r * 0.2, r * 0.45], [-r * 0.85, r * 0.3], [-r * 1.05, -r * 0.35 + hop], [-r * 0.55, -r * 0.02]], "#ff8a3d")
    poly(g, [[-r * 0.85, r * 0.05], [-r * 1.05, -r * 0.35 + hop], [-r * 0.7, -r * 0.14]], "#fff4e6")
    poly(g, [[-r * 0.3, r * 0.1], [r * 0.3, r * 0.1], [r * 0.36, r * 0.7], [-r * 0.36, r * 0.7]], "#ff8a3d")
    for (const side of [-1, 1]) poly(g, [[side * r * 0.52, -r * 0.4], [side * r * 0.14, -r * 0.58], [side * r * 0.5, -r * 1.0]], side < 0 ? "#ff8a3d" : "#d96a25")
    poly(g, [[-r * 0.55, -r * 0.42], [0, -r * 0.66], [r * 0.55, -r * 0.42], [r * 0.42, r * 0.02], [0, r * 0.26], [-r * 0.42, r * 0.02]], "#ffa05c")
    for (const side of [-1, 1]) {
      poly(g, [[side * r * 0.52, -r * 0.25], [side * r * 0.05, -r * 0.02], [0, r * 0.26], [side * r * 0.42, r * 0.02]], "#fff4e6")
      g.fillStyle = "#241730"
      g.beginPath()
      g.arc(side * r * 0.22, -r * 0.18, r * 0.08, 0, Math.PI * 2)
      g.fill()
    }
    poly(g, [[-r * 0.07, r * 0.08], [r * 0.07, r * 0.08], [0, r * 0.18]], "#241730")
  } else if (id === "dragonlet") {
    const f = Math.sin(t * 10)
    for (const side of [-1, 1]) poly(g, [[-r * 0.1, -r * 0.1], [side * r * 0.35 - r * 0.2, -r * (0.55 + 0.4 * f)], [-r * 0.45, -r * 0.05]], side < 0 ? "#ffe58a" : "#f2c14e")
    poly(g, [[-r * 0.5, r * 0.02], [-r * 1.05, r * 0.3 + f * r * 0.1], [-r * 0.35, r * 0.28]], "#23a08b")
    poly(g, [[-r * 0.55, 0], [0, -r * 0.25], [r * 0.4, -r * 0.05], [r * 0.2, r * 0.38], [-r * 0.35, r * 0.32]], "#2fbfa5")
    poly(g, [[-r * 0.35, r * 0.32], [r * 0.2, r * 0.38], [r * 0.4, -r * 0.05], [-r * 0.1, r * 0.12]], "#ffe58a")
    poly(g, [[r * 0.15, -r * 0.12], [r * 0.3, -r * 0.55], [r * 0.75, -r * 0.48], [r * 1.0, -r * 0.2], [r * 0.6, -r * 0.02]], "#2fbfa5")
    poly(g, [[r * 0.3, -r * 0.52], [r * 0.2, -r * 0.85], [r * 0.46, -r * 0.54]], "#ffe58a")
    g.fillStyle = "#1d2240"
    g.beginPath()
    g.arc(r * 0.58, -r * 0.34, r * 0.07, 0, Math.PI * 2)
    g.fill()
  } else {
    // The whale: a big folded body, the tail up, a spout now and then.
    const tail = Math.sin(t * 3) * r * 0.12
    poly(g, [[-r * 0.95, -r * 0.05], [-r * 0.2, -r * 0.45], [r * 0.85, -r * 0.2], [r * 0.95, r * 0.15], [r * 0.2, r * 0.4], [-r * 0.6, r * 0.3]], "#3fb6c6")
    poly(g, [[-r * 0.6, r * 0.3], [r * 0.2, r * 0.4], [r * 0.95, r * 0.15], [r * 0.2, r * 0.12]], "#d8f4f6")
    poly(g, [[-r * 0.9, -r * 0.05], [-r * 1.25, -r * 0.55 + tail], [-r * 1.05, -r * 0.05], [-r * 1.3, r * 0.3 + tail]], "#2a8fa3")
    poly(g, [[-r * 0.2, -r * 0.45], [r * 0.85, -r * 0.2], [r * 0.2, r * 0.12]], "rgba(20,10,40,0.12)")
    g.fillStyle = "#1d2240"
    g.beginPath()
    g.arc(r * 0.55, -r * 0.05, r * 0.06, 0, Math.PI * 2)
    g.fill()
    const spout = (t * 0.5) % 2
    if (spout < 0.6) {
      const h = Math.sin((spout / 0.6) * Math.PI) * r * 0.55
      g.fillStyle = "rgba(220,245,255,0.9)"
      for (const dx of [-0.12, 0, 0.12]) {
        g.beginPath()
        g.arc(r * (0.3 + dx), -r * 0.45 - h, r * 0.09, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
}
